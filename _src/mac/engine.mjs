import fs from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline'
import {pathToFileURL} from 'node:url'
import {published,slugOk} from '../build.mjs'
import {storeFor} from '../access-store.mjs'
import {normalizeHome} from '../home.mjs'
import {art} from '../archive.mjs'
import {loginInfo,login,oid,publish,publishHome,stop} from './publisher.mjs'

const base='.private/studio/'
const docs=base+'drafts/'
const profile=base+'profile.json'
const write=(path,object)=>{
 const temp=path+'.'+randomUUID()+'.tmp'
 fs.writeFileSync(temp,JSON.stringify(object),{mode:0o600,flag:'wx'})
 fs.renameSync(temp,path)
}
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const idOK=k=>typeof k==='string'&&(/^[ps]\d\d$|^n[a-f0-9]{24}$/.test(k)||(k.startsWith('a-')&&slugOk(k.slice(2))))
const date=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const fields=['title','body','date','tag','subject','summary','slug']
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
 function data(key,withImages=false){
  if(!idOK(key))stop('잘못된 글 번호입니다.')
  const fromDisk=fs.existsSync(file(key))
  let p
  if(fromDisk)p=read(file(key))
  else if(basePosts.has(key)){
   const {slug,title,subject,date,tag,summary,body,created,originalId}=basePosts.get(key)
   p={key,slug,title,subject,date,tag,summary,body,created,originalId,secret:false,fixed:true,live:true,
    version:oid(fs.readFileSync('posts/'+slug+'.md'))}
  }else if(hidden.has(key)){
   const row=hidden.get(key)
   p={key,title:row.title,date:row.date,secret:true,group:row.group,slug:'',fixed:true,live:false}
   if(withImages)Object.assign(p,store.prepare(key).posts[0])
  }else stop('원고를 찾을 수 없어요.')
  if(withImages){
   if(hidden.has(key)&&!p.images)p.images=store.prepare(key).posts[0].images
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
   const {key,title,date,secret,group,live,draft,updated,slug}=data(k)
   return {key,title,date,secret,group,live,draft,updated,slug}
  }).sort((a,b)=>(b.updated||0)-(a.updated||0)||String(b.date).localeCompare(String(a.date)))
 }
 function save(input){
  const p=data(input.key,true)
  if((input.rev||0)!==(p.rev||0))stop('다른 창에서 이 글이 바뀌었습니다. 원고를 복사한 뒤 다시 열어 주세요.')
  if(input.secret!==p.secret&&p.fixed)stop('이 글의 공개 범위는 고정되어 있습니다.')
  if(!p.fixed)p.secret=!!input.secret
  for(const f of fields){
   if(f==='slug'&&p.fixed)continue
   if(typeof input[f]!=='string')stop('글 입력값을 확인하세요.')
   p[f]=input[f]
  }
  if(Buffer.byteLength(p.body)>24000000)stop('본문이 24MB를 넘었습니다. 이미지를 줄여 주세요.')
  delete p.images;delete p.link
  p.draft=true;p.rev=(p.rev||0)+1;p.updated=Date.now()
  write(file(p.key),p)
  return {rev:p.rev}
 }
 return async function handle({action,key,input,kind,pass,confirm,rev}){
  if(action==='list')return {items:list(),...loginInfo(),connected:profileInfo().kind||null}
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
    const result=publishHome(config,state.version,connection,fixture)
    next.version=result.version;next.draft=false
   }
   write(layoutFile,next)
   return next
  }
  if(action==='new'){
   const key='n'+randomBytes(12).toString('hex')
   const post={key,date:date(),title:'',subject:'Notes',summary:'',tag:'Notes',slug:'post-'+key.slice(1,11),secret:false,body:'',updated:Date.now(),draft:true}
   write(file(key),post);return post
  }
  if(action==='open')return data(key,true)
  if(action==='save')return save(input)
  if(action==='connect'){
   const connected=await login(kind,send)
   write(profile,{kind:connected})
   return {connected}
  }
  if(action==='disconnect'){write(profile,{});return {}}
  if(action==='publish'){
   const p=data(key,true)
   if((p.rev||0)!==(rev||0))stop('글이 바뀌었습니다. 먼저 다시 열어 주세요.')
   const connection=profileInfo().kind
   if(!fixture&&!connection)stop('GitHub 로그인 후 발행할 수 있어요.')
   if(!p.secret&&(!slugOk(p.slug)||(!basePosts.has(key)&&basePosts.has('a-'+p.slug))))stop('글 주소가 이미 있거나 사용할 수 없습니다.')
   if(!p.secret&&hidden.has(key))stop('잠긴 원고는 공개할 수 없어요.')
   if(p.secret){
    if(p.body.match(/!\[[^\]]*\]\(https?:\/\//i))stop('잠긴 글에는 외부 사진 링크 대신 이미지 파일을 붙여 넣어 주세요.')
    p.images=Object.fromEntries(Object.entries(p.images||{}).filter(([ref])=>p.body.includes(ref)))
   }
   const result=await publish({key,post:p,secret:p.secret,expected:p.version,slug:p.slug,kind:connection,pass,confirm},send,fixture)
   delete p.images
   Object.assign(p,{version:result.version,link:result.link,fixed:true,live:true,draft:false,rev:(p.rev||0)+1,updated:Date.now()})
   write(file(key),p)
   return {link:result.link,rev:p.rev}
  }
  stop('알 수 없는 요청입니다.')
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077)
 const reply=o=>process.stdout.write(JSON.stringify(o)+'\n')
 reply({boot:'보관함 준비 중'})
 const handle=desk(event=>reply({event}))
 reply({boot:'원고 불러오기'})
 for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  let id=0
  try{
   const cmd=JSON.parse(line);id=cmd.id;reply({boot:'원고 표시 중'})
   reply({id,ok:true,value:await handle(cmd)})
  }catch(e){reply({id,ok:false,error:e.forEditor?e.message:'작업을 끝내지 못했습니다. 연결과 로컬 원고를 확인하세요.'})}
 }
}
