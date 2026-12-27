let layoutState=null,layoutBusy=false,layoutDirty=false,confirmLayout=false,revertLayout=false
function layoutValues(){
 return {motto:el('motto').value,bio:el('bio').value,limit:Number(el('limit').value),cover:Number(el('cover').value),pin:el('pin').value,activity:el('activity').checked,cv:el('cv').value,studio:studioPanel.value()}
}
function paintLayout(){
 const c=layoutValues()
 el('previewMotto').textContent=c.motto;el('previewBio').textContent=c.bio
 el('portrait').src=['tea.jpg','light.jpg','violet.jpg','pink.jpg'][c.cover]
 el('previewOrder').textContent='최근 글 '+c.limit+'편'+(c.activity?' · 발행 기록':'')
 el('previewPin').textContent=c.pin&&el('pin').selectedOptions[0]?'고정 · '+el('pin').selectedOptions[0].textContent:''
 const box=el('previewCV')
 try{
  box.innerHTML=render(c.cv,true).html
  for(const image of box.querySelectorAll('img'))image.replaceWith(document.createTextNode(image.alt))
 }catch{box.textContent='CV의 Markdown 형식을 확인하세요.'}
}
function layoutStatus(text=''){
 el('layoutStatus').textContent=text
 for(const name of ['layoutSave','layoutPublish','layoutClose','layoutRevert','layoutInputs','layoutStudio','layoutHomeTab','layoutStudioTab'])el(name).disabled=layoutBusy
 el('layoutPublish').textContent=confirmLayout?'공개 발행':'변경 사항 발행'
 el('layoutRevert').hidden=!layoutDirty
 el('layoutRevert').textContent=revertLayout?'변경 취소 확인':'변경 취소'
}
function layoutChanged(message='편집 중'){
 layoutDirty=true;confirmLayout=false;revertLayout=false;layoutStatus(message)
}
function layoutTab(studio){
 el('layoutHome').hidden=studio;el('layoutStudio').hidden=!studio
 for(const [button,active] of [['layoutHomeTab',!studio],['layoutStudioTab',studio]]){
  el(button).classList.toggle('chosen',active)
  el(button).setAttribute('aria-pressed',String(active))
 }
}
function loadLayout(state){
 layoutState=state;layoutDirty=false;confirmLayout=false;revertLayout=false
 for(const field of ['motto','bio','limit','cv'])el(field).value=state.config[field]
 el('activity').checked=state.config.activity
 el('cover').replaceChildren(...state.covers.map((title,k)=>new Option(title,k)))
 el('cover').value=state.config.cover
 el('pin').replaceChildren(new Option('고정하지 않음',''),...state.pins.map(p=>new Option(p.title,p.slug)))
 el('pin').value=state.config.pin
 studioPanel.load(state.config.studio)
 paintLayout()
}
const showLayout=safeAction(async(studio=false)=>{
 if(working||publishing||loginBusy||layoutBusy||importingImages||el('layout').open)return
 working=true;el('desk').inert=true
 try{
  await flush()
  const state=await api('home')
  loadLayout(state);layoutTab(studio)
  layoutStatus(state.draft?'이 Mac에 보관한 초안입니다.':'')
  el('layout').showModal()
  el('layoutInputs').scrollTop=el('layoutPreview').scrollTop=0
  if(studio)el('studioSearch').focus()
 }finally{working=false;el('desk').inert=false}
})
el('layoutButton').onclick=()=>showLayout(false)
el('studioButton').onclick=()=>showLayout(true)
el('layoutHomeTab').onclick=()=>layoutTab(false)
el('layoutStudioTab').onclick=()=>layoutTab(true)
el('previewCV').onclick=e=>e.preventDefault()
el('layoutInputs').oninput=()=>{layoutChanged();paintLayout()}
el('layoutRevert').onclick=()=>{
 if(layoutBusy||!layoutDirty)return
 if(!revertLayout){
  confirmLayout=false;revertLayout=true
  layoutStatus('홈, CV, Studio에서 마지막 저장 이후 바꾼 내용을 모두 취소합니다. 계속하려면 한 번 더 누르세요.')
  return
 }
 loadLayout(layoutState);layoutStatus('마지막으로 저장한 설정을 불러왔어요.')
}
async function saveLayout(publish=false){
 if(layoutBusy)return false
 if(!layoutDirty&&!publish)return true
 revertLayout=false
 if(!studioPanel.valid())return false
 layoutBusy=true
 layoutStatus(publish?'최신 글과 설정을 확인하고 발행하는 중…':'Mac에 저장하는 중…')
 try{
  const next=await api(publish?'publishHome':'saveHome',{rev:layoutState.rev,input:layoutValues()})
  layoutState={...layoutState,...next};layoutDirty=false;confirmLayout=false
  layoutStatus(publish?'GitHub에 반영했어요. 사이트 갱신까지 잠시 걸립니다.':'Mac에 저장했어요. 공개 사이트는 그대로입니다.')
  return true
 }catch(error){layoutStatus(error.message);confirmLayout=false;return false}
 finally{layoutBusy=false;layoutStatus(el('layoutStatus').textContent)}
}
el('layoutSave').onclick=()=>saveLayout()
el('layoutPublish').onclick=async()=>{
 if(layoutBusy)return
 if(!await saveLayout())return
 if(!auth.connected){openLogin('layout');return}
 if(!confirmLayout){
  confirmLayout=true
  layoutStatus('홈, CV, Studio의 작품과 사진, 링크가 모두 공개됩니다. '+studioPanel.summary()+' 내용을 확인하세요.')
  return
 }
 await saveLayout(true)
}
el('layoutClose').onclick=async()=>{if(!layoutBusy&&await saveLayout())el('layout').close()}
el('layout').oncancel=ev=>{ev.preventDefault();el('layoutClose').click()}

