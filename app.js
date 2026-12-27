(()=>{function hydrate(root=document){
 root.querySelectorAll('.lab').forEach(el=>{
 if(el.dataset.kind==='FunctionDemo')return qxFunctionLab(el)
 const q=s=>el.querySelector(s)
 if(el.dataset.kind==='ValueIterationDemo'){
 el.innerHTML=`<div class="flex"><b>Dice game</b><output></output></div><svg viewBox="0 0 320 122" role="img" aria-label="단계별 가치 변화"></svg><label>할인율 γ <input type="range" min="0" max="1" step=".01" value="`+el.dataset.gamma+`"><strong></strong></label><div class="flex"><button>초기화</button><button>10단계</button><button class="primary">한 단계 →</button></div>`
 let n=0
 function draw(){
 const g=+q('input').value
 let v=0,stay=0,pts=[]
 for(let i=0;i<=n;i++){
 if(i){stay=4+2*g*v/3;v=Math.max(10,stay)}
 pts.push([26+i*280/Math.max(10,n),108-v*8])
 }
 q('strong').textContent=g.toFixed(2)
 q('output').textContent='t = '+n+'  ·  V = '+v.toFixed(3)+'  ·  '+(!n?'시작':Math.abs(stay-10)<1e-9?'동점':stay>10?'stay':'quit')
 q('svg').innerHTML=[0,5,10,12].map(x=>`<text x="4" y="`+(111-8*x)+`" font-size="9" fill="currentColor">`+x+`</text><path stroke="currentColor" opacity=".18" stroke-dasharray="3 3" d="M26 `+(108-8*x)+`h283"/>`).join('')+'<polyline fill="none" stroke="var(--red)" stroke-width="2" points="'+pts.join(' ')+'"/>'+pts.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.6" fill="var(--red)"/>').join('')
 }
 q('input').oninput=()=>{n=0;draw()}
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{n=Math.min(100,i?n+(i===1?10:1):0);draw()})
 draw()
 }else{
 el.innerHTML=`<div class="flex"><b>Clean prediction</b><output></output></div><label>관측값 y <input type="range" min="-2" max="2" step=".001" value="-.693"><strong></strong></label><div class="axis"><i hidden></i></div><div class="posterior" aria-hidden="true"><div></div></div><div class="flex"><span></span><span></span></div><p>어디를 예측할까?</p><div class="flex"><button>왼쪽 점</button><button>두 점 사이</button><button>오른쪽 점</button></div><div class="labReplay" hidden><button type="button">관측값 변화 재생</button><button type="button">처음부터</button></div>`
 const answers=[...el.querySelectorAll('button')],replay=q('.labReplay')
 let picked,frame
 const stop=()=>{
  if(frame)cancelAnimationFrame(frame)
  frame=null
  answers[3].textContent='관측값 변화 재생'
 }
 function draw(){
 const y=+q('input').value,p=1/(1+Math.exp(2*y))
 q('strong').textContent=y.toFixed(3)
 const parts=el.querySelectorAll('span')
 q('.posterior div').style.width=(100*p)+'%'
 parts[0].textContent='−1  ·  '+(100*p).toFixed(1)+'%'
 parts[1].textContent=((1-p)*100).toFixed(1)+'%  ·  +1'
 if(picked!==undefined){
 replay.hidden=false
 answers.slice(0,3).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===picked)))
 q('i').hidden=false;q('i').style.left=(1-p)*100+'%'
 q('output').textContent='예측값 '+(1-2*p).toFixed(3)
 q('p').textContent=(picked===1?'정답! ':'두 점 사이야. ')+'빨간 점이 두 값의 가중평균을 따라간다.'
 }
 }
 q('input').oninput=()=>{stop();draw()}
 answers.slice(0,3).forEach((b,i)=>b.onclick=()=>{stop();picked=i;draw()})
 answers[3].onclick=()=>{
  if(frame){stop();return}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   q('input').value=+q('input').value<0?0:+q('input').value===0 ? .693 : -.693
   draw();return
  }
  const start=performance.now(),initial=+q('input').value
  function tick(now){
   if(!el.isConnected||document.hidden){stop();return}
   const t=Math.min(1,(now-start)/5400)
   const from=t<.3?initial:t<.65?-1.45:1.45
   const to=t<.3?-1.45:t<.65?1.45:0
   const step=t<.3?t/.3:t<.65?(t-.3)/.35:(t-.65)/.35
   q('input').value=String(from+(to-from)*(.5-.5*Math.cos(Math.PI*step)))
   draw()
   if(t<1)frame=requestAnimationFrame(tick)
   else stop()
  }
  answers[3].textContent='일시 정지'
  frame=requestAnimationFrame(tick)
 }
 answers[4].onclick=()=>{
  stop();picked=undefined;replay.hidden=true;q('i').hidden=true
  q('p').textContent='어디를 예측할까?';q('output').textContent=''
  answers.slice(0,3).forEach(b=>b.removeAttribute('aria-pressed'))
  q('input').value='-.693';draw()
 }
 draw()
 }
 })
 root.querySelectorAll('button.copy').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='완료'}catch{b.textContent='복사 실패'}})
}

