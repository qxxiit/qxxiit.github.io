import {encrypt,decrypt} from './assets/decrypt.mjs'
const q=s=>document.querySelector(s)
const form=q('#configure'),list=q('#items'),first=q('#first'),second=q('#second'),msg=q('#state')
let entries=[],active,busy=false
async function api(action,id){
 const res=await fetch('/passwords-api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id})})
 if(!res.ok)throw Error('local')
 return res.json()
}
function reset(){
 first.value=second.value='';first.type=second.type='password'
 q('#reveal').textContent='비밀번호 보기';msg.textContent=''
}
function label(p){
 if(p.id.startsWith('p'))return '보호글 '+p.id.slice(1)
 if(p.id.startsWith('s'))return '비공개글 '+p.id.slice(1)
 if(p.id.startsWith('n'))return '새 초안 · 글 '+p.id.slice(-8)
 return p.group
}
function choose(p){
 if(busy)return
 reset();active=p;form.hidden=!p
 if(!p)return
 q('#name').textContent=p.title
 q('#meta').textContent=[label(p),p.date,p.ready?'설정됨':'미설정'].filter(Boolean).join(' · ')
 q('#info').textContent=p.id==='owner'?'비공개글 전체를 한 묶음으로 저장합니다. 글별 비밀번호는 그대로 유지됩니다.':'이 글의 제목, 본문, 이미지를 함께 잠급니다.'
 q('#save').textContent=p.ready?'비밀번호 변경':'비밀번호 설정'
 q('#preview').hidden=!p.ready;q('#preview').href='locked.html#'+p.id
 for(const b of list.children)b.classList.toggle('selected',p.id===b.dataset.id)
}
function draw(preferred){
 const individual=entries.filter(p=>p.id!=='owner')
 q('#progress').textContent=individual.filter(p=>p.ready).length+' / '+individual.length+'편 설정 완료'
 const term=q('#search').value.trim().toLowerCase(),kind=q('#kind').value
 const shown=entries.filter(p=>(!kind||p.group===kind)&&p.title.toLowerCase().includes(term))
 list.replaceChildren()
 for(const p of shown){
  const b=document.createElement('button'),meta=document.createElement('small')
  b.className='choice';b.dataset.id=p.id;b.onclick=()=>choose(p)
  meta.textContent=[label(p),p.date,p.ready?'설정됨':'미설정'].filter(Boolean).join(' · ')
  b.append(meta,document.createTextNode(p.title));list.append(b)
 }
 if(!shown.length)list.textContent='해당하는 글이 없습니다.'
 choose(shown.find(x=>x.id===preferred)||shown[0])
 if(active)list.querySelector('.selected')?.scrollIntoView({block:'nearest'})
}
q('#search').oninput=q('#kind').onchange=()=>draw(active?.id)
q('#reveal').onclick=()=>{
 const show=first.type==='password'
 first.type=second.type=show?'text':'password'
 q('#reveal').textContent=show?'비밀번호 숨기기':'비밀번호 보기'
}
form.onsubmit=async ev=>{
 ev.preventDefault()
 if(busy||!active)return
 const p=active
 if(!first.value.trim()){msg.textContent='비밀번호를 입력하세요.';return}
 if(first.value!==second.value){msg.textContent='비밀번호가 일치하지 않습니다.';second.focus();return}
 if(first.value.length<12&&!confirm('비밀번호가 짧으면 다른 사람이 추측하기 쉽습니다. 그대로 설정할까요?'))return
 busy=true
 for(const el of document.querySelectorAll('input,button,select'))el.disabled=true
 msg.textContent='저장 전 확인 중…'
 let saved=false
 try{
 const {posts,version}=await api('get',p.id)
 const bytes=await encrypt(p.id,posts,first.value)
 const check=await decrypt(p.id,bytes,second.value)
 if(JSON.stringify(check)!==JSON.stringify(posts))throw Error('verify')
 const res=await fetch('/prepare/'+p.id,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Previous':version},body:bytes})
 if(!res.ok)throw Error('save')
 p.ready=true;saved=true
 }catch{msg.textContent='저장하지 못했습니다. 화면을 새로고침한 뒤 다시 시도하세요.'}
 finally{
 busy=false
 for(const el of document.querySelectorAll('input,button,select'))el.disabled=false
 if(saved){draw(p.id);msg.textContent='이 Mac에 저장했습니다. GitHub에는 아직 올리지 않았습니다.'}
 }
}
window.addEventListener('pagehide',()=>{reset();list.replaceChildren();form.hidden=true;entries=[];active=null})
window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()})
try{
 entries=await api('list')
 const query=new URLSearchParams(location.search).get('draft')
 const draft=entries.find(x=>x.slug===query)
 if(query&&!draft){
  list.textContent='초안의 제목과 본문을 입력한 뒤 다시 열어 주세요.'
 }else draw(draft?.id)
}catch{list.textContent='목록을 열 수 없습니다. 로컬 에디터를 다시 실행하세요.'}