// The studio works on a copy so discarding an incomplete item also restores
// the original image and position. Only an explicit publication changes Pages.
const studioPanel=(()=>{
 const names={scores:'악보',music:'피아노 커버',art:'그림'}
 const links={scores:'악보 링크',music:'연주 영상 링크',art:'작품 링크'}
 const kinds={piano:'피아노',band:'밴드',keyboard:'키보드'}
 const templates={
  scores:{title:'',artist:'',url:'',kind:'piano',wip:false,video:''},
  music:{title:'',artist:'',url:'',time:'',img:''},
  art:{title:'',url:'',img:''}
 }
 const controls={title:'studioTitle',artist:'studioArtist',kind:'studioKind',time:'studioTime',url:'studioURL',video:'studioVideo',wip:'studioWip'}
 const groups=[...el('studioGroups').querySelectorAll('button')]
 const list=el('studioEntries'),search=el('studioSearch'),videos=el('studioPickVideo')
 const positions={scores:0,music:0,art:0}
 let config,section='scores',removed=null
 const entries=()=>config[section]
 const active=()=>entries()[positions[section]]
 const name=item=>item.title.trim()||'제목 없음'
 const host=url=>{try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}}
 const summary=()=>Object.keys(names).map(k=>names[k]+' '+config[k].length+'개').join(' · ')+'.'
 const description=item=>[item.artist,section==='scores'?kinds[item.kind]:item.time,section==='art'?host(item.url):'',item.wip?'작업 중':''].filter(Boolean).join(' · ')
 const element=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n}
 function load(source){
  config=source?structuredClone(source):{intro:'',musescore:'',scores:[],music:[],art:[]}
  section='scores';removed=null
  for(const key of Object.keys(names))positions[key]=0
  el('studioIntro').value=config.intro
  el('studioProfile').value=config.musescore
  el('studioDetails').open=false
  el('studioTrash').hidden=true;search.value=''
  draw();list.scrollTop=0
 }
 function updateRow(button,item,index){
  const badge=element('span',String(index+1).padStart(2,'0'))
  if(item.img){
   const thumb=element('img');thumb.alt='';thumb.src=item.img
   badge.replaceChildren(thumb)
  }
  const info=element('span')
  info.append(element('strong',name(item)),element('small',description(item)))
  button.replaceChildren(badge,info)
  button.setAttribute('aria-pressed',String(active()===item))
 }
 function drawList(){
  for(const b of groups){
   const key=b.dataset.section
   b.textContent=names[key]+' '+config[key].length
   b.setAttribute('aria-pressed',String(section===key));b.classList.toggle('chosen',section===key)
  }
  const scroll=list.scrollTop
  list.replaceChildren()
  const needle=search.value.normalize().trim().toLowerCase()
  entries().forEach((item,index)=>{
   const words=[item.title,description(item),item.url].join(' ').normalize().toLowerCase()
   if(needle&&!words.includes(needle))return
   const b=element('button')
   b.type='button';b.className='studioRow';b.dataset.index=index
   updateRow(b,item,index)
   b.onclick=()=>{
    positions[section]=index
    for(const opt of list.querySelectorAll('button'))opt.setAttribute('aria-pressed',String(opt===b))
    drawEditor()
   }
   list.append(b)
  })
  if(!list.childElementCount)list.append(element('p',needle?'일치하는 작품이 없어요.':'첫 작품을 추가해 보세요.'))
  list.scrollTop=scroll
  el('studioAdd').textContent='＋ '+names[section]
  el('studioAdd').disabled=entries().length>=100
  search.placeholder=section==='art'?'그림 제목 검색':'곡명 또는 아티스트 검색'
 }
 function sample(){
  const item=active()
  if(!item)return
  const thumb=el('studioThumb')
  thumb.hidden=!item.img
  if(item.img){if(thumb.getAttribute('src')!==item.img)thumb.src=item.img}
  else thumb.removeAttribute('src')
  el('studioEyebrow').textContent=names[section]+(item.video?'  ·  연주 영상 연결됨':'')
  el('studioSampleTitle').textContent=name(item)
  el('studioSampleDetail').textContent=[description(item),section!=='art'?host(item.url):''].filter(Boolean).join(' · ')
  const row=list.querySelector('[aria-pressed=true]')
  if(row)updateRow(row,item,positions[section])
  el('studioClear').disabled=!item.img
  el('studioPick').textContent=item.img?'사진 바꾸기':'사진 선택'
 }
 function drawEditor(){
  const item=active(),index=positions[section]
  el('studioInspector').scrollTop=0
  el('studioEmpty').hidden=!!item;el('studioForm').hidden=!item
  if(!item){
   el('studioEmptyHelp').textContent=search.value.trim()?'검색어를 바꿔 보세요.':'왼쪽에서 ＋ '+names[section]+' 버튼을 눌러 추가하세요.'
   return
  }
  el('studioPosition').textContent=names[section]+' '+(index+1)+' / '+entries().length
  el('studioUp').disabled=index===0;el('studioDown').disabled=index===entries().length-1
  el('studioURLLabel').textContent=links[section]
  el('studioCredits').hidden=section==='art'
  el('studioKindField').hidden=el('studioScoreExtras').hidden=section!=='scores'
  el('studioTimeField').hidden=section!=='music'
  el('studioMedia').hidden=section==='scores'
  for(const [k,id] of Object.entries(controls)){
   if(k==='wip')el(id).checked=!!item.wip
   else el(id).value=item[k]||''
  }
  if(section==='scores'){
   const choices=config.music.filter(p=>p.url.trim())
   videos.replaceChildren(new Option('연결하지 않음',''),...choices.map((p,i)=>new Option(name(p),String(i))),new Option('영상 주소 직접 입력','custom'))
   const match=choices.findIndex(p=>p.url.trim()===item.video.trim())
   videos.value=!item.video?'':match===-1?'custom':String(match)
   el('studioVideoField').hidden=videos.value!=='custom'
   videos.onchange=()=>{
    const direct=videos.value==='custom'
    el('studioVideoField').hidden=!direct
    item.video=direct?item.video:videos.value===''?'':choices[+videos.value].url.trim()
    el('studioVideo').value=item.video
    if(direct)el('studioVideo').focus()
    layoutChanged();sample()
   }
  }
  el('studioItemHelp').textContent=section==='scores'?'공개할 악보 링크를 넣으세요. 연주 영상은 기존 커버를 선택하거나 직접 연결할 수 있어요.':
   section==='art'?'그림을 공개한 페이지 주소를 넣으세요. 선택한 사진은 Studio에 함께 공개됩니다.':'영상 주소를 넣고 썸네일을 선택하세요. 재생 시간은 3:45 또는 1:23:45처럼 입력하세요.'
  sample()
 }
 function draw(){
  drawList();drawEditor()
  list.querySelector('[aria-pressed=true]')?.scrollIntoView?.({block:'nearest'})
 }
 function choose(key,index){
  section=key;positions[key]=Math.max(0,index);search.value='';draw()
 }
 function change(field,value){
  const item=active()
  if(!item||!Object.hasOwn(item,field))return
  item[field]=value
  layoutChanged();sample()
 }
 groups.forEach(b=>{b.onclick=()=>choose(b.dataset.section,positions[b.dataset.section])})
 search.oninput=()=>{
  drawList()
  if(!list.querySelector('[aria-pressed=true]')){
   const first=list.querySelector('button')
   if(first)first.click()
   else{positions[section]=-1;drawEditor()}
  }
 }
 for(const [key,id] of Object.entries(controls)){
  if(key==='wip')el(id).onchange=()=>change(key,el(id).checked)
  else if(key==='kind')el(id).onchange=()=>change(key,el(id).value)
  else el(id).oninput=()=>change(key,el(id).value)
 }
 for(const [id,k] of [['studioIntro','intro'],['studioProfile','musescore']]){
  el(id).oninput=()=>{config[k]=el(id).value;layoutChanged()}
 }
 el('studioAdd').onclick=()=>{
  if(entries().length>=100)return
  const index=entries().push({...templates[section]})-1
  choose(section,index);layoutChanged('새 '+names[section]+'의 제목과 링크를 입력하세요.')
  el('studioTitle').focus()
 }
 function move(by){
  const index=positions[section],next=index+by
  if(!active()||next<0||next>=entries().length)return
  const item=entries().splice(index,1)[0]
  entries().splice(next,0,item)
  choose(section,next);layoutChanged('사이트에 표시할 순서를 변경했어요.')
 }
 el('studioUp').onclick=()=>move(-1);el('studioDown').onclick=()=>move(1)
 el('studioRemove').onclick=()=>{
  if(!active())return
  const index=positions[section]
  removed={item:entries().splice(index,1)[0],section,index}
  el('studioRemoved').textContent=name(removed.item)+' 삭제됨'
  el('studioTrash').hidden=false
  choose(section,Math.max(0,Math.min(index,entries().length-1)))
  layoutChanged('목록에서 뺐어요. 다른 원고와 원본 파일은 그대로입니다.')
 }
 el('studioUndo').onclick=()=>{
  if(!removed)return
  if(config[removed.section].length>=100){layoutStatus('작품이 100개예요. 한 개를 뺀 뒤 복구하세요.');return}
  config[removed.section].splice(removed.index,0,removed.item)
  choose(removed.section,removed.index)
  removed=null;el('studioTrash').hidden=true;layoutChanged('목록으로 복구했어요.')
 }
 el('studioPick').onclick=()=>el('studioFile').click()
 el('studioClear').onclick=()=>change('img','')
 // Decode and re-encode the preview so the original metadata and full-size
 // artwork never enter the Studio setting or the public Git repository.
 async function thumbnail(file){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)||!file.size||file.size>24000000)throw Error('24MB 이하의 JPEG, PNG, WebP 사진을 선택하세요.')
  const img=new Image()
  img.src=await asDataURL(file)
  try{await img.decode()}catch{throw Error('사진을 읽을 수 없어요. 다른 파일을 선택하세요.')}
  const ratio=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight))
  const canvas=element('canvas')
  canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio))
  canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio))
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('썸네일을 만들지 못했어요.')
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  if(file.type!=='image/jpeg'){
   const png=canvas.toDataURL('image/png')
   if(png.startsWith('data:image/png;')&&png.length<=800000)return png
  }
  ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  const jpeg=canvas.toDataURL('image/jpeg',.86)
  if(!jpeg.startsWith('data:image/jpeg;')||jpeg.length>2000000)throw Error('사진이 너무 커요. 작은 사진을 선택하세요.')
  return jpeg
 }
 async function importThumb(file){
  if(!file||layoutBusy||!active()||section==='scores')return
  const item=active()
  layoutBusy=true;layoutStatus('사진을 줄이고 있어요…')
  try{
   const img=await thumbnail(file)
   const total=[...config.art,...config.music].reduce((n,x)=>n+(x===item?img.length:x.img.startsWith('data:')?x.img.length:0),0)
   if(total>8000000)throw Error('Studio 썸네일 용량 한도에 도달했어요. 작은 사진을 선택하세요.')
   if(item===active())change('img',img)
  }catch(error){layoutStatus(error.message)}
  finally{layoutBusy=false;layoutStatus(el('layoutStatus').textContent)}
 }
 el('studioFile').onchange=()=>{
  const file=el('studioFile').files[0];el('studioFile').value=''
  return importThumb(file)
 }
 const inspector=el('studioInspector')
 const acceptsPhoto=()=>!layoutBusy&&section!=='scores'&&active()
 inspector.ondragover=ev=>{
  if(!acceptsPhoto()||!Array.from(ev.dataTransfer.types).includes('Files'))return
  ev.preventDefault();inspector.classList.add('studioDropping')
 }
 inspector.ondragleave=ev=>{
  if(!inspector.contains(ev.relatedTarget))inspector.classList.remove('studioDropping')
 }
 inspector.ondrop=ev=>{
  inspector.classList.remove('studioDropping')
  if(!acceptsPhoto()||!ev.dataTransfer.files.length)return
  ev.preventDefault()
  if(ev.dataTransfer.files.length>1){layoutStatus('썸네일은 한 장만 선택하세요.');return}
  return importThumb(ev.dataTransfer.files[0])
 }
 el('layoutStudio').onpaste=ev=>{
  if(!acceptsPhoto()||ev.clipboardData.getData('text/plain'))return
  const file=ev.clipboardData.files[0]
  if(!file?.type.startsWith('image/'))return
  ev.preventDefault();return importThumb(file)
 }
 function validURL(value){
  try{
   const url=new URL(value)
   return url.protocol==='https:'&&/^https:\/\/[^/]/i.test(value)&&!url.username&&!url.password&&!/[\s\\<>"']/.test(value)
  }catch{return false}
 }
 function valid(){
  if(!config)return true
  const fail=(id,message)=>{
   layoutTab(true);layoutStatus(message);el(id).focus();return false
  }
  if(config.musescore.trim()&&!validURL(config.musescore.trim())){
   el('studioDetails').open=true;return fail('studioProfile','MuseScore 프로필 주소를 https://로 입력하세요.')
  }
  for(const key of Object.keys(names)){
   for(const [i,item] of config[key].entries()){
    const itemError=(id,why)=>{
     choose(key,i)
     return fail(id,names[key]+' '+(i+1)+'번의 '+why)
    }
    if(!item.title.trim())return itemError('studioTitle','제목을 입력하세요.')
    if(!validURL(item.url.trim()))return itemError('studioURL','링크를 https://로 입력하세요.')
    if(item.video?.trim()&&!validURL(item.video.trim()))return itemError('studioVideo','연주 영상 주소를 확인하세요.')
    if(item.time?.trim()&&!/^(?:\d{1,3}:|(?:\d{1,2}:)[0-5]\d:)[0-5]\d$/.test(item.time.trim()))return itemError('studioTime','재생 시간을 3:45 또는 1:23:45처럼 입력하세요.')
   }
  }
  return true
 }
 return {load,valid,summary,value:()=>config}
})()
