import {decrypt} from './decrypt.mjs'
import {render,plainSearchText} from '../render.mjs'
import {richText} from './rich.mjs'
import {hydrate} from './labs.js'
const q=s=>document.querySelector(s)
const form=q('#unlock'),select=q('#which'),input=q('#password'),message=q('#lockMessage'),panel=q('#personal')
const list=q('#lockList'),read=q('#secretArticle'),filter=q('#filterSecret')
let records=[],session=0,ids=[]
// Keep plain search text in memory only while the group is unlocked.
// Re-parsing the embedded image bytes on each keystroke can stall typing.
const visualText=new Map()
const lockTags=p=>Array.isArray(p.keywords)?p.keywords.map(k=>'#'+k).join(' '):''
const lockSeries=p=>p.series?p.series+(p.part?' · '+p.part+'편':''):''
function words(p){
 if(p.format!=='rich')return p.format==='text'?plainSearchText(p.body):p.body
 if(!visualText.has(p))visualText.set(p,richText(p.body))
 return visualText.get(p)
}
const same=q('#sameKey'),group=q('#together')
const personal=id=>/^s(?:\d{2}|[a-f0-9]{24})$/.test(id)
function restoreControls(){
 select.disabled=same.disabled=q('#open').disabled=false
 input.disabled=false
}
const local=location.hostname==='127.0.0.1'&&location.port==='4271'
const title=id=>id==='owner'?'내 비공개글 모음':(personal(id)?'비공개글 ':'보호글 ')+(id.length===3?id.slice(1):id.slice(-8))
function selectTarget(){
 if(!form.hidden){
 const id=location.hash.slice(1)
 const allPrivate=id==='private'&&ids.some(personal)
 if(allPrivate)select.value=ids.find(personal)
 else if(ids.includes(id))select.value=id
 same.checked=allPrivate&&ids.filter(personal).length>1
 group.hidden=!personal(select.value)||ids.filter(personal).length<2
 input.value='';message.textContent=id&&!allPrivate&&!ids.includes(id)?'아직 등록되지 않은 글입니다.':''
 }
}
function lock(){
 ++session;records=[];visualText.clear();input.value='';filter.value=''
 for(const id of ['#lockedBody','#lockedTitle','#lockedMeta','#privateCount','#lockList'])q(id).replaceChildren()
 if(q('#lockedBody').dataset)delete q('#lockedBody').dataset.toc
 q('#listArea').hidden=true;panel.hidden=true;read.hidden=true;form.hidden=false
 q('#listMessage').textContent=''
 restoreControls();selectTarget()
}
function showList(){
 read.hidden=true;q('#lockedBody').replaceChildren();q('#lockedTitle').replaceChildren();q('#lockedMeta').replaceChildren();q('#listArea').hidden=false
 const term=filter.value.trim().toLowerCase();list.replaceChildren()
 for(const p of records){
 if(term&&![p.title,p.subject,p.tag,p.summary,lockSeries(p),lockTags(p),words(p),p.date].join(' ').toLowerCase().includes(term))continue
 const b=document.createElement('button');b.className='row'
 for(const [cls,t] of [['meta',lockSeries(p)||p.subject],['rowtitle',p.title],['date',p.date]]){
 const x=document.createElement(cls==='date'?'time':'div');x.className=cls;x.textContent=t;b.append(x)
 }
 b.onclick=()=>show(p);list.append(b)
 }
 q('#privateCount').textContent=list.children.length+'편'
}
function show(p){
 q('#listArea').hidden=true;read.hidden=false;q('#returnList').hidden=records.length===1&&!same.checked
 q('#lockedTitle').textContent=p.title
 q('#lockedMeta').textContent=[p.subject,lockSeries(p),lockTags(p),p.date,window.qxxiitReadingTime?'약 '+window.qxxiitReadingTime(p.format==='rich'?words(p):p.body)+'분':''].filter(Boolean).join(' · ')
 const box=q('#lockedBody')
 if(box.dataset)box.dataset.toc=p.showToc===false?'off':'on'
 box.innerHTML=render(p.body,true,p.format).html
 for(const image of box.querySelectorAll('img[data-private]')){
 const source=image.dataset.private
 if(Object.hasOwn(p.images||{},source))image.src='data:image/webp;base64,'+p.images[source]
 else if(/^data:image\/(png|jpeg|gif|webp|avif);base64,[a-zA-Z0-9+/=]+$/.test(source))image.src=source
 else image.replaceWith(document.createTextNode(image.alt))
 image.removeAttribute('data-private')
 }
 for(const link of box.querySelectorAll('a[href]')){
  const href=link.getAttribute('href')
  // The page fragment stores the encrypted post ID. Local equation and
  // heading links should scroll in place without triggering a relock.
  if(/^#(?:eq-|s)\d+$/.test(href)&&box.querySelector(href)){
   link.onclick=ev=>{ev.preventDefault();box.querySelector(href)?.scrollIntoView({block:'start'})}
  }else{link.rel='noopener noreferrer';link.target='_blank'}
 }
 hydrate(box);panel.scrollIntoView({block:'start'})
}
q('#relock').onclick=lock
filter.oninput=showList;q('#returnList').onclick=showList
select.onchange=()=>{history.replaceState(null,'',location.pathname+'#'+select.value);selectTarget();input.focus()}
window.addEventListener('hashchange',lock)
window.addEventListener('pagehide',lock)
window.addEventListener('pageshow',ev=>{if(ev.persisted)lock()})
async function loadSealed(id,pass,sessionId){
 const res=await fetch('./sealed/'+id+'.bin',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
 if(!res.ok)throw Error('file')
 const bytes=new Uint8Array(await res.arrayBuffer())
 if(sessionId!==session)throw Error('cancelled')
 return decrypt(id,bytes,pass)
}
form.onsubmit=async ev=>{
 ev.preventDefault()
 const id=select.value
 if(!ids.includes(id)||!input.value||select.disabled)return
 const current=++session
 let pass=input.value
 input.value='';input.disabled=same.disabled=q('#open').disabled=select.disabled=true
 message.textContent='열고 있어요…'
 try{
  const posts=await loadSealed(id,pass,current)
  if(current!==session)return
  if(same.checked&&personal(id)){
   // This is opt-in for the owner's sNN group. Never mix in pNN or new posts.
   const rest=ids.filter(key=>personal(key)&&key!==id)
   let failures=0
   for(const [i,key] of rest.entries()){
    if(current!==session)return
    message.textContent='비공개글 여는 중 · '+(i+2)+' / '+(rest.length+1)
    try{posts.push(...await loadSealed(key,pass,current))}catch{failures++}
   }
   if(current!==session)return
   posts.sort((a,b)=>b.date.localeCompare(a.date))
   q('#listMessage').textContent=failures?'비밀번호가 다르거나 불러오지 못한 글 '+failures+'편은 제외했어요.':''
  }
  records=posts
  form.hidden=true;panel.hidden=false;message.textContent=''
  if(posts.length===1&&!same.checked)show(posts[0]);else showList()
 }catch(err){if(current===session){lock();message.textContent=err.message==='file'?'글을 찾지 못했습니다.':'비밀번호를 확인하세요.'}}
 finally{pass='';if(current===session)restoreControls()}
}
if(local)q('#manage').hidden=false
try{
 const r=await fetch('./protected-index.json',{cache:'no-store'})
 if(!r.ok)throw Error()
 ids=(await r.json()).filter(id=>/^(owner|[ps](?:\d{2}|[a-f0-9]{24})|n[a-f0-9]{24})$/.test(id))
 for(const id of ids)select.add(new Option(title(id),id))
 if(ids.length){
  q('#fields').hidden=false;q('#empty').hidden=true;selectTarget()
  const batch=q('#openPrivate')
  if(batch&&ids.filter(personal).length>1){
   batch.hidden=false
   batch.onclick=()=>{history.replaceState(null,'',location.pathname+'#private');selectTarget();input.focus()}
  }
 }
 else q('#empty').textContent=local?'글을 선택해 비밀번호를 먼저 설정하세요.':'아직 등록된 보호글이 없습니다.'
}catch{q('#empty').textContent='목록을 불러오지 못했습니다.'}
