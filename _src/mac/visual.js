import {qxMathTail,qxSelectedMath} from './auto-math.js'
import {render} from '../render.mjs'
import {richFonts,richText,richWords,richContrast} from '../assets/rich.mjs'
import {hydrate} from '../assets/labs.js'
import {openInsert,qxChartFromGrid} from './insert.js'
import {checkRichManuscript} from './writing.mjs'
import {citationToken} from './citations.js'

// The editable DOM is a view. Only structured text, constrained formatting
// and explicit widgets are saved. Never save HTML, a live demo or form state.
export function createVisual({paper,bar,notify,onChange,onFiles,allowLocalMedia=false,autoMath=()=>true,describeLink}){
 const $=s=>bar.querySelector(s), make=(name,cls)=>{const e=document.createElement(name);if(cls)e.className=cls;return e}
 const atom='[data-qx-node]',block='p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th,figcaption,div'
 const fileData=/^data:image\/(?:png|webp|jpeg|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i
 const localImage=/^\.\/media\/p\d+-\d+\.webp$/
 const accepted=new Set('p div h1 h2 h3 h4 h5 h6 strong em u s b i del span sup sub blockquote pre code a ol ul li hr br table caption thead tbody tfoot small tr td th mark figure figcaption aside img'.split(' '))
 const styles=['fontFamily','fontSize','fontWeight','fontStyle','color','backgroundColor','textAlign','lineHeight','textDecoration','marginLeft','whiteSpace']
 const families=new Map(richFonts.map(name=>[name.toLowerCase(),name]))
 const linkChildrenOnDisk=new WeakMap()
 const linkOK=s=>!/["'<>\\\s]/.test(s)&&/^(?:https?:\/\/|mailto:|#|\.?\/(?!\/)|[a-z0-9][a-z0-9-]*\.html(?=[?#]|$))/i.test(s||'')
 let assets={},files=new Map(),range=null,chosen=null,cell=null,busy=false,composing=false,modified=false
 let back=[],forward=[],groupEnd=0,lastInput='',cached=null,slot=null
 const nodeOf=n=>n?.nodeType===1?n:n?.parentElement
 const within=n=>n&&paper.contains(n)
 const styleFor=element=>{
  const s={}
  for(const k of styles){
   let v=element.style[k]
   if(!v)continue
   if(k==='fontFamily')v=families.get(v.split(',')[0].replace(/["']/g,'').trim().toLowerCase())
   if(k==='fontSize'){
    if(v.endsWith('pt'))v=Math.round(parseFloat(v)*4/3)+'px'
    if(!/^\d+(\.\d+)?px$/.test(v))continue
    v=Math.min(96,Math.max(8,Math.round(parseFloat(v))))+'px'
   }
   if(k==='marginLeft'){
    if(!v.endsWith('px'))continue
    v=Math.min(320,Math.max(0,Math.round(parseFloat(v))))+'px'
   }
   if(k==='lineHeight'&&!(Number(v)>=.8&&Number(v)<=4))continue
   if(k==='textAlign'&&!['left','right','center','justify'].includes(v))continue
   if(k==='fontStyle'&&!['normal','italic'].includes(v))continue
   if(k==='fontWeight'&&!/^(normal|bold|[1-9]00)$/.test(v))continue
   if(k==='whiteSpace'&&!['pre','pre-wrap'].includes(v))continue
   if(k==='textDecoration')v=['underline','line-through'].filter(t=>v.includes(t)).join(' ')
   if(k.endsWith('olor')&&(!/^rgba?\([\d., %]+\)$|^#[0-9a-f]{3,8}$/i.test(v)||v==='rgba(0, 0, 0, 0)'))continue
   if(v)s[k]=v
  }
  if(element.tagName==='FONT'){
   const face=families.get(element.face?.toLowerCase())
   if(face)s.fontFamily=face
   if(/^#[0-9a-fA-F]{6}$/.test(element.color))s.color=element.color
   if(element.size)s.fontSize=([0,10,13,16,18,24,32,48][element.size]||16)+'px'
  }
  return s
 }
 const stash=src=>{
  if(!fileData.test(src))return src
  const key='attachment:'+Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('')
  files.set(key,src);return key
 }
 function picture(img,expand){
  const ref=img.dataset.qxSrc||img.dataset.private||img.getAttribute('src')||''
  const width=Number(img.dataset.width)
  return {tag:'img',src:expand&&files.has(ref)?files.get(ref):ref,alt:img.alt||'',...(width>0&&width<=100?{width}:{})}
 }
 function readNodes(root,expand=false,pasted=false,depth=0){
  if(depth>56)throw Error('중첩된 서식이 너무 많아요. 텍스트만 붙여넣어 주세요.')
  const out=[]
  for(const e of root.childNodes){
   if(e.nodeType===3){
    const str=e.data.replaceAll('\u200b','')
    if(str&&!(str.trim()===''&&/^(table|tbody|thead|tr|ul|ol)$/i.test(root.tagName)))out.push(str)
    continue
   }
   if(e.nodeType!==1)continue
   if(!pasted&&e.hasAttribute('data-qx-node')){out.push(JSON.parse(e.dataset.qxNode));continue}
   if(e.matches('script,style,template,iframe,object,svg,link,meta,input,button,textarea,select,noscript,form,canvas,video,audio'))continue
   let tag=e.tagName.toLowerCase()
   if(tag==='img'){
    const img=pasted?{tag,alt:e.alt||'',src:e.getAttribute('src')||''}:picture(e,expand)
    if(fileData.test(img.src))out.push({...img,src:pasted?stash(img.src):img.src})
    else if(!pasted&&(localImage.test(img.src)||files.has(img.src)||/^https?:\/\/[^\s\"'<>\\]+$/i.test(img.src)))out.push(img)
    else if(pasted){if(img.alt)out.push(img.alt)}
    else throw Error('외부 이미지가 있어요. 이미지 파일을 직접 첨부한 뒤 저장하세요.')
    continue
   }
   if(tag==='strike')tag='s'
   if(tag==='font')tag='span'
   const children=linkChildrenOnDisk.get(e)??readNodes(e,expand,pasted,depth+1)
   if(!accepted.has(tag)){out.push(...children);continue}
   if(e.classList.contains('scroll')&&e.firstElementChild?.matches('table')){out.push(...children);continue}
   const obj={tag},style=styleFor(e)
   if(tag==='a'){
    const url=e.getAttribute('href')
    if(!linkOK(url)){out.push(...children);continue}
    obj.href=url
   }
   if(!pasted&&/^(?:s|eq-)[1-9][0-9]{0,5}$/.test(e.id))obj.id=e.id
   if(!pasted&&tag==='pre'&&e.dataset.language)obj.language=e.dataset.language
   if(tag==='ol'&&e.hasAttribute('start'))obj.start=e.start
   if(tag==='td'||tag==='th'){
    if(e.colSpan>1)obj.colspan=Math.min(e.colSpan,64)
    if(e.rowSpan>1)obj.rowspan=Math.min(e.rowSpan,100)
   }
   if(!pasted){
    for(const cls of ['callout','callout-label','term','inset','kw','comment','str'])if(e.classList.contains(cls))obj.className=cls
    if(obj.className==='callout'&&e.dataset.tone)obj.tone=e.dataset.tone
   }
   if(Object.keys(style).length)obj.style=style
   if(tag==='span'&&!obj.id&&!obj.style&&!obj.className){out.push(...children);continue}
   if(!['br','hr'].includes(tag))obj.children=children
   out.push(obj)
  }
  return out
 }
 const encoded=(nodes)=>JSON.stringify({v:1,children:nodes})
 const body=()=>cached??(cached=encoded(readNodes(paper)))
 function expanded(){
  if(!files.size)return body()
  return encoded(readNodes(paper,true))
 }
 function prepare(root){
  root.querySelectorAll('pre>button.copy,pre>small').forEach(e=>e.remove())
  // A Markdown checkbox is otherwise removed by the rich input sanitizer.
  // Keep the state as editable text and the column alignment as safe CSS.
  for(const box of root.querySelectorAll('li input[type=checkbox][disabled]'))box.replaceWith(box.checked?'☑':'☐')
  for(const cell of root.querySelectorAll('th[align],td[align]')){
   if(/^(left|center|right)$/.test(cell.align))cell.style.textAlign=cell.align
  }
  // Keep generated labels out of history, dirty checks and the saved source.
  if(describeLink)for(const link of root.querySelectorAll('a[href^="#qx-"]')){
   linkChildrenOnDisk.set(link,readNodes(link))
   link.contentEditable='false'
   describeLink(link)
  }
  for(const img of root.querySelectorAll('img[data-private]')){
   const ref=stash(img.dataset.private)
   img.dataset.qxSrc=ref;delete img.dataset.private
   const src=files.get(ref)||(Object.hasOwn(assets,ref)?'data:image/webp;base64,'+assets[ref]:'')
   if(src)img.src=src
   else if(allowLocalMedia&&localImage.test(ref))img.src=ref
   else{img.classList.add('missing');img.title='이미지를 직접 첨부하세요.'}
   img.loading='lazy';img.draggable=false
  }
  for(const node of root.querySelectorAll(atom)){
   node.contentEditable='false'
   node.title='두 번 클릭하여 수정'
   if(node.matches('.lab')||node.querySelector('.lab'))node.classList.add('qx-lab')
  }
  for(const td of root.querySelectorAll('td:empty,th:empty,p:empty'))td.append(make('br'))
  hydrate(root)
 }
 function paint(text,format){
  if(format==='text'){
   const wrap=make('div')
   wrap.innerHTML=render(text,true,'text',true).html
   paper.replaceChildren()
   const line=()=>{const p=make('p');paper.append(p);return p}
   let p=line()
   for(const entry of Array.from(wrap.firstChild.childNodes)){
    if(entry.nodeType===1){p.append(entry);continue}
    entry.data.split('\n').forEach((str,i)=>{if(i)p=line();if(str)p.append(str)})
   }
  }else paper.innerHTML=render(text,true,format,true).html
  // Indentation between block nodes in previously rendered Markdown isn't content.
  for(const e of Array.from(paper.childNodes))if(e.nodeType===3&&!e.data.trim())e.remove()
  if(paper.childNodes.length===1&&paper.firstElementChild?.hasAttribute('data-qx-document'))paper.replaceChildren(...paper.firstElementChild.childNodes)
  if(!paper.firstChild)paper.innerHTML='<p><br></p>'
  if(paper.lastElementChild?.matches('table,hr,[contenteditable=false]'))paper.insertAdjacentHTML('beforeend','<p><br></p>')
  prepare(paper)
  cached=null;recentMath=null;clearItem();range=null
  size.value='17';showFont('system-ui');paragraph.value='p'
  syncTools()
 }
 function load(text,format='markdown',media={}){
  assets=media||{};files.clear();back=[];forward=[];groupEnd=0;modified=false
  paint(text,format)
  paper.scrollTop=0
  context.hidden=true;slot=body()
 }
 const liveRange=()=>{
  const sel=window.getSelection()
  if(!sel?.rangeCount)return null
  const r=sel.getRangeAt(0)
  return within(r.commonAncestorContainer)?r:null
 }
 function remember(){
  if(liveRange())range=liveRange().cloneRange()
 }
 function select(r,scroll=false){
  range=r.cloneRange()
  const sel=window.getSelection()
  sel.removeAllRanges();sel.addRange(r)
  if(scroll)nodeOf(r.startContainer)?.scrollIntoView?.({block:'nearest'})
 }
 function place(node,atEnd=false,scroll=true){
  if(!node)return
  const r=document.createRange()
  r.selectNodeContents(node);r.collapse(!atEnd);select(r,scroll)
 }
 function focus(end=false){
  const saved=range
  paper.focus({preventScroll:true})
  if(saved&&within(saved.commonAncestorContainer))select(saved)
  else place((end?paper.lastElementChild:paper.firstElementChild)||paper,end,false)
 }
 function point(){
  const r=liveRange()||range
  if(!r||!within(r.startContainer))return null
  let n=r.startContainer
  const path=[]
  while(n!==paper){path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes,n));n=n.parentNode}
  return {path,offset:r.startOffset}
 }
 function snapshot(){return {body:body(),point:point(),scroll:paper.scrollTop}}
 function mark(typing=''){
  if(busy||composing)return
  if(!typing||Date.now()>groupEnd||typing!==lastInput){
   const snap=snapshot()
   if(back.at(-1)?.body!==snap.body)back.push(snap)
   if(back.length>65||back.length>1&&back.reduce((n,x)=>n+x.body.length,0)>8000000)back.shift()
  }
  lastInput=typing;groupEnd=typing?Date.now()+550:0;forward=[]
 }
 function touched(){
  cached=null;modified=true;remember();syncTools();onChange()
 }
 function undo(redo=false){
  const from=redo?forward:back,to=redo?back:forward
  const snap=from.pop()
  if(!snap)return
  to.push(snapshot());groupEnd=0;paint(snap.body,'rich')
  paper.focus({preventScroll:true})
  let n=paper
  for(const index of snap.point?.path||[])n=n.childNodes[index]||n
  const r=document.createRange();r.setStart(n,Math.min(snap.point?.offset||0,n.nodeType===3?n.length:n.childNodes.length))
  r.collapse(true);select(r);paper.scrollTop=snap.scroll;touched()
 }
 function edit(fn){
  focus();mark();busy=true
  try{fn()}catch(e){notify(e.message||'이 위치에는 넣을 수 없어요.')}
  finally{busy=false;touched()}
 }
 function textNodes(){
  const walk=document.createTreeWalker(paper,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest(atom+',button,style,svg,a[contenteditable=false]')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT})
  const items=[]
  while(walk.nextNode())items.push(walk.currentNode)
  return items
 }
 function selectionStyle(name,value){
  const r=liveRange()
  if(!r)return
  const nodes=textNodes().filter(n=>r.intersectsNode(n)&&n.length)
  const styled=()=>{
   const span=make('span');span.style[name]=value
   if(name==='backgroundColor')span.style.color=richContrast(value)||''
   return span
  }
  if(r.collapsed){
   const span=styled();span.textContent='\u200b'
   r.insertNode(span);place(span.firstChild,true,false);return
  }
  let first,last
  for(let [n,a,b] of nodes.map(n=>[n,n===r.startContainer?r.startOffset:0,n===r.endContainer?r.endOffset:n.length])){
   if(a>=b)continue
   if(b<n.length)n.splitText(b)
   if(a)n=n.splitText(a)
   const span=styled()
   n.before(span);span.append(n);first=first||n;last=n
  }
  if(first){
   const next=document.createRange()
   next.setStart(first,0);next.setEnd(last,last.length);select(next)
  }
 }
 function paragraphs(){
  const r=liveRange()
  if(!r)return []
  const p=nodeOf(r.startContainer)?.closest(block)
  if(r.collapsed&&p&&p!==paper&&within(p))return [p]
  const many=[...new Set(textNodes().filter(n=>r.intersectsNode(n)).map(n=>n.parentElement.closest(block)).filter(n=>within(n)&&n!==paper))]
  if(many.length)return many
  return p&&within(p)&&p!==paper?[p]:[]
 }
 function native(cmd,value){
  document.execCommand('styleWithCSS',false,false)
  document.execCommand(cmd,false,value)
 }
 function format(cmd,value){
  if(cmd==='undo'||cmd==='redo'){undo(cmd==='redo');return}
  edit(()=>{
   if(['fontFamily','fontSize','color','backgroundColor'].includes(cmd))selectionStyle(cmd,value)
   else if(['textAlign','lineHeight','marginLeft'].includes(cmd)){
    const items=paragraphs()
    if(!items.length)native('formatBlock','p')
    for(const p of items.length?items:paragraphs())p.style[cmd]=cmd==='marginLeft'?Math.min(320,Math.max(0,(parseFloat(p.style.marginLeft)||0)+value))+'px':value
   }else if(cmd==='unlink')native('unlink')
   else if(cmd==='clear'){
    native('removeFormat')
    for(const p of paragraphs())p.removeAttribute('style')
   }else native(cmd,value)
  })
 }

 function fragment(nodes){
  const parent=make('div')
  parent.innerHTML=render(encoded(nodes),true,'rich',true).html
  prepare(parent)
  const frag=document.createDocumentFragment()
  frag.append(...parent.childNodes)
  return frag
 }
 function insertAt(nodes,replacing=null){
  const frag=fragment(nodes),first=frag.firstChild,last=frag.lastChild
  if(!first)return
  let r=liveRange()||range
  const widget=nodeOf(r?.startContainer)?.closest(atom)
  if(widget&&within(widget)){r=document.createRange();r.setStartAfter(widget);r.collapse(true)}
  if(replacing&&within(replacing)){
   replacing.replaceWith(frag)
  }else if(!r)paper.append(frag)
  else{
   const large=[...frag.children].some(e=>e.matches('div,table,hr,pre,figure,p,h1,h2,h3,h4,h5,h6,blockquote,ul,ol'))
   r.deleteContents()
   const parent=nodeOf(r.startContainer)?.closest('p,h1,h2,h3,h4,h5,h6,pre,div')
   if(large&&parent&&parent!==paper&&within(parent)&&parent.contains(r.startContainer)&&!parent.querySelector('table')){
    const tail=document.createRange()
    tail.setStart(r.startContainer,r.startOffset);tail.setEnd(parent,parent.childNodes.length)
    const rest=make('p');rest.append(tail.extractContents())
    if(!rest.textContent&&!rest.querySelector('img,br,[data-qx-node]'))rest.replaceChildren(make('br'))
    parent.after(frag,rest)
    if(!parent.textContent.trim()&&!parent.querySelector('img,[data-qx-node]'))parent.remove()
   }else r.insertNode(frag)
  }
  if(first.nodeType===1&&first.matches('table')){
   const td=first.querySelector('td,th');place(td);selectCell(td)
  }else if(last.nodeType===1&&last.matches('p,div,hr,pre,table,figure,ul,ol,blockquote')){
   if(!last.nextSibling||last.nextSibling.contentEditable==='false'||last.nextSibling.nodeType===3&&!last.nextSibling.textContent.trim())last.insertAdjacentHTML('afterend','<p><br></p>')
   place(last.nextSibling)
  }else{
   const after=document.createRange();after.setStartAfter(last);after.collapse(true)
   if(!last.nextSibling&&last.parentNode!==paper)last.after(make('br'))
   select(after,true)
  }
 }
 function insert(nodes){clearItem();edit(()=>insertAt(nodes))}
 function insertCitation({marker,heading,entry,url}){
  const saved=(liveRange()||range)?.cloneRange()
  if(saved&&within(saved.endContainer)){
   const parent=nodeOf(saved.endContainer)
   if(parent.closest('pre,code'))throw Error('코드 밖에 커서를 놓고 인용하세요.')
   const link=parent.closest('a,[contenteditable=false]')
   if(link&&within(link))saved.setEndAfter(link)
   saved.collapse(false)
  }
  clearItem()
  // A marker and its bibliographic entry are one undoable edit. Inserting
  // after a selection never replaces the text the author just selected.
  edit(()=>{
   if(saved&&within(saved.endContainer))select(saved)
   const end=saved?.endContainer
   insertAt([end?.nodeType===3?citationToken(end.data,saved.endOffset,marker):' '+marker])
   if(heading){
    const h=make('h2')
    h.textContent=heading;paper.append(h)
   }
   if(entry){
    const p=make('p')
    p.textContent=entry
    if(url){
     const a=make('a');a.href=url;a.textContent=url
     p.append(' ',a)
    }
    paper.append(p)
   }
  })
 }
 function insertImages(urls){
  const images=urls.map(src=>({tag:'p',children:[{tag:'img',src:stash(src),alt:'이미지',width:100}]}))
  insert(images)
 }
 function linkChildren(bookmark,label){
  if(!bookmark||bookmark.collapsed||!within(bookmark.startContainer))return null
  const clone=bookmark.cloneContents()
  if(clone.querySelector('table,hr,div,p,blockquote,pre,h1,h2,h3,h4,h5,h6,li,img,a,[data-qx-node]')){
   throw Error('같은 문단 안에서 링크를 걸 글자만 선택하세요.')
  }
  if(label===bookmark.toString().trim())return readNodes(clone)
  return null
 }
 function dialog(kind,existing,replace){
  remember()
  const bookmark=range?.cloneRange()
  if(kind==='math'&&!existing&&bookmark&&!bookmark.collapsed){
   const content=bookmark.cloneContents()
   if(content.querySelector('table,hr,div,p,blockquote,pre,h1,h2,h3,h4,h5,h6,li,img,br,[data-qx-node]')){
    notify('수식으로 바꿀 한 줄의 텍스트만 선택하세요.');return
   }
   existing=qxSelectedMath(bookmark.toString())
   if(!existing){notify('수식으로 바꿀 텍스트를 2,048자 이내로 선택하세요.');return}
  }
  if(kind==='link'&&!existing){
   const a=nodeOf(range?.startContainer)?.closest('a')
   if(within(a)){existing={tag:'a',href:a.getAttribute('href'),children:[a.textContent]};replace=a}
   else{
    try{linkChildren(bookmark,'')}catch(error){notify(error.message);return}
    existing={label:range?.toString()||'',href:''}
   }
  }
  if(kind==='image'&&!existing){onFiles();return}
  if(kind==='image'&&replace){
   existing.fits=node=>{
    const bytes=s=>new TextEncoder().encode(s).length
    const img={...node,src:files.get(node.src)||node.src}
    return bytes(expanded())-bytes(JSON.stringify(picture(replace,true)))+bytes(JSON.stringify(img))<=24000000
   }
  }
  openInsert(kind,existing||null,node=>{
   if(bookmark&&within(bookmark.startContainer))range=bookmark
   if(node.tag==='a'){
    if(replace?.matches('a')&&node.children[0]===replace.textContent)node.children=readNodes(replace)
    else if(!replace)node.children=linkChildren(bookmark,node.children[0])||node.children
   }
   if(node.tag==='img'&&fileData.test(node.src))node.src=stash(node.src)
   clearItem()
   edit(()=>insertAt([node],replace))
  })
 }
 function editItem(){
  if(!chosen)return
  const item=chosen
  if(item.matches('img'))return dialog('image',{...picture(item,false),previewSrc:item.getAttribute('src')||''},item)
  if(item.matches('a'))return dialog('link',{tag:'a',href:item.getAttribute('href'),children:[item.textContent]},item)
  const node=JSON.parse(item.dataset.qxNode)
  dialog(node.tag,node,item)
 }
 function clearItem(){
  chosen?.classList.remove('qx-selected');chosen=null;cell=null
  context.hidden=true
  if(context.parentElement!==bar)bar.append(context)
 }
 function selectItem(item){
  clearItem();chosen=item
  item.classList.add('qx-selected')
  const label=item.matches('img')?'이미지':item.matches('a')?'링크':({demo:'데모',chart:'그래프',math:'수식'})[JSON.parse(item.dataset.qxNode).tag]
  context.replaceChildren()
  context.append(note(label),button('수정',editItem),button('삭제',()=>edit(()=>{
   const r=document.createRange();r.setStartBefore(item);r.collapse(true);item.remove()
   if(!paper.firstChild)paper.innerHTML='<p><br></p>'
   clearItem();select(r)
  })))
  if(item.matches('img'))for(const n of [25,50,75,100])context.append(button(n+'%',()=>edit(()=>{item.dataset.width=n;item.style.width=n+'%'})))
  if(item.matches('a'))context.append(button('링크 해제',()=>edit(()=>{item.replaceWith(...item.childNodes);clearItem()})))
  // A new toolbar row would move small formulas out from under the second click.
  if(item.matches('.qx-math'))layout.append(context)
  context.hidden=false
 }
 function selectCell(td){
  if(!within(td)||cell===td)return
  clearItem();cell=td
  context.replaceChildren(note('표 편집'))
  for(const [label,cmd] of [['＋ 행','row'],['＋ 열','col'],['행 삭제','removeRow'],['열 삭제','removeCol'],['머리글 전환','head'],['표 삭제','remove']])context.append(button(label,()=>tableCommand(cmd,td)))
  context.append(button('그래프 만들기',()=>graphTable(td.closest('table'))))
  context.hidden=false
 }
 function graphTable(table){
  if(!within(table))return
  const rows=Array.from(table.rows,r=>Array.from(r.cells,c=>c.textContent.trim()))
  if(rows.length<2||rows[0].length<2||rows[0].length>9||rows.some(r=>r.length!==rows[0].length)||table.querySelector('[rowspan],[colspan]')){
   notify('머리글과 데이터가 있는 2~9열 표를 선택하세요.');return
  }
  let initial
  try{initial=qxChartFromGrid('line','',rows,[])}
  catch{notify('첫 행은 계열 이름, 첫 열은 가로축, 나머지 칸은 숫자로 채워 주세요.');return}
  openInsert('chart',{...initial,new:true},node=>{
   if(!within(table))return
   clearItem()
   edit(()=>{
    const r=document.createRange();r.setStartAfter(table);r.collapse(true);select(r)
    insertAt([node])
   })
  })
 }
 function tableCommand(cmd,td=cell,tab=false){
  if(!within(td))return
  const table=td.closest('table'),row=td.closest('tr'),x=td.cellIndex,y=row.rowIndex
  if(cmd!=='remove'&&table.querySelector('[rowspan],[colspan]')){notify('병합된 셀이 있는 표는 셀 내용을 직접 수정해 주세요.');return}
  const blank=(tag='td')=>{const el=make(tag);el.append(make('br'));return el}
  edit(()=>{
   clearItem()
   if(cmd==='remove'){
    const p=make('p');p.append(make('br'));table.replaceWith(p);place(p);return
   }
   if(cmd==='row'){
    if(table.rows.length>=200)return notify('한 표에 200행까지 넣을 수 있어요.')
    const tr=make('tr')
    for(const c of row.cells)tr.append(blank())
    if(row.parentElement.tagName==='THEAD'){
     const body=table.tBodies[0]||table.createTBody()
     body.prepend(tr)
    }else row.after(tr)
   }
   if(cmd==='col'){
    if(row.cells.length>=32)return notify('한 표에 32열까지 넣을 수 있어요.')
    for(const r of table.rows)if(r.cells[x])r.cells[x].after(blank(r.cells[x].localName))
   }
   if(cmd==='removeRow'&&table.rows.length>1)row.remove()
   if(cmd==='removeCol'&&row.cells.length>1)for(const r of table.rows)r.cells[x]?.remove()
   if(cmd==='head'){
    const name=row.cells[0]?.localName==='th'?'td':'th'
    for(const c of [...row.cells]){const n=make(name);n.append(...c.childNodes);n.style.cssText=c.style.cssText;c.replaceWith(n)}
   }
   const cells=table.rows[Math.min(table.rows.length-1,y+Number(cmd==='row'))]?.cells
   const target=cells?.[tab?0:Math.min(cells.length-1,x+Number(cmd==='col'))]
   if(target){selectCell(target);place(target)}
  })
 }
 const richClip='application/x-qxxiit-document'
 function copySelection(ev){
  const selected=liveRange()
  if(!selected||selected.collapsed||!ev.clipboardData||nodeOf(ev.target)?.closest(atom))return
  try{
   const clip={v:1,children:readNodes(selected.cloneContents(),true)}
   // Resolve photos only from this exact selection before copying to another draft.
   checkRichManuscript(clip,{localImage:node=>{
    if(!Object.hasOwn(assets,node.src))throw Error()
    node.src='data:image/webp;base64,'+assets[node.src]
   }})
   const data=JSON.stringify(clip)
   if(!clip.children.length||data.length>24000000)return
   const markup=render(data,false,'rich').html
   ev.clipboardData.setData('text/plain',clip.children.map(richWords).join('').replace(/\n{3,}/g,'\n\n').trim()||selected.toString())
   ev.clipboardData.setData('text/html',markup)
   ev.clipboardData.setData(richClip,data)
   ev.preventDefault()
   if(ev.type==='cut')edit(()=>{
    selected.deleteContents()
    if(!paper.firstChild)paper.innerHTML='<p><br></p>'
    select(selected)
   })
  }catch{ /* Preserve the system's native copy for unsupported fragments. */ }
 }
 paper.addEventListener('copy',copySelection)
 paper.addEventListener('cut',copySelection)
 function paste(ev){
  ev.preventDefault()
  const data=ev.clipboardData
  const plain=data.getData('text/plain'),html=data.getData('text/html'),clip=data.getData(richClip)
  if(clip&&clip.length<=24000000){
   try{
    const doc=checkRichManuscript(clip)
    if(doc.children.length){insert(doc.children);return}
   }catch{ /* Ignore foreign or malformed custom clipboard data. */ }
  }
  if(data.files?.length&&(!html||!plain.trim())){onFiles([...data.files]);return}
  if(!plain&&!html)return
  if(plain.length>24000000||html.length>32000000){notify('붙여넣기 분량이 너무 커요. 나눠서 붙여넣으세요.');return}
  try{
   const inCell=nodeOf(liveRange()?.startContainer)?.closest('td,th')
   if(inCell&&plain.includes('\t')){
    const rows=plain.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n').map(x=>x.split('\t'))
    const table=inCell.closest('table'),y=inCell.parentNode.rowIndex,x=inCell.cellIndex
    if(table.querySelector('[rowspan],[colspan]')){notify('병합된 셀이 있는 표는 한 칸씩 편집해 주세요.');return}
    if(rows.length>200){notify('한 표에 200행까지 붙여넣을 수 있어요.');return}
    const width=Math.max(...rows.map(row=>row.length))+x
    if(width>32||rows.length+y>200){notify('한 표에는 최대 200행, 32열을 붙여넣을 수 있어요.');return}
    edit(()=>{
     while(table.rows.length<y+rows.length)table.insertRow()
     for(const row of table.rows)while(row.cells.length<width)row.insertCell().append(make('br'))
     rows.forEach((r,i)=>r.forEach((v,j)=>{table.rows[i+y].cells[j+x].textContent=v}))
     place(inCell,true)
    });return
   }
   if(html){
    // Inert template, then allowlisted reconstruction. Never insert clipboard HTML.
    const tpl=document.createElement('template')
    tpl.innerHTML=html
    const photos=[...(data.files||[])].filter(f=>f.type.startsWith('image/'))
    const embedded=Array.from(tpl.content.querySelectorAll('img')).filter(n=>!fileData.test(n.getAttribute('src')||''))
    const clean=readNodes(tpl.content,false,true)
    if(photos.length&&embedded.length)notify('텍스트를 붙여넣었어요. 외부 사진은 이미지 파일로 따로 추가하세요.')
    if(clean.length&&clean.some(n=>typeof n==='string'?n.trim():true)){
     insert(clean);return
    }
   }
   if(plain&&linkOK(plain)&&!/\s/.test(plain)&&liveRange()?.toString()){
    const selected=liveRange()
    insert([{tag:'a',href:plain,children:linkChildren(selected,selected.toString().trim())||[selected.toString()]}]);return
   }
   if(plain)edit(()=>native('insertText',plain))
  }catch(e){notify('이 형식은 붙여넣을 수 없어요. 텍스트만 붙여넣어 주세요.')}
 }
 function find(term){
  if(!term)return []
  const hits=[],pattern=new RegExp(term.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&'),'giu')
  for(const node of textNodes())for(const m of node.data.matchAll(pattern)){
   const r=document.createRange();r.setStart(node,m.index);r.setEnd(node,m.index+m[0].length)
   hits.push(r)
   if(hits.length>=20000)return hits
  }
  return hits
 }
 function replace(hits,value){
  if(!hits.length||hits.length*value.length>24000000){notify('바꿀 내용을 확인하세요.');return}
  edit(()=>{
   for(const r of [...hits].reverse()){
    r.deleteContents();r.insertNode(document.createTextNode(value));r.collapse(false)
   }
   select(hits[0],true)
  })
 }
 paper.addEventListener('compositionstart',()=>{mark();composing=true;paper.removeAttribute('data-empty')})
 paper.addEventListener('compositionend',()=>{composing=false;touched()})
 paper.addEventListener('beforeinput',e=>{
  if(busy||composing)return
  if(chosen?.matches('.qx-math'))clearItem()
  if(/^history(Undo|Redo)$/.test(e.inputType)){e.preventDefault();undo(e.inputType==='historyRedo');return}
  if(e.inputType==='insertFromDrop'){e.preventDefault();return}
  mark(['insertText','deleteContentBackward','deleteContentForward'].includes(e.inputType)?e.inputType:'')
 })
 paper.addEventListener('input',e=>{
  if(busy||composing||nodeOf(e.target)?.closest(atom))return
  touched()
 })
 paper.addEventListener('paste',paste)
 paper.addEventListener('dragstart',e=>e.preventDefault())
 paper.addEventListener('drop',e=>{if(!e.dataTransfer.files.length)e.preventDefault()})
 paper.addEventListener('click',e=>{
  recentMath=null
  const n=nodeOf(e.target)
  if(n.closest('a'))e.preventDefault()
  if(n.closest('button,input,select,textarea'))return
  const item=n.closest(atom+',img,a')
  if(within(item)){selectItem(item);return}
  const td=n.closest('td,th')
  if(td){selectCell(td);return}
  clearItem()
 })
 paper.addEventListener('dblclick',e=>{
  const target=nodeOf(e.target)
  if(target.closest('button,input,select,textarea'))return
  const item=target.closest(atom+',img,a')
  if(item&&within(item)){selectItem(item);editItem()}
 })
 // Only inspect adjacent plain text with the same styling. Never walk into
 // another paragraph, a code span, a link, or a previously saved widget.
 let recentMath=null
 function typeMath(e,td){
  if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||!autoMath()||
     ![' ','Tab','Backspace'].includes(e.key)||td&&e.key==='Tab')return
  const caret=liveRange()
  if(!caret?.collapsed||nodeOf(caret.startContainer)?.closest('pre,code,a,[contenteditable=false],.qx-atom'))return
  const anchor=caret.startContainer,isText=anchor.nodeType===3
  if(isText&&/[A-Za-z0-9_\\]/.test(anchor.data[caret.startOffset]||''))return
  let n=isText?anchor:anchor.childNodes[caret.startOffset-1]
  let available=isText?caret.startOffset:n?.length||0
  let before=''
  const pieces=[]
  while(n?.nodeType===3&&before.length<2048){
   const low=Math.max(0,available-(2048-before.length))
   pieces.push({n,available,low})
   before=n.data.slice(low,available)+before
   if(low>0){n=null;break}
   n=n.previousSibling;available=n?.length||0
  }
  const prev=n&&recentMath?.node===n?recentMath:null
  const restore=e.key==='Backspace'
  if(restore&&(!prev||before!==prev.extra))return
  const match=restore?null:qxMathTail(before,prev&&!prev.punctuation?prev.tex:'')
  if(!restore&&!match)return
  const target=caret.cloneRange()
  if(restore||match.join)target.setStartBefore(prev.node)
  else{
   let length=before.length-match.start
   for(const part of pieces){
    if(length<=part.available-part.low){target.setStart(part.n,part.available-length);break}
    length-=part.available-part.low
   }
   if(target.collapsed)return
  }
  const source=restore?prev.source:match.join?prev.tex+before:before.slice(match.start)
  const extra=restore?'':match.punctuation+(e.key===' '?' ':'')
  // Render before touching the document, and keep one undo step per conversion.
  const widget=restore?null:fragment([{tag:'math',tex:match.tex,block:false}]).firstChild
  remember();clearItem();e.preventDefault()
  edit(()=>{
   target.deleteContents()
   const text=document.createTextNode(restore?source:extra)
   if(restore)target.insertNode(text)
   else{
    target.insertNode(widget)
    if(extra)widget.after(text)
   }
   const end=document.createRange()
   if(restore||extra)end.setStart(text,text.length)
   else end.setStartAfter(widget)
   end.collapse(true)
   // Normalize adjacent text so undo/redo offsets survive a serialize/reload.
   const parent=(widget||text).parentNode
   if(parent&&parent!==paper)parent.normalize()
   select(end,true)
   recentMath=restore?null:{node:widget,tex:match.tex,punctuation:match.punctuation,extra,source}
  })
  return true
 }
 paper.addEventListener('keydown',e=>{
  if(composing||e.isComposing||e.keyCode===229||nodeOf(e.target)?.closest(atom))return
  const td=nodeOf(liveRange()?.startContainer)?.closest('td,th')
  if(typeMath(e,td))return
  if(td&&e.key==='Tab'){
   e.preventDefault()
   const list=[...td.closest('table').querySelectorAll('th,td')]
   const next=list[list.indexOf(td)+(e.shiftKey?-1:1)]
   if(next){place(next);selectCell(next)}else if(!e.shiftKey)tableCommand('row',td,true)
   return
  }
  if(e.key==='Escape'&&!context.hidden){clearItem();return}
  if(!e.metaKey||e.ctrlKey)return
  const key=e.code?.replace(/^Key/,'').toLowerCase()
  if(e.altKey&&!e.shiftKey&&key==='t'&&window.webkit?.messageHandlers?.editor){
   e.preventDefault();e.stopPropagation()
   if(!e.repeat)openFonts()
   return
  }
  if(e.altKey)return
  const op=e.shiftKey?{z:'redo',m:'math',c:'code',x:'strikeThrough'}[key]:{b:'bold',i:'italic',u:'underline',z:'undo',y:'redo',k:'link'}[key]
  if(!op)return
  e.preventDefault();e.stopPropagation()
  if(['link','math','code'].includes(op))dialog(op)
  else format(op)
 })
 function note(text){const el=make('span','qx-note');el.textContent=text;return el}
 function button(text,fn,title=text){
  const el=make('button','qx-action');el.type='button';el.textContent=text
  el.title=title;el.setAttribute('aria-label',title.split('  ')[0])
  el.addEventListener('click',fn)
  return el
 }
 function menu(title,options,fn,cls){
  const select=make('select',cls)
  select.title=title;select.setAttribute('aria-label',title)
  for(const [value,label] of options)select.add(new Option(label,value))
  select.onchange=()=>fn(select.value)
  return select
 }
 function svg(d){return '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'}
 const first=make('div','qx-line'),second=make('div','qx-line qx-inserts'),context=make('div','qx-context')
 context.hidden=true
 bar.classList.add('qx-toolbar');paper.classList.add('qx-paper','prose')
 bar.setAttribute('role','toolbar');bar.setAttribute('aria-label','글자와 문단 서식')
 bar.replaceChildren(first,second,context)
 const group=parent=>{const row=make('div','qx-group');parent.append(row);return row}
 const fontLabel={'Apple SD Gothic Neo':'애플 고딕','AppleMyungjo':'애플 명조','Malgun Gothic':'맑은 고딕','Noto Sans KR':'본고딕','Noto Serif KR':'본명조','Nanum Gothic':'나눔고딕','Nanum Myeongjo':'나눔명조','sans-serif':'고딕','serif':'명조','monospace':'고정폭','system-ui':'기본 글꼴'}
 const undoRow=group(first)
 for(const [cmd,label,d]of [['undo','실행 취소  ⌘Z','M7 3 2 8l5 5 M3 8h9a5 5 0 1 1 0 10H9'],['redo','다시 실행  ⇧⌘Z','M13 3l5 5-5 5 M17 8H8a5 5 0 1 0 0 10h3']]){
  const b=button('',()=>format(cmd),label);b.innerHTML=svg(d);b.dataset.cmd=cmd;undoRow.append(b)
 }
 const type=group(first)
 const paragraph=menu('문단 스타일',[['p','본문'],['h2','제목 1'],['h3','제목 2'],['h4','제목 3'],['h5','제목 4'],['blockquote','인용문'],['pre','코드']],v=>format('formatBlock',v),'qx-para')
 // Native macOS option menus ignore per-row font styles. A top-layer
 // picker also avoids clipping inside the scrolling formatting toolbar.
 const font=button('',openFonts,'글꼴')
 font.classList.add('qx-face')
 font.setAttribute('aria-haspopup','dialog');font.setAttribute('aria-expanded','false')
 if(window.webkit?.messageHandlers?.editor)font.setAttribute('aria-keyshortcuts','Alt+Meta+T')
 function showFont(family){
  if(font.value===family)return
  font.value=family; font.textContent=fontLabel[family]||family
  font.style.fontFamily=family
  font.title='글꼴 · '+font.textContent+(font.hasAttribute('aria-keyshortcuts')?'  ⌥⌘T':'')
  font.setAttribute('aria-description',font.textContent)
 }
 showFont('system-ui')
 function openFonts(){
  if(composing||paper.hidden||document.querySelector('dialog[open]'))return
  remember()
  const saved=range?.cloneRange(),returnToButton=document.activeElement===font
  const sample=saved?.toString().slice(0,72).replaceAll('\u200b','').replace(/\s+/g,' ').trim()||'가나다 Aa 123'
  const panel=make('dialog','qx-font-picker'),search=make('input'),list=make('div','qx-font-list')
  const empty=make('div','qx-font-empty'),hint=make('div','qx-font-hint')
  panel.setAttribute('aria-label','글꼴 선택')
  search.type='search';search.placeholder='글꼴 이름 검색';search.autocomplete='off';search.spellcheck=false
  list.id=(bar.id||'qxToolbar')+'-fonts';list.setAttribute('role','listbox');list.setAttribute('aria-label','글꼴')
  search.setAttribute('role','combobox');search.setAttribute('aria-label','글꼴 이름 검색')
  search.setAttribute('aria-controls',list.id);search.setAttribute('aria-expanded','true')
  search.setAttribute('aria-autocomplete','list')
  empty.textContent='일치하는 글꼴이 없어요.';empty.setAttribute('role','status')
  hint.textContent='↑↓ 이동　↵ 적용　esc 닫기'
  panel.append(search,list,empty,hint)
  const normalize=s=>s.normalize().toLowerCase().replace(/[\s-]+/g,'')
  const missing=new Set((window.missingFaces||[]).map(i=>richFonts[i]))
  const faces=['system-ui',...richFonts.filter(f=>f!=='system-ui')]
  faces.sort((a,b)=>Number(missing.has(a))-Number(missing.has(b)))
  const options=faces.map((family,i)=>{
   const row=make('div','qx-font-row'),name=make('span'),example=make('span')
   name.textContent=fontLabel[family]||family
   example.textContent=sample;example.setAttribute('aria-hidden','true')
   row.id=list.id+'-'+i;row.title=family;row.setAttribute('role','option')
   row.setAttribute('aria-selected',String(family===font.value))
   row.style.fontFamily=family;row.append(name,example)
   if(missing.has(family)){
    row.title=family+' · 이 Mac에 없어 대체 글꼴로 표시합니다.'
    row.setAttribute('aria-description','미설치 · 대체 글꼴로 미리보기')
    const badge=make('small','qx-missing-face')
    badge.textContent='미설치';badge.setAttribute('aria-hidden','true');name.append(badge)
   }
   row.onmousedown=e=>e.preventDefault()
   row.onclick=()=>finish(family)
   list.append(row)
   return {family,row,key:normalize([name.textContent,family,window.editorTranslations?.[fontLabel[family]]].join(' '))}
  })
  let visible,active
  function highlight(item){
   active?.row.classList.remove('qx-active')
   active=item
   if(!active){search.removeAttribute('aria-activedescendant');return}
   active.row.classList.add('qx-active')
   search.setAttribute('aria-activedescendant',active.row.id)
   active.row.scrollIntoView({block:'nearest'})
  }
  function filter(){
   const query=normalize(search.value)
   visible=options.filter(({row,key})=>{row.hidden=!key.includes(query);return !row.hidden})
   empty.hidden=!!visible.length
   highlight((!query&&visible.find(f=>f.family===font.value))||visible[0])
  }
  function position(){
   const r=font.getBoundingClientRect(),width=panel.offsetWidth,height=panel.offsetHeight
   panel.style.left=Math.max(8,Math.min(r.left,window.innerWidth-width-8))+'px'
   panel.style.top=Math.max(8,Math.min(r.bottom+5,window.innerHeight-height-8))+'px'
  }
  function finish(family){
   if(!panel.open)return
   panel.close();panel.remove();window.removeEventListener('resize',position)
   font.setAttribute('aria-expanded','false')
   if(saved&&!within(saved.commonAncestorContainer))return
   range=saved
   if(family)format('fontFamily',family)
   else if(returnToButton)font.focus({preventScroll:true})
   else focus()
  }
  panel.oncancel=e=>{e.preventDefault();finish()}
  panel.onclick=e=>{
   if(e.target!==panel)return
   const r=panel.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)finish()
  }
  search.oninput=filter
  search.onkeydown=e=>{
   if(e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey)return
   if(!['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))return
   e.preventDefault();e.stopPropagation()
   if(e.key==='Escape')finish()
   else if(e.key==='Enter'){if(active&&!e.repeat)finish(active.family)}
   else if(visible.length)highlight(visible[(visible.indexOf(active)+(e.key==='ArrowDown'?1:-1)+visible.length)%visible.length])
  }
  font.setAttribute('aria-expanded','true');document.body.append(panel)
  panel.showModal();position();filter();search.focus({preventScroll:true})
  window.addEventListener('resize',position)
 }
 const size=menu('글자 크기 (px)',[8,9,10,11,12,13,14,15,16,17,18,19,20,22,24,26,28,30,32,36,40,42,48,54,60,64,72,80,96].map(n=>[n,n+'']),v=>format('fontSize',v+'px'),'qx-size')
 type.append(paragraph,font,size)
 const bits=group(first)
 for(const [cmd,label,name]of [['bold','B','굵게  ⌘B'],['italic','I','기울임  ⌘I'],['underline','U','밑줄  ⌘U'],['strikeThrough','S','취소선  ⇧⌘X'],['superscript','x²','위 첨자'],['subscript','x₂','아래 첨자']]){
  const b=button(label,()=>format(cmd),name);b.dataset.cmd=cmd;bits.append(b)
 }
 for(const [key,label,value]of [['color','글자색','#bd4734'],['backgroundColor','형광펜','#ffeb9b']]){
  const wrap=make('label','qx-color'),input=make('input')
  wrap.title=label;wrap.textContent=key==='color'?'A':'가'
  input.type='color';input.value=value;input.setAttribute('aria-label',label)
  input.onchange=()=>{wrap.style.setProperty('--paint',input.value);format(key,input.value)}
  wrap.style.setProperty('--paint',value);wrap.append(input);bits.append(wrap)
 }
 const clear=button('Tₓ',()=>format('clear'),'서식 지우기');bits.append(clear)
 const arrange=group(first)
 for(const [align,label,path] of [['left','왼쪽 정렬','M3 4h14M3 8h8M3 12h14M3 16h10'],['center','가운데 정렬','M3 4h14M6 8h8M3 12h14M5 16h10'],['right','오른쪽 정렬','M3 4h14M9 8h8M3 12h14M7 16h10'],['justify','양쪽 정렬','M3 4h14M3 8h14M3 12h14M3 16h14']]){
  const b=button('',()=>format('textAlign',align),label);b.innerHTML=svg(path);b.dataset.align=align;arrange.append(b)
 }
 const layout=group(second)
 for(const [cmd,value,label,path]of [['insertUnorderedList',null,'글머리 기호','M3 5h.8M3 10h.8M3 15h.8 M7 5h10M7 10h10M7 15h10'],['insertOrderedList',null,'번호 목록','M2 3h1v5M2 12q3-2 2 1l-2 3h3 M8 5h9M8 10h9M8 15h9'],['marginLeft',-24,'내어쓰기','M3 4h14M3 16h14M10 8h7M10 12h7M6 8l-3 2 3 2'],['marginLeft',24,'들여쓰기','M3 4h14M3 16h14M10 8h7M10 12h7M3 8l3 2-3 2']]){
  const b=button('',()=>format(cmd,value),label);b.innerHTML=svg(path);layout.append(b)
 }
 layout.append(menu('줄 간격',[['1.8','줄 간격'],['1','1.0'],['1.2','1.2'],['1.5','1.5'],['1.8','1.8'],['2','2.0'],['2.5','2.5'],['3','3.0']],v=>format('lineHeight',v),'qx-space'))
 const embeds=group(second)
 for(const [kind,label,d]of [
  ['image','사진','M2 3h16v14H2zM3 15l5-6 4 4 2-2 4 4M14 6h.01'],
  ['link','링크','M8 6l2-2a4 4 0 0 1 6 6l-2 2 M12 14l-2 2a4 4 0 0 1-6-6l2-2M7 13l6-6'],
  ['table','표','M2 3h16v14H2zM2 8h16M2 12h16M8 8v9M13 8v9'],
  ['math','수식','M16 4V2H5l7 8-7 8h11v-2'],
  ['chart','그래프','M3 17V9h3v8zM9 17V3h3v14zM15 17V6h3v11z'],
  ['demo','데모','M2 5h6m4 0h6M2 15h9m4 0h3M2 10h2m4 0h10 M8 3h4v4H8zM4 8h4v4H4zM11 13h4v4h-4z'],
  ['code','코드','M6 5l-4 5 4 5M14 5l4 5-4 5M12 3 8 17']]){
   const hint={math:'  ⇧⌘M · 선택한 텍스트도 수식으로 변환',link:'  ⌘K',code:'  ⇧⌘C'}[kind]||''
   const btn=button('',()=>dialog(kind),label+' 삽입'+hint)
   btn.innerHTML=svg(d)+label;btn.dataset.kind=kind;embeds.append(btn)
 }
 embeds.append(button('―',()=>insert([{tag:'hr'}]),'구분선 삽입'))
 function syncTools(){
  paper.toggleAttribute('data-empty',!paper.textContent.replace(/\u200b/g,'')&&!paper.querySelector('img,table,hr,[data-qx-node]'))
  const r=liveRange()||range,el=nodeOf(r?.startContainer)
  $('[data-cmd=undo]').disabled=!back.length
  $('[data-cmd=redo]').disabled=!forward.length
  if(!within(el)||el.closest(atom)){
   for(const b of bar.querySelectorAll('[aria-pressed]'))b.setAttribute('aria-pressed','false')
   return
  }
  const css=getComputedStyle(el)
  if(!bar.contains(document.activeElement)){
   showFont(families.get(css.fontFamily.split(',')[0].trim().replace(/['"]/g,'').toLowerCase())||'system-ui')
   const px=Math.round(parseFloat(css.fontSize))||17
   if(!Array.from(size.options).some(o=>+o.value===px)&&px>=8&&px<=96)size.add(new Option(String(px),String(px)))
   size.value=px
   paragraph.value=el.closest('h2,h3,h4,h5,blockquote,pre')?.localName||'p'
  }
  for(const b of bits.querySelectorAll('[data-cmd]'))b.setAttribute('aria-pressed',String(!!document.queryCommandState?.(b.dataset.cmd)))
  for(const b of arrange.children)b.setAttribute('aria-pressed',String(b.dataset.align===(css.textAlign==='start'?'left':css.textAlign)))
 }
 bar.addEventListener('mousedown',e=>{remember();if(e.target.closest('button'))e.preventDefault()})
 document.addEventListener('selectionchange',()=>{
  const r=liveRange()
  if(!r||paper.hidden||composing||busy)return
  remember();syncTools()
  const td=nodeOf(r.startContainer)?.closest('td,th')
  if(td&&within(td))selectCell(td)
  else if(cell)clearItem()
 })
 return {load,insert,insertImages,insertCitation,format,dialog,focus,find,replace,undo,select,expanded,body,
  get changed(){return modified&&slot!==body()},get selected(){return liveRange()?.toString()||''},
  get text(){return richText(body())},get plain(){
   const tmp=paper.cloneNode(true)
   for(const node of tmp.querySelectorAll(atom+',img'))node.remove()
   for(const n of tmp.querySelectorAll('br'))n.replaceWith('\n')
   for(const n of tmp.querySelectorAll('tr,p,div,h1,h2,h3,h4,h5,h6,li,pre,figcaption'))n.after('\n')
   for(const n of tmp.querySelectorAll('td,th'))if(n.nextElementSibling)n.after('\t')
   return tmp.textContent.replaceAll('\u200b','').replace(/\n$/,'')
  },
  get empty(){return !richText(body())&&!paper.querySelector('table,hr,img,'+atom)},
  get missing(){return !!paper.querySelector('.missing')}}
}
