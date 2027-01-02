import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline'
import {isDeepStrictEqual} from 'node:util'
import {pathToFileURL} from 'node:url'
import {readSource} from '../post-source.mjs'
import {published,slugOk,postIdentity,archiveReading} from '../build.mjs'
import {postHeadings,postReferences,localPostTargets} from '../assets/post-links.mjs'
import {render} from '../render.mjs'
import {storeFor} from '../access-store.mjs'
import {normalizeHome} from '../home.mjs'
import {titleIdea,migratedSource,normalizePostOptions,readingOptions} from './writing.mjs'
import {validateRich} from '../assets/rich.mjs'
import {libraryIndexable,libraryText} from './library-search.js'
import {deliveryStore,fingerprint} from './delivery.mjs'
import {publicationReview} from './publication-review.mjs'
import {citationSource,citationKey} from './citations.js'
import {loginInfo,login,oid,publish,publishHome,publishLocked,pendingTarget,withdrawPost,stop,checkPlacements,dropPlacement} from './publisher.mjs'

const base='.private/studio/'
const docs=base+'drafts/'
const trashDir=base+'trash/'
const trashFile=key=>trashDir+key+'.json'
const profile=base+'profile.json'
const templateFile=base+'demo-templates.json'
const citationsFile=base+'citations.json'
const write=(path,object)=>{
 const temp=path+'.'+randomUUID()+'.tmp'
 try{
  fs.writeFileSync(temp,JSON.stringify(object),{mode:0o600,flag:'wx',flush:true})
  fs.renameSync(temp,path)
 }finally{fs.rmSync(temp,{force:true})}
}
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
// A damaged draft must not fall back to an older, possibly public copy.
// Only isolate a bad record. Directory and permission errors still surface.
function readDraft(path,key){
 const bytes=fs.readFileSync(path,'utf8')
 let doc
 try{doc=JSON.parse(bytes)}catch(error){if(!(error instanceof SyntaxError))throw error}
 if(!doc||doc.key!==key||typeof doc.secret!=='boolean'||
    fields.some(k=>doc[k]!=null&&typeof doc[k]!=='string')||
    (doc.rev!=null&&(!Number.isSafeInteger(doc.rev)||doc.rev<0))){
  throw Object.assign(Error('초안 파일을 읽을 수 없어요. 원본을 보관하고 백업을 확인하세요.'),{forEditor:true,unreadableDraft:true})
 }
 return doc
}
// A page publication can leave this checkout behind. Conversely a git pull
// can advance the checkout past a clean editor cache. Follow only a verified
// forward sequence of home.json edits, without writing on open.
function refreshedHome(state){
 if(state.draft!==false||!/^[0-9a-f]{40}$/.test(state.version))return state
 try{
  const bytes=fs.readFileSync('home.json'),version=oid(bytes)
  if(version===state.version)return state
  const git=(...args)=>execFileSync('/usr/bin/git',args,{
   encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:3000,maxBuffer:16000000,
   env:{PATH:'/usr/bin:/bin',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_NO_LAZY_FETCH:'1'}
  })
  const history=git('log','--first-parent','--format=','--raw','--no-abbrev','--no-renames','-128','--','home.json')
  let expected=version
  for(const line of history.trim().split('\n')){
   const [,,previous,current,change]=line.split(/\s+/)
   if(current!==expected||change!=='M')break
   if(previous===state.version){
    const prior=normalizeHome(JSON.parse(git('cat-file','blob',previous)))
    if(!isDeepStrictEqual(prior,state.config))break
    return {...state,version,config:normalizeHome(JSON.parse(bytes))}
   }
   expected=previous
  }
 }catch{} // Missing history or a non-Git workspace keeps normal version checks.
 return state
}
const idOK=k=>typeof k==='string'&&(/^[ps]\d\d$|^n[a-f0-9]{24}$/.test(k)||(k.startsWith('a-')&&slugOk(k.slice(2))))
const date=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const fields=['title','body','date','tag','subject','summary','slug']
const knownFormat=format=>['rich','text'].includes(format)?format:'markdown'
const blankRich=JSON.stringify({v:1,children:[]})
// The native bridge starts a fresh worker per request. Derive the same
// identity from the random key on first save without trusting client metadata.
function blankDraft(key,format){
 return {key,postId:postIdentity({key}),date:date(),format:knownFormat(format),title:'',subject:'Notes',summary:'',tag:'Notes',
  slug:'post-'+key.slice(1,11),secret:true,visibility:'private',body:format==='rich'?blankRich:'',updated:Date.now(),draft:true}
}
const scopes=['public','protected','private']
const labelFor=scope=>scope==='private'?'비공개':scope==='protected'?'보호글':'공개'
const remoteScope=id=>/^s(?:\d\d|[a-f0-9]{24})$/.test(id)?'private':
 /^(?:p(?:\d\d|[a-f0-9]{24})|n[a-f0-9]{24})$/.test(id)?'protected':null
