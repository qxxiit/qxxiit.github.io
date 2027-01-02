// UI shared by the static site and its local preview.
const all=(s,root=document)=>[...root.querySelectorAll(s)]
const make=(el,cls='',txt='')=>{const item=document.createElement(el);item.className=cls;item.textContent=txt;return item}
const go=(url,text,cls='')=>{const a=make('a',cls,text);a.href=url;return a}
const articles=(window.catalog||[]).filter(x=>x.slug&&x.url===x.slug+'.html')
const postAt=url=>articles.find(p=>p.url===url)
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const current=postAt(location.pathname.split('/').pop())
const todayKR=new Date(Date.now()+32400000).toISOString().slice(0,10)
const yearKR=todayKR.slice(0,4)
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
const copyright=footer?.querySelector('span')
if(copyright&&yearKR>'2026')copyright.textContent=copyright.textContent.replace('2026','2026–'+yearKR)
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
 const chart=q('.calendar'),yearChoice=q('#yearChoice'),hint=q('.dayHint')
 const dates=new Map()
 const years=new Set([yearKR])
 let latest=''
 for(const p of articles){
  if(!dates.has(p.date))dates.set(p.date,[])
  dates.get(p.date).push(p)
  years.add(p.date.slice(0,4))
  if(p.date<=todayKR&&p.date>latest)latest=p.date
 }
 for(const y of [...years].sort().reverse())yearChoice.add(new Option(y,y))
 yearChoice.value=latest.slice(0,4)||yearKR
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
   day.dataset.level=key>todayKR?'future':Math.min(4,posts.length)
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
 const relevance=new Option('관련도순','relevance')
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
 seriesBox.onchange=()=>{series=seriesBox.value;order.value='recent';filter()}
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
  onlySaved=false;order.value='recent';filter()
 };none.append(emptyText,clear);list.after(none)
 const identify=a=>postAt(a.getAttribute('href'))||{
  title:a.querySelector('.rowtitle')?.textContent,tag:a.querySelector('.meta span')?.textContent,
  slug:a.getAttribute('href').replace(/\.html$/,''),minutes:Infinity
 }
 function sortRows(scores){
  const sequence=rows.slice()
  order.querySelector('option[value="recent"]').textContent=series?'회차순':!expanded&&list.dataset.ordered==='true'?'기본 순서':'최신순'
  if(series&&order.value==='recent')sequence.sort((a,b)=>compareParts(identify(a),identify(b)))
  if(order.value==='old')sequence.sort((a,b)=>(identify(a).created||identify(a).date).localeCompare(identify(b).created||identify(b).date))
  if(order.value==='short')sequence.sort((a,b)=>mins(identify(a))-mins(identify(b)))
  if(order.value==='relevance')sequence.sort((a,b)=>scores.get(b)-scores.get(a))
  list.replaceChildren(...sequence)
 }
 let sequence=0
 async function filter(){
  const seq=++sequence
  setScope()
  const words=searchWords(searchBox.value)
  const defaultOrder=words.length&&!series?'relevance':'recent'
  if(words.length&&!relevance.parentNode){
   const chosenOrder=seq===1&&['recent','relevance'].includes(params.get('sort'))?params.get('sort'):null
   const prior=order.value
   order.prepend(relevance)
   order.value=chosenOrder||(prior==='recent'?defaultOrder:prior)
  }else if(!words.length&&relevance.parentNode){
   if(order.value==='relevance')order.value='recent'
   relevance.remove()
  }
  if(words.length&&!window.qxText){output.textContent='검색 중';await getText()}
  if(seq!==sequence)return
  const saved=savedSlugs(),scores=new Map()
  favorites.setAttribute('aria-pressed',String(onlySaved))
  favorites.textContent='책갈피'+(saved.size?' '+saved.size:'')
  if(openSaved)openSaved.textContent=favorites.textContent
  let count=0
  for(const a of rows){
   const p=identify(a);if(!p)continue
   const match=matchPost(p,words)
   scores.set(a,match?.score||0)
   a.hidden=!!((series&&seriesKey(series)!==seriesKey(p.series))||(keyword&&!isTag(p,keyword))||(date&&p.date!==date)||(course.value&&course.value!==p.tag)||(topic&&topic!==p.subject)||(onlySaved&&!saved.has(p.slug))||!match)
   a.querySelector('.excerpt')?.remove()
   if(!a.hidden){
    count++
    const snippet=previewText(match)
    if(snippet||p.summary)a.append(make('p','excerpt',snippet||p.summary))
   }
  }
  sortRows(scores)
  day.hidden=!date
  tagChip.hidden=!keyword
  const filtered=!!(topic||date||course.value||words.length||series||keyword||onlySaved||order.value!=='recent')
  const guides=collection?.querySelector('.studyGuides')
  if(guides)guides.hidden=filtered
  clearAll.hidden=!filtered
  clearAll.textContent=expanded?(startClosed?'Notes로 돌아가기':'기본 목록으로'):'필터 초기화'
  // Local bookmarks belong to this browser.
  copyView.hidden=!filtered||onlySaved||!/^https?:$/.test(location.protocol)
  refinements.hidden=!filtered&&!seriesNames.length
  for(const b of all('.topic',filters))b.setAttribute('aria-pressed',String(b.dataset.group===topic&&!date))
  emptyText.textContent=onlySaved&&!saved.size?'공개 글에서 책갈피를 누르면 이 브라우저에서 다시 볼 수 있어요. ':words.length&&!window.qxText?'본문을 불러오지 못했어요. ':'조건에 맞는 글이 없어요. '
  none.hidden=count>0;output.textContent=count+'편'
  const query=new URLSearchParams()
  for(const [k,v] of Object.entries({topic,date,series,keyword,course:course.value,q:searchBox.value.trim(),sort:order.value===defaultOrder?'':order.value,saved:onlySaved?'1':''}))if(v)query.set(k,v)
  if(/^https?:$/.test(location.protocol))history.replaceState(null,'',location.pathname+(query.size?'?'+query:''))
 }
 searchBox.oninput=filter
 course.onchange=()=>{topic='';date='';filter()}
 favorites.onclick=()=>{onlySaved=!onlySaved;filter()}
 order.onchange=filter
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
 const connections=q('.reading article>.articleConnections')
 const group=make('section','morePosts')
 const courseUrl='notes.html?course='+encodeURIComponent(post.tag)+'&sort=old'
 const seriesUrl='notes.html?series='+encodeURIComponent(post.series)
 // A chosen path replaces chronological navigation, including its position counter.
 if(connections?.querySelector('.readingPath')){
  group.append(go(post.tag?courseUrl:seriesUrl,(post.tag||post.series)+' 전체 보기 →','seriesHead'))
  connections.after(group)
  return
 }
 const series=post.series?articles.filter(p=>seriesKey(p.series)===seriesKey(post.series)).sort(compareParts):articles.filter(p=>p.tag===post.tag).reverse()
 if(series.length<2)return
 const index=series.indexOf(post)
 group.append(go(post.series?seriesUrl:courseUrl,(post.series||post.tag)+'  ·  '+(index+1)+' / '+series.length+'   전체 보기 →','seriesHead'))
 const pair=make('div','adjacent')
 for(const step of [-1,1]){
  const p=series[index+step]
  if(!p)continue
  const a=go(p.url,'',step<0?'older':'newer')
  a.append(make('small','',step<0?'← 이전 글':'다음 글 →'),make('strong','',p.title))
  pair.append(a)
 }
 if(pair.childElementCount)group.append(pair)
 const end=connections||box
 end.after(group)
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
// Track scrolling from the top of the page until the last line comes into
// view. If the whole article fits, fall back to the page's remaining travel.
function readingProgress(y,viewport,bodyEnd,pageHeight){
 if(y<=0||pageHeight<=viewport)return 0
 const end=bodyEnd>viewport?Math.min(bodyEnd,pageHeight):pageHeight
 const travel=end-viewport
 return y>=travel-1?1:y/travel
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
 const labs=all('.lab',box)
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
  const ratio=readingProgress(scrollY,innerHeight,box.getBoundingClientRect().bottom+scrollY,document.documentElement.scrollHeight)
  fill.style.transform='scaleX('+ratio+')'
  const text=Math.round(100*ratio)+'%'
  if(percent.textContent!==text||open.textContent==='목차'){percent.textContent=text;open.textContent='목차 · '+text}
  top.hidden=scrollY<380
  if(labs.length){
   const rect=dock.getBoundingClientRect()
   dock.classList.toggle('overLab',labs.some(lab=>{
    const r=lab.getBoundingClientRect()
    return rect.top<r.bottom&&rect.bottom>r.top&&rect.left<r.right&&rect.right>r.left
   }))
  }
  let n=0
  for(let j=0;j<heads.length;j++)if(heads[j].getBoundingClientRect().top<=Math.min(150,innerHeight*.26))n=j
  if(ratio===1)n=heads.length-1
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
 window.addEventListener('pageshow',schedule)
 window.addEventListener('resize',()=>{active=-1;all('.chapter[aria-current]').forEach(a=>a.removeAttribute('aria-current'));schedule()})
 const observer=new ResizeObserver(schedule)
 observer.observe(box)
 observer.observe(document.body)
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
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[、,『』・]+/gu,' ').trim()
 const terms=items.map(li=>normalize([
  li.querySelector('strong').textContent,li.querySelector('.scoreBy')?.textContent,
  li.querySelector('.scoreMarks').textContent,li.dataset.aliases||'',li.dataset.kind,li.dataset.wip==='true'?'WIP':''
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
 // The same score may have been filtered out since the last navigation.
 // Selecting its exact URL again does not fire hashchange.
 results.addEventListener('click',ev=>{if(resultLink(ev)?.href===location.href)reveal()})
 window.addEventListener('hashchange',reveal)
 window.addEventListener('pageshow',reveal)
}
if(current?.hasScoreArchive&&window.catalog.some(p=>p.url?.startsWith('studio.html#score-'))){
 const original=q('.reading article>.prose')
 original?.before(go('studio.html#scores','Studio에서 악보 검색 ↗','studioBrowse'))
}

// Keep actual anchors for navigation, copying URLs and opening another tab.
// All preview text is already on the page; hovering never loads a destination.
function postPreviews(links){
 if(!links.length)return
 const tip=make('div','postPreview'),sheet=make('dialog','postPreview')
 const title=make('strong'),summary=make('p'),content=make('div','previewContent')
 const hint=make('small','','Space 미리보기 · Enter 글 열기')
 const actions=make('div','previewActions'),close=make('button','','닫기'),open=go('','글 열기 →')
 tip.setAttribute('role','tooltip');tip.hidden=true
 title.id='previewTitle';summary.id='previewSummary'
 content.append(title,summary)
 sheet.setAttribute('aria-labelledby',title.id)
 sheet.setAttribute('aria-describedby',summary.id)
 actions.append(close,open);sheet.append(actions)
 document.body.append(tip,sheet)
 const compact=matchMedia('(max-width:650px), (hover:none)')
 let active=null,leaving,showing=false
 function hide(){
  clearTimeout(leaving)
  tip.hidden=true;active=null
 }
 function leave(){
  clearTimeout(leaving)
  leaving=setTimeout(()=>{if(!active?.matches(':focus-visible'))hide()},180)
 }
 function place(){
  if(!active)return
  const r=active.getBoundingClientRect(),box=tip.getBoundingClientRect()
  if(r.bottom<0||r.top>innerHeight)return hide()
  const below=r.bottom+8,above=r.top-box.height-8
  const y=below+box.height<=innerHeight-12||above<12?below:above
  tip.style.left=Math.max(12,Math.min(r.left,document.documentElement.clientWidth-box.width-12))+'px'
  tip.style.top=Math.max(12,Math.min(y,innerHeight-box.height-12))+'px'
 }
 function show(a,modal=false){
  if(showing)return
  hide()
  title.textContent=a.dataset.previewTitle
  summary.textContent=a.dataset.previewSummary||''
  summary.hidden=!summary.textContent
  if(modal){
   showing=true
   open.href=a.href
   sheet.prepend(content)
   sheet.showModal()
  }else{
   active=a
   hint.hidden=!a.matches(':focus-visible')
   tip.replaceChildren(content,hint)
   tip.hidden=false
   place()
  }
  content.scrollTop=0
 }
 for(const a of links){
  a.setAttribute('aria-description',[a.dataset.previewSummary,'스페이스 바로 미리보기'].filter(Boolean).join(' '))
  a.setAttribute('aria-keyshortcuts','Space')
  a.onpointerenter=ev=>{if(ev.pointerType==='mouse')show(a)}
  a.onpointerleave=leave
  a.onfocus=()=>{if(a.matches(':focus-visible'))show(a)}
  a.onblur=()=>{if(active===a)hide()}
  a.onkeydown=ev=>{
   if(ev.key!==' '||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey||!sheet.showModal)return
   ev.preventDefault();show(a,true)
  }
  a.onclick=ev=>{
   if(ev.button!==0||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey||!sheet.showModal)return
   if(ev.pointerType==='touch'||ev.pointerType==='pen'||(ev.detail&&compact.matches)){
    ev.preventDefault();show(a,true)
   }else hide()
  }
 }
 tip.onpointerenter=()=>clearTimeout(leaving)
 tip.onpointerleave=leave
 close.onclick=open.onclick=()=>sheet.close()
 sheet.onclose=()=>{showing=false}
 sheet.onclick=ev=>{
  if(ev.target!==sheet)return
  const r=sheet.getBoundingClientRect()
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)sheet.close()
 }
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape')hide()})
 window.addEventListener('scroll',place,{capture:true,passive:true})
 window.addEventListener('resize',place)
 window.addEventListener('pagehide',()=>{hide();if(sheet.open)sheet.close()})
}
if(current&&q('.reading'))postPreviews(all('.reading article a.post-link[data-preview-title][href]'))
