(()=>{// Shared by the editor, article compiler and offline reader. Only the
// operators and functions below can be called by an authored expression.
const qxDemoKinds=['QuizDemo','StepsDemo','PlotDemo','CompareDemo']
const qxPlotFns={
 sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,
 exp:Math.exp,log:Math.log,ln:Math.log,log10:Math.log10,sqrt:Math.sqrt,abs:Math.abs,
 floor:Math.floor,ceil:Math.ceil,round:Math.round,min:Math.min,max:Math.max,pow:Math.pow
}
const qxPlotOps={
 '+':[1,(a,b)=>a+b],'-':[1,(a,b)=>a-b],
 '*':[2,(a,b)=>a*b],'/':[2,(a,b)=>a/b],'^':[3,Math.pow]
}
function compilePlot(expression){
 if(typeof expression!=='string'||!expression.trim())throw Error('함수식을 입력하세요.')
 if(expression.length>256)throw Error('함수식은 256자까지 쓸 수 있어요.')
 const scan=/\s+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z]+\d*|[+\-*/^(),]/y
 const tokens=[],variables=new Set()
 while(scan.lastIndex<expression.length){
  const match=scan.exec(expression)
  if(!match)throw Error('숫자, 변수, 함수와 사칙연산, 거듭제곱(^), 괄호만 사용하세요.')
  if(match[0].trim())tokens.push(match[0])
  if(tokens.length>128)throw Error('함수식이 너무 복잡해요. 기호와 항의 수를 줄여 주세요.')
 }
 let i=0
 function expect(token){
  if(tokens[i++]!==token)throw Error('함수식에서 '+token+' 기호의 위치를 확인하세요.')
 }
 function atom(){
  const token=tokens[i++]
  if(token==='('){
   const inner=parse()
   expect(')')
   return inner
  }
  if(token==='+'||token==='-'){
   const inner=parse(3) // Exponentiation binds more tightly than a leading sign.
   return token==='+'?inner:(x,p)=>-inner(x,p)
  }
  if(token==='x')return x=>x
  if(token==='pi')return ()=>Math.PI
  if(token==='e')return ()=>Math.E
  if(['a','b','c'].includes(token)){
   variables.add(token)
   return (x,p)=>p[token]
  }
  if(Object.hasOwn(qxPlotFns,token)){
   const fn=qxPlotFns[token]
   expect('(')
   const first=parse()
   if(fn.length===2){
    expect(',')
    const second=parse()
    expect(')')
    return (x,p)=>fn(first(x,p),second(x,p))
   }
   expect(')')
   return (x,p)=>fn(first(x,p))
  }
  const n=Number(token)
  if(Number.isFinite(n))return ()=>n
  throw Error('함수 이름과 연산 순서를 확인하세요. 변수는 x, a, b, c를 쓸 수 있어요.')
 }
 function parse(min=1){
  let current=atom()
  while(Object.hasOwn(qxPlotOps,tokens[i])){
   const op=tokens[i], [priority,fn]=qxPlotOps[op]
   if(priority<min)break
   i++
   const left=current,right=parse(op==='^'?priority:priority+1)
   current=(x,p)=>fn(left(x,p),right(x,p))
  }
  return current
 }
 const result=parse()
 if(i!==tokens.length)throw Error('괄호와 연산자를 확인하세요. 곱셈은 2*x처럼 *를 넣어 주세요.')
 const evaluate=(x,params={})=>result(x,params)
 evaluate.variables=variables
 return evaluate
}

const qxDemoText=(value,max)=>typeof value==='string'&&value.length<=max&&value.trim().length>0
const qxDemoFields=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k))
const qxDemoBound=n=>Number.isFinite(n)&&Math.abs(n)<=1e6
function demoIssue(node){
 if(!qxDemoKinds.includes(node?.kind)||node.tag!==undefined&&node.tag!=='demo')return '데모 종류를 확인하세요.'
 const fields=['tag','kind','caption']
 if(node.caption!==undefined&&(typeof node.caption!=='string'||node.caption.length>500))return '데모 설명은 500자까지 쓸 수 있어요.'
 if(node.kind==='QuizDemo'){
  if(!qxDemoFields(node,fields.concat('question','choices','answer','explanation')))return '퀴즈 항목을 확인하세요.'
  if(!qxDemoText(node.question,2000))return '질문을 2,000자 이내로 입력하세요.'
  if(!Array.isArray(node.choices)||node.choices.length<2||node.choices.length>8)return '보기를 2개에서 8개까지 입력하세요.'
  for(const choice of node.choices)if(!qxDemoText(choice,500))return '각 보기의 내용을 500자 이내로 입력하세요.'
  if(!Number.isInteger(node.answer)||node.answer<0||node.answer>=node.choices.length)return '정답으로 쓸 보기를 선택하세요.'
  if(node.explanation!==undefined&&(typeof node.explanation!=='string'||node.explanation.length>4000))return '해설은 4,000자까지 쓸 수 있어요.'
  return ''
 }
 if(node.kind==='StepsDemo'){
  if(!qxDemoFields(node,fields.concat('steps'))||!Array.isArray(node.steps)||!node.steps.length||node.steps.length>20)return '단계를 1개에서 20개까지 입력하세요.'
  for(const [i,s] of node.steps.entries()){
   if(!qxDemoFields(s,['title','body'])||!qxDemoText(s.title,200)||!qxDemoText(s.body,4000))return (i+1)+'단계의 제목(200자 이내)과 본문(4,000자 이내)을 입력하세요.'
  }
  return ''
 }
 const compare=node.kind==='CompareDemo'
 if(!qxDemoFields(node,fields.concat(compare?'curves':'expression','xmin','xmax','params')))return '함수 그래프 항목을 확인하세요.'
 const variables=new Set()
 if(compare){
  if(!Array.isArray(node.curves)||node.curves.length<2||node.curves.length>4)return '곡선은 2개에서 4개까지 입력하세요.'
  const labels=new Set()
  for(const curve of node.curves){
   if(!qxDemoFields(curve,['name','expression'])||!qxDemoText(curve.name,60))return '각 곡선 이름을 60자 이내로 입력하세요.'
   const label=curve.name.trim().normalize('NFC')
   if(labels.has(label))return '곡선마다 다른 이름을 입력하세요.'
   labels.add(label)
  }
 }
 try{
  for(const {expression} of compare?node.curves:[node]){
   for(const name of compilePlot(expression).variables)variables.add(name)
  }
 }catch(error){return error.message}
 if(!qxDemoBound(node.xmin)||!qxDemoBound(node.xmax)||node.xmax-node.xmin<1e-8)return 'x 범위를 −1,000,000에서 1,000,000 사이로 입력하고 최댓값을 최솟값보다 크게 설정하세요.'
 if(!Array.isArray(node.params)||node.params.length>3)return '슬라이더는 3개까지 쓸 수 있어요.'
 const names=new Set()
 for(const p of node.params){
  if(!qxDemoFields(p,compare?['name','min','max','step','value','label']:['name','min','max','step','value'])||!['a','b','c'].includes(p.name)||names.has(p.name))return '슬라이더 이름은 a, b, c를 한 번씩만 쓸 수 있어요.'
  if(p.label!==undefined&&!qxDemoText(p.label,60))return '슬라이더 설명은 60자 이내로 입력하세요.'
  names.add(p.name)
  const {name,min,max,step,value}=p
  if(![min,max,step,value].every(qxDemoBound)||min>=max||value<min||value>max)return name+'의 범위와 시작값을 확인하세요. 시작값은 최솟값과 최댓값 사이에 있어야 해요.'
  if(step<=0||step>max-min+Number.EPSILON*Math.max(Math.abs(min),Math.abs(max))||(max-min)/step>10000.000001||min+step===min||max-step===max)return name+'의 간격을 양수로 정하고, 전체 범위를 1~10,000칸으로 나누세요.'
  const offset=(value-min)/step
  if(Math.abs(offset-Math.round(offset))>1e-6)return name+'의 시작값을 최솟값부터 지정한 간격에 맞춰 입력하세요.'
  if(!variables.has(name))return '함수식에 '+name+'을 넣거나 해당 슬라이더를 빼세요.'
 }
 for(const name of variables)if(!names.has(name))return name+' 슬라이더의 범위와 시작값을 설정하세요.'
 return ''
}



