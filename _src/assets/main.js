import {hydrate} from './labs.js'
const q=s=>document.querySelector(s)
const menu=q('#menu'),nav=q('#primaryNav')
nav.querySelector('.active')?.setAttribute('aria-current','page')
function menuOpen(on){
 menu.setAttribute('aria-expanded',String(on))
 nav.classList.toggle('open',on)
 // The navigation precedes its trigger in the desktop tab order.
 if(on)nav.querySelector('a[href]')?.focus({preventScroll:true})
}
menu.onclick=()=>menuOpen(!nav.classList.contains('open'))
document.addEventListener('click',ev=>{if(!ev.target.closest('header'))menuOpen(false)})
document.addEventListener('focusin',ev=>{
 if(nav.classList.contains('open')&&ev.target!==menu&&!nav.contains(ev.target))menuOpen(false)
})
q('#theme').onclick=()=>{
 const root=document.documentElement
 root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
 try{localStorage.theme=root.dataset.theme}catch{}
}
const dialog=q('#finder'),input=q('#finder input'),results=q('#results'),matches=q('#matches')
const searchUrl=document.currentScript?.dataset?.search||'search.js'
let loadingText,selectedResult=0
function getText(){
 if(window.qxText)return Promise.resolve(true)
 if(!loadingText)loadingText=new Promise(resolve=>{
  const script=document.createElement('script')
  script.src=searchUrl
  script.onload=()=>resolve(!!window.qxText)
  script.onerror=()=>{loadingText=null;resolve(false)}
  document.head.append(script)
 })
 return loadingText
}
const lower=value=>String(value||'').normalize('NFC').toLowerCase()
const searchWords=query=>lower(query).trim().split(/\s+/).filter(Boolean)
const titleKey=value=>lower(value).trim().replace(/\s+/g,' ').replace(/[?!！？]+$/u,'')
function matchPost(p,words){
 if(!words.length)return {p,score:0,offset:-1}
 const names=[p.title,...(p.aliases||[])],titles=names.map(titleKey)
 const phrase=titleKey(words.join(' '))
 if(phrase){
  const exact=titles.indexOf(phrase)
  const index=exact>=0?exact:titles.findIndex(t=>t.includes(phrase))
  if(index>=0)return {p,score:exact>=0?6:5,alias:index?names[index]:'',offset:-1}
 }
 const info=lower([p.subject,p.tag,p.artist,p.date,p.series,p.part?String(p.part)+'편':'',...(p.keywords||[]).flatMap(t=>[t,'#'+t])].join(' '))
 const summary=lower([p.summary,p.altSummary].join(' ')),body=lower(window.qxText?.[p.slug]||p.text)
 let score=4,offset=-1
 for(const word of words){
  if(titles.some(title=>title.includes(word)))continue
  if(info.includes(word)){score=Math.min(score,3);continue}
  // Avoid matching "a die" in an unrelated sentence about gradients.
  const whole=words.length>1&&/^[a-z]{1,3}$/.test(word)?new RegExp('\\b'+word+'\\b'):null
  if(whole?whole.test(summary):summary.includes(word)){score=Math.min(score,2);continue}
  const at=whole?body.search(whole):body.indexOf(word)
  if(at<0)return null
  score=1
  if(offset<0)offset=at
 }
 return {p,score,offset}
}
function previewText(hit){
 // Body matches stay searchable without displaying raw notation or a diary preface.
 if(hit.p.slug)return hit.p.summary||hit.alias||''
 if(hit.alias)return hit.alias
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
 if(term&&!window.qxText){results.replaceChildren();matches.textContent='Searching…';await getText()}
 if(seq!==searchRequest)return
 results.replaceChildren();input.removeAttribute('aria-activedescendant')
 const words=searchWords(term)
 const hits=window.catalog.map(p=>matchPost(p,words)).filter(Boolean).sort((a,b)=>b.score-a.score)
 for(const hit of term?hits:hits.slice(0,6)){
  const {p}=hit
  const a=go(p.url,'');a.id='hit-'+results.children.length
  const label=make('div','resultText',p.title)
  const snippet=previewText(hit)||p.summary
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
 matches.textContent=!term?'Recent posts':!window.qxText?'Searching titles and topics only':
  !hits.length?'No results. Try a title, subject or artist.':hits.length===1?'1 result':hits.length+' results'
 results.scrollTop=0;selectResult(0)
}
q('#find').onclick=()=>{menuOpen(false);dialog.showModal();input.focus();input.select();search()}
dialog.querySelector('button').onclick=()=>dialog.close()
function resultLink(ev){
 if(ev.defaultPrevented||ev.button!==0||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return
 return ev.target.closest('a[href]')
}
// A fragment link can navigate within the current page without unloading the dialog.
results.onclick=ev=>{if(resultLink(ev))dialog.close()}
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
const changer=q('.changer')
if(changer&&changer.dataset.slides){
 const card=q('.print'),picture=card.querySelector('img'),label=card.querySelector('span')
 const slides=JSON.parse(changer.dataset.slides)
 let index=Number(card.dataset.index)
 const number=n=>String(n).padStart(2,'0')
 function step(delta){
  index=(index+delta+slides.length)%slides.length
  const art=slides[index]
  card.dataset.index=index;card.href=art.url;card.title=label.textContent=picture.alt=art.title
  picture.src=art.src
  changer.querySelector('output').textContent=number(index+1)+' / '+number(slides.length)
  changer.querySelector('span').textContent=art.title
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   picture.animate([{opacity:.48,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'})
 }
 changer.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>step(j?1:-1))
 card.closest('.collage').addEventListener('keydown',ev=>{
  if(ev.altKey||ev.metaKey||ev.ctrlKey||!['ArrowLeft','ArrowRight'].includes(ev.key))return
  ev.preventDefault();step(ev.key==='ArrowLeft'?-1:1)
 })
 let start=null,suppress=false
 card.addEventListener('touchstart',ev=>{start=ev.touches.length===1?ev.touches[0]:null;suppress=false},{passive:true})
 card.addEventListener('touchend',ev=>{
  if(!start||ev.touches.length)return
  const x=ev.changedTouches[0].clientX-start.clientX,y=ev.changedTouches[0].clientY-start.clientY
  start=null
  if(Math.abs(x)>36&&Math.abs(x)>Math.abs(y)*1.45){
   suppress=true;step(x>0?-1:1)
   setTimeout(()=>{suppress=false},450)
  }
 },{passive:true})
 card.addEventListener('click',ev=>{if(suppress){ev.preventDefault();suppress=false}})
}
hydrate()
