// The page draft is a copy. Page lists only reference public articles by slug.
const pagePanel=(()=>{
 const keys=['about','research','notes','playground','studio']
 const tabs=[...el('pageSections').querySelectorAll('button')]
 const fields={title:'pageTitle',intro:'pageIntro',body:'pageBody',name:'pageName',byline:'pageByline',affiliation:'pageAffiliation',heading:'pageHeading',subject:'pageSubject'}
 const cardFields={title:'pageCardTitle',url:'pageCardURL',summary:'pageCardSummary',tag:'pageCardTag',img:'pageCardImg'}
 const body=el('pageBody'),search=el('pagePostSearch'),preview=el('pagePreview')
 const node=(tag,text='',cls='')=>{
  const n=document.createElement(tag);n.textContent=text;n.className=cls;return n
 }
 const button=(label,action,description)=>{
  const b=node('button',label);b.type='button';b.onclick=action
  if(description)b.setAttribute('aria-label',description)
  return b
 }
 const clean=s=>(s||'').normalize().trim().toLowerCase()
 const title=p=>p.title.trim()||'제목 없음'
 const validURL=s=>{
  try{
   const u=new URL(s)
   return u.protocol==='https:'&&/^https:\/\/[^/]/i.test(s)&&!u.username&&!u.password&&!/[\s\\<>"']/.test(s)
  }catch{return false}
 }
 let pages,posts,lookup,key,index=0,removed,reset=false,lastBody
 const page=()=>pages[key]
 const hasCards=()=>key==='research'||key==='playground'
 const cards=()=>page().projects
 const card=()=>cards()[index]
 const guides=createGuideEditor(()=>pages.notes,()=>groups().visible,node,button)
 function load(input,pins,guideLinks={}){
  pages=structuredClone(input)
  posts=pins.filter(x=>x.slug&&!x.secret).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''))
  lookup=new Map(posts.map(p=>[p.slug,p]))
  guides.load(posts,guideLinks)
  const subjects=new Set(posts.flatMap(p=>[p.subject,p.tag]).filter(Boolean))
  el('pageSubjects').replaceChildren(...[...subjects].sort().map(s=>new Option(s,s)))
  removed=null
  if(key)show(key)
 }
 function show(name){
  if(!keys.includes(name))return
  key=name
  for(const [k,id] of Object.entries(fields))el(id).value=page()[k]||''
  el('pageAbout').hidden=key!=='about'
  el('pageCaptionHint').hidden=key!=='playground'
  el('pageCaptionEdit').hidden=true
  el('pageIntroLabel').hidden=key==='studio'
  el('pageArtHint').hidden=key!=='studio'
  const gallery=el('pagePreviewArt')
  gallery.replaceChildren()
  gallery.hidden=key!=='studio'
  if(key==='studio'){
   const pictures=studioPanel.value().art
   el('pageArtUpload').disabled=pictures.length>=100
   el('pageArtEdit').disabled=!pictures.length
   for(const item of pictures){
    const b=button('',()=>studioPanel.editArt(item),'그림 제목 수정 · '+title(item))
    b.append(Object.assign(node('span',title(item)),{translate:false}))
    if(item.img){
     const img=node('img');img.alt='';img.loading='lazy';img.src=item.img
     b.prepend(img)
    }
    gallery.append(b)
   }
  }
  el('pageShowPosts').checked=page().showPosts
  el('pageSubject').placeholder=key==='notes'?'모든 공개 글':'자동 추가 안 함'
  el('pageSubjectHint').textContent=(key==='notes'?'주제를 비우면 모든 공개 글이 표시돼요.':'주제를 비우면 직접 고른 글만 표시돼요.')+' 고정한 글은 맨 위에 표시됩니다.'
  el('pageLinkBox').hidden=true
  el('pagePreviewPath').textContent='PREVIEW   /   '+key+'.html'
  tabs[1].hidden=!hasCards()
  tabs.find(tab=>tab.dataset.panel==='guides').hidden=key!=='notes'
  search.value='';index=0;reset=false
  paintText();paintCards();paintPosts();select('text')
 }
 function select(name){
  reset=false
  for(const tab of tabs){
   const k=tab.dataset.panel,active=k===name
   const panel=el('page'+k[0].toUpperCase()+k.slice(1))
   tab.classList.toggle('chosen',active);tab.setAttribute('aria-pressed',String(active))
   tab.setAttribute('aria-controls',panel.id);panel.hidden=!active
  }
  if(name==='cards')drawCards()
  if(name==='list')drawPosts()
  if(name==='guides')guides.draw()
  el('pageFields').scrollTop=0
  const target={cards:'pagePreviewCards',list:'pagePreviewPosts',guides:'pagePreviewGuides'}[name]
  preview.scrollTop=target?Math.max(0,el(target).offsetTop-18):0
 }
 tabs.forEach(tab=>tab.onclick=()=>select(tab.dataset.panel))
 el('pageArtUpload').onclick=()=>studioPanel.uploadArt()
 el('pageArtEdit').onclick=()=>studioPanel.editArt()
 function paintText(){
  el('pagePreviewTitle').textContent=title(page())
  const intro=key==='studio'?el('studioIntro')?.value:key==='about'?[page().name,page().intro].filter(Boolean).join(' · '):page().intro
  el('pagePreviewIntro').textContent=intro||''
  const article=el('pagePreviewBody')
  if(lastBody===page().body)return
  lastBody=page().body
  try{
   // Locked rendering emits data-private attributes instead of image sources.
   const doc=document.createElement('template')
   doc.innerHTML=render(page().body,true).html
   for(const img of doc.content.querySelectorAll('img'))img.replaceWith(node('span',img.alt||'이미지'))
   for(const a of doc.content.querySelectorAll('a')){a.removeAttribute('href');a.removeAttribute('target')}
   for(const e of doc.content.querySelectorAll('[id]'))e.removeAttribute('id')
   for(const b of doc.content.querySelectorAll('button'))b.remove()
   article.replaceChildren(doc.content)
  }catch{article.textContent=page().body}
 }
 for(const [k,id] of Object.entries(fields))el(id).oninput=()=>{
  if(k==='body')el('pageLinkBox').hidden=true
  if(k==='subject')reset=false
  page()[k]=el(id).value;layoutChanged()
  if(k==='subject'||k==='heading')drawPosts()
  else paintText()
 }
 // Preserve the selected range even when a toolbar button takes focus.
 function put(start,end,text,from=0,to=text.length){
  if(body.value.length+text.length-(end-start)>body.maxLength){layoutStatus('본문은 20,000자까지 입력할 수 있어요.');return}
  body.focus();body.setRangeText(text,start,end,'end')
  body.setSelectionRange(start+from,start+to)
  body.dispatchEvent(new Event('input',{bubbles:true}))
 }
 function format(action){
  let a=body.selectionStart,b=body.selectionEnd
  const picked=body.value.slice(a,b)
  if(action==='link'){
   el('pageLinkBox').hidden=false
   const addr=el('pageLinkURL')
   addr.value='';addr.focus()
   el('pageLinkApply').onclick=()=>{
    const url=addr.value.trim()
    if(!validURL(url)){layoutStatus('https://로 시작하는 링크를 입력하세요.');addr.focus();return}
    const label=picked||'링크 이름'
    put(a,b,'['+label+']('+url.replaceAll('(','%28').replaceAll(')','%29')+')',1,1+label.length)
    el('pageLinkBox').hidden=true
   }
   return
  }
  if(action==='heading'||action==='list'){
   a=body.value.lastIndexOf('\n',a-1)+1
   const prefix=action==='heading'?'## ':'- '
   const src=body.value.slice(a,b)|| (action==='heading'?'소제목':'항목')
   const lines=src.split('\n'),clear=lines.every(t=>t.startsWith(prefix))
   const text=lines.map(t=>clear?t.slice(prefix.length):prefix+t).join('\n')
   put(a,b,text,clear?0:prefix.length);return
  }
  const mark=action==='bold'?'**':'*',n=mark.length
  if(body.value.slice(0,a).endsWith(mark)&&body.value.slice(b).startsWith(mark))put(a-n,b+n,picked)
  else{const label=picked||'텍스트';put(a,b,mark+label+mark,n,n+label.length)}
 }
 for(const b of el('pageFormat').querySelectorAll('button'))b.onclick=()=>format(b.dataset.action)
 body.onkeydown=e=>{
  if(!e.metaKey||e.isComposing||e.altKey||e.shiftKey)return
  const tool=({KeyB:'bold',KeyI:'italic',KeyK:'link'})[e.code]
  if(tool){e.preventDefault();format(tool)}
 }
 el('pageLinkCancel').onclick=()=>{el('pageLinkBox').hidden=true;body.focus()}
 el('pageLinkURL').onkeydown=e=>{
  if(e.isComposing)return
  if(e.key==='Enter'||e.key==='Escape'){
   e.preventDefault();e.stopPropagation();el(e.key==='Enter'?'pageLinkApply':'pageLinkCancel').click()
  }
 }
 function paintCards(){
  const box=el('pagePreviewCards')
  box.replaceChildren()
  if(!hasCards())return
  cards().forEach((item,i)=>{
   const row=button('',()=>{index=i;select('cards');el('pageCardTitle').focus()},'카드 수정 · '+title(item))
   if(['diffusion.svg','rhythm.svg'].includes(item.img)){
    const photo=node('img');photo.alt='';photo.src=item.img;row.append(photo)
   }
   const words=node('span')
   words.append(node('small',item.tag),node('strong',title(item)+' ↗'),node('span',item.summary))
   row.append(words);box.append(row)
  })
 }
 function drawCards(){
  const list=el('pageCardList'),item=card()
  el('pageCardCount').textContent=cards().length+' / 50'
  el('pageCardAdd').disabled=cards().length>=50
  el('pageCardEdit').hidden=!item
  el('pageCardTrash').hidden=removed?.page!==key
  el('pageCardUndo').disabled=cards().length>=50
  if(removed)el('pageCardRemoved').textContent=title(removed.item)+' 삭제됨'
  list.replaceChildren()
  if(!item){list.append(node('p','추가를 눌러 프로젝트나 데모 링크를 등록하세요.','pageHint'));return}
  cards().forEach((c,i)=>{
   const b=button(title(c),()=>{index=i;drawCards();el('pageCardTitle').focus()})
   b.translate=!c.title.trim();b.setAttribute('aria-pressed',String(i===index));list.append(b)
  })
  const selected=list.children[index]
  if(selected.offsetTop<list.scrollTop||selected.offsetTop+selected.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=selected.offsetTop
  el('pageCardNumber').textContent='카드 '+(index+1)
  el('pageCardUp').disabled=index===0;el('pageCardDown').disabled=index===cards().length-1
  for(const [k,id] of Object.entries(cardFields))el(id).value=item[k]||''
 }
 for(const [k,id] of Object.entries(cardFields))el(id).oninput=()=>{
  card()[k]=el(id).value
  if(k==='title'){
   const entry=el('pageCardList').children[index]
   entry.translate=!card().title.trim();entry.textContent=title(card())
  }
  paintCards();layoutChanged()
 }
 function editCard(i){
  index=Math.max(0,Math.min(i,cards().length-1));drawCards();paintCards();layoutChanged()
  el('pagePreviewCards').children[index]?.scrollIntoView?.({block:'nearest'})
 }
 function move(by){
  const to=index+by
  if(!card()||to<0||to>=cards().length)return
  cards().splice(to,0,cards().splice(index,1)[0]);editCard(to)
 }
 el('pageCardUp').onclick=()=>move(-1);el('pageCardDown').onclick=()=>move(1)
 el('pageCardAdd').onclick=()=>{
  if(cards().length>=50)return
  cards().push({title:'',url:'',tag:'',summary:'',img:''})
  editCard(cards().length-1);el('pageCardTitle').focus()
 }
 el('pageCardRemove').onclick=()=>{
  removed={item:cards().splice(index,1)[0],index,page:key};editCard(index)
 }
 el('pageCardUndo').onclick=()=>{
  if(!removed||removed.page!==key||cards().length>=50)return
  const i=removed.index
  cards().splice(i,0,removed.item);removed=null;editCard(i)
 }
 function automatic(p){
  const topic=page().subject.trim()
  if(!topic)return key==='notes'
  if(key==='studio'&&topic==='Studio'&&p.subject==='Music'){
   if(p.slug!=='tistory-33'||(typeof studioPanel!=='undefined'&&!studioPanel.value()?.scores?.length))return true
  }
  return p.subject===topic||p.tag===topic
 }
 function groups(){
  const {order,hidden}=page(),manual=order.map(s=>lookup.get(s)).filter(Boolean)
  const rest=posts.filter(p=>!order.includes(p.slug)&&!hidden.includes(p.slug))
  return {manual,visible:[...manual,...rest.filter(automatic)],other:rest.filter(p=>!automatic(p)),
   excluded:hidden.map(s=>lookup.get(s)).filter(Boolean)}
 }
 function editCaption(post){
  const panel=el('pageCaptionEdit'),field=el('pageCaptionTitle'),description=el('pageCaptionSummary')
  const slug=post.slug,captions=page().captions??={}
  const row=()=>[...el('pageRows').children].find(r=>r.dataset.slug===slug)
  panel.hidden=false
  el('pageOriginalTitle').textContent=post.title
  field.placeholder=post.title;field.value=captions[slug]?.title||''
  description.translate=!post.summary;description.placeholder=post.summary||'설명 입력';description.value=captions[slug]?.summary||''
  const update=()=>{
   const title=field.value.trim(),summary=description.value.trim()
   if(title||summary)captions[slug]={title,summary}
   else delete captions[slug]
   const label=row()?.querySelector('strong')
   if(label)label.textContent=title||post.title
   el('pageCaptionReset').disabled=!title&&!summary
   paintPosts();layoutChanged()
  }
  field.oninput=description.oninput=update
  el('pageCaptionReset').disabled=!field.value&&!description.value
  el('pageCaptionReset').onclick=()=>{field.value=description.value='';update();field.focus()}
  el('pageCaptionDone').onclick=()=>{panel.hidden=true;row()?.querySelector('button')?.focus()}
  panel.scrollIntoView?.({block:'nearest'});field.focus();field.select()
 }
 function paintPosts(group=groups()){
  const box=el('pagePreviewPosts')
  box.replaceChildren()
  if(key==='notes')guides.preview()
  else el('pagePreviewGuides').replaceChildren()
  if(!page().showPosts||!group.visible.length)return
  if(page().heading)box.append(node('h4',page().heading))
  for(const p of group.visible){
   if(key==='playground'){
    const cap=page().captions?.[p.slug]
    const row=button('',()=>{select('list');editCaption(p)},p.title+' 문구 수정')
    row.append(node('small',p.tag),node('strong',cap?.title||p.title),node('span',cap?.summary||p.summary))
    box.append(row)
   }else if(key==='about'){
    const row=node('div','','archiveEntry')
    const date=node('time',p.date||'—')
    if(p.date)date.dateTime=p.date
    const content=node('span')
    content.append(node('strong',p.title),node('small',p.subject||p.tag))
    row.append(date,content)
    box.append(row)
   }else{
    const row=node('div')
    row.append(node('strong',p.title),node('small',p.tag))
    box.append(row)
   }
  }
 }
 function changePost(slug,at,exclude=false){
  const p=page()
  p.order=p.order.filter(s=>s!==slug)
  p.hidden=p.hidden.filter(s=>s!==slug)
  if(exclude)p.hidden.push(slug)
  else if(at>=0)p.order.splice(at,0,slug)
  reset=false;drawPosts();layoutChanged()
  const row=[...el('pageRows').children].find(r=>r.dataset.slug===slug)
  row?.querySelector('button:enabled')?.focus({preventScroll:true})
  row?.scrollIntoView?.({block:'nearest'})
 }
 function drawPosts(){
  const p=page(),group=groups()
  el('pageCaptionEdit').hidden=true
  paintPosts(group)
  el('pageListEdit').hidden=!p.showPosts
  el('pagePostCount').textContent='표시 '+group.visible.length+'편 · 고정 '+group.manual.length+'편'
  const clear=el('pageResetList')
  clear.disabled=!p.order.length&&!p.hidden.length
  clear.textContent=reset?'초기화 확인':'순서와 제외 초기화'
  const rows=el('pageRows'),term=clean(search.value)
  rows.replaceChildren()
  for(const post of [...group.visible,...group.excluded,...group.other]){
   const cap=key==='playground'?p.captions?.[post.slug]:null
   if(term&&!clean([post.title,cap?.title,post.subject,post.tag].join(' ')).includes(term))continue
   const {slug}=post,i=p.order.indexOf(slug),excluded=p.hidden.includes(slug),auto=automatic(post)
   const row=node('div'),word=node('span')
   row.dataset.slug=slug
   const status=i>=0?'고정 '+(i+1):excluded?'제외됨':auto?'자동':'다른 공개 글'
   const detail=node('small',status)
   for(const value of [post.tag,post.subject])if(value)detail.append(' · ',Object.assign(node('span',value),{translate:false}))
   word.append(Object.assign(node('strong',cap?.title||post.title),{translate:false}),detail)
   row.append(word)
   if(key==='playground'&&(i>=0||auto&&!excluded))row.append(button('문구',()=>editCaption(post),post.title+' 문구 수정'))
   function action(name,value,exclude=false,desc=name){
    const b=button(name,()=>changePost(slug,value,exclude),post.title+' · '+desc)
    row.append(b);return b
   }
   if(i>=0){
    action('↑',i-1,false,'위로').disabled=i===0
    action('↓',i+1,false,'아래로').disabled=i===p.order.length-1
    action(auto?'고정 해제':'빼기',-1)
   }else if(excluded)action('복원',-1)
   else{
    action(auto?'고정':'추가',p.order.length)
    if(auto)action('제외',-1,true)
   }
   rows.append(row)
  }
  if(!rows.childElementCount)rows.append(node('p',term?'일치하는 공개 글이 없어요.':'아직 공개한 글이 없어요.','pageHint'))
 }
 el('pageShowPosts').onchange=()=>{
  page().showPosts=el('pageShowPosts').checked;reset=false;drawPosts();layoutChanged()
 }
 el('pageResetList').onclick=()=>{
  if(!reset){reset=true;drawPosts();layoutStatus('한 번 더 누르면 고정과 제외를 모두 취소합니다.');return}
  page().order=[];page().hidden=[];reset=false;drawPosts();layoutChanged()
 }
 search.oninput=()=>{reset=false;drawPosts()}
 function valid(){
  if(!pages)return true
  for(const name of keys){
   function fail(field,message,i){
    layoutTab(name)
    if(i!=null){index=i;select('cards')}
    else select('text')
    layoutStatus(message);el(field).focus()
    return false
   }
   const item=pages[name]
   if(!item.title.trim())return fail('pageTitle','페이지 제목을 입력하세요.')
   if(!['research','playground'].includes(name))continue
   for(const [i,link] of item.projects.entries()){
    if(!link.title.trim())return fail('pageCardTitle','카드 제목을 입력하세요.',i)
    if(!validURL(link.url.trim()))return fail('pageCardURL','https://로 시작하는 카드 링크를 입력하세요.',i)
   }
  }
  return true
 }
 return {load,show,value:()=>pages,valid}
})()
