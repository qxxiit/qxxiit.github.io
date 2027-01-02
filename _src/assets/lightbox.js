// The gallery only retains image references while open, including on Locked.
function enableGallery(){
 const zoom=make('dialog')
 zoom.id='photoZoom';zoom.setAttribute('aria-label','이미지 크게 보기')
 const stage=make('div','imageStage'),img=make('img'),caption=make('span','caption'),count=make('output')
 stage.append(img)
 const controls=make('div','imageControls')
 function control(text,label,action){
  const btn=make('button','',text)
  btn.type='button';btn.title=label;btn.setAttribute('aria-label',label);btn.onclick=action
  return btn
 }
 let gallery=[],position=0,scale=1,x=0,y=0,origin
 const fingers=new Map()
 const smaller=control('−','축소',()=>magnify(scale/1.5)),larger=control('＋','확대',()=>magnify(scale*1.5))
 const fit=control('100%','화면에 맞추기',()=>magnify(1))
 const prev=control('←','이전 이미지',()=>display(position-1)),next=control('→','다음 이미지',()=>display(position+1))
 const close=control('×','이미지 닫기',()=>zoom.close())
 controls.append(prev,count,next,smaller,fit,larger,close)
 zoom.append(controls,stage,caption);document.body.append(zoom)
 const clamp=(v,r)=>Math.min(r,Math.max(-r,v))
 function paint(){
  x=clamp(x,Math.max(0,(img.offsetWidth*scale-stage.clientWidth)/2))
  y=clamp(y,Math.max(0,(img.offsetHeight*scale-stage.clientHeight)/2))
  img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'
  stage.classList.toggle('enlarged',scale>1)
  fit.textContent=Math.round(scale*100)+'%'
  smaller.disabled=scale<=1;larger.disabled=scale>=8
 }
 function magnify(level,cx=0,cy=0){
  const target=Math.max(1,Math.min(8,level)),ratio=target/scale
  x=cx-(cx-x)*ratio;y=cy-(cy-y)*ratio;scale=target
  paint()
 }
 function display(index){
  if(!gallery.length)return
  position=(index+gallery.length)%gallery.length
  const source=gallery[position]
  count.textContent=(position+1)+' / '+gallery.length
  prev.disabled=next.disabled=gallery.length===1
  img.src=source.currentSrc||source.src
  const after=source.parentElement.nextElementSibling
  caption.textContent=after?.matches('p:has(>em:only-child)')?after.textContent:source.alt
  img.alt=source.alt;img.draggable=false
  x=y=0;scale=1;paint()
 }
 function release(){
  gallery=[];fingers.clear();origin=null;img.removeAttribute('src');img.alt='';caption.textContent='';count.textContent=''
 }
 function dismiss(){if(zoom.open)zoom.close();release()}
 zoom.onclose=()=>{if(!zoom.open)release()}
 window.addEventListener('pagehide',dismiss)
 if(q('#lockedBody')){
  window.addEventListener('hashchange',dismiss)
  q('#relock').addEventListener('click',dismiss)
  new MutationObserver(()=>{if(zoom.open)dismiss()}).observe(q('#lockedBody'),{childList:true})
 }
 img.onload=paint;window.addEventListener('resize',()=>{if(zoom.open)paint()})
 function wire(root){
  for(const item of all('img',root)){
   if(item.closest('a')||item.hasAttribute('tabindex'))continue
   item.tabIndex=0;item.setAttribute('role','button');item.setAttribute('aria-label',(item.alt||'이미지')+' 크게 보기')
   item.onclick=()=>{
    gallery=all('img',root).filter(image=>!image.closest('a')&&image.src)
    zoom.showModal();display(gallery.indexOf(item));close.focus()
   }
   item.onkeydown=ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();item.click()}}
  }
 }
 for(const root of all('.prose, #work-in-progress .studioArt')){
  wire(root)
  if(root.id==='lockedBody')new MutationObserver(()=>wire(root)).observe(root,{childList:true})
 }
 zoom.onkeydown=ev=>{
  const action={ArrowLeft:prev,ArrowRight:next,'+':larger,'=':larger,'-':smaller,'0':fit}[ev.key]
  if(action&&!ev.metaKey&&!ev.ctrlKey){ev.preventDefault();action.click()}
 }
 const coords=e=>{
  const rect=stage.getBoundingClientRect()
  return {x:e.clientX-rect.left-rect.width/2,y:e.clientY-rect.top-rect.height/2}
 }
 stage.ondblclick=e=>{const p=coords(e);magnify(scale>1?1:2.5,p.x,p.y)}
 stage.onwheel=e=>{
  e.preventDefault()
  const p=coords(e)
  magnify(scale*Math.exp(-e.deltaY*(e.ctrlKey ? .012 : .002)),p.x,p.y)
 }
 function begin(){
  const [a,b]=[...fingers.values()]
  origin=a&&{a,x,y,scale,d:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0,cx:b?(a.x+b.x)/2:0,cy:b?(a.y+b.y)/2:0}
 }
 stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);fingers.set(e.pointerId,coords(e));begin()}
 stage.onpointermove=e=>{
  if(!fingers.has(e.pointerId)||!origin)return
  fingers.set(e.pointerId,coords(e))
  const [a,b]=[...fingers.values()]
  if(b){
   scale=origin.scale;x=origin.x;y=origin.y
   magnify(scale*Math.hypot(a.x-b.x,a.y-b.y)/origin.d,origin.cx,origin.cy)
  }else{x=origin.x+a.x-origin.a.x;y=origin.y+a.y-origin.a.y;paint()}
 }
 stage.onpointerup=stage.onpointercancel=e=>{
  if(!fingers.has(e.pointerId))return
  const p=coords(e),dx=p.x-origin.a.x
  if(e.type==='pointerup'&&scale===1&&fingers.size===1&&Math.abs(dx)>65&&Math.abs(dx)>Math.abs(p.y-origin.a.y)*2)display(position+(dx>0?-1:1))
  fingers.delete(e.pointerId);begin()
 }
}
if(q('.prose, #work-in-progress .studioArt'))enableGallery()
