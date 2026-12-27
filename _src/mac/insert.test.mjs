import {test} from 'node:test'
import assert from 'node:assert/strict'
import katex from '../vendor/katex.mjs'
import {qxMathSource,qxChartFromGrid,qxGridPaste} from './insert.js'
import {chartHTML,chartSpecValid} from '../assets/charts.mjs'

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
