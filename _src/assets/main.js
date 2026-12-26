import {hydrate} from './labs.js'
import {art} from '../archive.mjs'
const q=s=>document.querySelector(s)
q('#theme').onclick=()=>{const root=document.documentElement;root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.theme=root.dataset.theme}catch{}}
q('#menu').onclick=()=>q('nav').classList.toggle('open')
const dialog=q('dialog'),input=q('dialog input')
function search(){
 const term=input.value.trim().toLowerCase()
 const r=q('#results')
 r.replaceChildren()
 for(const p of window.catalog.filter(p=>Object.values(p).join(' ').toLowerCase().includes(term))){
 const a=document.createElement('a');a.href=p.url;a.textContent=p.title
 const tag=document.createElement('small');tag.textContent=p.tag;a.prepend(tag);r.append(a)
 }
 if(!r.children.length)r.textContent='검색 결과가 없습니다.'
}
q('#find').onclick=()=>{dialog.showModal();input.focus();search()}
dialog.querySelector('button').onclick=()=>dialog.close()
input.oninput=search
document.onkeydown=ev=>{
 if(!dialog.open&&ev.key==='/'&&!ev.target.matches('input,select,textarea')){ev.preventDefault();q('#find').click()}
 if(dialog.open&&ev.key==='Enter'&&ev.target===input)q('#results a')?.click()
}
if(q('#entries')){
 const f=()=>{let count=0
 for(const a of document.querySelectorAll('.row')){
 a.hidden=!(a.textContent.toLowerCase().includes(q('.filters input').value.trim().toLowerCase())&&(!q('select').value||a.querySelector('span').textContent===q('select').value))
 if(!a.hidden)count++
 }
 q('.filters output').textContent=count+'편'}
 q('.filters input').oninput=q('select').onchange=f;f()
}
if(q('.changer')){
 let k=0
 document.querySelectorAll('.changer button').forEach((b,j)=>b.onclick=()=>{
 k=(k+(j?1:-1)+art.length)%art.length
 q('.print img').src='assets/'+art[k].img;q('.print img').alt=art[k].title
 q('.print').href=art[k].url;q('.changer output').textContent='0'+(k+1)+' / 04'
 })
}
hydrate()

const zoom=document.createElement('dialog')
zoom.id='photoZoom'
zoom.innerHTML='<button type="button" aria-label="이미지 닫기">×</button><img alt="">'
document.body.append(zoom)
function dismissImage(){zoom.close();zoom.querySelector('img').removeAttribute('src')}
zoom.onclick=dismissImage
zoom.onclose=()=>zoom.querySelector('img').removeAttribute('src')
window.addEventListener('pagehide',dismissImage)
document.addEventListener('click',ev=>{
 if(!ev.target.matches('.prose img')||ev.target.closest('a'))return
 zoom.querySelector('img').src=ev.target.src
 zoom.showModal()
 zoom.scrollTo(0,0)
})
