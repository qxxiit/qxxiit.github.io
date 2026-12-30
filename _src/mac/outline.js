// Use the existing gutter. Never reserve space or reflow the manuscript.
export function outlineLeft(rightEdge,limit){
 const space=limit-rightEdge
 return space<260?null:rightEdge+Math.min(48,(space-220)/2)
}

export function outlineIndex(count,above){
 let lo=0,hi=count
 while(lo<hi){
  const mid=(lo+hi)>>1
  if(above(mid))lo=mid+1
  else hi=mid
 }
 return Math.max(0,lo-1)
}

function outlineHeading(node){
 if(!node.querySelector('.katex,img'))return node.textContent.trim()
 const copy=node.cloneNode(true)
 for(const math of copy.querySelectorAll('.katex'))math.replaceWith(math.querySelector('annotation')?.textContent||'∑')
 for(const img of copy.querySelectorAll('img'))img.replaceWith(img.alt?.trim()||'▧')
 return copy.textContent.trim()
}

export function outlineTree(nodes,titles){
 const stack=[],seen=new Map()
 return nodes.map((node,i)=>{
  const level=Number(node.tagName[1]),title=titles[i]
  while(stack.length&&stack.at(-1).level>=level)stack.pop()
  const parent=stack.at(-1),name=level+' '+title
  const n=(seen.get(name)||0)+1
  seen.set(name,n)
  const item={level,title,node,parent,depth:stack.length,key:n+' '+name}
  if(parent)parent.branch=true
  stack.push(item)
  return item
 })
}

const outlineSelector='h1,h2,h3,h4,h5,h6'
export function outlineMutation(m){
 const target=m.target.nodeType===1?m.target:m.target.parentElement
 if(target?.closest(outlineSelector))return true
 if(m.type==='characterData')return false
 const contains=node=>node.nodeType===1&&(node.matches(outlineSelector)||node.querySelector(outlineSelector))
 return [...m.addedNodes,...m.removedNodes].some(contains)
}

// Find the raw source line for each rendered Markdown heading. Consuming the
// other blocks too distinguishes e.g. a fenced "# example" from the real one.
export function outlineSourceStarts(text,tokens){
 const starts=[]
 function visit(blocks,start,end){
  let cursor=start
  for(const block of blocks){
   const raw=block.raw||''
   let pos=text.startsWith(raw,cursor)?cursor:text.indexOf(raw.trimEnd(),cursor)
   if(pos<0||pos>=end)pos=cursor
   cursor=Math.min(end,pos+raw.length)
   if(block.type==='heading')starts.push(text.lastIndexOf('\n',pos-1)+1)
   else if(block.type==='list')visit(block.items,pos,cursor)
   else if(['list_item','blockquote','inset'].includes(block.type))visit(block.tokens,pos,cursor)
  }
 }
 visit(tokens,0,text.length)
 return starts
}

// Measure the actual wrapping in source mode only, not per scroll or keystroke.
// A single read-only text node preserves the textarea's line breaking.
function outlineSourcePositions(source,items,starts){
 const mirror=document.createElement('div'),css=getComputedStyle(source)
 mirror.setAttribute('translate','no')
 mirror.setAttribute('aria-hidden','true')
 Object.assign(mirror.style,{position:'fixed',visibility:'hidden',pointerEvents:'none',left:0,top:0,
  width:source.clientWidth+'px',boxSizing:'border-box',whiteSpace:'pre-wrap',overflowWrap:'break-word'})
 for(const key of ['fontFamily','fontWeight','fontSize','lineHeight','letterSpacing','tabSize','wordBreak','padding'])
  mirror.style[key]=css[key]
 const text=document.createTextNode(source.value)
 mirror.append(text)
 document.body.append(mirror)
 try{
  const range=document.createRange(),origin=mirror.getBoundingClientRect().top
  const leading=(parseFloat(css.lineHeight)-parseFloat(css.fontSize))/2
  return items.map((item,i)=>{
   const index=Number(item.node.id.slice(1))-1
   const pos=Math.min(text.length,starts[index]??starts[i]??0)
   range.setStart(text,pos)
   range.setEnd(text,Math.min(text.length,pos+1))
   return Math.max(0,range.getBoundingClientRect().top-origin-leading)
  })
 }finally{mirror.remove()}
}

