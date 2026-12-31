import test from 'node:test'
import assert from 'node:assert/strict'
import {compilePlot,demoIssue} from './assets/demo.mjs'
import {richText,validateRich} from './assets/rich.mjs'
import {hydrate} from './assets/labs.js'
import {esc,render} from './render.mjs'

const quiz={tag:'demo',kind:'QuizDemo',caption:'3 < 4',question:'1 + 2 = ?',choices:['2','3'],answer:1,explanation:'1 + 1 + 1'}
const steps={tag:'demo',kind:'StepsDemo',steps:[{title:'첫 단계',body:'단계 1\n본문'},{title:'둘째 단계',body:'단계 2'}]}
const plot={tag:'demo',kind:'PlotDemo',expression:'a * sin(x)',xmin:-2,xmax:2,params:[{name:'a',min:-2,max:2,step:.1,value:1}]}
const doc=(...children)=>({v:1,children})

test('Plots parse arithmetic with conventional precedence, explicit names and fixed function arities',()=>{
 const fn=compilePlot('a*sin(pi/2)+b*(x-1)^2+c/2')
 assert.deepEqual([...fn.variables],['a','b','c'])
 assert.equal(fn(3,{a:2,b:4,c:6}),21)
 for(const [expr,y] of [['-x^2',-4],['2^-2',.25],['2^3^2',512],['(-2)^2',4],['10-2-1',7],
  ['1e-3 + .5',.501],['min(3, pow(2,4)) + max(2,-3)',5],['log10(100)+ln(e)+cos(0)+sqrt(9)+exp(0)',8]]){
  assert.equal(compilePlot(expr)(2),y,expr)
 }
})
test('Plot expressions cannot call arbitrary JS, traverse properties or overwhelm the parser',()=>{
 for(const expr of ['',null,'Math.sin(x)','alert(1)','a.constructor','__proto__','toString','constructor(1)','x=1','2x',
  'x[0]','sin(x,x)','1e500','(x','x+)','x,2','max(1)','1;2','x'.repeat(257),'('.repeat(65)+'x'+')'.repeat(65)]){
  assert.throws(()=>compilePlot(expr))
  assert.ok(demoIssue({...plot,expression:expr}))
 }
})
test('Demo validation rejects invalid input at both authoring and publishing boundaries',()=>{
 const param=changes=>({...plot,params:[{...plot.params[0],...changes}]})
 for(const node of [
  {...quiz,answer:'1'},{...quiz,answer:2},{...quiz,choices:['a',' ']},{...quiz,question:''},
  {...quiz,choices:Array(9).fill('a')},{...quiz,choices:['a']},{...quiz,explanation:{}},
  {...steps,steps:[]},{...steps,steps:[{title:'a',body:''}]},{...steps,steps:Array(21).fill(steps.steps[0])},
  {...plot,params:[]},{...plot,params:plot.params.concat(plot.params)},{...plot,xmin:2},{...plot,xmax:Infinity},
  {...plot,expression:'x'},{...plot,gamma:'" onload="bad()'},{...plot,caption:'q'.repeat(501)},
  param({name:'d'}),param({value:9}),param({step:0}),param({step:1e-9}),param({value:.55}),param({min:NaN})
 ]){
  assert.ok(demoIssue(node))
  assert.throws(()=>validateRich(doc(node)))
 }
 for(const node of [quiz,steps,plot,{...quiz,choices:Array(8).fill('보기')},
  {...steps,steps:Array(20).fill(steps.steps[0])},{...plot,expression:'x^2',params:[]},
  {...plot,expression:'a*x+b+c',params:['a','b','c'].map(name=>({...plot.params[0],name}))}]){
  assert.equal(demoIssue(node),'')
  assert.deepEqual(validateRich(doc(node)).children,[node])
 }
})
test('Authored text stays escaped in public, private and editable output. Legacy demos retain their attributes',()=>{
 const dangerous={...quiz,question:'"><img src=x onerror="alert(1)"> & ?',caption:'</figure><script>bad()</script>'}
 const source=doc(dangerous,steps,plot,{tag:'demo',kind:'FunctionDemo',fn:'linear'})
 for(const editing of [true,false])for(const locked of [true,false]){
  const {html}=render(JSON.stringify(source),locked,'rich',editing)
  assert.doesNotMatch(html,/<img|<script>/)
  for(const node of [dangerous,steps,plot]){
   const data=esc(JSON.stringify(node))
   assert.ok(html.includes('data-spec="'+data+'"'))
   assert.equal(html.includes('data-qx-node="'+data+'"'),editing)
  }
  assert.match(html,/data-kind="FunctionDemo" data-gamma="1" data-fn="linear"/)
 }
 assert.match(richText(doc(quiz,steps,plot)),/1 \+ 2 = \?.*둘째 단계.*y = a \* sin\(x\)/)
})

