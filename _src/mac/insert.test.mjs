import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import katex from '../vendor/katex.mjs'
import {qxMathNode,qxMathSource,qxMathTab,qxChartFromGrid,qxGridPaste} from './insert.js'
import {validateRich} from '../assets/rich.mjs'
import {chartHTML,chartSpecValid} from '../assets/charts.mjs'

test('Math accents never match the editor action button styles in either theme',()=>{
 for(const tex of ['\\bar{\\alpha}_t','\\hat{x}_0','\\widehat{xy}','\\bar X','\\vec v','\\tilde z','\\dot x','\\ddot y']){
  const html=katex.renderToString(tex,{trust:false,throwOnError:true})
  assert.match(html,/<span class="mord accent">/)
 }
 const css=readFileSync(new URL('studio.css',import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'')
 const selectors=[...css.matchAll(/([^{}]+)\{/g)].flatMap(m=>m[1].split(','))
 const rules=selectors.filter(s=>/\.accent\b/.test(s)&&!s.includes(':not(.accent)'))
 assert.ok(rules.some(s=>s.trim()==='button.accent'))
 for(const rule of rules)assert.match(rule,/\bbutton\.accent\b/)
})

test('Multiline LaTeX and long expressions survive a rich round trip without truncation',()=>{
 const raw=tex=>[{type:'latex',values:[tex]}]
 const formula='\\begin{aligned}\n\\bar{\\alpha}_t &= a \\\\\n\\hat{x}_0 &= b\n\\end{aligned}'
 const roundTrip=node=>validateRich(JSON.stringify({v:1,children:[node]})).children[0]
 for(const tex of [formula,'x+'.repeat(1024)+'y','x+'.repeat(2047)+'xy']){
  const node=roundTrip(qxMathNode(raw(tex),true))
  assert.equal(node.tex,tex)
  assert.equal(node.block,true)
  assert.equal(qxMathSource(node.parts??raw(node.tex)),tex)
  if(tex===formula){
   assert.deepEqual(node.parts,raw(tex))
   assert.match(katex.renderToString(tex,{displayMode:true,throwOnError:true}),/class="mord accent"/)
  }
 }
 assert.throws(()=>qxMathNode(raw('a'.repeat(4097)),false),/4,096/)
 assert.throws(()=>qxMathNode([...raw('x'.repeat(2048)),...raw('y'.repeat(2048))],false),/4,096/)
})

test('Visual equation fields compose without requiring commands from the author',()=>{
 const part=(type,...values)=>({type,values})
 const expression=qxMathSource([
  part('input','y ='),part('fraction','1','2'),part('input','×'),
  part('power','x','10'),part('input','+'),part('root','α+3')
 ])
 assert.equal(expression,'y = \\frac{1}{2} \\times  {x}^{10} + \\sqrt{\\alpha +3}')
 const formulas=[
  expression,
  qxMathSource([part('integral','0','π','sin(x)','x')]),
  qxMathSource([part('sum','i=1','n','i^2')]),
  qxMathSource([part('matrix','1','α','β','1')]),
  qxMathSource([part('limit','x','0','sin(x)/x')]),
  qxMathSource([part('input','sqrt(1+x^12) ≤ 8')])
 ]
 for(const tex of formulas)assert.match(katex.renderToString(tex,{trust:false,throwOnError:true}),/class="katex"/)
 assert.throws(()=>qxMathSource([part('fraction','1','')]))
 assert.throws(()=>qxMathSource([part('unknown','1')]))
 assert.equal(qxMathSource([part('latex','\\sin(x)')]),'\\sin(x)')
})
function equationInput(value='',at=value.length){
 return {
  value,selectionStart:at,selectionEnd:at,maxLength:2048,changes:0,
  setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b},
  setRangeText(text,a=this.selectionStart,b=this.selectionEnd){
   this.value=this.value.slice(0,a)+text+this.value.slice(b)
   this.setSelectionRange(a+text.length,a+text.length)
  },
  dispatchEvent(e){assert.equal(e.type,'input');this.changes++},
  tab(options={}){
   let prevented=false
   qxMathTab({key:'Tab',target:this,preventDefault(){prevented=true},...options})
   return prevented
  }
 }
}
test('Equation Tab expands nested templates without storing markers or losing surrounding text',()=>{
 const field=equationInput('y=\\frac+z',7)
 assert.ok(field.tab())
 assert.equal(field.value,'y=\\frac{}{}+z')
 assert.equal(field.selectionStart,8)
 field.setRangeText('\\sqrt')
 assert.ok(field.tab())
 field.setRangeText('x^2')
 assert.ok(field.tab())
 assert.ok(field.tab())
 field.setRangeText('\\mathbb')
 assert.ok(field.tab())
 field.setRangeText('R')
 assert.ok(field.tab())
 assert.ok(field.tab())
 assert.equal(field.value,'y=\\frac{\\sqrt{x^2}}{\\mathbb{R}}+z')
 assert.equal(field.selectionStart,field.value.indexOf('+z'))
 assert.equal(field.changes,3)
 assert.ok(!field.tab())
})
test('Equation Tab preserves surrounding lines and supports accented symbols in a textarea',()=>{
 const prefix='a = b \\\\\n',tail='_t\n+ c'
 const field=equationInput(prefix+'\\bar'+tail,prefix.length+4)
 field.maxLength=-1
 assert.ok(!field.tab(),'Do not expand across an existing subscript')
 const clean=equationInput(prefix+'\\bar\n+ c',prefix.length+4)
 clean.maxLength=-1
 assert.ok(clean.tab())
 clean.setRangeText('\\alpha')
 assert.ok(clean.tab())
 clean.setRangeText('_t')
 assert.equal(clean.value,prefix+'\\bar{\\alpha}'+tail)
})
test('Equation bounds advance through both limits before handing Tab back to the browser',()=>{
 for(const command of ['\\int','\\sum','\\prod']){
  const field=equationInput(command)
  assert.ok(field.tab())
  field.setRangeText('0')
  assert.ok(field.tab())
  field.setRangeText('n')
  assert.ok(field.tab())
  field.setRangeText('x')
  assert.equal(field.value,command+'_{0}^{n}x')
  assert.ok(!field.tab())
  assert.match(katex.renderToString(field.value,{trust:false,throwOnError:true}),/class="katex"/)
 }
})
test('Equation Tab respects composition, limits, manual caret moves and normal field navigation',()=>{
 for(const options of [{shiftKey:true},{ctrlKey:true},{metaKey:true},{altKey:true},{key:'Enter'},{isComposing:true},{keyCode:229},{defaultPrevented:true}]){
  const field=equationInput('\\frac')
  assert.ok(!field.tab(options))
  assert.equal(field.value,'\\frac')
 }
 for(const field of [equationInput('\\unknown'),equationInput('\\\\frac'),equationInput('\\frac{x}',5),
  equationInput('\\sum_i',4),equationInput('\\fraction',5),equationInput('x'.repeat(2043)+'\\frac'),
  Object.assign(equationInput('\\frac5',5),{selectionEnd:6})]){
  assert.ok(!field.tab())
  assert.equal(field.changes,0)
 }
 const field=equationInput('\\frac')
 field.tab()
 field.setSelectionRange(1,1)
 assert.ok(!field.tab())
})

test('Spreadsheet paste keeps empty cells and checks grid bounds and numeric values',()=>{
 const grid=qxGridPaste('x\tA\tB\r\n1\t1,024\t5\r\n2\t42\t-4\r\n',50,9)
 assert.deepEqual(qxGridPaste('가\t\t다\n\t나\t',2,3),[['가','','다'],['','나','']])
 assert.throws(()=>qxGridPaste('a\tb\tc',3,2))
 assert.throws(()=>qxGridPaste('a\nb',1,3))
 assert.throws(()=>qxChartFromGrid('pie','제목',grid,[]))
 assert.throws(()=>qxChartFromGrid('pie','',[['x','y'],['1','-2']],[]))
 assert.throws(()=>qxChartFromGrid('line','',[['x','y'],['1','']],[]))
 assert.throws(()=>qxChartFromGrid('scatter','',[['x','y'],['가','10']],[]))
 for(const kind of ['line','bar','scatter']){
  const node=qxChartFromGrid(kind,'제목',grid,['#3d4e5f','#001122'])
  assert.deepEqual(node.series.map(s=>s.values),[[1024,42],[5,-4]])
  const html=chartHTML(node)
  assert.match(html,/role="img"/)
  assert.doesNotMatch(html,/NaN|Infinity|undefined/)
 }
})
test('Charts escape source text and reject unsafe SVG inputs and invalid numbers',()=>{
 const one={tag:'chart',kind:'pie',title:'<svg onload="alert(1)">',labels:['<b>나</b>'],series:[{name:'<iframe>',values:[10]}]}
 const html=chartHTML(one)
 assert.ok(chartSpecValid(one))
 assert.match(html,/&lt;svg/)
 assert.match(html,/<circle/)
 assert.equal(html.match(/<svg\b/g)?.length,1)
 assert.doesNotMatch(html,/<b>|<iframe>|<script>|id=|<foreignObject/)
 for(const value of [NaN,Infinity,1e20,'10',-1,0,null])assert.equal(chartHTML({...one,series:[{name:'x',values:[value]}]}),'')
 for(const color of ['#fff','var(--accent)','url(https://example.com)','" onload="'])assert.equal(chartHTML({...one,series:[{...one.series[0],color}]}),'')
 for(const kind of ['line','bar','scatter'])for(const value of [0,-10,11,.001]){
  const mark=chartHTML({...one,kind,labels:['1'],series:[{name:'x',values:[value]}]})
  assert.match(mark,/<svg/)
  assert.doesNotMatch(mark,/NaN|Infinity/)
 }
})
