import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync,spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {normalizeHome} from '../home.mjs'
import {build,slugOk} from '../build.mjs'
import {render,textImageLine} from '../render.mjs'
import {encrypt,decrypt} from '../assets/decrypt.mjs'
import {checkRichManuscript} from './writing.mjs'

const source=fileURLToPath(new URL('../',import.meta.url))
const remote='https://github.com/qxxiit/qxxiit.github.io.git'
const ssh='git@github.com:qxxiit/qxxiit.github.io.git'
const cli=()=>['/opt/homebrew/bin/gh','/usr/local/bin/gh'].find(f=>fs.existsSync(f))
const brew=()=>['/opt/homebrew/bin/brew','/usr/local/bin/brew'].find(f=>fs.existsSync(f))
const authDir=path.join(os.homedir(),'Library','Application Support','Qxxiit Editor','GitHub')
// Only the explicit existing-session option uses gh's default configuration.
// Verify access and run Git's credential helper with the same profile.
const env=kind=>({HOME:os.homedir(),PATH:'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',
 LANG:'en_US.UTF-8',LC_ALL:'C',...(kind==='gh-existing'?{}:{GH_CONFIG_DIR:authDir}),GH_HOST:'github.com',GH_PROMPT_DISABLED:'1',
 GH_NO_UPDATE_NOTIFIER:'1',GH_BROWSER:'/usr/bin/true',GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',
 GIT_SSH_COMMAND:'/usr/bin/ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=10',
 ...(process.env.SSH_AUTH_SOCK?{SSH_AUTH_SOCK:process.env.SSH_AUTH_SOCK}:{})})
