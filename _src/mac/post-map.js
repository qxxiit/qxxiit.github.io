import {localPostTargets,postReferences} from '../assets/post-links.mjs'
import {libraryIndexable} from './library-search.js'
import {render} from '../render.mjs'

// Keep the perspective of the reader: "read A first" on B and "read B
// next" on A are the very same A → B edge. Body links retain their direction.
export function linkedPosts(rows){
 const nodes=new Map(rows.map(row=>[row.id,{...row,incoming:[],outgoing:[],
  query:[row.title,row.tag,row.subject,...(row.headings||[]).map(h=>h.text)].join(' ').normalize().toLowerCase()}]))
 const edges=new Map()
 for(const row of rows)for(const ref of row.refs){
  if(!nodes.has(ref.id)||ref.id===row.id)continue
  const [from,to]=ref.kind==='before'?[ref.id,row.id]:[row.id,ref.id]
  const kind=ref.kind==='before'||ref.kind==='next'?'reading':'body'
  const key=from+' '+to+' '+kind
  if(edges.has(key))continue
  const edge={from,to,kind}
  edges.set(key,edge)
  nodes.get(from).outgoing.push(edge)
  nodes.get(to).incoming.push(edge)
 }
 const all=[...nodes.values()]
 const degree=node=>node.incoming.length+node.outgoing.length
 const result=[],seen=new Set()
 // Walk reading chains before cross-references. Starting again with any
 // unseen node also covers cycles, disconnected clusters and isolated posts.
 for(const first of all.sort((a,b)=>Number(!degree(a))-Number(!degree(b))||
  Number(a.incoming.some(r=>r.kind==='reading'))-Number(b.incoming.some(r=>r.kind==='reading')))){
  const stack=[first]
  while(stack.length){
   const node=stack.pop()
   if(seen.has(node.id))continue
   result.push(node);seen.add(node.id)
   for(const edge of node.incoming)stack.push(nodes.get(edge.from))
   for(const kind of ['body','reading'])for(const edge of node.outgoing)if(edge.kind===kind)stack.push(nodes.get(edge.to))
  }
 }
 return {nodes,rows:result,edges:[...edges.values()]}
}
export function mapFilter(graph,query,mode){
 const words=query.trim().normalize().toLowerCase().split(/\s+/)
 return graph.rows.filter(node=>{
  const linked=!!(node.incoming.length||node.outgoing.length)
  return (mode==='all'||(mode==='linked')===linked)&&words.every(word=>node.query.includes(word))
 })
}

// Only the active WebView may use its unsaved text. Remove a pending lock
// immediately, before autosave and the broadcast to the other windows.
export function mapWithLocal(rows,p){
 if(!p)return rows
 const rest=rows.filter(row=>row.key!==p.key)
 if(!libraryIndexable(p)||!p.postId)return rest
 const view=p.body&&p.format!=='text'?render(p.body,false,p.format):undefined
 const refs=postReferences(p,view)
 for(const link of localPostTargets(p,view)){
  const target=rest.find(r=>r.liveSlug===link.slug)||rest.find(r=>r.slug===link.slug)
  if(target)refs.push({kind:'url',id:target.id})
 }
 return [{key:p.key,id:p.postId,title:p.title,tag:p.tag,subject:p.subject,draft:true,refs,headings:view?.toc||[]},...rest]
}

