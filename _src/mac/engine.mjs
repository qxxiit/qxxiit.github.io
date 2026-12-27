import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline'
import {pathToFileURL} from 'node:url'
import {published,slugOk} from '../build.mjs'
import {storeFor} from '../access-store.mjs'
import {normalizeHome} from '../home.mjs'
import {titleIdea,migratedSource} from './writing.mjs'
import {validateRich} from '../assets/rich.mjs'
import {art} from '../archive.mjs'
import {loginInfo,login,oid,publish,publishHome,publishLocked,stop} from './publisher.mjs'

const base='.private/studio/'
const docs=base+'drafts/'
const profile=base+'profile.json'
const write=(path,object)=>{
 const temp=path+'.'+randomUUID()+'.tmp'
 try{
  fs.writeFileSync(temp,JSON.stringify(object),{mode:0o600,flag:'wx',flush:true})
  fs.renameSync(temp,path)
 }finally{fs.rmSync(temp,{force:true})}
}
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const idOK=k=>typeof k==='string'&&(/^[ps]\d\d$|^n[a-f0-9]{24}$/.test(k)||(k.startsWith('a-')&&slugOk(k.slice(2))))
const date=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const fields=['title','body','date','tag','subject','summary','slug']
const knownFormat=format=>['rich','text'].includes(format)?format:'markdown'
const blankRich=JSON.stringify({v:1,children:[]})
// Each native request runs in its own Node process. Keep the version check,
// remote write and local acknowledgement inside a single document lock.
async function withLock(key,work){
 if(key!=='home'&&!idOK(key))stop('잘못된 글 번호입니다.')
 const path=base+key+'.lock'
 try{
  if(process.platform==='darwin'&&fs.existsSync('/usr/bin/shlock')){
   // shlock claims the path atomically and recovers locks left by dead PIDs.
   execFileSync('/usr/bin/shlock',['-p',String(process.pid),'-f',path],{stdio:'ignore'})
  }else fs.writeFileSync(path,String(process.pid),{flag:'wx',mode:0o600})
 }catch{stop('다른 창에서 저장 또는 발행 중이에요. 잠시 후 다시 시도하세요.')}
 try{return await work()}finally{fs.rmSync(path,{force:true})}
}
// A successful push can lose its reply. Keep only blob IDs so a retry can
// recognize our own write without accepting unrelated remote changes.
function receipt(key){
 const file=base+key+'.pending.json'
 return {
  previous:fs.existsSync(file)?read(file):null,
  stage:info=>write(file,info),
  clear:()=>fs.rmSync(file,{force:true})
 }
}
const historyDir=key=>base+'history/'+key+'/'
function versions(key){
 const dir=historyDir(key)
 if(!fs.existsSync(dir))return []
 return fs.readdirSync(dir).filter(f=>/^\d+\.json$/.test(f)).map(f=>Number(f.slice(0,-5))).sort((a,b)=>b-a)
}
function snapshot(before,path){
 const {key,rev=0,images,link,...post}=before
 if(!post.title&&(!post.body||post.body===blankRich&&post.format==='rich'))return
 const dir=historyDir(key),target=dir+rev+'.json'
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 // Draft files are immutable after rename. A hard link avoids copying a
 // potentially large inline image every time autosave runs.
 if(!fs.existsSync(target)){
  if(fs.existsSync(path)){
   try{fs.linkSync(path,target)}
   catch(error){
    if(!['EPERM','ENOTSUP','EXDEV'].includes(error.code))throw error
    write(target,{...post,key,rev})
   }
  }else write(target,{...post,key,rev,updated:Date.now()})
 }
 // Select older checkpoints starting with the oldest so continuous typing
 // doesn't erase the starting point every time the five recent edits rotate.
 const files=versions(key).map(n=>{
  const file=dir+n+'.json'
  return {file,stat:fs.statSync(file)}
 })
 const keep=new Set(files.slice(0,5))
 let previous=-Infinity
 for(const entry of files.slice(5).reverse()){
  if(entry.stat.mtimeMs-previous<300000)continue
  keep.add(entry);previous=entry.stat.mtimeMs
 }
 let count=0,bytes=0
 for(const entry of files){
  const {file,stat:{size}}=entry
  if(!keep.has(entry)||count>=30||(count>0&&bytes+size>64*1024*1024)){
   fs.unlinkSync(file);continue
  }
  count++;bytes+=size
 }
}
export function desk(send=()=>{},fixture){
 fs.mkdirSync(docs,{mode:0o700,recursive:true})
 const store=storeFor()
 const basePosts=new Map(published().map(p=>['a-'+p.slug,p]))
 const hidden=new Map(store.list().filter(p=>p.id!=='owner').map(p=>[p.id,p]))
 const layoutFile=base+'home.json'
 const homeState=()=>fs.existsSync(layoutFile)?read(layoutFile):{config:normalizeHome(read('home.json')),version:oid(fs.readFileSync('home.json')),rev:0,draft:false}
 const profileInfo=()=>fs.existsSync(profile)?read(profile):{}
 const file=k=>docs+k+'.json'
 const url=p=>p.secret?'https://qxxiit.github.io/locked.html#'+p.key:'https://qxxiit.github.io/'+p.slug+'.html'
 function data(key,withImages=false,revision){
  if(!idOK(key))stop('잘못된 글 번호입니다.')
  if(revision!==undefined&&(!Number.isSafeInteger(revision)||revision<0))stop('저장 기록을 찾을 수 없어요.')
  const path=revision===undefined?file(key):historyDir(key)+revision+'.json'
  const fromDisk=fs.existsSync(path)
  if(!fromDisk&&revision!==undefined)stop('저장 기록을 찾을 수 없어요.')
  let p
  if(fromDisk)p=read(path)
  else if(basePosts.has(key)){
   const {slug,title,subject,date,tag,summary,body,created,originalId,format}=basePosts.get(key)
   p={key,slug,title,subject,date,tag,summary,body,created,originalId,format:knownFormat(format),secret:false,fixed:true,live:true,
    version:oid(fs.readFileSync('posts/'+slug+'.md'))}
  }else if(hidden.has(key)){
   const row=hidden.get(key)
   p={key,title:row.title,date:row.date,secret:true,group:row.group,slug:'',fixed:true,live:false}
   if(withImages)Object.assign(p,store.readDraft(key))
  }else stop('원고를 찾을 수 없어요.')
  if(p.key!==key||typeof p.secret!=='boolean'||(hidden.has(key)&&!p.secret))stop('원고와 공개 범위를 확인하세요.')
  if(withImages){
   if(hidden.has(key)&&!p.images)p.images=store.readDraft(key).images
   if(!p.secret&&basePosts.has(key)){
    p.images={}
    for(const [ref]of p.body.matchAll(/\.\/media\/p\d+-\d+\.webp/g)){
     if(fs.existsSync('../'+ref))p.images[ref]=fs.readFileSync('../'+ref).toString('base64')
    }
   }
  }
  return {...p,link:p.live?url(p):null}
 }
 function list(){
  const keys=new Set([...basePosts.keys(),...hidden.keys(),...fs.readdirSync(docs).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)).filter(idOK)])
  return [...keys].map(k=>{
   const {key,title,date,secret,group,live,draft,updated,slug,body,format,rev=0}=data(k)
   const suggestedTitle=title?.trim()?'':titleIdea(body,format||'markdown')
   return {key,title,date,secret,group,live,draft,updated,slug,rev,suggestedTitle}
  }).sort((a,b)=>(b.updated||0)-(a.updated||0)||String(b.date).localeCompare(String(a.date)))
 }
 function save(input){
  const before=data(input.key,hidden.has(input.key)&&!fs.existsSync(file(input.key)))
  const p={...before}
  if((input.rev||0)!==(p.rev||0))stop('다른 창에서 이 글이 바뀌었습니다. 원고를 복사한 뒤 다시 열어 주세요.')
  if(input.secret!==p.secret&&p.fixed)stop('이 글의 공개 범위는 고정되어 있습니다.')
  if(!p.fixed)p.secret=!!input.secret
  if(input.format!==undefined){
   if(!['text','markdown','rich'].includes(input.format))stop('글 형식을 확인하세요.')
   p.format=input.format
  }
  for(const f of fields){
   if(f==='slug'&&p.fixed)continue
   if(typeof input[f]!=='string')stop('글 입력값을 확인하세요.')
   p[f]=input[f]
  }
  if(Buffer.byteLength(p.body)>24000000)stop('본문이 24MB를 넘었습니다. 이미지를 줄여 주세요.')
  if(p.format==='rich'){
   try{validateRich(p.body)}catch{stop('원고 서식을 확인하세요. 기존 초안은 그대로 유지됩니다.')}
  }
  delete p.images;delete p.link
  p.draft=true;p.rev=(p.rev||0)+1;p.updated=Date.now()
  snapshot(before,file(p.key))
  write(file(p.key),p)
  return {rev:p.rev}
 }
 function acknowledge(p,result,pending){
  delete p.images
  Object.assign(p,{version:result.version,link:result.link,fixed:true,live:true,draft:false,rev:(p.rev||0)+1,updated:Date.now()})
  write(file(p.key),p)
  pending.clear()
  return {key:p.key,link:p.link,rev:p.rev}
 }
 async function publishBatch(input){
  if(!Array.isArray(input)||!input.length||input.length>hidden.size||
     input.some(row=>typeof row?.key!=='string'||!/^[ps]\d{2}$/.test(row.key)||!hidden.has(row.key))||
     new Set(input.map(row=>row.key)).size!==input.length)stop('이전한 미발행 보호글과 비공개글만 한 번씩 선택하세요.')
  const connection=profileInfo().kind
  if(!fixture&&!connection)stop('GitHub 로그인 후 발행할 수 있어요.')
  const keys=input.map(row=>row.key).sort()
  async function run(index){
   if(index<keys.length)return withLock(keys[index],()=>run(index+1))
   const posts=new Map()
   const rows=input.map(({key,rev,pass,confirm})=>{
    const p=data(key)
    if(!p.secret||p.live||p.version)stop(key+' · 미발행 보호글과 비공개글만 선택하세요.')
    if((p.rev||0)!==rev)stop(key+' · 글이 바뀌었습니다. 먼저 다시 열어 주세요.')
    // Load images for just one article at a time. Never trust content,
    // addresses or visibility supplied by the batch dialog.
    return {key,pass,confirm,pending:receipt(key),load:()=>{
     const post=data(key,true)
     if(migratedSource(post))post.format='markdown'
     posts.set(key,post)
     return post
    }}
   })
   const result=await publishLocked(rows,connection,send,fixture,true)
   return {items:result.items.map((item,i)=>acknowledge(posts.get(item.key),item,rows[i].pending))}
  }
  return run(0)
 }
 async function handle({action,key,input,kind,pass,confirm,rev,format}){
  if(action==='list')return {items:list(),backupAvailable:fs.existsSync('../../private-backups/visibility.json'),...loginInfo(),connected:profileInfo().kind||null}
  if(action==='home')return {...homeState(),covers:art.map(a=>a.title),pins:list().filter(p=>!p.secret&&p.live).map(({title,slug})=>({title,slug}))}
  if(action==='saveHome'||action==='publishHome'){
   const state=homeState()
   if(rev!==state.rev)stop('다른 창에서 설정을 바꿨어요. 다시 열어 주세요.')
   let config
   try{config=normalizeHome(input)}catch{stop('홈 문구, 소개와 CV 입력란을 확인하세요.')}
   if(config.pin&&!list().some(p=>!p.secret&&p.live&&p.slug===config.pin))stop('공개 글만 고정할 수 있어요.')
   const next={...state,config,rev:rev+1,draft:true}
   if(action==='publishHome'){
    const connection=profileInfo().kind
    if(!fixture&&!connection)stop('GitHub 연결이 필요합니다.')
    const result=publishHome(config,state.version,connection,fixture,receipt('home'))
    next.version=result.version;next.draft=false
   }
   write(layoutFile,next)
   if(action==='publishHome')receipt('home').clear()
   return next
  }
  if(action==='new'){
   const key='n'+randomBytes(12).toString('hex')
   const post={key,date:date(),format:knownFormat(format),title:'',subject:'Notes',summary:'',tag:'Notes',slug:'post-'+key.slice(1,11),secret:false,body:format==='rich'?blankRich:'',updated:Date.now(),draft:true}
   write(file(key),post);return post
  }
  if(action==='open')return data(key,true)
  if(action==='history'){
   const current=data(key)
   const items=versions(key).filter(n=>n<(current.rev||0)).map(rev=>{
    const doc=data(key,false,rev)
    return {rev,updated:doc.updated,title:doc.title||titleIdea(doc.body,doc.format||'markdown')}
   })
   return {items}
  }
  if(action==='revision'){
   if(!Number.isSafeInteger(rev)||rev>=(data(key).rev||0))stop('저장 기록을 찾을 수 없어요.')
   return data(key,true,rev)
  }
  if(action==='save')return save(input)
  if(action==='connect'){
   const connected=await login(kind,send)
   write(profile,{kind:connected})
   return {connected}
  }
  if(action==='disconnect'){write(profile,{});return {}}
  if(action==='publishBatch')return publishBatch(input)
  if(action==='publish'){
   const p=data(key,true)
   if((p.rev||0)!==(rev||0))stop('글이 바뀌었습니다. 먼저 다시 열어 주세요.')
   const connection=profileInfo().kind
   if(!fixture&&!connection)stop('GitHub 로그인 후 발행할 수 있어요.')
   if(!p.secret&&(!slugOk(p.slug)||(!basePosts.has(key)&&basePosts.has('a-'+p.slug))))stop('글 주소가 이미 있거나 사용할 수 없습니다.')
   if(!p.secret&&hidden.has(key))stop('잠긴 원고는 공개할 수 없어요.')
   const pending=receipt(key)
   const result=await publish({key,post:p,secret:p.secret,expected:p.version,slug:p.slug,kind:connection,pass,confirm},send,fixture,pending)
   return acknowledge(p,result,pending)
  }
  stop('알 수 없는 요청입니다.')
 }
 return cmd=>{
  if(cmd.action==='saveHome'||cmd.action==='publishHome')return withLock('home',()=>handle(cmd))
  if(cmd.action==='save'||cmd.action==='publish')return withLock(cmd.action==='save'?cmd.input?.key:cmd.key,()=>handle(cmd))
  return handle(cmd)
 }
}
// LaunchServices may supply symlinked paths, e.g. /tmp on macOS.
if(process.argv[1]&&fs.existsSync(process.argv[1])&&import.meta.url===pathToFileURL(fs.realpathSync(process.argv[1])).href){
 process.umask(0o077)
 const reply=o=>process.stdout.write(JSON.stringify(o)+'\n')
 reply({boot:'보관함 준비 중'})
 let handle,initialError
 try{
  if(Number(process.versions.node.split('.')[0])<22)stop('Node.js 22 이상을 설치한 뒤 앱을 다시 여세요.')
  handle=desk(event=>reply({event}))
 }catch(error){
  initialError=error.forEditor?error.message:
   /private-backups/.test(error.path||'')?'티스토리 백업을 읽지 못했어요. private-backups 폴더와 접근 권한을 확인하세요.':
   '원고를 읽지 못했어요. _src 폴더의 원고와 읽기·쓰기 권한을 확인하세요.'
 }
 reply({boot:'원고 불러오기'})
 for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  let id=0
  try{
   const cmd=JSON.parse(line);id=cmd.id;reply({boot:'원고 표시 중'})
   if(initialError)reply({id,ok:false,error:initialError})
   else reply({id,ok:true,value:await handle(cmd)})
  }catch(e){reply({id,ok:false,error:e.forEditor?e.message:'작업을 끝내지 못했습니다. 연결과 로컬 원고를 확인하세요.'})}
 }
}