function hydrate(root=document){
 root.querySelectorAll('.lab').forEach(el=>{
 if(qxDemoKinds.includes(el.dataset.kind))return qxCustomLab(el)
 if(el.dataset.kind==='FunctionDemo')return qxFunctionLab(el)
 const q=s=>el.querySelector(s)
 if(el.dataset.kind==='ValueIterationDemo'){
 el.innerHTML=`<div class="flex"><b>Dice game</b><output></output></div><svg viewBox="0 0 320 122" role="img" aria-label="단계별 가치 변화"></svg><label>할인율 γ <input type="range" min="0" max="1" step=".01" value="`+el.dataset.gamma+`"><strong></strong></label><p class="diceDecision" aria-live="polite"></p><div class="flex"><button>초기화</button><button>10단계</button><button class="primary">한 단계 →</button></div>`
 const initial=+q('input').value
 let n=0
 function draw(){
 const g=+q('input').value
 let v=0,stay=0,pts=[]
 for(let i=0;i<=n;i++){
 if(i){stay=4+2*g*v/3;v=Math.max(10,stay)}
 pts.push([26+i*280/Math.max(10,n),108-v*8])
 }
 q('strong').textContent=g.toFixed(2)
 const decision=Math.abs(stay-10)<1e-9?'동점':stay>10?'stay':'quit'
 q('output').textContent='t = '+n+'  ·  V = '+v.toFixed(3)+(n?'  ·  '+decision:'')
 const action=!n?'한 단계를 눌러 두 행동을 비교하세요.':decision==='stay'?'한 번 더 던지는 편이 유리해요.':decision==='quit'?'10점을 받고 끝내는 편이 유리해요.':'두 행동의 가치가 같아요.'
 q('p').textContent='초기 γ = '+initial.toFixed(2)+' · 현재 γ = '+g.toFixed(2)+' · '+action
 q('svg').innerHTML=[0,5,10,12].map(x=>`<text x="4" y="`+(111-8*x)+`" font-size="9" fill="currentColor">`+x+`</text><path stroke="currentColor" opacity=".18" stroke-dasharray="3 3" d="M26 `+(108-8*x)+`h283"/>`).join('')+'<polyline fill="none" stroke="var(--red)" stroke-width="2" points="'+pts.join(' ')+'"/>'+pts.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.6" fill="var(--red)"/>').join('')
 }
 q('input').oninput=draw
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{if(!i)q('input').value=String(initial);n=Math.min(100,i?n+(i===1?10:1):0);draw()})
 draw()
 }else{
 el.innerHTML=`<div class="flex"><b>Clean prediction</b><output></output></div><label>관측값 y <input type="range" min="-2" max="2" step=".001" value="-.693"><strong></strong></label><div class="axis"><i hidden></i></div><div class="posterior" aria-hidden="true"><div></div></div><div class="flex"><span></span><span></span></div><p>어디를 예측할까?</p><div class="flex"><button>왼쪽 점</button><button>두 점 사이</button><button>오른쪽 점</button></div><div class="labReplay" hidden><button type="button">관측값 변화 재생</button><button type="button">처음부터</button></div>`
 const answers=[...el.querySelectorAll('button')],replay=q('.labReplay')
 let picked,frame
 const stop=()=>{
  if(frame)cancelAnimationFrame(frame)
  frame=null
  answers[3].textContent='관측값 변화 재생'
 }
 function draw(){
 const y=+q('input').value,p=1/(1+Math.exp(2*y))
 q('strong').textContent=y.toFixed(3)
 const parts=el.querySelectorAll('span')
 q('.posterior div').style.width=(100*p)+'%'
 parts[0].textContent='−1  ·  '+(100*p).toFixed(1)+'%'
 parts[1].textContent=((1-p)*100).toFixed(1)+'%  ·  +1'
 if(picked!==undefined){
 replay.hidden=false
 answers.slice(0,3).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===picked)))
 q('i').hidden=false;q('i').style.left=(1-p)*100+'%'
 q('output').textContent='예측값 '+(1-2*p).toFixed(3)
 q('p').textContent=(picked===1?'정답! ':'두 점 사이야. ')+'빨간 점이 두 값의 가중평균을 따라간다.'
 }
 }
 q('input').oninput=()=>{stop();draw()}
 answers.slice(0,3).forEach((b,i)=>b.onclick=()=>{stop();picked=i;draw()})
 answers[3].onclick=()=>{
  if(frame){stop();return}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   q('input').value=+q('input').value<0?0:+q('input').value===0 ? .693 : -.693
   draw();return
  }
  const start=performance.now(),initial=+q('input').value
  function tick(now){
   if(!el.isConnected||document.hidden){stop();return}
   const t=Math.min(1,(now-start)/5400)
   const from=t<.3?initial:t<.65?-1.45:1.45
   const to=t<.3?-1.45:t<.65?1.45:0
   const step=t<.3?t/.3:t<.65?(t-.3)/.35:(t-.65)/.35
   q('input').value=String(from+(to-from)*(.5-.5*Math.cos(Math.PI*step)))
   draw()
   if(t<1)frame=requestAnimationFrame(tick)
   else stop()
  }
  answers[3].textContent='일시 정지'
  frame=requestAnimationFrame(tick)
 }
 answers[4].onclick=()=>{
  stop();picked=undefined;replay.hidden=true;q('i').hidden=true
  q('p').textContent='어디를 예측할까?';q('output').textContent=''
  answers.slice(0,3).forEach(b=>b.removeAttribute('aria-pressed'))
  q('input').value='-.693';draw()
 }
 draw()
 }
 })
 root.querySelectorAll('button.copy').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='완료'}catch{b.textContent='복사 실패'}})
}

// A small, fixed set of functions keeps authored demos usable offline.
// Only numeric parameters come from the manuscript, never executable code.
function qxFunctionLab(el){
 const fns={
  sine:['a sin(x − h) + k',x=>Math.sin(x)],
  quadratic:['a(x − h)² + k',x=>x*x],
  linear:['a(x − h) + k',x=>x],
  gaussian:['a exp(−(x − h)² / 2) + k',x=>Math.exp(-x*x/2)]
 }
 const [formula,fn]=Object.hasOwn(fns,el.dataset.fn)?fns[el.dataset.fn]:fns.sine
 el.innerHTML='<div class="flex"><b></b><button type="button">초기화</button></div><svg viewBox="0 0 540 246" role="img"></svg>'
 const svg=el.querySelector('svg')
 el.querySelector('b').textContent='y = '+formula
 const controls=[['amplitude','배율 a',.1,5,1],['shift','가로 이동 h',-4,4,0],['offset','세로 이동 k',-3,3,0]].map(([key,title,min,max,fallback])=>{
  const row=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output')
  const value=Number(el.dataset[key])
  Object.assign(input,{type:'range',min,max,step:'.1',defaultValue:String(Number.isFinite(value)?Math.min(max,Math.max(min,value)):fallback)})
  input.value=input.defaultValue
  input.oninput=()=>draw()
  out.style.minWidth='4em';out.style.textAlign='right'
  row.append(title,input,out);el.append(row)
  return {input,out,key}
 })
 function draw(){
  const [a,h,k]=controls.map(({input,out,key})=>{
   const v=Number(input.value)
   out.textContent=v.toFixed(1)
   if(el.dataset.editing==='true')el.dataset[key]=String(v)
   return v
  })
  const y=v=>123-12*v
  let html='<g fill="currentColor" font-size="13">'
  for(let i=-8;i<=8;i+=2){
   const x=270+30*i
   html+='<path d="M'+x+' 13v220 M30 '+y(i)+'h480" stroke="currentColor" stroke-opacity="'+(i?'.12':'.5')+'"/>'
   if(i%4===0)html+='<text text-anchor="middle" x="'+x+'" y="140">'+i+'</text>'+(i?'<text x="262" y="'+(y(i)+4)+'" text-anchor="end">'+i+'</text>':'')
  }
  const points=Array.from({length:401},(_,i)=>{
   const x=i/25-8
   return (270+30*x).toFixed(1)+','+y(a*fn(x-h)+k).toFixed(2)
  }).join(' ')
  svg.setAttribute('aria-label','y = '+formula+', a = '+a+', h = '+h+', k = '+k)
  svg.innerHTML=html+'</g><polyline fill="none" stroke="var(--red)" stroke-width="3" points="'+points+'"/><circle cx="'+(270+30*h)+'" cy="'+y(a*fn(0)+k)+'" r="4.5" fill="var(--red)"/>'
 }
 el.querySelector('button').onclick=()=>{for(const {input}of controls)input.value=input.defaultValue;draw()}
 draw()
}

// Hydration also runs on author previews, which can be incomplete. Keep a
// malformed demo local to its box and never interpret its text as markup.
function qxCustomLab(el){
 let node
 try{node=JSON.parse(el.dataset.spec)}catch{}
 const issue=demoIssue(node)
 if(issue||node.kind!==el.dataset.kind){
  el.textContent=issue||'데모 종류를 확인하세요.'
  return
 }
 el.replaceChildren()
 if(node.kind==='QuizDemo')qxQuizLab(el,node)
 else if(node.kind==='StepsDemo')qxStepsLab(el,node)
 else qxPlotLab(el,node)
}
function qxLabPart(parent,tag,cls,text=''){
 const child=document.createElement(tag)
 child.className=cls
 child.textContent=text
 if(tag==='button')child.type='button'
 parent.append(child)
 return child
}
function qxQuizLab(el,{question,choices,answer,explanation}){
 qxLabPart(el,'div','demoTitle',question)
 const list=qxLabPart(el,'div','demoChoices')
 const buttons=choices.map((text,i)=>{
  const button=qxLabPart(list,'button','')
  qxLabPart(button,'span','demoNumber',String(i+1))
  qxLabPart(button,'span','demoText',text)
  button.onclick=()=>choose(i)
  return button
 })
 const note=qxLabPart(el,'div','demoText demoNote')
 note.setAttribute('role','status')
 const actions=qxLabPart(el,'div','demoActions')
 const reveal=qxLabPart(actions,'button','','정답 보기')
 const reset=qxLabPart(actions,'button','','다시 풀기')
 function choose(i,revealed=false){
  buttons.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===i)))
  reveal.disabled=i===answer
  reset.disabled=i===-1
  if(i===-1)note.textContent=''
  else if(i!==answer)note.textContent='다시 생각해 보세요. 다른 보기를 선택할 수 있어요.'
  else note.textContent=(revealed?'정답은 '+(answer+1)+'번이에요.':'정답이에요!')+(explanation?'\n'+explanation:'')
 }
 reveal.onclick=()=>choose(answer,true)
 reset.onclick=()=>{choose(-1);buttons[0].focus()}
 choose(-1)
}

