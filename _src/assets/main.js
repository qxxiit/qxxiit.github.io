import {hydrate} from './labs.js'
import {art} from '../archive.mjs'
const q=s=>document.querySelector(s)
const menu=q('#menu'),nav=q('#primaryNav')
nav.querySelector('.active')?.setAttribute('aria-current','page')
function menuOpen(on){
 menu.setAttribute('aria-expanded',String(on))
 nav.classList.toggle('open',on)
}
menu.onclick=()=>menuOpen(!nav.classList.contains('open'))
document.addEventListener('click',ev=>{if(!ev.target.closest('header'))menuOpen(false)})
document.addEventListener('focusin',ev=>{if(!ev.target.closest('header'))menuOpen(false)})
q('#theme').onclick=()=>{
 const root=document.documentElement
 root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
 try{localStorage.theme=root.dataset.theme}catch{}
}
const dialog=q('#finder'),input=q('#finder input'),results=q('#results'),matches=q('#matches')
let loadingText,selectedResult=0
function getText(){
 if(window.qxText)return Promise.resolve(true)
 if(!loadingText)loadingText=new Promise(resolve=>{
  const script=document.createElement('script')
  script.src='search.js'
  script.onload=()=>resolve(!!window.qxText)
  script.onerror=()=>{loadingText=null;resolve(false)}
  document.head.append(script)
 })
 return loadingText
}
const lower=value=>String(value||'').normalize('NFC').toLowerCase()
function matchPost(p,words){
 const title=lower(p.title),info=lower([p.subject,p.tag,p.summary,p.artist,p.date].join(' ')),body=lower(window.qxText?.[p.slug]||p.text)
 let score=0,offset=-1
 for(const word of words){
  if(title.includes(word))score+=title===word?18:9
  else if(info.includes(word))score+=5
  else if(body.includes(word)){score++;if(offset<0)offset=body.indexOf(word)}
  else return null
 }
 return {p,score,offset}
}
function previewText(hit){
 const source=window.qxText?.[hit.p.slug]||hit.p.text||''
 const start=Math.max(0,hit.offset-35)
 if(hit.offset<0)return ''
 const plain=source.slice(start,start+106).replace(/\*\*|\x60|\$/g,'').replace(/\s*\|\s*/g,' · ')
  .replace(/\\(?:text|mathrm|operatorname|mathbf)\{([^}]+)\}/g,'$1').replace(/\\([A-Za-z]+)/g,'$1')
 return (start?'…':'')+plain+(source.length>start+106?'…':'')
}
function selectResult(index){
 const nodes=[...results.children]
 if(!nodes.length)return
 nodes[selectedResult]?.classList.remove('chosen')
 selectedResult=(index+nodes.length)%nodes.length
 const target=nodes[selectedResult]
 target.classList.add('chosen')
 input.setAttribute('aria-activedescendant',target.id)
 if(target.offsetTop<results.scrollTop||target.offsetTop+target.clientHeight>results.scrollTop+results.clientHeight)results.scrollTop=Math.max(0,target.offsetTop-30)
}
let searchRequest=0
async function search(){
 const term=lower(input.value.trim()),seq=++searchRequest
 if(term&&!window.qxText){results.replaceChildren();matches.textContent='공개 글에서 찾고 있어요…';await getText()}
 if(seq!==searchRequest)return
 results.replaceChildren();input.removeAttribute('aria-activedescendant')
 const words=term?term.split(/\s+/):[]
 const hits=window.catalog.map(p=>matchPost(p,words)).filter(Boolean).sort((a,b)=>b.score-a.score)
 for(const hit of term?hits:hits.slice(0,6)){
  const {p}=hit
  const a=go(p.url,'');a.id='hit-'+results.children.length
  const label=make('div','resultText',p.title)
  const snippet=previewText(hit)
  if(snippet){
   const context=make('span','snippet')
   const word=words.find(w=>lower(snippet).includes(w))
   const start=word?lower(snippet).indexOf(word):-1
   if(start<0)context.textContent=snippet
   else context.append(snippet.slice(0,start),make('mark','',snippet.slice(start,start+word.length)),snippet.slice(start+word.length))
   label.append(context)
  }
  a.append(make('small','',p.tag),label)
  if(p.date)a.append(make('time','',p.date.slice(2).replaceAll('-','.')))
  results.append(a)
 }
 matches.textContent=!term?'최근 글':!window.qxText?'본문을 불러오지 못해 제목과 분류에서만 찾았어요.':hits.length?hits.length+'개 결과':'다른 검색어로 찾아보세요.'
 results.scrollTop=0;selectResult(0)
}
q('#find').onclick=()=>{menuOpen(false);dialog.showModal();input.focus();input.select();search()}
dialog.querySelector('button').onclick=()=>dialog.close()
input.oninput=search
input.onkeydown=ev=>{
 if(ev.isComposing||ev.keyCode===229)return
 if(['ArrowUp','ArrowDown'].includes(ev.key)){ev.preventDefault();selectResult(selectedResult+(ev.key==='ArrowDown'?1:-1))}
 if(ev.key==='Enter'){ev.preventDefault();results.children[selectedResult]?.click()}
}
dialog.onclick=ev=>{
 if(ev.target!==dialog)return
 const r=dialog.getBoundingClientRect()
 if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close()
}
document.onkeydown=ev=>{
 if(ev.defaultPrevented||ev.isComposing||document.querySelector('dialog[open]'))return
 if(ev.key==='Escape'&&nav.classList.contains('open')){menuOpen(false);menu.focus()}
 if((ev.key==='/'||((ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==='k'))&&!ev.target.matches('input,select,textarea,[contenteditable]')){
  ev.preventDefault();q('#find').click()
 }
}
if(q('.changer')){
 let k=Number(q('.print').dataset.index||0)
 document.querySelectorAll('.changer button').forEach((b,j)=>b.onclick=()=>{
  k=(k+(j?1:-1)+art.length)%art.length
  q('.print img').src='assets/'+art[k].img;q('.print img').alt=art[k].title
  q('.print').href=art[k].url;q('.changer output').textContent='0'+(k+1)+' / 04'
 })
}
hydrate()
