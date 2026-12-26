const q=s=>document.querySelector(s),body=q('#body'),status=s=>q('#state').textContent=s
const fields=['title','slug','tag','subject','date','summary','body']
const today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
let current={},items=[],timer,dirty=false,revision=0,queue=Promise.resolve()
const key='qxxiit:'
let browserStore=null,temporary=false
try{browserStore=window.localStorage}catch{browserStore={};temporary=true}
function data(){return {...Object.fromEntries(fields.map(k=>[k,q('#'+k).value])),published:!!current.published}}
async function api(action,p={}){
 if(server){
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,p})})
 if(!r.ok)throw Error(await r.text())
 return r.json()
 }
 const local=()=>Object.keys(browserStore).filter(s=>s.startsWith(key)).map(s=>JSON.parse(browserStore[s]))
 if(action==='list')return {rows:[...new Map([...seed,...local()].map(x=>[x.slug,x])).values()]}
 if(action==='get')return local().find(x=>x.slug===p.slug)||seed.find(x=>x.slug===p.slug)
 if(action==='draft'){browserStore[key+p.slug]=JSON.stringify({...p,draft:true});return {}}
}
function refresh(){
 const p=data();q('.view h1').textContent=p.title||'제목 없음'
 q('.view .meta').textContent=p.tag+' · '+p.date
 try{q('article').innerHTML=render(p.body).html;hydrate(q('article'))}catch(err){q('article').textContent=err.message}
}
async function listing(){
 const list=await api('list');items=list.rows
 q('#push').hidden=!list.push
 q('#docs').replaceChildren(new Option('글 열기',''),...items.map(x=>new Option((x.draft?'[초안] ':'')+(x.title||x.slug),x.slug)))
 q('#docs').value=current.slug||''
}
function openDoc(p){
 current=p;dirty=false;revision++;clearTimeout(timer)
 for(const k of fields)q('#'+k).value=p[k]||''
 q('#slug').disabled=!!p.slug;q('#docs').value=p.slug||''
 status(p.draft?'비공개 초안':p.slug?(server?'블로그에 반영됨':'예시 글'):'새 초안')
 refresh()
}
function save(action='draft'){
 clearTimeout(timer)
 if(!q('#slug').value)q('#slug').value='post-'+Date.now()
 const p=data(),v=revision
 if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(p.slug)||(!current.slug&&items.some(x=>x.slug===p.slug)))throw Error('중복되거나 잘못된 글 주소입니다.')
 const job=queue.then(async()=>{
 await api(action,p)
 if(v===revision){
 dirty=false;current={...p,published:action==='publish'||p.published, draft:action!=='publish'};q('#slug').disabled=true
 await listing()
 status(action==='publish'?'로컬 반영 완료':server?'비공개 초안 저장됨':temporary?'임시 보관 · .md로 저장하세요':'브라우저에 저장됨')
 }
 })
 queue=job.catch(()=>{})
 return job
}
function error(err){status(err.name==='QuotaExceededError'?'저장 공간 부족 · .md로 저장하세요':err.message)}
const run=f=>async(...args)=>{try{await f(...args)}catch(err){error(err)}}
async function flush(){if(dirty)await save();await queue}
function changed(){
 dirty=true;revision++;status('편집 중');clearTimeout(timer);refresh()
 timer=setTimeout(run(()=>save()),1100)
}
for(const k of fields)q('#'+k).oninput=changed
q('#docs').onchange=run(async ev=>{const slug=ev.target.value;if(!slug)return;await flush();openDoc(await api('get',{slug}))})
if(server){
 const a=q('#managePasswords');a.hidden=false
 a.onclick=run(async e=>{e.preventDefault();await flush();location.href='passwords.html'+(current.slug&&!current.published?'?draft='+encodeURIComponent(current.slug):'')})
}
q('#new').onclick=run(async()=>{await flush();openDoc({date:today(),subject:'Notes'});q('#title').focus()})
q('#save').onclick=run(()=>save())
q('#publish').hidden=q('#backupLabel').hidden=!server
q('#publish').onclick=run(()=>{if(confirm('이 글과 본문 이미지를 공개용 posts 폴더에 저장하고 로컬 블로그를 다시 만듭니다. 계속할까요?'))return save('publish')})
q('#push').onclick=run(async()=>{
 if(dirty||current.draft||!current.published)throw Error('먼저 글을 블로그에 반영하세요.')
 if(confirm(data().title+' 글을 qxxiit/qxxiit.github.io의 master 브랜치에 push하여 공개할까요?')){
 status('전송 중');await api('push',{slug:current.slug});status('전송 완료 · Actions에서 배포 확인')
 }
})
q('#download').onclick=()=>{
 const {slug,body,published,...meta}=data(),a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['---\n',JSON.stringify(meta),'\n---\n',body],{type:'text/markdown'}));a.download=(slug||'draft')+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