function qxStepsLab(el,{steps}){
 const head=qxLabPart(el,'div','demoActions')
 const current=qxLabPart(head,'span','demoCount')
 const jump=qxLabPart(head,'select','demoJump')
 jump.setAttribute('aria-label','단계 선택')
 steps.forEach((s,i)=>{qxLabPart(jump,'option','',(i+1)+'. '+s.title).value=String(i)})
 const page=qxLabPart(el,'div','demoPage')
 page.setAttribute('aria-live','polite')
 page.setAttribute('aria-atomic','true')
 const title=qxLabPart(page,'div','demoTitle'),body=qxLabPart(page,'div','demoText')
 const actions=qxLabPart(el,'div','demoActions')
 const prev=qxLabPart(actions,'button','','← 이전')
 const next=qxLabPart(actions,'button','primary')
 let index=0
 function show(i){
  index=i
  jump.value=String(i)
  current.textContent=(i+1)+' / '+steps.length
  title.textContent=steps[i].title
  body.textContent=steps[i].body
  prev.disabled=i===0
  next.textContent=i===steps.length-1?'처음부터':'다음 →'
 }
 jump.onchange=()=>show(Number(jump.value))
 prev.onclick=()=>show(index-1)
 next.onclick=()=>show((index+1)%steps.length)
 head.hidden=actions.hidden=steps.length===1
 show(0)
}

function qxPlotLab(el,node){
 const {expression,xmin,xmax,params}=node
 const comparing=node.kind==='CompareDemo'
 const en=typeof window!=='undefined'&&window.editorLanguage==='en'
 const curves=(comparing?node.curves:[{name:'y',expression}]).map(({name,expression},i)=>({
  name,expression,fn:compilePlot(expression),color:['var(--red)','#2b80ba','#279265','#9e69c2'][i],
  dash:['','10 6','3 4','12 4 3 4'][i]
 }))
 const description=curves.map(c=>c.name+' = '+c.expression).join(', ')
 const head=qxLabPart(el,'div','demoActions')
 qxLabPart(head,'div',comparing?'demoCompareTitle':'demoFormula',comparing?(en?'Compare curves':'함수 비교'):description)
 const reset=qxLabPart(head,'button','',en?'Reset':'초기화')
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 540 256')
 svg.setAttribute('role','img')
 svg.setAttribute('aria-label',description+(en?', x range ':', x 범위 ')+xmin+' ~ '+xmax)
 el.append(svg)
 const note=qxLabPart(el,'div','demoNote')
 note.setAttribute('role','status')
 let difference
 if(comparing){
  const legend=qxLabPart(el,'div','demoLegend')
  for(const curve of curves){
   const row=qxLabPart(legend,'div','demoCurve')
   const sample=document.createElementNS('http://www.w3.org/2000/svg','svg')
   sample.setAttribute('viewBox','0 0 30 4')
   sample.setAttribute('aria-hidden','true')
   sample.innerHTML='<path d="M0 2h30" stroke-width="3" stroke="'+curve.color+'" stroke-dasharray="'+(curve.dash||'none')+'"/>'
   row.append(sample)
   const label=qxLabPart(row,'div','',curve.name)
   qxLabPart(label,'div','demoExpression',curve.expression)
   curve.out=qxLabPart(row,'output','')
   curve.out.setAttribute('aria-label',curve.name)
  }
  if(curves.length===2){
   const row=qxLabPart(legend,'div','demoDifference')
   const label=curves[1].name+' − '+curves[0].name
   qxLabPart(row,'span','',label)
   difference=qxLabPart(row,'output','')
   difference.setAttribute('aria-label',label)
  }
 }
 function slider(name,min,max,step,value,label){
  if(label)qxLabPart(el,'div','demoParamLabel',label)
  const row=qxLabPart(el,'label','demoSlider')
  qxLabPart(row,'span','',name)
  const input=qxLabPart(row,'input','')
  Object.assign(input,{type:'range',name,min,max,step,defaultValue:String(value)})
  input.value=input.defaultValue
  input.setAttribute('aria-label',name==='x'?(en?'Inspect x on the graph':'그래프에서 살펴볼 x 좌표'):label?name+' · '+label:name)
  const out=qxLabPart(row,'output','')
  return {input,out}
 }
 const controls=params.map(p=>slider(p.name,p.min,p.max,p.step,p.value,p.label))
 const probe=slider('x',xmin,xmax,(xmax-xmin)/1000,(xmin+xmax)/2)
 const values={}
 const fmt=n=>String(Number(n.toPrecision(6)))
 const tick=n=>String(Number(n.toPrecision(3)))
 const valid=n=>Number.isFinite(n)&&Math.abs(n)<=1e300
 const px=x=>92+432*(x-xmin)/(xmax-xmin)
 let bottom,top,startMin,startMax
 const py=y=>220-200*(y-bottom)/(top-bottom)
 function inspect(){
  const x=Number(probe.input.value),ox=px(x)
  const ys=curves.map(c=>c.fn(x,values))
  const display=y=>valid(y)?fmt(y):(en?'Out of range':'표시 범위 밖')
  probe.out.textContent=comparing?fmt(x):fmt(x)+' → '+(valid(ys[0])?'y = ':'')+display(ys[0])
  if(difference)difference.textContent=display(ys.every(valid)?ys[1]-ys[0]:NaN)
  let marks='<path stroke="currentColor" opacity=".6" stroke-dasharray="4 4" d="M'+ox+' 20v200"/>'
  curves.forEach(({color,out},i)=>{
   const y=ys[i],oy=py(y)
   if(out)out.textContent=display(y)
   if(valid(y)&&oy>=20&&oy<=220)marks+='<circle cx="'+ox+'" cy="'+oy+'" r="5" fill="'+color+'" stroke="var(--paper)" stroke-width="2"/>'
  })
  svg.querySelector('g.demoProbe').innerHTML=marks
 }
 function draw(){
  controls.forEach(({input,out},i)=>{
   const n=Number(input.value)
   values[input.name]=n
   out.textContent=String(n)
   if(el.dataset.editing==='true')params[i].value=n
  })
  if(el.dataset.editing==='true')el.dataset.spec=JSON.stringify(node)
  for(const c of curves)c.samples=Array.from({length:433},(_,i)=>c.fn(xmin+(xmax-xmin)*(i/432),values))
  const ys=curves.flatMap(c=>c.samples).filter(valid).sort((a,b)=>a-b)
  const absent=curves.filter(c=>!c.samples.some(valid)).map(c=>c.name)
  note.textContent=!ys.length?(en?'No values in this range. Adjust the range or parameters.':'이 범위에는 표시할 함수값이 없어요. 범위나 매개변수를 조정하세요.'):
   absent.length?absent.join(', ')+(en?' · No values in this range':' · 이 범위에서 정의되지 않아요.'):''
  // Clip isolated poles without losing the scale of the rest of the curve.
  // Keep the starting scale as a reference when changing a slider.
  const cut=Math.floor(ys.length*.02)
  let lo=ys[0]??-1,hi=ys.at(-1)??1
  const spread=ys[ys.length-1-cut]-ys[cut]
  if(spread>0){
   lo=Math.max(lo,ys[cut]-spread)
   hi=Math.min(hi,ys[ys.length-1-cut]+spread)
  }
  const margin=Math.max((hi-lo)*.08,Math.abs(hi)*1e-12,lo===hi?Math.max(1,Math.abs(lo)*.1):1e-300)
  // Returning a slider to its initial value must also restore its scale,
  // even after inspecting a curve with a much greater amplitude.
  if(ys.length&&startMin===undefined){startMin=lo-margin;startMax=hi+margin}
  bottom=Math.min(lo-margin,startMin??Infinity)
  top=Math.max(hi+margin,startMax??-Infinity)
  let grid='',labels=''
  for(let i=0;i<=4;i++){
   const x=92+i*108,y=220-i*50
   grid+='M'+x+' 20v200M92 '+y+'h432'
   if(i%2===0){
    labels+='<text x="82" y="'+(y+5)+'" text-anchor="end">'+tick(bottom+(top-bottom)*i/4)+'</text>'
    labels+='<text x="'+x+'" y="245" text-anchor="'+(i===0?'start':i===4?'end':'middle')+'">'+tick(xmin+(xmax-xmin)*i/4)+'</text>'
   }
  }
  const axes=(xmin<0&&xmax>0?'M'+px(0)+' 20v200':'')+(bottom<0&&top>0?'M92 '+py(0)+'h432':'')
  const paths=curves.map(({samples,fn,color,dash})=>{
   let d='',previous
   samples.forEach((value,i)=>{
    const y=py(value)
    if(!valid(value)||y<20||y>220){previous=undefined;return}
    // A jump across an asymptote should not draw a vertical connecting line.
    if(previous!==undefined&&Math.abs(previous-y)>90){
     const mid=py(fn(xmin+(xmax-xmin)*((i-.5)/432),values))
     if(!Number.isFinite(mid)||Math.abs(mid-(previous+y)/2)>30)previous=undefined
    }
    d+=(previous===undefined?'M':'L')+(92+i)+' '+y.toFixed(2)
    previous=y
   })
   return '<path fill="none" stroke="'+color+'" stroke-dasharray="'+(dash||'none')+'" stroke-linejoin="round" stroke-width="3" d="'+d+'"/>'
  }).join('')
  // SVG markup contains only calculated numbers and fixed strings.
  svg.innerHTML='<g fill="currentColor" font-size="14">'+labels+'</g>'+
   '<path d="'+grid+'" stroke="currentColor" opacity=".14"/><path d="'+axes+'" stroke="currentColor" opacity=".55"/>'+
   paths+'<g class="demoProbe"></g>'
  inspect()
 }
 for(const {input} of controls)input.oninput=draw
 probe.input.oninput=inspect
 reset.onclick=()=>{
  for(const {input} of [...controls,probe])input.value=input.defaultValue
  startMin=startMax=undefined
  draw()
 }
 draw()
}