// A small DOM adapter exercises the actual hydration and event handlers
// without a browser or a dependency on a web server.
function mount(t,node,editing=false){
 class Element {
  children=[]
  dataset={}
  attrs={}
  append(child){this.children.push(child)}
  replaceChildren(){this.children=[]}
  setAttribute(name,value){this.attrs[name]=value}
  focus(){this.focused=true}
  querySelector(selector){
   assert.equal(selector,'g.demoProbe')
   return this.probe??={}
  }
 }
 const original=globalThis.document
 globalThis.document={createElement:()=>new Element(),createElementNS:()=>new Element()}
 t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
 const el=new Element(),invalid=new Element()
 el.dataset={kind:node.kind,spec:JSON.stringify(node),editing:String(editing)}
 invalid.dataset={kind:node.kind,spec:'{'}
 hydrate({querySelectorAll:s=>s==='.lab'?[invalid,el]:[]})
 assert.ok(invalid.textContent)
 return el
}
test('A quiz supports multiple attempts, reveals its explanation and resets without editing the draft',t=>{
 const el=mount(t,quiz)
 const [,list,note,actions]=el.children
 list.children[0].onclick()
 assert.match(note.textContent,/다시/)
 list.children[1].onclick()
 assert.ok(note.textContent.includes(quiz.explanation))
 actions.children[1].onclick()
 assert.equal(note.textContent,'')
 assert.equal(list.children[0].focused,true)
 actions.children[0].onclick()
 assert.equal(list.children[1].attrs['aria-pressed'],'true')
 assert.deepEqual(JSON.parse(el.dataset.spec),quiz)
})
test('Explanations navigate in both directions and let readers jump to a step or restart',t=>{
 const [head,page,actions]=mount(t,steps).children
 const [prev,next]=actions.children
 assert.ok(prev.disabled)
 next.onclick()
 assert.equal(page.children[1].textContent,steps.steps[1].body)
 prev.onclick()
 assert.equal(page.children[0].textContent,steps.steps[0].title)
 const jump=head.children[1]
 jump.value='1'
 jump.onchange()
 assert.equal(head.children[0].textContent,'2 / 2')
 next.onclick()
 assert.equal(head.children[0].textContent,'1 / 2')
})
test('Live plot sliders, x inspection and reset preserve independent starting values',t=>{
 const el=mount(t,plot,true)
 const [head,svg,,param,probe]=el.children
 const original=svg.innerHTML
 const input=param.children[1]
 input.value='2'
 input.oninput()
 assert.notEqual(svg.innerHTML,original)
 assert.equal(JSON.parse(el.dataset.spec).params[0].value,2)
 probe.children[1].value='1'
 probe.children[1].oninput()
 assert.match(probe.children[2].textContent,/1 → y = 1\.68294/)
 input.value='1'
 input.oninput()
 assert.equal(svg.innerHTML,original)
 input.value='-1'
 input.oninput()
 head.children[1].onclick()
 assert.equal(svg.innerHTML,original)
 assert.deepEqual(JSON.parse(el.dataset.spec),plot)
})
test('Plot discontinuities and invalid domains do not emit nonfinite SVG coordinates',t=>{
 const [,svg]=mount(t,{...plot,expression:'1/x',params:[]}).children
 assert.doesNotMatch(svg.innerHTML,/Infinity|NaN/)
 assert.match(svg.innerHTML,/stroke-linejoin="round"[^>]* d="M[^"]+M/)
})
test('A plot with no real samples explains the domain problem',t=>{
 const [,svg,note]=mount(t,{...plot,expression:'sqrt(-1)',params:[]}).children
 assert.ok(note.textContent)
 assert.doesNotMatch(svg.innerHTML,/Infinity|NaN/)
})