q('#md').onchange=run(async ev=>{
 const f=ev.target.files[0];if(!f)return;await flush()
 const text=await f.text(),m=/^---\r?\n(\{.*\})\r?\n---\r?\n([\s\S]*)$/.exec(text)
 openDoc({title:f.name.replace(/\.md$/,''),subject:'Notes',date:today(),...(m?JSON.parse(m[1]):{}),body:m?m[2]:text,slug:'',published:false})
 changed();ev.target.value=''
})
const inserts=[['**','**','강조'],['\n## ','\n','제목'],['[','](https://)','링크'],['\n$$','$$\n','\\sum_{i=1}^n x_i'],['\n```python\n','\n```\n','print(1)'],...['definition','proof','intuition'].map(k=>['\n:::'+k+'[제목]\n','\n:::\n','내용']),['\n<ValueIterationDemo gamma={1} />\n','',''],['\n<DenoiseDemo />\n','','']]
function insert([pre,post='',fallback='']){
 const {selectionStart:a,selectionEnd:b}=body
 const mid=body.value.slice(a,b)||fallback
 body.setRangeText(pre+mid+post,a,b,'end');body.focus();body.setSelectionRange(a+pre.length,a+pre.length+mid.length);changed()
}
document.querySelectorAll('[data-ins]').forEach(b=>b.onclick=()=>insert(inserts[+b.dataset.ins]))
q('#toggle').onclick=ev=>{ev.target.textContent=q('.split').classList.toggle('single')?'미리보기 켜기':'미리보기 끄기'}
const addImage=run(async f=>{if(!/^image\/(webp|png|jpeg|gif|avif)$/.test(f.type))throw Error('PNG, JPEG, WebP, GIF, AVIF만 지원합니다.');insert(['\n![이미지]('+await toData(f)+')\n'])})
q('#image').onchange=ev=>{if(ev.target.files[0])addImage(ev.target.files[0]);ev.target.value=''}
for(const name of ['paste','drop'])body.addEventListener(name,ev=>{const f=(ev.clipboardData||ev.dataTransfer).files[0];if(f){ev.preventDefault();addImage(f)}})
body.ondragover=ev=>ev.preventDefault()
function grid(){
 const h=Math.min(20,+q('#rows').value||2),w=Math.min(10,+q('#cols').value||1)
 const rows=Array.from({length:h},(_,i)=>{
 const r=document.createElement('div')
 for(let j=0;j<w;j++){const x=document.createElement('input');x.value=q('#cells').children[i]?.children[j]?.value||'';x.placeholder=i?'값':'열 '+(j+1);r.append(x)}return r})
 q('#cells').replaceChildren(...rows)
}
q('#table').onclick=()=>{grid();q('dialog').returnValue='';q('dialog').showModal()}
q('#rows').onchange=q('#cols').onchange=grid
q('dialog').onclose=()=>{if(q('dialog').returnValue==='insert'){
 const rows=[...q('#cells').children].map(r=>[...r.children].map(x=>x.value.replaceAll('|','\\|')))
 rows.splice(1,0,rows[0].map(()=>'---'));insert(['\n'+rows.map(row=>'| '+row.join(' | ')+' |').join('\n')+'\n'])
}}
q('#backup').onchange=run(async ev=>{
 const files=[...ev.target.files];if(!files.length)return
 await flush()
 if(!confirm('선택한 폴더의 HTML 글을 로컬 비공개 초안으로 가져옵니다. 같은 주소는 건너뜁니다.'))return
 const report=await importBackup(files,items,p=>api('draft',p))
 await listing();status(report);ev.target.value=''
})
window.onbeforeunload=ev=>{if(dirty){ev.preventDefault();ev.returnValue=''}}
document.onkeydown=ev=>{if((ev.ctrlKey||ev.metaKey)&&['s','b','m'].includes(ev.key)){ev.preventDefault();if(ev.key==='s')q('#save').click();else insert(inserts[ev.key==='b'?0:3])}}
q('#hint').textContent=server?'초안은 .private에 자동 저장됩니다. 블로그 반영은 로컬에만 저장합니다. ⌘S 저장 · ⌘B 굵게 · ⌘M 수식':'오프라인 모드 · 초안은 이 브라우저에 저장됩니다. 중요한 글은 .md로 내려받으세요. 로컬 발행과 티스토리 가져오기는 Start.command에서 사용할 수 있습니다.'
if(temporary&&!server)q('#hint').textContent='현재 브라우저에서는 저장소를 쓸 수 없습니다. 나가기 전에 .md로 저장하세요.'
await listing()
const target=window.editorSlug||new URLSearchParams(location.search).get('slug')
openDoc(target&&items.some(p=>p.slug===target)?await api('get',{slug:target}):{subject:'Notes',date:today()})