// A small, fixed set of functions keeps authored demos usable offline.
// Only numeric parameters come from the manuscript, never executable code.
function qxFunctionLab(el){
 const fns={
  sine:['a sin(x − h) + k',x=>Math.sin(x)],
  quadratic:['a(x − h)² + k',x=>x*x],
  linear:['a(x − h) + k',x=>x],
  gaussian:['a exp(−(x − h)² / 2) + k',x=>Math.exp(-x*x/2)]
 }
 const [formula,fn]=Object.hasOwn(fns,el.dataset.fn)?fns[el.dataset.fn]:fns.sine
 el.innerHTML='<div class="flex"><b></b><button type="button">초기화</button></div><svg viewBox="0 0 540 246" role="img"></svg>'
 const svg=el.querySelector('svg')
 el.querySelector('b').textContent='y = '+formula
 const controls=[['amplitude','배율 a',.1,5,1],['shift','가로 이동 h',-4,4,0],['offset','세로 이동 k',-3,3,0]].map(([key,title,min,max,fallback])=>{
  const row=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output')
  const value=Number(el.dataset[key])
  Object.assign(input,{type:'range',min,max,step:'.1',defaultValue:String(Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback)})
  input.value=input.defaultValue
  input.oninput=()=>draw()
  out.style.minWidth='4em';out.style.textAlign='right'
  row.append(title,input,out);el.append(row)
  return {input,out,key}
 })
 function draw(){
  const [a,h,k]=controls.map(({input,out,key})=>{
   const v=Number(input.value)
   out.textContent=v.toFixed(1)
   if(el.dataset.editing==='true')el.dataset[key]=String(v)
   return v
  })
  const y=v=>123-12*v
  let html='<g fill="currentColor" font-size="13">'
  for(let i=-8;i<=8;i+=2){
   const x=270+30*i
   html+='<path d="M'+x+' 13v220 M30 '+y(i)+'h480" stroke="currentColor" stroke-opacity="'+(i?'.12':'.5')+'"/>'
   if(i%4===0)html+='<text text-anchor="middle" x="'+x+'" y="140">'+i+'</text>'+(i?'<text x="262" y="'+(y(i)+4)+'" text-anchor="end">'+i+'</text>':'')
  }
  const points=Array.from({length:401},(_,i)=>{
   const x=i/25-8
   return (270+30*x).toFixed(1)+','+y(a*fn(x-h)+k).toFixed(2)
  }).join(' ')
  svg.setAttribute('aria-label','y = '+formula+', a = '+a+', h = '+h+', k = '+k)
  svg.innerHTML=html+'</g><polyline fill="none" stroke="var(--red)" stroke-width="3" points="'+points+'"/><circle cx="'+(270+30*h)+'" cy="'+y(a*fn(0)+k)+'" r="4.5" fill="var(--red)"/>'
 }
 el.querySelector('button').onclick=()=>{for(const {input}of controls)input.value=input.defaultValue;draw()}
 draw()
}

