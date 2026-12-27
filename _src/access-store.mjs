// Local editor only. Source files and pending packages are kept out of builds.
import fs from 'node:fs'
import {join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {checkRichManuscript} from './mac/writing.mjs'
const read=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const digest=data=>createHash('sha256').update(data).digest('hex')
export const draftId=slug=>'n'+digest(slug+'.json').slice(0,24)
const valid=id=>/^(owner|[ps]\d{2}|n[a-f0-9]{24})$/.test(id)
export function storeFor(root='../../private-backups',local='.private'){
 const pending=join(local,'protected')
 const index=join(root,'visibility.json')
 const fileFor=id=>join(pending,id+'.bin')
 function entries(){
  const rows=new Map()
  if(fs.existsSync(index)){
   const ids=read(index)
   for(const [group,letter] of [['protected','p'],['private','s']]){
    for(const [j,i] of ids[group].entries()){
     if(!Number.isInteger(i))throw Error('Invalid backup')
     const file=join(root,'converted',i+'.json')
     const p=read(file)
     const id=letter+String(j+1).padStart(2,'0')
     rows.set(id,{id,title:p.title,date:p.date,group:letter==='p'?'보호글':'비공개',file,number:i})
    }
   }
   if(ids.private.length)rows.set('owner',{id:'owner',title:'비공개 '+ids.private.length+'편을 한 비밀번호로 열기',group:'모아보기',date:''})
  }
  if(fs.existsSync(local))for(const name of fs.readdirSync(local)){
   if(!/^[a-z0-9-]+\.json$/.test(name))continue
   const file=join(local,name),draft=read(file)
   if(!draft.title||!draft.body||fs.existsSync(join('posts',name.slice(0,-5)+'.md.enc')))continue
   const id=draftId(name.slice(0,-5))
   rows.set(id,{id,title:draft.title,date:draft.date,group:'새 초안',file,slug:name.slice(0,-5)})
  }
  return rows
 }
 function list(){
  return [...entries().values()].map(({id,title,date,group,slug})=>({id,title,date,group,slug,ready:fs.existsSync(fileFor(id))}))
 }
 function post(row){
  const p=read(row.file),images={}
  for(let j=1;j<=Number(p.images||0);j++){
   const name='p'+row.number+'-'+String(j).padStart(2,'0')+'.webp'
   images['./media/'+name]=fs.readFileSync(join(root,'secret-images',name)).toString('base64')
  }
  return {title:p.title,subject:p.subject||p.tag||'',date:p.date,body:p.body,images,...(['text','rich'].includes(p.format)?{format:p.format}:{})}
 }
 // The desktop editor may reopen a partially written draft before its
 // photos are resolved. Only require publishable content when sealing it.
 function readDraft(id){
  const row=entries().get(id)
  if(!row?.file)throw Error('Unknown entry')
  return post(row)
 }
 function prepare(id){
  const rows=entries()
  if(!rows.has(id))throw Error('Unknown entry')
  const posts=id==='owner'?[...rows.values()].filter(x=>x.id.startsWith('s')).map(post):[post(rows.get(id))]
  for(const p of posts)if(p.format==='rich')checkRichManuscript(p.body,{requireContent:true,localImage:node=>{
   if(!p.images[node.src])throw Error('잠긴 글의 원본 사진을 찾을 수 없어요. 다시 첨부해 주세요.')
  }})
  return {posts,version:fs.existsSync(fileFor(id))?digest(fs.readFileSync(fileFor(id))):'new'}
 }
 function save(id,data,previous){
  if(!valid(id)||!entries().has(id)||data.length<45||data.length>24000000)throw Error('Invalid package')
  const path=fileFor(id)
  fs.mkdirSync(pending,{recursive:true,mode:0o700})
  if(previous!==(fs.existsSync(path)?digest(fs.readFileSync(path)):'new'))throw Error('Version conflict')
  const temp=path+'.'+randomUUID()+'.tmp'
  fs.writeFileSync(temp,data,{flag:'wx',mode:0o600})
  fs.renameSync(temp,path)
 }
 function localBytes(id){
  if(valid(id)&&fs.existsSync(fileFor(id)))return fs.readFileSync(fileFor(id))
 }
 function prepared(){
  if(!fs.existsSync(pending))return []
  return fs.readdirSync(pending).filter(f=>f.endsWith('.bin')&&valid(f.slice(0,-4))).map(f=>f.slice(0,-4)).sort()
 }
 return {list,prepare,save,localBytes,prepared,readDraft}
}
