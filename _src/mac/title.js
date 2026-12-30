// Titles wrap visually, but remain a single line in the manuscript.
export function createTitleEditor(field,enterBody){
 const doc=field.ownerDocument,view=doc?.defaultView
 let composing=false,width=0
 const nativeSizing=view?.CSS?.supports('field-sizing','content')
 function resize(){
  if(nativeSizing)return
  width=field.clientWidth
  if(!width)return
  const scroll=field.scrollTop
  field.style.height='auto'
  field.style.height=(field.scrollHeight+1)+'px'
  field.scrollTop=scroll
 }
 if(!nativeSizing){
  if(view?.ResizeObserver)new view.ResizeObserver(()=>{
   if(field.clientWidth!==width)resize()
  }).observe(field)
  view?.addEventListener('resize',resize)
  doc?.fonts?.ready.then(resize)
 }
 const lineBreak=/[\r\n\u2028\u2029]/
 const flatten=(text,end=text.length)=>text.slice(0,end).replace(/[\r\n\u2028\u2029]+/g,
  (breaks,i)=>i&&i+breaks.length<text.length?' ':'')
 field.addEventListener('paste',e=>{
  const text=e.clipboardData?.getData('text/plain')
  // Keep native undo for multiline clipboard text when WebKit allows it.
  if(!composing&&text&&lineBreak.test(text)&&doc?.execCommand?.('insertText',false,flatten(text)))e.preventDefault()
 })
 function update(e){
  const text=field.value
  if(!composing&&!e.isComposing&&lineBreak.test(text)){
   // Drops, dictation and paste without insertText support.
   const start=field.selectionStart,end=field.selectionEnd,dir=field.selectionDirection
   field.value=flatten(text)
   field.setSelectionRange(flatten(text,start).length,flatten(text,end).length,dir)
  }
  resize()
 }
 field.addEventListener('input',update,true)
 field.addEventListener('compositionstart',()=>{composing=true})
 field.addEventListener('compositionend',e=>{composing=false;update(e)})
 function advance(e){
  if(composing||e.isComposing||e.keyCode===229||e.defaultPrevented)return
  e.preventDefault()
  enterBody()
 }
 field.onkeydown=e=>{
  if(e.key==='Enter'&&!e.metaKey&&!e.ctrlKey)advance(e)
 }
 field.addEventListener('beforeinput',e=>{
  if(e.inputType==='insertParagraph'||e.inputType==='insertLineBreak')advance(e)
 })
 resize()
 return resize
}
