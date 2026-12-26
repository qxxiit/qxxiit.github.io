import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync,spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {normalizeHome} from '../home.mjs'
import {build,slugOk} from '../build.mjs'
import {encrypt,decrypt} from '../assets/decrypt.mjs'

const source=fileURLToPath(new URL('../',import.meta.url))
const remote='https://github.com/qxxiit/qxxiit.github.io.git'
const ssh='git@github.com:qxxiit/qxxiit.github.io.git'
const cli=()=>['/opt/homebrew/bin/gh','/usr/local/bin/gh'].find(f=>fs.existsSync(f))
const brew=()=>['/opt/homebrew/bin/brew','/usr/local/bin/brew'].find(f=>fs.existsSync(f))
const authDir=path.join(os.homedir(),'Library','Application Support','Qxxiit Editor','GitHub')
const env=()=>({HOME:os.homedir(),PATH:'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
 LANG:'en_US.UTF-8',LC_ALL:'C',GH_CONFIG_DIR:authDir,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1',
 GH_NO_UPDATE_NOTIFIER:'1',GH_BROWSER:'/usr/bin/true',GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 GIT_SSH_COMMAND:'/usr/bin/ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10',
 ...(process.env.SSH_AUTH_SOCK?{SSH_AUTH_SOCK:process.env.SSH_AUTH_SOCK}:{})})
