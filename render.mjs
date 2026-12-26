import {Marked} from './vendor/marked.mjs'
import katex from './vendor/katex.mjs'
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const math=(source,displayMode)=>katex.renderToString(source,{displayMode,throwOnError:false,trust:false,maxSize:20,maxExpand:600})
const safe=(s,image=false)=> /^(https?:\/\/|\.?\/(?!\/)|#)/i.test(s)||(!image&&/^mailto:/i.test(s))||(image&&/^data:image\/(png|jpeg|webp|gif|avif);base64,[\w+/=]+$/i.test(s))
function paint(s){
 return s.split(/(#[^\n]*|\/\/[^\n]*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:class|let|return|if|else|def|import|from|function|const|int|for|in|while|True|False|None|async|await|break|continue|auto|void|double)\b|\b\d+\.?\d*\b)/g).map((x,i)=>i%2?'<span class="'+(/^(#|\/\/)/.test(x)?'comment':/^['"]/.test(x)?'str':'kw')+'">'+esc(x)+'</span>':esc(x)).join('')
}
export function render(source,locked=false){
 let toc=[]
 const md=new Marked({gfm:true,renderer:{
  html({text}){return esc(text)},
  link({href,tokens}){return safe(href)?'<a href="'+esc(href)+'" rel="noopener">'+this.parser.parseInline(tokens)+'</a>':this.parser.parseInline(tokens)},
  image({href,text}){if(locked)return '<img loading="lazy" alt="'+esc(text)+'" data-private="'+esc(href)+'">';return safe(href,true)?'<img loading="lazy" alt="'+esc(text)+'" src="'+esc(href)+'">':esc(text)},
  heading({depth,text,tokens}){let id='s'+(toc.length+1);toc.push({depth,text,id});return '<h'+depth+' id="'+id+'">'+this.parser.parseInline(tokens)+'</h'+depth+'>'},
  code({lang,text}){return '<pre><small>'+esc(lang||'code')+'</small><button class="copy">복사</button><code>'+paint(text)+'</code></pre>'}
 },extensions:[
 {name:'equation',level:'inline',start:s=>s.indexOf('$'),tokenizer(s){
  if(/^\$[.,;}]/.test(s))return
  const m=/^\$\$([\s\S]+?)\$\$/.exec(s)||/^\$((?:\\.|[^$\n\\])+?)\$/.exec(s)
  if(m)return {type:'equation',raw:m[0],tex:m[1],block:s.startsWith('$$')}
 },renderer:t=>math(t.tex,t.block)},
 {name:'inset',level:'block',start:s=>s.search(/^:::/m),tokenizer(s){
  const m=/^:::(definition|proof|intuition|theorem)(?:\[([^\]\n]+)\])? *\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(s)
  if(m)return {type:'inset',raw:m[0],kind:m[1],title:m[2],tokens:this.lexer.blockTokens(m[3])}
 },renderer(t){return '<aside class="inset"><b>'+t.kind+'</b> '+esc(t.title)+this.parser.parse(t.tokens)+'</aside>'}},
 {name:'demo',level:'block',start:s=>s.search(/^<(ValueIterationDemo|DenoiseDemo)/m),tokenizer(s){
  const m=/^<(ValueIterationDemo|DenoiseDemo)(?: gamma=\{(0(?:\.\d+)?|1(?:\.0+)?)\})? *\/> *(?:\n|$)/.exec(s)
  if(m)return {type:'demo',raw:m[0],kind:m[1],gamma:m[2]||'1'}
 },renderer:t=>'<div class="lab" data-kind="'+t.kind+'" data-gamma="'+t.gamma+'"></div>'}
 ]})
 const html=md.parse(source.replaceAll('\r\n','\n')).replaceAll('<table>','<div class="scroll"><table>').replaceAll('</table>','</table></div>')
 return {html,toc}
}
