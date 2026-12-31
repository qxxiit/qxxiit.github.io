import {demoIssue,qxDemoKinds} from '../assets/demo.mjs'
import katex from '../vendor/katex.mjs'
import {lectureMacros} from '../render.mjs'
import {chartHTML,chartSpecValid} from '../assets/charts.mjs'
import {hydrate} from '../assets/labs.js'

// One dialog per edit. A node leaves the dialog only on explicit insertion.
function qxEl(tag,cls='',...children){
 const element=document.createElement(tag)
 if(cls)element.className=cls
 element.append(...children)
 return element
}
const qxRow=(...items)=>qxEl('div','ix-row',...items)
const qxLabel=(label,field)=>qxEl('label','ix-field',qxEl('span','',label),field)
const qxHint=text=>qxEl('div','ix-hint',text)
function qxInput(value='',props={}){
 return Object.assign(qxEl('input'),{type:'text',spellcheck:false,value,...props})
}
function qxAction(text,onclick,cls=''){
 return Object.assign(qxEl('button',cls,text),{type:'button',onclick})
}
function qxChoices(options,value,change){
 const select=qxEl('select')
 for(const [key,name] of options)select.add(new Option(name,key))
 select.value=value
 select.onchange=()=>change(select.value)
 return select
}
function qxPlain(node){
 if(typeof node==='string')return node
 if(node?.tag==='br')return '\n'
 return node?.children?.map(qxPlain).join('')||''
}
function qxError(message){throw Error(message)}
export function openInsert(kind,existing,done){
 const definitions={
  math:['수식',qxMathForm],chart:['그래프',qxChartForm],demo:['인터랙티브 데모',qxDemoForm],
  table:['표',qxTableForm],link:['링크',qxLinkForm],code:['코드',qxCodeForm],image:['이미지',qxImageForm]
 }
 if(!Object.hasOwn(definitions,kind))return
 const [title,build]=definitions[kind]
 const converting=kind==='math'&&existing?.selection===true
 const editing=!!existing&&existing.tag!==undefined&&existing.new!==true&&!converting
 const dialog=qxEl('dialog','qxInsert ix-'+kind),body=qxEl('div','ix-body'),error=qxEl('div','ix-error')
 dialog.setAttribute('aria-label',title)
 const cancel=()=>dialog.close()
 const submit=qxAction(converting?'수식으로 변환':editing?'적용':'삽입',commit,'ix-ok')
 const x=qxAction('×',cancel,'ix-x')
 x.setAttribute('aria-label','닫기')
 error.setAttribute('role','alert')
 dialog.append(qxEl('div','ix-head',qxEl('h2','',title),x),body,qxEl('div','ix-foot',error,qxAction('취소',cancel),submit))
 const report=message=>{error.textContent=message||''}
 const get=build(body,existing||{},report,submit)
 function commit(){
  if(submit.disabled)return
  let node
  try{node=get()}catch(e){report(e.message);return}
  if(!node)return
  dialog.close()
  done(node)
 }
 dialog.onkeydown=e=>{
  if(e.isComposing||e.keyCode===229)return
  if(e.key==='Enter'&&(e.metaKey||e.ctrlKey||e.target.type==='text'&&['link','image'].includes(kind))){
   e.preventDefault();e.stopPropagation();commit()
  }
 }
 dialog.onclose=()=>dialog.remove()
 document.body.append(dialog);dialog.showModal()
 const initial=body.querySelector('[autofocus]')||body.querySelector('input[type=text],textarea,select')
 initial?.focus()
 if(initial?.type==='text'||kind==='math'&&initial?.type==='textarea')initial.select()
 return dialog
}

