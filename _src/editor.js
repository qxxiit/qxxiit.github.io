const q=s=>document.querySelector(s),body=q('#body'),status=s=>q('#state').textContent=s
const fields=['title','slug','tag','subject','date','summary']
const today=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
const format=q('#format'),paper=q('#visual'),bar=q('#toolbar')
const emptyRich='{"v":1,"children":[{"tag":"p","children":[{"tag":"br"}]}]}'
let current={},items=[],timer,previewTimer,dirty=false,revision=0,queue=Promise.resolve(),original,mode,preview=false
const key='qxxiit:'
let browserStore=null,temporary=false
try{browserStore=window.localStorage}catch{browserStore={};temporary=true}
let initialMath=true
try{initialMath=browserStore?.['qx-auto-math']!=='off'}catch{}
const autoMath=qxAutoButton(q('#autoMath'),initialMath,enabled=>{
 try{browserStore['qx-auto-math']=enabled?'on':'off'}catch{}
})
const visual=typeof document.createRange==='function'?createVisual({
 autoMath,paper,bar,notify:status,onChange:changed,allowLocalMedia:server||seed.length>0,
 onFiles:files=>files?addImages(files):q('#image').click()
}):null
const newDraft=()=>({subject:'Notes',tag:'Notes',date:today(),format:visual?'rich':'text',body:visual?emptyRich:''})
function suggestTitle(p){
 if(p.title?.trim()||!p.body||!['rich','text'].includes(p.format))return ''
 return titleIdea(p.body,p.format)
}
// Opening an old post or editing its title does not convert its body. The
// source snapshot also lets undo restore the exact original Markdown.
function documentData(expand=true){
 if(mode!=='rich')return {format:mode,body:body.value}
 if(!visual.changed)return original
 return {format:'rich',body:expand?visual.expanded():visual.body()}
}
function data(expand=true){return {...Object.fromEntries(fields.map(k=>[k,q('#'+k).value])),published:!!current.published,...documentData(expand)}}
function blankPage(){return visual.empty&&!paper.querySelectorAll('table,hr').length}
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
 const p=data(preview),idea=suggestTitle(p),use=q('#useTitle')
 use.hidden=!idea;use.textContent=idea?'제목으로 쓰기 · '+idea:''
 const rich=mode==='rich'
 const blank=rich&&blankPage()
 paper.classList?.toggle('qx-blank',blank)
 format.disabled=rich&&(visual.changed||original.format==='rich')&&!blank
 format.title=format.disabled?'서식이 있는 글은 원고 파일로 보관하세요.':'편집 방식'
 q('#download').textContent=p.format==='rich'?'원고 파일 저장':'.md 백업'
 if(!preview)return
 q('.view h1').textContent=p.title||'제목 없음'
 q('.view .meta').textContent=p.tag+' · '+p.date
 const article=q('article')
 try{
  // Preview embedded rasters and this blog's own media only.
  article.innerHTML=render(p.body,true,p.format).html
  for(const image of article.querySelectorAll('img[data-private]')){
   const source=image.dataset.private
   if(/^data:image\/(?:png|webp|gif|jpeg|avif);base64,[a-zA-Z0-9+/=]+$/i.test(source)||((server||seed.length)&&/^\.\/media\/p\d+-\d+\.webp$/.test(source)))image.src=source
   else image.replaceWith(document.createTextNode((image.alt||'이미지')+' · 외부 사진은 미리보기에서 제외됩니다.'))
   image.removeAttribute('data-private')
  }
  hydrate(article)
 }catch(err){article.textContent=err.message}
}
function updateMode(){
 markdownMath.reset()
 const rich=mode==='rich',plain=mode==='text'
 format.value=mode
 q('#autoMath').hidden=plain
 q('#markdownTools').hidden=mode!=='markdown'
 q('#downloadText').hidden=!rich&&!plain
 q('#sourceImage').hidden=rich
 paper.hidden=bar.hidden=!rich;body.hidden=rich
 q('#hint').textContent=(server?'이 컴퓨터에 자동 저장됩니다. ':temporary?'나가기 전에 원고 파일로 저장하세요. ':'이 브라우저에 자동 저장됩니다. 중요한 글은 파일로도 보관하세요. ')+
  (rich?'글자를 선택하고 도구를 눌러 보세요. 삽입한 항목은 두 번 클릭해 수정할 수 있어요.':plain?'줄바꿈과 기호를 그대로 표시합니다.':'⌘S 저장 · ⌘B 굵게 · ⌘M 수식')
}
function showPreview(visible){
 preview=visible
 q('.split').classList?.toggle('single',!visible)
 q('#toggle').setAttribute?.('aria-pressed',String(visible))
 q('#toggle').textContent=visible?'미리보기 닫기':'미리보기'
 if(!visible)q('article').replaceChildren()
}
async function listing(){
 const list=await api('list');items=list.rows
 q('#push').hidden=!list.push
 q('#docs').replaceChildren(new Option('글 열기',''),...items.map(x=>new Option((x.draft?'[초안] ':'')+(x.title||x.suggestedTitle||suggestTitle(x)||x.slug),x.slug)))
 q('#docs').value=current.slug||''
}
function openDoc(p){
 const source={format:p.format||'markdown',body:p.body||''}
 let warning=''
 mode=visual?'rich':source.format
 if(visual){
  try{visual.load(source.body,source.format)}
  catch(err){
   if(source.format==='rich')throw err
   // Markdown with external photos still opens safely in its source view.
   mode=source.format;warning=err.message
  }
 }
 current=p;original=source;dirty=false;revision++
 clearTimeout(timer);clearTimeout(previewTimer)
 const subject=q('#subject')
 if(subject.options&&p.subject&&![...subject.options].some(x=>x.value===p.subject))subject.add(new Option(p.subject,p.subject))
 for(const k of fields)q('#'+k).value=p[k]||''
 syncDate()
 body.value=source.format==='rich'?'':source.body
 q('#slug').disabled=!!p.slug;q('#docs').value=p.slug||''
 status(warning||(p.draft?'비공개 초안':p.slug?(server?'블로그에 반영됨':'예시 글'):'새 초안'))
 showPreview(mode!=='rich')
 updateMode();refresh()
 if(!p.slug){if(mode==='rich')visual.focus();else body.focus()}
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
 status(action==='publish'?'로컬 반영 완료':server?'비공개 초안 저장됨':temporary?'임시 보관 · 파일로 저장하세요':'브라우저에 저장됨')
 }
 })
 queue=job.catch(()=>{})
 return job
}
function error(err){status(err.name==='QuotaExceededError'?'저장 공간 부족 · 파일로 저장하세요':err.message)}
const run=f=>async(...args)=>{try{await f(...args)}catch(err){error(err)}}
async function flush(){if(dirty)await save();await queue}
function changed(){
 dirty=true;revision++;status('편집 중');clearTimeout(timer);clearTimeout(previewTimer)
 // Typing, including Korean composition, must stay responsive on long posts.
 if(mode==='rich')previewTimer=setTimeout(run(refresh),preview?220:110)
 else refresh()
 timer=setTimeout(run(()=>save()),1100)
}
for(const k of [...fields,'body'])q('#'+k).oninput=changed
const markdownMath=qxMarkdownMath(autoMath,(from,to,next)=>{
 const previous=body.value
 body.setSelectionRange(from,to)
 document.execCommand?.('insertText',false,next)
 if(body.value===previous){body.setRangeText(next,from,to,'end');changed()}
})
for(const event of ['blur','pointerdown'])body.addEventListener(event,markdownMath.reset)
body.addEventListener('keydown',e=>{if(mode==='markdown')markdownMath(e)})
format.onchange=()=>{
 const next=format.value
 if(next===mode)return
 if(mode==='rich'){
  if((visual.changed||original.format==='rich')&&!blankPage()){
   format.value=mode;status('서식이 있는 글은 원고 파일로 저장하세요.');return
  }
  body.value=!visual.changed&&original.format!=='rich'?original.body:''
 }
 if(next==='rich'){
  if(!visual){format.value=mode;return}
  try{visual.load(body.value,mode)}
  catch(err){format.value=mode;error(err);return}
  original={format:mode,body:body.value}
 }
 mode=next;showPreview(mode!=='rich');updateMode()
 if(mode==='rich'){refresh();visual.focus()}
 else{changed();body.focus()}
}
function dateWarning(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return '발행일을 선택하세요.'
 return value>today()?'미래 날짜를 선택해도 예약되지 않고 GitHub에 올리면 바로 발행돼요.':''
}
function syncDate(){
 const value=q('#date').value,hint=dateWarning(value)
 q('#dateValue').textContent=value||'선택'
 q('#dateHint').hidden=!hint
 q('#dateHint').textContent=hint
}
function showFields(open){
 q('#fields').hidden=!open
 for(const id of ['#settings','#editDate'])q(id).setAttribute('aria-expanded',String(open))
 if(open)syncDate()
}
function editPublicationDate(){showFields(true);q('#date').focus()}
q('#settings').onclick=()=>showFields(q('#fields').hidden)
q('#editDate').onclick=editPublicationDate
q('#date').addEventListener('input',syncDate)
q('#dateToday').onclick=()=>{
 const date=q('#date'),value=today()
 if(date.value!==value){
  date.value=value
  date.dispatchEvent(new Event('input',{bubbles:true}))
 }
 date.focus()
}
function publicationDateLine(){
 const value=q('#date').value
 return ['발행일 '+value,dateWarning(value)].filter(Boolean).join(' · ')
}
q('#useTitle').onclick=()=>{
 const idea=suggestTitle(data())
 if(idea){q('#title').value=idea;changed()}
 q('#title').focus()
}
function checkTitle(){
 if(q('#title').value.trim())return true
 const idea=suggestTitle(data())
 status(idea?'첫 줄을 제목으로 쓰거나 제목을 직접 입력하세요.':'제목을 입력하세요.')
 q(idea?'#useTitle':'#title').focus()
 return false
}
q('#docs').onchange=run(async ev=>{const slug=ev.target.value;if(!slug)return;await flush();openDoc(await api('get',{slug}))})
if(server){
 const a=q('#managePasswords');a.hidden=false
 a.onclick=run(async e=>{e.preventDefault();if((mode==='rich'?!visual.empty:body.value.trim())&&!current.published&&!checkTitle())return;await flush();location.href='passwords.html'+(current.slug&&!current.published?'?draft='+encodeURIComponent(current.slug):'')})
}
q('#new').onclick=run(async()=>{await flush();openDoc(newDraft())})
q('#save').onclick=run(()=>save())
q('#publish').hidden=q('#backupLabel').hidden=!server
q('#publish').onclick=run(()=>{
 if(!checkTitle())return
 if(!q('#date').value||q('#date').validity?.valid===false){editPublicationDate();status('발행일을 확인하세요.');return}
 if(confirm(publicationDateLine()+'\n\n이 글과 본문 이미지를 로컬 블로그에 반영할까요?'))return save('publish')
})
q('#push').onclick=run(async()=>{
 if(dirty||current.draft||!current.published)throw Error('먼저 글을 블로그에 반영하세요.')
 if(confirm(publicationDateLine()+'\n\n'+data().title+' 글을 qxxiit/qxxiit.github.io의 master 브랜치에 push하여 공개할까요?')){
 status('전송 중');await api('push',{slug:current.slug});status('전송 완료 · Actions에서 배포 확인')
 }
})
function exportedText(){
 if(mode!=='rich')return body.value
 // Replace generated equations and controls with a single readable caption.
 const copy=paper.cloneNode(true)
 for(const el of copy.querySelectorAll('[data-qx-node]'))el.replaceWith(richText({v:1,children:[JSON.parse(el.dataset.qxNode)]}))
 for(const img of copy.querySelectorAll('img'))img.replaceWith(img.alt)
 for(const el of copy.querySelectorAll('br'))el.replaceWith('\n')
 for(const el of copy.querySelectorAll('td,th'))if(el.nextElementSibling)el.after('\t')
 for(const el of copy.querySelectorAll('p,div,li,tr,pre,h1,h2,h3,h4,h5,h6,figcaption'))el.after('\n')
 return copy.textContent.replaceAll('\u200b','').replace(/\n$/,'')
}
async function manuscriptFile(post){
 const refs=new Set(),images={}
 checkRichManuscript(post.body,{localImage:n=>refs.add(n.src)})
 for(const ref of refs){
  try{
   const response=await fetch(ref,{credentials:'omit',redirect:'error'})
   if(!response.ok)throw Error()
   const url=await toData(await response.blob())
   if(!url.startsWith('data:image/webp;base64,'))throw Error()
   images[ref]=url.split(',')[1]
  }catch{throw Error('본문에 연결된 사진을 불러올 수 없어요. 사진 파일을 직접 첨부하세요.')}
 }
 return portableRichFile({...post,images})
}
async function download(textOnly){
 const post=data(),{slug,body,published,...meta}=post,a=document.createElement('a')
 const rich=!textOnly&&post.format==='rich'
 const parts=textOnly?[exportedText()]:rich?[await manuscriptFile(post)]:['---\n',JSON.stringify(meta),'\n---\n',body]
 a.href=URL.createObjectURL(new Blob(parts,{type:textOnly?'text/plain':rich?'application/json':'text/markdown'}))
 a.download=(slug||'draft')+(textOnly?'.txt':rich?'.qxxiit':'.md');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
q('#download').onclick=run(()=>download(false))
q('#downloadText').onclick=run(()=>download(true))
q('#md').onchange=run(async ev=>{
 const f=ev.target.files[0];ev.target.value='';if(!f)return
 if(!isWritingFile(f.name)||f.size>24000000)throw Error('24MB 이하의 .qxxiit, .txt 또는 .md 파일을 선택하세요.')
 let draft
 if(/\.qxxiit$/i.test(f.name))draft=fileDraft(f.name,await f.arrayBuffer())
 else{
  const plain=/\.txt$/i.test(f.name),text=await f.text()
  const m=!plain&&/^---\r?\n(\{.*\})\r?\n---\r?\n([\s\S]*)$/.exec(text)
  let meta
  if(m)try{meta=JSON.parse(m[1])}catch{}
  draft={title:f.name.replace(/\.(md|markdown|txt)$/i,''),...meta,format:plain||meta?.format==='text'?'text':'markdown',body:meta?m[2]:text}
 }
 await flush()
 openDoc({...newDraft(),...draft,slug:'',published:false})
 changed()
})
const inserts=[['**','**','강조'],['\n## ','\n','제목'],['[','](https://)','링크'],['\n$$','$$\n','\\sum_{i=1}^n x_i'],['\n```python\n','\n```\n','print(1)'],...['definition','proof','intuition'].map(k=>['\n:::'+k+'[제목]\n','\n:::\n','내용']),['\n<ValueIterationDemo gamma={1} />\n','',''],['\n<DenoiseDemo />\n','','']]
function insert([pre,post='',fallback='']){
 const {selectionStart:a,selectionEnd:b}=body
 const mid=body.value.slice(a,b)||fallback
 body.setRangeText(pre+mid+post,a,b,'end');body.focus();body.setSelectionRange(a+pre.length,a+pre.length+mid.length);changed()
}
document.querySelectorAll('[data-ins]').forEach(b=>b.onclick=()=>insert(inserts[+b.dataset.ins]))
q('#toggle').onclick=run(()=>{showPreview(!preview);refresh()})
const addImages=run(async files=>{
 if(!files.length)return
 const version=revision,urls=[]
 let bytes=0
 for(const file of files){
  if(!/^image\/(webp|png|jpeg|gif|avif)$/.test(file.type)||file.size>12000000)throw Error('12MB 이하의 PNG, JPEG, WebP, GIF, AVIF만 지원합니다.')
  if((bytes+=file.size)>17000000)throw Error('사진을 나누어 첨부하세요.')
  urls.push(await toData(file))
 }
 if(version!==revision)throw Error('글이 바뀌었어요. 이미지를 다시 첨부하세요.')
 if(mode==='rich')visual.insertImages(urls)
 else insert([urls.map(url=>'\n![이미지]('+url+')\n').join('')])
})
q('#image').onchange=ev=>{addImages([...ev.target.files]);ev.target.value=''}
for(const name of ['paste','drop'])body.addEventListener(name,ev=>{
 const files=(ev.clipboardData||ev.dataTransfer).files
 if(files.length){ev.preventDefault();addImages([...files])}
})
body.ondragover=paper.ondragover=ev=>ev.preventDefault()
paper.ondrop=ev=>{ev.preventDefault();if(ev.dataTransfer.files.length)addImages([...ev.dataTransfer.files])}
function grid(){
 const h=Math.min(20,+q('#rows').value||2),w=Math.min(10,+q('#cols').value||1)
 const rows=Array.from({length:h},(_,i)=>{
 const r=document.createElement('div')
 for(let j=0;j<w;j++){const x=document.createElement('input');x.value=q('#cells').children[i]?.children[j]?.value||'';x.placeholder=i?'값':'열 '+(j+1);r.append(x)}return r})
 q('#cells').replaceChildren(...rows)
}
q('#table').onclick=()=>{grid();q('#tableDialog').returnValue='';q('#tableDialog').showModal()}
q('#rows').onchange=q('#cols').onchange=grid
q('#tableDialog').onclose=()=>{if(q('#tableDialog').returnValue==='insert'){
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
document.onkeydown=ev=>{
 if(ev.isComposing||(!ev.ctrlKey&&!ev.metaKey))return
 if(ev.key==='s'){ev.preventDefault();q('#save').click()}
 else if(format.value==='markdown'&&ev.target===body&&['b','m'].includes(ev.key)){
  ev.preventDefault();insert(inserts[ev.key==='b'?0:3])
 }
}
await listing()
const target=window.editorSlug||new URLSearchParams(location.search).get('slug')
openDoc(target&&items.some(p=>p.slug===target)?await api('get',{slug:target}):newDraft())