export function createDocumentOutline(el,openPreview){
 const nav=el('documentOutline'),list=el('outlineList'),menu=el('outline')
 const rich=el('visualBody'),source=el('body'),preview=el('preview'),settings=el('settings')
 const english=()=>window.editorLanguage==='en'
 const collapsed=new Set()
 let owner,root,pane,items=[],active,frame,layout=false,changed=false,composing=false
 let anchor,offsets,starts,measureTimer
 const mutations=new window.MutationObserver(records=>{
  if(!changed)changed=records.some(outlineMutation)
 })
 function clear(){
  mutations.disconnect()
  owner=root=pane=active=anchor=offsets=null
  collapsed.clear()
  items=[]
  clearTimeout(measureTimer)
  nav.hidden=menu.hidden=true
  list.replaceChildren();menu.replaceChildren()
 }
 function update(key,box,sourceStarts=[]){
  starts=sourceStarts
  if(owner!==key){clear();owner=key}
  const next=box===preview&&el('panes').dataset.mode==='edit'?source:box
  const moved=box!==root||pane!==next
  anchor=null
  if(!moved&&box===rich&&!changed&&!mutations.takeRecords().some(outlineMutation)){
   if(!nav.hidden)request()
   return
  }
  if(moved){
   mutations.disconnect()
   if(box===rich)mutations.observe(rich,{subtree:true,characterData:true,childList:true})
   pane=next;root=box
  }
  changed=false
  const nodes=[],titles=[]
  for(const h of box.querySelectorAll(outlineSelector)){
   if(h.closest('.lab,[data-qx-node]'))continue
   const title=outlineHeading(h)
   if(title){nodes.push(h);titles.push(title)}
  }
  const same=nodes.length===items.length&&nodes.every((h,i)=>items[i].level===Number(h.tagName[1])&&items[i].title===titles[i])
  if(same)nodes.forEach((node,i)=>{items[i].node=node})
  else{
   items=outlineTree(nodes,titles)
   draw()
  }
  offsets=null
  request(true)
 }
 function expand(item,open){
  if(open)collapsed.delete(item.key)
  else collapsed.add(item.key)
  item.group.hidden=!open
  item.toggle.setAttribute('aria-expanded',String(open))
  item.toggle.setAttribute('aria-label',(english()?(open?'Collapse ':'Expand '):'')+item.title+(english()?'':open?' 접기':' 펼치기'))
 }
 function draw(){
  active=null
  const name=english()?'Contents':'목차'
  nav.setAttribute('aria-label',name)
  el('outlineLabel').textContent=name+' · '+items.length
  const options=[new Option(name+' · '+items.length,'')]
  const fragment=document.createDocumentFragment()
  for(const [i,item] of items.entries()){
   const entry=document.createElement('li'),row=document.createElement('div')
   const button=item.button=document.createElement('button')
   button.type='button'
   button.textContent=item.title
   button.onclick=()=>jump(i)
   row.append(button)
   entry.append(row)
   if(item.branch){
    const toggle=item.toggle=document.createElement('button')
    toggle.type='button'
    toggle.onclick=()=>{expand(item,item.group.hidden);request()}
    row.prepend(toggle)
    item.group=document.createElement('ol')
    entry.append(item.group)
    expand(item,!collapsed.has(item.key))
   }
   const parent=item.parent?.group||fragment
   parent.append(entry)
   options.push(new Option('　'.repeat(item.depth)+item.title,String(i)))
  }
  list.replaceChildren(fragment)
  menu.replaceChildren(...options)
 }
 function jump(i){
  const item=items[i]
  if(!item||!pane||composing)return
  if(pane===source&&nav.hidden){
   openPreview()
   if(pane!==preview)return
  }
  if(pane===source&&!offsets)measure()
  const top=pane===source?offsets[i]:pane.scrollTop+items[i].node.getBoundingClientRect().top-pane.getBoundingClientRect().top
  pane.scrollTop=Math.max(0,top-20)
  // Near the end several headings can share one clamped scroll position.
  anchor={i,y:pane.scrollTop}
  request()
 }
 function highlight(){
  if(nav.hidden||!items.length||composing)return
  if(anchor&&Math.abs(anchor.y-pane.scrollTop)>1)anchor=null
  const line=pane.getBoundingClientRect().top+24
  let i=anchor?.i
  if(i==null){
   if(pane===source&&!offsets)return
   if(pane.scrollTop>0&&pane.scrollTop+pane.clientHeight>=pane.scrollHeight-1)i=items.length-1
   else i=outlineIndex(items.length,j=>pane===source?offsets[j]<=pane.scrollTop+24:items[j].node.getBoundingClientRect().top<=line)
  }
  let next=items[i]
  for(let p=next.parent;p;p=p.parent)if(p.group.hidden)next=p
  if(active===next)return
  active?.button.removeAttribute('aria-current')
  active=next
  next.button.setAttribute('aria-current','location')
  const row=next.button.getBoundingClientRect(),bounds=list.getBoundingClientRect()
  if(row.top<bounds.top)list.scrollTop+=row.top-bounds.top-6
  else if(row.bottom>bounds.bottom)list.scrollTop+=row.bottom-bounds.bottom+6
 }
 function measure(){
  clearTimeout(measureTimer)
  if(pane!==source||composing||!items.length)return
  offsets=outlineSourcePositions(source,items,starts)
  highlight()
 }
 function place(){
  const rect=pane.getBoundingClientRect()
  const limit=settings.hidden?window.innerWidth:Math.min(window.innerWidth,settings.getBoundingClientRect().left)
  const left=outlineLeft(rect.right-parseFloat(getComputedStyle(pane).paddingRight),limit)
  nav.hidden=!items.length||!rect.height||left===null
  menu.hidden=!items.length||!nav.hidden
  clearTimeout(measureTimer)
  if(nav.hidden)return
  // Leave the scroll thumb accessible when the entire rail fits inside.
  const inset=rect.right-left>=220?Math.max(0,16-(rect.right-left-220)):0
  nav.style.left=(left-inset)+'px'
  nav.style.top=rect.top+18+'px'
  nav.style.height=Math.max(0,rect.height-30)+'px'
  if(pane===source){
   // Wrapping a long Markdown source is layout work. Wait until typing stops.
   offsets=null
   measureTimer=setTimeout(measure,240)
  }
 }
 function request(reposition=false){
  layout||=reposition
  if(frame||!pane||composing)return
  frame=window.requestAnimationFrame(()=>{
   frame=null
   if(!pane||composing)return
   if(layout){layout=false;place()}
   highlight()
  })
 }
 menu.onchange=()=>{
  if(menu.value!=='')jump(Number(menu.value))
  menu.value=''
 }
 for(const node of [rich,source,preview]){
  node.addEventListener('scroll',()=>{if(node===pane)request()},{passive:true})
  node.addEventListener('compositionstart',()=>{composing=true;clearTimeout(measureTimer)})
  node.addEventListener('compositionend',()=>{composing=false;request(pane===source)})
 }
 // Don't run a deferred wrap measurement for the previous value while typing.
 source.addEventListener('input',()=>{
  if(pane===source&&!nav.hidden){
   clearTimeout(measureTimer)
   if(!composing)measureTimer=setTimeout(measure,420)
  }
 })
 const resize=()=>request(true)
 const sizes=new window.ResizeObserver(resize)
 for(const node of [rich,source,preview,settings,el('panes')])sizes.observe(node)
 const attrs=new window.MutationObserver(resize)
 for(const node of [el('shell'),el('editor'),settings])attrs.observe(node,{attributes:true,attributeFilter:['class','style','hidden']})
 window.addEventListener('resize',resize)
 document.fonts?.ready.then(resize)
 window.outlineLanguageChanged=()=>{if(items.length){draw();request()}}
 return {update,clear}
}
