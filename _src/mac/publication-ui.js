// One renderer owns polling for all windows. Its successor rebuilds the queue
// from the private receipts if that tab closes, including after a relaunch.
function createPublicationUI(){
 const edits=new Map(),sending=new Set(),checking=new Set()
 let leader=false,alarm,deadlineTimer,comparison,blockedUntil=0,unreachable=false
 const disconnected=()=>unreachable||window.navigator?.onLine===false
 const relay=(key,publication)=>post('publicationChanged',{key,publication})
 function view(row){
  const p=current?.key===row.key?current:row
  let publication=p.publication
  if(edits.has(p.key))publication={...publication,different:edits.get(p.key),failed:false}
  const english=window.editorLanguage==='en'
  const info=publicationView({...p,publication},english,disconnected())
  if(sending.has(p.key))return {...info,state:'uploading',label:english?'Uploading':'올리는 중',canRetry:false}
  if(checking.has(p.key))info.checking=true
  return info
 }
 function changed(){
  draw()
  if(current){
   activeDocument()
   if(!saving&&el('saveState').dataset.publication==='true')showStatus()
  }
 }
 function showStatus(){
  const node=el('saveState')
  node.dataset.publication='true'
  const label=view(current).label
  if(node.textContent!==label)node.textContent=label
 }
 // Never broadcast text, passphrases or the title of a post. Until the
 // autosave finishes, relay only whether the open tab differs from its base.
 function setEdit(key,different){
  if(different===edits.get(key))return
  if(different===undefined)edits.delete(key)
  else edits.set(key,different)
  relay(key,{edit:different??null})
  changed()
 }
 function edit(){
  const owner=current,snapshot=version
  if(!owner?.live)return
  const baseline=owner.publication?.fingerprint
  clearTimeout(comparison)
  setEdit(owner.key,true)
  if(!baseline)return
  // Digest off the typing path. A late answer may not update another tab,
  // a newer edit, or a document that has since been saved.
  comparison=setTimeout(async()=>{
   if(!dirty||current!==owner||version!==snapshot||markedTarget)return
   try{
    const bytes=new TextEncoder().encode(publicationText(record()))
    const hash=await crypto.subtle.digest('SHA-256',bytes)
    const hex=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
    if(dirty&&current===owner&&version===snapshot)setEdit(owner.key,hex!==baseline)
   }catch{
    // An unfinished field can be invalid until the next keystroke.
    if(dirty&&current===owner&&version===snapshot)setEdit(owner.key,true)
   }
  },140)
 }
 function saved(key){
  if(!dirty){clearTimeout(comparison);setEdit(key,undefined)}
 }
 function apply(key,message){
  if(!message){edits.delete(key);sending.delete(key);return}
  if('edit' in message){
   if(message.edit==null)edits.delete(key)
   else edits.set(key,message.edit)
  }
  if('sending' in message){
   if(message.sending)sending.add(key)
   else sending.delete(key)
  }
  if(!message.receipt)return
  for(const p of [entries.find(row=>row.key===key),current]){
   if(!p||p.key!==key||(p.rev||0)!==message.rev)continue
   const before=p.publication||{},next=message.receipt
   if((before.attemptedAt||0)>(next.attemptedAt||0))continue
   if(readingList)readAgain=true
   p.publication=next
  }
 }
 function sync(key,message){
  apply(key,message)
  relay(key,message)
 }
 window.publicationChanged=(key,message)=>{
  if(message?.observations){
   unreachable=message.unreachable
   for(const {key,rev,publication} of message.observations)apply(key,{rev,receipt:publication})
  }else apply(key,message)
  changed()
  schedule()
 }
 window.reportPublication=()=>{
  if(current&&edits.has(current.key))relay(current.key,{edit:edits.get(current.key)})
  for(const key of sending)relay(key,{sending:true})
 }
 window.setPublicationLeader=value=>{leader=value;schedule()}
 window.addEventListener('offline',()=>{changed();schedule()})
 window.addEventListener('online',()=>{unreachable=false;blockedUntil=0;changed();schedule()})
 window.publicationLanguageChanged=()=>{if(entries.length||current)changed()}

 async function publish(action,payload){
  const rows=action==='publishBatch'?payload.input:[payload]
  for(const {key} of rows)sync(key,{sending:true})
  changed()
  let result
  try{
   result=await api(action,payload)
   for(const item of result.items||[{...result,key:payload.key}]){
    const row=entries.find(p=>p.key===item.key)
    if(row)Object.assign(row,item,{live:true,draft:false})
   }
   return result
  }finally{
   for(const {key,rev} of rows){
    const row=entries.find(p=>p.key===key)
    sync(key,{sending:false,...(!result&&row?{rev:rev||0,receipt:{...row.publication,failed:true}}:{})})
   }
   if(!result)changed()
   schedule()
  }
 }
 function schedule(){
  clearTimeout(alarm)
  clearTimeout(deadlineTimer)
  const now=Date.now(),due=[]
  let wake=Infinity,expiry=Infinity
  for(const p of entries){
   if(!p.live||sending.has(p.key))continue
   const m=p.publication||{}
   const pending=m.sentAt&&m.result!=='match'
   if(pending){
    const deadline=m.sentAt+deploymentWait
    if(now>=deadline)continue
    expiry=Math.min(expiry,deadline)
   }
   if(!leader||checking.has(p.key)||window.navigator?.onLine===false)continue
   // Verify legacy entries once. Recheck confirmed posts only on request.
   if(!pending&&m.result&&!m.offline)continue
   const interval=m.offline?60000:(now-m.sentAt>60000?20000:7000)
   const next=Math.max(blockedUntil,m.offline&&!unreachable?0:m.attemptedAt?m.attemptedAt+interval:(m.sentAt||0)+1500)
   if(next<=now)due.push(p)
   else wake=Math.min(wake,next)
  }
  // Even hidden and disconnected tabs must stop their blue animation on time.
  if(Number.isFinite(expiry))deadlineTimer=setTimeout(()=>{changed();schedule()},expiry-now)
  if(due.length&&!checking.size){
   due.sort((a,b)=>(b.publication?.sentAt||0)-(a.publication?.sentAt||0))
   alarm=setTimeout(()=>check(due.slice(0,8).map(p=>p.key)),150)
  }else if(Number.isFinite(wake)){
   alarm=setTimeout(schedule,Math.max(1,wake-now))
  }
 }
 async function check(keys){
  keys=keys.filter(key=>!checking.has(key))
  if(!keys.length)return
  for(const key of keys)checking.add(key)
  if(keys.length===1&&view(entries.find(p=>p.key===keys[0])||{}).canRetry)draw()
  try{
   const {items}=await api('checkPublications',{keys})
   for(const {key,rev,publication} of items)apply(key,{rev,receipt:publication})
   if(items.length){
    unreachable=items.every(p=>p.publication.offline)
    relay(keys[0],{observations:items,unreachable})
   }
   if(items.length<keys.length)blockedUntil=Date.now()+7000
   if(items.some(p=>p.publication.offline))blockedUntil=Date.now()+60000
  }catch(error){
   blockedUntil=Date.now()+60000
   report(error)
  }finally{
   for(const key of keys)checking.delete(key)
   changed();schedule()
  }
 }
 return {view,edit,saved,schedule,publish,showStatus,recheck:key=>check([key]),
  discard:key=>{edits.delete(key);sending.delete(key)}}
}