export function stop(message){const err=new Error(message);err.forEditor=true;throw err}
export const oid=input=>{const b=Buffer.from(input);return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')}
export function loginInfo(){return {installed:!!cli(),canInstall:!!brew()}}
function verify(){
 try{
  const gh=(...args)=>execFileSync(cli(),['api',...args],{env:env(),stdio:['ignore','pipe','pipe'],timeout:16000,encoding:'utf8'}).trim()
  if(gh('user','--jq','.login').toLowerCase()==='qxxiit'&&gh('repos/qxxiit/qxxiit.github.io','--jq','.permissions.push')==='true')return 'gh'
 }catch{}
 stop('qxxiit 계정과 블로그 쓰기 권한을 확인해 주세요. 네트워크가 끊겼다면 다시 연결하세요.')
}
function run(binary,args,onText,ms,environment){
 return new Promise((resolve,reject)=>{
  let child=spawn(binary,args,{stdio:['ignore','pipe','pipe'],env:environment,timeout:ms})
  child.stderr.on('data',onText);child.stdout.on('data',onText)
  child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error('process')))
 })
}
export async function login(kind,notice){
 if(kind==='check')return verify()
 if(['ssh','mac'].includes(kind)){
  const repo=checkout(kind)
  try{
   repo.git('push','--dry-run','--porcelain',repo.url,'HEAD:refs/heads/master')
   return kind
  }catch{stop('Mac의 Git 인증을 사용할 수 없습니다. GitHub 로그인을 선택하세요.')}
  finally{repo.close()}
 }
 if(kind==='install'&&!cli()&&brew()){
  notice({message:'Homebrew로 GitHub CLI를 설치하고 있어요.'})
  try{await run(brew(),['install','gh'],()=>{},420000,{...env(),HOMEBREW_NO_AUTO_UPDATE:'1',HOMEBREW_NO_INSTALL_CLEANUP:'1',NONINTERACTIVE:'1'})}
  catch{stop('GitHub CLI 설치 실패. Homebrew 상태를 확인하거나 기존 Mac Git 연결을 사용하세요.')}
 }
 if(!cli())stop('GitHub CLI가 필요합니다. 기존 Mac Git 연결도 사용할 수 있어요.')
 fs.mkdirSync(authDir,{mode:0o700,recursive:true})
 notice({message:'GitHub 로그인 코드를 요청하고 있어요.'})
 let partial='',sent=false
 try{
  await run(cli(),['auth','login','--hostname','github.com','--web','--git-protocol','https','--skip-ssh-key'],chunk=>{
   partial=(partial+String(chunk)).slice(-2048)
   const code=partial.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/)?.[0]
   if(!sent&&code){sent=true;notice({device:code})}
  },930000,env())
 }catch{stop('로그인이 완료되지 않았습니다. 인터넷 연결을 확인하고 다시 시도하세요.')}
 return verify()
}
function checkout(kind,fixture){
 const url=fixture??(kind==='ssh'?ssh:remote)
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qxxiit-publish-'))
 const close=()=>fs.rmSync(tmp,{recursive:true,force:true})
 const helper=kind==='gh'?'!'+cli()+' auth git-credential':'osxkeychain'
 const flags=['-c','credential.helper=','-c','credential.helper='+helper,'-c','core.hooksPath=/dev/null','-c','http.followRedirects=false']
 function invoke(args,input){
  return execFileSync('/usr/bin/git',[...flags,...args],{cwd:tmp,env:env(),input,timeout:75000,maxBuffer:64000000,stdio:['pipe','pipe','pipe']})
 }
 const git=(...args)=>invoke(args).toString().trim()
 try{
  if(!fixture&&!['mac','ssh','gh'].includes(kind))stop('GitHub에 먼저 연결하세요.')
  if(kind==='gh'&&!fixture)verify()
  git('init','--quiet','--initial-branch=master')
  git('fetch','--quiet','--no-tags','--depth=1',url,'refs/heads/master')
  const parent=git('rev-parse','FETCH_HEAD')
  git('update-ref','refs/heads/master',parent)
  git('read-tree',parent)
  const entries=new Map(git('ls-tree','-r',parent).split('\n').map(x=>{
   const [meta,key]=x.split('\t')
   return [key,meta.split(' ')[2]]
  }))
  const read=key=>{if(!entries.has(key))stop('블로그 파일을 찾지 못했습니다.');return invoke(['cat-file','blob',entries.get(key)])}
  function commit(files,subject){
   for(const [key,bytes] of files){
    const sha=invoke(['hash-object','-w','--stdin'],bytes).toString().trim()
    git('update-index','--add','--cacheinfo','100644,'+sha+','+key)
   }
   const tree=git('write-tree')
   if(tree===git('rev-parse',parent+'^{tree}'))return parent
   const sha=git('-c','user.name=qxxiit','-c','user.email=qxxiit@users.noreply.github.com','commit-tree',tree,'-p',parent,'-m',subject)
   try{git('push','--quiet',url,sha+':refs/heads/master')}catch{stop('발행 실패. 로그인 권한과 네트워크를 확인하세요. 다른 변경이 먼저 도착했다면 다시 시도하세요.')}
   return sha
  }
  return {url,git,close,entries,read,tmp,commit}
 }catch(e){close();if(e.forEditor)throw e;stop('GitHub 저장소에 연결할 수 없습니다. 네트워크 또는 Git 인증을 확인하세요.')}
}
const idPattern=/^(owner|[ps]\d\d|n[a-f0-9]{24})$/
function checkVersion(repo,key,expected){
 if((repo.entries.get(key)||null)!==(expected||null))stop('다른 버전이 GitHub에 있어요. 원격 글을 덮어쓰지 않았습니다. 초안은 이 Mac에 남아 있습니다.')
}
function publicFiles(repo,p,key,layout){
 const out=path.join(repo.tmp,'builder')
 fs.mkdirSync(path.join(out,'posts'),{recursive:true})
 for(const f of ['assets','vendor','locked-fragment.html','render.mjs'])fs.cpSync(path.join(source,f),path.join(out,f),{recursive:true})
 for(const file of ['build.mjs','archive.mjs','render.mjs','home.mjs']){
  if(repo.entries.get('_src/'+file)!==oid(fs.readFileSync(path.join(source,file))))stop('블로그 생성기가 변경됐습니다. 최신 편집 앱을 사용해 주세요.')
 }
 for(const f of repo.entries.keys()){
  const m=f.match(/^_src\/posts\/([a-z0-9-]+)\.md$/)
  if(m&&slugOk(m[1]))fs.writeFileSync(path.join(out,'posts',m[1]+'.md'),repo.read(f))
 }
 const files=new Map()
 const home=layout?Buffer.from(JSON.stringify(normalizeHome(layout),null,2)+'\n'):repo.read('_src/home.json')
 fs.writeFileSync(path.join(out,'home.json'),home)
 let targets
 if(layout){
  if(layout.pin&&!repo.entries.has('_src/posts/'+layout.pin+'.md'))stop('고정할 글을 먼저 공개 발행해 주세요.')
  files.set('_src/home.json',home)
  targets=['index.html','cv.html','about.html']
 }else{
  const {body,...meta}=p
  const raw=Buffer.from('---\n'+JSON.stringify(meta)+'\n---\n'+body)
  fs.writeFileSync(path.join(out,'posts',key+'.md'),raw)
  files.set('_src/posts/'+key+'.md',raw)
  targets=[key+'.html','index.html','notes.html','catalog.js','research.html','studio.html','playground.html','about.html','feed.xml']
 }
 const cwd=process.cwd()
 try{process.chdir(out);build(false)}finally{process.chdir(cwd)}
 for(const name of targets){
  const bytes=fs.readFileSync(path.join(out,'dist',name))
  if(oid(bytes)!==repo.entries.get(name))files.set(name,bytes)
 }
 return files
}
export function publishHome(config,expected,kind,fixture){
 const repo=checkout(kind,fixture)
 try{
  checkVersion(repo,'_src/home.json',expected)
  const files=publicFiles(repo,null,null,config)
  const sha=repo.commit(files,'Update homepage and CV')
  return {version:oid(files.get('_src/home.json')),sha}
 }finally{repo.close()}
}
export async function publish({key,post,secret,expected,kind,pass,confirm,slug},notice=()=>{},fixture){
 const {title,date,body,tag,subject,summary,created}=post
 if(!title.trim()||!body.trim()||!/^\d{4}-\d\d-\d\d$/.test(date))stop('제목과 날짜, 본문을 입력해 주세요.')
 if(!secret&&!slugOk(slug))stop('주소에는 소문자, 숫자와 하이픈만 사용할 수 있습니다.')
 if(secret&&(!idPattern.test(key)||key==='owner'))stop('잘못된 글 번호입니다.')
 const name=secret?'sealed/'+key+'.bin':'_src/posts/'+slug+'.md'
 let data
 if(secret){
  if(!pass?.trim()||pass!==confirm||pass.length>256)stop('두 비밀번호가 일치하는지 확인하세요.')
  notice({message:'제목과 본문, 이미지를 잠그고 확인하는 중…'})
  const records=[{title,body,date,subject,images:post.images||{}}]
  data=Buffer.from(await encrypt(key,records,pass))
  if(JSON.stringify(await decrypt(key,data,pass))!==JSON.stringify(records))stop('잠긴 본문을 검증하지 못했어요.')
 }
 notice({message:'GitHub의 최신 글을 확인하는 중…'})
 const repo=checkout(kind,fixture)
 try{
  checkVersion(repo,name,expected)
  let files
  if(secret){
   if(repo.entries.get('assets/decrypt.mjs')!==oid(fs.readFileSync(path.join(source,'assets/decrypt.mjs'))))stop('잠긴 글 뷰어 버전이 변경되었습니다.')
   const ids=JSON.parse(repo.read('protected-index.json'))
   if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!idPattern.test(id)))stop('잠긴 글 목록을 확인할 수 없어요.')
   files=new Map([[name,data],['protected-index.json',Buffer.from(JSON.stringify([...new Set([...ids,key])].sort()))]])
  }else{
   if(!expected&&repo.entries.has(slug+'.html'))stop('이미 사용 중인 글 주소입니다.')
   files=publicFiles(repo,{title,date,tag,subject,summary,body,...(created?{created}:{}),...(post.originalId?{originalId:post.originalId}:{})},slug)
  }
  notice({message:'GitHub에 발행하는 중…'})
  const sha=repo.commit(files,secret?'Publish password-protected article':'Publish '+slug)
  return {sha,version:oid(files.get(name)),link:'https://qxxiit.github.io/'+(secret?'locked.html#'+key:slug+'.html')}
 }finally{repo.close()}
}