const qxMathTypes={
 input:['직접 입력',['식'],['']],
 fraction:['분수',['분자','분모'],['a','b']],
 power:['거듭제곱',['밑','지수'],['x','2']],
 index:['아래 첨자',['기호','첨자'],['x','i']],
 root:['제곱근',['루트 안의 식'],['x']],
 sum:['합',['시작','끝','항'],['i=1','n','i']],
 integral:['적분',['하한','상한','함수','변수'],['0','1','x','x']],
 limit:['극한',['변수','극한값','함수'],['x','0','sin(x)/x']],
 matrix:['행렬',['1행 1열','1행 2열','2행 1열','2행 2열'],['1','0','0','1']],
 latex:['LaTeX',['LaTeX 식'],['']]
}
const qxSymbols={
 'π':'pi','α':'alpha','β':'beta','γ':'gamma','δ':'delta','μ':'mu','σ':'sigma','λ':'lambda','θ':'theta','φ':'phi','Δ':'Delta',
 '∞':'infty','±':'pm','×':'times','÷':'div','·':'cdot','≠':'ne','≤':'le','≥':'ge','≈':'approx','→':'to','∈':'in','∂':'partial','∇':'nabla','∑':'sum','∫':'int','√':'surd'
}
// A step is the exact punctuation crossed by one Tab. Keep the stops out
// of the formula itself, including when templates are nested.
const qxMathSteps=new Map([
 ...['frac','dfrac','tfrac','binom','overset','underset'].map(name=>[name,['{','}{','}']]),
 ...['sum','prod','int','bigcup','bigcap'].map(name=>[name,['_{','}^{','}']]),
 ...['lim','argmin','argmax'].map(name=>[name,['_{','}']]),
 ...['sqrt','mathbb','mathbf','mathcal','mathrm','mathsf','text','operatorname','boldsymbol','bm',
    'bar','hat','tilde','vec','overline','underline','norm','abs'].map(name=>[name,['{','}']])
])
const qxMathStops=new WeakMap()
export function qxMathTab(e){
 if(e.key!=='Tab'||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.isComposing||e.keyCode===229)return
 const field=e.target,at=field.selectionStart
 if(field.readOnly||field.disabled||at==null||at!==field.selectionEnd)return
 const before=field.value.slice(0,at),after=field.value.slice(at)
 const prev=qxMathStops.get(field)
 qxMathStops.delete(field)
 const steps=prev&&before.startsWith(prev.prefix)&&after===prev.suffix?prev.steps:[]
 const name=/(?:^|[^\\])\\([A-Za-z]+)$/.exec(before)?.[1]
 const snippet=qxMathSteps.get(name)
 if(snippet&&!/^[a-zA-Z{_^]/.test(after)){
  const extra=snippet.join('')
  if(field.maxLength>=0&&field.value.length+extra.length>field.maxLength)return
  e.preventDefault()
  // Preserve the native undo stack when WebKit supports insertText.
  const previous=field.value
  if(field.ownerDocument?.activeElement===field)field.ownerDocument.execCommand?.('insertText',false,extra)
  if(field.value===previous){
   field.setRangeText(extra,at,at,'end')
   field.dispatchEvent(new Event('input',{bubbles:true}))
  }
  steps.unshift(...snippet)
 }else if(steps.length)e.preventDefault()
 else return
 const next=at+steps.shift().length
 field.setSelectionRange(next,next)
 if(steps.length)qxMathStops.set(field,{prefix:field.value.slice(0,next),suffix:field.value.slice(next),steps})
 return true
}
function qxMathField(s){
 return String(s).trim().replace(/[παβγδμσλθφΔ∞±×÷·≠≤≥≈→∈∂∇∑∫√]/g,c=>'\\'+qxSymbols[c]+' ')
 .replace(/(^|[^\\a-zA-Z])(sin|cos|tan|exp|log|ln)\b/g,'$1\\$2 ')
 .replace(/\bsqrt\(([^()]*)\)/g,'\\sqrt{$1}').replace(/([\^_])(-?\d{2,})/g,'$1{$2}')
}
export function qxMathSource(parts){
 if(!Array.isArray(parts)||!parts.length||parts.length>32)qxError('수식은 최대 32개 요소로 만들 수 있어요.')
 const tex=parts.map(({type,values})=>{
  if(!Object.hasOwn(qxMathTypes,type)||!Array.isArray(values)||values.length!==qxMathTypes[type][1].length||
   values.some(v=>typeof v!=='string'||!v.trim()))qxError('비어 있는 수식 칸을 채워 주세요.')
  if(values.some(v=>v.length>4096))qxError('수식은 4,096자까지 지원합니다.')
  if(type==='latex')return values[0]
  const [a,b,c,d]=values.map(qxMathField)
  switch(type){
   case 'fraction':return '\\frac{'+a+'}{'+b+'}'
   case 'power':return '{'+a+'}^{'+b+'}'
   case 'index':return '{'+a+'}_{'+b+'}'
   case 'root':return '\\sqrt{'+a+'}'
   case 'sum':return '\\sum_{'+a+'}^{'+b+'} '+c
   case 'integral':return '\\int_{'+a+'}^{'+b+'} '+c+'\\,\\mathrm{d}'+d
   case 'limit':return '\\lim_{'+a+'\\to '+b+'} '+c
   case 'matrix':return '\\begin{bmatrix}'+a+' & '+b+' \\\\ '+c+' & '+d+'\\end{bmatrix}'
   default:return a
  }
 }).join(' ').trim()
 if(tex.length>4096)qxError('수식은 4,096자까지 지원합니다.')
 return tex
}
export function qxMathNode(parts,block){
 const node={tag:'math',tex:qxMathSource(parts),block}
 // Older rich documents allow at most 2,048 characters per template field.
 // A longer expression reopens as a single editable LaTeX source.
 if(parts.every(p=>p.values.every(v=>v.length<=2048)))node.parts=structuredClone(parts)
 return node
}
function qxMathForm(body,old,report,submit){
 let parts=old.tex?[{type:'latex',values:[String(old.tex)]}]:[{type:'input',values:['']}]
 try{if(old.tex&&qxMathSource(old.parts)===old.tex)parts=structuredClone(old.parts)}catch{}
 const preview=qxEl('div','ix-equation'),rows=qxEl('div','ix-mathRows')
 preview.tabIndex=0
 preview.setAttribute('role','region')
 preview.setAttribute('aria-label','수식 미리보기')
 const placement=qxChoices([['block','독립 수식'],['inline','문장 안에']],old.block===false?'inline':'block',update)
 placement.setAttribute('aria-label','수식 위치')
 const symbols=qxEl('div','ix-symbols')
 let active=null,state=null
 function update(){
  state=null;submit.disabled=true;preview.replaceChildren();report()
  if(parts.length===1&&parts[0].type==='input'&&!parts[0].values[0].trim()){
   preview.append(qxHint('아래에서 원하는 모양을 고르거나 식을 입력하세요.'));return
  }
  const block=placement.value==='block'
  let node
  try{node=qxMathNode(parts,block)}catch(e){preview.append(qxHint(e.message));return}
  try{
   preview.innerHTML=katex.renderToString(node.tex,{displayMode:block,throwOnError:true,trust:false,maxSize:20,maxExpand:600,strict:'ignore',
    macros:{...lectureMacros}})
   state=node;submit.disabled=false
  }catch{preview.append(qxHint('식을 완성하면 미리보기가 나타납니다. 괄호와 입력값을 확인하세요.'))}
 }
 function draw(index){
  rows.replaceChildren();active=null
  for(const [i,part]of parts.entries()){
   const [title,labels]=qxMathTypes[part.type]
   const grid=qxEl('div','ix-operands ix-'+part.type)
   const remove=qxAction('−',()=>{
    parts.splice(i,1)
    if(!parts.length)parts.push({type:'input',values:['']})
    draw(Math.min(i,parts.length-1))
   })
   remove.setAttribute('aria-label',title+' 지우기')
   const row=qxEl('div','ix-mathRow',qxEl('b','',title),grid,remove)
   for(const [j,label]of labels.entries()){
    // Do not truncate pasted TeX. Validate the entire expression in update().
    const input=part.type==='input'||part.type==='latex'
     ?Object.assign(qxEl('textarea'),{value:part.values[j],rows:3,wrap:'soft',spellcheck:false,
       autocapitalize:'off',autocomplete:'off',placeholder:part.type==='input'?'예) y = 2x + 1':'예) \\frac{1}{2}'})
     :qxInput(part.values[j],{maxLength:2048})
    input.onfocus=()=>{active=input}
    input.onblur=()=>qxMathStops.delete(input)
    input.onkeydown=qxMathTab
    input.oninput=()=>{part.values[j]=input.value;update()}
    if(!i&&!j)input.autofocus=true
    grid.append(qxLabel(label,input))
   }
   rows.append(row)
  }
  update()
  const field=rows.children[index]?.querySelector('input,textarea')
  if(field){field.focus();field.select()}
 }
 function add(type){
  const next={type,values:[...qxMathTypes[type][2]]}
  if(parts.length===1&&parts[0].type==='input'&&!parts[0].values[0].trim())parts=[next]
  else if(parts.length>=32){report('수식 요소는 32개까지 넣을 수 있어요.');return}
  else parts.push(next)
  draw(parts.length-1)
 }
 const templates=qxEl('div','ix-templates')
 for(const [type,[label]]of Object.entries(qxMathTypes))templates.append(qxAction(label,()=>add(type)))
 for(const symbol of ['+','−','=','(',')',...Object.keys(qxSymbols)]){
  const b=qxAction(symbol,()=>{
   if(!active||!active.isConnected)active=rows.querySelector('input,textarea')
   active.focus()
   const text=symbol==='−'?'-':symbol
   active.setRangeText(text,active.selectionStart,active.selectionEnd,'end')
   active.dispatchEvent(new Event('input'))
  })
  b.onmousedown=e=>e.preventDefault()
  symbols.append(b)
 }
 const reset=qxAction('비우기',()=>{parts=[{type:'input',values:['']}];draw(0)})
 if(old.tex&&old.tag==='math'&&!old.new){
  const before=qxEl('div','ix-equation')
  before.tabIndex=0
  try{before.innerHTML=katex.renderToString(old.tex,{displayMode:old.block!==false,throwOnError:true,trust:false,maxSize:20,maxExpand:600,strict:'ignore',macros:{...lectureMacros}})}
  catch{before.textContent=old.tex}
  before.translate=false
  const tex=qxHint(old.tex);tex.translate=false
  body.append(qxEl('details','ix-compare',qxEl('summary','','원본과 비교'),before,tex))
 }
 body.append(qxRow(placement,reset),preview,templates,rows,symbols,qxHint('줄바꿈은 Enter, 적용은 ⌘Enter. \\frac, \\sqrt, \\sum 뒤에서 Tab을 누르면 괄호가 생겨요. 다시 누르면 다음 칸으로 이동합니다.'))
 draw(0)
 return ()=>state
}


// Text cells, including pasted spreadsheet values, are never parsed as HTML.
export function qxGridPaste(text,maxRows,maxCols){
 const grid=String(text).replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n').map(row=>row.split('\t'))
 if(grid.length>maxRows||grid.some(r=>r.length>maxCols))qxError('붙여넣은 범위가 너무 커요. 최대 '+maxRows+'행, '+maxCols+'열까지 가능합니다.')
 if(grid.some(r=>r.some(c=>c.length>2048)))qxError('한 칸에는 2,048자까지 넣을 수 있어요.')
 return grid
}
function qxGrid(initial,chart,update,report,pristine){
 const maxRows=chart?1001:50,maxCols=chart?9:16
 const minRows=chart?2:1,minCols=chart?2:1
 let rows=initial.length,cols=initial[0].length
 const area=qxEl('div','ix-grid'),table=qxEl('table'),tools=qxEl('div','ix-gridTools')
 area.append(table)
 let heading=true
 function limits(v,low,high){return Math.max(low,Math.min(high,Math.floor(v)))}
 function draw(notify=true){
  table.replaceChildren()
  const colgroup=qxEl('colgroup')
  for(let c=0;c<cols;c++)colgroup.append(qxEl('col'))
  table.append(colgroup)
  for(let r=0;r<rows;r++){
   const tr=qxEl('tr')
   for(let c=0;c<cols;c++){
    const box=qxInput(initial[r]?.[c]??'',{maxLength:2048,placeholder:chart?r===0?(c?'계열 '+c:'항목'):(c?'값':'이름'):r===0&&heading?'제목 '+(c+1):''})
    box.setAttribute('aria-label',(r+1)+'행 '+(c+1)+'열')
    box.oninput=()=>{pristine=false;initial[r]??=[];initial[r][c]=box.value;update()}
    box.onkeydown=e=>{
     if(e.isComposing||e.keyCode===229||e.metaKey||e.ctrlKey)return
     if(!['Enter','ArrowUp','ArrowDown'].includes(e.key))return
     e.preventDefault()
     const next=r+(e.key==='ArrowUp'||e.key==='Enter'&&e.shiftKey?-1:1)
     if(next===rows&&e.key==='Enter'&&rows<maxRows){rows++;sync();draw()}
     const input=table.rows[next]?.cells[c]?.firstChild
     input?.focus();input?.select()
    }
    box.onpaste=e=>{
     const text=e.clipboardData?.getData('text/plain')||''
     if(!/[\t\r\n]/.test(text))return
     e.preventDefault()
     let values
     try{values=qxGridPaste(text,maxRows-r,maxCols-c)}catch(error){report(error.message);return}
     // Whole-sheet paste into a new grid replaces sample rows. Never
     // discard a user's existing values outside the pasted rectangle.
     if(!r&&!c&&pristine&&values.length>1&&values[0].length>1){
      initial.splice(0);rows=minRows;cols=minCols
     }
     pristine=false
     rows=Math.max(rows,r+values.length);cols=Math.max(cols,c+Math.max(...values.map(x=>x.length)))
     for(const [i,line]of values.entries()){
      initial[r+i]??=[]
      for(const [j,cell] of line.entries())initial[r+i][c+j]=cell
     }
     sync();draw();table.rows[r].cells[c].firstChild.focus()
    }
    tr.append(qxEl(r===0&&heading?'th':'td','',box))
   }
   table.append(tr)
  }
  if(notify)update()
 }
 const count=qxInput('1',{type:'number',min:1,max:maxRows-Number(chart)})
 const width=qxInput('1',{type:'number',min:1,max:maxCols-Number(chart)})
 function sync(){count.value=rows-Number(chart);width.value=cols-Number(chart)}
 function resize(){
  rows=limits(Number(count.value)+Number(chart),minRows,maxRows)
  cols=limits(Number(width.value)+Number(chart),minCols,maxCols)
  sync();draw()
 }
 count.onchange=width.onchange=resize
 for(const [label,field]of [[chart?'데이터 행':'행',count],[chart?'계열':'열',width]]){
  const less=qxAction('−',()=>{field.stepDown();resize()}),more=qxAction('+',()=>{field.stepUp();resize()})
  less.setAttribute('aria-label',label+' 줄이기');more.setAttribute('aria-label',label+' 늘리기')
  field.setAttribute('aria-label',label+' 개수')
  tools.append(qxRow(qxEl('span','',label),less,field,more))
 }
 let confirmingClear=false
 const clear=qxAction('내용 비우기',()=>{
  if(!confirmingClear){confirmingClear=true;clear.textContent='모두 지우기';return}
  confirmingClear=false
  initial.splice(0);pristine=true;clear.textContent='내용 비우기';draw();table.rows[0].cells[0].firstChild.focus()
 })
 clear.onblur=()=>{confirmingClear=false;clear.textContent='내용 비우기'}
 tools.append(clear)
 sync();draw(false)
 return {tools,area,setHeading:value=>{heading=value;draw()},values:()=>Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>initial[r]?.[c]??''))}
}
function qxTableForm(body,old,report){
 const original=(old.children||[]).flatMap(group=>group.tag==='tr'?[group]:group.children||[]).filter(n=>n.tag==='tr')
 const initial=original.length?original.map(row=>row.children.map(qxPlain)):Array.from({length:3},()=>['','',''])
 const header=qxInput('',{type:'checkbox',checked:!original.length||original[0].children[0]?.tag==='th'})
 const grid=qxGrid(initial,false,()=>report(),report,!original.length)
 grid.setHeading(header.checked)
 header.onchange=()=>grid.setHeading(header.checked)
 body.append(grid.tools,qxEl('label','ix-check',header,'첫 줄을 제목으로'),grid.area,qxHint('빈 표를 넣고 본문에서 내용을 쓰거나, 여기에 스프레드시트 데이터를 붙여넣으세요.'))
 return ()=>({tag:'table',children:[{tag:'tbody',children:grid.values().map((cells,row)=>({
  tag:'tr',children:cells.map(value=>({tag:row===0&&header.checked?'th':'td',children:value?[value]:[{tag:'br'}]}))
 }))}]})
}
export function qxChartFromGrid(kind,title,rows,colors){
 const [head,...rest]=rows
 if(kind==='pie'&&head.length!==2)qxError('원그래프에는 계열을 한 개만 사용하세요.')
 if(head.length<2||!rest.length)qxError('데이터를 입력하세요.')
 const labels=rest.map((line,i)=>line[0].trim()||String(i+1))
 if(kind==='scatter'&&labels.some(v=>!Number.isFinite(Number(v))))qxError('산점도는 첫 열에 가로축 숫자를 입력하세요.')
 const series=head.slice(1).map((name,j)=>{
  const values=rest.map((line,i)=>{
   const value=line[j+1]?.trim().replace(/^([+-]?\d{1,3})(,\d{3})+(\.\d+)?$/,x=>x.replaceAll(',',''))
   if(!value||!Number.isFinite(Number(value)))qxError((i+2)+'행 '+(j+2)+'열에 숫자를 입력하세요.')
   return Number(value)
  })
  return {name:name.trim()||'계열 '+(j+1),values,color:colors[j]}
 })
 if(kind==='pie'&&(series[0].values.some(v=>v<0)||!series[0].values.some(v=>v>0)))qxError('원그래프 값은 0 이상이어야 하며 합계가 0보다 커야 해요.')
 const chart={tag:'chart',kind,title,labels,series}
 if(!chartSpecValid(chart))qxError('그래프 이름이나 숫자의 범위를 확인하세요.')
 return chart
}
function qxChartForm(body,old,report,submit){
 const defaultColors=['#3378c4','#d06443','#2c9484','#9168be','#cd9840','#c45287','#667085','#55a0c4']
 const colors=defaultColors.map((c,i)=>old.series?.[i]?.color||c)
 const type=qxChoices([['line','꺾은선'],['bar','막대'],['pie','원형'],['scatter','산점도']],old.kind||'line',draw)
 const title=qxInput(old.title||'',{maxLength:200,placeholder:'그래프 제목 (선택)'})
 const initial=chartSpecValid(old)?[['항목',...old.series.map(s=>s.name)],...old.labels.map((name,i)=>[name,...old.series.map(s=>String(s.values[i]))])]:
  [['x','y'],['1','2'],['2','5'],['3','4'],['4','8']]
 const preview=qxEl('div','ix-chartPreview'),tones=qxEl('div','ix-tones')
 const grid=qxGrid(initial,true,draw,report,!chartSpecValid(old))
 let result=null
 function draw(){
  const rows=grid.values()
  result=null;submit.disabled=true
  if(tones.children.length!==rows[0].length-1){
   tones.replaceChildren()
   rows[0].slice(1).forEach((_,j)=>{
    const input=qxInput(colors[j],{type:'color'})
    input.oninput=()=>{colors[j]=input.value;draw()}
    tones.append(qxEl('label','',input,qxEl('span')))
   })
  }
  rows[0].slice(1).forEach((value,i)=>tones.children[i].lastChild.textContent=value.trim()||'계열 '+(i+1))
  try{result=qxChartFromGrid(type.value,title.value,rows,colors);report()}
  catch(e){preview.replaceChildren(qxHint('데이터를 채우면 그래프가 나타납니다.'));report(e.message);return}
  preview.innerHTML=chartHTML(result);submit.disabled=false
 }
 title.oninput=draw
 body.append(qxRow(qxLabel('종류',type),qxLabel('제목',title)),qxEl('div','ix-chartColumns',
  qxEl('div','ix-data',grid.tools,grid.area,qxHint('첫 행은 계열 이름, 첫 열은 가로축이에요. 표를 복사해 첫 칸에 붙여넣을 수도 있어요.'),tones),
  preview))
 draw()
 return ()=>result
}