// A fixed-pitch row for each post prevents label collisions, even at 600pt.
// The SVG rails are decorative. Accessible buttons and the adjacent list
// provide the complete relationships without requiring color or a pointer.
function createPostMap(){
 const dialog=el('postMap'),input=el('mapSearch'),list=el('mapPosts'),details=el('mapDetails')
 const filters=el('mapFilter'),count=el('mapCount')
 const make=(tag,text,cls)=>{
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text)node.textContent=text
  return node
 }
 function title(row){
  const node=make('span',row.title||'제목 없음','mapTitle')
  if(row.title){node.setAttribute('translate','no');node.title=row.title}
  return node
 }
 let graph,selectedId,loading,mode='all'
 function open(row,event){
  if(!dialog.open||closing||working||publishing||loginBusy)return
  dialog.close()
  if(event.metaKey)openElsewhere(row.key)
  else switchTo(row.key)
 }
 function showDetails(node){
  details.replaceChildren()
  if(!node)return
  const head=make('h3');head.append(title(node));details.append(head)
  const add=(edges,dir,label)=>{
   if(!edges.length)return
   details.append(make('h4',label))
   for(const edge of edges){
    const peer=graph.nodes.get(edge[dir])
    const button=make('button'),relation=make('small',edge.kind==='reading'?'읽기 순서':'본문 링크')
    button.type='button';button.append(relation,title(peer))
    button.onclick=e=>open(peer,e)
    details.append(button)
   }
  }
  add(node.incoming,'from','이 글로 들어오는 연결')
  add(node.outgoing,'to','이 글에서 나가는 연결')
  if(!node.incoming.length&&!node.outgoing.length)details.append(make('p','이 글에는 아직 연결이 없어요.'))
 }
 function paint(){
  if(!graph||!dialog.open)return
  const rows=mapFilter(graph,input.value,mode)
  const pos=new Map(rows.map((row,i)=>[row.id,i]))
  count.textContent=rows.length+' / '+graph.rows.length
  list.replaceChildren();list.scrollTop=0
  if(!rows.length){list.textContent='조건에 맞는 글이 없습니다.';showDetails();return}
  const body=make('div','','mapBody'),controls=new Map(),paths=[]
  const svg=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag)
  const rails=svg('svg')
  rails.setAttribute('aria-hidden','true')
  rails.setAttribute('viewBox','0 0 62 '+rows.length*56)
  rails.setAttribute('preserveAspectRatio','none')
  for(const edge of graph.edges){
   const a=pos.get(edge.from),b=pos.get(edge.to)
   if(a===undefined||b===undefined)continue
   const start=a*56+28+Math.sign(b-a)*4,end=b*56+28-Math.sign(b-a)*4
   const reach=Math.min(56,15+Math.abs(a-b)*6)+(edge.kind==='body'?4:0)
   const arc=svg('path')
   arc.setAttribute('class',edge.kind)
   arc.setAttribute('d','M55 '+start+' C'+(55-reach)+' '+start+' '+(55-reach)+' '+end+' 53 '+end+' m-5 -4 l5 4 -5 4')
   rails.append(arc);paths.push({arc,edge})
  }
  function select(row){
   const prior=controls.get(selectedId)
   if(prior){prior.removeAttribute('aria-current');prior.tabIndex=-1}
   selectedId=row.id
   controls.get(row.id).tabIndex=0
   controls.get(row.id).setAttribute('aria-current','true')
   for(const {arc,edge} of paths)arc.classList.toggle('related',edge.from===row.id||edge.to===row.id)
   showDetails(row)
  }
  for(const row of rows){
   const b=make('button','','mapNode')
   b.type='button'
   const label=make('span','','mapLabel')
   label.append(title(row))
   if(row.tag||row.subject){
    const tag=make('small',row.tag||row.subject)
    tag.setAttribute('translate','no');label.append(tag)
   }
   const n=row.incoming.length+row.outgoing.length
   const degree=make('small',String(n),'mapDegree')
   degree.setAttribute('aria-hidden','true')
   const summary=make('span','','mapDirections')
   summary.append(make('span','이 글로 들어오는 연결'),' '+row.incoming.length+' ',
    make('span','이 글에서 나가는 연결'),' '+row.outgoing.length)
   b.append(label,degree,summary)
   b.tabIndex=-1
   b.classList.toggle('isolated',!n)
   b.onfocus=()=>select(row)
   b.onmouseenter=()=>{if(!details.contains(document.activeElement)&&!body.contains(document.activeElement))select(row)}
   b.onclick=e=>open(row,e)
   b.onkeydown=e=>{
    if(!['ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault()
    const next=rows[pos.get(row.id)+(e.key==='ArrowDown'?1:-1)]
    if(next)controls.get(next.id).focus()
    else if(e.key==='ArrowUp')input.focus()
   }
   controls.set(row.id,b);body.append(b)
  }
  body.append(rails);list.append(body)
  select(pos.has(selectedId)?graph.nodes.get(selectedId):rows[0])
  controls.get(selectedId).scrollIntoView({block:'nearest'})
 }
 function choose(value){
  mode=value
  for(const button of filters.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.map===mode))
  paint()
 }
 for(const b of filters.querySelectorAll('button'))b.onclick=()=>choose(b.dataset.map)
 input.oninput=paint
 input.onkeydown=e=>{
  if(e.isComposing||e.keyCode===229||!['ArrowDown','Enter'].includes(e.key))return
  e.preventDefault()
  const first=list.querySelector('.mapNode')
  if(!first||e.repeat)return
  if(e.key==='Enter')first.click()
  else first.focus()
 }
 function clear(){
  loading=graph=null
  list.replaceChildren();details.replaceChildren();count.textContent=''
 }
 async function refresh(){
  if(!dialog.open)return
  clear()
  const ticket=loading={}
  list.textContent='글 연결을 불러오는 중…'
  try{
   const rows=await api('postMap')
   if(!dialog.open||loading!==ticket)return
   let visible=rows
   if(current&&dirty){
    const isOpen=el('visibility').value==='public'&&libraryIndexable(current)
    visible=mapWithLocal(rows,isOpen?{...current,...searchCurrent(),...postEditor.values(),
     title:el('title').value,tag:el('tag').value,subject:el('subject').value}:{key:current.key,secret:true})
   }
   graph=linkedPosts(visible)
   paint()
  }catch{
   if(ticket===loading&&dialog.open)list.textContent='글 연결을 확인하지 못했어요. 잠시 후 다시 시도하세요.'
  }
 }
 el('openMap').onclick=()=>{
  if(working||publishing||loginBusy||closing||document.querySelector('dialog[open]'))return
  hideMenus()
  selectedId=current?.postId
  input.value='';choose('all')
  dialog.showModal();input.focus()
  return refresh()
 }
 el('mapClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  clear();input.value='';selectedId=null
  if(!el('rail').closest('[inert]')&&document.activeElement===document.body)el('libraryButton').focus({preventScroll:true})
 }
 return {refresh}
}
