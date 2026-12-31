// Only the grip starts a move. Leave the array (and autosave) alone until drop.
function setupGuideDrag(list,scrollBox,onMove){
 let busy=false
 list.addEventListener('pointerdown',start=>{
  const grip=start.target.closest('.guideHandle')
  if(!grip||grip.matches(':disabled')||busy||start.button!==0||start.ctrlKey)return
  const rows=[...list.children],from=rows.indexOf(grip.closest('.guideGroup,.guidePost'))
  if(from<0||rows.length<2)return
  start.preventDefault()
  busy=true
  const id=start.pointerId,events=new AbortController(),opts={capture:true,signal:events.signal}
  let x=start.clientX,y=start.clientY,dragging=false,to=from,frame
  function mark(index){
   if(to===index)return
   rows[to].classList.remove('guideBefore','guideAfter')
   to=index
   if(to!==from)rows[to].classList.add(to<from?'guideBefore':'guideAfter')
  }
  function update(){
   cancelAnimationFrame(frame)
   const box=list.getBoundingClientRect(),pane=scrollBox.getBoundingClientRect()
   if(x<box.left-8||x>box.right+8||y<pane.top-8||y>pane.bottom+8||y<box.top-8||y>box.bottom+8){
    mark(from);return
   }
   // Crossing a neighbour's centre moves the drop indicator past it.
   let index=from
   for(let i=0;i<rows.length;i++){
    const r=rows[i].getBoundingClientRect(),middle=r.top+r.height/2
    if(i<from&&y<=middle+1){index=i;break}
    if(i>from&&y>=middle-1)index=i
   }
   mark(index)
   const up=Math.max(0,Math.min((pane.top+28-y)/2,pane.top-box.top))
   const down=Math.max(0,Math.min((y-pane.bottom+28)/2,box.bottom-pane.bottom))
   if(up||down){
    frame=requestAnimationFrame(()=>{
     const before=scrollBox.scrollTop
     scrollBox.scrollTop+=down-up
     if(scrollBox.scrollTop!==before)update()
    })
   }
  }
  function move(e){
   if(e.pointerId!==id)return
   x=e.clientX;y=e.clientY
   if(!dragging){
    if(Math.abs(y-start.clientY)<4)return
    dragging=true
    list.classList.add('guideSorting')
    rows[from].classList.add('guideDragging')
   }
   update()
  }
  function finish(e){
   if(e?.pointerId!=null&&e.pointerId!==id)return
   const drop=e?.type==='pointerup'&&dragging&&rows[from].parentNode===list&&!grip.matches(':disabled')
   if(drop)move(e)
   events.abort();observer.disconnect();cancelAnimationFrame(frame)
   if(grip.hasPointerCapture?.(id))grip.releasePointerCapture(id)
   list.classList.remove('guideSorting')
   rows[from].classList.remove('guideDragging')
   rows[to].classList.remove('guideBefore','guideAfter')
   busy=false
   if(drop&&to!==from)onMove(from,to)
  }
  const observer=new MutationObserver(()=>finish())
  observer.observe(list,{childList:true})
  window.addEventListener('pointermove',move,opts)
  for(const event of ['pointerup','pointercancel'])window.addEventListener(event,finish,opts)
  window.addEventListener('blur',finish,{signal:events.signal})
  window.addEventListener('keydown',e=>{
   if(e.key==='Escape'){e.preventDefault();finish()}
  },opts)
  grip.addEventListener('lostpointercapture',finish,opts)
  try{grip.setPointerCapture(id)}catch{ /* Window listeners still track the drag. */ }
 })
}
