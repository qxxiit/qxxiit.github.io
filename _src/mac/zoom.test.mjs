import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {buildEditorUI} from './build-ui.mjs'

// Runs only in a temporary WebKit window. Never start the user's editor,
// contact its engine or read its manuscript directory.
function fixture(){
 const row={key:'a-sample',title:'Zoom test',format:'markdown',date:'2026-12-30',visibility:'private',secret:true,draft:true,rev:1}
 const body=Array.from({length:100},(_,i)=>{
  const title='## Heading '+i+'\n\n'
  const text=('내용 '+i+' 일상적인 한글 문장과 Latin text. ').repeat(50)
  return title+text.slice(0,998-title.length)+'\n\n'
 }).join('')
 window.onerror=message=>{window.zoomResult=JSON.stringify({error:message})}
 window.initialDocumentKey=row.key
 window.initialSidebar={width:260,autoHide:false}
 window.webkit={messageHandlers:{editor:{postMessage({id,action}) {
  if(!id)return
  const value=({list:{items:[row]},open:{...row,body,images:{}},linkIndex:[],save:{rev:2}})[action]??true
  queueMicrotask(()=>window.receive({ok:true,id,value}))
 }}}}
 // Hidden WebViews suspend rAF. Preserve its asynchronous frame boundary.
 if(document.hidden){
  window.requestAnimationFrame=fn=>setTimeout(()=>fn(performance.now()),16)
  window.cancelAnimationFrame=clearTimeout
 }
 window.addEventListener('load',()=>{window.zoomReady=true})
 window.runChecks=()=>checks().then(
  results=>{window.zoomResult=JSON.stringify({results})},
  error=>{window.zoomResult=JSON.stringify({error:String(error),stack:error.stack})})
}

