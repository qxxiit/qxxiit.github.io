import {chartHTML,chartSpecValid} from './charts.mjs'
import {demoIssue,qxDemoKinds} from './demo.mjs'

// A document is data, never an HTML fragment. This module is shared by the
// Mac editor, the Pages compiler, and the offline password-protected reader.
export const richFonts=['Apple SD Gothic Neo','AppleMyungjo','Malgun Gothic','Noto Sans KR','Noto Serif KR','Nanum Gothic','Nanum Myeongjo','Arial','Helvetica Neue','Georgia','Times New Roman','Menlo','Courier New','sans-serif','serif','monospace','system-ui']
const richTags=new Set('p div h1 h2 h3 h4 h5 h6 blockquote pre code aside figure figcaption a ol ul li hr br table thead tbody tfoot tr th td caption b strong em i u s sub sup del span mark small img math demo chart'.split(' '))
const richBlock=/^(?:p|div|h[1-6]|li|tr|td|th|caption|blockquote|pre|aside|figure|figcaption|hr|br|demo|chart|img)$/
const richPhrasing=/^(?:p|h[1-6]|span|strong|em|b|i|u|s|a|del|mark|small|code|sub|sup)$/
const richColor=/^(?:#[0-9a-f]{3,4}|#[0-9a-f]{6}(?:[0-9a-f]{2})?|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)|transparent|black|white)$/i
const richPixels=(s,min,max)=>/^\d{1,3}(?:\.\d{1,3})?px$/.test(s)&&parseFloat(s)>=min&&parseFloat(s)<=max
const richStyles={
 fontFamily:v=>richFonts.includes(v),
 fontSize:v=>richPixels(v,8,96),
 fontWeight:v=>/^(?:normal|bold|[1-9]00)$/.test(v),
 fontStyle:v=>/^(?:normal|italic|oblique)$/.test(v),
 textDecoration:v=>/^(?:none|underline|line-through|underline line-through|line-through underline)$/.test(v),
 textAlign:v=>/^(?:left|center|right|justify|start|end)$/.test(v),
 color:v=>richColor.test(v),
 backgroundColor:v=>richColor.test(v),
 lineHeight:v=>v==='normal'||(/^\d(?:\.\d{1,3})?$/.test(v)&&+v>=.8&&+v<=4)||richPixels(v,8,192),
 marginLeft:v=>richPixels(v,0,320),
 whiteSpace:v=>/^(?:normal|pre-wrap|pre|pre-line|break-spaces)$/.test(v),
 verticalAlign:v=>/^(?:baseline|sub|super|middle|top|bottom)$/.test(v)
}
const richRemote=/^https?:\/\/[^\s"'<>\\]+$/i
const richAttachment=/^attachment:[a-f0-9]{12}$/
const richLocal=/^\.\/media\/p\d+-\d+\.webp$/
const richData=/^data:image\/(?:png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/
const richHref=v=>typeof v==='string'&&(richRemote.test(v)||/^(?:mailto:|#|\.?\/(?!\/)|[a-z0-9][a-z0-9-]*\.html(?=[?#]|$))[^\s"'<>\\]*$/i.test(v))
const richError=()=>{throw Error('원고의 문단, 서식 또는 첨부 파일을 확인하세요.')}
export function validateRich(body){
 let doc=body
 if(typeof body==='string'){
  try{doc=JSON.parse(body)}catch{richError()}
 }
 if(doc?.v!==1||!Array.isArray(doc.children))richError()
 let count=0
 function check(node,depth){
  if(depth>80||++count>150000)richError()
  if(typeof node==='string')return
  if(!node||!richTags.has(node.tag))richError()
  if(node.style!==undefined&&(!node.style||typeof node.style!=='object'||Array.isArray(node.style)))richError()
  if(node.children!==undefined&&!Array.isArray(node.children))richError()
  switch(node.tag){
   case 'img':
    if(typeof node.src!=='string'||!(richData.test(node.src)||richLocal.test(node.src)||richAttachment.test(node.src)||richRemote.test(node.src)))richError()
    if(node.alt!==undefined&&typeof node.alt!=='string')richError()
    if(node.width!=null&&(!Number.isFinite(node.width)||node.width<1||node.width>100))richError()
    break
   case 'demo':
    if(qxDemoKinds.includes(node.kind)){
     const issue=demoIssue(node)
     if(issue)throw Error(issue)
     break
    }
    if(!['DenoiseDemo','ValueIterationDemo','FunctionDemo'].includes(node.kind))richError()
    if(node.kind==='FunctionDemo'){
     if(!['sine','quadratic','linear','gaussian'].includes(node.fn??'sine'))richError()
     for(const [value,min,max] of [[node.amplitude??1,.1,5],[node.offset??0,-3,3],[node.shift??0,-4,4]]){
      if(!Number.isFinite(value)||value<min||value>max)richError()
     }
    }
    if(node.gamma!==undefined&&!((typeof node.gamma==='string'&&/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(node.gamma))||
     (Number.isFinite(node.gamma)&&node.gamma>=0&&node.gamma<=1)))richError()
    if(node.caption!=null&&(typeof node.caption!=='string'||node.caption.length>500))richError()
    break
   case 'math':
    if(node.parts!==undefined){
     if(!Array.isArray(node.parts)||node.parts.length>32)richError()
     for(const part of node.parts){
      if(!part||typeof part.type!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,60}$/.test(part.type)||!Array.isArray(part.values)||part.values.length>12||
         part.values.some(v=>typeof v!=='string'||v.length>2048))richError()
     }
    }
    if(typeof node.tex!=='string'||node.tex.length>50000||node.block!=null&&typeof node.block!=='boolean')richError()
    break
   case 'chart':
    if(!chartSpecValid(node))richError()
    break
  }
  if(node.children)for(const child of node.children)check(child,depth+1)
 }
 for(const node of doc.children)check(node,1)
 return doc
}
export function richWords(node){
 if(typeof node==='string')return node
 let body
 switch(node.tag){
  case 'math':body=node.tex;break
  case 'img':body=node.alt||'';break
  case 'demo':
   if(node.kind==='QuizDemo')body=[node.caption,node.question,...node.choices].join(' ')
   else if(node.kind==='StepsDemo')body=[node.caption,...node.steps.flatMap(s=>[s.title,s.body])].join(' ')
   else if(node.kind==='PlotDemo')body=[node.caption,'y =',node.expression].join(' ')
   else if(node.kind==='CompareDemo')body=[node.caption,...node.curves.flatMap(c=>[c.name,c.expression]),...node.params.map(p=>p.label)].join(' ')
   else body=node.caption||(node.kind==='DenoiseDemo'?'Denoiser':node.kind==='FunctionDemo'?'함수 그래프':'Value Iteration')
   break
  case 'chart':body=[node.title,...node.labels,...node.series.map(s=>s.name)].join(' ');break
  default:body=(node.children||[]).map(richWords).join('')
 }
 return richBlock.test(node.tag)?'\n'+body+'\n':body
}
function richNormalize(text){
 return text.replace(/data:image\/[^)\s]+/gi,' ').replace(/attachment:[a-f0-9]{12}/g,' ').replace(/\s+/g,' ').normalize('NFC').trim()
}
export function richText(body){return richNormalize(validateRich(body).children.map(richWords).join(''))}

export function richContrast(bg){
 // Give an otherwise uncolored highlight a legible foreground in both themes.

 if(richColor.test(bg)){
  const rgb=/^#[\da-f]{6}$/i.test(bg)?bg.slice(1).match(/../g).map(x=>parseInt(x,16)):
   /^rgb\(/.test(bg)?bg.match(/\d+/g).map(Number):null
  if(rgb){
   const [r,g,b]=rgb.map(n=>n<=10?n/3294.6:((n/255+.055)/1.055)**2.4)
   return .2126*r+.7152*g+.0722*b>.179?'#161616':'#fff'
  }
 }
}
function richStyle(node,editing){
 const css=[]
 for(const [k,x] of Object.entries(node.style||{})){
  if(!Object.hasOwn(richStyles,k)||!['number','string'].includes(typeof x))continue
  let value=String(x).trim()
  if(k==='fontFamily'){
   value=value.split(',')[0].trim().replace(/^(['"])(.*)\1$/,'$2')
   if(value==='Apple Myungjo')value='AppleMyungjo'
  }
  if(!richStyles[k](value))continue
  if(k==='fontFamily'&&!editing){
   if(['AppleMyungjo','Noto Serif KR','Nanum Myeongjo','Georgia','Times New Roman'].includes(value))value+=',serif'
   if(['Menlo','Courier New'].includes(value))value+=',monospace'
  }
  if(k==='marginLeft'&&!editing)value='min('+value+', 32%)'
  css.push(k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+':'+value)
 }
 if(!node.style?.color&&node.style?.backgroundColor){
  const ink=richContrast(String(node.style.backgroundColor))
  if(ink)css.push('color:'+ink)
 }
 if(node.tag==='img'){
  if(node.width!=null)css.push('width:'+Number(node.width)+'%')
  css.push('max-width:100%','height:auto')
 }
 return css.join(';')
}
// Serialize only the editable object. Generated KaTeX, SVG and demo controls
// are rebuilt after each open and never written back into the document.
export function richAtom(node,html,esc,editing,inParagraph=false){
 if(!editing)return html
 const inline=node.tag==='math'&&!node.block,tag=inline||inParagraph?'span':'div'
 return '<'+tag+(inParagraph&&!inline?' style="display:block"':'')+' class="qx-atom qx-'+node.tag+'" data-qx-node="'+esc(JSON.stringify(node))+'" contenteditable="false">'+html+'</'+tag+'>'
}
export function renderRich(body,locked,editing,esc,math){
 const doc=validateRich(body),toc=[],anchors=new Set()
 let next=1
 // Retain anchors imported from a Markdown manuscript when an author
 // inserts a new heading above them, including previously shared links.
 function reserve(n){
  if(typeof n==='string')return
  if(typeof n.id==='string'&&/^s[1-9][0-9]{0,5}$/.test(n.id))next=Math.max(next,+n.id.slice(1)+1)
  for(const c of n.children||[])reserve(c)
 }
 reserve(doc)
 function renderNode(node,inParagraph=false){
  if(typeof node==='string')return esc(node)
  const {tag}=node
  let attrs='',style=richStyle(node,editing)
  if(style)attrs+=' style="'+esc(style)+'"'
  if(tag==='img'){
   if(!locked&&!editing&&richAttachment.test(node.src))return esc(node.alt)
   if(editing&&node.width!=null)attrs+=' data-width="'+Number(node.width)+'"'
   return '<img loading="lazy" alt="'+esc(node.alt)+'" '+(locked||editing?'data-private':'src')+'="'+esc(node.src)+'"'+attrs+'>'
  }
  if(tag==='math')return richAtom(node,math(node.tex,!!node.block),esc,editing,inParagraph)
  if(tag==='chart')return richAtom(node,chartHTML(node),esc,editing)
  if(tag==='demo'){
   const config=node.kind==='FunctionDemo'?' data-fn="'+(node.fn??'sine')+'" data-amplitude="'+(node.amplitude??1)+'" data-offset="'+(node.offset??0)+'" data-shift="'+(node.shift??0)+'"':''
   const attrs=qxDemoKinds.includes(node.kind)?' data-spec="'+esc(JSON.stringify(node))+'"':' data-gamma="'+(node.gamma??1)+'"'+config
   let html='<div class="lab" data-kind="'+node.kind+'"'+attrs+'></div>'
   if(node.caption)html='<figure>'+html+'<figcaption>'+esc(node.caption)+'</figcaption></figure>'
   return richAtom(node,html,esc,editing)
  }
  if(tag==='br'||tag==='hr')return '<'+tag+attrs+'>'
  let id=typeof node.id==='string'&&/^(?:s|eq-)[1-9][0-9]{0,5}$/.test(node.id)&&!anchors.has(node.id)?node.id:''
  if(/^h[1-6]$/.test(tag)){
   const text=richNormalize(richWords(node))
   if(text){id||='s'+next++;toc.push({depth:+tag[1],text,id})}
  }
  if(id){anchors.add(id);attrs+=' id="'+id+'"'}
  if(tag==='pre'&&node.language&&typeof node.language==='string')attrs+=' data-language="'+esc(node.language.slice(0,70))+'"'
  if(tag==='a'&&richHref(node.href))attrs+=' href="'+esc(node.href)+'" rel="noopener noreferrer"'
  if(tag==='th'||tag==='td'){
   for(const key of ['colspan','rowspan']){
    const n=Number(node[key])
    if(Number.isInteger(n)&&n>1&&n<=1000)attrs+=' '+key+'="'+n+'"'
   }
  }
  if(tag==='ol'&&Number.isSafeInteger(node.start))attrs+=' start="'+node.start+'"'
  const cls=node.className||node.class
  if(['callout','callout-label','term','inset','kw','str','comment'].includes(cls))attrs+=' class="'+cls+'"'
  if(tag==='blockquote'&&['idea','warning','definition','note'].includes(node.tone))attrs+=' data-tone="'+node.tone+'"'
  // A display equation can be a child of a Markdown paragraph. A div
  // there would split the paragraph (and its link target) on each reopen.
  const inside=(node.children||[]).map(child=>renderNode(child,richPhrasing.test(tag))).join('')
  if(tag==='pre'&&!editing&&node.children?.length===1&&node.children[0]?.tag==='code'){
   return '<pre'+attrs+'><small>'+esc(typeof node.language==='string'?node.language:'code')+'</small><button class="copy">복사</button>'+inside+'</pre>'
  }
  const html='<'+tag+attrs+'>'+inside+'</'+tag+'>'
  return tag==='table'&&!editing?'<div class="scroll">'+html+'</div>':html
 }
 const html=doc.children.map(node=>renderNode(node)).join('')
 return {html:editing?html:'<div class="rich-body" style="white-space:pre-wrap;overflow-wrap:anywhere;word-break:normal;tab-size:4">'+html+'</div>',toc}
}
