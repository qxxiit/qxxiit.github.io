import {insideCode} from './typing.js'
import {postLinkToken,postLinkHref,parsePostToken,parsePostHref,postReferences,localPostTarget,localPostTargets} from '../assets/post-links.mjs'

// Only replace the text leading up to the caret. Never expand a completed
// token, an escaped literal, a code example, or the contents of a formula.
export function postQuery(text,to,markdown=true){
 const tail=text.slice(Math.max(0,to-162),to)
 const match=/\[\[([^\[\]\r\n]{0,160})$/.exec(tail)
 if(!match)return null
 const from=to-match[0].length
 if(markdown){
  const start=from?text.lastIndexOf('\n',from-1)+1:0,line=text.slice(start,from)
  if(line.endsWith('\\')||line.endsWith('!')||insideCode(text,start,true)||/\]\([^)]*$/.test(line))return null
  let code='',math=''
  for(const [piece] of line.matchAll(/\\.|\x60+|\$+/g)){
   if(piece[0]==='\\')continue
   if(piece[0]==='\x60'&&!math)code=code===piece?'':code||piece
   if(piece[0]==='$'&&!code)math=math===piece?'':math||piece
  }
  if(code||math)return null
 }
 return {from,to,query:match[1]}
}
export function postAtCursor(text,position){
 const from=text.lastIndexOf('[[',position),end=text.indexOf(']]',from+2)
 if(from<0||end<0||end+2<position||!postQuery(text,from+2))return null
 return parsePostToken(text.slice(from,end+2))
}
export function postChoices(rows,owner,query){
 const fold=value=>(value||'').normalize().trim().toLowerCase()
 const q=fold(query),split=q.indexOf('#'),posts=[],sections=[]
 const name=split<0?q:q.slice(0,split).trim(),part=split<0?q:q.slice(split+1).trim()
 for(const row of rows){
  if(row.id===owner)continue
  const matches=fold(row.title).includes(name)||fold(row.slug).includes(name)
  if(split<0&&matches)posts.push({row,ref:{id:row.id,heading:''}})
  if(split>=0&&!matches)continue
  for(const h of row.headings){
   if((split<0&&matches)||fold(h.text).includes(part))
    sections.push({row,ref:{id:row.id,heading:h.id},section:h.text})
  }
 }
 return posts.concat(sections)
}
// A local draft may have removed a backlink that is still on the blog.
export function postMentions(rows,id){
 const result=[]
 for(const row of rows){
  if(row.id===id)continue
  const edges=new Map()
  for(const live of [false,true]){
   for(const r of (live?row.liveRefs:row.refs)||[]){
    if(r.id!==id)continue
    const key=r.kind+'#'+(r.heading||'')
    edges.set(key,{...r,live})
   }
  }
  if(edges.size)result.push({row,refs:[...edges.values()]})
 }
 return result
}
export function unavailableLinks(doc,index){
 if(doc.secret)return []
 const problems=postReferences(doc).filter(ref=>{
  const hit=index.get(ref.id)
  return !hit?.public||!!ref.heading&&!hit.liveHeadings.some(h=>h.id===ref.heading)
 })
 const direct=localPostTargets(doc)
 if(direct.length){
  const rows=[...index.values()],live=new Set(rows.filter(r=>r.public).map(r=>r.liveSlug))
  for(const {slug,heading} of direct)if(!live.has(slug))
   problems.push({kind:'url',id:rows.find(row=>row.slug===slug)?.id,heading})
 }
 return problems
}

// The original children of a rich link stay in the undo/save model. Titles
// and section names shown inside the editor are a read-only view of the index.
export function createPostEditor(){
 const paper=el('visualBody'),source=el('body'),preview=el('preview')
 const popup=el('postPicker'),list=el('postOptions'),panel=el('postLinks')
 const fields=['readBefore','readNext']
 const restricted='공개할 수 없는 글이나 소제목에 연결되어 있어요. 본문과 먼저 읽기, 이어 읽기 링크를 확인하세요.'
 const inbound='공개된 글이 이 글을 참조하고 있어요. 먼저 해당 글의 링크를 수정하세요.'
 const unavailable='글 연결을 확인하지 못했어요. 잠시 후 다시 시도하세요.'
 const kind={inline:'본문',before:'먼저 읽기',next:'이어 읽기',url:'주소 링크'}
 let rows=[],index=new Map(),mentions=[],reading={},request=null,again=false,ready=false
 let active=null,query='',choices=[],cursor=0
 function label(row,heading){
  const section=heading&&row.headings.find(h=>h.id===heading)
  return (row.title||window.editorText('제목 없음'))+(section?' › '+section.text:'')
 }
 function nameNode(name,tag='span'){
  const n=document.createElement(tag)
  if(name)n.setAttribute('translate','no')
  n.textContent=name||'제목 없음'
  return n
 }
 async function showTarget(target,asTab=false){
  const owner=current
  if(!ready&&request)await request
  if(owner!==current)return
  const row=index.get(target.id)
  if(row)openElsewhere(row.key,asTab)
  else toast('연결된 원고를 찾을 수 없어요.')
 }
 function describe(anchor){
  const ref=parsePostHref(anchor.getAttribute('href'))
  if(!ref)return
  const row=index.get(ref.id)
  const missing=ready&&(!row||ref.heading&&!row.headings.some(h=>h.id===ref.heading))
  anchor.classList.toggle('lostLink',!!missing)
  anchor.title=window.editorText(missing?'연결된 글이나 소제목을 확인하세요.':'⌘클릭으로 새 창에서 열기')
  if(row&&!missing){
   const text=label(row,ref.heading)
   if(anchor.textContent!==text)anchor.textContent=text
  }else anchor.textContent=window.editorText(ready?'연결된 글이나 소제목을 확인하세요.':'글 연결')
 }
 function decorate(root){
  for(const anchor of root.querySelectorAll('a[href^="#qx-"]'))describe(anchor)
 }
 function drawMentions(box,interactive){
  box.replaceChildren()
  if(!mentions.length){box.textContent='이 글을 언급한 글이 없어요.';return}
  for(const {row,refs} of mentions){
   const b=document.createElement(interactive?'button':'div')
   b.className='mentionRow'
   if(interactive){
    b.type='button'
    b.onclick=e=>showTarget(row,e.altKey)
   }
   b.append(nameNode(row.title,'strong'))
   for(const ref of refs){
    const small=document.createElement('small')
    const hit=index.get(current.postId)
    const heading=ref.heading&&(ref.live?hit?.liveHeadings:hit?.headings)?.find(h=>(ref.kind==='url'?h.anchor:h.id)===ref.heading)
    small.append(ref.live?'발행됨':'초안',' · ',kind[ref.kind]||kind.inline)
    if(ref.heading)small.append(' › ',nameNode(heading?.text||ref.heading))
    b.append(small)
   }
   box.append(b)
  }
 }
 function impact(id,action){
  const box=el(id)
  box.hidden=!action
  if(!action)return
  const intro=document.createElement('strong')
  intro.textContent='영향받는 링크'
  const detail=document.createElement('div')
  detail.className='impactList'
  drawMentions(detail,false)
  box.replaceChildren(intro,detail)
  if(action==='slug')box.append('글 연결은 새 주소를 따라갑니다. 직접 입력한 주소와 외부 링크는 확인해 주세요.')
  else if(mentions.some(m=>m.refs.some(r=>r.live)))box.append(inbound)
 }
 function slugImpact(){
  const field=el('slug')
  const live=current?.liveSlug&&el('visibility').value==='public'
  field.readOnly=!!live&&!ready
  if(field.readOnly){
   el('slugImpact').hidden=false
   el('slugImpact').textContent=request?'영향받는 링크를 확인하고 있어요.':unavailable
  }else impact('slugImpact',live&&(document.activeElement===field||field.value!==current.liveSlug)?'slug':null)
 }
 function option(text,value,authored=false){
  const o=new Option(text,value)
  if(authored)o.setAttribute('translate','no')
  return o
 }
 function drawReading(){
  const options=[option('설정 안 함','')]
  for(const row of rows){
   if(row.id===current.postId)continue
   options.push(option(label(row),postLinkHref(row),true))
   for(const h of row.headings)options.push(option(label(row,h.id),postLinkHref({id:row.id,heading:h.id}),true))
  }
  for(const key of fields){
   const value=reading[key]?postLinkHref(reading[key]):'',field=el(key)
   field.replaceChildren(...options.map(o=>o.cloneNode(true)))
   if(value&&!options.some(o=>o.value===value))field.append(option('연결된 글이나 소제목을 확인하세요.',value))
   field.value=value;field.disabled=false
  }
 }
 function review(doc){
  const problem=el('linkIssues')
  const refs=unavailableLinks(doc||{format:'markdown',body:'',secret:el('visibility').value!=='public',...reading},index)
  problem.hidden=!refs.length
  problem.replaceChildren()
  if(!refs.length)return true
  problem.append(restricted)
  for(const ref of refs){
   const row=index.get(ref.id),item=document.createElement('span')
   item.append(kind[ref.kind]||kind.inline,' · ',row?nameNode(label(row,ref.heading)):'연결된 원고를 찾을 수 없어요.')
   problem.append(item)
  }
  return false
 }
 function reveal(){
  if(!panel.open&&ready)drawReading()
  if(!ready&&!request)refresh()
  panel.open=true;properties.open()
  panel.querySelector('summary').focus()
 }
 panel.ontoggle=()=>{
  if(panel.open&&ready&&el('readNext').disabled)drawReading()
  if(panel.open&&!ready&&!request)refresh()
 }
 el('showLinks').onclick=reveal
 for(const key of fields)el(key).onchange=()=>{
  reading[key]=parsePostHref(el(key).value)||null
  review();change()
 }
 function update(){
  mentions=postMentions(rows,current.postId)
  el('mentionCount').textContent=el('linkCount').textContent=String(mentions.length)
  drawMentions(el('mentions'),true)
  if(panel.open)drawReading()
  else for(const key of fields)el(key).disabled=true
  review();slugImpact()
  decorate(paper);decorate(preview)
  if(el('historyDialog').open)decorate(el('oldBody'))
  if(active)search(active)
 }
 function refresh(){
  if(!current)return
  if(request){again=true;return request}
  request=(async()=>{
   do{
    again=false
    const result=await api('linkIndex')
    if(again||!current)continue
    rows=result;index=new Map(rows.map(row=>[row.id,row]));ready=true
    update()
   }while(again)
  })().catch(()=>{
   rows=[];index=new Map();mentions=[];ready=false
   for(const key of fields)el(key).disabled=true
   dismiss()
   el('mentionCount').textContent=el('linkCount').textContent='!'
   el('mentions').textContent=unavailable
   if(current){decorate(paper);decorate(preview)}
  }).finally(()=>{request=null;if(current&&!ready)slugImpact()})
  return request
 }
 function reset(doc){
  dismiss()
  el('slugImpact').hidden=el('linkIssues').hidden=true
  for(const key of fields){el(key).disabled=true;el(key).replaceChildren();reading[key]=doc?.[key]||null}
  el('mentions').replaceChildren()
  el('mentionCount').textContent=el('linkCount').textContent='…'
  rows=[];index=new Map();mentions=[];ready=false
  if(doc)refresh()
 }
 async function checked(){
  const owner=current
  await refresh()
  if(!owner||current!==owner||closing)return false
  if(!ready)throw Error(unavailable)
  return true
 }
 async function beforeLock(){
  if(!await checked())return false
  if(!mentions.length)return true
  const dialog=el('linkWarning'),owner=current
  impact('scopeImpact','lock')
  dialog.returnValue='';dialog.showModal()
  await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}))
  return current===owner&&!closing&&dialog.returnValue==='ok'
 }
 async function beforePublication(){
  const snapshot=version
  if(!await checked())return false
  if(dirty||version!==snapshot){toast('편집 내용이 바뀌었어요. 다시 발행해 주세요.');return false}
  if(!review(current)){reveal();toast(restricted);return false}
  const action=!current.liveSlug?null:current.secret?'lock':current.liveSlug!==current.slug?'slug':null
  impact('publishLinks',action)
  return true
 }
 async function beforeMove(){
  if(!await checked())return false
  impact('trashLinks','trash')
  return true
 }
 // WebKit can split the composing Hangul syllable into a fresh text node.
 // Walk back only across neighbouring text, never across a link or a block.
 function trigger(box){
  if(box===source){
   if(writingFormat!=='markdown'||source.selectionStart!==source.selectionEnd)return
   return postQuery(source.value,source.selectionStart)
  }
  const sel=window.getSelection()
  if(!sel.rangeCount||!sel.isCollapsed)return
  const range=sel.getRangeAt(0).cloneRange(),anchor=range.startContainer
  const parent=anchor.nodeType===3?anchor.parentElement:anchor
  if(!paper.contains(parent)||parent.closest('pre,code,a,[contenteditable=false],.qx-atom'))return
  const text=anchor.nodeType===3
  let n=text?anchor:anchor.childNodes[range.startOffset-1],tail=''
  while(n?.nodeType===3&&tail.length<162){
   const end=text&&n===anchor?range.startOffset:n.length
   tail=n.data.slice(0,end)+tail
   const hit=postQuery(tail,tail.length,false)
   if(hit){range.setStart(n,hit.from);return {...hit,range}}
   n=n.previousSibling
  }
 }
 function dismiss(){
  if(active){
   active.removeAttribute('aria-activedescendant')
   active.removeAttribute('aria-controls')
   active.removeAttribute('aria-autocomplete')
  }
  popup.hidden=true;active=null;choices=[];cursor=0
  list.replaceChildren()
 }
 function highlight(position){
  if(!choices.length)return
  list.children[cursor]?.setAttribute('aria-selected','false')
  cursor=(position+choices.length)%choices.length
  const option=list.children[cursor]
  option.setAttribute('aria-selected','true')
  active.setAttribute('aria-activedescendant',option.id)
  option.scrollIntoView({block:'nearest'})
 }
 // A textarea has no DOM range. A transient, offscreen mirror measures the
 // caret at the current line wrap, zoom and scroll without moving selection.
 function sourceCaret(){
  const mirror=document.createElement('div'),marker=document.createElement('span')
  const bounds=source.getBoundingClientRect(),css=getComputedStyle(source)
  for(const key of ['font','lineHeight','letterSpacing','whiteSpace','overflowWrap','wordBreak','tabSize','padding'])mirror.style[key]=css[key]
  Object.assign(mirror.style,{position:'fixed',visibility:'hidden',boxSizing:'border-box',
   width:source.clientWidth+'px',left:bounds.left+'px',top:(bounds.top-source.scrollTop)+'px'})
  marker.textContent='\u200b'
  mirror.append(source.value.slice(0,source.selectionStart),marker)
  document.body.append(mirror)
  const rect=marker.getBoundingClientRect()
  mirror.remove()
  return rect
 }
 function position(hit){
  const caret=hit.range?hit.range.getBoundingClientRect():sourceCaret()
  const y=caret.bottom+5,below=innerHeight-y-10,above=caret.top-15
  const up=below<200&&above>below
  list.style.maxHeight=Math.max(54,Math.min(214,(up?above:below)-32))+'px'
  popup.style.left=Math.max(8,Math.min(caret.left,innerWidth-popup.offsetWidth-8))+'px'
  popup.style.top=(up?caret.top-popup.offsetHeight-5:y)+'px'
 }
 function search(box){
  if(!current||document.activeElement!==box||box.hidden||isPlain()||composingFields.has(box))return dismiss()
  const hit=trigger(box)
  if(!hit)return dismiss()
  active=box;query=hit.query;cursor=0;list.replaceChildren()
  choices=postChoices(rows,current.postId,hit.query)
  for(const [i,{row,section}] of choices.entries()){
   const item=document.createElement('div')
   item.id='postOption'+i
   item.setAttribute('role','option');item.setAttribute('aria-selected','false')
   item.append(nameNode(section||row.title))
   const hint=document.createElement('small')
   if(section)hint.append(nameNode(row.title),' · ')
   else if(row.slug)hint.append(nameNode(row.slug),' · ')
   hint.append(row.public?'공개':'미공개')
   item.append(hint);list.append(item)
  }
  if(!choices.length)list.textContent=ready?'일치하는 글이나 소제목이 없어요.':request?'글을 찾는 중…':unavailable
  active.removeAttribute('aria-activedescendant')
  active.setAttribute('aria-controls','postOptions')
  active.setAttribute('aria-autocomplete','list')
  popup.hidden=false;position(hit);list.scrollTop=0;highlight(0)
 }
 function accept(i){
  if(!active||composingFields.has(active))return
  const hit=trigger(active),choice=choices[i]
  dismiss()
  if(!hit||hit.query!==query||!choice)return
  const {ref,row}=choice
  if(hit.range){
   visual.select(hit.range)
   visual.insert([{tag:'a',href:postLinkHref(ref),children:[label(row,ref.heading)]}])
  }else replaceSelection(hit.from,hit.to,postLinkToken(ref))
 }
 list.onmousedown=e=>e.preventDefault()
 list.onclick=e=>{
  const item=e.target.closest('[role=option]')
  if(item)accept(Array.prototype.indexOf.call(list.children,item))
 }
 for(const box of [paper,source]){
  box.addEventListener('input',e=>{if(!e.isComposing)search(box)})
  box.addEventListener('compositionstart',dismiss)
  box.addEventListener('compositionend',()=>setTimeout(()=>search(box),0))
  box.addEventListener('blur',dismiss)
  box.addEventListener('mousedown',dismiss)
  box.addEventListener('keydown',e=>{
   if(active!==box||e.isComposing||e.keyCode===229||composingFields.has(box))return
   if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey){
    if(!['Meta','Control','Alt','Shift'].includes(e.key))dismiss()
    return
   }
   if(e.key==='Escape')dismiss()
   else if(e.key==='ArrowUp'||e.key==='ArrowDown')highlight(cursor+(e.key==='ArrowDown'?1:-1))
   else if(e.key==='Enter'&&choices.length)accept(cursor)
   else{
    if(['ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Tab','Enter'].includes(e.key))dismiss()
    return
   }
   e.preventDefault();e.stopImmediatePropagation()
  },true)
 }
 window.addEventListener('resize',dismiss)
 for(const box of [paper,source,preview])box.addEventListener('click',e=>{
  if(!e.metaKey)return
  const href=box===source?'':e.target.closest('a')?.getAttribute('href')||''
  const legacy=localPostTarget(href)
  const ref=box===source?writingFormat==='markdown'&&postAtCursor(source.value,source.selectionStart):
   parsePostHref(href)||(legacy&&rows.find(row=>row.liveSlug===legacy.slug))
  if(!ref)return
  e.preventDefault();e.stopImmediatePropagation()
  showTarget(ref,e.altKey)
 },true)
 el('slug').addEventListener('focus',()=>{
  slugImpact()
  if(!el('slugImpact').hidden)el('slugImpact').scrollIntoView({block:'nearest'})
 })
 el('slug').addEventListener('blur',slugImpact)
 return {reset,refresh,describe,decorate,slugImpact,beforeLock,beforePublication,beforeMove,
  values:()=>({...reading}),
  sync(){if(ready){slugImpact();review()}},
  language(){if(current){decorate(paper);decorate(preview)}}
 }
}
