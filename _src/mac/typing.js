// Keep composition state for paste events, which may lack isComposing.
const composingFields=new WeakSet()
if(typeof document!=='undefined'&&document.addEventListener){
 document.addEventListener('compositionstart',e=>composingFields.add(e.target))
 for(const name of ['compositionend','focusout'])document.addEventListener(name,e=>composingFields.delete(e.target))
}
export function canType(e){
 const box=e.target
 return box?.id==='body'&&box.tagName==='TEXTAREA'&&!box.readOnly&&!box.disabled&&
  !e.defaultPrevented&&!e.isComposing&&e.keyCode!==229&&!composingFields.has(box)
}

// Only scan complete lines before the cursor. A shorter fence inside a
// longer example does not close it.
export function insideCode(text,offset,includeMath=false){
 let fence='',display=''
 const markers=includeMath?/^ {0,3}(\x60{3,}|~{3,}|\$\$|\\\[|\\\])(.*)$/gm:/^ {0,3}(`{3,}|~{3,})(.*)$/gm
 for(const [,mark,tail] of text.slice(0,offset).matchAll(markers)){
  if(display){
   if(mark===display&&!tail.trim())display=''
  }else if(!fence&&(mark[0]==='$'||mark[0]==='\\')){
   if(!tail.trim()&&mark!=='\\]')display=mark==='$$'?mark:'\\]'
  }else if(!fence){
   if(mark[0]!=='`'||!tail.includes('`'))fence=mark
  }else if(mark.startsWith(fence)&&!tail.trim())fence=''
 }
 return !!(fence||display)
}
function lineAt(text,pos){
 const start=pos?text.lastIndexOf('\n',pos-1)+1:0
 const stop=text.indexOf('\n',pos),end=stop<0?text.length:stop
 const line=text.slice(start,end)
 const indent=line.match(/^[ \t]*/)[0]
 const quote=line.slice(indent.length).match(/^(?:>[ \t]+)*(?:>$)?/)[0]
 const prefix=indent+quote
 const list=line.slice(prefix.length).match(/^([-*+]|(\d{1,9})[.)])([ \t]+)(\[[ xX]\][ \t]+)?/)
 return {start,end,line,indent,quote,prefix,list}
}
function continueLine(text,pos){
 const {start,end,line,indent,quote,prefix,list}=lineAt(text,pos)
 if(insideCode(text,start)||(!list&&!quote&&/^(?: {4}|\t)/.test(indent))){
  const spaces=indent.slice(0,pos-start)
  if(spaces)return [pos,pos,'\n'+spaces]
  return
 }
 if(!list&&!quote)return
 const marker=prefix+(list?.[0]||'')
 if(pos-start<marker.length)return
 if(!line.slice(marker.length).trim()){
  // Empty quoted list exits to its surrounding quote. Empty quote exits one level.
  const remaining=list?(quote?prefix:''):prefix.replace(/>[ \t]*$/,'')
  return [start,end,remaining.trim()?remaining:'']
 }
 if(!line.slice(marker.length,pos-start).trim())return
 let next=prefix
 if(list){
  const [,bullet,number,gap,task]=list
  if(number==='999999999')return
  next+=(number?String(Number(number)+1).padStart(number.length,'0')+bullet.at(-1):bullet)+gap
  if(task)next+='[ ]'+task.slice(3)
 }
 return [pos,pos,'\n'+next]
}
function indentLines(text,a,b,outdent){
 const first=lineAt(text,a)
 const last=lineAt(text,b>a&&text[b-1]==='\n'?b-1:b)
 if(first.start===last.start&&!text.slice(a,b).includes('\n')&&!first.list){
  if(!insideCode(text,first.start)&&!/^(?: {4}|\t)/.test(first.indent))return
  if(a===b&&!outdent)return [a,b,'  ']
 }
 const original=text.slice(first.start,last.end)
 const lines=original.split('\n').map(line=>outdent?line.replace(/^(?: {1,2}|\t)/,''):'  '+line)
 const shifted=lines.join('\n')
 if(shifted===original)return
 const change=shifted.length-original.length
 const firstChange=lines[0].length-first.line.length
 const lastChange=lines.at(-1).length-last.line.length
 const from=Math.max(0,a-first.start+firstChange)
 const to=Math.max(from,last.start-first.start+change-lastChange,b-first.start+change)
 return [first.start,last.end,shifted,from,to]
}
function applyTyping(event,edit,write){
 if(!edit)return
 event.preventDefault()
 const replace=write||replaceSelection
 replace(...edit)
 return true
}
export function handleTyping(event,write){
 if(!canType(event)||event.metaKey||event.altKey||event.ctrlKey)return
 const {value:text,selectionStart:a,selectionEnd:b}=event.target
 if(event.key==='Enter'&&!event.shiftKey&&a===b)
  return applyTyping(event,continueLine(text,a),write)
 if(event.key==='Tab')return applyTyping(event,indentLines(text,a,b,event.shiftKey),write)
}
export function pasteLink(event,write){
 if(!canType(event)||event.shiftKey||!event.clipboardData||event.clipboardData.files?.length)return
 const {value:text,selectionStart:a,selectionEnd:b}=event.target
 if(a===b)return
 const label=text.slice(a,b)
 if(!label.trim()||/[\[\]\\`\r\n]/.test(label)||/https?:\/\//i.test(label))return
 const address=event.clipboardData.getData('text/plain')
 if(!/^https?:\/\/[^/]/i.test(address)||/[\s\\<>"\x00-\x1f\x7f]/.test(address))return
 let url
 try{url=new URL(address)}catch{return}
 if(url.username||url.password)return
 const {start,indent}=lineAt(text,a)
 const before=text.slice(start,a)
 if(/^(?: {4}|\t)/.test(indent)||insideCode(text,start)||before.endsWith('!')||
    before.includes('`')||/\[[^\]]*$|\]\([^)]*$/.test(before))return
 const href=address.replaceAll('(','%28').replaceAll(')','%29')
 return applyTyping(event,[a,b,'['+label+']('+href+')'],write)
}
