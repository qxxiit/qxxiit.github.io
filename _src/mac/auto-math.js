import katex from '../vendor/katex.mjs'
import {lectureMacros} from '../render.mjs'
import {canType,insideCode} from './typing.js'

// Keep this a typing aid. Never scan an entire manuscript for replacements.
// A leading operator may continue an immediately preceding automatic equation.
const qxRelation=/^(?:[=<>+\-*/±×≤≥≠∈]|\\(?:notin|in|ni|subset(?:eq)?|supset(?:eq)?|leq?|geq?|neq?|approx|equiv|sim|simeq|to|mapsto|rightarrow|Rightarrow|implies|iff|propto|cdot|times|div|pm|mp|cap|cup|oplus|otimes|perp|mid|parallel|land|lor)\b)/
const qxOperand=/^(?:[a-zA-Z]|[0-9]+)(?:[_^](?:[A-Za-z0-9]|\{[^{}]+\}))*$/
const qxLimit=512
const qxTrimSpace=s=>s.replace(/\u00a0/g,' ')
function qxComplete(tex){
 if(!tex||tex.length>qxLimit||!tex.includes('\\')||/[\r\n$#%&\x60]/.test(tex))return false
 if(qxRelation.test(tex)||/[\\=_^+\-*/<>±×≤≥≠∈]$/.test(tex)||/\\(?:left|right|begin|end|label|tag|def|gdef|href|url|html\w*|includegraphics|newcommand|renewcommand|color|verb)\b/.test(tex))return false
 const last=tex.match(/\\[a-zA-Z]+$/)?.[0]
 if(last&&qxRelation.test(last))return false
 // Outside groups, ordinary words and unbalanced prose aren't math.
 let depth=0,round=0,square=0
 const plain=tex.replace(/\\(?:[a-zA-Z]+|.)/g,'@')
 for(let i=0;i<plain.length;i++){
  const c=plain[i]
  if(c==='{'){if(++depth>24)return false;continue}
  if(c==='}'){if(--depth<0)return false;continue}
  if(depth)continue
  if(c==='(')round++
  if(c===')'&&--round<0)return false
  if(c==='[')square++
  if(c===']'&&--square<0)return false
  if(/[a-zA-Z]/.test(c)&&/[a-zA-Z]/.test(plain[i+1]||'')||/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(c))return false
 }
 if(depth||round||square)return false
 try{
  katex.renderToString(tex,{throwOnError:true,strict:'ignore',trust:false,maxSize:20,maxExpand:600,macros:{...lectureMacros}})
  return true
 }catch{return false}
}
function qxLiteral(text){
 // Protect inline code, TeX delimiters already being typed, Markdown links and paths.
 let ticks=0,math=false
 for(const m of text.matchAll(/\\.|[\x60]+|\${1,2}/g)){
  const t=m[0]
  if(t[0]==='\\')continue
  if(t[0]==='\x60'){if(!ticks)ticks=t.length;else if(ticks===t.length)ticks=0}
  else if(!ticks)math=!math
 }
 return !!(ticks||math||/\\(?:\(|\[|begin\{)[^\n]*$|\]\([^)]*$|\[[^\]]*$/.test(text))
}
// start is a UTF-16 offset in the text preceding the cursor. For a join,
// that text starts immediately after the previous automatically inserted atom.
export function qxMathTail(before,previous=''){
 const text=qxTrimSpace(before)
 if(!text||/\s$/.test(text)||qxLiteral(text))return
 const punctuation=text.match(/[,.;:!?，。！？]$/)?.[0]||''
 const raw=punctuation?text.slice(0,-1):text
 if(previous&&/^ \S/.test(raw)){
  const next=raw.slice(1)
  const wantsOperand=/^\\(?:sum|prod|int|lim)(?:[_^]|$)|^\\text\{[^{}]*\}$/.test(previous)
  if(qxRelation.test(next)||wantsOperand&&qxOperand.test(next)){
   const tex=previous+raw
   return qxComplete(tex)?{start:0,tex,punctuation,join:true}:undefined
  }
 }
 if(!raw.includes('\\'))return
 // An inner command is not a standalone candidate while a group is open.
 const first=raw.search(/\\[a-zA-Z]+/)
 if(first===-1)return
 let braces=0,parens=0
 for(const c of raw.slice(first).replace(/\\./g,'')){
  if(c==='{')braces++
  if(c==='}')braces=Math.max(0,braces-1)
  if(c==='(')parens++
  if(c===')')parens=Math.max(0,parens-1)
 }
 if(braces||parens)return
 const offset=Math.max(0,raw.length-qxLimit)
 let attempts=0
 for(const match of raw.slice(offset).matchAll(/\\[A-Za-z]+/g)){
  let start=offset+match.index
  const prefix=raw.slice(0,start)
  if(/(?:^|[\s(])[A-Za-z]:$/.test(prefix))continue
  if(qxRelation.test(match[0])){
   const left=prefix.match(/(?:^|[\s(:])([A-Za-z0-9_{}^]+)\s*$/)?.[1]
   if(!left||!qxOperand.test(left))continue
   start=prefix.lastIndexOf(left)
  }else if(start&&!/[\s(:：가-힣]$/.test(prefix))continue
  if(++attempts>6)break
  const tex=raw.slice(start)
  if(qxComplete(tex))return {start,tex,punctuation,join:false}
 }
}

export function qxSelectedMath(source){
 const s=source.trim()
 if(!s||s.length>2048||/[\r\n]/.test(s))return
 for(const [left,right,block] of [['$$','$$',true],['$','$',false],['\\[','\\]',true],['\\(','\\)',false]]){
  if(s.startsWith(left)&&s.endsWith(right)&&s.length>left.length+right.length)
   return {tex:s.slice(left.length,-right.length).trim(),block,selection:true}
 }
 return {tex:s,block:false,selection:true}
}

export function qxAutoButton(button,enabled,save){
 function update(value){
  enabled=value
  button.setAttribute?.('aria-pressed',String(value))
  button.title='수식 자동 변환 '+(value?'켜짐':'꺼짐')+' · \\lambda_i \\in \\R 뒤에 Space 또는 Tab · 바로 취소는 ⌫'
 }
 update(enabled)
 button.onmousedown=e=>e.preventDefault()
 button.onclick=()=>{update(!enabled);save(enabled)}
 return ()=>enabled
}

export function qxMarkdownMath(enabled,write){
 let prior
 function handle(e){
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','Escape','Enter'].includes(e.key))prior=null
  if(!canType(e)||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey||!enabled())return
  if(![' ','Tab','Backspace'].includes(e.key))return
  const field=e.target,{value,selectionStart:end,selectionEnd}=field
  if(end!==selectionEnd)return
  const prev=prior?.field===field&&prior.end<=end&&value.slice(prior.start,prior.end)===prior.wrapped?prior:null
  if(e.key==='Backspace'){
   if(!prev||end!==prev.end+prev.extra.length||value.slice(prev.end,end)!==prev.extra)return
   e.preventDefault();prior=null;write(prev.start,end,prev.source);return true
  }
  if(/[A-Za-z0-9_\\]/.test(value[end]||''))return
  const lineStart=value.lastIndexOf('\n',end-1)+1
  const line=value.slice(lineStart,end)
  if(!line.slice(-qxLimit).includes('\\')&&!(prev&&end-prev.end<=qxLimit))return
  if(/^(?: {4}|\t| {0,3}[\x60~]{3})/.test(line)||insideCode(value,lineStart,true))return
  const tail=prev&&prev.end>=lineStart&&!prev.punctuation?value.slice(prev.end,end):null
  const match=tail==null?qxMathTail(line):qxMathTail(tail,prev.tex)
  if(!match)return
  const start=match.join?prev.start:(tail==null?lineStart:prev.end)+match.start
  const source=match.join?prev.tex+tail:value.slice(start,end)
  const wrapped='$'+match.tex+'$',extra=match.punctuation+(e.key===' '?' ':'')
  e.preventDefault()
  write(start,end,wrapped+extra)
  prior={field,start,end:start+wrapped.length,wrapped,extra,source,tex:match.tex,punctuation:match.punctuation}
  return true
 }
 handle.reset=()=>{prior=null}
 return handle
}
