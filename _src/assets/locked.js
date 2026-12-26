import {decrypt,unlockKey} from './decrypt.mjs'
import {render} from '../render.mjs'
import {hydrate} from './labs.js'
const q=s=>document.querySelector(s)
const form=q('#unlock'),select=q('#which'),keyInput=q('#password'),message=q('#lockMessage'),panel=q('#personal')
const list=q('#lockList'),read=q('#secretArticle'),filter=q('#filterSecret')
const keys=Array.from({length:24},(_,k)=>'p'+String(k+1).padStart(2,'0'))
const titleFor=id=>id==='owner'?'내 전용 암호로 전체 열기':'보호글 '+id.slice(1)
for(const id of ['owner',...keys])select.add(new Option(titleFor(id),id))
const target=location.hash.slice(1)
if(keys.includes(target))select.value=target
function note(s){message.textContent=s}
function hashChange(){
 if(!form.hidden){select.value=keys.includes(location.hash.slice(1))?location.hash.slice(1):'owner';note('');keyInput.value=''}
}
select.onchange=()=>{history.replaceState(null,'',location.pathname+(select.value==='owner'?'':'#'+select.value));note('');keyInput.value='';keyInput.focus()}
window.addEventListener('hashchange',hashChange)
let records=[],active=null,session=0,ownerMode=false,master=null
const local=location.hostname==='127.0.0.1'&&location.port==='4271'
async function fetchRecord(id,pass,grant){
 if(id!=='owner'&&!keys.includes(id))throw Error('file')
 const response=await fetch('./vault/'+id+'.bin',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
 if(!response.ok)throw Error('file')
 const bytes=new Uint8Array(await response.arrayBuffer())
 const data=await decrypt(id,bytes,pass,grant)
 const key=local?await unlockKey(bytes,pass,grant):null
 return {id,data,key,salt:bytes.slice(0,16)}
}
function hide(){
 ++session;records=[];master=null;ownerMode=false;active=null
 q('#lockedBody').replaceChildren();list.replaceChildren();filter.value='';keyInput.value=''
 q('#revise').value='';q('#privateCount').textContent='';q('#listArea').hidden=true;q('#editBox').hidden=true;q('#lockedTitle').textContent='';q('#lockedMeta').textContent=''
 panel.hidden=true;form.hidden=false;form.querySelector('button').disabled=false;note('');read.hidden=true;hashChange()
}
q('#relock').onclick=hide
window.addEventListener('pagehide',hide)
window.addEventListener('pageshow',e=>{if(e.persisted)hide()})
function showList(){
 active=null;read.hidden=true;q('#lockedBody').replaceChildren();q('#listArea').hidden=false
 const term=filter.value.toLowerCase().trim()
 list.replaceChildren()
 for(const item of records){
 const p=item.data
 if(![p.title,p.body,p.subject,p.date,item.label].join(' ').toLowerCase().includes(term))continue
 const b=document.createElement('button');b.className='row'
 const meta=document.createElement('div');meta.className='meta';meta.textContent=item.label+' · '+p.subject
 const t=document.createElement('div');t.className='rowtitle';t.textContent=p.title
 const time=document.createElement('time');time.textContent=p.date
 b.append(meta,t,time);b.onclick=()=>show(item);list.append(b)
 }
 q('#privateCount').textContent=list.children.length+'편'
}
filter.oninput=showList
q('#returnList').onclick=showList
function display(p){
 const box=q('#lockedBody')
 box.innerHTML=render(p.body,true).html
 for(const image of box.querySelectorAll('img[data-private]')){
 const original=image.dataset.private
 if(Object.hasOwn(p.images,original)){image.src='data:image/webp;base64,'+p.images[original];image.removeAttribute('data-private')}
 else image.replaceWith(document.createTextNode(image.alt))
 }
 for(const link of box.querySelectorAll('a')){link.rel='noopener noreferrer';link.target='_blank'}
 hydrate(box)
}
function show(item){
 active=item
 const p=item.data
 q('#listArea').hidden=true;read.hidden=false
 q('#returnList').hidden=!ownerMode
 q('#lockedTitle').textContent=p.title
 q('#lockedMeta').textContent=item.label+' · '+p.subject+' · '+p.date
 q('#editBox').hidden=true;q('#revise').value=''
 q('#editLocked').hidden=!(ownerMode&&local)
 display(p)
 panel.scrollIntoView({block:'start'})
}
form.onsubmit=async ev=>{
 ev.preventDefault()
 const id=select.value,current=++session
 let password=keyInput.value.trim()
 if(!password)return
 keyInput.value='';form.querySelector('button').disabled=true;select.disabled=true
 note('잠금 해제 중…')
 try{
 const record=await fetchRecord(id,password)
 password=''
 if(current!==session)return
 let next=[]
 if(id==='owner'){
 const {posts,grants}=record.data
 next=posts.map((data,index)=>({id:'owner',index,data,label:'비공개'}))
 for(let n=0;n<keys.length;n+=6){
 if(current!==session)return
 const part=await Promise.all(keys.slice(n,n+6).map(async k=>({...await fetchRecord(k,null,grants[k]),label:titleFor(k)})))
 next.push(...part);note(next.length+'편 불러옴')
 }
 if(current!==session)return
 master=record;ownerMode=true;records=next.sort((a,b)=>b.data.created.localeCompare(a.data.created))
 showList()
 }else{ownerMode=false;records=[{...record,label:titleFor(id)}]}
 form.hidden=true;panel.hidden=false;note('')
 if(!ownerMode)show(records[0])
 }catch(err){
 hide()
 note(err.message==='file'||err.name==='TypeError'?'파일을 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.':'잠금을 풀 수 없습니다. 글 번호와 암호를 확인해 주세요.')
 }finally{password='';select.disabled=false;form.querySelector('button').disabled=false}
}
q('#editLocked').onclick=()=>{
 q('#editBox').hidden=false;q('#revise').value=active.data.body;q('#editLocked').hidden=true
 q('#saveMessage').textContent='';q('#revise').focus()
}
q('#revise').oninput=()=>display({...active.data,body:q('#revise').value})
q('#cancelLocked').onclick=()=>show(active)
q('#saveLocked').onclick=async()=>{
 if(!ownerMode||!local||!active)return
 const item=active,store=item.id==='owner'?master:item
 const content=q('#revise').value
 if(!content.trim())return
 const data=item.id==='owner'?{...master.data,posts:master.data.posts.map((p,i)=>i===item.index?{...p,body:content}:p)}:{...item.data,body:content}
 const iv=crypto.getRandomValues(new Uint8Array(12))
 q('#saveLocked').disabled=true
 try{
 const zipped=await new Response(new Blob([JSON.stringify(data)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
 const enc=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('qxxiit-v1/'+item.id)},store.key,zipped)
 const r=await fetch('/save-locked/'+item.id,{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:new Blob([store.salt,iv,enc])})
 if(!r.ok)throw Error()
 item.data.body=content
 if(active===item){show(item);q('#lockedMeta').append(' · 로컬 암호화 저장 완료')}
 }catch{q('#saveMessage').textContent='저장 실패. 서버 연결을 확인하세요.'}
 finally{q('#saveLocked').disabled=false}
}
