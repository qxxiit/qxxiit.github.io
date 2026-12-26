(()=>{const art=[{"img":"tea.jpg","title":"종강 후 티타임","url":"https://www.instagram.com/qxxiit1/p/DX6s_MMGd7q/","tag":"Illustration"},{"img":"light.jpg","title":"빛을 안은 인물","url":"https://www.instagram.com/qxxiit1/p/DZjc5AsGU2H/","tag":"Illustration"},{"img":"violet.jpg","title":"보라색 머리의 인물","url":"https://www.instagram.com/qxxiit1/p/DX4mRd5DgNs/","tag":"Illustration"},{"img":"pink.jpg","title":"분홍색 포니테일","url":"https://www.instagram.com/qxxiit1/p/DX4mMdFmX3w/","tag":"Illustration"}];function hydrate(root=document){
 root.querySelectorAll('.lab').forEach(el=>{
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
 el.innerHTML=`<div class="flex"><b>Clean prediction</b><output></output></div><label>관측값 y <input type="range" min="-2" max="2" step=".001" value="-.693"><strong></strong></label><div class="axis"><i hidden></i></div><div class="flex"><span></span><span></span></div><p>어디를 예측할까?</p><div class="flex"><button>왼쪽 점</button><button>두 점 사이</button><button>오른쪽 점</button></div>`
 let picked
 function draw(){
 const y=+q('input').value,p=1/(1+Math.exp(2*y))
 q('strong').textContent=y.toFixed(3)
 const parts=el.querySelectorAll('span')
 parts[0].textContent='−1  ·  '+(100*p).toFixed(1)+'%'
 parts[1].textContent=((1-p)*100).toFixed(1)+'%  ·  +1'
 if(picked!==undefined){
 q('i').hidden=false;q('i').style.left=(1-p)*100+'%'
 q('output').textContent='예측값 '+(1-2*p).toFixed(3)
 q('p').textContent=(picked===1?'정답! ':'두 점 사이야. ')+'빨간 점이 두 값의 가중평균을 따라간다.'
 }
 }
 q('input').oninput=draw
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{picked=i;draw()})
 draw()
 }
 })
 root.querySelectorAll('button.copy').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='완료'}catch{b.textContent='복사 실패'}})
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
q('#theme').onclick=()=>{const root=document.documentElement;root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.theme=root.dataset.theme}catch{}}
q('#menu').onclick=()=>q('#menu').setAttribute('aria-expanded',q('nav').classList.toggle('open'))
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
if(q('.changer')){
 let k=Number(q('.print').dataset.index||0)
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

// UI shared by the static site and its local preview.
const all=(s,root=document)=>[...root.querySelectorAll(s)]
const make=(el,cls='',txt='')=>{const item=document.createElement(el);item.className=cls;item.textContent=txt;return item}
const go=(url,text,cls='')=>{const a=make('a',cls,text);a.href=url;return a}
const articles=(window.catalog||[]).filter(x=>x.slug&&x.url===x.slug+'.html')
const postAt=url=>articles.find(p=>p.url===url)
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const current=postAt(location.pathname.split('/').pop())
const todayKR=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const mins=p=>readingTime(p.text||'')
window.qxxiitReadingTime=readingTime
const shades=['brick','teal','gold','indigo','plum','blue']
function tint(element,tag){
 if(!element)return
 let n=0;for(const ch of tag)n=(n*31+ch.charCodeAt(0))%997
 element.classList.add('course',shades[n%shades.length])
}
const feed=make('link');feed.rel='alternate';feed.type='application/rss+xml';feed.href='feed.xml';feed.title='qxxiit RSS';document.head.append(feed)
const footer=q('footer.wrap')
footer?.lastElementChild?.before(go('cv.html','CV'),go('feed.xml','RSS'))
if(q('#printCV'))q('#printCV').onclick=()=>window.print()
if(q('.hero')){
 try{
  if(!sessionStorage.getItem('qx-hello')){
   sessionStorage.setItem('qx-hello','1');q('.hero').classList.add('greet')
  }
 }catch{}
 const print=q('.print')
 for(const b of all('.changer button'))b.addEventListener('click',()=>{
  if(!motion.matches)print.animate([{opacity:.4,transform:'rotate(4deg) translateY(7px)'},{opacity:1,transform:'rotate(8deg)'}],{duration:320,easing:'ease-out'})
 })
}
for(const a of all('a.row')){
 const p=postAt(a.getAttribute('href'));if(!p)continue
 tint(a.querySelector('.meta span'),p.tag)
 a.querySelector('.meta').append(make('em','','·'),make('small','readTime','약 '+mins(p)+'분'))
}
if(q('.calendar')){
 const chart=q('.calendar'),yearChoice=q('#yearChoice'),hint=q('.dayHint'),today=todayKR()
 const dates=new Map()
 for(const p of articles){if(!dates.has(p.date))dates.set(p.date,[]);dates.get(p.date).push(p)}
 const years=[...new Set([today.slice(0,4),...articles.map(p=>p.date.slice(0,4))])].sort().reverse()
 for(const y of years)yearChoice.add(new Option(y+'년',y))
 function paintCalendar(){
  const year=Number(yearChoice.value),start=Date.UTC(year,0,1),offset=(new Date(start).getUTCDay()+6)%7
  const last=Date.UTC(year+1,0,1)
  let count=0,days=0
  chart.replaceChildren()
  for(let t=start,i=offset;t<last;t+=86400000,i++){
   const key=new Date(t).toISOString().slice(0,10),posts=dates.get(key)||[]
   const col=1+Math.floor(i/7)
   if(key.endsWith('-01')){
    const label=make('span','month',Number(key.slice(5,7))+'월')
    label.style.gridArea='1 / '+col+' / 2 / '+(col+3);chart.append(label)
   }
   const day=posts.length?go('notes.html?date='+key,'','day filled'):make('span','day')
   if(posts.length){days++;count+=posts.length}
   day.dataset.level=key>today?'future':Math.min(4,posts.length)
   const text=key+' · '+posts.length+'편'
   day.title=text+(posts.length?'\n'+posts.map(p=>p.title).join('\n'):'')
   if(posts.length)day.setAttribute('aria-label',text+' 보기')
   day.style.gridArea=(2+i%7)+' / '+col
   day.onmouseenter=day.onfocus=()=>hint.textContent=text
   day.onmouseleave=day.onblur=()=>hint.textContent=summary
   chart.append(day)
  }
  const summary=year+'년 · '+days+'일에 걸쳐 '+count+'편'
  hint.textContent=summary
  const lastDay=all('.day.filled',chart).at(-1)
  chart.parentElement.scrollLeft=lastDay?lastDay.offsetLeft-chart.parentElement.clientWidth+48:0
 }
 yearChoice.onchange=paintCalendar;paintCalendar()
}
if(q('#entries')){
 const params=new URLSearchParams(location.search),searchBox=q('.filters input'),course=q('.filters select'),output=q('.filters output')
 let topic=params.get('topic')||'',date=params.get('date')||''
 if(date&&!/^\d{4}-\d\d-\d\d$/.test(date))date=''
 searchBox.value=params.get('q')||''
 if([...course.options].some(o=>o.value===params.get('course')))course.value=params.get('course')
 const groups=new Map()
 for(const p of articles)groups.set(p.subject,(groups.get(p.subject)||0)+1)
 if(!groups.has(topic))topic=''
 const filters=q('.topics')
 for(const [name,n] of [['',articles.length],...groups]){
  const b=make('button','topic',name||'전체')
  b.append(make('span','',n));b.dataset.group=name
  b.onclick=()=>{topic=name;date='';course.value='';filter()};filters.append(b)
 }
 const day=make('button','dayFilter',date+' ×');day.onclick=()=>{date='';filter()};filters.prepend(day)
 const none=make('div','emptyResults','조건에 맞는 글이 없어요. ')
 const clear=make('button','','필터 지우기')
 clear.onclick=()=>{topic=date=searchBox.value=course.value='';filter()};none.append(clear);q('#entries').after(none)
 function filter(){
  const words=searchBox.value.trim().toLowerCase().split(/\s+/)
  let count=0
  for(const a of all('#entries .row')){
   const p=postAt(a.getAttribute('href'));if(!p)continue
   const text=[p.title,p.tag,p.subject,p.text].join(' ').toLowerCase()
   a.hidden=!!((date&&p.date!==date)||(course.value&&course.value!==p.tag)||(topic&&topic!==p.subject)||!words.every(w=>text.includes(w)))
   if(!a.hidden)count++
  }
  day.hidden=!date
  for(const b of all('.topic'))b.setAttribute('aria-pressed',String(b.dataset.group===topic&&!date))
  none.hidden=count>0;output.textContent=count+'편'
  const query=new URLSearchParams()
  for(const [k,v] of Object.entries({topic,date,course:course.value,q:searchBox.value.trim()}))if(v)query.set(k,v)
  if(/^https?:$/.test(location.protocol))history.replaceState(null,'',location.pathname+(query.size?'?'+query:''))
 }
 searchBox.oninput=filter;course.onchange=()=>{topic='';date='';filter()};filter()
}
function hitBadge(post){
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
function articleTools(post){
 const reader=q('.reading'),meta=q('.reading article>.meta'),box=q('.reading .prose'),aside=q('.reading>aside')
 const edit=meta.querySelector('a')
 const category=go('notes.html?course='+encodeURIComponent(post.tag),post.tag)
 tint(category,post.tag);meta.replaceChildren(category,make('span','pubdate',post.date),make('span','readTime','읽는 데 약 '+mins(post)+'분'))
 if(edit)meta.append(edit)
 hitBadge(post)
 const bar=make('div','readingBar'),fill=make('div')
 bar.append(fill);bar.setAttribute('aria-hidden','true');document.body.append(bar)
 const heads=all('h1[id],h2[id],h3[id],h4[id]',box)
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
  const clean=h.cloneNode(true)
  for(const math of all('.katex',clean))math.replaceWith(math.querySelector('annotation')?.textContent||'')
  const label=clean.textContent.trim()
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
 const morePosts=articles.filter(p=>p.tag===post.tag&&p.slug!==post.slug).slice(0,3)
 if(morePosts.length){
  const related=make('section','morePosts');related.append(make('small','',post.tag+' · 함께 읽기'))
  for(const p of morePosts)related.append(go(p.url,p.title+'  →'));box.after(related)
 }
 let active=-1,queued=false
 function update(){
  queued=false
  const bounds=box.getBoundingClientRect()
  const ratio=Math.max(0,Math.min(1,(innerHeight-bounds.top)/Math.max(1,bounds.height)))
  fill.style.transform='scaleX('+ratio+')'
  const text=Math.round(100*ratio)+'%'
  percent.textContent=text;open.textContent='목차 · '+text
  top.hidden=scrollY<380
  let n=0
  for(let j=0;j<heads.length;j++)if(heads[j].getBoundingClientRect().top<=Math.min(150,innerHeight*.26))n=j
  if(scrollY+innerHeight>=document.documentElement.scrollHeight-2)n=heads.length-1
  if(!heads.length||active===n)return
  for(const group of [anchors,links]){group[active]?.removeAttribute('aria-current');group[n]?.setAttribute('aria-current','location')}
  active=n
  const a=anchors[n]
  line.style.transform='translateY('+a.offsetTop+'px)';line.style.height=a.offsetHeight+'px'
  if(a.offsetTop<toc.scrollTop||a.offsetTop+a.offsetHeight>toc.scrollTop+toc.clientHeight)toc.scrollTo({top:Math.max(0,a.offsetTop-toc.clientHeight*.36),behavior:motion.matches?'instant':'smooth'})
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
 if(!root.childElementCount||root.querySelector('details.inlineToc'))return
 const headings=all('h1[id],h2[id],h3[id],h4[id]',root)
 if(headings.length<2)return
 const d=make('details','inlineToc');d.append(make('summary','','목차 · '+headings.length+'개 항목'))
 for(const h of headings){
  const btn=make('button','',h.textContent)
  btn.onclick=()=>{d.open=false;h.scrollIntoView({behavior:motion.matches?'instant':'smooth'})}
  d.append(btn)
 }
 root.prepend(d)
}).observe(q('#lockedBody'),{childList:true})
})();