function readingTime(source){
 let seconds=0
 const text=source.replace(/!\[[^\]]*\]\([^)]+\)/g,()=>{seconds+=12;return ' '})
 .replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
 .replace(/```[^\n]*\n([\s\S]*?)```/g,(_,code)=>{seconds+=Math.min(300,code.trim().split('\n').length*3);return ' '})
 .replace(/\$\$[\s\S]*?\$\$/g,()=>{seconds+=9;return ' '})
 .replace(/\$[^$\n]+\$/g,()=>{seconds+=2;return ' '})
 .replace(/https?:\/\/\S+/g,' ')
 const korean=(text.match(/[가-힣一-龥ぁ-ヿ]/g)||[]).length
 const words=(text.match(/[a-zA-Z0-9]+(?:['-]\w+)*/g)||[]).length
 return Math.max(1,Math.ceil(korean/440+words/210+seconds/60))
}


const q=s=>document.querySelector(s)
const menu=q('#menu'),nav=q('#primaryNav')
nav.querySelector('.active')?.setAttribute('aria-current','page')
function menuOpen(on){
 menu.setAttribute('aria-expanded',String(on))
 nav.classList.toggle('open',on)
 // The navigation precedes its trigger in the desktop tab order.
 if(on)nav.querySelector('a[href]')?.focus({preventScroll:true})
}
menu.onclick=()=>menuOpen(!nav.classList.contains('open'))
document.addEventListener('click',ev=>{if(!ev.target.closest('header'))menuOpen(false)})
document.addEventListener('focusin',ev=>{
 if(nav.classList.contains('open')&&ev.target!==menu&&!nav.contains(ev.target))menuOpen(false)
})
q('#theme').onclick=()=>{
 const root=document.documentElement
 root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
 try{localStorage.theme=root.dataset.theme}catch{}
}
const dialog=q('#finder'),input=q('#finder input'),results=q('#results'),matches=q('#matches')
const searchUrl=document.currentScript?.dataset?.search||'search.js'
let loadingText,selectedResult=0
function getText(){
 if(window.qxText)return Promise.resolve(true)
 if(!loadingText)loadingText=new Promise(resolve=>{
  const script=document.createElement('script')
  script.src=searchUrl
  script.onload=()=>resolve(!!window.qxText)
  script.onerror=()=>{loadingText=null;resolve(false)}
  document.head.append(script)
 })
 return loadingText
}
const lower=value=>String(value||'').normalize('NFC').toLowerCase()
const searchWords=query=>lower(query).trim().split(/\s+/).filter(Boolean)
const titleKey=value=>lower(value).trim().replace(/\s+/g,' ').replace(/[?!！？]+$/u,'')
function matchPost(p,words){
 if(!words.length)return {p,score:0,offset:-1}
 const names=[p.title,...(p.aliases||[])],titles=names.map(titleKey)
 const phrase=titleKey(words.join(' '))
 if(phrase){
  const exact=titles.indexOf(phrase)
  const index=exact>=0?exact:titles.findIndex(t=>t.includes(phrase))
  if(index>=0)return {p,score:exact>=0?6:5,alias:index?names[index]:'',offset:-1}
 }
 const info=lower([p.subject,p.tag,p.artist,p.date,p.series,p.part?String(p.part)+'편':'',...(p.keywords||[]).flatMap(t=>[t,'#'+t])].join(' '))
 const summary=lower([p.summary,p.altSummary].join(' ')),body=lower(window.qxText?.[p.slug]||p.text)
 let score=4,offset=-1
 for(const word of words){
  if(titles.some(title=>title.includes(word)))continue
  if(info.includes(word)){score=Math.min(score,3);continue}
  // Avoid matching "a die" in an unrelated sentence about gradients.
  const whole=words.length>1&&/^[a-z]{1,3}$/.test(word)?new RegExp('\\b'+word+'\\b'):null
  if(whole?whole.test(summary):summary.includes(word)){score=Math.min(score,2);continue}
  const at=whole?body.search(whole):body.indexOf(word)
  if(at<0)return null
  score=1
  if(offset<0)offset=at
 }
 return {p,score,offset}
}
function previewText(hit){
 // Body matches stay searchable without displaying raw notation or a diary preface.
 if(hit.p.slug)return hit.p.summary||hit.alias||''
 if(hit.alias)return hit.alias
 const source=window.qxText?.[hit.p.slug]||hit.p.text||''
 const start=Math.max(0,hit.offset-35)
 if(hit.offset<0)return ''
 const plain=source.slice(start,start+106).replace(/\*\*|\x60|\$/g,'').replace(/\s*\|\s*/g,' · ')
  .replace(/\\(?:text|mathrm|operatorname|mathbf)\{([^}]+)\}/g,'$1').replace(/\\([A-Za-z]+)/g,'$1')
 return (start?'…':'')+plain+(source.length>start+106?'…':'')
}
function selectResult(index){
 const nodes=[...results.children]
 if(!nodes.length)return
 nodes[selectedResult]?.classList.remove('chosen')
 selectedResult=(index+nodes.length)%nodes.length
 const target=nodes[selectedResult]
 target.classList.add('chosen')
 input.setAttribute('aria-activedescendant',target.id)
 if(target.offsetTop<results.scrollTop||target.offsetTop+target.clientHeight>results.scrollTop+results.clientHeight)results.scrollTop=Math.max(0,target.offsetTop-30)
}
let searchRequest=0
async function search(){
 const term=lower(input.value.trim()),seq=++searchRequest
 if(term&&!window.qxText){results.replaceChildren();matches.textContent='Searching…';await getText()}
 if(seq!==searchRequest)return
 results.replaceChildren();input.removeAttribute('aria-activedescendant')
 const words=searchWords(term)
 const hits=window.catalog.map(p=>matchPost(p,words)).filter(Boolean).sort((a,b)=>b.score-a.score)
 for(const hit of term?hits:hits.slice(0,6)){
  const {p}=hit
  const a=go(p.url,'');a.id='hit-'+results.children.length
  const label=make('div','resultText',p.title)
  const snippet=previewText(hit)||p.summary
  if(snippet){
   const context=make('span','snippet')
   const word=words.find(w=>lower(snippet).includes(w))
   const start=word?lower(snippet).indexOf(word):-1
   if(start<0)context.textContent=snippet
   else context.append(snippet.slice(0,start),make('mark','',snippet.slice(start,start+word.length)),snippet.slice(start+word.length))
   label.append(context)
  }
  a.append(make('small','',p.tag),label)
  if(p.date)a.append(make('time','',p.date.slice(2).replaceAll('-','.')))
  results.append(a)
 }
 matches.textContent=!term?'Recent posts':!window.qxText?'Searching titles and topics only':
  !hits.length?'No results. Try a title, subject or artist.':hits.length===1?'1 result':hits.length+' results'
 results.scrollTop=0;selectResult(0)
}
q('#find').onclick=()=>{menuOpen(false);dialog.showModal();input.focus();input.select();search()}
dialog.querySelector('button').onclick=()=>dialog.close()
function resultLink(ev){
 if(ev.defaultPrevented||ev.button!==0||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey)return
 return ev.target.closest('a[href]')
}
// A fragment link can navigate within the current page without unloading the dialog.
results.onclick=ev=>{if(resultLink(ev))dialog.close()}
input.oninput=search
input.onkeydown=ev=>{
 if(ev.isComposing||ev.keyCode===229)return
 if(['ArrowUp','ArrowDown'].includes(ev.key)){ev.preventDefault();selectResult(selectedResult+(ev.key==='ArrowDown'?1:-1))}
 if(ev.key==='Enter'){ev.preventDefault();results.children[selectedResult]?.click()}
}
dialog.onclick=ev=>{
 if(ev.target!==dialog)return
 const r=dialog.getBoundingClientRect()
 if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close()
}
document.onkeydown=ev=>{
 if(ev.defaultPrevented||ev.isComposing||document.querySelector('dialog[open]'))return
 if(ev.key==='Escape'&&nav.classList.contains('open')){menuOpen(false);menu.focus()}
 if((ev.key==='/'||((ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==='k'))&&!ev.target.matches('input,select,textarea,[contenteditable]')){
  ev.preventDefault();q('#find').click()
 }
}
const changer=q('.changer')
if(changer&&changer.dataset.slides){
 const card=q('.print'),picture=card.querySelector('img'),label=card.querySelector('span')
 const slides=JSON.parse(changer.dataset.slides)
 let index=Number(card.dataset.index)
 const number=n=>String(n).padStart(2,'0')
 function step(delta){
  index=(index+delta+slides.length)%slides.length
  const art=slides[index]
  card.dataset.index=index;card.href=art.url;card.title=label.textContent=picture.alt=art.title
  picture.src=art.src
  changer.querySelector('output').textContent=number(index+1)+' / '+number(slides.length)
  changer.querySelector('span').textContent=art.title
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   picture.animate([{opacity:.48,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:240,easing:'ease-out'})
 }
 changer.querySelectorAll('button').forEach((b,j)=>b.onclick=()=>step(j?1:-1))
 card.closest('.collage').addEventListener('keydown',ev=>{
  if(ev.altKey||ev.metaKey||ev.ctrlKey||!['ArrowLeft','ArrowRight'].includes(ev.key))return
  ev.preventDefault();step(ev.key==='ArrowLeft'?-1:1)
 })
 let start=null,suppress=false
 card.addEventListener('touchstart',ev=>{start=ev.touches.length===1?ev.touches[0]:null;suppress=false},{passive:true})
 card.addEventListener('touchend',ev=>{
  if(!start||ev.touches.length)return
  const x=ev.changedTouches[0].clientX-start.clientX,y=ev.changedTouches[0].clientY-start.clientY
  start=null
  if(Math.abs(x)>36&&Math.abs(x)>Math.abs(y)*1.45){
   suppress=true;step(x>0?-1:1)
   setTimeout(()=>{suppress=false},450)
  }
 },{passive:true})
 card.addEventListener('click',ev=>{if(suppress){ev.preventDefault();suppress=false}})
}
hydrate()

// UI shared by the static site and its local preview.
const all=(s,root=document)=>[...root.querySelectorAll(s)]
const make=(el,cls='',txt='')=>{const item=document.createElement(el);item.className=cls;item.textContent=txt;return item}
const go=(url,text,cls='')=>{const a=make('a',cls,text);a.href=url;return a}
const articles=(window.catalog||[]).filter(x=>x.slug&&x.url===x.slug+'.html')
const postAt=url=>articles.find(p=>p.url===url)
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const current=postAt(location.pathname.split('/').pop())
const todayKR=new Date(Date.now()+32400000).toISOString().slice(0,10)
const yearKR=todayKR.slice(0,4)
const mins=p=>p.minutes||readingTime(p.text||'')
window.qxxiitReadingTime=readingTime
const shades=['brick','teal','gold','indigo','plum','blue']
function isTag(p,value){return (p.keywords||[]).some(t=>lower(t)===lower(value))}
function seriesKey(value){return lower(value).trim().replace(/\s+/gu,' ')}
function seriesOptions(posts){
 const options=new Map()
 for(const p of posts){
  const key=seriesKey(p.series)
  if(key&&!options.has(key))options.set(key,p.series)
 }
 return options
}
function seriesLabel(p){return p.series+(p.part?' · '+p.part+'편':'')}
function compareParts(a,b){
 return (a.part??Infinity)-(b.part??Infinity)||(a.created||a.date).localeCompare(b.created||b.date)||a.slug.localeCompare(b.slug)
}
function tint(element,tag){
 if(!element)return
 let n=0;for(const ch of tag)n=(n*31+ch.charCodeAt(0))%997
 element.classList.add('course',shades[n%shades.length])
}
const footer=q('footer.wrap')
const copyright=footer?.querySelector('span')
if(copyright&&yearKR>'2026')copyright.textContent=copyright.textContent.replace('2026','2026–'+yearKR)
footer?.lastElementChild?.before(go('cv.html','CV'),go('feed.xml','RSS'))
if(q('#printCV'))q('#printCV').onclick=()=>window.print()
if(q('.hero')){
 try{
  if(!sessionStorage.getItem('qx-hello')){
   sessionStorage.setItem('qx-hello','1');q('.hero').classList.add('greet')
  }
 }catch{}

}
function decorateRow(a,p){
 if(!p)return
 if(p.tag)tint(a.querySelector('.meta span'),p.tag)
 const meta=a.querySelector('.meta')
 function addLabel(node){
  if(meta.textContent.trim())meta.append(make('em','','·'))
  meta.append(node)
 }
 if(p.series)addLabel(make('span','seriesName',seriesLabel(p)))
 addLabel(make('small','readTime',document.documentElement.lang==='en'?mins(p)+' min read':'약 '+mins(p)+'분'))
}
for(const a of all('a.row'))decorateRow(a,postAt(a.getAttribute('href')))
if(q('.calendar')){
 const chart=q('.calendar'),yearChoice=q('#yearChoice'),hint=q('.dayHint')
 const dates=new Map()
 const years=new Set([yearKR])
 let latest=''
 for(const p of articles){
  if(!dates.has(p.date))dates.set(p.date,[])
  dates.get(p.date).push(p)
  years.add(p.date.slice(0,4))
  if(p.date<=todayKR&&p.date>latest)latest=p.date
 }
 for(const y of [...years].sort().reverse())yearChoice.add(new Option(y,y))
 yearChoice.value=latest.slice(0,4)||yearKR
 function paintCalendar(){
  const year=Number(yearChoice.value),start=Date.UTC(year,0,1),offset=(new Date(start).getUTCDay()+6)%7
  const last=Date.UTC(year+1,0,1)
  let count=0,days=0
  chart.replaceChildren()
  for(let t=start,i=offset;t<last;t+=86400000,i++){
   const key=new Date(t).toISOString().slice(0,10),posts=dates.get(key)||[]
   const col=1+Math.floor(i/7)
   if(key.endsWith('-01')){
    const label=make('span','month',['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(key.slice(5,7))-1])
    label.style.gridArea='1 / '+col+' / 2 / '+(col+3);chart.append(label)
   }
   const day=posts.length?go('notes.html?date='+key,'','day filled'):make('span','day')
   if(posts.length){days++;count+=posts.length}
   day.dataset.level=key>todayKR?'future':Math.min(4,posts.length)
   const text=key+' · '+posts.length+(posts.length===1?' post':' posts')
   day.title=text+(posts.length?'\n'+posts.map(p=>p.title).join('\n'):'')
   if(posts.length)day.setAttribute('aria-label','View '+text)
   day.style.gridArea=(2+i%7)+' / '+col
   day.onmouseenter=day.onfocus=()=>hint.textContent=text
   day.onmouseleave=day.onblur=()=>hint.textContent=summary
   chart.append(day)
  }
  const summary=year+' · '+count+(count===1?' post':' posts')+' on '+days+(days===1?' day':' days')
  hint.textContent=summary
  const lastDay=all('.day.filled',chart).at(-1)
  chart.parentElement.scrollLeft=lastDay?lastDay.offsetLeft-chart.parentElement.clientWidth+48:0
 }
 yearChoice.onchange=paintCalendar;paintCalendar()
}
// Only a deliberate bookmark stores a public slug in the browser.
function savedSlugs(){
 try{
  const ids=JSON.parse(localStorage.getItem('qx-saved')||'[]')
  if(Array.isArray(ids))return new Set(ids.filter(id=>articles.some(p=>p.slug===id)))
 }catch{}
 return new Set()
}
// The Notes landing page may show a hand-picked list or no list at all.
// Cross-page links and bookmarks refer to the complete public catalog.
function noteView({date,onlySaved,series,keyword,course}){
 return !!(date||onlySaved||series||keyword||course)
}
function publicNoteRow(p){
 const a=go(p.url,'','row'),meta=make('div','meta')
 if(p.tag)meta.append(make('span','',p.tag))
 if(p.tag&&p.subject)meta.append(make('em','','·'))
 if(p.subject)meta.append(p.subject)
 a.append(meta,make('div','rowtitle',p.title),make('time','',p.date.replaceAll('-','.')))
 decorateRow(a,p)
 return a
}
function catalogRows(chosen){
 const original=new Map(chosen.map(a=>[a.getAttribute('href'),a]))
 return articles.map(p=>original.get(p.url)||publicNoteRow(p))
}
if(q('#entries')){
 const params=new URLSearchParams(location.search),searchBox=q('.filters input'),course=q('.filters select'),output=q('.filters output')
 const favorites=q('#favorites'),order=q('#order'),list=q('#entries')
 const collection=q('#notesCollection'),startClosed=!!collection?.hidden
 const chosen=all('#entries .row'),chosenPosts=chosen.map(row=>postAt(row.getAttribute('href'))).filter(Boolean)
 const limited=startClosed||chosenPosts.length<articles.length
 const openSaved=startClosed?make('button','topic','책갈피'):null
 if(openSaved){
  openSaved.setAttribute('aria-controls','notesCollection')
  collection.before(openSaved)
  openSaved.onclick=()=>{onlySaved=true;filter();favorites.focus()}
 }
 let rows=chosen,expanded,fullRows
 let topic=params.get('topic')||'',date=params.get('date')||'',onlySaved=params.get('saved')==='1'
 if(date&&!/^\d{4}-\d\d-\d\d$/.test(date))date=''
 searchBox.value=params.get('q')||''
 if(limited){
  const tags=[...new Set(articles.map(p=>p.tag).filter(t=>t?.trim()))].sort()
  course.replaceChildren(course.options[0],...tags.map(t=>new Option(t,t)))
 }
 if([...course.options].some(o=>o.value===params.get('course')))course.value=params.get('course')
 const relevance=new Option('관련도순','relevance')
 if(['short','old'].includes(params.get('sort')))order.value=params.get('sort')
 let keyword=params.get('keyword')||'',series=params.get('series')||''
 const bySeries=seriesOptions(articles)
 const seriesNames=[...bySeries.values()]
 series=bySeries.get(seriesKey(series))||''
 if(!articles.some(p=>isTag(p,keyword)))keyword=''
 const filters=q('.topics')
 const day=make('button','dayFilter',date+' ×');day.onclick=()=>{date='';filter()}
 function setScope(){
  const full=limited&&noteView({date,onlySaved,series,keyword,course:course.value})
  if(expanded===full)return
  expanded=full
  if(startClosed){
   const restoreFocus=!full&&collection.contains(document.activeElement)
   collection.hidden=!full;openSaved.hidden=full
   if(restoreFocus)openSaved.focus()
  }
  const heading=collection?.querySelector('.collectionTitle')
  if(heading)heading.hidden=full
  if(full&&!fullRows)fullRows=catalogRows(chosen)
  rows=full?fullRows:chosen
  const posts=full?articles:chosenPosts,groups=new Map()
  for(const p of posts)if(p.subject?.trim())groups.set(p.subject,(groups.get(p.subject)||0)+1)
  if(!groups.has(topic))topic=''
  filters.replaceChildren(day)
  for(const [name,n] of [['',posts.length],...groups]){
   const b=make('button','topic',name||'전체')
   b.append(make('span','',n));b.dataset.group=name
   b.onclick=()=>{topic=name;date='';course.value='';filter()};filters.append(b)
  }
 }
 // Deep links from a series or a keyword are visible and removable, including on mobile.
 const refinements=make('div','noteRefinements')
 const tagChip=make('button','noteChip','#'+keyword+' ×')
 tagChip.onclick=()=>{keyword='';filter()}
 const seriesBox=make('select','seriesBox')
 seriesBox.setAttribute('aria-label','시리즈 선택')
 for(const name of ['',...seriesNames]){
  const opt=make('option','',name||'모든 시리즈')
  opt.value=name;seriesBox.append(opt)
 }
 seriesBox.hidden=!seriesNames.length;seriesBox.value=series
 seriesBox.onchange=()=>{series=seriesBox.value;order.value='recent';filter()}
 const clearAll=make('button','clearNotes','필터 초기화')
 const copyView=make('button','shareNotes','검색 링크 복사')
 let alertId
 copyView.onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);copyView.textContent='복사했어요'}
  catch{copyView.textContent='주소창에서 복사해 주세요'}
  clearTimeout(alertId);alertId=setTimeout(()=>copyView.textContent='검색 링크 복사',1800)
 }
 refinements.append(seriesBox,tagChip,clearAll,copyView)
 filters.after(refinements)
 const none=make('div','emptyResults'),emptyText=make('span')
 const clear=make('button','','필터 지우기')
 clear.onclick=clearAll.onclick=()=>{
  topic=date=searchBox.value=course.value=keyword=series=seriesBox.value=''
  onlySaved=false;order.value='recent';filter()
 };none.append(emptyText,clear);list.after(none)
 const identify=a=>postAt(a.getAttribute('href'))||{
  title:a.querySelector('.rowtitle')?.textContent,tag:a.querySelector('.meta span')?.textContent,
  slug:a.getAttribute('href').replace(/\.html$/,''),minutes:Infinity
 }
 function sortRows(scores){
  const sequence=rows.slice()
  order.querySelector('option[value="recent"]').textContent=series?'회차순':!expanded&&list.dataset.ordered==='true'?'기본 순서':'최신순'
  if(series&&order.value==='recent')sequence.sort((a,b)=>compareParts(identify(a),identify(b)))
  if(order.value==='old')sequence.sort((a,b)=>(identify(a).created||identify(a).date).localeCompare(identify(b).created||identify(b).date))
  if(order.value==='short')sequence.sort((a,b)=>mins(identify(a))-mins(identify(b)))
  if(order.value==='relevance')sequence.sort((a,b)=>scores.get(b)-scores.get(a))
  list.replaceChildren(...sequence)
 }
 let sequence=0
 async function filter(){
  const seq=++sequence
  setScope()
  const words=searchWords(searchBox.value)
  const defaultOrder=words.length&&!series?'relevance':'recent'
  if(words.length&&!relevance.parentNode){
   const chosenOrder=seq===1&&['recent','relevance'].includes(params.get('sort'))?params.get('sort'):null
   const prior=order.value
   order.prepend(relevance)
   order.value=chosenOrder||(prior==='recent'?defaultOrder:prior)
  }else if(!words.length&&relevance.parentNode){
   if(order.value==='relevance')order.value='recent'
   relevance.remove()
  }
  if(words.length&&!window.qxText){output.textContent='검색 중';await getText()}
  if(seq!==sequence)return
  const saved=savedSlugs(),scores=new Map()
  favorites.setAttribute('aria-pressed',String(onlySaved))
  favorites.textContent='책갈피'+(saved.size?' '+saved.size:'')
  if(openSaved)openSaved.textContent=favorites.textContent
  let count=0
  for(const a of rows){
   const p=identify(a);if(!p)continue
   const match=matchPost(p,words)
   scores.set(a,match?.score||0)
   a.hidden=!!((series&&seriesKey(series)!==seriesKey(p.series))||(keyword&&!isTag(p,keyword))||(date&&p.date!==date)||(course.value&&course.value!==p.tag)||(topic&&topic!==p.subject)||(onlySaved&&!saved.has(p.slug))||!match)
   a.querySelector('.excerpt')?.remove()
   if(!a.hidden){
    count++
    const snippet=previewText(match)
    if(snippet||p.summary)a.append(make('p','excerpt',snippet||p.summary))
   }
  }
  sortRows(scores)
  day.hidden=!date
  tagChip.hidden=!keyword
  const filtered=!!(topic||date||course.value||words.length||series||keyword||onlySaved||order.value!=='recent')
  const guides=collection?.querySelector('.studyGuides')
  if(guides)guides.hidden=filtered
  clearAll.hidden=!filtered
  clearAll.textContent=expanded?(startClosed?'Notes로 돌아가기':'기본 목록으로'):'필터 초기화'
  // Local bookmarks belong to this browser.
  copyView.hidden=!filtered||onlySaved||!/^https?:$/.test(location.protocol)
  refinements.hidden=!filtered&&!seriesNames.length
  for(const b of all('.topic',filters))b.setAttribute('aria-pressed',String(b.dataset.group===topic&&!date))
  emptyText.textContent=onlySaved&&!saved.size?'공개 글에서 책갈피를 누르면 이 브라우저에서 다시 볼 수 있어요. ':words.length&&!window.qxText?'본문을 불러오지 못했어요. ':'조건에 맞는 글이 없어요. '
  none.hidden=count>0;output.textContent=count+'편'
  const query=new URLSearchParams()
  for(const [k,v] of Object.entries({topic,date,series,keyword,course:course.value,q:searchBox.value.trim(),sort:order.value===defaultOrder?'':order.value,saved:onlySaved?'1':''}))if(v)query.set(k,v)
  if(/^https?:$/.test(location.protocol))history.replaceState(null,'',location.pathname+(query.size?'?'+query:''))
 }
 searchBox.oninput=filter
 course.onchange=()=>{topic='';date='';filter()}
 favorites.onclick=()=>{onlySaved=!onlySaved;filter()}
 order.onchange=filter
 window.addEventListener('pageshow',ev=>{if(ev.persisted)filter()})
 window.addEventListener('storage',ev=>{if(ev.key==='qx-saved')filter()})
 filter()
}
function addReaderActions(post,box,note){
 const strip=make('div','readingActions')
 const link=go('notes.html','← 전체 글','backNotes')
 const save=make('button','savePost','책갈피'),share=make('button','','링크 복사')
 const fonts=make('div','typeControls'),down=make('button','','가−'),up=make('button','','가＋')
 down.setAttribute('aria-label','글자 작게');up.setAttribute('aria-label','글자 크게')
 fonts.append(down,up);strip.append(link,fonts,save,share)
 q('.reading article>.more').replaceWith(strip)
 let timeout
 const announce=msg=>{clearTimeout(timeout);note.textContent=msg;timeout=setTimeout(()=>note.textContent='',2500)}
 const savedState=()=>{
  const saved=savedSlugs().has(post.slug)
  save.setAttribute('aria-pressed',String(saved))
  save.textContent=saved?'책갈피 해제':'책갈피'
  save.title=saved?'이 브라우저의 책갈피에서 지우기':'이 브라우저에 글 주소 저장'
 }
 savedState()
 save.onclick=()=>{
  const ids=savedSlugs(),already=ids.delete(post.slug)
  if(!already)ids.add(post.slug)
  try{
   localStorage.setItem('qx-saved',JSON.stringify([...ids]))
   savedState();announce(already?'책갈피에서 지웠어요.':'Notes의 책갈피에 저장했어요.')
  }catch{announce('이 브라우저에서는 저장할 수 없어요.')}
 }
 window.addEventListener('pageshow',savedState)
 window.addEventListener('storage',savedState)
 share.onclick=async()=>{
  try{await navigator.clipboard.writeText(new URL(post.url,location.href).href);announce('글 링크를 복사했어요.')}
  catch{announce('주소창에서 링크를 복사해 주세요.')}
 }
 let offset=0
 try{offset=Number(localStorage.getItem('qx-type-size'))||0}catch{}
 function size(delta){
  offset=Math.max(-1,Math.min(3,offset+delta))
  box.style.setProperty('--size-step',offset*2+'px')
  down.disabled=offset<=-1;up.disabled=offset>=3
  if(delta)try{localStorage.setItem('qx-type-size',String(offset))}catch{}
 }
 down.onclick=()=>size(-1);up.onclick=()=>size(1);size(0)
 if(!post.series&&!post.tag)return
 const connections=q('.reading article>.articleConnections')
 const group=make('section','morePosts')
 const courseUrl='notes.html?course='+encodeURIComponent(post.tag)+'&sort=old'
 const seriesUrl='notes.html?series='+encodeURIComponent(post.series)
 // A chosen path replaces chronological navigation, including its position counter.
 if(connections?.querySelector('.readingPath')){
  group.append(go(post.tag?courseUrl:seriesUrl,(post.tag||post.series)+' 전체 보기 →','seriesHead'))
  connections.after(group)
  return
 }
 const series=post.series?articles.filter(p=>seriesKey(p.series)===seriesKey(post.series)).sort(compareParts):articles.filter(p=>p.tag===post.tag).reverse()
 if(series.length<2)return
 const index=series.indexOf(post)
 group.append(go(post.series?seriesUrl:courseUrl,(post.series||post.tag)+'  ·  '+(index+1)+' / '+series.length+'   전체 보기 →','seriesHead'))
 const pair=make('div','adjacent')
 for(const step of [-1,1]){
  const p=series[index+step]
  if(!p)continue
  const a=go(p.url,'',step<0?'older':'newer')
  a.append(make('small','',step<0?'← 이전 글':'다음 글 →'),make('strong','',p.title))
  pair.append(a)
 }
 if(pair.childElementCount)group.append(pair)
 const end=connections||box
 end.after(group)
}
function hitBadge(post){
 if(post.showHits===false||q('.reading article[data-hits="off"]'))return
 if(location.origin!=='https://qxxiit.github.io'||location.pathname!=='/'+post.url||!q('.reading article')||!/^[a-z0-9-]+$/.test(post.slug))return
 const path='https://hits.sh/qxxiit.github.io/'+post.url
 const link=go(path+'/','','hits')
 link.rel='noopener noreferrer';link.target='_blank'
 link.title='오늘 / 누적 조회수 · Hits 통계 열기'
 const badge=make('img')
 badge.referrerPolicy='no-referrer';badge.alt='오늘 / 누적 조회수'
 badge.height=19
 badge.onload=()=>{link.replaceChildren(badge);link.classList.add('loaded')}
 badge.onerror=()=>{link.textContent='조회 통계 ↗'}
 badge.src=path+'.svg?view=today-total&label='+encodeURIComponent('조회')+'&color=665d53&labelColor=81766d'
 link.textContent='조회 통계 ↗';q('.reading article>.meta').append(link)
}
// Keep old fragment URLs from the import, even for blank separators.
function outlineHeadings(root){
 return all('h1[id],h2[id],h3[id],h4[id],.rich-body h5[id],.rich-body h6[id]',root).filter(h=>{
  if(h.textContent.trim()||h.querySelector('img,.katex'))return true
  const marker=make('div','sectionMarker')
  marker.id=h.id
  marker.setAttribute('aria-hidden','true')
  h.replaceWith(marker)
  return false
 })
}
function outlineLabel(h){
 const clean=h.cloneNode(true)
 for(const math of all('.katex',clean))math.replaceWith(math.querySelector('annotation')?.textContent||'수식')
 for(const img of all('img',clean))img.replaceWith(img.alt?.trim()||'그림')
 return clean.textContent.trim()||'소제목'
}
// Track scrolling from the top of the page until the last line comes into
// view. If the whole article fits, fall back to the page's remaining travel.
function readingProgress(y,viewport,bodyEnd,pageHeight){
 if(y<=0||pageHeight<=viewport)return 0
 const end=bodyEnd>viewport?Math.min(bodyEnd,pageHeight):pageHeight
 const travel=end-viewport
 return y>=travel-1?1:y/travel
}
function articleTools(post){
 const reader=q('.reading'),meta=q('.reading article>.meta'),box=q('.reading .prose'),aside=q('.reading>aside')
 const edit=meta.querySelector('a')
 const category=go('notes.html?course='+encodeURIComponent(post.tag),post.tag)
 meta.replaceChildren()
 if(post.tag){tint(category,post.tag);meta.append(category)}
 meta.append(make('span','pubdate',post.date),make('span','readTime','읽는 데 약 '+mins(post)+'분'))
 if(edit)meta.append(edit)
 if(post.series||post.keywords?.length){
  const labels=make('div','articleLabels')
  if(post.series)labels.append(go('notes.html?series='+encodeURIComponent(post.series),seriesLabel(post),'seriesLink'))
  for(const word of post.keywords||[])labels.append(go('notes.html?keyword='+encodeURIComponent(word),'#'+word,'keywordLink'))
  meta.append(labels)
 }
 hitBadge(post)
 const bar=make('div','readingBar'),fill=make('div')
 bar.append(fill);bar.setAttribute('aria-hidden','true');document.body.append(bar)
 const heads=post.showToc===false||aside.hidden?[]:outlineHeadings(box)
 const toc=make('div','tocList'),line=make('i','indicator')
 const outline=make('div','tocHead','목차'),percent=make('output','','0%')
 outline.append(percent);aside.replaceChildren(outline,toc)
 const dock=make('div','readerDock'),top=go('#','↑','goTop'),open=make('button','openToc','목차')
 top.setAttribute('aria-label','맨 위로');dock.append(open,top);document.body.append(dock)
 const labs=all('.lab',box)
 const sheet=make('dialog','tocSheet'),close=make('button','','닫기')
 sheet.setAttribute('aria-label','목차')
 const sheetHead=make('div','flex','목차');sheetHead.append(close)
 sheet.append(sheetHead);document.body.append(sheet)
 const note=make('span','linkNotice');note.setAttribute('role','status');document.body.append(note)
 let fade
 const base=Math.min(...heads.map(el=>Number(el.tagName[1])))
 const anchors=heads.map(h=>{
  const label=outlineLabel(h)
  const a=go('#'+h.id,label,'chapter')
  a.dataset.depth=Math.min(2,Number(h.tagName[1])-base)
  toc.append(a)
  const share=make('button','shareHeading','#');share.title='이 소제목 링크 복사';share.setAttribute('aria-label',label+' 링크 복사')
  share.onclick=async()=>{
   const url=new URL(location.href);url.hash=h.id
   try{await navigator.clipboard.writeText(url.href);note.textContent='링크를 복사했어요.'}
   catch{location.hash=h.id;note.textContent='주소창에서 링크를 복사하세요.'}
   clearTimeout(fade);fade=setTimeout(()=>note.textContent='',2100)
  }
  h.append(share);return a
 })
 if(!heads.length){aside.hidden=open.hidden=true;reader.classList.add('noToc')}
 const mobile=toc.cloneNode(true),links=all('a',mobile);sheet.append(mobile);toc.append(line)
 open.onclick=()=>{sheet.showModal();links[active]?.focus()}
 close.onclick=()=>sheet.close()
 mobile.onclick=ev=>{if(ev.target.closest('a'))sheet.close()}
 addReaderActions(post,box,note)
 let active=-1,queued=false
 function update(){
  queued=false
  const ratio=readingProgress(scrollY,innerHeight,box.getBoundingClientRect().bottom+scrollY,document.documentElement.scrollHeight)
  fill.style.transform='scaleX('+ratio+')'
  const text=Math.round(100*ratio)+'%'
  if(percent.textContent!==text||open.textContent==='목차'){percent.textContent=text;open.textContent='목차 · '+text}
  top.hidden=scrollY<380
  if(labs.length){
   const rect=dock.getBoundingClientRect()
   dock.classList.toggle('overLab',labs.some(lab=>{
    const r=lab.getBoundingClientRect()
    return rect.top<r.bottom&&rect.bottom>r.top&&rect.left<r.right&&rect.right>r.left
   }))
  }
  let n=0
  for(let j=0;j<heads.length;j++)if(heads[j].getBoundingClientRect().top<=Math.min(150,innerHeight*.26))n=j
  if(ratio===1)n=heads.length-1
  if(!heads.length)return
  const moved=active!==n
  if(moved)for(const group of [anchors,links]){group[active]?.removeAttribute('aria-current');group[n]?.setAttribute('aria-current','location')}
  active=n
  const a=anchors[n]
  line.style.transform='translateY('+a.offsetTop+'px)';line.style.height=a.offsetHeight+'px'
  if(moved&&(a.offsetTop<toc.scrollTop||a.offsetTop+a.offsetHeight>toc.scrollTop+toc.clientHeight))toc.scrollTo({top:Math.max(0,a.offsetTop-toc.clientHeight*.36),behavior:motion.matches?'instant':'smooth'})
 }
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(update)}}
 window.addEventListener('scroll',schedule,{passive:true})
 window.addEventListener('pageshow',schedule)
 window.addEventListener('resize',()=>{active=-1;all('.chapter[aria-current]').forEach(a=>a.removeAttribute('aria-current'));schedule()})
 const observer=new ResizeObserver(schedule)
 observer.observe(box)
 observer.observe(document.body)
 update()
}
if(current&&q('.reading'))articleTools(current)
if(q('#lockedBody'))new MutationObserver(()=>{
 const root=q('#lockedBody')
 if(root.dataset.toc==='off'||!root.childElementCount||root.querySelector('details.inlineToc'))return
 const headings=outlineHeadings(root)
 if(headings.length<2)return
 const d=make('details','inlineToc');d.append(make('summary','','목차 · '+headings.length+'개 항목'))
 for(const h of headings){
  const btn=make('button','',outlineLabel(h))
  btn.onclick=()=>{d.open=false;h.scrollIntoView({behavior:motion.matches?'instant':'smooth'})}
  d.append(btn)
 }
 root.prepend(d)
}).observe(q('#lockedBody'),{childList:true})

// These filters use only the already-rendered, public score list. No
// third-party player is loaded before the reader follows a link.
const scoreList=q('#scoreList')
if(scoreList){
 const query=q('#scoreQuery'),empty=q('#scoreEmpty')
 const buttons=all('.scoreTypes button'),items=all('li',scoreList)
 const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[、,『』・]+/gu,' ').trim()
 const terms=items.map(li=>normalize([
  li.querySelector('strong').textContent,li.querySelector('.scoreBy')?.textContent,
  li.querySelector('.scoreMarks').textContent,li.dataset.aliases||'',li.dataset.kind,li.dataset.wip==='true'?'WIP':''
 ].join(' ')))
 let kind=''
 function apply(){
  let count=0
  const words=normalize(query.value).split(/\s+/)
  for(const [index,li] of items.entries()){
   const match=!kind||(kind==='wip'?li.dataset.wip==='true':kind===li.dataset.kind)
   li.hidden=!match||!words.every(word=>terms[index].includes(word))
   if(!li.hidden)count++
  }
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.kind===kind))
  empty.hidden=count>0
  q('#scoreCount').textContent=count+'곡'
 }
 function clear(){
  kind='';query.value='';apply()
 }
 function reveal(){
  const id=location.hash.slice(1)
  const target=items.find(li=>li.id===id)
  if(target?.hidden){clear();target.scrollIntoView({block:'center'})}
 }
 for(const b of buttons)b.onclick=()=>{kind=b.dataset.kind;apply()}
 query.oninput=apply
 empty.querySelector('button').onclick=()=>{clear();query.focus()}
 q('#scoreFilters').hidden=false
 apply()
 // The same score may have been filtered out since the last navigation.
 // Selecting its exact URL again does not fire hashchange.
 results.addEventListener('click',ev=>{if(resultLink(ev)?.href===location.href)reveal()})
 window.addEventListener('hashchange',reveal)
 window.addEventListener('pageshow',reveal)
}
if(current?.hasScoreArchive&&window.catalog.some(p=>p.url?.startsWith('studio.html#score-'))){
 const original=q('.reading article>.prose')
 original?.before(go('studio.html#scores','Studio에서 악보 검색 ↗','studioBrowse'))
}

