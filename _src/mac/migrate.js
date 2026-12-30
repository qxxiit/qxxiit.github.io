// Secrets live in this dialog only. Final confirmation sends them to the local
// publisher over the native pipe. Logs, disk and the blog never receive them.
function migrationDesk(){
 const dialog=el('migrate'),list=el('batchList'),owner=el('ownerPair'),shared=el('sharedPrivate')
 const go=el('batchGo'),close=el('leaveMigration'),back=el('backToList'),msg=el('batchMessage')
 const masters={p:el('batchProtected'),s:el('batchPrivate')}
 const node=(name,text='')=>{const x=document.createElement(name);x.textContent=text;return x}
 let records=[],personal=null,review=false
 const selectedRows=()=>records.filter(row=>row.tick.checked)
 const privateRow=row=>scopeOf(row.item)==='private'
 const inGroup=(row,letter)=>privateRow(row)===(letter==='s')
 const isOwner=row=>shared.checked&&privateRow(row)
 function pair(label){
  const section=node('div');section.className='pairFields'
  const fields=['비밀번호','한 번 더'].map(title=>{
   const input=node('input')
   input.type='password';input.autocomplete='new-password';input.placeholder=title;input.maxLength=256
   input.setAttribute('aria-label',label+' '+title)
   input.oninput=()=>{input.removeAttribute('aria-invalid');msg.textContent=''}
   section.append(input)
   return input
  })
  return {section,fields,clear:()=>fields.forEach(x=>{x.value='';x.removeAttribute('aria-invalid')})}
 }
 function step(next){
  review=next
  el('batchReview').hidden=back.hidden=!review
  el('batchCommands').hidden=list.hidden=el('migrationHelp').hidden=review
  sync()
 }
 function sync(){
  const chosen=selectedRows()
  msg.textContent=''
  for(const [letter,master] of Object.entries(masters)){
   const group=records.filter(x=>inGroup(x,letter)&&!x.item.live)
   master.disabled=!group.length
   master.checked=group.length>0&&group.every(x=>x.tick.checked)
   master.indeterminate=!master.checked&&group.some(x=>x.tick.checked)
  }
  const hasPrivate=chosen.some(row=>privateRow(row))
  shared.disabled=masters.s.disabled
  owner.hidden=review||!hasPrivate||!shared.checked
  if(!hasPrivate||!shared.checked)personal.clear()
  for(const row of records){
   const show=row.tick.checked&&!isOwner(row)
   row.pair.section.hidden=!show
   if(!show)row.pair.clear()
   row.state.hidden=show
   row.state.textContent=row.item.live?publications.view(row.item).label:row.tick.checked?'내 전용 비밀번호':row.item.prepared?'암호 설정됨':''
  }
  const n=chosen.length
  go.hidden=masters.s.disabled&&masters.p.disabled
  go.disabled=!!auth.connected&&!n
  go.textContent=!auth.connected?'GitHub 연결':review?n+'편 잠그고 발행':n?n+'편 확인':'발행할 글 선택'
  if(!review)msg.textContent=auth.connected?'12자 이상의 비밀번호를 권장해요.':'먼저 GitHub에 연결하세요. 연결 시 입력란은 초기화됩니다.'
  if(go.hidden)msg.textContent='이전할 잠긴 글이 남아 있지 않아요.'
 }
 function rowFor(item){
  const tick=node('input'),label=node('label'),line=node('div'),state=node('span'),info=node('div')
  tick.type='checkbox';tick.disabled=!!item.live;tick.onchange=sync
  label.translate=false;label.append(tick,item.title)
  const caption=item.key+' · '+scopeNames[scopeOf(item)]+' · '+item.date+(item.draft?' · 편집한 초안':'')
  info.append(label,node('small',caption))
  const fields=pair(item.key)
  line.className='batchRow';state.className='batchState'
  line.append(info,fields.section,state);list.append(line)
  return {tick,pair:fields,item,state,caption}
 }
 for(const [prefix,master] of Object.entries(masters))master.onchange=()=>{
  for(const row of records)if(!row.tick.disabled&&inGroup(row,prefix))row.tick.checked=master.checked
  sync()
 }
 shared.onchange=sync
 close.onclick=()=>dialog.close()
 dialog.oncancel=ev=>{if(publishing)ev.preventDefault()}
 back.onclick=()=>step(false)
 function clear(){
  for(const field of dialog.querySelectorAll('input[type=password]'))field.value=''
  list.replaceChildren();el('reviewList').replaceChildren();owner.replaceChildren()
  records=[];personal=null;shared.checked=false
 }
 dialog.onclose=()=>{if(!dialog.open)clear()}
 el('migrationButton').onclick=safeAction(async()=>{
  if(working||loginBusy||publishing||importingImages)return
  working=true;el('desk').inert=true
  try{
   await flush();await refresh()
   clear()
   const rows=entries.filter(item=>item.secret&&/^[ps]\d\d$/.test(item.key)).sort((a,b)=>a.key.localeCompare(b.key))
   const count=rows.filter(item=>item.live).length
   el('migrationProgress').textContent='잠긴 글 '+rows.length+'편 중 '+count+'편 발행 · '+(rows.length-count)+'편 남음'
   personal=pair('내 전용');owner.append(node('strong','내 전용 비밀번호'),personal.section)
   records=rows.map(rowFor)
   step(false);dialog.showModal();list.scrollTop=0
  }finally{working=false;el('desk').inert=false}
 })
 go.onclick=safeAction(async()=>{
  if(publishing)return
  if(!auth.connected){dialog.close();openLogin(false);return}
  const chosen=selectedRows()
  if(!chosen.length)return
  const input=[]
  for(const row of chosen){
   const [first,second]=(isOwner(row)?personal:row.pair).fields
   if(!first.value.trim()||first.value!==second.value){
    if(review)step(false)
    const bad=first.value.trim()?second:first
    bad.setAttribute('aria-invalid','true');bad.focus()
    msg.textContent=row.item.key+' · 같은 비밀번호를 두 번 입력하세요.'
    return
   }
   input.push({key:row.item.key,rev:row.item.rev,pass:first.value,confirm:second.value})
  }
  if(!review){
   el('checkTitle').textContent='다음 '+chosen.length+'편을 발행할까요?'
   el('reviewList').replaceChildren(...chosen.map(row=>{
    const line=node('div')
    line.append(Object.assign(node('span',row.item.title),{translate:false}))
    line.append(node('small',row.caption+' · '+(isOwner(row)?'내 전용 비밀번호':'글별 비밀번호')))
    return line
   }))
   step(true)
   if(input.some(x=>x.pass.length<12))msg.textContent='12자 미만의 비밀번호가 있어요. 긴 비밀번호를 권장해요.'
   el('batchReview').scrollTop=0;back.focus();return
  }
  publishing=true;go.disabled=close.disabled=back.disabled=true;dialog.setAttribute('aria-busy','true')
  msg.textContent='선택한 원고를 확인하고 있어요…'
  for(const field of dialog.querySelectorAll('input[type=password]'))field.value=''
  try{
   const res=await publications.publish('publishBatch',{input})
   const now=res.items.find(row=>row.key===current?.key)
   if(now){
    Object.assign(current,now,{fixed:true,draft:false,live:true})
    publications.showStatus();scope();activeDocument()
   }
   dialog.close()
   await showPublished(res,res.items.length+'편을 암호화해 GitHub에 발행했어요. 사이트 반영까지 잠시 걸려요.')
  }catch(error){
   step(false);msg.textContent=error.message+' 비밀번호를 다시 입력해 주세요.'
   return
  }finally{
   publishing=false;go.disabled=close.disabled=back.disabled=false;dialog.removeAttribute('aria-busy')
  }
 })
}
migrationDesk()