async function checks(){
 const results={},probe=window.probe
 const $=id=>document.getElementById(id)
 const visual=$('visualBody'),box=$('body'),preview=$('preview')
 const settle=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const mode=name=>document.querySelector('#modes [data-mode='+name+']').click()
 const format=name=>document.querySelector('#language [data-format='+name+']').click()
 const check=(ok,msg)=>{if(!ok)throw Error(msg)}
 await window.startEditor()
 await document.fonts.ready
 await settle()
 const glyph=(node,offset)=>{
  const range=document.createRange()
  range.setStart(node,offset)
  range.setEnd(node,offset+1)
  return range.getBoundingClientRect().top
 }
 function place(pane,y,end){
  if(end)pane.scrollTop=pane.scrollHeight
  else pane.scrollTop+=y()-pane.getBoundingClientRect().top-pane.clientHeight/2
 }
 // Keep the *same* character and original line height for the whole test.
 // Checking only after the round trip would miss the initial jump.
 async function cycle(name,pane,y,selection,other){
  const line=parseFloat(getComputedStyle(pane).lineHeight)
  const first=y(),rect=pane.getBoundingClientRect()
  check(first>=rect.top-2&&first<rect.bottom,name+' initial glyph out of view: '+first+' ['+rect.top+', '+rect.bottom+']')
  let max=0,pair=0
  function verify(step){
   max=Math.max(max,Math.abs(y()-first))
   if(other)pair=Math.max(pair,Math.abs(y()-other()))
   check(selection(),name+' selection changed at '+step)
  }
  for(let i=0;i<16;i++){
   $(i<8?'textSizeUp':'textSizeDown').click()
   if(i===7)check($('textSizeUp').disabled,name+' did not reach max zoom')
   verify(i)
   await settle()
   verify(i)
  }
  results[name]={max,pair,line}
 }
 for(const end of [false,true]){
  const n=end?99:50
  const text=visual.querySelectorAll('p')[n].firstChild
  const at=end?text.length-3:530
  visual.focus()
  const selection=getSelection()
  selection.setBaseAndExtent(text,at,text,at)
  const y=()=>glyph(text,at)
  place(visual,y,end)
  await settle()
  const kept=()=>selection.focusNode===text&&selection.focusOffset===at&&selection.isCollapsed
  await cycle('rich '+n,visual,y,kept)
  if(!end){
   const first=y(),line=parseFloat(getComputedStyle(visual).lineHeight)
   let max=0
   for(const op of [()=>probe.size(1100,900),()=>probe.size(1710,900),
    ()=>window.setSidebarPreferences({width:420}),()=>window.setSidebarPreferences({width:260}),
    ()=>$('focus').click(),()=>$('exitFocus').click()]){
    op();await settle()
    max=Math.max(max,Math.abs(y()-first))
    check(kept(),'Reflow changed selection')
   }
   results.reflow={max,line}
  }
 }
 // A reversed range well above the viewport must not displace the reader.
 const selected=visual.querySelector('p').firstChild
 getSelection().setBaseAndExtent(selected,21,selected,4)
 const visible=visual.querySelectorAll('p')[50].firstChild
 const top=visual.getBoundingClientRect().top
 visual.scrollTop+=glyph(visible,500)-top-3
 await settle()
 let first=0
 while(first<visible.length-1&&glyph(visible,first)<top)first++
 await cycle('offscreen selection',visual,()=>glyph(visible,first),()=>{
  const s=getSelection()
  return s.focusNode===selected&&s.focusOffset===4&&s.anchorNode===selected&&s.anchorOffset===21
 })
 mode('preview')
 await settle()
 for(const n of [50,99]){
  const text=preview.querySelectorAll('p')[n].firstChild
  const top=preview.getBoundingClientRect().top
  if(n===99)preview.scrollTop=preview.scrollHeight
  else preview.scrollTop+=glyph(text,500)-top-3
  await settle()
  // At the very end the preceding section can still be at the top.
  // Measure the first glyph in view, independently of the editor's index.
  let target
  for(const block of preview.querySelectorAll('h2,p')){
   const r=block.getBoundingClientRect()
   if(r.bottom<top)continue
   const node=block.firstChild
   for(let at=0;at<node.length;at++){
    if(node.data[at].trim()&&glyph(node,at)>=top){
     target=()=>glyph(node,at)
     break
    }
   }
   if(target)break
  }
  check(target,'No visible preview glyph')
  await cycle('preview '+n,preview,target,()=>true)
 }
 mode('edit')
 for(const type of ['markdown','text']){
  format(type);await settle()
  mode('edit');await settle()
  box.focus()
  check(box.value.length===100000,'Missing manuscript')
  for(const at of [50530,99996]){
   const y=()=>probe.top(at)
   box.setSelectionRange(at,at+2,'backward')
   place(box,y,at>90000)
   await settle()
   const kept=()=>box.selectionStart===at&&box.selectionEnd===at+2&&box.selectionDirection==='backward'
   await cycle(type+' '+at,box,y,kept)
   if(type==='markdown'&&at===50530){
    mode('split');await settle()
    const text=preview.querySelectorAll('p')[50].firstChild
    const offset=at-box.value.indexOf(text.data,50000)
    check(offset>0&&offset<text.length,'Unable to locate corresponding rendered text')
    place(box,y,false);await settle()
    await cycle('split',box,y,kept,()=>glyph(text,offset))
    mode('edit');await settle()
   }
  }
 }
 // Exercise AppKit marked text through the real editing surface. The
 // composition must not commit on a zoom and the change must stay undoable.
 format('rich');await settle()
 const line=visual.querySelector('p')
 const original=line.textContent
 visual.focus();getSelection().setPosition(line.firstChild,3)
 const events=[]
 for(const name of ['compositionstart','compositionend'])visual.addEventListener(name,e=>{if(e.isTrusted)events.push(e.type)})
 probe.mark('ㅎ')
 $('textSizeUp').click()
 await settle()
 check(events.join()==='compositionstart','Zoom interrupted marked text: '+events)
 probe.mark('하')
 $('textSizeDown').click()
 probe.commit('한')
 await settle()
 check(events.join()==='compositionstart,compositionend','Unexpected composition events: '+events)
 check(line.textContent===original.slice(0,3)+'한'+original.slice(3),'Composition text changed')
 check(getSelection().focusOffset===4&&document.activeElement===visual,'Composition lost focus or caret')
 $('textSizeUp').click()
 document.querySelector('#visualBar [data-cmd=undo]').click()
 check(visual.querySelector('p').textContent===original,'Undo history lost after zoom')
 // A multiline title must leave room for the editor in both window styles.
 probe.size(600,585)
 await settle()
 check(innerWidth===600&&innerHeight===585,'Compact viewport unavailable')
 const title=$('title')
 for(const article of [false,true]){
  $('shell').classList.toggle('article-window',article)
  for(const lines of [2,3]){
   title.value='한'.repeat(lines===2?45:75)
   title.dispatchEvent(new Event('input',{bubbles:true}))
   await settle()
   const label=(article?'Article':'Library')+' with '+lines+' title lines'
   check(Math.round(title.clientHeight/parseFloat(getComputedStyle(title).lineHeight))===lines,label+' did not wrap as expected')
   check(title.scrollHeight<=title.clientHeight+1,label+' clipped title')
   for(const id of ['top','paper','visualBar','bottom'])
    check($(id).scrollWidth<=$(id).clientWidth+1,label+' overflowed '+id)
   check(visual.clientHeight>=300,label+' left only '+visual.clientHeight+'px to write')
  }
 }
 return results
}

test('100k article keeps a visible character within one line through maximum zoom and back',
 {skip:process.platform!=='darwin'&&'requires macOS WebKit'},t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'qx-zoom-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const host=join(dir,'zoom-harness')
 try{
  execFileSync('clang',['-fobjc-arc','-Wno-deprecated-declarations','-framework','Cocoa','-framework','WebKit',
   fileURLToPath(new URL('zoom-harness.m',import.meta.url)),'-o',host])
 }catch(error){
  if(error.code==='ENOENT')return t.skip('Clang unavailable')
  throw error
 }
 buildEditorUI(dir)
 const html=join(dir,'index.html')
 fs.writeFileSync(join(dir,'fixture.js'),checks.toString()+'\n('+fixture.toString()+')()')
 fs.writeFileSync(html,fs.readFileSync(html,'utf8').replace('<script src="bundle.js">','<script src="fixture.js"></script><script src="bundle.js">'))
 const {error,results,stack}=JSON.parse(execFileSync(host,[html],{timeout:90000,encoding:'utf8',stdio:['ignore','pipe','pipe']}))
 assert.ok(!error,error+'\n'+stack)
 t.diagnostic(JSON.stringify(results))
 for(const [name,{max,pair=0,line}] of Object.entries(results)){
  assert.ok(max<=line,name+': '+max+'px moved, limit '+line+'px')
  assert.ok(pair<=line,name+': split panes differ by '+pair+'px')
 }
})
