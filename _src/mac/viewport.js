// character positions are UTF-16 offsets, the units used by both Range and
// textarea. Match the rendered runs in order, skipping Markdown delimiters,
// link destinations and generated controls. Repeated lines remain distinct.
export function manuscriptRuns(text,runs){
 let cursor=0
 const pairs=[]
 for(const {node,start} of runs){
  const value=node.data
  if(!value.trim())continue
  const at=text.indexOf(value,cursor)
  if(at>=0){
   pairs.push({source:at,rendered:start,size:value.length})
   cursor=at+value.length
   continue
  }
  // Entities, escaped punctuation or generated prefixes can break a run.
  for(const match of value.matchAll(/\S+/gu)){
   const pos=text.indexOf(match[0],cursor)
   if(pos<0||pos-cursor>2048)continue
   pairs.push({source:pos,rendered:start+match.index,size:match[0].length})
   cursor=pos+match[0].length
  }
 }
 return (offset,reverse=false)=>{
  if(!pairs.length)return null
  const from=reverse?'rendered':'source',to=reverse?'source':'rendered'
  let lo=0,hi=pairs.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(pairs[mid][from]<=offset)lo=mid+1
   else hi=mid
  }
  const prev=pairs[lo-1],next=pairs[lo]
  if(!prev)return next[to]
  const delta=offset-prev[from]
  if(delta<prev.size)return prev[to]+delta
  if(next&&next[from]-offset<=delta-prev.size+1)return next[to]
  return prev[to]+prev.size-1
 }
}

function manuscriptIndex(pane){
 const doc=pane.ownerDocument,walker=doc.createTreeWalker(pane,4)
 const runs=[],offsets=new WeakMap()
 let size=0
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  if(!node.length||node.parentElement.closest('button,script,style,svg,.lab,.katex,pre>small,[data-qx-node],[aria-hidden=true]'))continue
  offsets.set(node,size)
  runs.push({node,start:size})
  size+=node.length
 }
 function point(offset){
  if(!runs.length||offset==null)return null
  let lo=0,hi=runs.length
  while(lo+1<hi){
   const mid=(lo+hi)>>1
   if(runs[mid].start<=offset)lo=mid
   else hi=mid
  }
  const {node,start}=runs[lo]
  return {node,offset:Math.max(0,Math.min(node.length-1,offset-start))}
 }
 function offset(mark){
  const start=offsets.get(mark.node)
  return start==null?null:start+mark.offset
 }
 return {runs,point,offset,text:()=>runs.map(r=>r.node.data).join('')}
}

// Measure a single glyph. Never install these ranges as a selection: doing
// that would discard selection direction, and could commit marked text.
function manuscriptRect({node,offset}){
 if(!node.isConnected)return null
 const range=node.ownerDocument.createRange()
 const length=node.nodeType===3?node.length:node.childNodes.length
 if(offset<0||offset>length)return null
 range.setStart(node,offset)
 range.setEnd(node,node.nodeType===3?Math.min(length,offset+1):offset)
 const rect=range.getBoundingClientRect()
 return rect.height?rect:null
}

function topManuscriptGlyph(index,bounds){
 const {runs}=index
 // Find the first visible line and then its first printable character.
 let low=0,high=runs.length
 while(low<high){
  const mid=(low+high)>>1,node=runs[mid].node
  const r=manuscriptRect({node,offset:node.length-1})
  if(r&&r.top<bounds.top)low=mid+1
  else high=mid
 }
 for(let i=low;i<runs.length;i++){
  const {node}=runs[i]
  let lo=0,hi=node.length
  while(lo<hi){
   const mid=(lo+hi)>>1,r=manuscriptRect({node,offset:mid})
   if(r&&r.top<bounds.top)lo=mid+1
   else hi=mid
  }
  const ink=/[^\s\u200b]/gu
  ink.lastIndex=lo
  const match=ink.exec(node.data)
  if(!match)continue
  const mark={node,offset:match.index},rect=manuscriptRect(mark)
  if(rect?.top>=bounds.bottom)return null
  if(rect&&rect.bottom>bounds.top)return {...mark,rect}
 }
 return null
}

