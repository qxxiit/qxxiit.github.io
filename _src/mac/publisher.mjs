import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {execFileSync,spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {normalizeHome} from '../home.mjs'
import {build,slugOk,archiveReading} from '../build.mjs'
import {readSourceKey,sealSource,openSource} from '../post-source.mjs'
import {render,textImageLine} from '../render.mjs'
import {encrypt,decrypt} from '../assets/decrypt.mjs'
import {publicProof} from './deployment.mjs'
import {checkRichManuscript,normalizePostOptions,publishPostOptions,readingOptions} from './writing.mjs'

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
const postsDir='_src/posts/'
function checkout(kind,fixture,withPosts=false){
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
  // Receipts and drafts use the original Markdown blob ID. Expose that
  // version in memory only, even if the ciphertext has been re-encrypted.
  const entries=new Map(),sources=new Map()
  let sourceKey
  const keyForPosts=()=>{
   try{return sourceKey??=readSourceKey()}
   catch{stop('공개 원고 암호화 키를 찾거나 읽을 수 없어요. 이 Mac의 키 백업을 확인하세요.')}
  }
  for(const row of invoke(['ls-tree','-r','-z',parent]).toString().split('\0')){
   if(!row)continue
   const i=row.indexOf('\t'),key=row.slice(i+1)
   const [mode,type,sha]=row.slice(0,i).split(' ')
   if(key==='_src/posts')stop('GitHub의 공개 원고 폴더 경로를 확인하세요.')
   if(!key.startsWith(postsDir)){entries.set(key,sha);continue}
   const slug=key.slice(postsDir.length).match(/^([a-z0-9-]+)\.md\.enc$/)?.[1]
   if(!slugOk(slug)||type!=='blob'||mode!=='100644')stop('GitHub의 공개 원고 폴더에 암호화된 원고 이외의 파일이 있어요. 발행을 중단했습니다.')
   // Login and ordinary locked-only commits leave the source tree untouched.
   if(!withPosts)continue
   const plain=postsDir+slug+'.md',cipher=invoke(['cat-file','blob',sha]),secret=keyForPosts()
   let bytes
   try{bytes=openSource(slug,cipher,secret)}
   catch{stop('공개 원고를 열 수 없어요. 원고 암호화 키와 GitHub 파일을 확인하세요.')}
   sources.set(plain,bytes)
   entries.set(plain,oid(bytes))
  }
  const read=key=>{
   if(!entries.has(key))stop('블로그 파일을 찾지 못했습니다.')
   return sources.get(key)??invoke(['cat-file','blob',entries.get(key)])
  }
  function commit(files,subject){
   for(const [name,content] of files){
    let key=name,bytes=content
    if(name.startsWith(postsDir)){
     const slug=name.slice(postsDir.length).match(/^([a-z0-9-]+)\.md$/)?.[1]
     if(!withPosts||!slugOk(slug))stop('공개 원고 경로를 확인하세요.')
     key=name+'.enc'
     if(content!==null){
      // Never write a plaintext source object, even to the temporary Git database.
      if(sources.get(name)?.equals(content))continue
      const secret=keyForPosts()
      try{
       bytes=sealSource(slug,content,secret)
       if(!openSource(slug,bytes,secret).equals(content))throw Error()
      }catch{stop('공개 원고 암호화를 검증할 수 없어요. 발행을 중단했습니다.')}
     }
    }
    if(bytes===null){
     if(entries.has(name))git('update-index','--force-remove','--',key)
     continue
    }
    const sha=invoke(['hash-object','-w','--stdin'],bytes).toString().trim()
    git('update-index','--add','--cacheinfo','100644,'+sha+','+key)
   }
   const tree=git('write-tree')
   if(tree===git('rev-parse',parent+'^{tree}'))return {sha:parent,unchanged:true}
   const sha=git('-c','user.name=qxxiit','-c','user.email=qxxiit@users.noreply.github.com','commit-tree',tree,'-p',parent,'-m',subject)
   try{git('push','--quiet',url,sha+':refs/heads/master')}catch{stop('발행 실패. 로그인 권한과 네트워크를 확인하세요. 다른 변경이 먼저 도착했다면 다시 시도하세요.')}
   return {sha,unchanged:false}
  }
  return {url,git,close,entries,read,tmp,commit}
 }catch(e){close();if(e.forEditor)throw e;stop('GitHub 저장소에 연결할 수 없습니다. 네트워크 또는 Git 인증을 확인하세요.')}
}
const idPattern=/^(owner|[ps](?:\d\d|[a-f0-9]{24})|n[a-f0-9]{24})$/
const oldLecture='CSE/2026-05-09-CSED232-Principles-of-Software-Construction/index.html'
const publicNames=['index.html','notes.html','catalog.js','research.html','studio.html','playground.html','about.html','feed.xml','sitemap.xml','search.js']
const allowedPhoto=/^\.\/media\/p\d+-\d+\.webp$/
function lockIndex(repo){
 const ids=JSON.parse(repo.read('protected-index.json'))
 if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!idPattern.test(id)))stop('잠긴 글 목록을 확인할 수 없어요.')
 return new Set(ids)
}
function indexBytes(ids){return Buffer.from(JSON.stringify([...ids].sort()))}
// A failed push and a lost success acknowledgement are different. Only
// accept a retry if the same old entry is gone and our target version matches.
function checkOrigin(repo,from,recovered,ids,conflict='기존 글이 GitHub에서 변경되었습니다. 공개 범위를 바꾸지 않았어요.'){
 if(!from)return
 const {name,version,id}=from
 if(!version||!name||!((!id&&slugOk(from.slug)&&name==='_src/posts/'+from.slug+'.md')||
     (id&&id!=='owner'&&idPattern.test(id)&&name==='sealed/'+id+'.bin')))stop('기존 발행 위치를 확인하세요.')
 const valid=recovered?!repo.entries.has(name):repo.entries.get(name)===version
 if(!valid||(id&&ids.has(id)===recovered))stop(conflict)
}
function liveTarget(post,expected){
 if(!post.liveVisibility)return null
 const slug=post.liveSlug||post.slug
 return post.liveVisibility==='public'?{name:'_src/posts/'+slug+'.md',version:expected,slug}:
  {name:'sealed/'+post.liveId+'.bin',version:expected,id:post.liveId}
}
function origin(post,expected){
 const from=liveTarget(post,expected)
 return from&&(post.visibility!==post.liveVisibility||from.slug&&from.slug!==post.slug)?from:null
}
export function pendingTarget(prior){
 if(!prior||prior.action||typeof prior.name!=='string')return null
 const slug=/^_src\/posts\/([a-z0-9-]+)\.md$/.exec(prior.name)?.[1]
 if(slugOk(slug))return {slug,visibility:'public'}
 const id=/^sealed\/([a-z0-9]+)\.bin$/.exec(prior.name)?.[1]
 if(id&&id!=='owner'&&idPattern.test(id))return {id,visibility:id.startsWith('s')?'private':'protected'}
 return null
}
// A receipt can be the only local record of a successful first publication.
// Resolve it against the very same Git tree as the next push. Persist the
// recovered location before another attempt can replace its receipt.
function reconcileTarget(repo,post,prior,target,saveLocation){
 const conflict='이전 발행 결과와 GitHub 상태가 달라요. 공개 범위나 주소를 바꾸지 않았습니다. GitHub에서 이전 글과 발행 주소를 확인해 주세요.'
 const old=liveTarget(post,post.version)
 const moving=old&&old.name!==prior.name
 const current=repo.entries.get(prior.name)??null
 const ids=target.id||old?.id?lockIndex(repo):null
 if(!blobVersion(prior.version)||!saveLocation)stop(conflict)
 if(old?.name===prior.name&&old.version===prior.version&&current===prior.version)return
 if(prior.expected!==(moving?null:old?.version??null))stop(conflict)
 if(target.id?ids.has(target.id)!==!!current:repo.entries.has(target.slug+'.html')!==!!current)stop(conflict)
 if(current===prior.expected){
  // The attempted change did not reach Git. Its original must still exist.
  if(moving)checkOrigin(repo,old,false,ids,conflict)
  return
 }
 if(current!==prior.version)stop(conflict)
 if(moving){
  checkOrigin(repo,old,true,ids,conflict)
  if(old.slug&&repo.entries.has(old.slug+'.html'))stop(conflict)
 }
 const unpin=prior.unpin
 saveLocation({...target,version:current},unpin&&blobVersion(unpin.before)&&blobVersion(unpin.after)&&
  repo.entries.get('_src/home.json')===unpin.after?unpin:undefined)
}
function checkVersion(repo,key,expected,pending){
 const version=repo.entries.get(key)||null,prior=pending?.previous
 if(version===(expected||null))return false
 if(version&&prior?.name===key&&prior.version===version&&prior.expected===(expected||null))return true
 stop('다른 버전이 GitHub에 있어요. 원격 글을 덮어쓰지 않았습니다. 초안은 이 Mac에 남아 있습니다.')
}
function stage(pending,name,expected,bytes,unpin){
 const version=oid(bytes)
 pending?.stage({name,expected:expected||null,version,unpin})
 return version
}
// These references are generated by the page picker. Never search and
// replace user-authored prose or links when a manuscript changes scope.
export function dropPlacement(config,slug,replacement){
 let changed=false
 const update=items=>replacement?[...new Set(items.map(value=>value===slug?replacement:value))]:items.filter(value=>value!==slug)
 if(config.pin===slug){config.pin=replacement||'';changed=true}
 const notes=config.pages?.notes
 if(Array.isArray(notes?.guides)){
  notes.guides=notes.guides.filter(group=>{
   if(!group.posts.includes(slug))return true
   group.posts=update(group.posts)
   changed=true
   // Discard the heading too if this was the group's last public post.
   return group.posts.length>0
  })
 }
 for(const page of Object.values(config.pages||{})){
  if(page.captions&&Object.hasOwn(page.captions,slug)){
   if(replacement)page.captions[replacement]=page.captions[slug]
   delete page.captions[slug]
   changed=true
  }
  for(const key of ['order','hidden']){
   if(!Array.isArray(page[key])||!page[key].includes(slug))continue
   page[key]=update(page[key])
   changed=true
  }
 }
 return changed
}
export function checkPlacements(config,isPublished){
 if(config.pin&&!isPublished(config.pin))stop('공개 글만 고정할 수 있어요.')
 for(const group of config.pages?.notes?.guides||[]){
  if(!group.posts.every(isPublished))stop('페이지 · 추천 학습 순서에 공개되지 않은 글이 있어요. 해당 글을 빼거나 먼저 공개 발행하세요.')
 }
 for(const page of Object.values(config.pages||{})){
  if(![...(page.order||[]),...(page.hidden||[]),...Object.keys(page.captions||{})].every(isPublished)){
   stop('페이지 · 목록에 공개되지 않은 글이 있어요. 해당 글을 빼거나 먼저 공개 발행하세요.')
  }
 }
}
// The layout may produce content-addressed thumbnails. Never stage the rest
// of dist/media, or replace an author's unrelated file with a colliding name.
const studioPhoto=/^media\/studio-([a-f0-9]{64})\.(?:webp|png|jpg)$/
const photoDigest=bytes=>createHash('sha256').update(bytes).digest('hex')
function studioPhotos(repo,out,files){
 const dir=path.join(out,'dist/media')
 const stale=new Set([...repo.entries.keys()].filter(name=>studioPhoto.test(name)))
 if(fs.existsSync(dir))for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const name='media/'+entry.name,match=studioPhoto.exec(name)
  if(!match||!entry.isFile())stop('Studio 이미지 경로를 확인하세요.')
  const bytes=fs.readFileSync(path.join(dir,entry.name))
  if(photoDigest(bytes)!==match[1])stop('Studio 이미지 파일을 확인하세요.')
  if(stale.delete(name)){
   if(repo.entries.get(name)!==oid(bytes))stop('같은 주소에 다른 이미지가 있어요. Studio 이미지를 확인하세요.')
  }else files.set(name,bytes)
 }
 if(!stale.size)return
 // Check the incoming settings and rendered pages, plus every retained file
 // in this exact remote revision. A post or CV can still link to an old image.
 const referenced=new Set()
 const scan=text=>{
  for(const [file] of text.matchAll(/studio-[a-f0-9]{64}\.(?:webp|png|jpg)/g))referenced.add('media/'+file)
 }
 for(const [name,bytes] of files)if(bytes&&!studioPhoto.test(name))scan(bytes.toString())
 // git grep can no longer see references inside encrypted sources.
 for(const name of repo.entries.keys())if(name.startsWith(postsDir))scan(repo.read(name).toString())
 try{
  const excludes=[...files.keys()].filter(name=>!studioPhoto.test(name)).map(name=>':(exclude)'+name)
  scan(repo.git('grep','-I','-h','-o','-E','studio-[a-f0-9]{64}[.](webp|png|jpg)','HEAD','--','.',...excludes))
 }catch(error){
  if(error.status!==1)stop('이전 Studio 사진을 사용 중인 글을 확인할 수 없어요.')
 }
 for(const name of stale){
  if(!referenced.has(name)&&photoDigest(repo.read(name))===studioPhoto.exec(name)[1])files.set(name,null)
 }
}
function publicReadingOptions(post){
 const inherited=archiveReading(post),overrides=readingOptions({...inherited,...post},true)
 for(const [key,ref] of Object.entries(inherited)){
  // No metadata churn for an inherited choice. Null records an explicit
  // removal so a fresh checkout will not silently reconnect the two notes.
  if(!overrides[key])overrides[key]=null
  else if(isDeepStrictEqual(overrides[key],ref))delete overrides[key]
 }
 return overrides
}
function comparableMetadata(meta,slug){
 const reading=readingOptions({...archiveReading({...meta,slug}),...meta})
 return {tag:'',subject:'',summary:'',format:'markdown',...meta,...normalizePostOptions(meta),...reading}
}
function publicSource(repo,name,post,rename){
 const {body,...meta}=post
 let original={}
 if(repo.entries.has(name)){
  // Retain custom frontmatter from this public version, never arbitrary
  // fields on a local draft. Removed options must disappear when reset.
  const bytes=repo.read(name),source=bytes.toString()
  const header=/^---\r?\n(.*?)\r?\n---\r?\n/.exec(source)
  if(!header)stop('발행된 글의 속성을 읽을 수 없어요.')
  original=JSON.parse(header[1])
  const previous={...original}
  const identity=['postId','headingRefs','headingSeq']
  for(const key of ['format',...identity,...Object.keys(normalizePostOptions()),...Object.keys(readingOptions({}))])delete original[key]
  // A no-op publication must not reseal a legacy manuscript merely to
  // materialize its derived identifiers. Renames always persist identity.
  if(!rename&&source.slice(header[0].length)===body){
   const next={...original,...meta}
   if(!previous.postId)for(const key of identity)if(!Object.hasOwn(previous,key))delete next[key]
   const slug=name.slice(postsDir.length,-3)
   if(isDeepStrictEqual(comparableMetadata(previous,slug),comparableMetadata(next,slug)))return bytes
  }
 }
 return Buffer.from('---\n'+JSON.stringify({...original,...meta})+'\n---\n'+body)
}
function publicFiles(repo,p,key,layout,photos,renameFrom){
 const withdraw=!layout&&!p&&slugOk(key)
 const leaving=withdraw?key:renameFrom
 const out=path.join(repo.tmp,'builder')
 const sources=new Map()
 fs.mkdirSync(out,{recursive:true})
 for(const f of ['assets','vendor','locked-fragment.html','render.mjs'])fs.cpSync(path.join(source,f),path.join(out,f),{recursive:true})
 const modules=fs.readdirSync(path.join(source,'assets')).filter(f=>/\.(m?js|css)$/.test(f)).map(f=>'assets/'+f)
 for(const file of ['build.mjs','post-source.mjs','archive.mjs','render.mjs','home.mjs','locked-fragment.html',...modules]){
  if(repo.entries.get('_src/'+file)!==oid(fs.readFileSync(path.join(source,file))))stop('블로그 생성기가 변경됐습니다. 최신 편집 앱을 사용해 주세요.')
 }
 for(const f of repo.entries.keys()){
  const m=f.match(/^_src\/posts\/([a-z0-9-]+)\.md$/)
  if(m&&slugOk(m[1])&&m[1]!==leaving)sources.set(m[1],repo.read(f))
 }
 const files=new Map()
 let home=layout?Buffer.from(JSON.stringify(normalizeHome(layout),null,2)+'\n'):repo.read('_src/home.json')
 if(leaving){
  files.set(postsDir+leaving+'.md',null)
  files.set(leaving+'.html',null)
  if(leaving==='csed232-lecture-8')files.set(oldLecture,null)
  const state=JSON.parse(home)
  if(dropPlacement(state,leaving,renameFrom?key:undefined)){
   home=Buffer.from(JSON.stringify(state,null,2)+'\n')
   files.set('_src/home.json',home)
  }
 }
 fs.writeFileSync(path.join(out,'home.json'),home)
 let targets
 if(layout){
  checkPlacements(layout,slug=>slugOk(slug)&&repo.entries.has('_src/posts/'+slug+'.md'))
  files.set('_src/home.json',home)
  targets=['index.html','cv.html','about.html','research.html','notes.html','playground.html','studio.html','catalog.js']
 }else if(withdraw){
  targets=[...publicNames]
  // Only withdraw image files that are owned solely by this article. Keep
  // assets still embedded by another published post, home layout or CV.
  if(repo.entries.has(key+'.html')){
   const html=repo.read(key+'.html').toString()
   const names=new Set(Array.from(html.matchAll(/<img\b[^>]*\bsrc="\.\/(media\/p\d+-\d+\.webp)"/g),m=>m[1]))
   if(names.size){
    const others=[home,...sources.values()]
    for(const name of names)if(!others.some(data=>data.includes(name)))files.set(name,null)
   }
  }
 }else{
  const raw=publicSource(repo,postsDir+(renameFrom||key)+'.md',p,!!renameFrom)
  sources.set(key,raw)
  files.set('_src/posts/'+key+'.md',raw)
  targets=[key+'.html',...publicNames]
  if(key==='csed232-lecture-8')targets.push(oldLecture)
 }
 // Forward previews, reading order and backlinks live in the article HTML.
 // Refresh existing pages from this same authenticated snapshot, never the
 // local working drafts. The final blob check stages only changed pages.
 if(!layout)for(const slug of sources.keys()){
  if(slug!==key&&repo.entries.has(slug+'.html'))targets.push(slug+'.html')
 }
 const headers=new Map()
 function readPhoto(file,page){
  if(!targets.includes(page+'.html')||!allowedPhoto.test('./'+file))return
  if(photos?.has(file))return photos.get(file)
  if(!repo.entries.has(file))return
  if(!headers.has(file))headers.set(file,Buffer.from(repo.read(file).subarray(0,30)))
  return headers.get(file)
 }
 const cwd=process.cwd()
 try{
  process.chdir(out)
  const revisions=build(false,sources,readPhoto)
  // The editor publishes pages and indexes but never installs static assets.
  // Compare the final, bundled bytes to the actual Pages tree at this commit.
  for(const name of revisions.keys()){
   if(name==='catalog.js'||name==='search.js')continue
   if(repo.entries.get(name)!==oid(fs.readFileSync('dist/'+name)))stop('사이트 파일과 편집 앱의 버전이 달라요. 최신 앱과 블로그 배포 상태를 확인하세요.')
  }
 }
 catch(error){
  if(['POST_LINK_PRIVATE','POST_LINK_SECTION','POST_LINK_INVALID'].includes(error.code)){
   if(leaving)stop('공개된 글이 이 글을 참조하고 있어요. 먼저 해당 글의 링크를 수정하세요.')
   stop('공개할 수 없는 글이나 소제목에 연결되어 있어요. 본문과 먼저 읽기, 이어 읽기 링크를 확인하세요.')
  }
  throw error
 }finally{process.chdir(cwd)}
 // Updating the public catalog or search data changes their URL on every page.
 // Only refresh those references in non-target pages, preserving other edits.
 const refs=/\b(?:src="catalog|data-search="search)\.js\?v=[a-f0-9]{12}"/g
 const current=fs.readFileSync(path.join(out,'dist/index.html'),'utf8').match(refs)
 if(current?.length!==2)stop('검색 색인 버전을 확인할 수 없어요.')
 const other=['cv.html','locked.html','404.html',...Array.from(sources.keys(),slug=>slug+'.html')]
 for(const name of other){
  if(targets.includes(name)||!repo.entries.has(name))continue
  const original=repo.read(name).toString()
  const next=original.replace(refs,ref=>current.find(v=>v.split('?')[0]===ref.split('?')[0])??ref)
  if(next!==original)files.set(name,Buffer.from(next))
 }
 for(const name of targets){
  const bytes=fs.readFileSync(path.join(out,'dist',name))
  if(oid(bytes)!==repo.entries.get(name))files.set(name,bytes)
 }
 if(layout)studioPhotos(repo,out,files)
 return files
}
export function publishHome(config,expected,kind,fixture,pending){
 const repo=checkout(kind,fixture,true)
 try{
  checkVersion(repo,'_src/home.json',expected,pending)
  const files=publicFiles(repo,null,null,config)
  const version=stage(pending,'_src/home.json',expected,files.get('_src/home.json'))
  return {version,...repo.commit(files,'Update blog')}
 }finally{repo.close()}
}
const blobVersion=value=>typeof value==='string'&&/^[0-9a-f]{40}$/.test(value)
// Withdrawal targets the acknowledged publication, even when an unpublished
// draft changes scope. Never send the draft, its title or its images to Git.
export function withdrawPost(post,kind,notice=()=>{},fixture,pending){
 const {liveVisibility:scope,liveId:id,version}=post??{}
 const slug=post?.liveSlug||post?.slug
 const isPublic=scope==='public'
 const validTarget=isPublic?slugOk(slug)&&id==null:
  typeof id==='string'&&id!=='owner'&&idPattern.test(id)&&scope===(id.startsWith('s')?'private':'protected')
 if(!validTarget||post.key==='owner'||!blobVersion(version))stop('기존 발행 위치와 버전을 확인하세요.')
 const name=isPublic?postsDir+slug+'.md':'sealed/'+id+'.bin'
 const prior=pending?.previous
 if(prior!=null&&(prior.action!=='withdraw'||prior.name!==name||prior.expected!==version)){
  stop('이전 발행 결과를 확인할 수 없어요. 먼저 해당 글의 발행을 완료하세요.')
 }
 notice({message:'GitHub에서 발행된 글의 버전을 확인하는 중…'})
 const repo=checkout(kind,fixture,isPublic)
 try{
  const ids=isPublic?null:lockIndex(repo)
  const recovered=!!prior&&!repo.entries.has(name)
  const conflict='GitHub에 다른 버전이 있거나 발행 상태가 변경되었습니다. 글을 삭제하지 않았어요.'
  checkOrigin(repo,isPublic?{name,version,slug}:{name,version,id},recovered,ids,conflict)
  let files,unpin
  if(recovered){
   // The prior push may have succeeded before the app received its reply.
   // A surviving URL or index entry means the withdrawal is incomplete.
   if(isPublic&&(repo.entries.has(slug+'.html')||(slug==='csed232-lecture-8'&&repo.entries.has(oldLecture))))stop(conflict)
   if(isPublic&&blobVersion(prior.unpin?.before)&&blobVersion(prior.unpin.after)&&
      repo.entries.get('_src/home.json')===prior.unpin.after)unpin={before:prior.unpin.before,after:prior.unpin.after}
   return {unchanged:true,sha:repo.git('rev-parse','HEAD'),unpin}
  }
  if(isPublic){
   files=publicFiles(repo,null,slug)
   if(files.has('_src/home.json'))unpin={before:repo.entries.get('_src/home.json'),after:oid(files.get('_src/home.json'))}
  }else{
   ids.delete(id)
   files=new Map([[name,null],['protected-index.json',indexBytes(ids)]])
  }
  pending?.stage({action:'withdraw',name,expected:version,unpin})
  notice({message:'블로그에서 발행한 글을 내리는 중…'})
  return {...repo.commit(files,'Update blog'),unpin}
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
 if(post.key!==(row.localKey??key)||post.secret!==true)stop('잠긴 글만 발행할 수 있어요.')
 checkPost(post)
 if(post.format==='rich'||post.format!=='text'&&/^ {0,3}(?:\x60{3,}|~{3,})[ \t]*qx-widget\s*$/m.test(post.body)){
  // An old reader would display the document or widget specification as text.
  for(const file of ['render.mjs','assets/demo.mjs','assets/rich.mjs','assets/charts.mjs','assets/locked.js','assets/labs.js']){
   if(repo.entries.get(file)!==oid(fs.readFileSync(path.join(source,file))))stop('블로그와 앱의 서식 버전이 달라요. 최신 버전을 확인하세요.')
  }
 }
 const {title,body,date,subject,tag,summary,postId,headingRefs,headingSeq}=post
 const records=[{title,body,date,subject,postId,headingRefs,headingSeq,images:lockedImages(post),...storedFormat(post),
  ...(tag?{tag}:{}),...(summary?{summary}:{}),...publishPostOptions(post),...readingOptions(post,true)}]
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
export async function publishLocked(rows,kind,notice=()=>{},fixture,batch=false,snapshot){
 for(const {key,pass,confirm} of rows){
  if(!idPattern.test(key)||key==='owner')stop('잘못된 글 번호입니다.')
  if(typeof pass!=='string'||!pass.trim()||pass!==confirm||pass.length>256)stop(key+' · 두 비밀번호가 일치하는지 확인하세요.')
 }
 notice({message:'GitHub의 최신 잠긴 글 목록을 확인하는 중…'})
 if(batch&&rows.some(r=>!/^[ps]\d{2}$/.test(r.localKey??r.key)))stop('이전할 글 번호를 확인하세요.')
 if(new Set(rows.map(row=>row.key)).size!==rows.length)stop('잠긴 글 주소가 중복됩니다.')
 const repo=snapshot??checkout(kind,fixture,rows.some(row=>row.from?.slug))
 try{
  if(repo.entries.get('assets/decrypt.mjs')!==oid(fs.readFileSync(path.join(source,'assets/decrypt.mjs'))))stop('잠긴 글 뷰어 버전이 변경되었습니다.')
  const ids=lockIndex(repo)
  const targets=rows.map(row=>{
   const name='sealed/'+row.key+'.bin'
   if(batch&&row.pending?.previous&&row.pending.previous.name!==name)stop('이전 발행 주소가 달라요. 해당 글을 열어 개별 발행으로 확인해 주세요.')
   const recovered=checkVersion(repo,name,row.expected,row.pending)
   checkOrigin(repo,row.from,recovered,ids)
   if(batch&&row.expected)stop('이미 등록된 글을 목록에서 제외하세요.')
   if(ids.has(row.key)!==!!(row.expected||recovered))stop('잠긴 글 목록이 달라졌습니다. 발행 상태를 확인하세요.')
   return {row,name,recovered}
  })
  const files=new Map(),items=[]
  for(const {row,name,recovered} of targets){
   const {key,expected,pending}=row
   notice({message:(items.length+1)+' / '+rows.length+' · 제목과 본문, 이미지를 잠그고 확인하는 중…'})
   let data
   try{data=await lockedBytes(row,batch&&recovered?repo.read(name):null,repo)}
   catch(error){stop(key+' · '+(error.forEditor?error.message:'글과 첨부 파일을 확인하세요.'))}
   // Keep the homepage revision in the same receipt as the withdrawal,
   // including when Git accepted the push but the app lost its response.
   let unpin=recovered&&row.from?.slug?pending?.previous?.unpin:undefined
   if(unpin&&repo.entries.get('_src/home.json')!==unpin.after)unpin=undefined
   if(row.from&&!recovered){
    if(row.from.id){
     files.set(row.from.name,null);ids.delete(row.from.id)
    }else{
     const changes=publicFiles(repo,null,row.from.slug)
     for(const [path,bytes] of changes)files.set(path,bytes)
     if(changes.has('_src/home.json'))unpin={before:repo.entries.get('_src/home.json'),after:oid(changes.get('_src/home.json'))}
    }
   }
   ids.add(key)
   files.set(name,data)
   items.push({key,version:stage(pending,name,expected,data,unpin),link:'https://qxxiit.github.io/locked.html#'+key,unpin})
  }
  files.set('protected-index.json',indexBytes(ids))
  notice({message:'확인한 잠긴 글을 GitHub에 발행하는 중…'})
  return {items,...repo.commit(files,'Update blog')}
 }finally{if(!snapshot)repo.close()}
}
export async function publish({key,post,secret,expected,kind,pass,confirm,slug},notice=()=>{},fixture,pending,saveLocation){
 const prior=pending?.previous
 const name=secret?'sealed/'+(post.lockId??key)+'.bin':postsDir+slug+'.md'
 let repo
 try{
  if(prior?.action==='withdraw'){
   // A rejected withdrawal can still be abandoned. The normal version and
   // origin checks below reject a committed withdrawal with a lost reply.
   if(prior.name!==liveTarget(post,expected)?.name||prior.expected!==expected)stop('이전 삭제 결과가 확인되지 않았어요. 먼저 휴지통으로 이동을 다시 시도해 주세요.')
  }else if(prior&&prior.name!==name){
   const target=pendingTarget(prior)
   if(!target)stop('이전 발행 주소를 확인할 수 없어요. GitHub의 원본과 이 Mac의 발행 기록을 확인해 주세요.')
   notice({message:'GitHub에서 이전 발행 결과를 확인하는 중…'})
   repo=checkout(kind,fixture,!secret||post.liveVisibility==='public'||!!target.slug)
   reconcileTarget(repo,post,prior,target,saveLocation)
   expected=post.version
  }
  return await publishCurrent({key,post,secret,expected,kind,pass,confirm,slug},notice,fixture,pending,repo)
 }finally{repo?.close()}
}
async function publishCurrent({key,post,secret,expected,kind,pass,confirm,slug},notice,fixture,pending,snapshot){
 const from=origin(post,expected)
 const targetVersion=from?null:expected
 if(secret){
  const row={key:post.lockId??key,localKey:key,from,pass,confirm,expected:targetVersion,pending,load:()=>post}
  const {items,...result}=await publishLocked([row],kind,notice,fixture,false,snapshot)
  return {...result,...items[0]}
 }
 checkPost(post)
 const {title,date,body,tag,subject,summary,created}=post
 if(!slugOk(slug))stop('주소에는 소문자, 숫자와 하이픈만 사용할 수 있습니다.')
 const name='_src/posts/'+slug+'.md'
 notice({message:'GitHub의 최신 글을 확인하는 중…'})
 const repo=snapshot??checkout(kind,fixture,true)
 try{
  const recovered=checkVersion(repo,name,targetVersion,pending)
  const ids=from?.id?lockIndex(repo):null
  checkOrigin(repo,from,recovered,ids,from?.slug?'기존 글이 GitHub에서 변경되었습니다. 주소를 바꾸지 않았어요.':undefined)
  if(!targetVersion&&!recovered&&repo.entries.has(slug+'.html'))stop('이미 사용 중인 글 주소입니다.')
  // Only materialize a referenced, resolved file from this manuscript.
  // Neither the image map supplied by the UI nor unrelated backup images
  // may enter the public tree, even during an approved privacy transition.
  const photos=new Map()
  const addPhoto=ref=>{
   if(!allowedPhoto.test(ref))stop('사진을 찾을 수 없어요. 이미지를 다시 첨부해 주세요.')
   const name=ref.slice(2),content=post.images?.[ref]
   if(!content&&repo.entries.has(name))return
   if(!content||!/^RIFF[\s\S]{4}WEBP/.test(Buffer.from(content.slice(0,16),'base64').toString('latin1')))stop('원래 사진을 찾을 수 없어요. 파일을 다시 첨부하세요.')
   const bytes=Buffer.from(content,'base64')
   if(repo.entries.has(name)){
    if(repo.entries.get(name)!==oid(bytes))stop('같은 주소에 다른 사진이 있어요. 파일을 직접 첨부하세요.')
   }else photos.set(name,bytes)
  }
  if(post.format==='text'){
   for(const [,,ref] of body.matchAll(textImageLine))if(!ref.startsWith('data:'))addPhoto(ref)
  }else if(post.format==='rich')requireRichContent(body,node=>addPhoto(node.src))
  else{
   const {html}=render(body,true,'markdown')
   for(const [,ref] of html.matchAll(/<img\b[^>]*\bdata-private="([^"]*)"/g)){
    if(ref.startsWith('attachment:')||ref.startsWith('./media/'))addPhoto(ref)
   }
  }
  const renameFrom=!recovered&&from?.slug
  const {postId,headingRefs,headingSeq}=post
  const files=publicFiles(repo,{title,date,tag,subject,summary,body,...storedFormat(post),...publishPostOptions(post),
   postId,headingRefs,headingSeq,...publicReadingOptions(post),
   ...(created?{created:date+created.slice(10)}:{}),...(post.originalId?{originalId:post.originalId}:{})},slug,null,photos,renameFrom)
  if(from?.id){
   ids.delete(from.id);files.set(from.name,null)
   files.set('protected-index.json',indexBytes(ids))
  }
  for(const [photo,bytes] of photos)files.set(photo,bytes)
  let unpin=recovered&&from?.slug?pending?.previous?.unpin:undefined
  if(unpin&&repo.entries.get('_src/home.json')!==unpin.after)unpin=undefined
  if(renameFrom&&files.has('_src/home.json'))unpin={before:repo.entries.get('_src/home.json'),after:oid(files.get('_src/home.json'))}
  const version=stage(pending,name,targetVersion,files.get(name),unpin)
  notice({message:'GitHub에 발행하는 중…'})
  const bytes=name=>files.get(name)??repo.read(name)
  const proof=publicProof(bytes(slug+'.html'),bytes('catalog.js'),slug)
  if(!proof)stop('발행할 글의 화면과 목록을 확인할 수 없어요.')
  return {...repo.commit(files,'Update blog'),version,proof,link:'https://qxxiit.github.io/'+slug+'.html',unpin}
 }finally{if(!snapshot)repo.close()}
}
