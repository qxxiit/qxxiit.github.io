const el=id=>document.getElementById(id)
const fields=['title','date','subject','tag','slug','summary','body']
const pending=new Map()
let counter=0,current=null,entries=[],auth={},tab='all',working=false,loginBusy=false,publishing=false,afterLogin=false
let dirty=false,timer,previewTimer,noticeTimer,version=0,saving=null
function post(action,extra={}){window.webkit.messageHandlers.editor.postMessage(JSON.parse(JSON.stringify({action,...extra})))}
function api(action,extra={}){
 const id=++counter
 return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});post(action,{...extra,id})})
}
window.receive=reply=>{
 if(reply.event){
  const ev=reply.event
  if(ev.device){
   el('device').hidden=false;el('device').textContent=ev.device
   el('loginState').textContent='브라우저에서 이 코드를 입력하고 qxxiit 계정으로 승인하세요. 코드를 누르면 로그인 페이지를 다시 엽니다.'
   post('device')
  }else el(loginBusy?'loginState':'result').textContent=ev.message
  return
 }
 const request=pending.get(reply.id);if(!request)return
 pending.delete(reply.id)
 if(reply.ok)request.resolve(reply.value);else request.reject(Error(reply.error))
}
function toast(text){
 clearTimeout(noticeTimer);el('toast').textContent=text;el('toast').hidden=false
 noticeTimer=setTimeout(()=>el('toast').hidden=true,5000)
}
function report(error){toast(error.message||'작업 도중 문제가 생겼습니다.')}
const safeAction=f=>async(...args)=>{try{await f(...args)}catch(error){report(error)}}
function selected(group,key,name){
 for(const b of el(group).querySelectorAll('button'))b.classList.toggle('chosen',b.dataset[key]===name)
}
function draw(){
 const search=el('search').value.trim().toLowerCase()
 const shown=entries.filter(x=>(tab==='all'||x[tab])&&(x.title||x.slug||'').toLowerCase().includes(search))
 const left=shown.filter(p=>p.secret&&!p.live).length
 el('counts').textContent=shown.length+'편'+(left?'  ·  잠긴 글 '+left+'편 미발행':'')
 const list=el('items'),scroll=list.scrollTop;list.replaceChildren()
 for(const p of shown){
  const b=document.createElement('button'),title=document.createElement('strong'),meta=document.createElement('small'),tag=document.createElement('span')
  b.className='entry'+(current?.key===p.key?' selected':'')
  b.onclick=()=>switchTo(p.key)
  title.textContent=p.title||'제목 없음'
  tag.textContent=p.draft?'초안':p.live?'발행됨':'미발행'
  meta.append((p.secret?(p.group||'보호글'):'공개')+' · '+p.date.replaceAll('-','.'),tag)
  b.append(title,meta);list.append(b)
 }
 list.scrollTop=scroll
 if(!shown.length)list.textContent='조건에 맞는 글이 없습니다.'
}
function connection(){
 el('account').classList.toggle('online',!!auth.connected)
 el('startConnect').hidden=!!auth.connected
 el('authLabel').textContent=auth.connected?'qxxiit.github.io':'GitHub 연결'
}
async function refresh(){
 const {items,...info}=await api('list')
 entries=items;auth=info;connection();draw()
}
function scope(){
 const locked=el('visibility').value==='locked'
 el('visibility').classList.toggle('locked',locked)
 el('scope').textContent=locked?'제목과 이미지까지 잠금 · 원고는 이 Mac에 보관':'공개 발행 시 누구나 읽을 수 있어요.'
 el('publish').textContent=locked?'비밀번호 설정 및 발행':current.live?'수정 발행':'발행'
 el('details').hidden=locked
 if(locked)el('settings').hidden=true
 el('view').hidden=el('copy').hidden=!current.link
}
function preview(){
 const text=el('body').value
 el('length').textContent=text.replace(/data:image\/[^)]+/g,'').length.toLocaleString()+'자 · 약 '+readingTime(text)+'분'
 const box=el('preview')
 try{
  box.innerHTML=render(text,true).html
  for(const img of box.querySelectorAll('img[data-private]')){
   const ref=img.dataset.private
   if(Object.hasOwn(current.images||{},ref))img.src='data:image/webp;base64,'+current.images[ref]
   else if(/^data:image\/(png|webp|gif|jpeg|avif);base64,[a-zA-Z0-9+/=]+$/.test(ref))img.src=ref
   else img.replaceWith(document.createTextNode(img.alt||'외부 이미지'))
   img.removeAttribute('data-private')
  }
  hydrate(box)
 }catch{box.textContent='Markdown 형식을 확인하세요.'}
}
function record(){return {key:current.key,rev:current.rev,secret:el('visibility').value==='locked',...Object.fromEntries(fields.map(f=>[f,el(f).value]))}}
async function flush(){
 clearTimeout(timer)
 if(saving)await saving
 if(!current||!dirty)return
 const doc=record(),before=version
 el('saveState').textContent='저장 중…'
 const task=api('save',{input:doc}).then(res=>{
  if(current.key!==doc.key)return
  Object.assign(current,doc,{rev:res.rev,draft:true})
  if(before===version){dirty=false;el('saveState').textContent='Mac에 저장됨'}
  const row=entries.find(x=>x.key===doc.key)
  if(row)Object.assign(row,{title:doc.title,date:doc.date,draft:true,secret:doc.secret})
  draw()
 }).catch(err=>{el('saveState').textContent='저장 실패';throw err})
 saving=task
 try{await task}finally{if(saving===task)saving=null}
 if(dirty)await flush()
}
function change(){
 if(!current)return
 dirty=true;version++
 el('saveState').textContent='편집 중'
 clearTimeout(timer);clearTimeout(previewTimer)
 timer=setTimeout(safeAction(flush),750);previewTimer=setTimeout(preview,140)
}
function show(p){
 clearTimeout(previewTimer);current=p;dirty=false
 el('editor').hidden=false;el('welcome').hidden=true
 for(const f of fields)el(f).value=p[f]||''
 el('visibility').value=p.secret?'locked':'public';el('visibility').disabled=!!p.fixed
 el('slug').disabled=!!p.fixed;el('settings').hidden=true
 el('publish').disabled=false
 el('saveState').textContent=p.draft?'저장된 초안':p.live?'발행됨':'백업에서 가져옴'
 scope();preview();draw()
 el('body').scrollTop=el('preview').scrollTop=0
 const list=el('items'),active=list.querySelector('.selected')
 if(active){
  const r=active.getBoundingClientRect(),bounds=list.getBoundingClientRect()
  if(r.top<bounds.top)list.scrollTop+=r.top-bounds.top
  if(r.bottom>bounds.bottom)list.scrollTop+=r.bottom-bounds.bottom
 }
}
const switchTo=safeAction(async key=>{
 if(working||publishing||loginBusy||key===current?.key&&key)return
 working=true;el('desk').inert=true
 try{
  await flush()
  const p=key?await api('open',{key}):await api('new')
  if(!key){
   tab='all';selected('filter','tab',tab);el('search').value='';await refresh()
  }
  show(p)
 }finally{working=false;el('desk').inert=false}
 if(!key)el('title').focus()
})
function openLogin(fromPublish){
 afterLogin=fromPublish
 el('loginTitle').textContent=auth.connected?'GitHub 연결 관리':'블로그에 연결하기'
 el('authText').textContent=auth.connected?'이 Mac에서 qxxiit.github.io에 바로 발행할 수 있어요. 연결 해제는 앱의 연결 설정만 지웁니다.':
  (auth.installed?'브라우저에서 GitHub CLI에 로그인하세요.':auth.canInstall?'처음 한 번 Homebrew로 GitHub CLI를 설치하고 브라우저에서 로그인합니다.':'GitHub CLI를 설치하거나 Mac의 기존 Git 인증을 사용하세요.')+' 이미 Git을 사용 중이라면 아래 연결 방식도 선택할 수 있어요.'
 el('github').textContent=auth.installed?'GitHub 로그인':auth.canInstall?'GitHub CLI 설치 후 로그인':'GitHub CLI가 필요합니다'
 el('github').disabled=!auth.installed&&!auth.canInstall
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
  else if(afterLogin)confirmPublication()
 }catch(error){
  el('loginState').textContent=error.message;el('methods').hidden=false
 }finally{loginBusy=false;el('back').disabled=false;el('device').hidden=true;el('device').textContent=''}
}
function confirmPublication(){
 const p=current
 el('access').textContent=p.secret?'PASSWORD PROTECTED':'PUBLIC'
 el('confirmTitle').textContent=p.title
 el('reason').textContent=p.secret?(p.live?'이번에 입력한 비밀번호로 다시 잠급니다. 이전 버전은 당시 비밀번호로 계속 열 수 있어요.':'이 글의 비밀번호를 직접 정하세요. 발행 후 비밀번호를 아는 사람만 제목과 본문을 열 수 있습니다.'):'qxxiit.github.io/'+p.slug+'.html 에 제목과 본문, 첨부 이미지를 공개합니다.'
 el('setPassword').hidden=!p.secret
 el('first').required=el('second').required=p.secret
 el('first').value=el('second').value=el('result').textContent=''
 el('send').textContent=p.secret?'잠그고 발행':'공개 발행'
 el('confirm').showModal()
 if(p.secret)el('first').focus()
}
const beginPublish=safeAction(async()=>{
 if(!current||working||loginBusy||publishing)return
 await flush()
 if(!current.title?.trim()||!current.body?.trim()||!current.date){toast('제목과 날짜, 본문을 입력하세요.');return}
 if(!auth.connected)openLogin(true)
 else confirmPublication()
})
el('publishForm').onsubmit=async ev=>{
 ev.preventDefault()
 if(publishing)return
 const pass=el('first').value,confirm=el('second').value
 if(current.secret&&(!pass.trim()||pass!==confirm)){el('result').textContent='두 비밀번호를 동일하게 입력하세요.';return}
 if(current.secret&&pass.length<12&&el('send').textContent!=='짧은 비밀번호로 발행'){
  el('result').textContent='짧은 비밀번호는 추측하기 쉬워요. 12자 이상을 권장합니다.'
  el('send').textContent='짧은 비밀번호로 발행';return
 }
 publishing=true
 el('first').value=el('second').value=''
 el('setPassword').hidden=true;el('cancel').disabled=el('send').disabled=true
 el('result').textContent='발행 준비 중…'
 try{
  const res=await api('publish',{key:current.key,rev:current.rev,pass,confirm})
  Object.assign(current,res,{fixed:true,draft:false,live:true})
  el('confirm').close()
  el('visibility').disabled=el('slug').disabled=true
  el('saveState').textContent='발행됨';scope()
  toast('GitHub에 발행했어요. 사이트에 반영되기까지 잠시 걸립니다.')
  await refresh()
 }catch(e){
  el('result').textContent=e.message;el('setPassword').hidden=!current.secret
 }finally{publishing=false;el('cancel').disabled=el('send').disabled=false}
}
el('first').oninput=()=>{el('send').textContent='잠그고 발행'}
el('confirm').onclose=()=>{el('first').value=el('second').value=''}
el('confirm').oncancel=e=>{if(publishing)e.preventDefault()}
el('login').oncancel=e=>{if(loginBusy)e.preventDefault()}
el('cancel').onclick=()=>el('confirm').close()
el('back').onclick=()=>el('login').close()
el('startConnect').onclick=el('account').onclick=safeAction(async()=>{await flush();openLogin(false)})
el('github').onclick=()=>connect(auth.installed?'gh':'install')
el('ssh').onclick=()=>connect('ssh')
el('keychain').onclick=()=>connect('mac')
el('device').onclick=()=>post('device')
el('disconnect').onclick=safeAction(async()=>{await api('disconnect');await refresh();el('login').close()})
el('publish').onclick=beginPublish
el('view').onclick=()=>post('view',{url:current.link})
el('copy').onclick=()=>{post('copy',{url:current.link});toast('글 링크를 복사했어요.')}
el('toggle').onclick=()=>el('shell').classList.toggle('collapsed')
el('details').onclick=()=>el('settings').hidden=!el('settings').hidden
el('new').onclick=el('start').onclick=()=>switchTo(null)
el('fromBackup').onclick=()=>{el('shell').classList.remove('collapsed');tab='secret';selected('filter','tab',tab);el('search').value='';draw();el('search').focus()}
el('search').oninput=draw
el('preview').onclick=e=>{if(e.target.closest('a'))e.preventDefault()}
for(const f of fields)el(f).oninput=change
el('visibility').onchange=()=>{scope();change()}
for(const b of el('filter').querySelectorAll('button'))b.onclick=()=>{tab=b.dataset.tab;selected('filter','tab',tab);draw()}
function mode(value){selected('modes','mode',value);el('panes').dataset.mode=value;el('format').hidden=value==='preview'}
for(const b of el('modes').querySelectorAll('button'))b.onclick=()=>mode(b.dataset.mode)
const formats={h:['## ',''],b:['**','**'],i:['*','*'],quote:['> ',''],list:['- ',''],code:['```\n','\n```'],math:['$','$'],link:['[','](https://)']}
function insert(start,end='',replace=false){
 const box=el('body'),a=box.selectionStart,b=box.selectionEnd
 box.focus();box.setRangeText(start+(replace?'':box.value.slice(a,b))+end,a,b,'end')
 if(!replace)box.setSelectionRange(a+start.length,b+start.length)
 change()
}
for(const b of el('format').querySelectorAll('[data-tool]'))b.onclick=()=>insert(...formats[b.dataset.tool])
async function addImages(files){
 const key=current.key
 for(const f of files){
  if(!/^image\/(png|jpeg|gif|avif|webp)$/.test(f.type)||f.size>12000000){toast('12MB 이하의 일반 이미지 파일만 첨부할 수 있어요.');continue}
  const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(f)})
  if(current.key!==key)return
  insert('\n![이미지]('+url+')\n','',true)
 }
}
el('photo').onclick=()=>el('pick').click()
el('pick').onchange=safeAction(async()=>{await addImages([...el('pick').files]);el('pick').value=''})
el('body').onpaste=e=>{if(e.clipboardData.files.length){e.preventDefault();addImages([...e.clipboardData.files]).catch(report)}}
el('body').ondragover=e=>e.preventDefault()
el('body').ondrop=e=>{e.preventDefault();addImages([...e.dataTransfer.files]).catch(report)}
document.onkeydown=e=>{
 if(el('layout').open){if(e.metaKey&&e.key.toLowerCase()==='s'){e.preventDefault();saveLayout()}return}
 if(!e.metaKey||el('login').open||el('confirm').open)return
 const key=e.key.toLowerCase()
 if(key==='n'){e.preventDefault();switchTo(null)}
 if(key==='s'){e.preventDefault();flush().catch(report)}
 if(key==='b'&&current){e.preventDefault();insert(...formats.b)}
 if(e.key==='Enter'){e.preventDefault();beginPublish()}
}
window.finishEditing=()=>{
 if(publishing||loginBusy||layoutBusy){post('close',{saved:false});return}
 flush().then(()=>saveLayout()).then(saved=>post('close',{saved})).catch(()=>post('close',{saved:false}))
}
window.startEditor=()=>{el('saveState').textContent='목록 확인 중…';refresh().then(()=>{el('saveState').textContent='이 Mac에 자동 저장';el('welcome').hidden=false}).catch(err=>{el('saveState').textContent='목록 오류';report(err)})}