export function createManuscriptViewport(el,editorPane,layout){
 const field=el('body'),rich=el('visualBody'),preview=el('preview'),panes=el('panes')
 const visible=()=>panes.dataset.mode==='preview'?preview:editorPane()
 const linked=()=>panes.dataset.mode==='split'&&el('sync').getAttribute('aria-pressed')==='true'
 const shown=pane=>pane===visible()||pane===preview&&panes.dataset.mode==='split'
 const indices=new Map(),saved=new Map(),applied=new Map()
 const index=pane=>{
  if(!indices.has(pane))indices.set(pane,manuscriptIndex(pane))
  return indices.get(pane)
 }
 let pairs,busy=false,geometry='',timer,leader,composing=false
 function invalidate(pane){
  indices.delete(pane);saved.delete(pane);applied.delete(pane);pairs=null
 }
 function reset(){
  clearTimeout(timer)
  indices.clear();saved.clear();applied.clear()
  geometry='';leader=null;pairs=null;composing=false
  layout.clear()
 }
 function glyph(pane,mark){
  return pane===field?layout.at(mark.offset):manuscriptRect(mark)
 }
 function read(pane,previous){
  if(!pane.clientHeight)return null
  const bounds=pane.getBoundingClientRect()
  let mark
  if(pane===field){
   if(document.activeElement===field){
    const offset=field.selectionDirection==='backward'?field.selectionStart:field.selectionEnd
    mark={offset}
   }
  }else{
   const selection=window.getSelection()
   if(selection?.focusNode&&pane.contains(selection.focusNode))
    mark={node:selection.focusNode,offset:selection.focusOffset}
  }
  const r=mark&&glyph(pane,mark)
  if(r&&r.bottom>bounds.top&&r.top<bounds.bottom&&r.right>=bounds.left&&r.left<=bounds.right)
   return {...mark,y:r.top,caret:true}
  // A rewrap can put earlier letters on the same line as the original
  // first glyph. Keep the glyph, not whichever letter is now at its left.
  if(previous&&!previous.caret&&previous.scroll===pane.scrollTop&&
     (!previous.node||pane.contains(previous.node)))return previous
  const first=pane===field?layout.first():topManuscriptGlyph(index(pane),bounds)
  if(first)return {node:first.node,offset:first.offset,y:first.rect.top}
  return null
 }
 function remember(pane,mark=read(pane)){
  if(mark)saved.set(pane,{...mark,scroll:pane.scrollTop})
  else saved.delete(pane)
  return mark
 }
 function counterpart(from,mark,to){
  if(!mark||from===to)return mark
  const editor=editorPane()
  const offset=from===field?mark.offset:index(from).offset(mark)
  if(offset==null)return null
  if(!pairs)pairs=manuscriptRuns(editor===field?field.value:index(editor).text(),index(preview).runs)
  const mapped=pairs(offset,from===preview)
  if(mapped==null)return null
  const target=to===field?{offset:mapped}:index(to).point(mapped)
  return target&&{...target,y:mark.y}
 }
 function restore(pane,mark){
  if(!mark||!pane.clientHeight)return
  const rect=glyph(pane,mark)
  if(!rect)return
  const bounds=pane.getBoundingClientRect()
  const y=Math.min(bounds.bottom-rect.height,Math.max(bounds.top,mark.y))
  pane.scrollTop=Math.round(pane.scrollTop+rect.top-y)
  applied.set(pane,pane.scrollTop)
  remember(pane,mark)
 }
 function lineUp(from,mark){
  if(!linked()||!mark)return
  const to=from===preview?editorPane():preview
  restore(to,counterpart(from,mark,to))
 }
 function sync(){
  if(busy||composing||!linked()||!preview.clientHeight)return
  const pane=editorPane()
  leader=pane
  lineUp(pane,remember(pane))
 }
 function dimensions(){
  const pane=visible()
  if(!pane.clientHeight)return ''
  const box=pane.getBoundingClientRect()
  return [panes.dataset.mode,pane.id,box.width,box.top,box.height,window.innerWidth,window.innerHeight].join('/')
 }
 function currentMark(pane){
  const last=saved.get(pane)
  const mark=read(pane,last)
  if(mark?.caret&&last?.caret&&mark.node===last.node&&mark.offset===last.offset&&last.scroll===pane.scrollTop)return last
  return remember(pane,mark)
 }
 // Take a snapshot before synchronous layout changes. For a native window
 // resize the old layout is already gone when resize fires, so use the last
 // scroll/selection snapshot. Restore before WebKit paints the new layout.
 function preserve(change){
  if(busy||!visible().clientHeight)return change?.()
  const before=dimensions(),resized=geometry&&geometry!==before
  if(!change&&!resized)return
  busy=true
  try{
   const main=visible(),split=panes.dataset.mode==='split'
   const pane=split&&linked()&&leader===preview?preview:main
   const capture=p=>resized?saved.get(p):currentMark(p)
   const mark=capture(pane)
   const other=split&&!linked()?capture(preview):null
   const result=change?.()
   const next=visible()
   const target=next===pane||linked()&&pane===preview?pane:next
   const primary=target===pane?mark:counterpart(pane,mark,target)
   restore(target,primary)
   if(linked())lineUp(target,primary)
   else if(other&&shown(preview))restore(preview,other)
   leader=target
   geometry=dimensions()
   return result
  }finally{busy=false}
 }
 function resized(){
  if(busy)return
  if(!geometry){geometry=dimensions();return}
  preserve()
 }
 function refresh(){
  if(busy||!visible().clientHeight)return
  geometry=dimensions()
  currentMark(visible())
  if(panes.dataset.mode==='split')currentMark(preview)
 }
 function onScroll(pane){
  if(busy||composing||!shown(pane)||!pane.clientHeight)return
  if(applied.get(pane)===pane.scrollTop)return
  applied.delete(pane)
  if(geometry&&geometry!==dimensions()){resized();return}
  leader=pane
  const mark=remember(pane)
  lineUp(pane,mark)
 }
 function selectionChanged(){
  if(busy||composing||!visible().clientHeight)return
  // A selectionchange also follows input. Do not shape the entire source
  // while the user is typing or composing a syllable.
  clearTimeout(timer)
  timer=setTimeout(refresh,visible()===field?300:60)
 }
 for(const pane of [rich,field,preview]){
  pane.addEventListener('scroll',()=>onScroll(pane),{passive:true})
  pane.addEventListener('input',()=>{invalidate(pane);selectionChanged()})
  pane.addEventListener('compositionstart',()=>{composing=true;clearTimeout(timer)})
  pane.addEventListener('compositionend',()=>{composing=false;selectionChanged()})
 }
 document.addEventListener('selectionchange',selectionChanged)
 field.addEventListener('select',selectionChanged)
 const sizes=new window.ResizeObserver(resized)
 // The rail and fixed outline often only cover the margin. A shared
 // geometry check avoids moving the body when those controls are overlays.
 for(const node of [rich,field,preview,panes,el('documentOutline'),el('outline'),el('rail')])sizes.observe(node)
 window.addEventListener('resize',resized)
 return {preserve,refresh,reset,sync,invalidate}
}