// Each type keeps its fields while switching. A template is copied into the
// dialog, never linked to the article or to another copy of the template.
function qxDemoForm(body,old,report,submit){
 const types=[['PlotDemo','함수식과 슬라이더'],['CompareDemo','여러 함수 비교 실험'],['QuizDemo','객관식 퀴즈'],['StepsDemo','단계별 설명'],
  ['FunctionDemo','기본 함수 변형'],['DenoiseDemo','확산 모델의 예측'],['ValueIterationDemo','가치 반복과 주사위']]
 const kind=qxChoices(types,old.kind||'PlotDemo',key=>select(key))
 const caption=qxInput(old.caption||'',{maxLength:500,placeholder:'데모 아래에 표시할 설명 (선택)'})
 const controls=qxEl('div','ix-data'),holder=qxEl('div','ix-interact'),hint=qxHint(''),subtitle=qxHint('')
 subtitle.translate=false
 const previews=qxEl('div','ix-demo-preview',qxEl('b','','독자 화면'),holder,subtitle,hint)
 const options=qxEl('div','ix-data',qxLabel('데모 종류',kind),controls,qxLabel('설명',caption))
 const cache=new Map()
 let active
 const area=(value,rows,maxLength,placeholder)=>Object.assign(qxEl('textarea'),{value,rows,maxLength,placeholder})
 function build(key,seed={}){
  const box=qxEl('div','ix-data')
  let read,adjust=()=>{},tip=''
  if(key==='QuizDemo'){
   const question=area(seed.question??'동전을 두 번 던질 때 앞면이 정확히 한 번 나올 확률은?',2,2000,'질문')
   const explanation=area(seed.explanation??'앞뒤, 뒤앞이 해당하므로 네 경우 중 두 경우예요.',3,4000,'정답을 고르면 나타나는 해설')
   const choices=(seed.choices||['1/4','1/2','3/4']).map(choice=>qxInput(choice,{maxLength:500}))
   let answer=choices[seed.choices?seed.answer:1]
   const list=qxEl('div','ix-choice-list')
   const add=qxAction('＋ 보기 추가',()=>{
    const field=qxInput('',{maxLength:500})
    choices.push(field);draw();field.focus();preview()
   })
   function draw(){
    list.replaceChildren(...choices.map((field,i)=>{
     const n=String(i+1)
     field.placeholder='보기 '+n
     field.setAttribute('aria-label','보기 '+n)
     const radio=qxInput(n,{type:'radio',name:'qx-quiz-answer',checked:field===answer})
     radio.setAttribute('aria-label',n+'번을 정답으로 선택')
     radio.oninput=()=>{answer=field}
     const remove=qxAction('−',()=>{
      choices.splice(i,1);if(answer===field)answer=null
      draw();preview()
     })
     remove.disabled=choices.length===2
     remove.setAttribute('aria-label','보기 '+n+' 삭제')
     return qxEl('div','ix-choice',radio,field,remove)
    }))
    add.disabled=choices.length>=8
   }
   draw()
   box.append(qxLabel('질문',question),qxHint('정답 왼쪽에 표시해 주세요. 보기는 최대 8개예요.'),list,add,qxLabel('해설 (선택)',explanation))
   tip='보기를 눌러 오답 안내와 정답 해설을 확인해 보세요.'
   read=()=>({question:question.value,choices:choices.map(f=>f.value),answer:choices.indexOf(answer),explanation:explanation.value})
  }else if(key==='StepsDemo'){
   const row=({title='',body=''}={})=>({title:qxInput(title,{maxLength:200,placeholder:'단계 제목'}),body:area(body,3,4000,'이 단계에서 보여 줄 설명')})
   const rows=(seed.steps||[{title:'문제',body:'1부터 100까지 더하면 얼마일까요?'},{title:'짝 만들기',body:'1과 100, 2와 99처럼 양쪽 끝을 짝지으면 각 쌍의 합은 101입니다.'},{title:'결론',body:'101이 되는 쌍이 50개이므로 합은 5,050입니다.'}]).map(row)
   const list=qxEl('div','ix-data'),add=qxAction('＋ 단계 추가',()=>{
    const item=row()
    rows.push(item);draw();item.title.focus();preview()
   })
   function draw(){
    list.replaceChildren(...rows.map((item,i)=>{
     const n=i+1+'단계'
     function move(text,label,delta,disabled){
      const button=qxAction(text,()=>{
       rows.splice(i,1)
       if(delta)rows.splice(i+delta,0,item)
       draw();preview()
       if(delta)item.title.focus()
      })
      button.disabled=disabled
      button.setAttribute('aria-label',n+' '+label)
      return button
     }
     item.title.setAttribute('aria-label',n+' 제목')
     item.body.setAttribute('aria-label',n+' 설명')
     return qxEl('div','ix-step',qxRow(qxEl('b','',n),move('↑','위로',-1,i===0),move('↓','아래로',1,i===rows.length-1),move('삭제','삭제',0,rows.length===1)),item.title,item.body)
    }))
    add.disabled=rows.length>=20
   }
   draw();box.append(list,add)
   tip='독자가 한 단계씩 넘기며 읽을 수 있어요. 최대 20단계까지 추가할 수 있어요.'
   read=()=>({steps:rows.map(s=>({title:s.title.value,body:s.body.value}))})
  }else if(key==='PlotDemo'||key==='CompareDemo'){
   const compare=key==='CompareDemo'
   const examples=compare?[
    ['함수와 접선',[['f','x^2'],['g','2*a*x-a^2']]],
    ['파동 합성',[['f','sin(x)'],['g','a*sin(b*x+c)'],['f + g','sin(x)+a*sin(b*x+c)']]],
    ['시그모이드와 미분',[['f','1/(1+exp(-a*(x-b)))'],["f′",'a*exp(-a*(x-b))/(1+exp(-a*(x-b)))^2']]]
   ]:[['시그모이드','1/(1+exp(-a*(x-b)))'],['파동','a*sin(b*x+c)'],['가우스','exp(-((x-a)^2)/(2*b^2))']]
   const expr=qxInput(seed.expression??examples[0][1],{maxLength:256,placeholder:'예) a*x^2+b*x+c'})
   const curves=[],curveList=qxEl('div','ix-data')
   function appendCurve(name,expression){
    curves.push({label:qxInput(name,{maxLength:60}),expr:qxInput(expression,{maxLength:256})})
   }
   const add=qxAction('＋ 곡선 추가',()=>{
    const name=['f','g','h','k'].find(name=>!curves.some(c=>c.label.value===name))
    appendCurve(name,'x')
    drawCurves();curves.at(-1).expr.select();preview()
   })
   function drawCurves(){
    curveList.replaceChildren(...curves.map(({label,expr},i)=>{
     const remove=qxAction('−',()=>{
      curves.splice(i,1);drawCurves();curves[Math.min(i,curves.length-1)].label.focus();preview()
     })
     remove.disabled=curves.length===2
     remove.setAttribute('aria-label',i+1+'번 곡선 삭제')
     return qxEl('div','ix-curve',qxLabel('곡선 이름',label),qxLabel('함수식  y =',expr),remove)
    }))
    add.disabled=curves.length>=4
   }
   function setCurves(pairs){
    curves.length=0
    for(const [name,expression] of pairs)appendCurve(name,expression)
    drawCurves()
   }
   if(compare)setCurves(seed.curves?.map(c=>[c.name,c.expression])??examples[0][1])
   const num=n=>qxInput(String(n),{type:'number',step:'any'})
   const lower=num(seed.xmin??-6),upper=num(seed.xmax??6)
   const labels={min:'최소',max:'최대',step:'간격',value:'시작값'}
   const variables=new Map()
   for(const name of ['a','b','c']){
    const p=seed.params?.find(v=>v.name===name)??{min:-5,max:5,step:0.1,value:name==='a'?1:0}
    const fields={}
    const line=qxEl('div','ix-variable',qxEl('b','',name))
    for(const [id,text] of Object.entries(labels)){
     const entry=fields[id]=num(p[id])
     entry.setAttribute('aria-label',name+' '+text)
     line.append(qxLabel(text,entry))
    }
    const label=qxInput(p.label??'',{maxLength:60})
    if(compare)line.append(qxLabel(name+' 슬라이더 설명 (선택)',label))
    variables.set(name,{line,fields,label})
   }
   const examplesBar=qxEl('div','ix-templates',...examples.map(([label,source],index)=>qxAction(label,()=>{
    if(compare)setCurves(source)
    else expr.value=source
    for(const [name,{fields,label}] of variables){
     const value=compare?(name==='a'?1:name==='b'&&index===1?2:0):
      name==='a'?Number(index!==2):name==='b'?Number(index!==0):0
     label.value=''
     fields.min.value=!compare&&index===2&&name==='b'?0.1:-5
     fields.max.value=5;fields.step.value=0.1;fields.value.value=value
    }
    lower.value=-6;upper.value=6;preview()
   })))
   if(compare)box.append(curveList,add)
   else box.append(qxLabel('함수식  y =',expr))
   box.append(examplesBar,qxHint('x와 a, b, c를 조합하면 슬라이더가 생겨요. 곱셈은 2*x, 제곱은 x^2로 써 주세요.'),
    qxEl('div','ix-domain',qxLabel('x 최솟값',lower),qxLabel('x 최댓값',upper)),...Array.from(variables.values(),v=>v.line))
   const help=qxEl('details','',qxEl('summary','','쓸 수 있는 함수와 상수'),qxHint('sin, cos, tan, asin, acos, atan, sqrt, abs, exp, ln, log, log10, floor, ceil, round, min, max, pow, pi, e'))
   box.append(help)
   read=()=>{
    const params=[],spec=compare?{curves:curves.map(c=>({name:c.label.value,expression:c.expr.value}))}:{expression:expr.value}
    const used=(compare?spec.curves.map(c=>c.expression).join(' '):expr.value).match(/\b[abc]\b/g)||[]
    for(const [name,{line,fields,label}] of variables){
     line.hidden=!used.includes(name)
     if(!line.hidden)params.push({name,...(compare&&label.value.trim()?{label:label.value}:{}),...Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.valueAsNumber]))})
    }
    return {...spec,xmin:lower.valueAsNumber,xmax:upper.valueAsNumber,params}
   }
   adjust=lab=>{
    for(const p of JSON.parse(lab.dataset.spec).params)variables.get(p.name).fields.value.value=p.value
   }
   tip=compare?'최대 네 곡선이 슬라이더를 공유해요. x를 움직이면 각 함수값과 두 곡선일 때의 차이를 볼 수 있어요.':'a, b, c 슬라이더로 시작값을 정하세요. x를 움직이면 그 지점의 함수값이 보여요.'
  }else if(key==='FunctionDemo'){
   const fn=qxChoices([['sine','사인 함수'],['quadratic','이차함수'],['linear','일차함수'],['gaussian','가우스 함수']],seed.fn||'sine',()=>{})
   let {amplitude=1,shift=0,offset=0}=seed
   box.append(qxLabel('함수',fn))
   read=()=>({fn:fn.value,amplitude,shift,offset})
   adjust=lab=>{amplitude=+lab.dataset.amplitude;shift=+lab.dataset.shift;offset=+lab.dataset.offset}
   tip='슬라이더로 그래프의 시작 모양을 정하세요.'
  }else if(key==='ValueIterationDemo'){
   let gamma=seed.gamma??1
   read=()=>({gamma})
   adjust=lab=>{gamma=Number(lab.querySelector('input').value)}
   tip='할인율 γ를 바꾸고 단계별 결과를 확인하세요. 지금 보이는 할인율로 시작해요.'
  }else{
   read=()=>({})
   tip='예측을 선택하면 두 점의 확률과 모델의 예측값을 볼 수 있어요.'
  }
  return {box,read,adjust,tip,key}
 }
 function snapshot(){
  return {tag:'demo',kind:active.key,caption:caption.value,...active.read()}
 }
 function preview(){
  const node=snapshot()
  const issue=qxDemoKinds.includes(node.kind)?demoIssue(node):''
  submit.disabled=!!issue
  report(issue)
  hint.textContent=active.tip
  subtitle.textContent=node.caption
  if(issue){
   holder.replaceChildren(qxEl('div','ix-demo-empty','내용을 채우면 여기서 시험해 볼 수 있어요.'))
   return
  }
  const lab=qxEl('div','lab')
  Object.assign(lab.dataset,{kind:node.kind,editing:'true'})
  if(qxDemoKinds.includes(node.kind))lab.dataset.spec=JSON.stringify(node)
  else if(node.kind==='FunctionDemo')Object.assign(lab.dataset,active.read())
  else if(node.kind==='ValueIterationDemo')lab.dataset.gamma=node.gamma
  holder.replaceChildren(lab)
  hydrate(holder)
  for(const button of lab.querySelectorAll('button'))button.type='button'
  // Only the authoring preview updates initial slider values.
  const sync=()=>active.adjust(lab)
  lab.addEventListener('input',sync)
  lab.addEventListener('click',e=>{if(e.target.closest('button'))sync()})
 }
 function select(key,seed){
  if(seed||!cache.has(key))cache.set(key,build(key,seed))
  active=cache.get(key)
  kind.value=key
  controls.replaceChildren(active.box)
  preview()
 }
 function get(){
  const node=snapshot()
  const error=qxDemoKinds.includes(node.kind)&&demoIssue(node)
  if(error)qxError(error)
  return node
 }
 controls.oninput=preview
 caption.oninput=()=>{subtitle.textContent=caption.value}
 if(window.qxTemplates){
  const storage=window.qxTemplates
  const library=qxEl('details','ix-library'),message=qxHint('이 Mac에만 저장해요. 불러온 뒤 수정해도 원본은 유지돼요.')
  message.setAttribute('role','status')
  const list=qxChoices([['','저장한 데모 선택']],'',()=>{reset();message.textContent='선택한 데모를 불러오거나 삭제할 수 있어요.'})
  list.setAttribute('aria-label','저장한 데모')
  const name=qxInput('',{placeholder:'새 이름 (최대 50자)',maxLength:50})
  name.setAttribute('aria-label','내 데모 이름')
  let items=[],removeName='',previous
  function reset(){
   removeName='';remove.textContent='삭제'
   load.disabled=remove.disabled=!list.value
  }
  const load=qxAction('불러오기',()=>{
   const item=items.find(i=>i.name===list.value)
   if(!item)return
   previous={cache:new Map(cache),key:active.key,caption:caption.value}
   caption.value=item.node.caption||''
   select(item.node.kind,item.node)
   undo.hidden=false;reset();message.textContent='불러왔어요. 현재 글에는 삽입 또는 적용을 눌러야 반영돼요.'
  })
  const undo=qxAction('불러오기 취소',()=>{
   cache.clear()
   for(const [key,val] of previous.cache)cache.set(key,val)
   caption.value=previous.caption
   select(previous.key)
   undo.hidden=true;reset();message.textContent='불러오기 전으로 돌아왔어요.'
  })
  undo.hidden=true
  const remove=qxAction('삭제',()=>{
   if(!list.value)return
   if(removeName!==list.value){
    removeName=list.value;remove.textContent='삭제 확인'
    message.textContent='‘'+list.value+'’을 이 Mac의 데모 목록에서 지울까요? 이미 글에 넣은 데모는 유지돼요.'
    return
   }
   update(()=>storage.remove(list.value),'목록에서 삭제했어요.')
  })
  const save=qxAction('새로 저장',()=>{
   const title=name.value.trim().normalize('NFC')
   if(!title){message.textContent='데모 이름을 입력하세요.';name.focus();return}
   update(()=>storage.save(title,get()),'이 Mac에 저장했어요.',title)
  })
  async function update(task,done,selected=''){
   for(const field of [save,remove,load,list,name])field.disabled=true
   try{
    items=await task()
    list.replaceChildren(new Option(items.length?'저장한 데모 선택':'저장한 데모 없음',''),...items.map(i=>Object.assign(new Option(i.name,i.name),{translate:false})))
    list.value=selected
    if(selected)name.value=''
    if(done)message.textContent=done
   }catch(error){message.textContent=error.message}
   finally{save.disabled=list.disabled=name.disabled=false;reset()}
  }
  library.append(qxEl('summary','','내 데모 · 불러오기 및 저장'),qxRow(list,load,remove),qxRow(name,save),undo,message)
  options.insertBefore(library,controls)
  library.addEventListener('toggle',()=>{if(library.open)update(()=>storage.list())})
 }
 body.append(qxEl('div','ix-demo-layout',options,previews))
 select(kind.value,old)
 return get
}
function qxCodeForm(body,old){
 const code=qxEl('textarea')
 code.rows=10;code.value=qxPlain(old)||old.text||'';code.spellcheck=false
 code.placeholder='코드를 입력하거나 붙여넣으세요.'
 code.onkeydown=e=>{
  if(e.key==='Tab'&&!e.shiftKey&&!e.metaKey&&!e.ctrlKey&&!e.isComposing){
   e.preventDefault();code.setRangeText('    ',code.selectionStart,code.selectionEnd,'end')
  }
 }
 body.append(qxLabel('코드',code),qxHint('Tab으로 네 칸 들여씁니다.'))
 return ()=>{
  if(!code.value.trim())qxError('코드를 입력하세요.')
  return {tag:'pre',children:[{tag:'code',children:[code.value]}]}
 }
}
function qxLinkForm(body,old){
 const label=qxInput(old.label||qxPlain(old)||'',{placeholder:'선택한 글자 또는 링크 이름'})
 const url=qxInput(old.href||'',{maxLength:2048,placeholder:'https://example.com',autofocus:true})
 body.append(qxLabel('주소',url),qxLabel('표시할 글자',label))
 return ()=>{
  let href=url.value.trim()
  if(/^[\w-]+\.[\w.-]+(?:[/?#]|$)/i.test(href))href='https://'+href
  if(!/^(?:https?:\/\/|mailto:|#|\.?\/(?!\/))/i.test(href)||/[\s\\<>"\x00-\x1f]/.test(href))qxError('웹 주소 또는 이메일 링크를 확인하세요.')
  let parsed
  try{parsed=new URL(href,'https://qxxiit.github.io')}catch{qxError('링크 주소를 확인하세요.')}
  if(parsed.username||parsed.password)qxError('계정 정보가 포함되지 않은 주소를 입력하세요.')
  return {tag:'a',href,children:[label.value.trim()||href]}
 }
}
function qxImageForm(body,old,report,submit){
 let src=old.src
 const alt=qxInput(old.alt||'',{placeholder:'사진을 설명하는 짧은 문구',maxLength:500})
 const width=qxInput(Math.min(100,Math.max(1,Number(old.width)||100)),{type:'range',min:1,max:100,step:1})
 const value=qxEl('output'),preview=qxEl('div','ix-imagePreview'),img=qxEl('img')
 img.alt=''
 const size=()=>{value.textContent=width.value+'%';img.style.width=width.value+'%'}
 const file=qxInput('',{type:'file',accept:'image/png,image/jpeg,image/gif,image/webp,image/avif'})
 const show=uri=>{
  preview.replaceChildren()
  if(typeof uri==='string'&&/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[\da-z+/=]+$/i.test(uri)){img.src=uri;preview.append(img)}
  else preview.append(qxHint('이미지를 선택하면 여기에 표시됩니다.'))
  size()
 }
 let token=0
 file.onchange=()=>{
  const selection=file.files[0],id=++token
  submit.disabled=!src
  if(!selection)return
  if(!/^image\/(?:png|jpeg|gif|webp|avif)$/.test(selection.type)||selection.size>12000000){
   report('12MB 이하의 PNG, JPEG, GIF, WebP 또는 AVIF 이미지를 선택하세요.');return
  }
  const reader=new FileReader()
  submit.disabled=true
  reader.onload=()=>{if(token===id){src=reader.result;show(src);submit.disabled=false;report()}}
  reader.onerror=()=>{if(token===id){report('이미지를 읽지 못했습니다.');submit.disabled=!src}}
  reader.readAsDataURL(selection)
 }
 width.oninput=size
 const presets=qxRow(...[25,50,75,100].map(n=>qxAction(n+'%',()=>{width.value=n;size()})))
 const initial=old.previewSrc||old.src
 if(initial&&/^data:image\/(?:png|jpeg|gif|webp|avif);base64,/i.test(initial)){
  const before=qxEl('img');before.src=initial;before.alt=old.alt||'';before.style.width=(old.width||100)+'%'
  const altText=qxEl('span','',' · '+(old.alt||'—'));altText.translate=false
  body.append(qxEl('details','ix-compare',qxEl('summary','','원본과 비교'),qxEl('div','ix-imagePreview',before),qxEl('div','ix-hint',qxEl('strong','','원본 대체 설명'),altText)))
 }
 body.append(qxLabel('파일 선택',file),preview,qxRow(qxLabel('너비',width),value,presets),qxLabel('대체 텍스트',alt))
 show(old.previewSrc||src)
 submit.disabled=!src
 return ()=>{
  if(!src)qxError('이미지를 선택하세요.')
  const node={tag:'img',src,alt:alt.value,width:Number(width.value)}
  if(old.fits&&!old.fits(node))qxError('첨부하면 본문이 24MB를 넘어요. 이미지 크기를 줄여 주세요.')
  return node
 }
}