// Keep actual anchors for navigation, copying URLs and opening another tab.
// All preview text is already on the page; hovering never loads a destination.
function postPreviews(links){
 if(!links.length)return
 const tip=make('div','postPreview'),sheet=make('dialog','postPreview')
 const title=make('strong'),summary=make('p'),content=make('div','previewContent')
 const hint=make('small','','Space 미리보기 · Enter 글 열기')
 const actions=make('div','previewActions'),close=make('button','','닫기'),open=go('','글 열기 →')
 tip.setAttribute('role','tooltip');tip.hidden=true
 title.id='previewTitle';summary.id='previewSummary'
 content.append(title,summary)
 sheet.setAttribute('aria-labelledby',title.id)
 sheet.setAttribute('aria-describedby',summary.id)
 actions.append(close,open);sheet.append(actions)
 document.body.append(tip,sheet)
 const compact=matchMedia('(max-width:650px), (hover:none)')
 let active=null,leaving,showing=false
 function hide(){
  clearTimeout(leaving)
  tip.hidden=true;active=null
 }
 function leave(){
  clearTimeout(leaving)
  leaving=setTimeout(()=>{if(!active?.matches(':focus-visible'))hide()},180)
 }
 function place(){
  if(!active)return
  const r=active.getBoundingClientRect(),box=tip.getBoundingClientRect()
  if(r.bottom<0||r.top>innerHeight)return hide()
  const below=r.bottom+8,above=r.top-box.height-8
  const y=below+box.height<=innerHeight-12||above<12?below:above
  tip.style.left=Math.max(12,Math.min(r.left,document.documentElement.clientWidth-box.width-12))+'px'
  tip.style.top=Math.max(12,Math.min(y,innerHeight-box.height-12))+'px'
 }
 function show(a,modal=false){
  if(showing)return
  hide()
  title.textContent=a.dataset.previewTitle
  summary.textContent=a.dataset.previewSummary||''
  summary.hidden=!summary.textContent
  if(modal){
   showing=true
   open.href=a.href
   sheet.prepend(content)
   sheet.showModal()
  }else{
   active=a
   hint.hidden=!a.matches(':focus-visible')
   tip.replaceChildren(content,hint)
   tip.hidden=false
   place()
  }
  content.scrollTop=0
 }
 for(const a of links){
  a.setAttribute('aria-description',[a.dataset.previewSummary,'스페이스 바로 미리보기'].filter(Boolean).join(' '))
  a.setAttribute('aria-keyshortcuts','Space')
  a.onpointerenter=ev=>{if(ev.pointerType==='mouse')show(a)}
  a.onpointerleave=leave
  a.onfocus=()=>{if(a.matches(':focus-visible'))show(a)}
  a.onblur=()=>{if(active===a)hide()}
  a.onkeydown=ev=>{
   if(ev.key!==' '||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey||!sheet.showModal)return
   ev.preventDefault();show(a,true)
  }
  a.onclick=ev=>{
   if(ev.button!==0||ev.metaKey||ev.ctrlKey||ev.shiftKey||ev.altKey||!sheet.showModal)return
   if(ev.pointerType==='touch'||ev.pointerType==='pen'||(ev.detail&&compact.matches)){
    ev.preventDefault();show(a,true)
   }else hide()
  }
 }
 tip.onpointerenter=()=>clearTimeout(leaving)
 tip.onpointerleave=leave
 close.onclick=open.onclick=()=>sheet.close()
 sheet.onclose=()=>{showing=false}
 sheet.onclick=ev=>{
  if(ev.target!==sheet)return
  const r=sheet.getBoundingClientRect()
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)sheet.close()
 }
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape')hide()})
 window.addEventListener('scroll',place,{capture:true,passive:true})
 window.addEventListener('resize',place)
 window.addEventListener('pagehide',()=>{hide();if(sheet.open)sheet.close()})
}
if(current&&q('.reading'))postPreviews(all('.reading article a.post-link[data-preview-title][href]'))

