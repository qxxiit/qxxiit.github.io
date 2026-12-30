// Native textarea selections are offsets, not DOM Ranges. Lay the same text
// out once in an inert mirror. Measuring it never moves the real selection,
// including marked text, and does not insert markers that could alter wrapping.
export function createTextareaLayout(field){
 const doc=field.ownerDocument
 const properties=['fontFamily','fontSize','fontWeight','fontStyle','fontStretch','fontVariant',
  'fontKerning','letterSpacing','wordSpacing','textRendering','textTransform','textIndent',
  'textAlign','direction','tabSize','whiteSpace','wordBreak','overflowWrap','lineBreak',
  'paddingTop','paddingRight','paddingBottom','paddingLeft']
 let mirror,node,range,value='',signature='',dirty=true
 function invalidate(){dirty=true}
 function clear(){
  mirror?.remove()
  mirror=node=range=null
  value=signature=''
  dirty=true
 }
 field.addEventListener('input',invalidate)
 function measure(){
  if(!doc||!field.clientWidth||!field.clientHeight)return null
  const box=field.getBoundingClientRect(),css=doc.defaultView.getComputedStyle(field)
  const width=box.width-parseFloat(css.borderLeftWidth)-parseFloat(css.borderRightWidth)
  // WebKit floors the textarea's line advance to a layout unit. Assigning
  // the unrounded computed value to a div drifts by several lines in long text.
  const step=Math.floor(parseFloat(css.lineHeight)*64)/64
  const style={
   width:(Math.abs(width-field.clientWidth)<1?width:field.clientWidth)+'px',
   lineHeight:Number.isFinite(step)?step+'px':css.lineHeight
  }
  for(const name of properties)style[name]=css[name]
  const next=JSON.stringify(style)
  if(!mirror){
   mirror=doc.createElement('div')
   mirror.setAttribute('translate','no')
   mirror.setAttribute('aria-hidden','true')
   Object.assign(mirror.style,{position:'fixed',visibility:'hidden',pointerEvents:'none',
    top:'0',left:'0',margin:'0',border:'0',boxSizing:'border-box',webkitTextSizeAdjust:'none'})
   node=doc.createTextNode('')
   range=doc.createRange()
   mirror.append(node)
   doc.body.append(mirror)
  }
  if(next!==signature){Object.assign(mirror.style,style);signature=next}
  if(dirty||value.length!==field.textLength){
   value=field.value
   // Preserve the real caret line in an empty field or after a final newline.
   node.data=value+(!value||value.endsWith('\n')?'\u200b':'')
   dirty=false
  }
  const origin=mirror.getBoundingClientRect()
  const left=box.left+field.clientLeft,top=box.top+field.clientTop
  const x=left-field.scrollLeft-origin.left,y=top-field.scrollTop-origin.top
  function rect(offset){
   if(!Number.isInteger(offset)||offset<0||offset>value.length)return null
   range.setStart(node,offset)
   range.setEnd(node,Math.min(node.length,offset+1))
   const r=range.getBoundingClientRect()
   return {top:y+r.top,bottom:y+r.bottom,left:x+r.left,right:x+r.right,height:r.height,width:r.width}
  }
  return {rect,top,bottom:top+field.clientHeight}
 }
 function first(){
  const view=measure()
  if(!view)return null
  // Look for the first fully visible line by UTF-16 offset, without
  // measuring every line on the way to the middle of a long manuscript.
  let lo=0,hi=value.length
  while(lo<hi){
   const mid=(lo+hi)>>1
   if(view.rect(mid).top<view.top)lo=mid+1
   else hi=mid
  }
  const ink=/[^\s\u200b]/gu
  ink.lastIndex=lo
  const hit=ink.exec(value)
  if(!hit)return null
  const rect=view.rect(hit.index)
  return rect.bottom<=view.bottom?{offset:hit.index,rect}:null
 }
 function positions(offsets){
  const view=measure()
  return offsets.map(offset=>view?.rect(offset)??null)
 }
 return {at:offset=>measure()?.rect(offset)??null,first,positions,invalidate,clear}
}
