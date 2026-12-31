;(()=>{
 const dialog=el('citationDialog'),query=el('citationQuery'),list=el('citationList')
 const form=el('citationForm'),status=el('citationStatus'),add=el('citationNew')
 let owner,serial,items=[],busy=false,removing=null
 function renderSources(){
  removing=null
  list.replaceChildren()
  const matches=citationMatches(items,query.value)
  if(!matches.length){
   const empty=document.createElement('p')
   empty.textContent=items.length?'찾는 출처가 없어요.':'저장한 출처가 없어요.'
   list.append(empty)
  }
  for(const item of matches){
   const row=document.createElement('div'),cite=document.createElement('button')
   const title=document.createElement('strong'),info=document.createElement('span'),action=document.createElement('b')
   row.setAttribute('role','listitem')
   title.setAttribute('translate','no');title.textContent=item.title
   info.setAttribute('translate','no');info.textContent=[item.author,item.year,item.url].filter(Boolean).join(' · ')
   action.textContent='인용'
   cite.type='button';cite.className='citeSource';cite.append(title,info,action)
   cite.onclick=()=>{if(!busy)try{insert(item)}catch(error){status.textContent=error.message}}
   const remove=document.createElement('button')
   remove.type='button';remove.className='removeSource'
   remove.textContent='목록에서 삭제'
   remove.onclick=()=>{
    if(busy)return
    if(removing===item){request('removeCitation',item);return}
    if(removing)renderSources()
    removing=item
    status.textContent='한 번 더 누르면 이 Mac의 목록에서 삭제합니다. 이미 넣은 인용은 유지됩니다.'
   }
   row.append(cite,remove)
   list.append(row)
  }
 }
 function insert(item){
  if(!dialog.open||!current||owner!==current||serial!==version||closing)throw Error('글이 바뀌었습니다. 먼저 다시 열어 주세요.')
  const rich=isVisual(),body=rich?visual.plain:bodyField.value
  const plan=citationPlan(body,writingFormat,item,window.editorLanguage==='en')
  const at=bodyField.selectionEnd
  if(writingFormat==='markdown'&&insideCode(body,at,true))throw Error('코드 밖에 커서를 놓고 인용하세요.')
  if(el('panes').dataset.mode==='preview')mode('edit')
  if(rich){
   visual.insertCitation(plan)
   dialog.close();visual.focus()
  }else{
   const token=citationToken(body,at,plan.inline),scroll=bodyField.scrollTop
   dialog.close()
   // A single native insertion lets Cmd-Z remove both pieces at once.
   if(plan.suffix)replaceSelection(at,body.length,token+body.slice(at)+plan.suffix,token.length)
   else replaceSelection(at,at,token)
   bodyField.scrollTop=scroll
  }
 }
 async function request(action,input,cite=false){
  if(busy||!dialog.open)return
  busy=true
  status.textContent=''
  for(const id of ['citationClose','citationSave','citationInsert'])el(id).disabled=true
  try{
   items=await api(action,{input})
   if(!dialog.open||owner!==current)return
   if(action==='saveCitation'){form.reset();query.value='';add.open=false}
   if(action==='citations')add.open=!items.length
   renderSources()
   if(cite)insert(input)
   else if(action==='citations'&&!items.length)el('citationTitle').focus()
   else query.focus()
  }catch(error){status.textContent=error.message}
  finally{
   busy=false
   for(const id of ['citationClose','citationSave','citationInsert'])el(id).disabled=false
  }
 }
 el('showCitations').onclick=()=>{
  if(!current||working||closing||publishing||markedTarget||document.querySelector('dialog[open]'))return
  hideMenus();owner=current;serial=version
  query.value='';add.open=false;form.reset()
  dialog.showModal()
  request('citations')
 }
 form.onsubmit=e=>{
  e.preventDefault()
  try{
   const item=citationSource({title:el('citationTitle').value,author:el('citationAuthor').value,
    year:el('citationYear').value,url:el('citationURL').value})
   request('saveCitation',item,e.submitter===el('citationInsert'))
  }catch(error){status.textContent=error.message}
 }
 query.oninput=()=>{status.textContent='';renderSources()}
 dialog.oncancel=e=>{if(busy)e.preventDefault()}
 el('citationClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  items=[];owner=removing=null;list.replaceChildren()
  query.value=status.textContent='';form.reset()
 }
})()