// The local draft key never changes. An encrypted article uses a separate
// opaque ID when it moves groups. A public slug must never become a lock ID.
function lockedTarget(p){
 if(!p.secret)return null
 if(p.liveVisibility===p.visibility)return p.liveId
 if(p.lockId&&remoteScope(p.lockId)===p.visibility)return p.lockId
 if(!p.live&&remoteScope(p.key)===p.visibility)return p.key
 return (p.visibility==='private'?'s':'p')+randomBytes(12).toString('hex')
}
function status(p){
 const {visibility,liveVisibility,secret,slug,liveSlug,postId,slugFixed,rev,link,group,requiresExposureConsent}=p
 return {visibility,liveVisibility,secret,slug,liveSlug,postId,slugFixed,rev,link,group,requiresExposureConsent,updated:p.updated,...normalizePostOptions(p),...readingOptions(p)}
}
function description(p){
 const {tag='',subject='',summary='',date=''}=p
 return {tag,subject,summary,date}
}
const publicCard=({title,slug,subject='',tag='',date='',summary=''})=>({title,slug,subject,tag,date,summary})
function refreshHeadings(p){
 p.headingRefs=postHeadings(p)
 p.headingSeq=p.headingRefs.reduce((n,h)=>Math.max(n,Number(h.id.slice(1))),p.headingSeq||0)
}
function connections(p){
 const view=p.body&&p.format!=='text'?render(p.body,false,p.format):undefined
 const legacy=localPostTargets(p,view).map(({slug,heading})=>({slug,heading,kind:'url'}))
 return {headings:postHeadings(p,view),refs:[...postReferences(p,view),...legacy]}
}
// Each native request runs in its own Node process. Keep the version check,
// remote write and local acknowledgement inside a single document lock.
async function withLock(key,work,deliveryOnly=false){
 if(key!=='home'&&key!=='demo-templates'&&key!=='citations'&&!idOK(key))stop('잘못된 글 번호입니다.')
 const path=base+key+(deliveryOnly?'.delivery.lock':'.lock')
 try{
  if(process.platform==='darwin'&&fs.existsSync('/usr/bin/shlock')){
   // shlock claims the path atomically and recovers locks left by dead PIDs.
   execFileSync('/usr/bin/shlock',['-p',String(process.pid),'-f',path],{stdio:'ignore'})
  }else fs.writeFileSync(path,String(process.pid),{flag:'wx',mode:0o600})
 }catch{stop('다른 창에서 저장 또는 발행 중이에요. 잠시 후 다시 시도하세요.')}
 try{return await work()}finally{fs.rmSync(path,{force:true})}
}
function citationLibrary({action,input}){
 let items=[]
 if(fs.existsSync(citationsFile)){
  try{
   const data=read(citationsFile)
   if(!Array.isArray(data)||data.length>500)throw Error()
   items=data.map(citationSource)
  }catch{stop('이 Mac의 참고문헌을 읽을 수 없어요. 기존 목록은 유지됩니다.')}
 }
 if(action==='citations')return items
 let source
 try{source=citationSource(input)}catch(error){stop(error.message)}
 const key=citationKey(source)
 const index=items.findIndex(item=>citationKey(item)===key)
 if(action==='saveCitation'){
  if(index!==-1)stop('이미 저장한 출처입니다. 목록에서 선택하세요.')
  if(items.length>=500)stop('참고문헌은 500개까지 저장할 수 있어요.')
  items.unshift(source)
 }else{
  if(index<0||JSON.stringify(items[index])!==JSON.stringify(source))stop('목록이 바뀌었습니다. 다시 열어 주세요.')
  items.splice(index,1)
 }
 write(citationsFile,items)
 return items
}
function templateName(value){
 const name=typeof value==='string'?value.trim().normalize():''
 if(!name||[...name].length>50||/[\x00-\x1F\x7F]/.test(name))stop('데모 이름은 한 줄에 1~50자로 입력하세요.')
 return name
}
function checkDemo(node){
 if(node?.tag!=='demo'||node.children!==undefined)stop('저장할 데모 한 개를 선택하세요.')
 // Use the same demo validation as a published rich-text manuscript.
 try{validateRich({v:1,children:[node]})}catch(error){stop('데모 설정을 확인하세요. '+error.message)}
}
function demoTemplates(){
 if(!fs.existsSync(templateFile))return []
 try{
  const items=read(templateFile)
  if(Array.isArray(items)&&items.length<=30&&new Set(items.map(item=>item.name)).size===items.length){
   for(const item of items)checkDemo(item.node)
   if(items.every(item=>templateName(item.name)===item.name))return items
  }
 }catch{}
 stop('저장한 데모 목록을 읽을 수 없어요. 기존 파일은 그대로 두었습니다.')
}
function editDemoTemplate({action,name,node}){
 name=templateName(name)
 const items=demoTemplates(),index=items.findIndex(item=>item.name===name)
 if(action==='saveDemoTemplate'){
  if(index>=0)stop('이미 저장한 데모 이름이에요. 다른 이름을 입력하세요.')
  if(items.length>=30)stop('데모는 30개까지 저장할 수 있어요. 쓰지 않는 데모를 먼저 삭제하세요.')
  checkDemo(node)
  items.unshift({name,node})
 }else{
  if(index<0)stop('저장한 데모를 찾을 수 없어요. 목록을 다시 열어 주세요.')
  items.splice(index,1)
 }
 try{write(templateFile,items)}catch{stop('데모 목록을 저장하지 못했어요. 저장 공간과 쓰기 권한을 확인하세요.')}
 return items
}
// A successful push can lose its reply. Keep only blob IDs so a retry can
// recognize our own write without accepting unrelated remote changes.
function receipt(key){
 const file=base+key+'.pending.json'
 let previous=null
 if(fs.existsSync(file)){
  try{previous=read(file)}catch{}
  if(!previous||typeof previous.name!=='string'||(previous.key!==undefined&&previous.key!==key)){
   stop('이전 발행 주소를 확인할 수 없어요. GitHub의 원본과 이 Mac의 발행 기록을 확인해 주세요.')
  }
 }
 return {
  previous,
  stage:info=>write(file,{...info,key}),
  clear:()=>fs.rmSync(file,{force:true})
 }
}
// A damaged receipt must not disable saving or opening the local draft.
function pendingVisibility(key){
 try{return pendingTarget(receipt(key).previous)?.visibility??null}
 catch{return null}
}
const historyDir=key=>base+'history/'+key+'/'
function versions(key){
 const dir=historyDir(key)
 if(!fs.existsSync(dir))return []
 return fs.readdirSync(dir).filter(f=>/^\d+\.json$/.test(f)).map(f=>Number(f.slice(0,-5))).sort((a,b)=>b-a)
}
function snapshot(before,path,publishedRevision){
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
 // Keep the last acknowledged copy in the existing bounded history, even
 // when several autosaves occur in the same five-minute interval.
 const pinned=files.find(f=>f.file===dir+publishedRevision+'.json')
 if(pinned)keep.add(pinned)
 let previous=-Infinity
 for(const entry of files.slice(5).reverse()){
  if(entry.stat.mtimeMs-previous<300000)continue
  keep.add(entry);previous=entry.stat.mtimeMs
 }
 let count=0,bytes=0
 for(const entry of pinned?[pinned,...files.filter(f=>f!==pinned)]:files){
  const {file,stat:{size}}=entry
  if(!keep.has(entry)||count>=30||(count>0&&bytes+size>64*1024*1024)){
   fs.unlinkSync(file);continue
  }
  count++;bytes+=size
 }
}
export function desk(send=()=>{},fixture,progress=()=>{},fetch=fixture?async()=>{throw Error()}:globalThis.fetch){
 progress('초안 폴더 확인 중')
 fs.mkdirSync(docs,{mode:0o700,recursive:true})
 fs.mkdirSync(trashDir,{mode:0o700,recursive:true})
 const store=storeFor()
 progress('공개 원고 확인 중')
 const basePosts=new Map(published().map(p=>['a-'+p.slug,p]))
 progress('티스토리 백업 확인 중',true)
 const hidden=new Map(store.list().filter(p=>p.id!=='owner').map(p=>[p.id,p]))
 progress('원고 목록 정리 중')
 const layoutFile=base+'home.json'
 const homeState=()=>{
  if(!fs.existsSync(layoutFile)){
   const bytes=fs.readFileSync('home.json')
   return {config:normalizeHome(JSON.parse(bytes)),version:oid(bytes),rev:0,draft:false}
  }
  const state=read(layoutFile)
  return refreshedHome({...state,config:normalizeHome(state.config)})
 }
 const profileInfo=()=>fs.existsSync(profile)?read(profile):{}
 const file=k=>docs+k+'.json'
 const url=p=>p.liveVisibility==='public'?'https://qxxiit.github.io/'+p.liveSlug+'.html':'https://qxxiit.github.io/locked.html#'+p.liveId
 const photos=key=>base+'photos-'+key+'.json'
 function baseline(p,publicOnly=false){
  const slug=p.liveSlug
  const source=basePosts.get('a-'+slug)
  if(source&&p.liveVisibility==='public'&&oid(readSource(slug))===p.version){
   return {...source,visibility:'public',...readingOptions({...archiveReading(source),...source})}
  }
  if(publicOnly||!p.version)return null
  // Older local drafts may have a matching immutable revision on disk.
  for(const rev of versions(p.key)){
   const old=read(historyDir(p.key)+rev+'.json')
   if(!old.draft&&old.live&&old.version===p.version)return {...old,visibility:old.visibility||p.liveVisibility}
  }
  return null
 }
 const delivery=deliveryStore({base,write,baseline,lockCheck:(key,work)=>withLock(key,work,true),fetch,lookup:key=>{
  if(!idOK(key)||fs.existsSync(trashFile(key))||(!fs.existsSync(file(key))&&!basePosts.has(key)))return null
  return data(key,false,undefined,true)
 }})
 function unpinLocal(slug,unpin,replacement){
  const home=homeState()
  // Keep unrelated layout edits. Acknowledge a changed home version
  // only when the editor and the publisher started with the same one.
  const changed=dropPlacement(home.config,slug,replacement)
  const sync=unpin&&home.version===unpin.before
  if(sync||changed)write(layoutFile,{...home,version:sync?unpin.after:home.version,rev:home.rev+1})
 }
 // Small, private markers hide the working file, the archive original
 // and any second copy that arrives later through a Git fast-forward.
 function trashRecords(){
  return fs.readdirSync(trashDir).filter(f=>f.endsWith('.json')&&idOK(f.slice(0,-5))).map(f=>{
   const record=read(trashDir+f)
   if(record.key!==f.slice(0,-5)||!Number.isSafeInteger(record.rev))stop('휴지통 기록을 확인하세요.')
   return record
  })
 }
 function data(key,withImages=false,revision,filtered=false,restoring=false){
  if(!idOK(key))stop('잘못된 글 번호입니다.')
  if(!filtered&&(fs.existsSync(trashFile(key))||
    (key.startsWith('a-')&&basePosts.has(key)&&!list().some(row=>row.key===key)))){
   stop('휴지통으로 이동했거나 다른 원고와 중복된 글입니다. 목록을 다시 열어 주세요.')
  }
  if(revision!==undefined&&(!Number.isSafeInteger(revision)||revision<0))stop('저장 기록을 찾을 수 없어요.')
  const path=revision===undefined?file(key):historyDir(key)+revision+'.json'
  const fromDisk=fs.existsSync(path)
  if(!fromDisk&&revision!==undefined)stop('저장 기록을 찾을 수 없어요.')
  let p
  if(fromDisk)p=readDraft(path,key)
  else if(basePosts.has(key)){
   const source=basePosts.get(key)
   const {slug,title,subject,date,tag,summary,body,created,originalId,format}=source
   p={key,slug,title,subject,date,tag,summary,body,created,originalId,format:knownFormat(format),secret:false,fixed:true,live:true,
    postId:postIdentity(source),headingRefs:source.headingRefs,headingSeq:source.headingSeq,...readingOptions({...archiveReading(source),...source}),...normalizePostOptions(source),version:oid(readSource(slug))}
  }else if(hidden.has(key)){
   if(restoring)stop('자동으로 복원할 수 없는 글입니다.')
   const row=hidden.get(key)
   p={key,title:row.title,date:row.date,secret:true,group:row.group,slug:'',fixed:true,live:false}
   if(withImages)Object.assign(p,store.readDraft(key))
  }else stop('원고를 찾을 수 없어요.')
  if(p.key!==key||typeof p.secret!=='boolean'||(hidden.has(key)&&!p.secret&&!p.visibility))stop('원고와 공개 범위를 확인하세요.')
  const visibility=p.visibility??(p.secret?remoteScope(key):'public')
  const liveVisibility=p.live?(p.liveVisibility??visibility):null
  const liveId=liveVisibility&&liveVisibility!=='public'?(p.liveId??key):null
  if(!scopes.includes(visibility)||p.secret!==(visibility!=='public')||
     (liveVisibility&&!scopes.includes(liveVisibility))||
     (liveId&&remoteScope(liveId)!==liveVisibility))stop('원고와 공개 범위를 확인하세요.')
  Object.assign(p,{visibility,liveVisibility,liveId,group:labelFor(visibility),
   slugFixed:!!p.slugFixed||basePosts.has(key)||liveVisibility==='public',
   requiresExposureConsent:!p.secret&&liveVisibility!=='public'&&!!(p.requiresExposureConsent||liveId||hidden.has(key))})
  // A post can become locked after the initial listing. Check the same
  // snapshot we would return, before expanding attachments or backup photos.
  if(restoring&&(p.secret||(p.live&&p.liveVisibility!=='public')||p.requiresExposureConsent)){
   stop('자동으로 복원할 수 없는 글입니다.')
  }
  // A draft URL is freely editable. Only the acknowledged URL identifies
  // the remote source until its replacement succeeds.
  p.liveSlug=liveVisibility==='public'?(p.liveSlug||p.publishedCard?.slug||p.slug):''
  const oldSlug=p.liveSlug||(p.slugFixed?p.slug:'')
  p.postId=postIdentity({postId:p.postId,key,slug:oldSlug||undefined})
  Object.assign(p,readingOptions(fromDisk?{...archiveReading(p),...p}:p))
  p.lockId=lockedTarget(p)
  if(withImages){
   for(const f of fields)if(p[f]==null)p[f]=''
   if(fs.existsSync(photos(key)))p.images=read(photos(key))
   if(hidden.has(key)&&!p.images)p.images=store.readDraft(key).images
   if(!hidden.has(key)){
    p.images??={}
    const source=basePosts.get('a-'+p.liveSlug)??basePosts.get(key)
    if(source)for(const [ref]of source.body.matchAll(/\.\/media\/p\d+-\d+\.webp/g)){
     if(!p.images[ref]&&fs.existsSync('../'+ref))p.images[ref]=fs.readFileSync('../'+ref).toString('base64')
    }
   }
   if(!p.slug&&!p.slugFixed)p.slug='post-'+randomBytes(5).toString('hex')
   refreshHeadings(p)
  }
  return {...p,...normalizePostOptions(p),link:p.live?url(p):null,prepared:!!hidden.get(key)?.ready}
 }
 function list({withPublication=false,trash=trashRecords(),links=false,searchKeys=null,skipped=[]}={}){
  const drafts=new Set(fs.readdirSync(docs).filter(f=>f.endsWith('.json')).map(f=>f.slice(0,-5)).filter(idOK))
  const keys=new Set([...basePosts.keys(),...hidden.keys(),...drafts])
  for(const row of trash){
   keys.delete(row.key)
   if(row.alias&&!drafts.has(row.alias)&&!row.postId)keys.delete(row.alias)
  }
  const rows=[...keys].map(k=>{
   let p
   try{p=data(k,false,undefined,true)}
   catch(error){
    if(!skipped||!error.unreadableDraft||!drafts.has(k))throw error
    skipped.push(k+'.json')
    return null
   }
   const {key,title,live,draft,body,format,prepared}=p
   // Preserve identities for alias suppression, but never load sealed
   // bodies, archived photos or locked text for a library search.
   if(searchKeys){
    const entry={key,postId:p.postId,rev:p.rev||0}
    if(searchKeys.has(key)&&libraryIndexable(p))entry.text=libraryText(p)
    return entry
   }
   if(links==='map'&&!libraryIndexable(p))return {key,postId:p.postId}
   const suggestedTitle=title?.trim()?'':titleIdea(body,format||'markdown')
   if(links){
    // Never load a sealed body, attachments or a backup's photos to build
    // the picker. Live references can differ from a pending local edit.
    const {headings,refs}=connections(p)
    if(links==='map')return {key,postId:p.postId,title:title||suggestedTitle,slug:p.slug,liveSlug:p.liveSlug,
     tag:p.tag,subject:p.subject,draft:p.draft,headings,refs,liveRefs:[],updated:p.updated,date:p.date}
    const isPublic=p.liveVisibility==='public'
    const source=isPublic&&p.draft&&basePosts.get('a-'+p.liveSlug)
    const snapshot=source&&!p.publishedRefs&&postIdentity(source)===p.postId?connections({...archiveReading(source),...source}):null
    const liveRefs=!isPublic?[]:!p.draft?refs:p.publishedRefs??snapshot?.refs??[]
    const liveHeadings=!isPublic?[]:!p.draft?headings:p.publishedHeadings??snapshot?.headings??[]
    return {key,postId:p.postId,title:title||suggestedTitle,slug:p.slug,headings,refs,public:isPublic,liveSlug:p.liveSlug,liveRefs,liveHeadings,updated:p.updated,date:p.date}
   }
   return {...status(p),...description(p),key,title,live,draft,publication:delivery.info(p),rev:p.rev||0,suggestedTitle,prepared,
    ...(withPublication?{publishedCard:p.publishedCard,publishedRefs:p.publishedRefs,version:p.version}:{})}
  }).filter(Boolean)
  // After a rename, an old checkout can contain either URL (or both).
  // Suppress aliases by identity so unrelated drafts with the same slug
  // never shadow another manuscript.
  const known=new Set([...trash,...rows.filter(p=>drafts.has(p.key))].map(p=>p.postId))
  return rows.filter(p=>drafts.has(p.key)||!basePosts.has(p.key)||!known.has(p.postId))
   .sort((a,b)=>(b.updated||0)-(a.updated||0)||String(b.date).localeCompare(String(a.date)))
 }
 function linkIndex(map=false){
  const rows=list({links:map?'map':true}).filter(row=>row.refs)
  const visible=new Set(rows.map(row=>row.postId))
  const ids=new Map(rows.filter(row=>row.liveSlug).map(row=>[row.liveSlug,row.postId]))
  for(const row of rows)if(row.slug&&!ids.has(row.slug))ids.set(row.slug,row.postId)
  const resolve=refs=>refs.map(ref=>ref.slug?{id:ids.get(ref.slug),heading:ref.heading,kind:ref.kind}:ref).filter(ref=>ref.id&&(!map||visible.has(ref.id)))
  return rows.map(({postId:id,date,updated,refs,liveRefs,...row})=>({...row,id,refs:resolve(refs),liveRefs:resolve(liveRefs)}))
 }
 // Placements and duplicate URL checks require a complete inventory.
 const publicRows=()=>list({withPublication:true,skipped:null}).filter(p=>p.liveVisibility==='public')
 function guideLinks(rows){
  // Resolve both ends against the live public set. A renamed URL or a new
  // reading link in an unsent draft must not affect the Notes preview.
  const slugs=new Map(rows.map(p=>[p.postId,p.liveSlug]))
  const links=[]
  for(const row of rows){
   let id
   if(!row.draft)id=row.readNext?.id
   else if(row.publishedRefs)id=row.publishedRefs.find(ref=>ref.kind==='next')?.id
   else{
    // Legacy drafts predate saved link snapshots. Use the public source
    // only when its version matches the last successful publication.
    const source=basePosts.get('a-'+row.liveSlug)
    if(source&&postIdentity(source)===row.postId&&oid(readSource(row.liveSlug))===row.version){
     id=({...archiveReading(source),...source}).readNext?.id
    }
   }
   if(id&&slugs.has(id))links.push([row.liveSlug,slugs.get(id)])
  }
  return Object.fromEntries(links)
 }
 function publicCards(rows=publicRows()){
  // A pending privacy change does not withdraw the live article. Keep
  // existing placements usable without revealing the pending revision.
  return rows.map(p=>{
   if(!p.secret&&!p.draft)return publicCard(p)
   if(p.publishedCard?.slug===p.liveSlug)return publicCard(p.publishedCard)
   // An older editor may not have saved the last published metadata.
   // Show only the fixed public address when the checkout is out of date.
   const base=basePosts.get('a-'+p.liveSlug)
   if(base&&oid(readSource(p.liveSlug))===p.version)return publicCard(base)
   return publicCard({slug:p.liveSlug,title:p.liveSlug})
  }).sort((a,b)=>b.date.localeCompare(a.date))
 }
 async function trashCommand({action,key,rev,confirm,expectedVersion}){
  if(!Number.isSafeInteger(rev)||rev<0)stop('글의 버전을 확인하세요.')
  if(action!=='restoreTrash'&&confirm!==true)stop('삭제할 글을 확인하세요.')
  const marker=trashFile(key),pending=receipt(key)
  if(action==='trash'){
   const p=data(key,true)
   if((p.rev||0)!==rev||(expectedVersion!=null&&expectedVersion!==p.version))stop('글이 바뀌었습니다. 먼저 다시 열어 주세요.')
   if(pending.previous?.action!=='withdraw'&&pending.previous)stop('이전 발행 결과를 먼저 확인해 주세요. 해당 글의 발행을 완료한 뒤 휴지통으로 이동할 수 있어요.')
   if(p.live&&!fixture&&!profileInfo().kind)stop('발행한 글을 내리려면 먼저 GitHub에 연결하세요.')
   const remove=()=>{
    // Materialize an archive-only document and keep its photos before
    // making any remote change. A failed push leaves it active and editable.
    if(p.liveVisibility==='public')homeState()
    const {images,prepared,...doc}=p
    if(images&&Object.keys(images).length)write(photos(key),images)
    if(!fs.existsSync(file(key)))write(file(key),doc)
    if(p.live){
     const result=withdrawPost(p,profileInfo().kind,send,fixture,pending)
     if(p.liveVisibility==='public')unpinLocal(p.liveSlug,result.unpin)
    }
    const alias=p.slugFixed&&slugOk(p.liveSlug||p.slug)?'a-'+(p.liveSlug||p.slug):undefined
    const suggestedTitle=p.title?.trim()?'':titleIdea(p.body,p.format||'markdown')
    write(marker,{...status(p),...description(p),key,alias,title:p.title,suggestedTitle,
     live:!!p.live,draft:!!p.draft,deletedAt:Date.now(),rev:rev+1})
    pending.clear()
    return {key,rev:rev+1,withdrawn:!!p.live}
   }
   return p.liveVisibility==='public'?withLock('home',remove):remove()
  }
  if(!fs.existsSync(marker))stop('휴지통에서 글을 찾을 수 없어요.')
  const row=read(marker)
  if(row.key!==key||row.rev!==rev||row.purged)stop('휴지통이 바뀌었습니다. 다시 열어 주세요.')
  if(action==='restoreTrash'){
   if(!fs.existsSync(file(key))||row.purging)stop('복원할 원고를 찾을 수 없어요.')
   const p=data(key,true,undefined,true)
   if((p.rev||0)!==rev-1&&p.rev!==rev+1)stop('원고가 바뀌었습니다. 기존 원고를 확인하세요.')
   // Restoring a draft must never republish a locked or unpublished edit.
   // The next explicit publication rechecks both address and exposure.
   const exposure=p.requiresExposureConsent||(!p.secret&&p.liveVisibility&&p.liveVisibility!=='public')
   delete p.release;delete p.savedAt;delivery.clear(key)
   delete p.prepared;delete p.images;delete p.publishedCard;delete p.publishedRefs;delete p.publishedHeadings
   Object.assign(p,{rev:rev+1,updated:Date.now(),draft:true,live:false,link:null,version:null,
    liveId:null,liveSlug:'',liveVisibility:null,requiresExposureConsent:!!exposure})
   write(file(key),p)
   pending.clear()
   fs.unlinkSync(marker)
   return {key,rev:p.rev}
  }
  if(action!=='purgeTrash')stop('알 수 없는 휴지통 요청입니다.')
  // A durable marker keeps the underlying Git or backup entry from
  // reappearing if local cleanup is interrupted. Never delete those originals.
  if(!row.purging){
   const doc=read(file(key))
   if(doc.key!==key||(doc.rev||0)!==rev-1)stop('원고가 바뀌었습니다. 기존 원고를 확인하세요.')
   write(marker,{...row,purging:true})
  }
  fs.rmSync(historyDir(key),{recursive:true,force:true})
  fs.rmSync(photos(key),{force:true})
  delivery.clear(key)
  pending.clear()
  fs.rmSync(file(key),{force:true})
  if(row.alias||hidden.has(key)||basePosts.has(key)||/^[ps]\d\d$/.test(key)){
   write(marker,{key,alias:row.alias,postId:row.postId,rev,purged:true})
  }else fs.unlinkSync(marker)
  return {key}
 }
 function save(input,create){
  // Only a first save may materialize a new local key. Normal saves must
  // still fail on a missing or deleted document, even at revision zero.
  const key=input.key
  if(create&&(!/^n[a-f0-9]{24}$/.test(key)||fs.existsSync(file(key))||fs.existsSync(trashFile(key)))){
   stop('다른 창에서 이 글이 바뀌었습니다. 원고를 복사한 뒤 다시 열어 주세요.')
  }
  const before=create?blankDraft(key,input.format):data(key,hidden.has(key)&&!fs.existsSync(file(key)))
  const p={...before}
  if(before.live){
   p.release=delivery.receipt(before)
   if(!before.draft)p.release={...p.release,rev:before.rev||0}
  }
  if(before.liveVisibility==='public'&&!before.draft){
   p.publishedCard=publicCard(before)
   const {headings,refs}=connections(before)
   p.publishedRefs=refs
   p.publishedHeadings=headings
  }
  if((input.rev||0)!==(p.rev||0))stop('다른 창에서 이 글이 바뀌었습니다. 원고를 복사한 뒤 다시 열어 주세요.')
  // Legacy requests have a boolean only. They can still create locked
  // drafts but cannot silently unlock an existing protected manuscript.
  const scope=input.visibility??(input.secret===p.secret?p.visibility:input.secret?'protected':null)
  if(!scopes.includes(scope)||typeof input.secret!=='boolean'||input.secret!==(scope!=='public'))stop('공개 범위를 확인하세요.')
  p.visibility=scope;p.secret=input.secret;p.group=labelFor(scope)
  p.requiresExposureConsent=!p.secret&&p.liveVisibility!=='public'&&!!(before.secret||before.requiresExposureConsent||p.liveId||hidden.has(p.key))
  p.lockId=lockedTarget(p)
  if(input.format!==undefined){
   if(!['text','markdown','rich'].includes(input.format))stop('글 형식을 확인하세요.')
   p.format=input.format
  }
  for(const f of fields){
   if(f==='slug'&&p.slugFixed&&p.secret)continue
   if(typeof input[f]!=='string')stop('글 입력값을 확인하세요.')
   p[f]=input[f]
  }
  // Partial writes from older editors must not reset newer display options.
  try{Object.assign(p,normalizePostOptions({...before,...input}),readingOptions({...before,...input}))}
  catch(error){stop(error.message)}
  if(Buffer.byteLength(p.body)>24000000)stop('본문이 24MB를 넘었습니다. 이미지를 줄여 주세요.')
  if(p.format==='rich'){
   try{validateRich(p.body)}catch{stop('원고 서식을 확인하세요. 기존 초안은 그대로 유지됩니다.')}
  }
  // Derive section identity from the previous trusted snapshot, including
  // old manuscripts which don't yet have explicit section metadata.
  if(!before.headingRefs&&before.body)refreshHeadings(before)
  p.headingRefs=before.headingRefs;p.headingSeq=before.headingSeq
  refreshHeadings(p)
  if(p.secret&&p.liveVisibility==='public'&&!hidden.has(p.key)&&!fs.existsSync(photos(p.key))){
   // Preserve the previous attachments locally before the public files are
   // withdrawn, even if the author later pulls the latest public checkout.
   const attachments=data(p.key,true).images
   if(attachments&&Object.keys(attachments).length)write(photos(p.key),attachments)
  }
  delete p.images;delete p.prepared
  p.draft=true;p.rev=(p.rev||0)+1;p.savedAt=p.updated=Date.now()
  snapshot(before,file(p.key),p.release?.rev)
  write(file(p.key),p)
  return {...status(p),pendingVisibility:pendingVisibility(p.key),publication:delivery.info(p),headingRefs:p.headingRefs,headingSeq:p.headingSeq}
 }
 function acknowledge(p,result,pending){
  delete p.images;delete p.prepared;delete p.publishedCard;delete p.publishedRefs;delete p.publishedHeadings
  const sentAt=Date.now()
  p.release={version:result.version,fingerprint:fingerprint(p),proof:result.proof,sentAt}
  p.savedAt??=p.updated||sentAt
  Object.assign(p,{version:result.version,link:result.link,fixed:true,live:true,draft:false,rev:(p.rev||0)+1,updated:Date.now(),
   liveVisibility:p.visibility,liveSlug:p.secret?'':p.slug,liveId:p.secret?result.key:null,slugFixed:!!p.slugFixed||!p.secret,requiresExposureConsent:false})
  write(file(p.key),p)
  pending.clear()
  return {key:p.key,...status(p),pendingVisibility:null,publication:delivery.info(p),liveId:p.liveId,version:p.version,headingRefs:p.headingRefs,headingSeq:p.headingSeq}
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
    return {key:p.lockId,localKey:key,pass,confirm,pending:receipt(key),load:()=>{
     const post=data(key,true)
     if(migratedSource(post)){post.format='markdown';refreshHeadings(post)}
     posts.set(key,post)
     return post
    }}
   })
   let result
   try{result=await publishLocked(rows,connection,send,fixture,true)}
   catch(error){
    for(const row of input)delivery.fail(row.key,row.rev)
    throw error
   }
   return {unchanged:result.unchanged,items:result.items.map((item,i)=>acknowledge(posts.get(rows[i].localKey),item,rows[i].pending))}
  }
  return run(0)
 }
 async function handle({action,key,input,kind,pass,confirm,rev,version,format,defer,create,confirmExposure,confirmRelock,restoringTab,keys}){
  if(action==='checkPublications'){
   if(!Array.isArray(keys)||keys.length>12||!keys.every(idOK))stop('확인할 글을 다시 선택하세요.')
   return delivery.check(keys)
  }
  if(action==='demoTemplates')return demoTemplates()
  if(action==='citations')return citationLibrary({action})
  if(action==='linkIndex')return linkIndex()
  if(action==='postMap')return linkIndex(true)
  if(action==='libraryIndex'){
   if(!Array.isArray(keys)||!keys.every(idOK))stop('확인할 글을 다시 선택하세요.')
   return list({searchKeys:new Set(keys)}).filter(row=>row.text!=null)
    .map(({key,rev,text})=>({key,rev,text}))
  }
  if(action==='list'){
   const records=trashRecords()
   const trash=records.filter(p=>!p.purged).sort((a,b)=>b.deletedAt-a.deletedAt)
   const skipped=[]
   return {items:list({trash:records,skipped}),skipped,trash,backupAvailable:fs.existsSync('../../private-backups/visibility.json'),...loginInfo(),connected:profileInfo().kind||null}
  }
  if(action==='home'){
   const state=homeState(),rows=publicRows()
   return {...state,covers:state.config.studio.art.map(a=>a.title),pins:publicCards(rows),guideLinks:guideLinks(rows)}
  }
  if(action==='saveHome'||action==='publishHome'){
   const state=homeState()
   if(rev!==state.rev||(version!==undefined&&version!==state.version))stop('다른 창에서 설정을 바꿨어요. 다시 열어 주세요.')
   let config
   try{
    config=normalizeHome({pages:state.config.pages,homepage:state.config.homepage,...input})
    if(input.pages?.playground?.captions===undefined)config.pages.playground.captions=state.config.pages.playground.captions
    // Older panels omit this setting. Explicit null restores automatic paths.
    if(input.pages?.notes?.guides===undefined)config.pages.notes.guides=state.config.pages.notes.guides
   }
   catch(error){stop(/^(Studio|페이지) · /.test(error.message)?error.message:'홈 문구, 소개와 CV 입력란을 확인하세요.')}
   const available=new Set(publicCards().map(p=>p.slug))
   checkPlacements(config,slug=>available.has(slug))
   const next={...state,config,rev:rev+1,draft:true}
   let publication
   if(action==='publishHome'){
    const connection=profileInfo().kind
    if(!fixture&&!connection)stop('GitHub 연결이 필요합니다.')
    publication=publishHome(config,state.version,connection,fixture,receipt('home'))
    next.version=publication.version;next.draft=false
   }
   write(layoutFile,next)
   if(publication){
    receipt('home').clear()
    return {...next,unchanged:publication.unchanged}
   }
   return next
  }
  if(action==='new'){
   const key='n'+randomBytes(12).toString('hex')
   const post=blankDraft(key,format)
   if(defer===true)return {...post,unsaved:true,rev:0}
   write(file(key),post);return data(key,true)
  }
  if(action==='open'){
   const p=data(key,true,undefined,false,restoringTab===true)
   return {...p,pendingVisibility:pendingVisibility(key),publication:delivery.info(p)}
  }
  if(action==='reviewPublication'){
   const p=data(key)
   if((p.rev||0)!==rev)stop('글이 바뀌었습니다. 먼저 다시 열어 주세요.')
   let previous=null
   if(p.live){
    // Local copies only. Never decrypt a protected post, download a
    // manuscript or use an unrelated autosave to reconstruct the baseline.
    try{
     previous=p.draft?baseline(p):p
     const receipt=p.release
     if(previous&&receipt?.fingerprint&&
      (receipt.version!==p.version||fingerprint(previous)!==receipt.fingerprint))previous=null
    }catch{previous=null}
   }
   return publicationReview(previous,p)
  }
  if(action==='history'){
   const current=data(key)
   const items=versions(key).filter(n=>n<(current.rev||0)).map(rev=>{
    const doc=data(key,false,rev)
    return {rev,updated:doc.updated,title:doc.title||titleIdea(doc.body,doc.format||'markdown'),...description(doc),...normalizePostOptions(doc)}
   })
   return {items}
  }
  if(action==='revision'){
   if(!Number.isSafeInteger(rev)||rev>=(data(key).rev||0))stop('저장 기록을 찾을 수 없어요.')
   return data(key,true,rev)
  }
  if(action==='save')return save(input,create===true)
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
   if(!p.secret&&(!slugOk(p.slug)||list({skipped:null}).some(row=>row.key!==key&&row.liveSlug===p.slug)))stop('글 주소가 이미 있거나 사용할 수 없습니다.')
   const pending=receipt(key)
   const prior=pendingTarget(pending.previous)
   const possiblyPublic=p.liveVisibility==='public'||prior?.visibility==='public'
   if((p.requiresExposureConsent||(!p.secret&&prior?.id))&&confirmExposure!==true)stop('잠긴 원고를 공개하려면 제목과 본문, 사진의 공개에 동의해 주세요.')
   if(p.secret&&possiblyPublic&&confirmRelock!==true)stop('이미 공개된 글은 Git 기록에 남습니다. 공개 중단을 확인하세요.')
   if(migratedSource(p)){p.format='markdown';refreshHeadings(p)}
   const saveLocation=({visibility,version,slug,id},unpin)=>{
    if(p.liveVisibility==='public'&&p.liveSlug!==slug)unpinLocal(p.liveSlug,unpin,slug)
    // Only the old destination is verified. Keep all subsequent edits as a
    // draft and never assign them a published fingerprint or public preview.
    delete p.release;delete p.publishedCard;delete p.publishedRefs;delete p.publishedHeadings
    Object.assign(p,{live:true,draft:true,version,liveVisibility:visibility,liveSlug:slug||'',liveId:id??null,
     slugFixed:!!p.slugFixed||!!slug,requiresExposureConsent:!p.secret&&!!id})
    p.lockId=lockedTarget(p)
    p.link=url(p)
    const {images,prepared,...doc}=p
    write(file(key),doc)
    pending.clear()
   }
   const commit=async()=>{
    const result=await publish({key,post:p,secret:p.secret,expected:p.version,slug:p.slug,kind:connection,pass,confirm},send,fixture,pending,saveLocation)
    if(p.liveVisibility==='public'&&(p.secret||p.liveSlug!==p.slug))unpinLocal(p.liveSlug,result.unpin,p.secret?undefined:p.slug)
    return {...acknowledge(p,result,pending),unchanged:result.unchanged}
   }
   return possiblyPublic&&(prior||p.secret||p.liveSlug!==p.slug)?withLock('home',commit):commit()
  }
  stop('알 수 없는 요청입니다.')
 }
 return cmd=>{
  if(['trash','restoreTrash','purgeTrash'].includes(cmd.action)){
   if(!idOK(cmd.key))return Promise.reject(Error('잘못된 글 번호입니다.'))
   return withLock(cmd.key,()=>trashCommand(cmd))
  }
  if(cmd.action==='saveDemoTemplate'||cmd.action==='removeDemoTemplate')return withLock('demo-templates',()=>editDemoTemplate(cmd))
  if(cmd.action==='saveCitation'||cmd.action==='removeCitation')return withLock('citations',()=>citationLibrary(cmd))
  if(cmd.action==='saveHome'||cmd.action==='publishHome')return withLock('home',()=>handle(cmd))
  if(cmd.action==='save')return withLock(cmd.input?.key,()=>handle(cmd))
  if(cmd.action==='publish')return withLock(cmd.key,async()=>{
   try{return await handle(cmd)}
   catch(error){
    if(idOK(cmd.key)&&!fs.existsSync(trashFile(cmd.key)))delivery.fail(cmd.key,cmd.rev)
    throw error
   }
  })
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
  handle=desk(event=>reply({event}),undefined,(boot,backup=false)=>reply({boot,backup}))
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