export function stop(message){const err=new Error(message);err.forEditor=true;throw err}
export const oid=input=>{const b=Buffer.from(input);return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')}
export function loginInfo(){return {installed:!!cli(),canInstall:!!brew()}}
function verify(kind='gh',binary=cli()){
 if(!binary)stop('GitHub CLI가 필요합니다. 기존 Mac Git 연결도 사용할 수 있어요.')
 try{
  const gh=(...args)=>execFileSync(binary,['api',...args],{env:env(kind),stdio:['ignore','pipe','pipe'],timeout:16000,encoding:'utf8'}).trim()
  if(gh('user','--jq','.login').toLowerCase()==='qxxiit'&&gh('repos/qxxiit/qxxiit.github.io','--jq','.permissions.push')==='true')return kind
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
 if(kind==='gh-existing')return verify(kind)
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
 const viaCLI=kind==='gh'||kind==='gh-existing'
 const binary=viaCLI?cli():null
 const helper=viaCLI?'!'+binary+' auth git-credential':'osxkeychain'
 const flags=['-c','credential.helper=','-c','credential.helper='+helper,'-c','core.hooksPath=/dev/null','-c','http.followRedirects=false']
 function invoke(args,input){
  return execFileSync('/usr/bin/git',[...flags,...args],{cwd:tmp,env:env(kind),input,timeout:75000,maxBuffer:64000000,stdio:['pipe','pipe','pipe']})
 }
 const git=(...args)=>invoke(args).toString().trim()
 try{
  if(!fixture&&!viaCLI&&!['mac','ssh'].includes(kind))stop('GitHub에 먼저 연결하세요.')
  if(viaCLI&&!fixture)verify(kind,binary)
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
function checkVersion(repo,key,expected,pending){
 const version=repo.entries.get(key)||null,prior=pending?.previous
 if(version===(expected||null))return false
 if(version&&prior?.name===key&&prior.version===version&&prior.expected===(expected||null))return true
 stop('다른 버전이 GitHub에 있어요. 원격 글을 덮어쓰지 않았습니다. 초안은 이 Mac에 남아 있습니다.')
}
function stage(pending,name,expected,bytes){
 const version=oid(bytes)
 pending?.stage({name,expected:expected||null,version})
 return version
}
function publicFiles(repo,p,key,layout){
 const out=path.join(repo.tmp,'builder')
 fs.mkdirSync(path.join(out,'posts'),{recursive:true})
 for(const f of ['assets','vendor','locked-fragment.html','render.mjs'])fs.cpSync(path.join(source,f),path.join(out,f),{recursive:true})
 const modules=fs.readdirSync(path.join(source,'assets')).filter(f=>f.endsWith('.mjs')).map(f=>'assets/'+f)
 for(const file of ['build.mjs','archive.mjs','render.mjs','home.mjs','assets/reading-time.js',...modules]){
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
  targets=[key+'.html','index.html','notes.html','catalog.js','research.html','studio.html','playground.html','about.html','feed.xml','sitemap.xml','search.js']
 }
 const cwd=process.cwd()
 try{process.chdir(out);build(false)}finally{process.chdir(cwd)}
 for(const name of targets){
  const bytes=fs.readFileSync(path.join(out,'dist',name))
  if(oid(bytes)!==repo.entries.get(name))files.set(name,bytes)
 }
 return files
}
export function publishHome(config,expected,kind,fixture,pending){
 const repo=checkout(kind,fixture)
 try{
  checkVersion(repo,'_src/home.json',expected,pending)
  const files=publicFiles(repo,null,null,config)
  const version=stage(pending,'_src/home.json',expected,files.get('_src/home.json'))
  const sha=repo.commit(files,'Update homepage and CV')
  return {version,sha}
 }finally{repo.close()}
}
function checkPost({title,date,body}){
 const time=Date.parse(date+'T12:00:00Z')
 if(!title?.trim()||!body?.trim()||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==date)stop('제목과 날짜, 본문을 입력해 주세요.')
}
function requireRichContent(body,localImage){
 try{checkRichManuscript(body,{requireContent:true,localImage})}
 catch(error){stop(error.message)}
}
const storedFormat=post=>['text','rich'].includes(post.format)?{format:post.format}:{}
// Inspect the same rendered images as the locked reader. Markdown references,
// code examples and literal text are difficult to distinguish with a source regex.
function lockedImages(post){
 const images={}
 function original(ref){
  if(!/^\.\/media\/p\d+-\d+\.webp$/.test(ref))stop('잠긴 글에는 외부 사진 링크 대신 이미지 파일을 붙여 넣어 주세요.')
  const data=post.images?.[ref]
  if(!data||!/^RIFF[\s\S]{4}WEBP/.test(Buffer.from(data.slice(0,16),'base64').toString('latin1')))stop('보관된 사진을 확인할 수 없어요. 원본을 확인하거나 이미지를 다시 첨부하세요.')
  images[ref]=data
 }
 if(post.format==='rich'){
  requireRichContent(post.body,node=>original(node.src))
 }else{
  const {html}=render(post.body,true,post.format)
  for(const [,ref] of html.matchAll(/<img\b[^>]*\bdata-private="([^"]*)"/g)){
   if(/^data:image\/(png|jpeg|gif|webp|avif);base64,[a-zA-Z0-9+/]+={0,2}$/.test(ref))continue
   original(ref)
  }
 }
 return images
}
async function lockedBytes(row,recovered,repo){
 const {key,pass}=row
 const post=row.load()
 if(post.key!==key||post.secret!==true)stop('잠긴 글만 발행할 수 있어요.')
 checkPost(post)
 if(post.format==='rich'){
  // An old reader would display the serialized document as Markdown.
  for(const file of ['render.mjs','assets/rich.mjs','assets/charts.mjs','assets/locked.js','assets/labs.js']){
   if(repo.entries.get(file)!==oid(fs.readFileSync(path.join(source,file))))stop('블로그와 앱의 서식 버전이 달라요. 최신 버전을 확인하세요.')
  }
 }
 const {title,body,date,subject}=post
 const records=[{title,body,date,subject,images:lockedImages(post),...storedFormat(post)}]
 delete post.images
 if(recovered){
  try{
   if(JSON.stringify(await decrypt(key,recovered,pass))===JSON.stringify(records))return recovered
  }catch{}
  stop('이전에 발행된 글이 있습니다. 해당 글에서 비밀번호와 변경 사항을 개별 확인해 주세요.')
 }
 const data=Buffer.from(await encrypt(key,records,pass))
 if(JSON.stringify(await decrypt(key,data,pass))!==JSON.stringify(records))stop('잠긴 본문을 검증하지 못했어요.')
 return data
}
export async function publishLocked(rows,kind,notice=()=>{},fixture,batch=false){
 for(const {key,pass,confirm} of rows){
  if(!idPattern.test(key)||key==='owner'||(batch&&!/^[ps]\d{2}$/.test(key)))stop('잘못된 글 번호입니다.')
  if(typeof pass!=='string'||!pass.trim()||pass!==confirm||pass.length>256)stop(key+' · 두 비밀번호가 일치하는지 확인하세요.')
 }
 notice({message:'GitHub의 최신 잠긴 글 목록을 확인하는 중…'})
 const repo=checkout(kind,fixture)
 try{
  if(repo.entries.get('assets/decrypt.mjs')!==oid(fs.readFileSync(path.join(source,'assets/decrypt.mjs'))))stop('잠긴 글 뷰어 버전이 변경되었습니다.')
  const ids=JSON.parse(repo.read('protected-index.json'))
  if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!idPattern.test(id)))stop('잠긴 글 목록을 확인할 수 없어요.')
  const targets=rows.map(row=>{
   const name='sealed/'+row.key+'.bin'
   const recovered=checkVersion(repo,name,row.expected,row.pending)
   if(batch&&(row.expected||(ids.includes(row.key)&&!recovered)))stop('이미 등록된 글을 목록에서 제외하세요.')
   return {row,name,recovered}
  })
  const files=new Map(),items=[]
  for(const {row,name,recovered} of targets){
   const {key,expected,pending}=row
   notice({message:(items.length+1)+' / '+rows.length+' · 제목과 본문, 이미지를 잠그고 확인하는 중…'})
   let data
   try{data=await lockedBytes(row,batch&&recovered?repo.read(name):null,repo)}
   catch(error){stop(key+' · '+(error.forEditor?error.message:'글과 첨부 파일을 확인하세요.'))}
   files.set(name,data)
   items.push({key,version:stage(pending,name,expected,data),link:'https://qxxiit.github.io/locked.html#'+key})
  }
  files.set('protected-index.json',Buffer.from(JSON.stringify([...new Set([...ids,...items.map(p=>p.key)])].sort())))
  notice({message:'확인한 잠긴 글을 GitHub에 발행하는 중…'})
  const sha=repo.commit(files,'Publish password-protected articles')
  return {sha,items}
 }finally{repo.close()}
}
export async function publish({key,post,secret,expected,kind,pass,confirm,slug},notice=()=>{},fixture,pending){
 if(secret){
  const {sha,items}=await publishLocked([{key,pass,confirm,expected,pending,load:()=>post}],kind,notice,fixture)
  return {sha,...items[0]}
 }
 checkPost(post)
 const {title,date,body,tag,subject,summary,created}=post
 if(!slugOk(slug))stop('주소에는 소문자, 숫자와 하이픈만 사용할 수 있습니다.')
 const name='_src/posts/'+slug+'.md'
 notice({message:'GitHub의 최신 글을 확인하는 중…'})
 const repo=checkout(kind,fixture)
 try{
  const recovered=checkVersion(repo,name,expected,pending)
  if(!expected&&!recovered&&repo.entries.has(slug+'.html'))stop('이미 사용 중인 글 주소입니다.')
  if(post.format==='text'){
   for(const [,,ref] of body.matchAll(textImageLine)){
    if(ref.startsWith('attachment:')||(ref.startsWith('./media/')&&!repo.entries.has(ref.slice(2))))stop('사진을 찾을 수 없어요. 이미지를 다시 첨부해 주세요.')
   }
  }
  if(post.format==='rich')requireRichContent(body,node=>{
   if(!repo.entries.has(node.src.slice(2)))stop('사진을 찾을 수 없어요. 이미지를 다시 첨부해 주세요.')
  })
  const files=publicFiles(repo,{title,date,tag,subject,summary,body,...storedFormat(post),...(created?{created:date+created.slice(10)}:{}),...(post.originalId?{originalId:post.originalId}:{})},slug)
  const version=stage(pending,name,expected,files.get(name))
  notice({message:'GitHub에 발행하는 중…'})
  const sha=repo.commit(files,'Publish '+slug)
  return {sha,version,link:'https://qxxiit.github.io/'+slug+'.html'}
 }finally{repo.close()}
}