test('Dice decisions compare the same iteration across the discount boundary',()=>{
 const fields={input:{value:'1'},output:{},svg:{},strong:{},p:{}}
 const buttons=[{},{},{}]
 const el={dataset:{kind:'ValueIterationDemo',gamma:'1'},querySelector:k=>fields[k],querySelectorAll:k=>k==='button'?buttons:[]}
 hydrate({querySelectorAll:k=>k==='.lab'?[el]:[]})
 const result=()=>fields.p.textContent+' '+fields.output.textContent
 assert.match(result(),/초기 γ = 1\.00/)
 buttons[2].onclick()
 assert.match(result(),/quit/)
 buttons[2].onclick()
 assert.match(result(),/stay/)
 for(const [gamma,expected] of [['0.89',/quit/],['0.90',/동점/],['0.91',/stay/]]){
  fields.input.value=gamma;fields.input.oninput()
  assert.match(result(),expected)
  assert.ok(result().includes('현재 γ = '+gamma))
  assert.match(fields.output.textContent,/t = 2/)
 }
 buttons[0].onclick()
 assert.equal(fields.input.value,'1')
 assert.doesNotMatch(result(),/quit|stay|동점/)
})

const comparison={
 tag:'demo',kind:'CompareDemo',curves:[{name:'f',expression:'x^2'},{name:'접선',expression:'2*a*x-a^2'}],
 xmin:-4,xmax:4,params:[{name:'a',label:'접점',min:-2,max:2,value:1,step:.5}]
}
test('Custom comparison plots validate every expression, shared slider and curve name',()=>{
 const original=comparison.curves
 const three={...comparison,curves:[...original,{name:'g',expression:'b*x'}],
  params:[...comparison.params,{...comparison.params[0],name:'b',label:'기울기'}]}
 assert.equal(demoIssue(comparison),'')
 assert.equal(demoIssue(three),'')
 assert.match(richText(doc(three)),/접선.*기울기/)
 for(const bad of [
  {...comparison,curves:[original[0]]},{...comparison,curves:Array(5).fill(original[0])},
  {...comparison,curves:[...original,{name:'접선 ',expression:'x'}]},
  {...comparison,curves:[...original,{name:' ',expression:'x'}]},
  {...comparison,curves:[...original,{name:'g',expression:'x',html:'abc'}]},
  {...comparison,curves:[...original,{name:'g',expression:'document.write(1)'}]},
  {...comparison,params:[{...comparison.params[0],label:'x'.repeat(61)}]},
  {...three,params:comparison.params},{...comparison,params:three.params}
 ])assert.throws(()=>validateRich(doc(bad)))
})
test('Shared controls update both curves, probe values, difference and reset without changing the source',t=>{
 const el=mount(t,comparison,true)
 const [head,svg,,legend,,param,probe]=el.children
 const original=svg.innerHTML
 const read=()=>legend.children.map(row=>row.children.at(-1).textContent)
 assert.deepEqual(read(),['0','-1','-1'])
 assert.match(svg.innerHTML,/stroke-dasharray="10 6"/)
 assert.equal(param.children[1].attrs['aria-label'],'a · 접점')
 probe.children[1].value='1'
 probe.children[1].oninput()
 assert.deepEqual(read(),['1','1','0'])
 param.children[1].value='2'
 param.children[1].oninput()
 assert.deepEqual(read(),['1','0','-1'])
 assert.notEqual(svg.innerHTML,original)
 assert.equal(JSON.parse(el.dataset.spec).params[0].value,2)
 assert.equal(comparison.params[0].value,1)
 head.children[1].onclick()
 assert.deepEqual(read(),['0','-1','-1'])
 assert.equal(svg.innerHTML,original)
 assert.deepEqual(JSON.parse(el.dataset.spec),comparison)
})
test('Unavailable values are identified per curve and authored labels stay out of SVG markup',t=>{
 const unsafe='<img src=x onerror="alert(1)">'
 const node={...comparison,curves:[...comparison.curves,{name:unsafe,expression:'sqrt(-1)'},{name:'inverse',expression:'1/x'}]}
 const el=mount(t,node)
 const [,svg,note,legend]=el.children
 assert.ok(note.textContent.includes(unsafe))
 assert.equal(legend.children.length,4)
 assert.match(legend.children[2].children.at(-1).textContent,/범위/)
 assert.doesNotMatch(svg.innerHTML+svg.probe.innerHTML,/Infinity|NaN|<img/)
 assert.doesNotMatch(render(doc(node),false,'rich').html,/<img/)
})
