// Shared by the editor, article compiler and offline reader. Only the
// operators and functions below can be called by an authored expression.
export const qxDemoKinds=['QuizDemo','StepsDemo','PlotDemo','CompareDemo']
const qxPlotFns={
 sin:Math.sin,cos:Math.cos,tan:Math.tan,asin:Math.asin,acos:Math.acos,atan:Math.atan,
 exp:Math.exp,log:Math.log,ln:Math.log,log10:Math.log10,sqrt:Math.sqrt,abs:Math.abs,
 floor:Math.floor,ceil:Math.ceil,round:Math.round,min:Math.min,max:Math.max,pow:Math.pow
}
const qxPlotOps={
 '+':[1,(a,b)=>a+b],'-':[1,(a,b)=>a-b],
 '*':[2,(a,b)=>a*b],'/':[2,(a,b)=>a/b],'^':[3,Math.pow]
}
export function compilePlot(expression){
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
export function demoIssue(node){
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