// The gallery only retains image references while open, including on Locked.
function enableGallery(){
 const zoom=make('dialog')
 zoom.id='photoZoom';zoom.setAttribute('aria-label','이미지 크게 보기')
 const stage=make('div','imageStage'),img=make('img'),caption=make('span','caption'),count=make('output')
 stage.append(img)
 const controls=make('div','imageControls')
 function control(text,label,action){
  const btn=make('button','',text)
  btn.type='button';btn.title=label;btn.setAttribute('aria-label',label);btn.onclick=action
  return btn
 }
 let gallery=[],position=0,scale=1,x=0,y=0,origin
 const fingers=new Map()
 const smaller=control('−','축소',()=>magnify(scale/1.5)),larger=control('＋','확대',()=>magnify(scale*1.5))
 const fit=control('100%','화면에 맞추기',()=>magnify(1))
 const prev=control('←','이전 이미지',()=>display(position-1)),next=control('→','다음 이미지',()=>display(position+1))
 const close=control('×','이미지 닫기',()=>zoom.close())
 controls.append(prev,count,next,smaller,fit,larger,close)
 zoom.append(controls,stage,caption);document.body.append(zoom)
 const clamp=(v,r)=>Math.min(r,Math.max(-r,v))
 function paint(){
  x=clamp(x,Math.max(0,(img.offsetWidth*scale-stage.clientWidth)/2))
  y=clamp(y,Math.max(0,(img.offsetHeight*scale-stage.clientHeight)/2))
  img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'
  stage.classList.toggle('enlarged',scale>1)
  fit.textContent=Math.round(scale*100)+'%'
  smaller.disabled=scale<=1;larger.disabled=scale>=8
 }
 function magnify(level,cx=0,cy=0){
  const target=Math.max(1,Math.min(8,level)),ratio=target/scale
  x=cx-(cx-x)*ratio;y=cy-(cy-y)*ratio;scale=target
  paint()
 }
 function display(index){
  if(!gallery.length)return
  position=(index+gallery.length)%gallery.length
  const source=gallery[position]
  count.textContent=(position+1)+' / '+gallery.length
  prev.disabled=next.disabled=gallery.length===1
  img.src=source.currentSrc||source.src
  const after=source.parentElement.nextElementSibling
  caption.textContent=after?.matches('p:has(>em:only-child)')?after.textContent:source.alt
  img.alt=source.alt;img.draggable=false
  x=y=0;scale=1;paint()
 }
 function release(){
  gallery=[];fingers.clear();origin=null;img.removeAttribute('src');img.alt='';caption.textContent='';count.textContent=''
 }
 function dismiss(){if(zoom.open)zoom.close();release()}
 zoom.onclose=()=>{if(!zoom.open)release()}
 window.addEventListener('pagehide',dismiss)
 if(q('#lockedBody')){
  window.addEventListener('hashchange',dismiss)
  q('#relock').addEventListener('click',dismiss)
  new MutationObserver(()=>{if(zoom.open)dismiss()}).observe(q('#lockedBody'),{childList:true})
 }
 img.onload=paint;window.addEventListener('resize',()=>{if(zoom.open)paint()})
 function wire(root){
  for(const item of all('img',root)){
   if(item.closest('a')||item.hasAttribute('tabindex'))continue
   item.tabIndex=0;item.setAttribute('role','button');item.setAttribute('aria-label',(item.alt||'이미지')+' 크게 보기')
   item.onclick=()=>{
    gallery=all('img',root).filter(image=>!image.closest('a')&&image.src)
    zoom.showModal();display(gallery.indexOf(item));close.focus()
   }
   item.onkeydown=ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();item.click()}}
  }
 }
 for(const root of all('.prose, #work-in-progress .studioArt')){
  wire(root)
  if(root.id==='lockedBody')new MutationObserver(()=>wire(root)).observe(root,{childList:true})
 }
 zoom.onkeydown=ev=>{
  const action={ArrowLeft:prev,ArrowRight:next,'+':larger,'=':larger,'-':smaller,'0':fit}[ev.key]
  if(action&&!ev.metaKey&&!ev.ctrlKey){ev.preventDefault();action.click()}
 }
 const coords=e=>{
  const rect=stage.getBoundingClientRect()
  return {x:e.clientX-rect.left-rect.width/2,y:e.clientY-rect.top-rect.height/2}
 }
 stage.ondblclick=e=>{const p=coords(e);magnify(scale>1?1:2.5,p.x,p.y)}
 stage.onwheel=e=>{
  e.preventDefault()
  const p=coords(e)
  magnify(scale*Math.exp(-e.deltaY*(e.ctrlKey ? .012 : .002)),p.x,p.y)
 }
 function begin(){
  const [a,b]=[...fingers.values()]
  origin=a&&{a,x,y,scale,d:b?Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)):0,cx:b?(a.x+b.x)/2:0,cy:b?(a.y+b.y)/2:0}
 }
 stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);fingers.set(e.pointerId,coords(e));begin()}
 stage.onpointermove=e=>{
  if(!fingers.has(e.pointerId)||!origin)return
  fingers.set(e.pointerId,coords(e))
  const [a,b]=[...fingers.values()]
  if(b){
   scale=origin.scale;x=origin.x;y=origin.y
   magnify(scale*Math.hypot(a.x-b.x,a.y-b.y)/origin.d,origin.cx,origin.cy)
  }else{x=origin.x+a.x-origin.a.x;y=origin.y+a.y-origin.a.y;paint()}
 }
 stage.onpointerup=stage.onpointercancel=e=>{
  if(!fingers.has(e.pointerId))return
  const p=coords(e),dx=p.x-origin.a.x
  if(e.type==='pointerup'&&scale===1&&fingers.size===1&&Math.abs(dx)>65&&Math.abs(dx)>Math.abs(p.y-origin.a.y)*2)display(position+(dx>0?-1:1))
  fingers.delete(e.pointerId);begin()
 }
}
if(q('.prose, #work-in-progress .studioArt'))enableGallery()
})();