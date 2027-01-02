let layoutState=null,layoutBusy=false,layoutDirty=false,confirmLayout=false,revertLayout=false
let layoutCheckpoint=null,layoutWriting=null,layoutTimer,layoutGeneration=0,layoutComposing=false
let layoutConflict=false
const profileFields={github:'homeGitHub',youtube:'homeYouTube',instagram:'homeInstagram',art:'homeArt'}
const homeTitles={headline:'homeHeadline',recentTitle:'recentTitle',workTitle:'workTitle',studioTitle:'studioTitleHome',activityTitle:'activityTitle'}
const homeFields={...homeTitles,...profileFields,cvEmail:'cvEmail'}
const layoutTabs=[...el('layoutTabs').querySelectorAll('button[data-view]')]
function homepageValues(){
 const titles=Object.fromEntries(Object.entries(homeFields).map(([k,id])=>[k,el(id).value]))
 return {...titles,showWork:el('showWork').checked,showStudio:el('showStudio').checked,workLimit:Number(el('workLimit').value)}
}
function layoutValues(){
 return {motto:el('motto').value,bio:el('bio').value,limit:Number(el('limit').value),cover:Number(el('cover').value),pin:el('pin').value,activity:el('activity').checked,cv:el('cv').value,studio:studioPanel.value(),pages:pagePanel.value(),homepage:homepageValues()}
}
// Keep names and other author text separate from translatable UI labels.
function authoredOption(text,value){return Object.assign(new Option(text,value),{translate:false})}
function paintLayout(){
 const c=layoutValues()
 el('previewMotto').textContent=c.motto;el('previewBio').textContent=c.bio
 const h=c.homepage
 el('previewHeadline').textContent=h.headline
 el('profilePreview').textContent=['GitHub','YouTube','Instagram','Art'].filter(k=>h[k.toLowerCase()].trim()).concat('CV ↗').join('   ·   ')
 el('homeIdentity').textContent=[c.pages.about.name,c.pages.about.byline].filter(Boolean).join(' · ')
 el('previewOrder').textContent=[h.recentTitle+' ('+c.limit+')',h.showWork&&h.workTitle,h.showStudio&&h.studioTitle,c.activity&&h.activityTitle].filter(Boolean).join(' · ')
 el('previewPin').textContent=c.pin&&el('pin').selectedOptions[0]?'고정 · '+el('pin').selectedOptions[0].textContent:''
 el('previewEmail').textContent=h.cvEmail.trim()
 const box=el('previewCV')
 try{
  box.innerHTML=render(c.cv,true).html
  for(const image of box.querySelectorAll('img'))image.replaceWith(document.createTextNode(image.alt))
 }catch{box.textContent='CV의 Markdown 형식을 확인하세요.'}
}
function layoutStatus(text=''){
 const output=el('layoutStatus')
 if(output.textContent!==text)output.textContent=text
 for(const name of ['layoutSave','layoutPublish','layoutClose','layoutRevert','layoutInputs','layoutStudio','layoutPages'])el(name).disabled=layoutBusy
 for(const button of layoutTabs)button.disabled=layoutBusy
 el('layoutPublish').textContent=confirmLayout?'공개 발행':'변경 사항 발행'
 el('layoutRevert').hidden=!layoutConflict&&!layoutDirty&&layoutState===layoutCheckpoint
 el('layoutRevert').textContent=layoutConflict?(revertLayout?'다시 읽기 확인':'다시 읽기'):(revertLayout?'변경 취소 확인':'변경 취소')
}
function layoutChanged(message='편집 중 · 자동 저장 대기'){
 layoutGeneration++
 layoutDirty=true;confirmLayout=false;revertLayout=false;layoutStatus(message)
 activeDocument()
 queueLayoutSave()
}
function queueLayoutSave(){
 clearTimeout(layoutTimer)
 if(!closing&&layoutDirty&&!layoutComposing&&!revertLayout)layoutTimer=setTimeout(autosaveLayout,1000)
}
el('layout').addEventListener('compositionstart',()=>{
 layoutComposing=true;clearTimeout(layoutTimer)
})
el('layout').addEventListener('compositionend',()=>{
 layoutComposing=false;queueLayoutSave()
})
// A post may have been withdrawn or renamed by another tab while this
// window was editing the home page. Merge independent settings, treating
// ordered lists as indivisible. Undo must keep the other tab's changes.
function mergeLayout(base,local,latest,undo=false){
 const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b)
 const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
 const merge=(before,mine,theirs)=>{
  if(same(before,theirs))return mine
  if(same(before,mine)||same(mine,theirs))return theirs
  if([before,mine,theirs].every(record)){
   const result={...mine}
   for(const key of new Set([...Object.keys(before),...Object.keys(theirs)])){
    const value=merge(before[key],mine[key],theirs[key])
    if(value===undefined)delete result[key]
    else result[key]=value
   }
   return result
  }
  if(!undo)throw Error('다른 창에서도 같은 항목을 수정했어요. 입력한 내용을 복사한 뒤 다시 읽기를 누르세요.')
  return theirs
 }
 return merge(base,local,latest)
}
async function writeLayout(publish=false,undo=false){
 const generation=layoutGeneration
 const submit=()=>api(publish?'publishHome':'saveHome',{
  rev:layoutState.rev,version:layoutState.version,input:undo?layoutCheckpoint.config:layoutValues()
 })
 let next
 try{next=await submit()}
 catch(error){
  if(error.message!=='다른 창에서 설정을 바꿨어요. 다시 열어 주세요.')throw error
  const latest=await api('home')
  // A newer keystroke has its own autosave. Never redraw over it or an IME.
  if(layoutGeneration!==generation||layoutComposing)throw error
  const mine=layoutValues(),base=layoutState.config
  let merged
  try{merged=mergeLayout(base,mine,latest.config)}
  catch(conflict){
   if(!layoutConflict)revertLayout=false
   layoutConflict=true;confirmLayout=false
   throw conflict
  }
  const checkpoint=mergeLayout(base,layoutCheckpoint.config,latest.config,true)
  layoutCheckpoint={...latest,config:checkpoint}
  layoutState=latest;layoutConflict=false;confirmLayout=false
  showLayoutValues({...latest,config:merged},mine)
  // A previously confirmed publication did not cover the incoming changes.
  if(publish)throw Error('다른 창의 변경을 반영했어요. 내용을 확인한 뒤 다시 발행하세요.')
  next=await submit()
 }
 // Always advance the on-disk revision, even if the user has kept typing.
 layoutState={...layoutState,...next}
 if(layoutGeneration===generation){layoutDirty=false;activeDocument()}
 return next
}
function autosaveLayout(){
 if(closing||!layoutDirty||layoutComposing||revertLayout)return
 if(layoutBusy||layoutWriting){queueLayoutSave();return}
 const generation=layoutGeneration
 const report=message=>{
  if(generation===layoutGeneration&&!layoutBusy&&!revertLayout)layoutStatus(message)
 }
 // The engine validates the whole draft. Interactive validation switches
 // pages and focuses the invalid field, so reserve it for manual saves.
 layoutStatus('이 Mac에 자동 저장 중…')
 layoutWriting=writeLayout().then(
  ()=>report('이 Mac에 자동 저장했어요. 공개 사이트는 그대로입니다.'),
  error=>report('자동 저장 보류 · '+error.message)
 ).finally(()=>{layoutWriting=null})
}
function layoutTab(target){
 const key=target===false?'home':target===true?'works':target
 el('layoutHome').hidden=key!=='home'
 el('layoutStudio').hidden=key!=='works'
 el('layoutPages').hidden=['home','works'].includes(key)
 if(key==='home')paintLayout()
 if(!el('layoutPages').hidden)pagePanel.show(key)
 for(const button of layoutTabs){
  const active=button.dataset.view===key
  button.classList.toggle('chosen',active)
  button.setAttribute('aria-pressed',String(active))
 }
}
function loadLayout(state){
 clearTimeout(layoutTimer)
 layoutCheckpoint=state;layoutComposing=false
 layoutState=state;layoutDirty=false;confirmLayout=false;revertLayout=false;layoutConflict=false
 activeDocument()
 showLayoutValues(state)
}
function showLayoutValues(state,previous){
 for(const field of ['motto','bio','limit','cv'])if(previous?.[field]!==state.config[field])el(field).value=state.config[field]
 el('activity').checked=state.config.activity
 el('pin').replaceChildren(new Option('고정하지 않음',''),...state.pins.map(p=>authoredOption(p.title,p.slug)))
 el('pin').value=state.config.pin
 if(!previous||previous.studio!==state.config.studio||previous.cover!==state.config.cover)studioPanel.load(state.config.studio,state.config.cover)
 pagePanel.load(state.config.pages,state.pins,state.guideLinks)
 const h=state.config.homepage
 for(const [k,id] of Object.entries(homeFields))el(id).value=h[k]??''
 for(const id of ['showWork','showStudio'])el(id).checked=h[id]
 el('workLimit').value=h.workLimit
 paintLayout()
}
const showLayout=safeAction(async(studio=false)=>{
 if(closing||working||publishing||loginBusy||layoutBusy||importingImages)return
 if(el('layout').open){
  if(!layoutComposing&&!el('login').open)layoutTab(studio)
  return
 }
 if(document.querySelector('dialog[open]')){
  toast('열려 있는 창을 닫은 뒤 페이지 편집을 다시 열어 주세요.')
  return
 }
 working=true;el('desk').inert=true
 try{
  await flush()
  // Page settings share one revision. Only the library owns their editor.
  if(articleWindow){post('manageLayout',{studio:!!studio});return}
  const state=await api('home')
  loadLayout(state);layoutTab(studio)
  layoutStatus(state.draft?'이 Mac에 보관한 초안입니다.':'')
  el('layout').showModal()
  el('layoutInputs').scrollTop=el('layoutPreview').scrollTop=0
  if(studio)el('studioSearch').focus()
 }finally{working=false;el('desk').inert=false}
})
window.manageLayout=studio=>showLayout(!!studio)
el('layoutButton').onclick=()=>showLayout(false)
el('studioButton').onclick=()=>showLayout(true)
for(const button of layoutTabs)button.onclick=()=>layoutTab(button.dataset.view)
el('previewCV').onclick=e=>e.preventDefault()
el('layoutInputs').oninput=ev=>{
 if(ev.target===el('cover'))return
 layoutChanged();paintLayout()
}
el('layoutRevert').onclick=async()=>{
 if(layoutBusy||layoutComposing||(!layoutConflict&&!layoutDirty&&layoutState===layoutCheckpoint))return
 clearTimeout(layoutTimer)
 if(!revertLayout){
  confirmLayout=false;revertLayout=true
  layoutStatus(layoutConflict?'한 번 더 누르면 이 창의 미저장 변경을 버리고 최신 설정을 다시 읽습니다.':'창을 열거나 직접 저장한 이후의 변경을 자동 저장분까지 되돌립니다. 한 번 더 누르세요.')
  return
 }
 const reload=layoutConflict
 layoutBusy=true;layoutStatus('변경 사항을 되돌리는 중…')
 try{
  if(layoutWriting)await layoutWriting
  if(reload){loadLayout(await api('home'));layoutStatus('최신 설정을 다시 읽었어요.');return}
  if(layoutState!==layoutCheckpoint)await writeLayout(false,true)
  loadLayout(layoutState);layoutStatus('페이지와 작품을 되돌렸어요.')
 }catch(error){revertLayout=false;layoutStatus(error.message)}
 finally{layoutBusy=false;layoutStatus(el('layoutStatus').textContent)}
}
async function saveLayout(publish=false){
 if(layoutBusy||layoutComposing)return false
 clearTimeout(layoutTimer)
 revertLayout=false
 if(!layoutDirty&&!publish){
  if(layoutCheckpoint!==layoutState){
   layoutCheckpoint=layoutState;layoutStatus('이 Mac에 저장했어요. 공개 사이트는 그대로입니다.')
  }
  return true
 }
 if(!pagePanel.valid()||!studioPanel.valid())return false
 const fail=(id,message)=>{
  layoutTab('home');layoutStatus(message)
  const group=el(id).closest('details')
  if(group)group.open=true
  el(id).focus();return false
 }
 for(const id of ['bio','cv',...Object.values(homeTitles)])if(!el(id).value.trim())return fail(id,'빈 항목을 채워 주세요.')
 const email=el('cvEmail').value.trim()
 if(email&&!/^[a-zA-Z0-9_+.-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(email))return fail('cvEmail','CV에 공개할 이메일 주소를 확인하거나 비워 두세요.')
 for(const id of Object.values(profileFields)){
  const url=el(id).value.trim()
  if(!url)continue
  try{
   const u=new URL(url)
   if(!/^https:\/\/[^/]/i.test(url)||/[\s\\<>"']/.test(url)||u.username||u.password)throw Error()
  }catch{return fail(id,'https://로 시작하는 프로필 링크를 입력하거나 비워 두세요.')}
 }
 for(const id of ['limit','workLimit'])if(!el(id).value||!el(id).checkValidity())return fail(id,'표시할 개수를 '+el(id).min+'~12 사이의 정수로 입력하세요.')
 layoutBusy=true
 layoutStatus(publish?'최신 글과 설정을 확인하고 발행하는 중…':'Mac에 저장하는 중…')
 try{
  if(layoutWriting)await layoutWriting
  if(layoutDirty||publish)await writeLayout(publish)
  if(layoutDirty)return false
  layoutCheckpoint=layoutState;confirmLayout=false
  layoutStatus(publish?publicationMessage(layoutState,'GitHub에 반영했어요. 사이트 갱신까지 잠시 걸립니다.'):'Mac에 저장했어요. 공개 사이트는 그대로입니다.')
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
  layoutStatus('모든 페이지의 저장된 변경 사항과 작품을 함께 발행합니다. '+studioPanel.summary()+' 내용을 확인하세요.')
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
 const headings={scores:['scoreHeading','Sheet music'],music:['musicHeading','Piano covers'],art:['artHeading','Illustration']}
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
 let config,section='scores',removed=null,featured=null
 const entries=()=>config[section]
 const active=()=>entries()[positions[section]]
 const name=item=>item.title.trim()||'제목 없음'
 function showTitle(target,item){
  target.translate=!item.title.trim()
  target.textContent=name(item)
 }
 const heading=()=>{
  const [key,fallback]=headings[section]
  return config[key]?.trim()||fallback
 }
 const host=url=>{try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}}
 const summary=()=>Object.keys(names).map(k=>names[k]+' '+config[k].length+'개').join(' · ')+'.'
 const description=item=>[item.artist,section==='scores'?kinds[item.kind]:item.time,section==='art'?host(item.url):'',item.wip?'작업 중':'']
 function describe(target,item,prefix='',suffix=''){
  target.replaceChildren()
  const parts=[prefix,...description(item),suffix]
  for(const [i,text] of parts.entries()){
   if(!text)continue
   const label=element('span',text)
   if(i===1)label.translate=false // artist
   if(target.firstChild)target.append(' · ')
   target.append(label)
  }
 }
 const element=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n}
 // References survive renames, URL edits, duplicate titles and reordering.
 // Persist the index in the full art list, including unfinished and link-only works.
 const canFeature=item=>!!item?.img&&!item.wip
 function syncCover(){
  const cover=el('cover'),portrait=el('portrait'),options=[]
  if(!canFeature(featured)||!config.art.includes(featured))featured=config.art.find(canFeature)||null
  config.art.forEach((a,i)=>{
   if(canFeature(a))options.push(authoredOption(name(a),String(i)))
  })
  cover.disabled=!featured
  cover.replaceChildren(...(featured?options:[new Option('표지로 쓸 수 있는 그림이 없어요','0')]))
  cover.value=String(featured?config.art.indexOf(featured):0)
  el('editArtwork').textContent=featured?'그림 제목 수정':'그림 편집'
  el('editPortrait').hidden=!featured
  if(featured){
   if(portrait.getAttribute('src')!==featured.img)portrait.src=featured.img
   showTitle(el('portraitTitle'),featured)
   el('editPortrait').setAttribute('aria-label','대표 그림 편집 · '+name(featured))
  }else{
   portrait.removeAttribute('src')
   el('portraitTitle').textContent=''
  }
 }
 function pickCover(item){
  if(!canFeature(item)||item===featured)return
  featured=item
  if(removed)removed.wasFeatured=false
  syncCover()
  if(section==='art'){drawList();sample()}
  layoutChanged('홈 대표 그림을 바꿨어요.')
 }
 function focusTitle(){
  el('studioTitle').focus();el('studioTitle').select()
 }
 el('cover').oninput=el('cover').onchange=()=>pickCover(config.art[Number(el('cover').value)])
 function editArt(item=config.art[positions.art]||config.art[0]){
  if(layoutBusy)return
  layoutTab(true);choose('art',config.art.indexOf(item))
  if(active())focusTitle()
  else el('studioUpload').focus()
 }
 el('editArtwork').onclick=el('editPortrait').onclick=()=>editArt(featured)
 el('studioFeature').onclick=()=>pickCover(active())
 el('studioRename').onclick=focusTitle
 function load(source,cover){
  config=source?structuredClone(source):{intro:'',musescore:'',scores:[],music:[],art:[]}
  featured=config.art[cover]
  syncCover()
  section='scores';removed=null
  for(const key of Object.keys(names))positions[key]=0
  el('studioIntro').value=config.intro
  el('studioProfile').value=config.musescore
  el('studioDetails').open=false
  el('studioTrash').hidden=true;search.value=''
  draw();list.scrollTop=0
 }
 function updateRow(button,item,index){
  // Editing a title should never reload the artwork on each keystroke.
  if(!button.firstElementChild){
   const info=element('span')
   info.append(element('strong'),element('small'))
   button.append(element('span'),info)
  }
  const badge=button.firstElementChild
  if(item.img){
   const thumb=badge.firstElementChild||element('img')
   thumb.alt=''
   if(thumb.getAttribute('src')!==item.img)thumb.src=item.img
   if(!thumb.parentElement)badge.replaceChildren(thumb)
  }else badge.textContent=String(index+1).padStart(2,'0')
  showTitle(button.querySelector('strong'),item)
  describe(button.querySelector('small'),item,item===featured?'홈 대표':'')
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
   const details=description(item)
   const terms=details.filter(Boolean).map(term=>window.editorTranslations?.[term])
   const words=[item.title,...details,...terms,item.url].join(' ').normalize().toLowerCase()
   if(needle&&!words.includes(needle))return
   const b=element('button')
   b.type='button';b.className='studioRow';b.dataset.index=index
   updateRow(b,item,index)
   b.onclick=()=>{
    positions[section]=index
    for(const opt of list.querySelectorAll('button'))opt.setAttribute('aria-pressed',String(opt===b))
    drawEditor()
   }
   b.ondblclick=focusTitle
   list.append(b)
  })
  if(!list.childElementCount)list.append(element('p',needle?'일치하는 작품이 없어요.':'첫 작품을 추가해 보세요.'))
  list.scrollTop=scroll
  el('studioUpload').hidden=section!=='art'
  el('studioUpload').disabled=config.art.length>=100
  el('studioAdd').textContent=section==='art'?'링크 추가':'＋ '+names[section]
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
  el('studioEyebrow').replaceChildren(Object.assign(element('span',heading()),{translate:false}))
  if(item.video)el('studioEyebrow').append('  ·  연주 영상 연결됨')
  showTitle(el('studioSampleTitle'),item)
  el('studioRename').setAttribute('aria-label','제목 수정 · '+name(item))
  describe(el('studioSampleDetail'),item,'',section!=='art'?host(item.url):'')
  const row=list.querySelector('[aria-pressed=true]')
  if(row)updateRow(row,item,positions[section])
  el('studioClear').disabled=!item.img
  el('studioPick').textContent=item.img?'이미지 바꾸기':'이미지 선택'
  el('studioURLLabel').textContent=section==='art'&&item.img?'작품 링크 (선택)':links[section]
  const feature=el('studioFeature')
  feature.hidden=section!=='art'
  feature.disabled=!canFeature(item)||item===featured
  feature.setAttribute('aria-pressed',String(item===featured))
  feature.textContent=item===featured?'✓ 홈 대표 그림':'홈 대표 그림으로'
  feature.title=item.wip?'작업 중인 그림은 Studio에만 표시돼요.':item.img?'홈에 처음 표시될 그림':'먼저 사진을 선택하세요.'
 }
 function drawEditor(){
  const item=active(),index=positions[section]
  el('studioInspector').scrollTop=0
  el('studioEmpty').hidden=!!item;el('studioForm').hidden=!item
  if(!item){
   el('studioEmptyHelp').textContent=search.value.trim()?'검색어를 바꿔 보세요.':section==='art'?'그림 업로드를 누르거나 여기에 이미지를 놓으세요.':'왼쪽에서 ＋ '+names[section]+' 버튼을 눌러 추가하세요.'
   return
  }
  el('studioPosition').textContent=names[section]+' '+(index+1)+' / '+entries().length
  el('studioUp').disabled=index===0;el('studioDown').disabled=index===entries().length-1
  el('studioTitleLabel').textContent=names[section]+' 제목'
  el('studioCredits').hidden=section==='art'
  el('studioKindField').hidden=el('studioScoreExtras').hidden=section!=='scores'
  el('studioWipField').hidden=section==='music'
  el('studioWipLabel').textContent=section==='art'?'작업 중 · 홈 표지에서 제외':'작업 중으로 표시'
  el('studioTimeField').hidden=section!=='music'
  el('studioMedia').hidden=section==='scores'
  for(const [k,id] of Object.entries(controls)){
   if(k==='wip')el(id).checked=!!item.wip
   else el(id).value=item[k]||''
  }
  if(section==='scores'){
   const choices=config.music.filter(p=>p.url.trim())
   videos.replaceChildren(new Option('연결하지 않음',''),...choices.map((p,i)=>authoredOption(name(p),String(i))),new Option('영상 주소 직접 입력','custom'))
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
   section==='art'?'새 그림은 왼쪽 목록에 끌어다 놓으세요. 이곳에 놓으면 선택한 이미지를 교체합니다. 링크를 비우면 발행한 이미지가 열려요.':'영상 주소를 넣고 썸네일을 선택하세요. 재생 시간은 3:45 또는 1:23:45처럼 입력하세요.'
  sample()
 }
 function draw(){
  const fallback=headings[section][1]
  el('studioHeadingLabel').textContent=names[section]+' 섹션 제목'
  el('studioHeading').placeholder=fallback
  el('studioHeading').value=heading()
  el('studioHeadingReset').disabled=heading()===fallback
  drawList();drawEditor()
  list.querySelector('[aria-pressed=true]')?.scrollIntoView?.({block:'nearest'})
 }
 function choose(key,index){
  section=key;positions[key]=Math.max(0,index);search.value='';draw()
 }
 function change(field,value){
  const item=active()
  const artStatus=section==='art'&&field==='wip'
  if(!item||(!artStatus&&!Object.hasOwn(item,field)))return
  if(artStatus&&!value)delete item.wip
  else item[field]=value
  if(artStatus||section==='art'&&field==='img'){
   syncCover();drawList()
  }else if(section==='art'&&field==='title'&&canFeature(item)){
   const choice=el('cover').querySelector('option[value="'+positions.art+'"]')
   if(choice)showTitle(choice,item)
   if(featured===item){
    showTitle(el('portraitTitle'),item)
    el('editPortrait').setAttribute('aria-label','대표 그림 편집 · '+name(item))
   }
  }
  layoutChanged();sample()
 }
 el('studioHeading').oninput=()=>{
  const [key,fallback]=headings[section]
  const title=el('studioHeading').value.trim()
  if(!title||title===fallback)delete config[key]
  else config[key]=title
  el('studioHeadingReset').disabled=heading()===fallback&&!!title
  layoutChanged();sample()
 }
 el('studioHeading').onblur=()=>{el('studioHeading').value=heading()}
 el('studioHeadingReset').onclick=()=>{
  el('studioHeading').value=headings[section][1]
  el('studioHeading').oninput()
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
  if(section==='art')syncCover()
  choose(section,next);layoutChanged('사이트에 표시할 순서를 변경했어요.')
 }
 el('studioUp').onclick=()=>move(-1);el('studioDown').onclick=()=>move(1)
 el('studioRemove').onclick=()=>{
  if(!active())return
  const index=positions[section]
  removed={wasFeatured:active()===featured,item:entries().splice(index,1)[0],section,index}
  if(section==='art')syncCover()
  el('studioRemoved').textContent=name(removed.item)+' 삭제됨'
  el('studioTrash').hidden=false
  choose(section,Math.max(0,Math.min(index,entries().length-1)))
  layoutChanged('목록에서 뺐어요. 다른 원고와 원본 파일은 그대로입니다.')
 }
 el('studioUndo').onclick=()=>{
  if(!removed)return
  if(config[removed.section].length>=100){layoutStatus('작품이 100개예요. 한 개를 뺀 뒤 복구하세요.');return}
  config[removed.section].splice(removed.index,0,removed.item)
  if(removed.wasFeatured)featured=removed.item
  if(removed.section==='art')syncCover()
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
 async function importThumb(file,add=false){
  if(!file||layoutBusy||closing||!el('layout').open)return
  if(add&&config.art.length>=100){layoutStatus('그림은 100개까지 등록할 수 있어요.');return}
  if(!add&&(!active()||section==='scores'))return
  const item=add?null:active()
  layoutBusy=true;layoutStatus('사진을 줄이고 있어요…')
  try{
   const img=await thumbnail(file)
   const total=[...config.art,...config.music].reduce((n,x)=>n+(x!==item&&x.img.startsWith('data:')?x.img.length:0),img.length)
   if(total>8000000)throw Error('Studio 썸네일 용량 한도에 도달했어요. 작은 사진을 선택하세요.')
   if(add){
    // Stage only the resized image. Neither a private filename nor its path
    // should become public as the default title of a newly imported piece.
    const art={title:'그림 '+(config.art.length+1),img,url:''}
    config.art.unshift(art)
    syncCover()
    layoutTab(true);choose('art',0)
    layoutChanged('그림을 추가했어요. 제목을 입력한 뒤 변경 사항을 발행하세요.')
   }else if(item===active())change('img',img)
  }catch(error){layoutStatus(error.message);return}
  finally{layoutBusy=false;layoutStatus(el('layoutStatus').textContent)}
  if(add)focusTitle()
 }
 function uploadArt(){if(!layoutBusy)el('studioUploadFile').click()}
 el('studioUpload').onclick=uploadArt
 for(const [id,add] of [['studioUploadFile',true],['studioFile',false]]){
  const input=el(id)
  input.onchange=()=>{
   const file=input.files[0]
   input.value=''
   return importThumb(file,add)
  }
 }
 const inspector=el('studioInspector')
 const acceptsPhoto=target=>!layoutBusy&&(section==='art'||target!==list&&section==='music'&&active())
 for(const target of [list,inspector]){
  target.ondragover=ev=>{
   if(!acceptsPhoto(target)||!Array.from(ev.dataTransfer.types).includes('Files'))return
   ev.preventDefault();target.classList.add('studioDropping')
  }
  target.ondragleave=ev=>{
   if(!target.contains(ev.relatedTarget))target.classList.remove('studioDropping')
  }
  target.ondrop=ev=>{
   target.classList.remove('studioDropping')
   if(!acceptsPhoto(target)||!ev.dataTransfer.files.length)return
   ev.preventDefault()
   if(ev.dataTransfer.files.length>1){layoutStatus('이미지는 한 장씩 선택하세요.');return}
   return importThumb(ev.dataTransfer.files[0],target===list||!active())
  }
 }
 el('layoutStudio').onpaste=ev=>{
  if(!acceptsPhoto()||ev.clipboardData.getData('text/plain'))return
  const file=ev.clipboardData.files[0]
  if(!file?.type.startsWith('image/'))return
  ev.preventDefault();return importThumb(file,!active())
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
    if(key==='art'&&!item.img&&!item.url.trim())return itemError('studioPick','이미지를 선택하거나 작품 링크를 입력하세요.')
    if((key!=='art'||item.url.trim())&&!validURL(item.url.trim()))return itemError('studioURL','링크를 https://로 입력하세요.')
    if(item.video?.trim()&&!validURL(item.video.trim()))return itemError('studioVideo','연주 영상 주소를 확인하세요.')
    if(item.time?.trim()&&!/^(?:\d{1,3}:|(?:\d{1,2}:)[0-5]\d:)[0-5]\d$/.test(item.time.trim()))return itemError('studioTime','재생 시간을 3:45 또는 1:23:45처럼 입력하세요.')
   }
  }
  return true
 }
 return {load,valid,summary,value:()=>config,editArt,uploadArt}
})()
