import test from 'node:test'
import assert from 'node:assert/strict'
import {createTitleEditor} from './title.js'

function setup(native=false){
 const listeners={}
 const view={
  CSS:{supports:()=>native},
  ResizeObserver:class{constructor(fn){listeners.measure=fn}observe(){}},
  addEventListener(name,fn){listeners[name]=fn}
 }
 const field={
  ownerDocument:{defaultView:view},clientWidth:400,scrollHeight:30,style:{},value:'',
  addEventListener(name,fn){listeners[name]=fn},
  setSelectionRange(...range){this.selection=range}
 }
 let moves=0
 const resize=createTitleEditor(field,()=>moves++)
 function emit(name,extra){
  const event={preventDefault(){this.defaultPrevented=true},...extra}
  const handle=listeners[name]||field['on'+name]
  handle(event)
  return !!event.defaultPrevented
 }
 return {field,resize,emit,moves:()=>moves}
}

test('Enter advances only after composition and preserves the publish shortcut',()=>{
 const {emit,moves}=setup(true)
 const enter=extra=>emit('keydown',{key:'Enter',...extra})
 emit('compositionstart')
 assert.equal(enter(),false)
 assert.equal(emit('beforeinput',{inputType:'insertParagraph'}),false)
 emit('compositionend')
 for(const extra of [{isComposing:true},{keyCode:229},{metaKey:true},{ctrlKey:true},{key:'ArrowRight'}])
  assert.equal(enter(extra),false)
 assert.equal(moves(),0)
 assert.equal(enter(),true)
 assert.equal(moves(),1)
 assert.equal(emit('beforeinput',{inputType:'insertLineBreak'}),true)
 assert.equal(moves(),2)
})

test('One-line titles preserve paste undo, drop selection and marked text',()=>{
 const {field,emit}=setup()
 field.ownerDocument.execCommand=(cmd,_,text)=>{
  assert.equal(cmd,'insertText')
  assert.equal(text,'두 줄')
  return true
 }
 assert.equal(emit('paste',{clipboardData:{getData:()=>'\n두\r\n줄\n'}}),true)
 Object.assign(field,{value:'한글\n\n제목\u2028',selectionStart:4,selectionEnd:6,selectionDirection:'backward'})
 emit('input')
 assert.equal(field.value,'한글 제목')
 assert.deepEqual(field.selection,[3,5,'backward'])
 emit('compositionstart')
 field.value='쓰는\n중'
 emit('input',{isComposing:true})
 assert.equal(field.value,'쓰는\n중')
 emit('compositionend')
 assert.equal(field.value,'쓰는 중')
})

test('Fallback grows, shrinks and remeasures on width changes without resizing on its own height change',()=>{
 const {field,emit,resize}=setup()
 field.scrollHeight=90
 emit('input')
 assert.equal(field.style.height,'91px')
 field.scrollHeight=60
 emit('measure')
 assert.equal(field.style.height,'91px')
 field.clientWidth=550
 emit('measure')
 assert.equal(field.style.height,'61px')
 field.scrollHeight=30
 resize()
 assert.equal(field.style.height,'31px')
 field.clientWidth=0
 resize()
 field.scrollHeight=120
 field.clientWidth=550
 emit('measure')
 assert.equal(field.style.height,'121px')
 const native=setup(true)
 native.emit('input')
 assert.equal(native.field.style.height,undefined)
})
