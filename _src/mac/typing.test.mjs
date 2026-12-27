import test from 'node:test'
import assert from 'node:assert/strict'
import {handleTyping,pasteLink} from './typing.js'

// One | marks a caret. Two delimit a selection. A native edit is left to WebKit.
function edit(input,key='Enter',extra={},paste){
 const a=input.indexOf('|'),b=Math.max(a,input.lastIndexOf('|')-1)
 const value=input.replaceAll('|','')
 const target={id:'body',tagName:'TEXTAREA',value,selectionStart:a,selectionEnd:b}
 let prevented=false,output
 const event={target,key,preventDefault(){prevented=true},...extra}
 if(paste!==undefined)event.clipboardData={files:[],getData:kind=>kind==='text/plain'?paste:''}
 const action=paste===undefined?handleTyping:pasteLink
 const handled=action(event,(from,to,text,start=text.length,end=start)=>{
  assert.equal(output,undefined,'one undo step')
  const next=value.slice(0,from)+text+value.slice(to)
  const i=from+start,j=from+end
  output=next.slice(0,i)+'|'+(j>i?next.slice(i,j)+'|':'')+next.slice(j)
 })
 assert.equal(Boolean(handled),prevented)
 assert.equal(prevented,output!==undefined)
 return output
}
test('Enter continues Markdown with original spacing and resets task state',()=>{
 for(const [input,expected] of [
  ['- 첫 항목|','- 첫 항목\n- |'],
  ['  + [x] 끝|','  + [x] 끝\n  + [ ] |'],
  ['* [ ] 읽기|','* [ ] 읽기\n* [ ] |'],
  ['09.  한글|','09.  한글\n10.  |'],
  ['9) 하나|둘','9) 하나\n10) |둘'],
  ['> > 인용|','> > 인용\n> > |'],
  ['> 01. [X] 답|','> 01. [X] 답\n> 02. [ ] |']
 ])assert.equal(edit(input),expected)
})
test('Enter removes just the empty marker and preserves surrounding lines',()=>{
 assert.equal(edit('첫째\n- [ ] |\n끝'),'첫째\n|\n끝')
 assert.equal(edit('  2. |'),'|')
 assert.equal(edit('> - |'),'> |')
 assert.equal(edit('> > |'),'> |')
 assert.equal(edit('> |'),'|')
})
test('Enter leaves plain text, selections, modifiers and IME composition alone',()=>{
 for(const input of ['한글|','-12|','---|','- |첫째','- |항목|','2026.12.27|'])assert.equal(edit(input),undefined)
 for(const extra of [{isComposing:true},{keyCode:229},{shiftKey:true},{metaKey:true},{altKey:true},{ctrlKey:true},{defaultPrevented:true}]){
  assert.equal(edit('- 한글|','Enter',extra),undefined)
 }
 assert.equal(edit('- 한글|','Tab',{isComposing:true}),undefined)
 assert.equal(edit('- 한글|','Enter',{target:{id:'cv',tagName:'TEXTAREA'}}),undefined)
})
test('Fenced code keeps indentation without interpreting list markers',()=>{
 assert.equal(edit('```py\n  - 한글|'),'```py\n  - 한글\n  |')
 assert.equal(edit('~~~~\n~~~\n- 한글|'),undefined)
 assert.equal(edit('~~~\n~~~\n- 한글|'),'~~~\n~~~\n- 한글\n- |')
 assert.equal(edit('\tprint(1)|'),'\tprint(1)\n\t|')
})
test('Tab moves only lists, code or selected lines and preserves the selection',()=>{
 const reverse={shiftKey:true}
 assert.equal(edit('글|','Tab'),undefined)
 assert.equal(edit('|한글|','Tab'),undefined)
 assert.equal(edit('- 그대로|','Tab',reverse),undefined)
 assert.equal(edit('- 목록|','Tab'),'  - 목록|')
 assert.equal(edit('  - 목록|','Tab',reverse),'- 목록|')
 assert.equal(edit('~~~py\nprint(|)','Tab'),'~~~py\nprint(  |)')
 const input='앞\n|첫째\n둘째\n|셋째'
 const shifted=edit(input,'Tab')
 assert.equal(shifted,'앞\n  |첫째\n  둘째\n|셋째')
 assert.equal(edit(shifted,'Tab',reverse),input)
 assert.equal(edit('  |첫째\n | 둘째','Tab',reverse),'|첫째\n|둘째')
})
test('URL paste wraps a selected label without intercepting ordinary paste or code',()=>{
 const link=(input,url,extra={})=>edit(input,'paste',extra,url)
 const url='https://example.org/a_(b)?id=1#test'
 assert.equal(link('자료 |강의 노트|.',url),'자료 [강의 노트](https://example.org/a_%28b%29?id=1#test)|.')
 for(const input of ['선택 없음|','|줄\n바꿈|','[|기존 링크|](./x)','`|코드|`','~~~\n|함수|','|https://example.org|'])assert.equal(link(input,url),undefined)
 for(const text of ['한글','http://','javascript:alert(1)','https://name:pass@example.org','https://example.org a','https://example.org\n설명'])assert.equal(link('|링크|',text),undefined)
 assert.equal(link('|링크|',url,{isComposing:true}),undefined)
})
