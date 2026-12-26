let layoutState=null,layoutBusy=false,layoutDirty=false,confirmLayout=false
function layoutValues(){
 return {motto:el('motto').value,bio:el('bio').value,limit:Number(el('limit').value),cover:Number(el('cover').value),pin:el('pin').value,activity:el('activity').checked,cv:el('cv').value}
}
function paintLayout(){
 const c=layoutValues()
 el('previewMotto').textContent=c.motto;el('previewBio').textContent=c.bio
 el('portrait').src=['tea.jpg','light.jpg','violet.jpg','pink.jpg'][c.cover]
 el('previewOrder').textContent=(c.activity?'발행 기록 · ':'')+'최근 글 '+c.limit+'편'
 el('previewPin').textContent=c.pin?'고정 · '+el('pin').selectedOptions[0].textContent:''
 const box=el('previewCV')
 try{
  box.innerHTML=render(c.cv,true).html
  for(const image of box.querySelectorAll('img'))image.replaceWith(document.createTextNode(image.alt))
 }catch{box.textContent='CV의 Markdown 형식을 확인하세요.'}
}
function layoutStatus(text=''){
 el('layoutStatus').textContent=text
 el('layoutSave').disabled=el('layoutPublish').disabled=el('layoutClose').disabled=layoutBusy
 el('layoutInputs').disabled=layoutBusy
 el('layoutPublish').textContent=confirmLayout?'홈과 CV 공개 발행':'변경 사항 발행'
}
const showLayout=safeAction(async()=>{
 if(working||publishing||loginBusy||layoutBusy)return
 await flush()
 const state=await api('home')
 layoutState=state;layoutDirty=false;confirmLayout=false
 for(const field of ['motto','bio','limit','cv'])el(field).value=state.config[field]
 el('activity').checked=state.config.activity
 el('cover').replaceChildren(...state.covers.map((title,k)=>new Option(title,k)))
 el('cover').value=state.config.cover
 el('pin').replaceChildren(new Option('고정하지 않음',''),...state.pins.map(p=>new Option(p.title,p.slug)))
 el('pin').value=state.config.pin
 paintLayout();layoutStatus(state.draft?'이 Mac에 보관한 초안입니다.':'')
 el('layout').showModal()
})
el('layoutButton').onclick=showLayout
el('previewCV').onclick=e=>e.preventDefault()
el('layoutInputs').oninput=()=>{
 layoutDirty=true;confirmLayout=false;layoutStatus('편집 중');paintLayout()
}
async function saveLayout(publish=false){
 if(layoutBusy)return false
 if(!layoutDirty&&!publish)return true
 layoutBusy=true
 layoutStatus(publish?'최신 글과 설정을 확인하고 발행하는 중…':'Mac에 저장하는 중…')
 try{
  const next=await api(publish?'publishHome':'saveHome',{rev:layoutState.rev,input:layoutValues()})
  layoutState=next;layoutDirty=false;confirmLayout=false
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
 if(!confirmLayout){confirmLayout=true;layoutStatus('홈 문구와 CV 내용이 모두 공개됩니다. 공개할 내용을 확인하세요.');return}
 await saveLayout(true)
}
el('layoutClose').onclick=async()=>{if(!layoutBusy&&await saveLayout())el('layout').close()}
el('layout').oncancel=ev=>{ev.preventDefault();el('layoutClose').click()}
