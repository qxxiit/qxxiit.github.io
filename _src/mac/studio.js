const el=id=>document.getElementById(id)
const fields=['title','date','subject','tag','slug','summary','body']
const pending=new Map()
let writingFormat='rich',zoom=0,original=null
const isVisual=()=>writingFormat==='rich'
const activePane=()=>isVisual()?el('visualBody'):el('body')
const focusBody=(end=false)=>isVisual()?visual.focus(end):el('body').focus({preventScroll:true})
const isPlain=()=>writingFormat==='text'
const cursors=new Map()
let counter=0,current=null,entries=[],auth={},tab='all',working=false,loginBusy=false,publishing=false,afterLogin=false
let dirty=false,timer,checkpoint,previewTimer,noticeTimer,version=0,saving=null
let startupRequest=0,readingBackup=false
const articleWindow=window.documentWindow===true
let opening=null,closing=null,importingFile=false
function post(action,extra={}){window.webkit.messageHandlers.editor.postMessage(JSON.parse(JSON.stringify({action,...extra})))}
function api(action,extra={}){
 const id=++counter
 return new Promise((resolve,reject)=>{
  const request={action,resolve,reject}
  pending.set(id,request)
  if(action==='list'&&extra.startup){
   startupRequest=id
   request.timeout=setTimeout(()=>{
    if(!pending.delete(id))return
    post('cancelStartup',{request:id})
    reject(Error('폴더 연결이 지연되고 있어요. 접근 요청에 응답한 뒤 다시 시도하세요.'))
   },20000)
  }
  try{post(action,{...extra,id})}
  catch(error){pending.delete(id);clearTimeout(request.timeout);reject(error)}
 })
}
window.qxTemplates={
 list:()=>api('demoTemplates'),
 save:(name,node)=>api('saveDemoTemplate',{name,node}),
 remove:name=>api('removeDemoTemplate',{name})
}
window.receive=reply=>{
 if(reply.startup){
  if(reply.startup===startupRequest&&pending.has(reply.startup)){
   readingBackup=reply.backup
   el('startupTitle').textContent=reply.stage
   if(!el('startupHelp').hidden)startupHelp(el('startupHint').textContent)
  }
  return
 }
 if(reply.event){
  const ev=reply.event
  if(ev.device){
   el('device').hidden=false;el('device').textContent=ev.device
   el('loginState').textContent='브라우저에서 이 코드를 입력하고 qxxiit 계정으로 승인하세요. 코드를 누르면 로그인 페이지를 다시 엽니다.'
   post('device')
  }else el(el('trashConfirm').open?'trashResult':el('migrate')?.open?'batchMessage':loginBusy?'loginState':'result').textContent=ev.message
  return
 }
 const request=pending.get(reply.id);if(!request)return
 clearTimeout(request.timeout);pending.delete(reply.id)
 if(reply.ok)request.resolve(reply.value);else request.reject(Error(reply.error))
}
function toast(text){
 clearTimeout(noticeTimer);el('toast').textContent=text;el('toast').hidden=false
 noticeTimer=setTimeout(()=>el('toast').hidden=true,5000)
}
function report(error){toast(error.message||'작업 도중 문제가 생겼습니다.')}
const safeAction=f=>async(...args)=>{try{await f(...args)}catch(error){report(error)}}
function selected(group,key,name){
 for(const b of el(group).querySelectorAll('button')){
  b.classList.toggle('chosen',b.dataset[key]===name);b.setAttribute('aria-pressed',String(b.dataset[key]===name))
 }
}
const scopeNames={public:'공개',protected:'보호',private:'비공개'}
const scopeOf=p=>Object.hasOwn(scopeNames,p.visibility)?p.visibility:
 !p.secret?'public':p.key?.startsWith('s')?'private':'protected'
const liveScopeOf=p=>p.live?(p.liveVisibility||scopeOf(p)):null
const mayExpose=p=>scopeOf(p)==='public'&&(p.requiresExposureConsent||['protected','private'].includes(liveScopeOf(p)))
let openedScope='public'
const librarySort=el('librarySort')
// Unambiguous local times, also when a window changes languages in place.
const libraryTime=new Intl.DateTimeFormat('sv-SE',{dateStyle:'short',timeStyle:'short'})
if([...librarySort.options].some(option=>option.value===window.initialSort))librarySort.value=window.initialSort
librarySort.onchange=()=>{
 el('items').scrollTop=0
 draw()
 post('setSort',{sort:librarySort.value})
}
// Only the mode is shared via UserDefaults. Category names stay in this window.
const libraryGrouped=el('libraryGrouped'),folds=new Set(),filteredFolds=new Set()
let grouped=window.initialGrouped===true,filterKey=''
libraryGrouped.setAttribute('aria-pressed',String(grouped))
window.setGrouped=enabled=>{
 if(grouped===enabled)return
 grouped=enabled
 libraryGrouped.setAttribute('aria-pressed',String(grouped))
 el('items').scrollTop=0
 draw(current?.key)
}
libraryGrouped.onclick=()=>{
 window.setGrouped(!grouped)
 post('setGrouped',{enabled:grouped})
}
// Each tab owns its DOM, undo stack and active input method. The native
// strip receives only the caption and status, never the manuscript.
const publications=createPublicationUI()
let lastTabState
const restorable=p=>p?.visibility==='public'&&p.secret===false&&
 (!p.live||p.liveVisibility==='public')&&!p.requiresExposureConsent
