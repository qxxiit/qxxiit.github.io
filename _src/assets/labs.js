import {compilePlot,demoIssue,qxDemoKinds} from './demo.mjs'

export function hydrate(root=document){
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
