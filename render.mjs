import {renderRich,richAtom,richText,validateRich} from './assets/rich.mjs'
import {Marked} from './vendor/marked.mjs'
import katex from './vendor/katex.mjs'
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
// Keep the notation used in the original lecture notes. KaTeX may mutate
// its macros object, so each expression gets its own copy.
export const lectureMacros={
 '\\R':'\\mathbb{R}','\\N':'\\mathbb{N}','\\Z':'\\mathbb{Z}','\\C':'\\mathbb{C}','\\E':'\\mathbb{E}',
 '\\Var':'\\operatorname{Var}','\\KL':'\\operatorname{KL}','\\softmax':'\\operatorname{softmax}',
 '\\diag':'\\operatorname{diag}','\\tr':'\\operatorname{tr}','\\T':'{\\mathsf{T}}',
 '\\argmin':'\\operatorname*{arg\\,min}','\\argmax':'\\operatorname*{arg\\,max}',
 '\\bm':'\\boldsymbol{#1}','\\norm':'\\left\\lVert #1\\right\\rVert','\\abs':'\\left\\lvert #1\\right\\rvert'
}
const math=(source,displayMode)=>katex.renderToString(source,{displayMode,macros:{...lectureMacros},throwOnError:false,trust:false,maxSize:20,maxExpand:600})
const quoteTypes={
 definition:'정의 정리 보조정리 명제 따름정리 공리 성질 definition theorem lemma proposition corollary axiom property',
 idea:'핵심 요약 결론 아이디어 직관 tl;dr key idea intuition summary takeaway',
 warning:'주의 함정 경고 오해 warning caution pitfall',
 note:'메모 참고 질문 예시 예제 증명 풀이 회고 note remark question example proof solution'
}
const quoteLabels=new Map(Object.entries(quoteTypes).flatMap(([tone,words])=>words.split(' ').map(word=>[word,tone])))
quoteLabels.set('느낀 점','note')
function quoteStyle(tokens){
 const first=tokens[0]?.type==='paragraph'&&tokens[0].tokens[0]
 if(first?.type!=='text')return
 const match=/^(?:\[([^\]\n]{1,42})\](?!\()|([가-힣A-Za-z; ]{1,36}(?: \d+(?:\.\d+)*)?)[:：]|(TL;DR)(?=\s|$))[ \t]*/i.exec(first.text)
 if(!match)return
 const label=(match[1]||match[2]||match[3]).trim()
 const tone=quoteLabels.get(label.toLowerCase().replace(/\s+\d+(?:\.\d+)*$/,''))
 if(!tone)return
 first.text=first.text.slice(match[0].length)
 if(!first.text){
  const parts=tokens[0].tokens
  parts.shift()
  if(parts[0]?.type==='br')parts.shift()
  if(!parts.length)tokens.shift()
 }
 return {label,tone}
}
// Tistory's exported table cells use ↵ for a hard break. Keep literal
// arrows inside code, math, image descriptions and link targets intact.
function tableBreaks(tokens){
 return tokens.flatMap(t=>{
  if(t.type==='text'&&!t.escaped&&t.text.includes('↵')){
   return t.text.split(/(↵)/).filter(Boolean).map(text=>text==='↵'?{type:'br',raw:text}:{type:'text',raw:text,text})
  }
  if(t.tokens&&t.type!=='image')t.tokens=tableBreaks(t.tokens)
  return t
 })
}
function outlineText(tokens){
 return tokens.map(t=>{
  if(t.type==='link'&&t.href.startsWith('#qx-'))return '[['+t.href.slice(4).replace('-','#')+']]'
  return t.type==='image'?t.text:t.tokens?outlineText(t.tokens):t.text??t.tex??t.raw
 }).join('')
}
const safe=(s,image=false)=> /^(https?:\/\/|\.?\/(?!\/)|#)/i.test(s)||(!image&&/^(?:mailto:|[a-z0-9][a-z0-9-]*\.html(?:[?#]|$))/i.test(s))||(image&&/^data:image\/(png|jpeg|webp|gif|avif);base64,[\w+/=]+$/i.test(s))
function paint(s){
 return s.split(/(#[^\n]*|\/\/[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:class|let|return|if|else|def|import|from|function|const|int|for|in|while|True|False|None|async|await|break|continue|auto|void|double)\b|\b\d+\.?\d*\b)/g).map((x,i)=>i%2?'<span class="'+(/^(#|\/\/)/.test(x)?'comment':/^['"]/.test(x)?'str':'kw')+'">'+esc(x)+'</span>':esc(x)).join('')
}
// In plain writing, a self-contained image line is the only special syntax.
// Shared with the editor so it can hide the bytes without changing literal text.
export const textImageLine=/^!\[([^\[\]\r\n]*)\]\((attachment:[a-f0-9]{12}|\.\/media\/p\d+-\d+\.webp|data:image\/(?:png|jpeg|gif|avif|webp);base64,[A-Za-z0-9+/]+={0,2})\)$/gm
export function plainSearchText(source){
 return source.replace(textImageLine,'$1').replace(/data:image\/[^)\s]+/gi,' ').replace(/\s+/g,' ').normalize('NFC').trim()
}
function renderPlainText(source,locked){
 let html='<div class="plain-text" style="white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;tab-size:4">',start=0
 for(const match of source.matchAll(textImageLine)){
  const [,alt,ref]=match
  if(!locked&&ref.startsWith('attachment:'))continue
  html+=esc(source.slice(start,match.index))
  html+='<img loading="lazy" alt="'+esc(alt)+'" '+(locked?'data-private':'src')+'="'+esc(ref)+'">'
  start=match.index+match[0].length
 }
 return {html:html+esc(source.slice(start))+'</div>',toc:[]}
}
// In Korean prose two mentions such as "A*는 ... A*의" can form one
// emphasis span. Consume just the literal star in this context, keeping
// Markdown offsets, inline code, formulae and link targets intact.
export const searchAlgorithmStar={
 name:'searchAlgorithmStar',level:'inline',tokenizer(s,tokens){
  if(!/^\*[가-힣]+(?![가-힣*])/.test(s))return
  const previous=tokens.at(-1)
  if(previous?.type==='text'&&/(?:^|[^\w])A$/.test(previous.raw))return {type:'text',raw:'*',text:'*'}
 }
}
// Charts and interactive demos have no portable Markdown equivalent. A
// fenced specification remains readable in other editors. Only validated
// rich widgets render here. Invalid or unfinished JSON stays literal code.
function markdownWidget(source){
 try{
  const node=JSON.parse(source)
  if(!['chart','demo'].includes(node?.tag)||node.children!==undefined)return
  return validateRich({v:1,children:[node]})
 }catch{}
}
export function markdownWidgetText(body){
 if(!body.includes('qx-widget'))return body
 return body.replace(/^ {0,3}(\x60{3,}|~{3,})[ \t]*qx-widget[ \t]*\r?\n([\s\S]*?)^ {0,3}\1[ \t]*\r?$/gm,(_,fence,json)=>{
  const doc=markdownWidget(json)
  return doc?richText(doc):' '
 })
}
export function render(source,locked=false,format='markdown',editing=false,localPreview=false,onBlocks){
 if(format==='rich')return renderRich(source,locked,editing,esc,math)
 if(format==='text')return renderPlainText(source,locked||editing)
 const toc=[],references=new Map()
 let equationNumber=0
 const md=new Marked({gfm:true,walkTokens(t){
  if(t.type==='table'){
   for(const cell of [...t.header,...t.rows.flat()])if(cell.text.includes('↵'))cell.tokens=tableBreaks(cell.tokens)
  }
  if(t.type==='paragraph'||t.type==='text'){
   t.tokens?.forEach((child,index)=>{
    if(child.type==='strong'&&(!index||t.tokens[index-1].type==='br')&&/^[^:\n：]{1,42}[:：]$/.test(child.text))child.term=true
   })
  }
  if(t.type!=='equation'||!t.block)return
  const label=/\\label\{([\w:.-]+)\}/.exec(t.tex)
  if(!label&&!t.numbered)return
  const n=++equationNumber,tag=/\\tag\*?\{([\w:.-]+)\}/.exec(t.tex)
  t.anchor='eq-'+n
  if(label){
   t.tex=t.tex.replace(label[0],'')
   if(!references.has(label[1]))references.set(label[1],{anchor:t.anchor,number:tag?.[1]||n})
  }
  if(!/\\tag\*?\{/.test(t.tex))t.tex+='\\tag{'+n+'}'
 },renderer:{
  html({text}){return esc(text)},
  blockquote({tokens}){
   const style=quoteStyle(tokens)
   if(!style)return false
   return '<blockquote class="callout" data-tone="'+style.tone+'"><span class="callout-label">'+esc(style.label)+'</span>'+this.parser.parse(tokens)+'</blockquote>\n'
  },
  strong({tokens,term}){return term?'<strong class="term">'+this.parser.parseInline(tokens)+'</strong>':false},
  link({href,tokens}){return safe(href)?'<a href="'+esc(href)+'" rel="noopener">'+this.parser.parseInline(tokens)+'</a>':this.parser.parseInline(tokens)},
  image({href,text}){if(locked||editing)return '<img loading="lazy" alt="'+esc(text)+'" data-private="'+esc(href)+'">';return safe(href,true)?'<img loading="lazy" alt="'+esc(text)+'" src="'+esc(href)+'">':esc(text)},
  heading({depth,tokens}){let id='s'+(toc.length+1);toc.push({depth,text:outlineText(tokens),id});return '<h'+depth+' id="'+id+'">'+this.parser.parseInline(tokens)+'</h'+depth+'>'},
  code({lang,text}){
   if(lang==='qx-widget'){
    const widget=markdownWidget(text)
    if(widget)return renderRich(widget,locked,editing,esc,math).html+'\n'
   }
   if(editing)return '<pre data-language="'+esc(lang||'code')+'"><code>'+esc(text)+'</code></pre>'
   return '<pre><small>'+esc(lang||'code')+'</small><button class="copy">복사</button><code>'+paint(text)+'</code></pre>'}
 },extensions:[
 searchAlgorithmStar,
 // Korean particles can follow punctuation in bold text without a space.
 // Keep standard Markdown behavior in all other contexts.
 {name:'koreanStrong',level:'inline',tokenizer(s){
  if(!s.startsWith('**')||/[\s*]/.test(s[2]))return
  const end=s.indexOf('**',2)
  if(end<3||!/^(?:[가-힣]|\*\*[^\s*])/.test(s.slice(end+2)))return
  const text=s.slice(2,end)
  if(/[\n*\x60]|[\\\s]$/.test(text))return
  return {type:'strong',raw:s.slice(0,end+2),text,tokens:this.lexer.inlineTokens(text)}
 }},
 {name:'postReference',level:'inline',start:s=>s.indexOf('[['),tokenizer(s){
  const m=/^\[\[(w[a-f0-9]{24})(?:#(s[1-9]\d{0,5}))?\]\]/.exec(s)
  if(m)return {type:'postReference',raw:m[0],id:m[1],heading:m[2]}
 },renderer(t){
  if(locked&&!editing&&!localPreview)return '글 링크'
  return '<a href="#qx-'+t.id+(t.heading?'-'+t.heading:'')+'" rel="noopener">'+esc(t.raw)+'</a>'
 }},
 {name:'equationReference',level:'inline',start:s=>s.indexOf('\\eqref{'),tokenizer(s){
  const m=/^\\eqref\{([\w:.-]+)\}/.exec(s)
  if(m)return {type:'equationReference',raw:m[0],key:m[1]}
 },renderer(t){
  const ref=references.get(t.key)
  if(!ref)return esc(t.raw)
  const text='('+esc(ref.number)+')'
  return locked&&!editing?text:'<a href="#'+ref.anchor+'">'+text+'</a>'
 }},
 {name:'equation',level:'inline',start:s=>s.search(/\$|\\begin\{equation\*?\}/),tokenizer(s){
  if(/^\$[.,;}]|^\$\d[\d,.]*(?:[ \t]+[a-z가-힣]+)*[ \t]+\$\d/i.test(s))return
  const env=/^\\begin\{(equation\*?)\}([\s\S]*?)\\end\{\1\}/.exec(s)
  if(env)return {type:'equation',raw:env[0],tex:env[2],block:true,numbered:env[1]==='equation'}
  const m=/^\$\$([\s\S]+?)\$\$/.exec(s)||/^\$((?:\\.|[^$\n\\])+?)\$/.exec(s)
  if(m)return {type:'equation',raw:m[0],tex:m[1],block:s.startsWith('$$')}
 },renderer(t){
  const tex=t.tex.replace(/\\eqref\{([\w:.-]+)\}/g,(_,key)=>'\\text{('+(references.get(key)?.number??'?')+')}')
  const body=richAtom({tag:'math',tex,block:t.block},math(tex,t.block),esc,editing,true)
  return t.anchor?'<span id="'+t.anchor+'">'+body+'</span>':body
 }},
 {name:'inset',level:'block',start:s=>s.search(/^:::/m),tokenizer(s){
  const m=/^:::(definition|proof|intuition|theorem)(?:\[([^\]\n]+)\])? *\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(s)
  if(m)return {type:'inset',raw:m[0],kind:m[1],title:m[2],tokens:this.lexer.blockTokens(m[3])}
 },renderer(t){return '<aside class="inset"><b>'+t.kind+'</b> '+esc(t.title)+this.parser.parse(t.tokens)+'</aside>'}},
 {name:'demo',level:'block',start:s=>s.search(/^<(ValueIterationDemo|DenoiseDemo)/m),tokenizer(s){
  const m=/^<(ValueIterationDemo|DenoiseDemo)(?: gamma=\{(0(?:\.\d+)?|1(?:\.0+)?)\})? *\/> *(?:\n|$)/.exec(s)
  if(m)return {type:'demo',raw:m[0],kind:m[1],gamma:m[2]||'1'}
 },renderer:t=>richAtom({tag:'demo',kind:t.kind,gamma:+t.gamma},'<div class="lab" data-kind="'+t.kind+'" data-gamma="'+t.gamma+'"></div>',esc,editing)}
 ]})
 // Let the editor map source positions with the same lexer as the preview.
 // No positions or editor metadata are added to the generated HTML.
 if(onBlocks)md.use({hooks:{processAllTokens(tokens){onBlocks(tokens);return tokens}}})
 let html=md.parse(source.replaceAll('\r\n','\n'))
 if(!editing)html=html.replaceAll('<table>','<div class="scroll"><table>').replaceAll('</table>','</table></div>')
 return {html,toc}
}