function activeDocument(){
 const key=current?.key||null
 const title=key?el('title').value.trim():''
 el('openWindow').disabled=el('openTab').disabled=!key
 const locked=!!key&&(el('visibility').value!=='public'||!restorable(current))
 const publication=current?publications.view(current):null
 const state={key,title,dirty:dirty||layoutDirty,locked,placeholder:!!current?.unsaved,publication}
 if(lastTabState&&JSON.stringify(state)===JSON.stringify(lastTabState))return
 lastTabState=state
 post('activeDocument',state)
}
function openElsewhere(key){
 if(!key||closing||working||publishing||loginBusy||document.querySelector('dialog[open]'))return
 hideMenus()
 post('openWindow',{key,tab:true})
}
// Explicitly moving a document keeps this WebView and its ownership. A
// Command-click instead opens or focuses a tab without changing this pane.
window.openSelectedDocument=safeAction(async asTab=>{
 if(!current||closing||working||publishing||loginBusy||connecting||!el('startup').hidden||
    importingFile||importingImages||document.querySelector('dialog[open]')||markedTarget||composingFields.has(document.activeElement))return
 const owner=current
 working=true;el('desk').inert=true
 try{
  hideMenus()
  properties.commitKeywords()
  await saveDraft()
  if(current!==owner||closing)return
  post('moveDocument',{key:owner.key,tab:!!asTab})
 }finally{working=false;el('desk').inert=false}
})
el('openWindow').onclick=()=>window.openSelectedDocument(false)
el('openTab').onclick=()=>window.openSelectedDocument(true)
function addCategory(list,group,index,folded,reveal){
 const header=document.createElement('button'),label=document.createElement('span')
 const count=document.createElement('small'),panel=document.createElement('div')
 header.className='categoryHeading'
 header.dataset.category=group.key
 label.textContent=group.name||'미분류'
 if(group.name){label.setAttribute('translate','no');label.title=group.name}
 count.textContent=group.rows.length
 header.append(label,count)
 header.id='categoryHeading'+index
 panel.id='categoryRows'+index
 panel.className='categoryRows'
 panel.setAttribute('role','group')
 panel.setAttribute('aria-labelledby',header.id)
 header.setAttribute('aria-controls',panel.id)
 function collapse(closed){
  if(closed)folded.add(group.key)
  else folded.delete(group.key)
  panel.hidden=closed
  header.setAttribute('aria-expanded',String(!closed))
 }
 collapse(folded.has(group.key)&&!group.rows.some(row=>row.key===reveal))
 header.onclick=()=>collapse(!panel.hidden)
 list.append(header,panel)
 return panel
}
const librarySearch=createLibrarySearch(keys=>api('libraryIndex',{keys}),()=>{
 if(el('search').value.trim())draw()
},()=>{
 const list=el('items'),message='본문 검색을 불러올 수 없어요. 다시 입력해 주세요.'
 list.setAttribute('aria-busy','false')
 if(!list.children.length)list.textContent=message
 else toast(message)
})
function searchCurrent(){
 return isVisual()?{format:'rich',body:visual.body()}:{format:writingFormat,body:el('body').value}
}
async function openLibraryMatch(key,term){
 await switchTo(key)
 if(!term||current?.key!==key||closing||working||publishing||loginBusy||document.querySelector('dialog[open]'))return
 if(el('panes').dataset.mode==='preview')mode('split')
 // Reuse the existing find controls and highlights. Image descriptions and
 // formula source may match the index without being editable text nodes.
 el('findBar').hidden=false
 el('find').value=term
 matchIndex=0;visitedMatch=false
 searchBody(true)
 if(!matchPositions.length){
  closeSearch()
  if(isVisual()){
   const atom=[...el('visualBody').querySelectorAll('img[alt],[data-qx-node]')].find(node=>
    (node.alt||node.dataset.qxNode||'').normalize().toLowerCase().includes(term.toLowerCase()))
   atom?.scrollIntoView({block:'center'})
  }
 }
}
function draw(reveal){
 const term=el('search').value.normalize().trim().toLowerCase(),search=term.split(/\s+/)
 // Show every match, even in a folded category. Filtering never changes
 // the expanded/collapsed state of the author's unfiltered library.
 const filter=tab+' '+term
 if(filter!==filterKey){filterKey=filter;filteredFolds.clear()}
 const folded=term||tab!=='all'?filteredFolds:folds
 // An untouched new post belongs to this window only. Swapping the current
 // document drops its placeholder without deleting anything from the library.
 const allRows=current?.unsaved&&!entries.some(p=>p.key===current.key)?[current,...entries]:entries
 const rows=term&&dirty&&current?allRows.map(p=>p.key===current.key?
  {...p,title:el('title').value,subject:el('subject').value,tag:el('tag').value,slug:el('slug').value}:p):allRows
 if(!term)librarySearch.invalidate()
 const matches=new Map(),match=term&&librarySearch.search(rows,current,version,searchCurrent)
 const states=new Map(rows.map(p=>[p.key,publications.view(p)]))
 const shown=rows.filter(x=>{
  const {state,label}=states.get(x.key)
  const scope=scopeOf(x)
  if(!(tab==='all'||tab===scope||tab==='draft'&&state==='draft'||tab==='pending'&&needsPublication(state)||tab==='secret'&&x.secret))return false
  const query=[x.title,x.suggestedTitle,x.slug,x.date,x.tag,x.subject,x.series,...(x.keywords||[])].join(' ').normalize().toLowerCase()
  // Status keywords match whole words. "published" must not match "unpublished".
  const labels=[scopeNames[scope],scope,label.toLowerCase(),state,needsPublication(state)?'미발행 unpublished':'',
   x.secret?'잠긴 글 locked':'',x.tag?.trim()?'':'미분류 uncategorized'].join(' ').split(' ')
  if(!term)return true
  const missing=search.filter(word=>!query.includes(word)&&!labels.includes(word))
  if(!missing.length)return true
  const hit=match(x,missing)
  if(hit)matches.set(x.key,hit)
  return !!hit
 })
 const left=rows.filter(p=>needsPublication(states.get(p.key).state)).length
 el('counts').textContent=shown.length+'편'
 el('libraryPending').textContent=window.editorLanguage==='en'?left+' unpublished':'안 올린 글 '+left+'편'
 el('libraryPending').setAttribute('aria-pressed',String(tab==='pending'))
 const list=el('items'),scroll=list.scrollTop
 list.setAttribute('aria-busy',String(librarySearch.loading))
 const focusedRow=list.contains(document.activeElement)?document.activeElement.dataset:null
 list.replaceChildren()
 const groups=grouped?manuscriptGroups(shown,librarySort.value):[{rows:sortManuscripts(shown,librarySort.value)}]
 for(const [index,group] of groups.entries()){
  const target=grouped?addCategory(list,group,index,folded,reveal):list
  for(const p of group.rows)target.append(libraryEntry(p,states.get(p.key),matches.get(p.key)))
 }
 list.scrollTop=scroll
 if(focusedRow){
  const key=focusedRow.entry||focusedRow.recheck
  const retry=focusedRow.recheck&&[...list.querySelectorAll('.publicationRetry')].find(b=>b.dataset.recheck===key)
  const target=retry||(key?[...list.querySelectorAll('.entry')].find(b=>b.dataset.entry===key&&!b.parentElement.hidden):
   [...list.querySelectorAll('.categoryHeading')].find(b=>b.dataset.category===focusedRow.category))
  ;(target||el('search')).focus({preventScroll:true})
  target?.scrollIntoView({block:'nearest'})
 }
 if(!shown.length)list.textContent=librarySearch.loading?'본문을 검색하는 중…':'조건에 맞는 글이 없습니다.'
}
function libraryEntry(p,info,hit){
  const b=document.createElement('button'),title=document.createElement('strong'),meta=document.createElement('small'),tag=document.createElement('span')
  b.className='entry'+(current?.key===p.key?' selected':'')
  if(current?.key===p.key)b.setAttribute('aria-current','true')
  b.dataset.entry=p.key
  b.onmousedown=e=>{if(e.metaKey)e.preventDefault()}
  b.onclick=e=>e.metaKey?openElsewhere(p.key):openLibraryMatch(p.key,hit?.term)
  b.oncontextmenu=e=>{
   e.preventDefault()
   if(!closing&&!working&&!publishing&&!loginBusy){sidebar.menuOpened();post('documentMenu',{key:p.key})}
  }
  const name=manuscriptTitle(p)
  if(name)title.setAttribute('translate','no')
  title.textContent=name||'제목 없음'
  const now=liveScopeOf(p),next=scopeOf(p)
  const label=now&&now!==next?scopeNames[now]+' → '+scopeNames[next]:scopeNames[next]
  const day=p.date?.replaceAll('-','.')||'날짜 미정'
  meta.append(label+' · '+day,tag)
  if(Number.isFinite(p.updated))b.title='최근 수정 '+libraryTime.format(p.updated)+' · 발행일 '+day
  b.append(title)
  if(hit){
   const snippet=document.createElement('span'),mark=document.createElement('mark')
   snippet.className='searchSnippet'
   snippet.setAttribute('translate','no')
   mark.textContent=hit.term
   snippet.append(hit.before,mark,hit.after)
   b.append(snippet)
   b.dataset.match=hit.term
  }
  b.append(meta)
  return publicationEntry(b,meta,tag,info,()=>publications.recheck(p.key))
}
function connection(){
 el('account').classList.toggle('online',!!auth.connected)
 el('startConnect').hidden=!!auth.connected
 el('authLabel').textContent=auth.connected?'qxxiit.github.io':'GitHub 연결'
}
let trashRows=[]
function drawLibrary(){
 el('trashCount').textContent=trashRows.length+'편'
 draw()
 const recent=entries.find(p=>p.draft&&(p.title?.trim()||p.suggestedTitle))
 el('resume').hidden=!recent
 if(recent){
  const title=document.createElement('span')
  title.setAttribute('translate','no')
  title.textContent=recent.title?.trim()||recent.suggestedTitle
  el('resume').replaceChildren('이어서 쓰기  ·  ',title)
  el('resume').onclick=()=>switchTo(recent.key)
 }else el('resume').onclick=null
}
// Share one list read per window. If another writer commits while the read
// is in flight, discard that snapshot and give all callers the newer one.
let readingList=null,readAgain=false,libraryTimer
function refresh(startup=false){
 clearTimeout(libraryTimer)
 if(readingList){readAgain=true;return readingList}
 readingList=(async()=>{
  do{
   readAgain=false
   const {items,trash=[],skipped=[],...info}=await api('list',{startup:startup===true})
   if(readAgain)continue
   el('draftWarning').hidden=!skipped.length
   el('draftFiles').textContent=skipped.join('\n')
   el('backupHint').hidden=info.backupAvailable!==false
   entries=items;trashRows=trash;auth=info
   const row=current&&entries.find(p=>p.key===current.key)
   if(row?.publication&&(current.rev||0)===row.rev){
    current.publication=row.publication
    if(!saving&&el('saveState').dataset.publication==='true')publications.showStatus()
    activeDocument()
   }
   connection();drawLibrary()
   publications.schedule()
   trashPanel.refresh()
   postEditor.refresh()
  }while(readAgain)
 })().finally(()=>{readingList=null})
 return readingList
}
window.libraryChanged=({action,key})=>{
 librarySearch.invalidate(key)
 postMap.refresh()
 if(key&&['trash','purgeTrash'].includes(action)){
  if(opening?.key===key)opening.cancelled=true
  cursors.delete(key);publications.discard(key)
  if(current?.key===key){
   // No delayed save, history preview or publication may resurrect this copy.
   if(afterLogin!=='layout')afterLogin=false
   for(const id of ['confirm','historyDialog','copyAs','linkWarning'])if(el(id).open)el(id).close()
   document.querySelector('dialog.qxInsert[open]')?.close()
   closeManuscript('다른 창에서 삭제한 글입니다.')
   toast('다른 창에서 이 글을 삭제했어요.')
  }
 }
 if(key&&['trash','restoreTrash','purgeTrash'].includes(action))trashPanel.invalidate(key)
 if(readingList){readAgain=true;return}
 if(!el('startup').hidden)return
 clearTimeout(libraryTimer)
 libraryTimer=setTimeout(()=>refresh().catch(report),100)
}
function scope(){
 const next=el('visibility').value,locked=next!=='public',was=liveScopeOf(current)
 const old=was||openedScope
 const transition=old!==next
 selected('accessModes','scope',next)
 el('accessModes').dataset.selected=next
 el('scopeChange').hidden=!transition
 el('changeHint').textContent=transition?
  (was?'사이트의 '+scopeNames[old]+' 글은 발행할 때까지 그대로예요.':'이 Mac에만 저장한 초안이에요.')+'  '+scopeNames[old]+' → '+scopeNames[next]:''
 el('scope').textContent=next==='private'?'내 전용 비밀번호로 잠금 · 같은 암호로 모아보기':
  next==='protected'?'글별 비밀번호로 잠금 · 링크로 공유':'공개 발행 시 누구나 읽을 수 있어요.'
 el('scope').title=el('scope').textContent
 el('publish').textContent=transition?scopeNames[next]+'로 발행':locked?'비밀번호 설정 및 발행':current.live?'수정 발행':'발행'
 el('slug').disabled=locked
 postEditor.sync()
 properties.sync()
 el('view').hidden=el('copy').hidden=!current.link
 for(const button of [el('copy'),el('view')])button.title=was?'현재 발행된 '+scopeNames[was]+' 글의 링크':''
}
const publicationToday=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
function dateWarning(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return '발행일을 선택하세요.'
 return value>publicationToday()?'미래 날짜를 선택해도 예약되지 않고 지금 발행돼요.':''
}
// Keep private and unfinished manuscripts out of every suggestion list.
const properties=(()=>{
 const panel=el('settings'),entry=el('keywordEntry'),series=el('series'),part=el('part')
 const date=el('date'),dateShortcut=el('editDate')
 let returnTo=el('details')
 function syncDate(){
  const hint=dateWarning(date.value)
  el('dateValue').textContent=date.value||'선택'
  el('dateHint').hidden=!hint
  el('dateHint').textContent=hint
 }
 date.addEventListener('input',syncDate)
 el('dateToday').onclick=()=>{
  const value=publicationToday()
  if(date.value!==value){
   date.value=value
   date.dispatchEvent(new Event('input',{bubbles:true}))
  }
  date.focus()
 }
 dateShortcut.onclick=()=>open('date')
 const help='쉼표로 나눠 여러 개를 넣을 수 있어요.'
 const clean=value=>String(value??'').normalize().replace(/[\x00-\x1f\x7f-\x9f]/g,' ').trim().replace(/\s+/g,' ')
 const lower=value=>clean(value).toLowerCase()
 const size=s=>Array.from(s).length
 const clip=(s,n)=>Array.from(s).slice(0,n).join('')
 const publicRows=()=>entries.filter(p=>!p.draft&&!p.secret&&liveScopeOf(p)==='public')
 function suggest(id,items){
  const seen=new Set(),options=[]
  for(const item of items){
   const text=clean(item),key=lower(text)
   if(!text||seen.has(key))continue
   seen.add(key);options.push(new Option(text,text))
  }
  el(id).replaceChildren(...options)
 }
 let keywords=[],composing=false,publicSeries=[]
 function keywordList(){
  const result=[...keywords]
  let message=''
  for(const token of entry.value.split(/[,，\n\r\t]+|\s+(?=#)/)){
   const word=clean(token).replace(/^#+/,'').trim()
   if(!word)continue
   if(result.some(x=>lower(x)===lower(word))){message='이미 넣은 키워드예요.';continue}
   if(size(word)>32){message='키워드 하나에 32자까지 넣을 수 있어요.';continue}
   if(result.length>=12){message='키워드는 12개까지 넣을 수 있어요.';break}
   result.push(word)
  }
  return {result,message}
 }
 function hint(message){
  el('keywordHint').textContent=message||help
  el('keywordHint').classList.toggle('propertyAlert',!!message)
 }
 function drawKeywords(message=''){
  el('keywordChips').replaceChildren(...keywords.map((word,index)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=word;b.setAttribute('aria-label',word+' 키워드 삭제');b.title=word+' 삭제'
   b.onclick=()=>{keywords.splice(index,1);drawKeywords();entry.focus();change()}
   return b
  }))
  el('keywordCount').textContent=keywords.length+' / 12'
  hint(message)
  suggest('knownKeywords',publicRows().flatMap(p=>p.keywords||[]).filter(w=>!keywords.some(x=>lower(x)===lower(w))))
 }
 function commitKeywords(){
  if(composing||!entry.value)return
  const {result,message}=keywordList()
  const added=result.length!==keywords.length
  keywords=result;entry.value='';drawKeywords(message)
  if(added)change()
 }
 entry.oncompositionstart=()=>{composing=true}
 entry.oncompositionend=()=>{composing=false;typed()}
 function typed(){
  if(composing)return
  if(/[,，\n\r\t]/.test(entry.value))commitKeywords()
  else{hint(keywordList().message);change()}
 }
 entry.oninput=e=>{if(!e.isComposing)typed()}
 entry.onblur=()=>{composing=false;commitKeywords()}
 entry.onkeydown=e=>{
  if(e.isComposing||composing||e.keyCode===229||e.metaKey||e.ctrlKey)return
  if(['Enter',',','，'].includes(e.key)){e.preventDefault();commitKeywords()}
  else if(e.key==='Backspace'&&!entry.value&&keywords.length){e.preventDefault();keywords.pop();drawKeywords();change()}
 }
 entry.onpaste=e=>{
  const text=e.clipboardData?.getData('text/plain')
  if(!text||composing)return
  e.preventDefault()
  entry.setRangeText(text.replace(/[\r\n\t]+/g,','),entry.selectionStart,entry.selectionEnd,'end')
  commitKeywords()
 }
 el('keywordField').onclick=e=>{if(e.target===el('keywordField'))entry.focus()}
 function guideSeries(){
  const term=lower(series.value)
  part.disabled=!term
  if(!term)part.value=''
  const matches=term?publicSeries.filter(p=>lower(p.series)===term):[]
  const highest=matches.reduce((n,p)=>Math.max(n,Number(p.part)||0),0)
  const conflict=part.value&&matches.some(p=>p.part===+part.value)
  el('partTools').hidden=!matches.length
  el('seriesInfo').textContent=conflict?'같은 회차의 공개 글이 있어요.':'같은 시리즈에 공개 글 '+matches.length+'편'
  el('seriesInfo').classList.toggle('propertyAlert',!!conflict)
  el('nextPart').hidden=!highest||highest>=9999||highest+1===+part.value
  el('nextPart').textContent=(highest+1)+'회로 설정'
  el('nextPart').onclick=()=>{part.value=String(highest+1);guideSeries();change()}
 }
 series.oninput=e=>{
  if(e.isComposing)return
  if(size(series.value.normalize())>80){
   series.value=clip(series.value.normalize(),80);toast('시리즈 이름은 80자까지 저장돼요.')
  }
  guideSeries();change()
 }
 series.oncompositionend=()=>series.oninput({isComposing:false})
 part.oninput=e=>{
  if(e.isComposing)return
  part.value=part.value.normalize('NFKC').replace(/\D/g,'').replace(/^0+/,'').slice(0,4)
  guideSeries();change()
 }
 function addressProblem(){
  const slug=el('slug').value
  if(el('visibility').value!=='public')return ''
  if(!slug)return '발행할 때 사용할 주소를 입력하세요.'
  if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug))return '영문 소문자, 숫자, 하이픈으로 80자까지 입력하세요. 첫 글자는 영문이나 숫자여야 해요.'
  if(['index','notes','research','playground','studio','about','editor','locked','passwords','cv','404'].includes(slug)||
     entries.some(p=>p.key!==current?.key&&liveScopeOf(p)==='public'&&(p.liveSlug||p.slug)===slug))return '이미 사용 중인 주소예요. 다른 주소를 입력하세요.'
  return ''
 }
 // Use the same source format and display copy as the site generator.
 // Reading a preview must never populate the summary field or dirty a draft.
 function suggestedSummary(){
  const source=isVisual()?(original&&!visual.changed?original:{format:'rich',body:visual.body()}):{format:writingFormat,body:el('body').value}
  return articleSummary({...source,slug:el('slug').value,title:el('title').value.trim()})
 }
 function refreshPreview(){
  if(panel.hidden)return
  const summary=el('summary').value.trim(),slug=el('slug').value
  const locked=el('visibility').value!=='public'
  el('summaryCount').textContent=size(summary)+'자'
  el('fillSummary').hidden=!!summary
  const issue=addressProblem()
  el('slugNote').textContent=issue||'영문 소문자와 숫자, 하이픈을 쓸 수 있어요.'
  postEditor.slugImpact()
  el('slugNote').classList.toggle('propertyAlert',!!issue)
  el('slug').setAttribute('aria-invalid',String(!!issue))
  el('publicInfo').textContent=locked?'글 속성도 본문과 함께 암호화돼요. 잠긴 글은 조회수를 집계하지 않아요.':
   el('showHits').checked?'조회수는 방문자의 브라우저가 hits.sh에 공개 글 주소를 보내 집계해요.':'이 글에서 새 조회수를 집계하지 않아요.'
  el('propertyPreview').hidden=locked
  el('previewAddress').textContent=locked||issue?'':'qxxiit.github.io/'+slug+'.html'
  el('previewTitle').textContent=locked?'':el('title').value.trim()||'제목 없음'
  el('previewDescription').textContent=locked?'':summary||suggestedSummary()||[el('tag').value,el('subject').value].filter(Boolean).join(' · ')
 }
 el('aiSummary').onclick=safeAction(async()=>{
  const owner=current,revision=version,button=el('aiSummary')
  if(!owner||button.disabled)return
  const source={format:writingFormat,body:isVisual()?visual.body():el('body').value}
  button.disabled=true;button.setAttribute('aria-busy','true')
  try{
   const suggestion=await localSummaryCandidate(source,el('title').value,suggestedSummary(),()=>owner===current&&revision===version&&!panel.hidden&&!closing)
   if(!suggestion)return
   if(owner!==current||revision!==version||panel.hidden){toast(studyText('글이 바뀌어 적용하지 않았어요.','The post changed. Suggestion discarded.'));return}
   el('summary').value=suggestion;refreshPreview();change()
  }finally{button.disabled=false;button.removeAttribute('aria-busy')}
 })
 el('fillSummary').onclick=()=>{
  const sentence=suggestedSummary()
  if(!sentence){toast('요약에 사용할 본문을 먼저 적어 주세요.');return}
  el('summary').value=size(sentence)>160?clip(sentence,159)+'…':sentence
  el('summary').focus();el('summary').select();refreshPreview();change()
 }
 el('slug').addEventListener('paste',e=>{
  if(el('slug').disabled||el('slug').readOnly)return
  const match=e.clipboardData?.getData('text/plain').trim().match(/^https?:\/\/qxxiit\.github\.io\/([a-z0-9-]+)\.html(?:[?#].*)?$/i)
  if(match){e.preventDefault();el('slug').value=match[1].toLowerCase();change();refreshPreview()}
 })
 for(const id of ['title','summary','slug','tag','subject'])el(id).addEventListener('input',refreshPreview)
 for(const id of ['showToc','showHits'])el(id).onchange=()=>{refreshPreview();change()}
 function reset(p){
  composing=false;entry.value='';keywords=Array.isArray(p.keywords)?[...p.keywords]:[]
  series.value=p.series||'';part.value=p.part||''
  el('showToc').checked=p.showToc!==false
  el('showHits').checked=p.showHits!==false
  publicSeries=[];guideSeries();drawKeywords()
 }
 function values(){
  return {keywords:keywordList().result,series:clean(series.value),part:clean(series.value)&&part.value?Number(part.value):null,showToc:el('showToc').checked,showHits:el('showHits').checked}
 }
 function sync(){
  const scopeKey=el('visibility').value
  el('propertyScope').textContent=scopeNames[scopeKey]
  el('addressField').hidden=el('hitsField').hidden=scopeKey!=='public'
  el('details').setAttribute('aria-expanded',String(!panel.hidden))
  dateShortcut.setAttribute('aria-expanded',String(!panel.hidden))
  syncDate()
  refreshPreview()
 }
 function open(field){
  if(!current)return
  if(focused)toggleFocus()
  returnTo=field==='date'?dateShortcut:el('details')
  const rows=publicRows()
  publicSeries=rows.filter(p=>p.key!==current.key&&p.series)
  suggest('knownTags',rows.map(p=>p.tag));suggest('knownSubjects',rows.map(p=>p.subject))
  suggest('knownSeries',rows.map(p=>p.series));guideSeries();drawKeywords()
  panel.hidden=false;el('propertyClose').focus({preventScroll:true})
  panel.querySelector('.propertyScroll').scrollTop=0
  sync()
  if(field)el(field).focus()
 }
 function close(returnFocus=true){
  commitKeywords();panel.hidden=true;sync()
  if(returnFocus)returnTo.focus({preventScroll:true})
 }
 function toggle(){
  if(focused)toggleFocus()
  if(panel.hidden)open();else close()
 }
 el('propertyClose').onclick=()=>close()
 // Dismiss the floating inspector when the author resumes writing.
 document.addEventListener('focusin',e=>{
  if(!panel.hidden&&e.target.closest('#panes,#visualBar,#format,#findBar')&&getComputedStyle(panel).getPropertyValue('--floating').trim()==='1')close(false)
 })
 return {reset,values,sync,open,close,toggle,addressProblem,commitKeywords}
})()

// Keep image bytes out of the text view. Tokens belong only to this manuscript
// and are resolved to original data URLs before the draft leaves this window.
const images=new Map()
const imageData=/data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-zA-Z0-9+/=]+/gi
function cacheImage(url){
 const key='attachment:'+Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('')
 images.set(key,url)
 return key
}
function compact(text){
 images.clear()
 if(isPlain())return text.replace(textImageLine,(line,alt,ref)=>ref.startsWith('data:')?'!['+alt+']('+cacheImage(ref)+')':line)
 return text.replace(imageData,cacheImage)
}
function expand(text){
 // A literal attachment identifier in a paragraph is ordinary user text.
 return text.replace(/attachment:[a-f0-9]{12}/g,(key,at)=>{
  if(images.has(key))return images.get(key)
  if(text[at-1]==='('&&text[at-2]===']'&&text[at+key.length]===')'&&
    /!\[[^\n\]]*\]\($/.test(text.slice(Math.max(0,at-512),at)))throw Error('이미지 파일을 다시 첨부하세요. 다른 원고의 이미지일 수 있어요.')
  return key
 })
}
function paintManuscript(box,text,doc,local=false,onBlocks){
 try{
  box.innerHTML=render(text,true,local?writingFormat:doc.format,false,true,onBlocks).html
  for(const img of box.querySelectorAll('img[data-private]')){
   const ref=img.dataset.private
   if(local&&images.has(ref))img.src=images.get(ref)
   else if(Object.hasOwn(doc.images||{},ref))img.src='data:image/webp;base64,'+doc.images[ref]
   else if(/^data:image\/(png|webp|gif|jpeg|avif);base64,[a-zA-Z0-9+/=]+$/.test(ref))img.src=ref
   else{
    const warning=document.createElement('small');warning.className='missing'
    warning.textContent=/^https?:/i.test(ref)?'외부 이미지 · 미리보기에서 불러오지 않아요.':'이미지를 다시 첨부하세요.'
    img.replaceWith(warning)
   }
   img.removeAttribute('data-private')
  }
  postEditor.decorate(box)
  hydrate(box)
 }catch{box.textContent='원고에 표시할 수 없는 부분이 있어요. 서식을 확인하세요.'}
}
const sourceLayout=createTextareaLayout(el('body'))
const viewport=createManuscriptViewport(el,activePane,sourceLayout)
const documentOutline=createDocumentOutline(el,()=>{
 if(focused)toggleFocus()
 mode('split')
},sourceLayout)
let painted=null
function preview(){
 const text=isVisual()?visual.body():el('body').value
 if(painted===text){
  // Undo can replace the nodes while restoring identical serialized content.
  if(current&&isVisual()&&el('panes').dataset.mode==='edit')documentOutline.update(current.key,el('visualBody'))
  return
 }
 painted=text
 const plain=isVisual()?visual.text:isPlain()?text.replace(textImageLine,'').trim():text.replace(/!\[[^\]\n]*\]\([^)]+\)/g,'').replace(/\[([^\]\n]+)\]\([^)]+\)/g,'$1').replace(/^(?:#{1,6}|>|-) +/gm,'').trim()
 const words=(plain.match(/\S+/g)||[]).length
 el('length').textContent=plain.length.toLocaleString()+'자 · '+words.toLocaleString()+' 단어 · 약 '+(plain.trim()?readingTime(isVisual()?plain:text):0)+'분'
 const box=el('preview')
 const editing=isVisual()&&el('panes').dataset.mode==='edit'
 let starts
 if(!editing){
  const source=writingFormat==='markdown'&&el('panes').dataset.mode==='edit'
  viewport.invalidate(box)
  paintManuscript(box,isVisual()?visual.expanded():text,current,true,source?tokens=>{starts=outlineSourceStarts(text,tokens)}:null)
 }
 documentOutline.update(current.key,editing?el('visualBody'):box,starts)
 syncPreview()
 if(!el('findBar').hidden)searchBody(false)
}
function record(){
 const data=Object.fromEntries(fields.filter(k=>k!=='body').map(k=>[k,el(k).value]))
 const content=isVisual()?(original&&!visual.changed?original:{format:'rich',body:visual.expanded()}):{format:writingFormat,body:expand(el('body').value)}
 return {...data,...content,...properties.values(),...postEditor.values(),key:current.key,rev:current.rev,visibility:el('visibility').value,secret:el('visibility').value!=='public'}
}
function cancelAutosave(){
 clearTimeout(timer);clearTimeout(checkpoint);checkpoint=null
}
// A native tab switch can blur the WebView before the JavaScript notification
// reaches it. Remember only live DOM references, never copy a field's value.
let tabActive=window.initialTabActive!==false,tabBookmark=null,markedTarget=null
function rememberTab(){
 if(!tabActive||closing)return
 const focus=document.activeElement
 if((!focus||focus===document.body)&&tabBookmark?.owner===current)return
 const scroll=[el('visualBody'),el('body'),el('preview'),focus].filter(Boolean).map(node=>[node,node.scrollTop,node.scrollLeft])
 const mark=tabBookmark={owner:current,focus,scroll}
 if(!focus||markedTarget)return
 if(typeof focus.selectionStart==='number'){
  mark.input=[focus.selectionStart,focus.selectionEnd,focus.selectionDirection]
 }else if(focus===el('visualBody')){
  const sel=window.getSelection()
  if(sel?.rangeCount&&focus.contains(sel.anchorNode)&&focus.contains(sel.focusNode))
   mark.range=[sel.anchorNode,sel.anchorOffset,sel.focusNode,sel.focusOffset]
 }
}
window.setTabActive=active=>{
 if(tabActive===active)return
 if(!active)rememberTab()
 tabActive=active
 if(!active)return
 const mark=tabBookmark
 tabBookmark=null
 if(!mark||closing||current!==mark.owner)return
 const {focus,input,range,scroll}=mark
 // Never reset a marked range. Doing so commits the current Hangul syllable.
 if(!markedTarget&&focus?.isConnected&&!focus.closest('[hidden],dialog:not([open])')){
  if(focus!==document.activeElement&&focus!==document.body)focus.focus({preventScroll:true})
  if(input&&(focus.selectionStart!==input[0]||focus.selectionEnd!==input[1]||focus.selectionDirection!==input[2]))
   focus.setSelectionRange(...input)
  if(range&&focus.contains(range[0])&&focus.contains(range[2])){
   const selection=window.getSelection()
   if(selection&&(selection.anchorNode!==range[0]||selection.anchorOffset!==range[1]||
       selection.focusNode!==range[2]||selection.focusOffset!==range[3]))selection.setBaseAndExtent(...range)
  }
 }
 for(const [node,top,left] of scroll)if(node.isConnected){
  if(node.scrollTop!==top)node.scrollTop=top
  if(node.scrollLeft!==left)node.scrollLeft=left
 }
}
window.addEventListener('blur',rememberTab)
document.addEventListener('compositionstart',event=>{
 markedTarget=event.target
 post('composing',{active:true})
},true)
document.addEventListener('compositionend',event=>{
 if(markedTarget!==event.target)return
 markedTarget=null
 post('composing',{active:false})
},true)
function autosave(){
 if(!dirty||saving||closing)return
 if(markedTarget||composingFields.has(document.activeElement)){
  clearTimeout(timer);timer=setTimeout(autosave,500)
  return
 }
 flush(true).catch(report)
}
window.addEventListener('blur',autosave)
document.addEventListener('visibilitychange',()=>{if(document.hidden)autosave()})
function saveDraft(){
 if(current?.unsaved&&!dirty)change()
 return flush()
}
async function flush(automatic=false){
 cancelAutosave()
 // A navigation or manual save can overlap autosave. Wait for every newer
 // write before taking another snapshot of the current revision.
 while(current&&dirty){
  if(saving){await saving;continue}
  const owner=current
  const task=async()=>{
   const doc=record(),before=version
   el('saveState').textContent='저장 중…'
   const create=owner.unsaved===true
   const res=await api('save',{input:doc,create})
   if(current!==owner)return
   if(create){
    delete owner.unsaved
    if(!entries.some(p=>p.key===doc.key))entries.unshift({key:doc.key,postId:res.postId||owner.postId})
   }
   Object.assign(current,doc,res,{draft:true})
   if(readingList)readAgain=true
   if(before===version){
    el('slug').value=current.slug||''
    scope()
    dirty=false;cancelAutosave()
    el('saveState').title='이 Mac에 저장 · '+new Date().toLocaleTimeString('en-GB')
   }
   const row=entries.find(x=>x.key===doc.key)
   if(row)Object.assign(row,{publication:res.publication,updated:res.updated??Date.now(),tag:doc.tag,subject:doc.subject,series:doc.series,part:doc.part,keywords:doc.keywords,title:doc.title,suggestedTitle:doc.title.trim()?'':titleIdea(doc.body,doc.format),date:doc.date,draft:true,secret:doc.secret,rev:res.rev,visibility:scopeOf(current),liveVisibility:liveScopeOf(current),slug:current.slug||''})
   publications.saved(doc.key)
   publications.showStatus()
   activeDocument()
   draw()
  }
  saving=task()
  try{await saving}
  catch(error){
   if(current===owner){delete el('saveState').dataset.publication;el('saveState').textContent='저장 실패';throw error}
  }
  finally{saving=null}
  // A slow disk must not turn continuous typing into consecutive writes.
  if(automatic&&dirty){
   clearTimeout(timer);timer=setTimeout(autosave,750)
   break
  }
 }
}
function change(event){
 if(!current)return
 if(!event||event.target===el('body')){
  viewport.invalidate(activePane())
  if(!isVisual())sourceLayout.invalidate()
 }
 dirty=true;version++
 publications.edit()
 activeDocument()
 publications.showStatus()
 el('saveState').removeAttribute('title')
 clearTimeout(timer);clearTimeout(previewTimer)
 if(checkpoint==null)checkpoint=setTimeout(autosave,6000)
 timer=setTimeout(autosave,750)
 if(markedTarget!==el('body'))previewTimer=setTimeout(preview,140)
}
function writingUI(){
 markdownMath.reset()
 selected('language','format',writingFormat)
 el('autoMath').hidden=isPlain()
 el('editor').classList.toggle('plain',isPlain())
 el('editor').classList.toggle('visual',isVisual())
 el('exportLabel').textContent=isVisual()?'서식 원고 내보내기 (.qxxiit)':isPlain()?'텍스트 내보내기 (.txt)':'Markdown 내보내기 (.md)'
 el('body').placeholder=isPlain()?'바로 쓰세요. 줄바꿈과 기호는 그대로 남아요.':'Markdown으로 작성하세요. 수식, 표, 코드와 그림도 넣을 수 있어요.'
 el('body').setAttribute('aria-label',isPlain()?'일반 텍스트 본문':'Markdown 본문')
 el('title').placeholder='제목은 나중에 적어도 돼요'
}
function enterVisual(format,body,doc){
 original=format==='rich'?null:{format,body}
 // Some migrated posts were saved as literal text in v1.3. Detect the old
 // tables only in imported manuscripts. Keep the unmodified source on disk.
 const migrated=migratedSource({...doc,body,format})
 visual.load(format==='rich'&&!body?'{"v":1,"children":[]}':body,migrated?'markdown':format,doc.images||{})
 writingFormat='rich'
}
function closeManuscript(message){
 viewport.reset()
 documentOutline.clear()
 cancelAutosave();clearTimeout(previewTimer);closeSearch()
 tabBookmark=null
 current=original=painted=null;dirty=false;images.clear();version++
 librarySearch.clearActive()
 postEditor.reset(null)
 focused=false;el('shell').classList.remove('focused');el('exitFocus').hidden=true
 visual.load('{"v":1,"children":[]}','rich')
 for(const f of fields)el(f).value=''
 el('preview').replaceChildren();el('visualBody').replaceChildren()
 el('editor').hidden=el('modes').hidden=el('settings').hidden=true
 el('copy').hidden=el('view').hidden=true
 el('welcome').hidden=false
 for(const id of ['saveDoc','exportDoc','showFind','showCitations','revisions','focus','trashDoc','publish'])el(id).disabled=true
 el('publish').textContent='발행'
 el('saveState').removeAttribute('title');el('saveState').textContent=message
 activeDocument()
}
function show(p){
 viewport.reset()
 cancelAutosave();el('saveState').removeAttribute('title')
 tabBookmark=null
 clearTimeout(previewTimer);current=p;dirty=false
 postEditor.reset(p)
 painted=null;hideMenus();closeSearch()
 images.clear();el('preview').replaceChildren()
 try{
  enterVisual(p.format||'markdown',p.body||'',p)
 }catch(error){
  // Unsupported imported image paths may be editable in source mode.
  // Never bind a failed document to the preceding manuscript's controls.
  el('visualBody').replaceChildren();original=null
  if(p.format==='rich'){
   closeManuscript('원고 확인 필요')
   throw error
  }
  writingFormat=p.format==='text'?'text':'markdown'
  toast('바로 표시할 수 없는 서식이 있어 원문으로 열었어요. '+error.message)
 }
 writingUI()
 mode('edit',false)
 el('editor').hidden=el('modes').hidden=false;el('welcome').hidden=true
 for(const id of ['saveDoc','exportDoc','showFind','showCitations','revisions','focus','trashDoc'])el(id).disabled=false
 for(const f of fields)el(f).value=f==='body'?(isVisual()?'':compact(p.body||'')):p[f]||''
 resizeTitle()
 el('body').setSelectionRange(0,0)
 openedScope=liveScopeOf(p)||(/^[ps]\d\d$/.test(p.key)?p.key.startsWith('s')?'private':'protected':scopeOf(p))
 el('visibility').value=scopeOf(p)
 el('settings').hidden=true;properties.reset(p)
 el('publish').disabled=false
 publications.showStatus()
 scope();preview();draw(p.key)
 const saved=cursors.get(p.key)
 activePane().scrollTop=saved?.scroll||0
 el('preview').scrollTop=0;viewport.refresh()
 const list=el('items'),active=list.querySelector('.selected')
 if(active){
  const r=active.getBoundingClientRect(),bounds=list.getBoundingClientRect()
  if(r.top<bounds.top)list.scrollTop+=r.top-bounds.top
  if(r.bottom>bounds.bottom)list.scrollTop+=r.bottom-bounds.bottom
 }
 activeDocument()
}
async function loadDocument(key,imported=null,restoringTab=false){
 // Reserve before reading, and keep the old document's ownership until
 // show() reports the new key. A competing window is focused by AppKit.
 const request=opening={key,cancelled:false}
 let reserved=false
 try{
  if(key){
   reserved=await api('claimDocument',{key})
   if(!reserved||request.cancelled)return false
  }
  const p=key?await api('open',restoringTab?{key,restoringTab:true}:{key}):await api('new',{format:imported?.format||'rich',defer:!imported})
  if(restoringTab&&(p?.key!==key||!restorable(p)))return false
  if(!key){
   request.key=p.key;reserved=true
   p.format=imported?.format||'rich'
   if(imported){
    // Imported files also start as separate drafts with the new document's scope.
    Object.assign(p,imported,{visibility:p.visibility,secret:p.secret})
    Object.assign(p,await api('save',{input:p}))
   }
   tab='all';selected('filter','tab',tab);el('search').value='';await refresh()
  }
  if(request.cancelled)return false
  if(current&&!current.unsaved)cursors.set(current.key,{scroll:activePane().scrollTop})
  try{show(p)}catch(error){
   if(current===p)closeManuscript('원고를 다시 열어 주세요.')
   throw error
  }
  reserved=false
  return true
 }finally{
  opening=null
  if(reserved)post('cancelClaim',{key:request.key})
 }
}
const switchTo=safeAction(async (key,imported=null,restoringTab=false)=>{
 if(closing||working||publishing||loginBusy||document.querySelector('dialog[open]'))return
 if(key&&key===current?.key){
  if(railOpen()){setSidebar(false);returnToPaper()}
  return
 }
 if(!key&&!imported&&current?.unsaved&&!dirty){
  if(railOpen())setSidebar(false)
  mode('edit');focusBody();return
 }
 if(focused)toggleFocus()
 if(importingImages){toast('이미지를 불러오는 중입니다. 잠시 후 다시 시도하세요.');return}
 working=true;el('desk').inert=true
 try{
  await flush()
  if(!await loadDocument(key,imported,restoringTab))return
 }finally{working=false;el('desk').inert=false}
 if(railOpen())setSidebar(false)
 if(!key||current.draft){
  const end=!cursors.has(current.key)&&current.draft
  focusBody(end)
  if(end){activePane().scrollTop=activePane().scrollHeight;syncPreview()}
 }
})
function openLogin(fromPublish){
 afterLogin=fromPublish
 el('loginTitle').textContent=auth.connected?'GitHub 연결 관리':'블로그에 연결하기'
 el('authText').textContent=auth.connected?'이 Mac에서 qxxiit.github.io에 바로 발행할 수 있어요. 연결 해제는 앱의 연결 설정만 지웁니다.':
  (auth.installed?'브라우저에서 GitHub CLI에 로그인하세요.':auth.canInstall?'처음 한 번 Homebrew로 GitHub CLI를 설치하고 브라우저에서 로그인합니다.':'GitHub CLI를 설치하거나 Mac의 기존 Git 인증을 사용하세요.')+' 이미 Git을 사용 중이라면 아래 연결 방식도 선택할 수 있어요.'
 el('github').textContent=auth.installed?'GitHub 로그인':auth.canInstall?'GitHub CLI 설치 후 로그인':'GitHub CLI가 필요합니다'
 el('github').disabled=!auth.installed&&!auth.canInstall
 el('existingCLI').hidden=!auth.installed
 el('disconnect').hidden=!auth.connected
 el('methods').hidden=!!auth.connected
 el('loginState').textContent='';el('device').hidden=true
 el('login').showModal()
}
async function connect(kind){
 if(loginBusy)return
 loginBusy=true;el('methods').hidden=true;el('back').disabled=true;el('loginState').textContent='연결 확인 중…'
 try{
  const res=await api('connect',{kind})
  auth.connected=res.connected
  connection();el('login').close();toast('GitHub에 연결했습니다.')
  if(afterLogin==='layout')layoutStatus('GitHub 연결을 마쳤어요. 변경 사항 발행을 선택하세요.')
  else if(afterLogin==='trash')await trashPanel.confirmMove()
  else if(afterLogin&&await postEditor.beforePublication())confirmPublication()
 }catch(error){
  if(!el('login').open){report(error);return}
  el('loginState').textContent=error.message;el('methods').hidden=false
 }finally{loginBusy=false;el('back').disabled=false;el('device').hidden=true;el('device').textContent=''}
}
function confirmPublication(){
 const p=current
 if(!p||closing)return
 const next=scopeOf(p),was=liveScopeOf(p)
 const pending=p.pendingVisibility
 const expose=mayExpose(p)||(!p.secret&&!!pending&&pending!=='public')
 const relock=(was==='public'||pending==='public')&&p.secret
 el('access').textContent=was&&was!==next?scopeNames[was]+' → '+scopeNames[next]:scopeNames[next]+' 발행'
 el('approvalRow').hidden=!(expose||relock)
 el('approvalText').textContent=expose?'제목, 본문과 모든 첨부 파일을 누구나 볼 수 있도록 공개합니다.':
  '이전 공개 버전이 Git 기록과 다른 사람이 저장한 사본에 남는 점을 확인했습니다.'
 el('scopeApproval').checked=false
 el('scopeApproval').required=expose||relock
 el('passLabel').textContent=next==='private'?'내 전용 비밀번호':'이 글의 비밀번호'
 el('confirmTitle').textContent=p.title?.trim()||titleIdea(p.body,p.format||'markdown')
 el('confirmDate').textContent=['발행일 '+p.date,dateWarning(p.date)].filter(Boolean).join(' · ')
 el('titleNotice').hidden=!!p.title?.trim()
 const warning=relock?'발행하면 현재 공개 페이지와 검색 목록에서 빠집니다. 이전 공개 버전은 Git 기록에 남아요. ':
  was&&next!==was?'기존 글 주소가 바뀝니다. 이전 버전은 Git 기록에 남아요. ':p.secret&&was?'이전 버전은 당시 비밀번호로 열 수 있어요. ':''
 const check=pending?'GitHub에서 이전 '+scopeNames[pending]+' 발행 결과를 먼저 확인합니다. ':''
 el('reason').textContent=check+warning+(p.secret?(next==='private'?'내 전용 비밀번호로 발행하면 같은 비밀번호의 비공개글을 함께 열 수 있어요. ':'이 글을 공유할 사람에게 알려 줄 비밀번호를 정하세요. ')+
  '제목과 본문, 사진은 암호화됩니다. 비밀번호를 아는 누구나 읽을 수 있습니다.':'qxxiit.github.io/'+p.slug+'.html 에 제목과 본문, 첨부 이미지를 공개합니다.')
 el('setPassword').hidden=!p.secret
 el('first').required=el('second').required=p.secret
 el('first').value=el('second').value=el('result').textContent=''
 el('send').dataset.shortConfirmed='false'
 el('send').textContent=p.secret?'잠그고 발행':'공개 발행'
 el('confirm').showModal()
 publicationReviewPanel.open(p)
 if(p.secret)el('first').focus()
 else if(expose)el('scopeApproval').focus()
}
const beginPublish=safeAction(async()=>{
 if(!current||closing||working||loginBusy||publishing||document.querySelector('dialog[open]'))return
 if(importingImages){toast('이미지를 불러오는 중이에요. 잠시 후 발행하세요.');return}
 working=true
 try{
 properties.commitKeywords()
 await flush()
 if(!current)return
 if(isVisual()?visual.empty:!current.body?.trim()){toast('본문을 먼저 적어 주세요.');focusBody();return}
 if(!current.title?.trim()&&!titleIdea(current.body,current.format||'markdown')){toast('제목을 입력하세요.');el('title').focus();return}
 if(!current.date||el('date').validity?.valid===false){properties.open('date');toast('발행일을 확인하세요.');return}
 preview()
 if(isVisual()?visual.missing:el('preview').querySelector('.missing')&&current.secret){toast('불러올 수 없는 이미지가 있어요. 파일을 직접 첨부하세요.');return}
 if(isVisual()&&migratedSource(current)){
  original=null;change();await flush()
 }
 const issue=properties.addressProblem()
 if(issue){properties.open('slug');toast(issue);return}
 if(!await postEditor.beforePublication())return
 if(!auth.connected)openLogin(true)
 else confirmPublication()
 }finally{working=false}
})
el('publishForm').onsubmit=async ev=>{
 ev.preventDefault()
 if(publishing||closing||!current||el('send').disabled)return
 const owner=current
 if(!el('approvalRow').hidden&&!el('scopeApproval').checked){el('scopeApproval').focus();return}
 const consent=!el('approvalRow').hidden&&el('scopeApproval').checked
 const pass=el('first').value,confirm=el('second').value
 if(current.secret&&(!pass.trim()||pass!==confirm)){el('result').textContent='두 비밀번호를 동일하게 입력하세요.';return}
 if(current.secret&&pass.length<12&&el('send').dataset.shortConfirmed!=='true'){
  el('result').textContent='짧은 비밀번호는 추측하기 쉬워요. 12자 이상을 권장합니다.'
  el('send').dataset.shortConfirmed='true'
  el('send').textContent='짧은 비밀번호로 발행';return
 }
 publishing=true
 el('first').value=el('second').value=''
 el('setPassword').hidden=true;el('cancel').disabled=el('send').disabled=true
 el('result').textContent='발행 준비 중…'
 try{
  if(!current.title?.trim()){
   el('title').value=el('confirmTitle').textContent
   resizeTitle()
   change();await flush()
  }
  if(current!==owner)return
  const res=await publications.publish('publish',{key:current.key,rev:current.rev,pass,confirm,
   confirmExposure:consent&&!current.secret,confirmRelock:consent&&current.secret})
  if(current!==owner)return
  Object.assign(current,res,{fixed:true,draft:false,live:true})
  el('confirm').close()
  openedScope=scopeOf(current);current.liveVisibility=openedScope
  el('visibility').value=openedScope;el('slug').value=current.slug||''
  publications.showStatus();scope();activeDocument();draw()
  await showPublished(res,'GitHub에 발행했어요. 사이트에 반영되기까지 잠시 걸립니다.')
 }catch(e){
  if(current===owner){el('result').textContent=e.message;el('setPassword').hidden=!current.secret}
 }finally{publishing=false;el('cancel').disabled=el('send').disabled=false}
}
function publicationMessage(res,message){
 return res.unchanged?'이미 GitHub와 같은 내용이에요. 새 커밋을 만들지 않았어요.':message
}
async function showPublished(res,message){
 const text=publicationMessage(res,message)
 toast(text)
 try{await refresh()}
 catch{toast(text+' 원고 목록을 갱신하지 못했어요. 앱을 다시 열어 주세요.')}
}
el('first').oninput=el('second').oninput=()=>{
 el('send').dataset.shortConfirmed='false'
 el('send').textContent='잠그고 발행'
}
el('confirm').onclose=()=>{
 el('first').value=el('second').value=''
 publicationReviewPanel.clear()
}
el('confirm').oncancel=e=>{if(publishing)e.preventDefault()}
el('login').oncancel=e=>{if(loginBusy)e.preventDefault()}
el('cancel').onclick=()=>el('confirm').close()
el('back').onclick=()=>el('login').close()
el('startConnect').onclick=el('account').onclick=safeAction(async()=>{await flush();openLogin(false)})
el('github').onclick=()=>connect(auth.installed?'gh':'install')
el('existingCLI').onclick=()=>connect('gh-existing')
el('ssh').onclick=()=>connect('ssh')
el('keychain').onclick=()=>connect('mac')
el('device').onclick=()=>post('device')
el('disconnect').onclick=safeAction(async()=>{await api('disconnect');await refresh();el('login').close()})
el('publish').onclick=beginPublish
el('view').onclick=()=>post('view',{url:current.link})
el('copy').onclick=()=>{post('copy',{url:current.link});toast('글 링크를 복사했어요.')}
const compactWindow=()=>innerWidth<760
const sidebar=createSidebar(el,post,viewport.preserve)
const railOpen=sidebar.overlayOpen
function setSidebar(open){
 if(open)hideMenus()
 sidebar.show(open)
}
function dismissRail(){
 const inRail=el('rail').contains(document.activeElement)
 setSidebar(false)
 if(inRail)returnToPaper()
}
function returnToPaper(){
 if(!current)el('start').focus()
 else if(el('panes').dataset.mode==='preview')el('preview').focus({preventScroll:true})
 else if(document.activeElement!==activePane()){
  const pane=activePane(),scroll=pane.scrollTop
  focusBody()
  pane.scrollTop=scroll
 }
}
el('toggle').onclick=e=>{
 const inRail=el('rail').contains(document.activeElement)
 if(focused){toggleFocus();setSidebar(true);return}
 sidebar.toggle(e?.detail===0)
 if(inRail)returnToPaper()
}
el('showKeys').onclick=()=>{
 if(!el('fileMenu').hidden){hideMenus();el('fileButton').focus()}
 el('keySheet').showModal()
}
el('closeKeys').onclick=()=>el('keySheet').close()
el('details').onclick=properties.toggle
el('new').onclick=el('createDoc').onclick=el('start').onclick=()=>switchTo(null)
el('fromBackup').onclick=()=>{setSidebar(true);tab='secret';selected('filter','tab',tab);el('search').value='';draw();el('search').focus()}
el('search').oninput=()=>{el('items').scrollTop=0;draw()}
el('search').onkeydown=el('items').onkeydown=async e=>{
 if(e.defaultPrevented||e.metaKey||e.altKey||e.ctrlKey||e.shiftKey||e.isComposing||e.keyCode===229)return
 const list=el('items'),input=el('search'),row=e.target.closest('.entry')
 const heading=e.target.closest('.categoryHeading')
 if(e.key==='Escape'){
  e.preventDefault();input.value='';draw()
  if(railOpen())setSidebar(false)
  returnToPaper();return
 }
 if(grouped&&e.key==='ArrowLeft'&&(row||heading)){
  e.preventDefault()
  const header=heading||row.parentElement.previousElementSibling
  header.focus()
  if(!header.nextElementSibling.hidden)header.click()
  return
 }
 if(heading&&e.key==='ArrowRight'){
  e.preventDefault()
  const panel=heading.nextElementSibling
  if(panel.hidden)heading.click()
  else panel.firstElementChild.focus()
  return
 }
 if(!['Enter','ArrowUp','ArrowDown'].includes(e.key))return
 const rows=[...list.querySelectorAll('.entry')].filter(b=>!b.parentElement.hidden)
 if(e.key==='Enter'){
  if(heading)return // Use the disclosure button's native action.
  e.preventDefault()
  const {entry:key,match}=(row||rows[0])?.dataset||{}
  if(!key||e.repeat||working)return
  await openLibraryMatch(key,match)
  if(current?.key===key&&!working&&!match)returnToPaper()
  return
 }
 const targets=heading||!rows.length?[...list.querySelectorAll('.categoryHeading')]:rows
 if(!targets.length)return
 e.preventDefault()
 const active=heading||row,index=targets.indexOf(active)
 const next=e.key==='ArrowUp'?(active?targets[index-1]||input:targets.at(-1))
  :targets[index+1]||active
 next.focus({preventScroll:true})
 if(next!==input)next.scrollIntoView({block:'nearest'})
}
for(const id of ['preview','oldBody'])el(id).onclick=e=>{if(e.target.closest('a'))e.preventDefault()}
for(const f of fields)el(f).oninput=change
el('body').addEventListener('compositionstart',()=>clearTimeout(previewTimer))
el('body').addEventListener('compositionend',()=>{
 clearTimeout(previewTimer)
 if(current)previewTimer=setTimeout(preview,140)
})
const chooseScope=safeAction(async next=>{
 if(!current||working||publishing||!Object.hasOwn(scopeNames,next)||next===el('visibility').value)return
 if(el('visibility').value==='public'&&next!=='public'){
  working=true
  try{if(!await postEditor.beforeLock())return}
  finally{working=false}
 }
 el('visibility').value=next
 if(next==='public'&&!el('slug').value){
  const bytes=crypto.getRandomValues(new Uint8Array(6))
  el('slug').value='post-'+Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
 }
 scope();change()
})
for(const b of el('accessModes').querySelectorAll('button'))b.onclick=()=>chooseScope(b.dataset.scope)
el('resetScope').onclick=()=>chooseScope(liveScopeOf(current)||openedScope)
el('visibility').onchange=()=>{scope();change()}
el('libraryPending').onclick=()=>{
 tab=tab==='pending'?'all':'pending'
 el('search').value='';el('items').scrollTop=0
 selected('filter','tab',tab);draw()
}
for(const b of el('filter').querySelectorAll('button'))b.onclick=()=>{tab=b.dataset.tab;selected('filter','tab',tab);el('items').scrollTop=0;draw()}

const bodyField=el('body')
const autoMath=qxAutoButton(el('autoMath'),window.initialAutoMath!==false,enabled=>{
 post('setAutoMath',{enabled})
 toast(enabled?'자동 수식 켜짐 · LaTeX 뒤에 Space 또는 Tab을 누르세요.':'자동 수식 꺼짐 · 수식은 ⇧⌘M으로 넣을 수 있어요.')
})
const markdownMath=qxMarkdownMath(autoMath,replaceSelection)
const postEditor=createPostEditor()
const postMap=createPostMap()
const visual=createVisual({autoMath,paper:el('visualBody'),bar:el('visualBar'),notify:toast,onChange:change,
 describeLink:postEditor.describe,
 onFiles:files=>files?addImages([...files]).catch(report):el('pick').click()})
let focused=false,previousMode='split',importingImages=false
const menuTrigger='.dropdown > [aria-controls]'
function hideMenus(){
 for(const trigger of document.querySelectorAll(menuTrigger)){
  el(trigger.getAttribute('aria-controls')).hidden=true
  trigger.setAttribute('aria-expanded','false')
 }
 sidebar.updateTimers()
}
// Keep the same controls and their selection-aware handlers in both layouts.
function installInsertMenus(){
 const embeds=el('visualBar').querySelector('.qx-inserts .qx-group:last-child')
 if(!embeds)return
 const rich=el('richInsert'),menu=el('richInsertMenu'),divider=embeds.lastElementChild
 const inline=el('inlineInserts'),blocks=el('blocks'),block=el('blockButton')
 const code=inline.querySelector('[data-tool=code]'),math=inline.querySelector('[data-tool=math]')
 const align=el('visualBar').querySelector('[data-align]').parentElement
 const first=align.parentElement,second=embeds.parentElement
 let compact=false
 function update(){
  if(compact===compactWindow())return
  compact=compactWindow()
  hideMenus()
  if(compact){
   second.prepend(align)
   embeds.replaceWith(rich)
   menu.append(...embeds.children)
   blocks.prepend(inline)
   block.setAttribute('aria-label','삽입')
  }else{
   first.append(align)
   embeds.append(...menu.children)
   rich.replaceWith(embeds)
   el('visualBar').after(rich)
   el('pick').before(inline)
   block.removeAttribute('aria-label')
  }
  rich.hidden=!compact
  divider.textContent=compact?'구분선':'―'
  block.textContent=compact?'＋':'블록 ⌄'
  code.textContent=compact?'코드 블록':'</>'
  math.textContent=compact?'줄 안 수식':'∑'
  el('photo').textContent=compact?'사진':'＋ 이미지'
 }
 window.addEventListener('resize',update)
 update()
}
for(const trigger of document.querySelectorAll(menuTrigger)){
 const menu=el(trigger.getAttribute('aria-controls'))
 trigger.onclick=e=>{
  const open=menu.hidden
  hideMenus()
  if(open){
   menu.hidden=false;trigger.setAttribute('aria-expanded','true')
   if(e.detail===0&&compactWindow()&&['richInsertButton','blockButton'].includes(trigger.id))menu.querySelector('button')?.focus()
  }
 }
 trigger.parentNode.onfocusout=e=>{if(e.relatedTarget&&!trigger.parentNode.contains(e.relatedTarget))hideMenus()}
}
installInsertMenus()
document.addEventListener('click',e=>{if(!e.target.closest(menuTrigger))hideMenus()})
function mode(value,paint=true){
 selected('modes','mode',value)
 if(value==='preview'){hideMenus();closeSearch()}
 el('panes').dataset.mode=value
 el('format').hidden=writingFormat!=='markdown'||value==='preview'
 el('visualBar').hidden=el('visualBody').hidden=!isVisual()||value==='preview'
 el('body').hidden=isVisual()||value==='preview'
 el('plainImage').hidden=!isPlain()||value==='preview'
 el('sync').hidden=value!=='split'
 if(paint&&current){painted=null;preview()}
 if(!paint&&value==='split')syncPreview()
}
for(const b of el('modes').querySelectorAll('button'))b.onclick=()=>viewport.preserve(()=>mode(b.dataset.mode))
function toggleFocus(){
 if(!current)return
 viewport.preserve(switchFocus)
}
function switchFocus(){
 if(!el('settings').hidden)properties.close(false)
 focused=!focused
 if(focused)previousMode=el('panes').dataset.mode
 el('shell').classList.toggle('focused',focused)
 el('exitFocus').hidden=!focused
 const next=focused?'edit':previousMode
 if(el('panes').dataset.mode!==next)mode(next)
 if(next!=='preview'&&document.activeElement!==activePane()&&!markedTarget)focusBody()
}
el('focus').onclick=el('focusQuick').onclick=el('exitFocus').onclick=toggleFocus
const resizeTitle=createTitleEditor(el('title'),()=>{
 if(el('panes').dataset.mode==='preview')mode(writingFormat==='markdown'?'split':'edit')
 focusBody()
})
for(const b of el('language').querySelectorAll('button'))b.onclick=safeAction(async()=>{
 const next=b.dataset.format
 if(!current||working||importingImages||writingFormat===next)return
 let save=false
 if(next==='rich'){
  enterVisual(writingFormat,expand(bodyField.value),current)
 }else if(isVisual()){
  let copied
  if((!original||visual.changed)&&!visual.empty){
   const owner=current
   const conversion=next==='markdown'?markdownCopy(visual.expanded(),current.images):null
   const ask=el('copyAs');ask.returnValue=''
   ask.querySelector('h2').textContent=conversion?'Markdown으로 복사할까요?':'텍스트만 복사할까요?'
   ask.querySelector('p').textContent=conversion?'현재 원고를 보관하고 제목, 본문과 글 속성을 새 비공개 초안으로 복사해요. 공개 주소와 읽기 순서는 복사하지 않아요.':'현재 서식 원고는 그대로 보관해요. 글자만 복사한 새 잠금 초안을 엽니다. 그림, 수식과 데모 등은 원본에 남아요.'
   for(const item of ask.querySelectorAll('[data-note]'))item.hidden=!conversion?.notes.includes(item.dataset.note)
   ask.showModal()
   await new Promise(resolve=>ask.addEventListener('close',resolve,{once:true}))
   if(ask.returnValue!=='ok'||current!==owner)return
   const doc={title:el('title').value,body:conversion?.body??visual.plain,format:next,secret:true}
   if(conversion)Object.assign(doc,properties.values(),{subject:el('subject').value,tag:el('tag').value,summary:el('summary').value})
   await switchTo(null,doc)
   if(current===owner||current?.format!==next||current.body!==doc.body)return
   copied=doc.body
  }
  const useOriginal=original&&!visual.changed
  writingFormat=next
  bodyField.value=compact(copied??(useOriginal?original.body:''))
  save=copied===undefined&&(!!original&&next!==original.format||visual.changed)
 }else{writingFormat=next;save=true}
 viewport.reset()
 painted=null;writingUI();mode(next==='markdown'?'split':'edit');resizeTitle()
 viewport.refresh()
 if(save||current.unsaved)change()
 focusBody()
})
function zoomText(delta){
 const value=delta?Math.max(-3,Math.min(8,zoom+delta)):0
 if(value===zoom)return
 viewport.preserve(()=>{
  zoom=value
  el('editor').style.setProperty('--zoom',zoom+'px')
  el('textSizeDown').disabled=zoom<=-3;el('textSizeUp').disabled=zoom>=8
 })
}
// Don't blur a writing surface or finish marked text when using the mouse.
for(const id of ['textSizeDown','textSizeUp','focus','focusQuick','exitFocus'])
 el(id).addEventListener('mousedown',e=>e.preventDefault())
el('textSizeDown').onclick=()=>zoomText(-1)
el('textSizeUp').onclick=()=>zoomText(1)
function syncPreview(){viewport.sync()}
el('sync').onclick=()=>{
 const active=el('sync').getAttribute('aria-pressed')==='true'
 el('sync').setAttribute('aria-pressed',String(!active));syncPreview()
}
function replaceSelection(from,to,next,start=next.length,end=start){
 const b=bodyField,old=b.value
 b.focus({preventScroll:true})
 b.setSelectionRange(from,to)
 // WebKit preserves native Undo groups for typing commands.
 const before=version
 if(!next&&to>from)document.execCommand('delete',false)
 else document.execCommand('insertText',false,next)
 if(b.value===old&&old.slice(from,to)!==next)b.setRangeText(next,from,to,'end')
 b.setSelectionRange(from+start,from+end)
 if(version===before)change()
}
function formatText(kind){
 if(!current||working)return
 const box=bodyField,text=box.value
 let a=box.selectionStart,b=box.selectionEnd,sel=text.slice(a,b)
 const prefix={h:'## ',quote:'> ',list:'- '}[kind]
 if(prefix){
  a=a?text.lastIndexOf('\n',a-1)+1:0
  if(sel.endsWith('\n'))b--
  const stop=text.indexOf('\n',b)
  b=stop<0?text.length:stop
  const lines=text.slice(a,b).split('\n')
  const undo=lines.every(s=>s.startsWith(prefix))
  const result=lines.map(line=>undo?line.slice(prefix.length):prefix+(kind==='h'?line.replace(/^#{1,6} +/,''):line)).join('\n')
  return replaceSelection(a,b,result,Math.min(result.length,undo?0:prefix.length),result.length)
 }
 if(kind==='link'){
  const url=/^https?:\/\/[^\s]+$/.test(sel)
  const desc=url?'링크':sel||'링크'
  const href=url?sel:'https://'
  const pos=url?1:desc.length+3
  return replaceSelection(a,b,'['+desc+']('+href+')',pos,pos+(url?desc.length:href.length))
 }
 const wrap={b:'**',i:'*',math:'$'}[kind]
 if(wrap){
  const n=wrap.length
  const around=a>=n&&text.slice(a-n,a)===wrap&&text.slice(b,b+n)===wrap
  if(around&&!(n===1&&text.slice(a-2,a)===wrap+wrap))
   return replaceSelection(a-n,b+n,sel,0,sel.length)
  return replaceSelection(a,b,wrap+sel+wrap,n,n+sel.length)
 }
 const blocks={
  code:['```\n',sel||'code','\n```'],
  display:['$$\n',sel||'x^2','\n$$'],
  table:['| ',sel||'항목',' | 설명 |\n| --- | --- |\n| A | 1 |\n| B | 2 |'],
  denoise:['<DenoiseDemo />','',''],
  dice:['<ValueIterationDemo gamma={1} />','','']
 }
 const [left,middle,right]=blocks[kind]||[':::'+kind+'\n',sel||'내용','\n:::']
 const start=(a&&text[a-1]!=='\n'?'\n\n':'')+left
 const end=right+(text[b]==='\n'?'':'\n\n')
 if(!middle&&sel)return replaceSelection(b,b,'\n\n'+left+end)
 replaceSelection(a,b,start+middle+end,start.length,start.length+middle.length)
}
for(const b of el('format').querySelectorAll('button')){
 b.onmousedown=e=>e.preventDefault()
 if(b.dataset.tool)b.onclick=()=>formatText(b.dataset.tool)
}
let matchIndex=0,matchPositions=[],visitedMatch=false
const plainReplace=all=>{
 if(!current||!el('find').value||working||importingImages)return
 searchBody(false)
 if(!matchPositions.length)return
 const term=el('find').value,replacement=el('replaceValue').value,text=bodyField.value
 const matches=all?matchPositions:[matchPositions[matchIndex]]
 if(isVisual()){
  visual.replace(matches,replacement)
  searchBody(false)
  if(!all){
   // The replaced range collapses after the insertion. Skip matches inside
   // the new text, just as in the source editor.
   matchIndex=Math.max(0,matchPositions.findIndex(r=>r.compareBoundaryPoints(Range.START_TO_START,matches[0])>=0))
   searchBody(true)
  }
  if(all)toast(matches.length+'곳을 바꿨어요. ⌘Z로 되돌릴 수 있어요.')
  return
 }
 const first=matches[0],last=matches.at(-1)+term.length
 // Leave embedded media untouched. A replacement in its token could
 // orphan the inline attachment when the new revision is saved.
 const refs=[...text.matchAll(/attachment:[a-f0-9]{12}/g)]
 if(text.length+matches.length*(replacement.length-term.length)>24000000){
  toast('변경 후 본문이 너무 길어요.');return
 }
 let next='',from=first,ref=0
 for(const pos of matches){
  while(refs[ref]&&refs[ref].index+refs[ref][0].length<=pos)ref++
  if(refs[ref]&&refs[ref].index<pos+term.length){toast('이미지 주소는 바꿀 수 없어요. 이미지 밖의 단어를 선택하세요.');return}
  next+=text.slice(from,pos)+replacement
  from=pos+term.length
 }
 replaceSelection(first,last,next)
 searchBody(false)
 matchIndex=Math.max(0,matchPositions.findIndex(p=>p>=first+next.length))
 searchBody(!all)
 if(all)toast(matches.length+'곳을 바꿨어요. ⌘Z로 되돌릴 수 있어요.')
}
el('replaceToggle').onclick=()=>{
 el('replacement').hidden=!el('replacement').hidden
 el('replaceToggle').setAttribute('aria-expanded',String(!el('replacement').hidden))
 if(!el('replacement').hidden)el('replaceValue').focus()
}
el('replaceOne').onclick=()=>plainReplace(false)
el('replaceAll').onclick=()=>plainReplace(true)
function searchKey(e){
 if(e.defaultPrevented||e.key!=='Enter'||e.isComposing||e.keyCode===229)return
 e.preventDefault()
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(e.currentTarget===el('replaceValue')&&!e.shiftKey){
  // One deliberate press replaces one occurrence, even if the key is held.
  if(e.repeat)return
  try{plainReplace(false)}finally{e.currentTarget.focus({preventScroll:true})}
 }else searchBody(true,e.shiftKey?-1:visitedMatch?1:0)
}
el('replaceValue').onkeydown=el('find').onkeydown=searchKey
function searchBody(jump,delta=0){
 const term=el('find').value,all=[]
 if(term&&isVisual())all.push(...visual.find(term))
 else if(term){
  const regex=new RegExp(term.replace(/[.*+?^{}$()|[\]\\]/g,'\\$&'),'giu')
  for(const match of bodyField.value.matchAll(regex))all.push(match.index)
 }
 matchPositions=all;el('replaceAll').disabled=el('replaceOne').disabled=!all.length
 if(all.length)matchIndex=(matchIndex+all.length+delta)%all.length
 else{matchIndex=0;visitedMatch=false}
 el('matches').textContent=term?(all.length?(matchIndex+1)+' / '+all.length:'결과 없음'):''
 el('prevMatch').disabled=el('nextMatch').disabled=!all.length
 if(jump&&all.length)visitedMatch=true
 if(visitedMatch&&isVisual()&&window.CSS?.highlights&&window.Highlight)
  CSS.highlights.set('qx-find',new Highlight(all[matchIndex]))
 else window.CSS?.highlights?.delete('qx-find')
 if(!jump||!all.length)return
 const pos=all[matchIndex],box=bodyField
 const field=document.activeElement===el('replaceValue')?el('replaceValue'):el('find')
 if(isVisual()){
  el('visualBody').focus({preventScroll:true});visual.select(pos,true)
  field.focus({preventScroll:true});return
 }
 box.setSelectionRange(pos,pos+term.length)
 // Mirror wrapping and line breaks to keep the selected occurrence visible.
 const mirror=document.createElement('div'),css=getComputedStyle(box)
 Object.assign(mirror.style,{position:'absolute',top:'0',visibility:'hidden',width:box.clientWidth+'px',
  whiteSpace:'pre-wrap',overflowWrap:'break-word',wordBreak:css.wordBreak,font:css.font,lineHeight:css.lineHeight,
  paddingInline:css.paddingInline,tabSize:css.tabSize})
 mirror.textContent=box.value.slice(0,pos)+'\u200b'
 document.body.append(mirror)
 box.scrollTop=Math.max(0,mirror.offsetHeight-box.clientHeight/2)
 mirror.remove()
 field.focus({preventScroll:true})
}
function closeSearch(){
 el('replacement').hidden=el('findBar').hidden=true
 el('replaceToggle').setAttribute('aria-expanded','false')
 el('replaceValue').value=el('find').value=''
 matchIndex=0;matchPositions=[];visitedMatch=false
 window.CSS?.highlights?.delete('qx-find')
}
function openSearch(){
 if(!current)return
 if(el('panes').dataset.mode==='preview')mode('split')
 const selected=isVisual()?visual.selected:bodyField.value.slice(bodyField.selectionStart,bodyField.selectionEnd)
 el('findBar').hidden=false
 if(selected&&selected.length<180&&!selected.includes('\n')&&selected!==el('find').value){
  el('find').value=selected;matchIndex=0;visitedMatch=false
 }
 searchBody(false);el('find').focus();el('find').select()
}
el('showFind').onclick=openSearch
el('closeFind').onclick=()=>{closeSearch();focusBody()}
el('find').oninput=()=>{matchIndex=0;visitedMatch=false;searchBody(false)}
el('nextMatch').onclick=()=>searchBody(true,1)
el('prevMatch').onclick=()=>searchBody(true,-1)
function asDataURL(file){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result)
  reader.onerror=()=>reject(Error('이미지를 불러오지 못했어요.'))
  reader.readAsDataURL(file)
 })
}
async function addImages(files){
 if(importingImages||working||!files.length)return
 if(files.some(f=>!/^image\/(png|jpeg|gif|avif|webp)$/.test(f.type)||!f.size||f.size>12000000)){
  toast('12MB 이하의 PNG, JPEG, GIF, WebP, AVIF 파일을 첨부하세요.');return
 }
 const doc=current,before=version,rich=isVisual(),from=bodyField.selectionStart,to=bodyField.selectionEnd,initial=bodyField.value
 const total=files.reduce((n,f)=>n+4*Math.ceil(f.size/3)+60,0)
 if(total+new TextEncoder().encode(rich?visual.expanded():expand(initial)).length>24000000){
  toast('첨부하면 본문이 24MB를 넘어요. 이미지 크기를 줄여 주세요.');return
 }
 importingImages=true
 try{
  const urls=await Promise.all(files.map(asDataURL))
  if(doc!==current||version!==before||rich!==isVisual()||bodyField.value!==initial){toast('입력 위치가 바뀌었어요. 이미지를 다시 첨부하세요.');return}
  if(rich){visual.insertImages(urls);return}
  const label=initial.slice(from,to)
  const useLabel=files.length===1&&label.length>0&&label.length<120&&!/[\[\]\n]/.test(label)
  const markdown=urls.map(url=>'!['+(useLabel?label:'이미지')+']('+cacheImage(url)+')').join('\n\n')
  const start=useLabel?from:to
  const prefix=start&&initial[start-1]!=='\n'?'\n\n':''
  const text=prefix+markdown+'\n\n'
  if(isPlain()||useLabel||files.length>1)replaceSelection(start,to,text)
  else replaceSelection(start,to,text,prefix.length+2,prefix.length+5)
 }finally{importingImages=false}
}
el('plainImage').onclick=el('photo').onclick=()=>el('pick').click()
el('pick').onchange=safeAction(async()=>{const files=[...el('pick').files];el('pick').value='';await addImages(files)})
for(const event of ['blur','pointerdown'])bodyField.addEventListener(event,markdownMath.reset)
bodyField.onkeydown=e=>{if(!isPlain()&&!markdownMath(e))handleTyping(e)}
bodyField.onpaste=e=>{
 if(isPlain()&&e.clipboardData.getData('text/plain'))return
 if(e.clipboardData.files.length){e.preventDefault();addImages([...e.clipboardData.files]).catch(report)}
 else if(!isPlain())pasteLink(e)
}
// Save the chosen pages before closing the review. A failed first save
// keeps all edits available and leaves no empty file in the library.
async function saveStudyDraft(doc){
 await flush()
 const pendingDraft=await api('new',{format:'rich',defer:true})
 try{
  const input={...pendingDraft,...doc,visibility:'private',secret:true}
  await api('save',{input,create:true})
  return pendingDraft.key
 }finally{post('cancelClaim',{key:pendingDraft.key})}
}
const importFile=safeAction(async file=>{
 if(!file||closing||working||publishing||loginBusy||importingFile||importingImages||document.querySelector('dialog[open]'))return
 const pdf=/\.pdf$/i.test(file.name)
 if(/\.goodnotes$/i.test(file.name))throw Error(studyProblem('pdfInvalid'))
 if(!pdf&&(!isWritingFile(file.name)||file.size>24000000))throw Error('24MB 이하의 .txt, .md 또는 .qxxiit 파일을 선택하세요.')
 importingFile=true
 try{
  if(pdf){
   const key=await importStudy(file,saveStudyDraft)
   if(key){
    tab='all';selected('filter','tab',tab);el('search').value=''
    await refresh();await switchTo(key)
   }
  }else await switchTo(null,fileDraft(file.name,await file.arrayBuffer()))
 }finally{importingFile=false}
})
const filesIn=e=>Array.from(e.dataTransfer?.types||[]).includes('Files')
document.addEventListener('dragover',e=>{
 if(!filesIn(e))return
 e.preventDefault()
 if(!el('startup').hidden||document.querySelector('dialog[open]'))return
 const image=e.dataTransfer.items?.[0]?.type?.startsWith('image/')
 const hint=el('dropDocument')
 hint.textContent=image?'이미지를 본문에 추가':'놓아서 새 초안으로 열기'
 hint.hidden=image&&!current
})
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)el('dropDocument').hidden=true})
document.addEventListener('drop',e=>{
 el('dropDocument').hidden=true
 if(!filesIn(e))return
 e.preventDefault()
 if(!el('startup').hidden||document.querySelector('dialog[open]'))return
 const files=[...e.dataTransfer.files]
 if(files.length===1&&(isWritingFile(files[0].name)||/\.(pdf|goodnotes)$/i.test(files[0].name)))return importFile(files[0])
 if(files.some(f=>!f.type.startsWith('image/'))){toast('텍스트 파일은 한 번에 한 편씩 가져오세요.');return}
 if(!current){toast('이미지를 넣을 원고를 먼저 여세요.');return}
 if(el('panes').dataset.mode==='preview')mode(writingFormat==='markdown'?'split':'edit')
 addImages(files).catch(report)
})
el('importDoc').onclick=el('importStart').onclick=()=>el('mdFile').click()
el('mdFile').onchange=()=>{
 const file=el('mdFile').files[0];el('mdFile').value=''
 return importFile(file)
}
el('exportDoc').onclick=safeAction(async()=>{
 if(!current||working||importingImages)return
 const doc=record()
 if(isVisual()){
  const md=portableRichFile({...doc,body:visual.expanded(),images:current.images||{}})
  if(await api('exportMarkdown',{md,secret:doc.secret,format:'rich',title:doc.title}))toast('서식 원고를 저장했어요.')
  return
 }
 const md=(!isPlain()&&doc.title?'# '+doc.title+'\n\n':'')+doc.body.replace(/\]\((\.\/media\/p\d+-\d+\.webp)\)/g,(link,ref)=>
  current.images?.[ref]?'](data:image/webp;base64,'+current.images[ref]+')':link)
 const saved=await api('exportMarkdown',{md,secret:doc.secret,format:doc.format,title:doc.title})
 if(saved)toast(isPlain()?'텍스트 파일을 저장했어요.':'Markdown 파일을 저장했어요.')
})
el('saveDoc').onclick=safeAction(saveDraft)
let prior=null,requestSerial=0
async function loadRevision(){
 if(!current)return
 const attempt=++requestSerial,key=current.key
 prior=null;el('restore').disabled=true;el('historyStatus').textContent='불러오는 중…'
 el('oldTitle').textContent=el('oldBody').textContent=''
 try{
  const doc=await api('revision',{key,rev:Number(el('historyList').value)})
  if(attempt!==requestSerial||!el('historyDialog').open||current?.key!==key)return
  prior=doc;el('oldTitle').textContent=doc.title||'제목 없음'
  paintManuscript(el('oldBody'),doc.body,doc)
  el('historyPane').scrollTop=0
  el('historyStatus').textContent=doc.secret&&!current.secret?'이 버전은 잠금 상태로 복원돼요. 현재 공개 페이지는 발행할 때까지 그대로입니다.':''
  el('restore').disabled=false
 }catch(error){if(attempt===requestSerial)el('historyStatus').textContent=error.message}
}
el('revisions').onclick=safeAction(async()=>{
 if(!current||working||importingImages)return
 working=true;el('desk').inert=true
 const owner=current
 let items
 try{
  await flush()
  if(current!==owner)return
  items=owner.unsaved?[]:(await api('history',{key:owner.key})).items
  if(current!==owner)return
 }finally{working=false;el('desk').inert=false}
 if(!items.length){toast('아직 이전 버전이 없어요. 다음 저장부터 여기에서 열 수 있어요.');return}
 el('historyList').replaceChildren(...items.map(p=>new Option('v'+p.rev+' · '+libraryTime.format(new Date(p.updated))+' · '+(p.title||'제목 없음'),p.rev)))
 el('historyDialog').showModal()
 await loadRevision()
})
el('historyList').onchange=loadRevision
el('historyClose').onclick=()=>el('historyDialog').close()
el('historyDialog').onclose=()=>{
 ++requestSerial;prior=null
 el('historyList').replaceChildren()
 el('oldTitle').textContent=el('oldBody').textContent=''
}
el('restore').onclick=safeAction(async()=>{
 if(!prior||!current||prior.key!==current.key||working)return
 const doc={...current,format:prior.format||'markdown',images:prior.images||current.images}
 if(prior.secret&&!current.secret){
  doc.visibility=scopeOf(prior);doc.secret=true
  toast('잠긴 버전은 공개되지 않게 잠금 초안으로 복원합니다.')
 }
 for(const f of fields)if(f!=='slug')doc[f]=prior[f]||''
 for(const f of ['keywords','series','part','showToc','showHits','readBefore','readNext'])doc[f]=prior[f]
 el('historyDialog').close()
 show(doc);change();await flush()
 toast('이전 버전을 초안으로 저장했어요.')
})
const trashPanel=(()=>{
 const dialog=el('trashDialog'),search=el('trashSearch'),list=el('trashList'),status=el('trashStatus')
 const ask=el('trashConfirm'),approval=el('trashApproval'),apply=el('trashApply'),result=el('trashResult')
 let active=null,choice=null
 const title=p=>manuscriptTitle(p)||'제목 없음'
 const label=p=>p.liveVisibility?'이전 '+scopeNames[p.liveVisibility]+' 글':scopeNames[scopeOf(p)]+' · 미발행'
 const clean=s=>s.normalize().trim().toLowerCase()
 function reportTo(output,message,error=false){
  output.classList.toggle('error',error)
  output.textContent=message
 }
 function enable(){
  apply.disabled=working||!el('trashGuard').hidden&&!approval.checked
 }
 // Serialize the flush, native operation, refresh and any resulting open.
 // Keep the active promise available to the native quit handler throughout.
 function run(action){
  if(closing||working||loginBusy||publishing||importingImages||layoutBusy||active)return
  if(composingFields.has(document.activeElement))return
  working=true
  el('shell').inert=list.inert=search.disabled=el('trashClose').disabled=true
  approval.disabled=apply.disabled=el('trashCancel').disabled=true
  active=action().catch(error=>{
   if(ask.open)reportTo(result,error.message,true)
   else if(dialog.open)reportTo(status,error.message,true)
   else report(error)
   return false
  }).finally(()=>{
   working=false;active=null
   el('shell').inert=list.inert=search.disabled=el('trashClose').disabled=false
   approval.disabled=el('trashCancel').disabled=false;enable()
   if(ask.open)el('trashCancel').focus()
   else if(dialog.open)search.focus()
   else if(!document.querySelector('dialog[open]'))returnToPaper()
  })
  return active
 }
 function paint(){
  const words=clean(search.value).split(/\s+/)
  const rows=trashRows.filter(p=>{
   const text=clean([title(p),p.slug,p.link,p.subject,p.tag,p.series,p.date,label(p),...(p.keywords||[])].join(' '))
   return words.every(word=>text.includes(word))
  })
  list.replaceChildren()
  for(const p of rows){
   const row=document.createElement('li'),info=document.createElement('div')
   const name=document.createElement('strong'),meta=document.createElement('small')
   if(manuscriptTitle(p))name.setAttribute('translate','no')
   name.textContent=name.title=title(p)
   meta.textContent=label(p)+' · '+libraryTime.format(p.deletedAt)+' 이동'
   info.append(name,meta)
   const restore=document.createElement('button'),purge=document.createElement('button')
   restore.textContent='초안으로 복원';purge.textContent='영구 삭제…';purge.className='purge'
   restore.setAttribute('aria-label',title(p)+' 초안으로 복원')
   purge.setAttribute('aria-label',title(p)+' 영구 삭제')
   purge.setAttribute('aria-haspopup','dialog')
   restore.onclick=()=>run(()=>mutate('restoreTrash',p))
   purge.onclick=()=>confirm('purgeTrash',p)
   row.append(info,restore,purge);list.append(row)
  }
  el('trashEmpty').hidden=!!rows.length
  el('trashEmpty').textContent=trashRows.length?'검색에 맞는 원고가 없어요.':'휴지통이 비어 있어요.'
  reportTo(status,clean(search.value)?'전체 '+trashRows.length+'편 중 '+rows.length+'편':'총 '+rows.length+'편')
 }
 function confirm(action,p){
  const purge=action==='purgeTrash',live=!purge&&liveScopeOf(p)
  el('trashLinks').hidden=purge
  // Show the affected posts before asking the author to sign in. This
  // choice can only start login. It cannot authorize any later deletion.
  const needsLogin=!!live&&!auth.connected
  choice={action,p,needsLogin}
  el('trashScope').textContent=purge?'휴지통 · '+label(p):live?'현재 블로그 · '+scopeNames[live]:scopeNames[scopeOf(p)]+' · 미발행'
  el('trashQuestion').textContent=purge?'이 Mac에서 영구 삭제할까요?':live?'블로그에서 내리고 휴지통으로 옮길까요?':'휴지통으로 옮길까요?'
  el('trashTitle').textContent=title(p)
  el('trashUrl').hidden=!live||!p.link
  el('trashUrl').textContent=live?p.link||'':''
  el('trashImpact').textContent=purge?'이 Mac의 작업 원고와 이전 버전, 첨부 파일을 삭제합니다. 휴지통에서도 복원할 수 없어요.':
   live?'GitHub에 삭제를 반영합니다. 배포가 끝나면 이 주소에서 글이 사라지고, 페이지 목록과 고정 글에서도 빠집니다.':
   '이 Mac의 원고와 이전 버전을 휴지통으로 옮깁니다. 블로그에는 변화가 없어요.'
  el('trashNote').textContent=purge?'티스토리 원본 백업과 Git 기록은 그대로 남습니다.':
   live?(live==='public'?'공개했던 제목과 본문은 Git 기록에 남습니다. ':'암호화된 발행본은 Git 기록에 남습니다. ')+
    '휴지통에서 복원하면 이 Mac에 초안으로만 돌아와요. 블로그에 다시 올리려면 별도로 발행하세요.':
   '사이드바의 휴지통에서 언제든 초안으로 복원할 수 있어요.'
  if(needsLogin)el('trashImpact').textContent='발행한 글을 블로그에서 내리려면 GitHub 연결이 필요해요. 연결 후 이동 여부를 다시 확인합니다.'
  el('trashGuard').hidden=needsLogin||!purge&&!live
  el('trashApprovalText').textContent=purge?'이 Mac에서 삭제한 원고를 복구할 수 없음을 확인했어요.':'현재 발행된 글을 블로그에서도 내릴게요.'
  approval.checked=false;enable()
  apply.textContent=needsLogin?'GitHub 연결하기 ↗':purge?'영구 삭제':live?'블로그에서 내리고 이동':'휴지통으로 이동'
  reportTo(result,'');ask.showModal()
 }
 async function confirmMove(){
  if(!current||!await postEditor.beforeMove())return
  const row=entries.find(p=>p.key===current.key)
  confirm('trash',{key:current.key,rev:current.rev??0,version:current.version,title:current.title,
   suggestedTitle:row?.suggestedTitle,link:current.link,live:current.live,liveVisibility:liveScopeOf(current),visibility:scopeOf(current)})
 }
 function prepare(move){
  if(document.querySelector('dialog[open]')||move&&!current)return
  if(importingImages){toast('이미지를 불러온 뒤 다시 시도하세요.');return}
  return run(async()=>{
   hideMenus()
   if(current)properties.commitKeywords()
   await flush()
   if(move){
    if(current?.unsaved){closeManuscript('');drawLibrary();return}
    await confirmMove()
   }else{
    search.value='';list.replaceChildren();el('trashEmpty').hidden=true
    reportTo(status,'휴지통을 불러오는 중…');dialog.showModal()
    await refresh()
   }
  })
 }
 async function mutate(action,p){
  const move=action==='trash',restore=action==='restoreTrash'
  const output=restore?status:result
  const request={key:p.key,rev:p.rev??0}
  if(!restore)request.confirm=true
  if(move&&p.live)request.expectedVersion=p.version
  reportTo(output,move?(p.live?'블로그에서 글을 내리는 중…':'휴지통으로 옮기는 중…'):restore?'초안을 복원하는 중…':'이 Mac에서 삭제하는 중…')
  const res=await api(action,request)
  // The command has committed. A failed list refresh must never enable a
  // second deletion or leave the editor bound to a removed manuscript.
  if(move&&current?.key===p.key){
   cursors.delete(p.key)
   closeManuscript('휴지통으로 이동함')
  }
  let warning=''
  try{await refresh()}catch{
   entries=entries.filter(item=>item.key!==p.key)
   if(restore)entries.unshift({...p,key:res.key,live:false,liveVisibility:null,draft:true})
   trashRows=trashRows.filter(item=>item.key!==p.key)
   if(move)trashRows.unshift({...p,deletedAt:Date.now()})
   drawLibrary()
   warning=' 목록을 다시 불러오지 못했어요. 휴지통을 다시 열어 주세요.'
  }
  if(ask.open)ask.close()
  if(move){
   toast((p.live?'GitHub에 삭제를 반영했어요. 블로그 갱신까지 잠시 걸립니다.':'휴지통으로 옮겼어요. 초안으로 복원할 수 있어요.')+warning)
  }else if(restore){
   dialog.close()
   tab='all';selected('filter','tab',tab);el('search').value='';draw()
   try{
    if(await loadDocument(res.key))toast('이 Mac에 초안으로 복원했어요. 블로그에 올리려면 발행하세요.'+warning)
   }catch(error){toast('초안으로 복원했지만 열지 못했어요. '+error.message)}
  }else{
   paint();reportTo(status,'이 Mac에서 원고를 영구 삭제했어요.'+warning,!!warning)
  }
 }
 el('openTrash').onclick=()=>prepare(false)
 el('trashDoc').onclick=()=>prepare(true)
 search.oninput=()=>{list.scrollTop=0;paint()}
 search.onkeydown=e=>{
  if(e.key==='ArrowDown'&&!e.isComposing&&e.keyCode!==229&&list.firstElementChild){
   e.preventDefault();list.querySelector('button').focus()
  }
 }
 approval.onchange=enable
 apply.onclick=()=>{
  if(!choice||apply.disabled||!ask.open)return
  const {action,p,needsLogin}=choice
  if(needsLogin){
   ask.close()
   if(current?.key===p.key)openLogin('trash')
   return
  }
  return run(()=>mutate(action,p))
 }
 ask.oncancel=dialog.oncancel=e=>{if(active)e.preventDefault()}
 ask.onkeydown=dialog.onkeydown=e=>{
  if(['Enter',' '].includes(e.key)&&(e.repeat||e.metaKey)&&e.target.closest('button'))e.preventDefault()
 }
 el('trashCancel').onclick=()=>ask.close()
 el('trashClose').onclick=()=>dialog.close()
 ask.onclose=()=>{
  if(ask.open)return
  choice=null
  if(!dialog.open&&!el('login').open&&!working&&current)el('fileButton').focus()
 }
 dialog.onclose=()=>{if(!dialog.open&&!working)el('libraryButton').focus()}
 return {
  confirmMove,
  refresh(){if(dialog.open)paint()},
  invalidate(key){
   if(choice?.p.key!==key)return
   choice=null
   if(ask.open)ask.close()
  }
 }
})()
function runCommand(action){
 if(closing||!el('startup').hidden||working||document.querySelector('dialog[open]'))return
 if(action==='library'){
  if(focused)toggleFocus()
  setSidebar(true);el('search').focus();el('search').select()
 }else if(action==='find')openSearch()
 else if(action==='replace'){
  openSearch()
  if(el('replacement').hidden)el('replaceToggle').click()
  else el('replaceValue').focus()
 }
 else if(action==='toggleFocus')toggleFocus()
 else if(['edit','split','preview'].includes(action)){
  if(focused)toggleFocus()
  viewport.preserve(()=>mode(action))
 }else if(action==='publish')beginPublish()
 else if(action==='next')searchBody(true,1)
 else if(action==='prev')searchBody(true,-1)
 else if(action==='new')switchTo(null)
 else if(['importDoc','exportDoc','saveDoc','revisions'].includes(action))el(action).click()
}
document.onkeydown=e=>{
 if(closing){e.preventDefault();return}
 if(e.defaultPrevented||e.isComposing||e.keyCode===229)return
 const key=e.code?.replace(/^(Key|Digit)/,'').toLowerCase()||e.key.toLowerCase()
 if(e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&key==='s'&&el('layout').open){e.preventDefault();saveLayout();return}
 if(e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&key==='slash'){
  e.preventDefault()
  if(e.repeat||!el('startup').hidden||working)return
  if(el('keySheet').open)el('keySheet').close()
  else if(!document.querySelector('dialog[open]'))el('showKeys').click()
  return
 }
 if(e.key==='Enter'&&(e.repeat||e.metaKey)&&el('confirm').open){e.preventDefault();return}
 if(document.querySelector('dialog[open]'))return
 if(e.key==='Escape'){
  if(document.querySelector('.popup:not([hidden])')){
   const trigger=document.activeElement?.closest('.popup')?.previousElementSibling
   hideMenus();trigger?.focus()
  }
  else if(railOpen())dismissRail()
  else if(!el('settings').hidden)properties.close()
  else if(!el('findBar').hidden)el('closeFind').click()
  else if(focused)toggleFocus()
  return
 }
 if(!e.metaKey||e.ctrlKey||working)return
 if(e.altKey){
  if(current&&!e.shiftKey&&key==='f'){e.preventDefault();runCommand('replace')}
  return
 }
 if(!e.shiftKey&&key==='backslash'){
  e.preventDefault()
  if(!e.repeat&&el('startup').hidden)el('toggle').click()
  return
 }
 if(key==='enter'&&(e.repeat||e.target.closest('#rail,#findBar,#replacement'))){e.preventDefault();return}
 if(current&&e.shiftKey&&key==='i'){e.preventDefault();properties.toggle();return}
 if(current&&['Equal','Minus','Digit0'].includes(e.code)){
  e.preventDefault();zoomText(e.code==='Digit0'?0:e.code==='Minus'?-1:1);return
 }
 const action=e.shiftKey?{s:'exportDoc',f:'library',d:'toggleFocus',g:'prev'}[key]:
  {n:'new',o:'importDoc',s:'saveDoc',f:'find',g:'next',1:'edit',2:'split',3:'preview',enter:'publish'}[key]
 if(action&&(current||['new','importDoc','library'].includes(action))){
  e.preventDefault();runCommand(action);return
 }
 if(e.target!==bodyField||isPlain())return
 const kind=e.shiftKey?{c:'code',m:'math'}[key]:{b:'b',i:'i',k:'link'}[key]
 if(kind){e.preventDefault();formatText(kind)}
}
// A successful window stays frozen until every window has acknowledged the
// same close attempt. A failed sibling can resume it without losing focus.
document.addEventListener('cancel',event=>{
 if(closing){event.preventDefault();event.stopImmediatePropagation()}
},true)
window.resumeEditing=token=>{
 if(!closing||closing.token!==token)return
 const {blocked,focus}=closing
 closing=null
 for(const node of blocked)node.inert=false
 if(focus?.isConnected)focus.focus({preventScroll:true})
 if(dirty)timer=setTimeout(autosave,750)
 if(layoutDirty)queueLayoutSave()
}
window.finishEditing=async token=>{
 if(closing){
  if(closing.token!==token)post('close',{saved:false,token})
  return
 }
 const focus=document.activeElement
 const busy=working||publishing||loginBusy||layoutBusy||importingImages||importingFile||
  layoutComposing||markedTarget||composingFields.has(focus)||document.querySelector('dialog.qxInsert[open]')||
  [...pending.values()].some(p=>!['save','saveHome','list','revision','demoTemplates','linkIndex','checkPublications'].includes(p.action))
 if(busy){
  toast('진행 중인 작업이나 입력을 마친 뒤 다시 닫아 주세요.')
  post('close',{saved:false,token})
  return
 }
 // Modal dialogs in the top layer escape an inert ancestor.
 const blocked=[document.body,...document.querySelectorAll('dialog[open]')].filter(node=>!node.inert)
 const attempt=closing={token,focus,blocked}
 try{
  for(const node of blocked)node.inert=true
  if(current)properties.commitKeywords()
  await flush()
  if(closing!==attempt)return
  if(layoutWriting)await layoutWriting
  if(closing!==attempt)return
  const saved=await saveLayout()
  if(closing!==attempt)return
  if(!saved||layoutDirty||dirty)throw Error('저장하지 못한 변경이 있어요. 내용을 확인한 뒤 다시 닫아 주세요.')
  post('close',{saved:true,token})
 }catch(error){
  if(closing!==attempt)return
  window.resumeEditing(token)
  report(error)
  post('close',{saved:false,token})
 }
}
let connecting=false
function startupHelp(message){
 const label=readingBackup?'티스토리 백업':'원고 폴더'
 el('startupTitle').textContent=label+(connecting?' 연결을 기다리고 있어요':readingBackup?'을 확인해 주세요':'를 확인해 주세요')
 el('folderHint').textContent=readingBackup?'잠긴 글을 읽으려면 기존 private-backups 폴더를 선택하세요.':'qxxiit-pages 안의 기존 _src 폴더를 선택하세요.'
 el('chooseProject').textContent=label+' 선택…'
 el('startupHint').textContent=message
 el('startupHelp').hidden=false
 el('retryLoad').disabled=connecting
}
window.startEditor=async()=>{
 if(connecting||el('startup').hidden)return
 connecting=true;readingBackup=false
 el('rail').inert=el('top').inert=true
 el('shell').classList.toggle('article-window',articleWindow)
 if(!window.initialDocumentKey&&!el('shell').classList.contains('auto-hide'))setSidebar(true)
 selected('filter','tab',tab);mode(articleWindow?'edit':'split')
 el('saveState').textContent='목록 확인 중…'
 el('startupHelp').hidden=true
 el('startupTitle').textContent='원고를 불러오고 있어요'
 el('startupHint').textContent='이 Mac에 저장한 원고와 발행 기록을 확인합니다.'
 const warn=setTimeout(()=>startupHelp('처음 실행하거나 앱을 업데이트한 뒤에는 폴더 접근이 필요할 수 있습니다.'),5500)
 try{
  await refresh(true)
  clearTimeout(warn)
  el('saveState').textContent='이 Mac에 자동 저장'
  el('rail').inert=el('top').inert=false
  el('startup').hidden=true;el('welcome').hidden=false
  if(window.initialDocumentKey){
   const key=window.initialDocumentKey,restore=window.restoringTab===true
   // A previously public article may have been locked or deleted while the
   // app was closed. Require fresh positive evidence before requesting it.
   if(restore&&!restorable(entries.find(p=>p.key===key))){post('skipRestore');return}
   await switchTo(key,null,restore)
   if(restore&&!current){post('skipRestore');return}
   if(!current)setSidebar(true)
  }
  post('ready');post('requestPublications')
 }catch(error){
  connecting=false
  if(window.restoringTab)post('restoreFailed')
  el('saveState').textContent='목록 확인 필요'
  startupHelp(error.message)
 }finally{connecting=false;clearTimeout(warn)}
}
el('retryLoad').onclick=window.startEditor
el('chooseProject').onclick=async()=>{
 const button=el('chooseProject')
 button.disabled=true
 try{
  if(await api('chooseProject',{backup:readingBackup})&&!el('startup').hidden){
   // A folder picker may unblock an outstanding request. Retry only a
   // read-only startup, never a save or publication.
   const request=pending.get(startupRequest)
   if(request){
    clearTimeout(request.timeout)
    pending.delete(startupRequest)
    post('cancelStartup',{request:startupRequest})
    request.reject(Error('폴더를 다시 연결하고 있어요.'))
    setTimeout(window.startEditor,0)
   }else await window.startEditor()
  }
 }catch(error){startupHelp(error.message)}
 finally{button.disabled=false}
}