function readingTime(source){
 let seconds=0
 const text=source.replace(/!\[[^\]]*\]\([^)]+\)/g,()=>{seconds+=12;return ' '})
 .replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
 .replace(/```[^\n]*\n([\s\S]*?)```/g,(_,code)=>{seconds+=Math.min(300,code.trim().split('\n').length*3);return ' '})
 .replace(/\$\$[\s\S]*?\$\$/g,()=>{seconds+=9;return ' '})
 .replace(/\$[^$\n]+\$/g,()=>{seconds+=2;return ' '})
 .replace(/https?:\/\/\S+/g,' ')
 const korean=(text.match(/[가-힣一-龥ぁ-ヿ]/g)||[]).length
 const words=(text.match(/[a-zA-Z0-9]+(?:['-]\w+)*/g)||[]).length
 return Math.max(1,Math.ceil(korean/440+words/210+seconds/60))
}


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
 const title=lower(p.title),info=lower([p.subject,p.tag,p.summary,p.artist,p.date,p.series,p.part?String(p.part)+'편':'',...(p.keywords||[]).flatMap(t=>[t,'#'+t])].join(' ')),body=lower(window.qxText?.[p.slug]||p.text)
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
const searchEnglish=document.documentElement.lang==='en'
let searchRequest=0
async function search(){
 const term=lower(input.value.trim()),seq=++searchRequest
 if(term&&!window.qxText){results.replaceChildren();matches.textContent=searchEnglish?'Searching…':'공개 글에서 찾고 있어요…';await getText()}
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
 matches.textContent=searchEnglish?(!term?'Recent posts':!window.qxText?'Searching titles and topics only':hits.length===1?'1 result':hits.length+' results'):!term?'최근 글':!window.qxText?'본문을 불러오지 못해 제목과 분류에서만 찾았어요.':hits.length?hits.length+'개 결과':'다른 검색어로 찾아보세요.'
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

// UI shared by the static site and its local preview.
const all=(s,root=document)=>[...root.querySelectorAll(s)]
const make=(el,cls='',txt='')=>{const item=document.createElement(el);item.className=cls;item.textContent=txt;return item}
const go=(url,text,cls='')=>{const a=make('a',cls,text);a.href=url;return a}
const articles=(window.catalog||[]).filter(x=>x.slug&&x.url===x.slug+'.html')
const postAt=url=>articles.find(p=>p.url===url)
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const current=postAt(location.pathname.split('/').pop())
const todayKR=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const mins=p=>p.minutes||readingTime(p.text||'')
window.qxxiitReadingTime=readingTime
const shades=['brick','teal','gold','indigo','plum','blue']
function isTag(p,value){return (p.keywords||[]).some(t=>lower(t)===lower(value))}
function seriesKey(value){return lower(value).trim().replace(/\s+/gu,' ')}
function seriesOptions(posts){
 const options=new Map()
 for(const p of posts){
  const key=seriesKey(p.series)
  if(key&&!options.has(key))options.set(key,p.series)
 }
 return options
}
function seriesLabel(p){return p.series+(p.part?' · '+p.part+'편':'')}
function compareParts(a,b){
 return (a.part??Infinity)-(b.part??Infinity)||(a.created||a.date).localeCompare(b.created||b.date)||a.slug.localeCompare(b.slug)
}
function tint(element,tag){
 if(!element)return
 let n=0;for(const ch of tag)n=(n*31+ch.charCodeAt(0))%997
 element.classList.add('course',shades[n%shades.length])
}
const footer=q('footer.wrap')
footer?.lastElementChild?.before(go('cv.html','CV'),go('feed.xml','RSS'))
if(q('#printCV'))q('#printCV').onclick=()=>window.print()
if(q('.hero')){
 try{
  if(!sessionStorage.getItem('qx-hello')){
   sessionStorage.setItem('qx-hello','1');q('.hero').classList.add('greet')
  }
 }catch{}

}
function decorateRow(a,p){
 if(!p)return
 if(p.tag)tint(a.querySelector('.meta span'),p.tag)
 const meta=a.querySelector('.meta')
 function addLabel(node){
  if(meta.textContent.trim())meta.append(make('em','','·'))
  meta.append(node)
 }
 if(p.series)addLabel(make('span','seriesName',seriesLabel(p)))
 addLabel(make('small','readTime',document.documentElement.lang==='en'?mins(p)+' min read':'약 '+mins(p)+'분'))
}
for(const a of all('a.row'))decorateRow(a,postAt(a.getAttribute('href')))
if(q('.calendar')){
 const chart=q('.calendar'),yearChoice=q('#yearChoice'),hint=q('.dayHint'),today=todayKR()
 const dates=new Map()
 for(const p of articles){if(!dates.has(p.date))dates.set(p.date,[]);dates.get(p.date).push(p)}
 const years=[...new Set([today.slice(0,4),...articles.map(p=>p.date.slice(0,4))])].sort().reverse()
 for(const y of years)yearChoice.add(new Option(y,y))
 function paintCalendar(){
  const year=Number(yearChoice.value),start=Date.UTC(year,0,1),offset=(new Date(start).getUTCDay()+6)%7
  const last=Date.UTC(year+1,0,1)
  let count=0,days=0
  chart.replaceChildren()
  for(let t=start,i=offset;t<last;t+=86400000,i++){
   const key=new Date(t).toISOString().slice(0,10),posts=dates.get(key)||[]
   const col=1+Math.floor(i/7)
   if(key.endsWith('-01')){
    const label=make('span','month',['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(key.slice(5,7))-1])
    label.style.gridArea='1 / '+col+' / 2 / '+(col+3);chart.append(label)
   }
   const day=posts.length?go('notes.html?date='+key,'','day filled'):make('span','day')
   if(posts.length){days++;count+=posts.length}
   day.dataset.level=key>today?'future':Math.min(4,posts.length)
   const text=key+' · '+posts.length+(posts.length===1?' post':' posts')
   day.title=text+(posts.length?'\n'+posts.map(p=>p.title).join('\n'):'')
   if(posts.length)day.setAttribute('aria-label','View '+text)
   day.style.gridArea=(2+i%7)+' / '+col
   day.onmouseenter=day.onfocus=()=>hint.textContent=text
   day.onmouseleave=day.onblur=()=>hint.textContent=summary
   chart.append(day)
  }
  const summary=year+' · '+count+(count===1?' post':' posts')+' on '+days+(days===1?' day':' days')
  hint.textContent=summary
  const lastDay=all('.day.filled',chart).at(-1)
  chart.parentElement.scrollLeft=lastDay?lastDay.offsetLeft-chart.parentElement.clientWidth+48:0
 }
 yearChoice.onchange=paintCalendar;paintCalendar()
}
// Only a deliberate bookmark stores a public slug in the browser.
function savedSlugs(){
 try{
  const ids=JSON.parse(localStorage.getItem('qx-saved')||'[]')
  if(Array.isArray(ids))return new Set(ids.filter(id=>articles.some(p=>p.slug===id)))
 }catch{}
 return new Set()
}
// The Notes landing page may show a hand-picked list or no list at all.
// Cross-page links and bookmarks refer to the complete public catalog.
function noteView({date,onlySaved,series,keyword,course}){
 return !!(date||onlySaved||series||keyword||course)
}
function publicNoteRow(p){
 const a=go(p.url,'','row'),meta=make('div','meta')
 if(p.tag)meta.append(make('span','',p.tag))
 if(p.tag&&p.subject)meta.append(make('em','','·'))
 if(p.subject)meta.append(p.subject)
 a.append(meta,make('div','rowtitle',p.title),make('time','',p.date.replaceAll('-','.')))
 decorateRow(a,p)
 return a
}
function catalogRows(chosen){
 const original=new Map(chosen.map(a=>[a.getAttribute('href'),a]))
 return articles.map(p=>original.get(p.url)||publicNoteRow(p))
}
if(q('#entries')){
 const params=new URLSearchParams(location.search),searchBox=q('.filters input'),course=q('.filters select'),output=q('.filters output')
 const favorites=q('#favorites'),order=q('#order'),list=q('#entries')
 const collection=q('#notesCollection'),startClosed=!!collection?.hidden
 const chosen=all('#entries .row'),chosenPosts=chosen.map(row=>postAt(row.getAttribute('href'))).filter(Boolean)
 const limited=startClosed||chosenPosts.length<articles.length
 const openSaved=startClosed?make('button','topic','책갈피'):null
 if(openSaved){
  openSaved.setAttribute('aria-controls','notesCollection')
  collection.before(openSaved)
  openSaved.onclick=()=>{onlySaved=true;filter();favorites.focus()}
 }
 let rows=chosen,expanded,fullRows
 let topic=params.get('topic')||'',date=params.get('date')||'',onlySaved=params.get('saved')==='1'
 if(date&&!/^\d{4}-\d\d-\d\d$/.test(date))date=''
 searchBox.value=params.get('q')||''
 if(limited){
  const tags=[...new Set(articles.map(p=>p.tag).filter(t=>t?.trim()))].sort()
  course.replaceChildren(course.options[0],...tags.map(t=>new Option(t,t)))
 }
 if([...course.options].some(o=>o.value===params.get('course')))course.value=params.get('course')
 if(['short','old'].includes(params.get('sort')))order.value=params.get('sort')
 let keyword=params.get('keyword')||'',series=params.get('series')||''
 const bySeries=seriesOptions(articles)
 const seriesNames=[...bySeries.values()]
 series=bySeries.get(seriesKey(series))||''
 if(!articles.some(p=>isTag(p,keyword)))keyword=''
 const filters=q('.topics')
 const day=make('button','dayFilter',date+' ×');day.onclick=()=>{date='';filter()}
 function setScope(){
  const full=limited&&noteView({date,onlySaved,series,keyword,course:course.value})
  if(expanded===full)return
  expanded=full
  if(startClosed){
   const restoreFocus=!full&&collection.contains(document.activeElement)
   collection.hidden=!full;openSaved.hidden=full
   if(restoreFocus)openSaved.focus()
  }
  const heading=collection?.querySelector('.collectionTitle')
  if(heading)heading.hidden=full
  if(full&&!fullRows)fullRows=catalogRows(chosen)
  rows=full?fullRows:chosen
  const posts=full?articles:chosenPosts,groups=new Map()
  for(const p of posts)if(p.subject?.trim())groups.set(p.subject,(groups.get(p.subject)||0)+1)
  if(!groups.has(topic))topic=''
  filters.replaceChildren(day)
  for(const [name,n] of [['',posts.length],...groups]){
   const b=make('button','topic',name||'전체')
   b.append(make('span','',n));b.dataset.group=name
   b.onclick=()=>{topic=name;date='';course.value='';filter()};filters.append(b)
  }
  sortRows()
 }
 // Deep links from a series or a keyword are visible and removable, including on mobile.
 const refinements=make('div','noteRefinements')
 const tagChip=make('button','noteChip','#'+keyword+' ×')
 tagChip.onclick=()=>{keyword='';filter()}
 const seriesBox=make('select','seriesBox')
 seriesBox.setAttribute('aria-label','시리즈 선택')
 for(const name of ['',...seriesNames]){
  const opt=make('option','',name||'모든 시리즈')
  opt.value=name;seriesBox.append(opt)
 }
 seriesBox.hidden=!seriesNames.length;seriesBox.value=series
 seriesBox.onchange=()=>{series=seriesBox.value;order.value='recent';sortRows();filter()}
 const clearAll=make('button','clearNotes','필터 초기화')
 const copyView=make('button','shareNotes','검색 링크 복사')
 let alertId
 copyView.onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);copyView.textContent='복사했어요'}
  catch{copyView.textContent='주소창에서 복사해 주세요'}
  clearTimeout(alertId);alertId=setTimeout(()=>copyView.textContent='검색 링크 복사',1800)
 }
 refinements.append(seriesBox,tagChip,clearAll,copyView)
 filters.after(refinements)
 const none=make('div','emptyResults'),emptyText=make('span')
 const clear=make('button','','필터 지우기')
 clear.onclick=clearAll.onclick=()=>{
  topic=date=searchBox.value=course.value=keyword=series=seriesBox.value=''
  onlySaved=false;order.value='recent';sortRows();filter()
 };none.append(emptyText,clear);list.after(none)
 const identify=a=>postAt(a.getAttribute('href'))||{
  title:a.querySelector('.rowtitle')?.textContent,tag:a.querySelector('.meta span')?.textContent,
  slug:a.getAttribute('href').replace(/\.html$/,''),minutes:Infinity
 }
 function sortRows(){
  const sequence=rows.slice()
  order.querySelector('option[value="recent"]').textContent=series?'회차순':!expanded&&list.dataset.ordered==='true'?'기본 순서':'최신순'
  if(series&&order.value==='recent')sequence.sort((a,b)=>compareParts(identify(a),identify(b)))
  if(order.value==='old')sequence.sort((a,b)=>(identify(a).created||identify(a).date).localeCompare(identify(b).created||identify(b).date))
  if(order.value==='short')sequence.sort((a,b)=>mins(identify(a))-mins(identify(b)))
  list.replaceChildren(...sequence)
 }
 let sequence=0
 async function filter(){
  const seq=++sequence
  setScope()
  const words=lower(searchBox.value.trim()).split(/\s+/).filter(Boolean)
  if(words.length&&!window.qxText){output.textContent='검색 중';await getText()}
  if(seq!==sequence)return
  const saved=savedSlugs()
  favorites.setAttribute('aria-pressed',String(onlySaved))
  favorites.textContent='책갈피'+(saved.size?' '+saved.size:'')
  if(openSaved)openSaved.textContent=favorites.textContent
  let count=0
  for(const a of rows){
   const p=identify(a);if(!p)continue
   const match=matchPost(p,words)
   a.hidden=!!((series&&seriesKey(series)!==seriesKey(p.series))||(keyword&&!isTag(p,keyword))||(date&&p.date!==date)||(course.value&&course.value!==p.tag)||(topic&&topic!==p.subject)||(onlySaved&&!saved.has(p.slug))||!match)
   a.querySelector('.excerpt')?.remove()
   if(!a.hidden){
    count++
    const snippet=previewText(match)
    if(snippet||p.summary)a.append(make('p','excerpt',snippet||p.summary))
   }
  }
  day.hidden=!date
  tagChip.hidden=!keyword
  const filtered=!!(topic||date||course.value||words.length||series||keyword||onlySaved||order.value!=='recent')
  clearAll.hidden=!filtered
  clearAll.textContent=expanded?(startClosed?'Notes로 돌아가기':'기본 목록으로'):'필터 초기화'
  // Local bookmarks belong to this browser.
  copyView.hidden=!filtered||onlySaved||!/^https?:$/.test(location.protocol)
  refinements.hidden=!filtered&&!seriesNames.length
  for(const b of all('.topic',filters))b.setAttribute('aria-pressed',String(b.dataset.group===topic&&!date))
  emptyText.textContent=onlySaved&&!saved.size?'공개 글에서 책갈피를 누르면 이 브라우저에서 다시 볼 수 있어요. ':words.length&&!window.qxText?'본문을 불러오지 못했어요. ':'조건에 맞는 글이 없어요. '
  none.hidden=count>0;output.textContent=count+'편'
  const query=new URLSearchParams()
  for(const [k,v] of Object.entries({topic,date,series,keyword,course:course.value,q:searchBox.value.trim(),sort:order.value==='recent'?'':order.value,saved:onlySaved?'1':''}))if(v)query.set(k,v)
  if(/^https?:$/.test(location.protocol))history.replaceState(null,'',location.pathname+(query.size?'?'+query:''))
 }
 searchBox.oninput=filter
 course.onchange=()=>{topic='';date='';filter()}
 favorites.onclick=()=>{onlySaved=!onlySaved;filter()}
 order.onchange=()=>{sortRows();filter()}
 window.addEventListener('pageshow',ev=>{if(ev.persisted)filter()})
 window.addEventListener('storage',ev=>{if(ev.key==='qx-saved')filter()})
 filter()
}
function addReaderActions(post,box,note){
 const strip=make('div','readingActions')
 const link=go('notes.html','← 전체 글','backNotes')
 const save=make('button','savePost','책갈피'),share=make('button','','링크 복사')
 const fonts=make('div','typeControls'),down=make('button','','가−'),up=make('button','','가＋')
 down.setAttribute('aria-label','글자 작게');up.setAttribute('aria-label','글자 크게')
 fonts.append(down,up);strip.append(link,fonts,save,share)
 q('.reading article>.more').replaceWith(strip)
 let timeout
 const announce=msg=>{clearTimeout(timeout);note.textContent=msg;timeout=setTimeout(()=>note.textContent='',2500)}
 const savedState=()=>{
  const saved=savedSlugs().has(post.slug)
  save.setAttribute('aria-pressed',String(saved))
  save.textContent=saved?'책갈피 해제':'책갈피'
  save.title=saved?'이 브라우저의 책갈피에서 지우기':'이 브라우저에 글 주소 저장'
 }
 savedState()
 save.onclick=()=>{
  const ids=savedSlugs(),already=ids.delete(post.slug)
  if(!already)ids.add(post.slug)
  try{
   localStorage.setItem('qx-saved',JSON.stringify([...ids]))
   savedState();announce(already?'책갈피에서 지웠어요.':'Notes의 책갈피에 저장했어요.')
  }catch{announce('이 브라우저에서는 저장할 수 없어요.')}
 }
 window.addEventListener('pageshow',savedState)
 window.addEventListener('storage',savedState)
 share.onclick=async()=>{
  try{await navigator.clipboard.writeText(new URL(post.url,location.href).href);announce('글 링크를 복사했어요.')}
  catch{announce('주소창에서 링크를 복사해 주세요.')}
 }
 let offset=0
 try{offset=Number(localStorage.getItem('qx-type-size'))||0}catch{}
 function size(delta){
  offset=Math.max(-1,Math.min(3,offset+delta))
  box.style.setProperty('--size-step',offset*2+'px')
  down.disabled=offset<=-1;up.disabled=offset>=3
  if(delta)try{localStorage.setItem('qx-type-size',String(offset))}catch{}
 }
 down.onclick=()=>size(-1);up.onclick=()=>size(1);size(0)
 if(!post.series&&!post.tag)return
 const series=post.series?articles.filter(p=>seriesKey(p.series)===seriesKey(post.series)).sort(compareParts):articles.filter(p=>p.tag===post.tag).reverse()
 if(series.length<2)return
 const index=series.indexOf(post)
 const via=post.series?'notes.html?series='+encodeURIComponent(post.series):'notes.html?course='+encodeURIComponent(post.tag)+'&sort=old'
 const group=make('section','morePosts'),label=go(via,(post.series||post.tag)+'  ·  '+(index+1)+' / '+series.length+'   전체 보기 →','seriesHead')
 const pair=make('div','adjacent');group.append(label,pair)
 for(const step of [-1,1]){
  const p=series[index+step]
  if(!p)continue
  const a=go(p.url,'',step<0?'older':'newer')
  a.append(make('small','',step<0?'← 이전 글':'다음 글 →'),make('strong','',p.title))
  pair.append(a)
 }
 box.after(group)
}
function hitBadge(post){
 if(post.showHits===false||q('.reading article[data-hits="off"]'))return
 if(location.origin!=='https://qxxiit.github.io'||location.pathname!=='/'+post.url||!q('.reading article')||!/^[a-z0-9-]+$/.test(post.slug))return
 const path='https://hits.sh/qxxiit.github.io/'+post.url
 const link=go(path+'/','','hits')
 link.rel='noopener noreferrer';link.target='_blank'
 link.title='오늘 / 누적 조회수 · Hits 통계 열기'
 const badge=make('img')
 badge.referrerPolicy='no-referrer';badge.alt='오늘 / 누적 조회수'
 badge.height=19
 badge.onload=()=>{link.replaceChildren(badge);link.classList.add('loaded')}
 badge.onerror=()=>{link.textContent='조회 통계 ↗'}
 badge.src=path+'.svg?view=today-total&label='+encodeURIComponent('조회')+'&color=665d53&labelColor=81766d'
 link.textContent='조회 통계 ↗';q('.reading article>.meta').append(link)
}
// Keep old fragment URLs from the import, even for blank separators.
function outlineHeadings(root){
 return all('h1[id],h2[id],h3[id],h4[id],.rich-body h5[id],.rich-body h6[id]',root).filter(h=>{
  if(h.textContent.trim()||h.querySelector('img,.katex'))return true
  const marker=make('div','sectionMarker')
  marker.id=h.id
  marker.setAttribute('aria-hidden','true')
  h.replaceWith(marker)
  return false
 })
}
function outlineLabel(h){
 const clean=h.cloneNode(true)
 for(const math of all('.katex',clean))math.replaceWith(math.querySelector('annotation')?.textContent||'수식')
 for(const img of all('img',clean))img.replaceWith(img.alt?.trim()||'그림')
 return clean.textContent.trim()||'소제목'
}
function articleTools(post){
 const reader=q('.reading'),meta=q('.reading article>.meta'),box=q('.reading .prose'),aside=q('.reading>aside')
 const edit=meta.querySelector('a')
 const category=go('notes.html?course='+encodeURIComponent(post.tag),post.tag)
 meta.replaceChildren()
 if(post.tag){tint(category,post.tag);meta.append(category)}
 meta.append(make('span','pubdate',post.date),make('span','readTime','읽는 데 약 '+mins(post)+'분'))
 if(edit)meta.append(edit)
 if(post.series||post.keywords?.length){
  const labels=make('div','articleLabels')
  if(post.series)labels.append(go('notes.html?series='+encodeURIComponent(post.series),seriesLabel(post),'seriesLink'))
  for(const word of post.keywords||[])labels.append(go('notes.html?keyword='+encodeURIComponent(word),'#'+word,'keywordLink'))
  meta.append(labels)
 }
 hitBadge(post)
 const bar=make('div','readingBar'),fill=make('div')
 bar.append(fill);bar.setAttribute('aria-hidden','true');document.body.append(bar)
 const heads=post.showToc===false||aside.hidden?[]:outlineHeadings(box)
 const toc=make('div','tocList'),line=make('i','indicator')
 const outline=make('div','tocHead','목차'),percent=make('output','','0%')
 outline.append(percent);aside.replaceChildren(outline,toc)
 const dock=make('div','readerDock'),top=go('#','↑','goTop'),open=make('button','openToc','목차')
 top.setAttribute('aria-label','맨 위로');dock.append(open,top);document.body.append(dock)
 const sheet=make('dialog','tocSheet'),close=make('button','','닫기')
 sheet.setAttribute('aria-label','목차')
 const sheetHead=make('div','flex','목차');sheetHead.append(close)
 sheet.append(sheetHead);document.body.append(sheet)
 const note=make('span','linkNotice');note.setAttribute('role','status');document.body.append(note)
 let fade
 const base=Math.min(...heads.map(el=>Number(el.tagName[1])))
 const anchors=heads.map(h=>{
  const label=outlineLabel(h)
  const a=go('#'+h.id,label,'chapter')
  a.dataset.depth=Math.min(2,Number(h.tagName[1])-base)
  toc.append(a)
  const share=make('button','shareHeading','#');share.title='이 소제목 링크 복사';share.setAttribute('aria-label',label+' 링크 복사')
  share.onclick=async()=>{
   const url=new URL(location.href);url.hash=h.id
   try{await navigator.clipboard.writeText(url.href);note.textContent='링크를 복사했어요.'}
   catch{location.hash=h.id;note.textContent='주소창에서 링크를 복사하세요.'}
   clearTimeout(fade);fade=setTimeout(()=>note.textContent='',2100)
  }
  h.append(share);return a
 })
 if(!heads.length){aside.hidden=open.hidden=true;reader.classList.add('noToc')}
 const mobile=toc.cloneNode(true),links=all('a',mobile);sheet.append(mobile);toc.append(line)
 open.onclick=()=>{sheet.showModal();links[active]?.focus()}
 close.onclick=()=>sheet.close()
 mobile.onclick=ev=>{if(ev.target.closest('a'))sheet.close()}
 addReaderActions(post,box,note)
 let active=-1,queued=false
 function update(){
  queued=false
  const bounds=box.getBoundingClientRect()
  const ratio=Math.max(0,Math.min(1,(innerHeight-bounds.top)/Math.max(1,bounds.height)))
  fill.style.transform='scaleX('+ratio+')'
  const text=Math.round(100*ratio)+'%'
  if(percent.textContent!==text||open.textContent==='목차'){percent.textContent=text;open.textContent='목차 · '+text}
  top.hidden=scrollY<380
  let n=0
  for(let j=0;j<heads.length;j++)if(heads[j].getBoundingClientRect().top<=Math.min(150,innerHeight*.26))n=j
  if(scrollY+innerHeight>=document.documentElement.scrollHeight-2)n=heads.length-1
  if(!heads.length)return
  const moved=active!==n
  if(moved)for(const group of [anchors,links]){group[active]?.removeAttribute('aria-current');group[n]?.setAttribute('aria-current','location')}
  active=n
  const a=anchors[n]
  line.style.transform='translateY('+a.offsetTop+'px)';line.style.height=a.offsetHeight+'px'
  if(moved&&(a.offsetTop<toc.scrollTop||a.offsetTop+a.offsetHeight>toc.scrollTop+toc.clientHeight))toc.scrollTo({top:Math.max(0,a.offsetTop-toc.clientHeight*.36),behavior:motion.matches?'instant':'smooth'})
 }
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(update)}}
 window.addEventListener('scroll',schedule,{passive:true})
 window.addEventListener('resize',()=>{active=-1;all('.chapter[aria-current]').forEach(a=>a.removeAttribute('aria-current'));schedule()})
 new ResizeObserver(schedule).observe(box)
 update()
}
if(current&&q('.reading'))articleTools(current)
if(q('#lockedBody'))new MutationObserver(()=>{
 const root=q('#lockedBody')
 if(root.dataset.toc==='off'||!root.childElementCount||root.querySelector('details.inlineToc'))return
 const headings=outlineHeadings(root)
 if(headings.length<2)return
 const d=make('details','inlineToc');d.append(make('summary','','목차 · '+headings.length+'개 항목'))
 for(const h of headings){
  const btn=make('button','',outlineLabel(h))
  btn.onclick=()=>{d.open=false;h.scrollIntoView({behavior:motion.matches?'instant':'smooth'})}
  d.append(btn)
 }
 root.prepend(d)
}).observe(q('#lockedBody'),{childList:true})

// These filters use only the already-rendered, public score list. No
// third-party player is loaded before the reader follows a link.
const scoreList=q('#scoreList')
if(scoreList){
 const query=q('#scoreQuery'),empty=q('#scoreEmpty')
 const buttons=all('.scoreTypes button'),items=all('li',scoreList)
 const normalize=s=>s.normalize('NFKC').toLowerCase().trim()
 const terms=items.map(li=>normalize([
  li.querySelector('strong').textContent,li.querySelector('.scoreBy')?.textContent,
  li.querySelector('.scoreMarks').textContent,li.dataset.kind,li.dataset.wip==='true'?'WIP':''
 ].join(' ')))
 let kind=''
 function apply(){
  let count=0
  const words=normalize(query.value).split(/\s+/)
  for(const [index,li] of items.entries()){
   const match=!kind||(kind==='wip'?li.dataset.wip==='true':kind===li.dataset.kind)
   li.hidden=!match||!words.every(word=>terms[index].includes(word))
   if(!li.hidden)count++
  }
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  empty.hidden=count>0
  q('#scoreCount').textContent=count+'곡'
 }
 function clear(){
  kind='';query.value='';apply()
 }
 function reveal(){
  const id=location.hash.slice(1)
  const target=items.find(li=>li.id===id)
  if(target?.hidden){clear();target.scrollIntoView({block:'center'})}
 }
 for(const b of buttons)b.onclick=()=>{kind=b.dataset.kind;apply()}
 query.oninput=apply
 empty.querySelector('button').onclick=()=>{clear();query.focus()}
 q('#scoreFilters').hidden=false
 apply()
 window.addEventListener('hashchange',reveal)
 window.addEventListener('pageshow',reveal)
}
if(current?.slug==='tistory-33'&&window.catalog.some(p=>p.url?.startsWith('studio.html#score-'))){
 const original=q('.reading article>.prose')
 original?.before(go('studio.html#scores','Studio에서 악보 검색 ↗','studioBrowse'))
}

// The gallery only retains image references while open, including on Locked.
function enableGallery(){
 const zoom=make('dialog')
 zoom.id='photoZoom';zoom.setAttribute('aria-label','이미지 크게 보기')
 const stage=make('div','imageStage'),img=make('img'),caption=make('span','caption'),count=make('output')
 stage.append(img)
 const controls=make('div','imageControls')
 function control(text,label,action){
  const btn=make('button','',text)
  btn.type='button';btn.title=label;btn.setAttribute('aria-label',label);btn.onclick=action
  return btn
 }
 let gallery=[],position=0,scale=1,x=0,y=0,origin
 const fingers=new Map()
 const smaller=control('−','축소',()=>magnify(scale/1.5)),larger=control('＋','확대',()=>magnify(scale*1.5))
 const fit=control('100%','화면에 맞추기',()=>magnify(1))
 const prev=control('←','이전 이미지',()=>display(position-1)),next=control('→','다음 이미지',()=>display(position+1))
 const close=control('×','이미지 닫기',()=>zoom.close())
 controls.append(prev,count,next,smaller,fit,larger,close)
 zoom.append(controls,stage,caption);document.body.append(zoom)
 const clamp=(v,r)=>Math.min(r,Math.max(-r,v))
 function paint(){
  x=clamp(x,Math.max(0,(img.offsetWidth*scale-stage.clientWidth)/2))
  y=clamp(y,Math.max(0,(img.offsetHeight*scale-stage.clientHeight)/2))
  img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'
  stage.classList.toggle('enlarged',scale>1)
  fit.textContent=Math.round(scale*100)+'%'
  smaller.disabled=scale<=1;larger.disabled=scale>=8
 }
 function magnify(level,cx=0,cy=0){
  const target=Math.max(1,Math.min(8,level)),ratio=target/scale
  x=cx-(cx-x)*ratio;y=cy-(cy-y)*ratio;scale=target
  paint()
 }
 function display(index){
  if(!gallery.length)return
  position=(index+gallery.length)%gallery.length
  const source=gallery[position]
  count.textContent=(position+1)+' / '+gallery.length
  prev.disabled=next.disabled=gallery.length===1
  img.src=source.currentSrc||source.src
  const after=source.parentElement.nextElementSibling
  caption.textContent=after?.matches('p:has(>em:only-child)')?after.textContent:source.alt
  img.alt=source.alt;img.draggable=false
  x=y=0;scale=1;paint()
 }
 function release(){
  gallery=[];fingers.clear();origin=null;img.removeAttribute('src');img.alt='';caption.textContent='';count.textContent=''
 }
 function dismiss(){if(zoom.open)zoom.close();release()}
 zoom.onclose=()=>{if(!zoom.open)release()}
 window.addEventListener('pagehide',dismiss)
 if(q('#lockedBody')){
  window.addEventListener('hashchange',dismiss)
  q('#relock').addEventListener('click',dismiss)
  new MutationObserver(()=>{if(zoom.open)dismiss()}).observe(q('#lockedBody'),{childList:true})
 }
 img.onload=paint;window.addEventListener('resize',()=>{if(zoom.open)paint()})
 function wire(root){
  for(const item of all('img',root)){
   if(item.closest('a')||item.hasAttribute('tabindex'))continue
   item.tabIndex=0;item.setAttribute('role','button');item.setAttribute('aria-label',(item.alt||'이미지')+' 크게 보기')
   item.onclick=()=>{
    gallery=all('img',root).filter(image=>!image.closest('a')&&image.src)
    zoom.showModal();display(gallery.indexOf(item));close.focus()
   }
   item.onkeydown=ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();item.click()}}
  }
 }
 for(const root of all('.prose')){
  wire(root)
  if(root.id==='lockedBody')new MutationObserver(()=>wire(root)).observe(root,{childList:true})
 }
 zoom.onkeydown=ev=>{
  const action={ArrowLeft:prev,ArrowRight:next,'+':larger,'=':larger,'-':smaller,'0':fit}[ev.key]
  if(action&&!ev.metaKey&&!ev.ctrlKey){ev.preventDefault();action.click()}
 }
 const coords=e=>{
  const rect=stage.getBoundingClientRect()
  return {x:e.clientX-rect.left-rect.width/2,y:e.clientY-rect.top-rect.height/2}
 }
 stage.ondblclick=e=>{const p=coords(e);magnify(scale>1?1:2.5,p.x,p.y)}
 stage.onwheel=e=>{
  e.preventDefault()
  const p=coords(e)
  magnify(scale*Math.exp(-e.deltaY*(e.ctrlKey ? .012 : .002)),p.x,p.y)
 }
 function begin(){
  const [a,b]=[...fingers.values()]
  origin=a&&{a,x,y,scale,d:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0,cx:b?(a.x+b.x)/2:0,cy:b?(a.y+b.y)/2:0}
 }
 stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);fingers.set(e.pointerId,coords(e));begin()}
 stage.onpointermove=e=>{
  if(!fingers.has(e.pointerId)||!origin)return
  fingers.set(e.pointerId,coords(e))
  const [a,b]=[...fingers.values()]
  if(b){
   scale=origin.scale;x=origin.x;y=origin.y
   magnify(scale*Math.hypot(a.x-b.x,a.y-b.y)/origin.d,origin.cx,origin.cy)
  }else{x=origin.x+a.x-origin.a.x;y=origin.y+a.y-origin.a.y;paint()}
 }
 stage.onpointerup=stage.onpointercancel=e=>{
  if(!fingers.has(e.pointerId))return
  const p=coords(e),dx=p.x-origin.a.x
  if(e.type==='pointerup'&&scale===1&&fingers.size===1&&Math.abs(dx)>65&&Math.abs(dx)>Math.abs(p.y-origin.a.y)*2)display(position+(dx>0?-1:1))
  fingers.delete(e.pointerId);begin()
 }
}
if(q('.prose'))enableGallery()
})();