// Editing begins with the public paths as displayed. Merely opening the
// inspector or changing another page must not freeze the automatic order.
function createGuideEditor(notes,visiblePosts,node,button){
 const groups=el('guideGroups'),posts=el('guidePosts'),title=el('guideTitle'),picker=el('guideAddPost')
 const t=(ko,en)=>window.editorLanguage==='en'?en:ko
 const authored=(tag,text,cls)=>Object.assign(node(tag,text,cls),{translate:false})
 let links={},all=new Map(),index=0,undo,typing=false
 const shown=()=>visiblePosts().map(p=>all.get(p.slug)).filter(Boolean)
 const list=()=>notes().guides??automaticGuides(shown(),slug=>links[slug])
 const name=(group,visible)=>group.title.trim()||guideHeading(group.posts.map(slug=>visible.get(slug)).find(Boolean))||t('제목 없는 묶음','Untitled group')
 function load(pins,next){
  all=new Map(pins.map(p=>[p.slug,displayPost(p)]))
  links=next
  index=0;undo=null;typing=false
 }
 function preview(){
  const box=el('pagePreviewGuides')
  box.replaceChildren()
  if(!notes().showPosts)return
  const visible=shown()
  const data=list()
  const paths=resolveGuides(visible,slug=>links[slug],data)
  if(!paths.length)return
  box.append(node('h4',t('추천 학습 순서','Suggested reading')))
  const current=data[index]
  const slugs=new Set(visible.map(p=>p.slug))
  const selected=current?.posts.filter(s=>slugs.has(s))
  const selectedIndex=data.slice(0,index).filter(g=>g.posts.some(s=>slugs.has(s))).length
  paths.forEach((group,i)=>{
   const details=node('details'),label=node('summary'),items=node('ol')
   label.append(node('span',group.title),node('small',String(group.posts.length)))
   for(const p of group.posts)items.append(node('li',p.title))
   details.open=!!selected?.length&&i===selectedIndex
   details.append(label,items);box.append(details)
  })
 }
 // Preserve an automatic list as null when undoing the first edit.
 function begin(){
  typing=false
  const p=notes()
  undo={guides:structuredClone(p.guides??null),index}
  p.guides??=list()
  return p.guides
 }
 function changed(){
  layoutChanged()
  draw()
 }
 function focusRow(kind,i){
  const row=(kind==='group'?groups:posts).children[i]
  const grip=row?.querySelector('.guideHandle')
  if(!grip)return
  grip.focus({preventScroll:true});row.scrollIntoView({block:'nearest'})
  el('guideStatus').textContent=grip.getAttribute('aria-label')
 }
 function move(kind,from,to){
  const isGroup=kind==='group'
  const items=isGroup?list():list()[index]?.posts
  if(!items||from===to||from<0||from>=items.length||to<0||to>=items.length)return
  const data=begin(),target=isGroup?data:data[index].posts
  target.splice(to,0,target.splice(from,1)[0])
  if(isGroup)index=to
  changed();focusRow(kind,to)
 }
 for(const [box,kind] of [[groups,'group'],[posts,'post']]){
  setupGuideDrag(box,el('pageFields'),(from,to)=>move(kind,from,to))
 }
 function row(kind,label,i,n,main){
  const isGroup=kind==='group',prefix=isGroup?'guideGroup':'guidePost'
  const item=node('div','',prefix)
  const place=(i+1)+' / '+n
  const grip=node('button','⠿','guideHandle '+prefix+'Handle')
  grip.type='button'
  grip.title=t('드래그하거나 위아래 방향키로 이동','Drag or use Up and Down')
  grip.setAttribute('aria-label',t(isGroup?'묶음 이동':'글 이동',isGroup?'Move group':'Move post')+' · '+place+' · '+label)
  grip.onkeydown=e=>{
   if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return
   e.preventDefault();e.stopPropagation()
   move(kind,i,({ArrowUp:i-1,ArrowDown:i+1,Home:0,End:n-1})[e.key])
  }
  item.append(grip,node('small',String(i+1),'guideIndex'),main)
  for(const by of [-1,1]){
   const up=by<0
   const b=button(up?'↑':'↓',()=>move(kind,i,i+by),(up?t('위로','Move up'):t('아래로','Move down'))+' · '+label)
   b.className=up?'guideUp':'guideDown'
   b.disabled=i+by<0||i+by>=n
   item.append(b)
  }
  if(!isGroup){
   const remove=button('×',()=>{
    begin()[index].posts.splice(i,1)
    changed()
    if(posts.children.length)focusRow(kind,Math.min(i,posts.children.length-1))
    else picker.focus()
   },t('묶음에서 빼기','Remove from group')+' · '+label)
   remove.className='guideRemove'
   remove.title=t('묶음에서 빼기','Remove from group')
   item.append(remove)
  }
  return item
 }
 function mode(){
  const auto=notes().guides==null
  el('guideMode').textContent=auto?t('자동','Automatic'):t('직접 편집','Custom')
  el('guideReset').hidden=auto
  el('guideUndo').hidden=!undo
  el('guideHidden').hidden=notes().showPosts
  el('guideHint').textContent=auto?
   t('‘이어 읽기’에서 만든 순서입니다. 제목, 구성, 순서를 바꾸면 직접 편집으로 전환됩니다.','Built from Read next links. Edit a title, list or order to customize it.'):
   t('⠿을 드래그하거나 화살표로 옮기세요. 원고와 ‘이어 읽기’는 그대로 유지됩니다.','Drag the handles or use the arrows. Posts and Read next links stay unchanged.')
 }
 function drawGroups(data,visible){
  groups.replaceChildren()
  el('guideAddGroup').disabled=data.length>=100
  data.forEach((group,i)=>{
   const label=name(group,visible)
   const pick=button('',()=>{
    index=i;draw()
    groups.children[i].querySelector('.guidePick').focus({preventScroll:true})
    el('guideEdit').scrollIntoView({block:'nearest'})
   })
   pick.className='guidePick';pick.title=label
   pick.setAttribute('aria-pressed',String(i===index))
   pick.append(authored('span',label),node('small',String(group.posts.length)))
   const r=row('group',label,i,data.length,pick)
   r.classList.toggle('chosen',i===index)
   groups.append(r)
  })
 }
 function draw(){
  typing=false
  const data=list()
  const visible=new Map(shown().map(p=>[p.slug,p]))
  index=Math.max(0,Math.min(index,data.length-1))
  const group=data[index]
  mode();drawGroups(data,visible);preview()
  el('guideEdit').hidden=!group
  posts.replaceChildren();picker.replaceChildren()
  if(!group)return
  if(title.value!==group.title)title.value=group.title
  const choices=[...visible.values()].filter(p=>!group.posts.includes(p.slug))
  picker.disabled=!choices.length
  picker.append(new Option(choices.length?t('＋ 글 선택','＋ Choose post'):t('추가할 글 없음','No more posts'),''))
  for(const p of choices)picker.append(Object.assign(new Option(guideHeading(p),p.slug),{translate:false}))
  el('guideEmpty').hidden=!!group.posts.length
  group.posts.forEach((slug,i)=>{
   const p=all.get(slug),label=p?.title||t('사용할 수 없는 글','Unavailable post')
   const content=node('span','','guidePostName')
   content.append(authored('span',label))
   if(!visible.has(slug))content.append(node('small',t('Notes에 표시되지 않음','Hidden on Notes')))
   posts.append(row('post',label,i,group.posts.length,content))
  })
 }
 // One undo step per title edit, including intermediate IME input events.
 title.onblur=()=>{typing=false}
 title.oninput=()=>{
  const data=typing&&notes().guides?notes().guides:begin()
  typing=true
  data[index].title=title.value
  mode();drawGroups(data,new Map(shown().map(p=>[p.slug,p])));preview();layoutChanged()
 }
 picker.onchange=()=>{
  const slug=picker.value
  if(!shown().some(p=>p.slug===slug)||list()[index]?.posts.includes(slug))return
  begin()[index].posts.push(slug);changed()
  posts.lastElementChild?.scrollIntoView({block:'nearest'})
 }
 el('guideAddGroup').onclick=()=>{
  if(list().length>=100)return
  const data=begin()
  index=data.push({title:'',posts:[]})-1
  changed();title.focus();title.scrollIntoView({block:'nearest'})
 }
 el('guideRemoveGroup').onclick=()=>{
  begin().splice(index,1)
  changed();el('guideUndo').focus()
 }
 el('guideReset').onclick=()=>{
  begin();notes().guides=null;index=0
  changed();el('guideUndo').focus()
 }
 el('guideUndo').onclick=()=>{
  if(!undo)return
  notes().guides=undo.guides;index=undo.index;undo=null
  changed()
 }
 window.guidesLanguageChanged=()=>{
  if(!el('layout')?.open||el('layoutPages').hidden)return
  if(!el('pageGuides').hidden)draw()
  else if(el('pagePreviewGuides').childElementCount)preview()
 }
 return {load,draw,preview}
}
