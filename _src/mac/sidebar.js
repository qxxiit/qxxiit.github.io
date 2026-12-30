// Only width and autoHide are preferences. Hover, focus and a narrow window's
// temporary dismissal belong to the individual WebView.
function createSidebar(el,post,preserve){
 const shell=el('shell'),rail=el('rail'),handle=el('railResize'),pin=el('railPin'),toggle=el('toggle')
 const search=el('search'),sort=el('librarySort')
 const defaultWidth=276
 const clamp=n=>Math.max(200,Math.min(420,Math.round(n)))
 let width=defaultWidth,autoHide=false,open=false,docked=false
 let drag=null,over=false,hot=false,pressed=false,selecting=false
 let keyboard=false,menu=false,sortOpen=false,showTimer,hideTimer
 const focusMode=()=>shell.classList.contains('focused')
 const supportsOpen=window.CSS?.supports('selector(:open)')
 const sortVisible=()=>supportsOpen&&sort.matches(':open')
 const held=()=>drag||menu||sortOpen||sortVisible()||!el('libraryMenu').hidden||
  document.activeElement===search||(keyboard&&rail.contains(document.activeElement))
 function cancelShow(){clearTimeout(showTimer);showTimer=null}
 function cancelHide(){clearTimeout(hideTimer);hideTimer=null}
 function show(visible){
  cancelShow();cancelHide()
  open=docked||visible
  shell.classList.toggle('collapsed',!open)
  toggle.setAttribute('aria-expanded',String(open))
  toggle.title=(open?'사이드바 접기':'사이드바 펼치기')+'  ⌘\\'
  if(!open)over=hot=keyboard=false
 }
 function updateTimers(){
  if(autoHide&&!open&&hot&&!pressed&&!selecting&&!focusMode()){
   showTimer??=setTimeout(()=>{
    showTimer=null
    if(!document.querySelector('dialog[open],.popup:not([hidden])')&&el('startup').hidden&&!focusMode()){
     over=true
     show(true)
    }
   },150)
  }else cancelShow()
  if(autoHide&&open&&!over&&!held()){
   hideTimer??=setTimeout(()=>{
    hideTimer=null
    if(!over&&!held())show(false)
   },300)
  }else cancelHide()
 }
 function paint(value){
  shell.style.setProperty('--rail-width',value+'px')
  handle.setAttribute('aria-valuenow',String(value))
 }
 function layout(){
  const wasDocked=docked
  docked=!autoHide&&innerWidth>=600+width
  shell.classList.toggle('rail-overlay',!docked)
  shell.classList.toggle('auto-hide',autoHide)
  pin.setAttribute('aria-pressed',String(!autoHide))
  pin.title=autoHide?'자동 숨김 · 고정으로 전환':'고정 · 자동 숨김으로 전환'
  paint(drag?.value??width)
  show(open&&(!wasDocked||over||held()))
  updateTimers()
 }
 window.setSidebarPreferences=prefs=>{
  if(Number.isFinite(prefs.width))width=clamp(prefs.width)
  if(typeof prefs.autoHide==='boolean')autoHide=prefs.autoHide
  preserve(layout)
 }
 function change(prefs){
  window.setSidebarPreferences(prefs)
  post('setSidebar',prefs)
 }
 function setWidth(value){
  value=clamp(value)
  if(width!==value)change({width:value})
  else paint(width)
 }
 function pointer(event){
  const {target,clientX:x,clientY:y,buttons,pointerType}=event
  if(drag){
   if(event.pointerId===drag.id){
    drag.value=clamp(drag.start+x-drag.x)
    preserve(()=>paint(drag.value))
   }
   return
  }
  if(pointerType==='touch')return
  const button=target===toggle||toggle.contains(target)
  over=rail.contains(target)||button
  hot=!buttons&&(button||(x>=0&&x<8&&y>=0&&y<innerHeight))
  // A native picker can consume mouseup and Escape when dismissed.
  if(!buttons&&event.type==='pointermove')pressed=sortOpen=false
  updateTimers()
 }
 function leave(){
  over=hot=false
  updateTimers()
 }
 function finish(event,cancel=false){
  if(!drag||event.pointerId!==drag.id)return
  // Keep the resize lock through a dock-to-overlay transition, even if
  // the pointer was released past the maximum allowed width.
  if(!cancel)setWidth(drag.value)
  else paint(width)
  drag=null
  shell.classList.remove('rail-resizing')
  if(handle.hasPointerCapture?.(event.pointerId))handle.releasePointerCapture(event.pointerId)
  over=event.clientX>=0&&event.clientX<=width&&event.clientY>=0&&event.clientY<innerHeight
  updateTimers()
 }
 handle.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return
  e.preventDefault()
  drag={id:e.pointerId,x:e.clientX,start:width,value:width}
  shell.classList.toggle('rail-resizing',true)
  handle.setPointerCapture?.(e.pointerId)
  cancelHide()
 })
 handle.addEventListener('lostpointercapture',e=>finish(e,true))
 handle.addEventListener('dblclick',e=>{e.preventDefault();setWidth(defaultWidth)})
 handle.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const step=e.shiftKey?1:10
  const value={ArrowLeft:width-step,ArrowRight:width+step,Home:200,End:420,Enter:defaultWidth}[e.key]
  if(!Number.isFinite(value))return
  e.preventDefault()
  setWidth(value)
 })
 // Listen at the window edge instead of covering it with a hit
 // target. This leaves text selection and scrolling entirely with the paper.
 window.addEventListener('pointermove',pointer,true)
 window.addEventListener('pointerover',pointer,true)
 window.addEventListener('pointerout',e=>{if(!e.relatedTarget)leave()},true)
 window.addEventListener('pointerdown',e=>{
  pressed=true;keyboard=hot=false
  cancelShow()
  const inside=rail.contains(e.target)
  if(!inside&&e.target!==toggle&&!toggle.contains(e.target)){
   over=false
   if(!docked&&open&&!autoHide&&!held())show(false)
  }
  if(e.target!==sort)sortOpen=false
  updateTimers()
 },true)
 window.addEventListener('pointerup',e=>{pressed=false;finish(e);updateTimers()},true)
 window.addEventListener('pointercancel',e=>{pressed=false;finish(e,true);leave()},true)
 window.addEventListener('dragstart',()=>{selecting=true;cancelShow()},true)
 window.addEventListener('dragend',()=>{selecting=false;leave()},true)
 window.addEventListener('blur',()=>{
  pressed=keyboard=sortOpen=selecting=false
  if(drag)finish({pointerId:drag.id},true)
  leave()
 })
 window.addEventListener('resize',layout)
 el('desk').addEventListener('focusin',e=>{
  if(open&&!docked&&e.target!==toggle&&(!autoHide||keyboard))show(false)
 })
 rail.addEventListener('keydown',()=>{keyboard=true;updateTimers()},true)
 rail.addEventListener('focusin',updateTimers)
 rail.addEventListener('focusout',()=>queueMicrotask(updateTimers))
 sort.addEventListener('pointerdown',()=>{sortOpen=true;cancelHide()})
 for(const event of ['blur','change'])sort.addEventListener(event,()=>{sortOpen=false;updateTimers()})
 window.sidebarMenuClosed=()=>{menu=pressed=false;updateTimers()}
 // These are controls for the chrome, not an invitation to move the caret.
 for(const button of [pin,toggle])button.addEventListener('pointerdown',e=>e.preventDefault())
 pin.onclick=()=>change({autoHide:!autoHide})
 window.setSidebarPreferences(window.initialSidebar||{})
 return {
  overlayOpen:()=>open&&!docked&&!focusMode(),
  show,updateTimers,
  menuOpened(){menu=true;cancelHide()},
  toggle(fromKeyboard){
   const visible=!open
   if(docked)change({autoHide:true})
   show(visible)
   if(visible&&fromKeyboard){
    keyboard=true
    pin.focus({preventScroll:true})
   }
   updateTimers()
  }
 }
}
