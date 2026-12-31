import {validateRich} from '../assets/rich.mjs'
import {parsePostHref,postLinkToken} from '../assets/post-links.mjs'

// Copy authored nodes, never the WebView's generated HTML (KaTeX, SVG,
// form values or the current display title of an internal link).
export function markdownCopy(source,images={}){
 const doc=validateRich(source),notes=new Set()
 const headingIds=new Map()
 let sequence=0
 function reserve(node){
  if(/^h[1-6]$/.test(node.tag)){
   const name='s'+(++sequence)
   if(node.id)headingIds.set('#'+node.id,'#'+name)
  }
  node.children?.forEach(reserve)
 }
 doc.children.forEach(reserve)
 function escape(text){
  return text.replace(/([\\*_`~$\[\]<>])/g,'\\$1').replace(/&(?=[#a-zA-Z0-9]+;)/g,'\\&')
   .replace(/^( {0,3})(#{1,6}(?=\s|$)|[-+](?=\s)|-{3,}(?=\s*$)|:(?=::))/gm,'$1\\$2')
   .replace(/^( {0,3}\d{1,9})([.)])(?=\s)/gm,'$1\\$2')
 }
 const plain=n=>typeof n==='string'?n:n.tag==='br'?'\n':(n.children||[]).map(plain).join('')
 const ticks=(text,min)=>'`'.repeat((text.match(/`+/g)||[]).reduce((n,v)=>Math.max(n,v.length+1),min))
 function fence(text,lang){
  const mark=ticks(text,3)
  return mark+lang+'\n'+text+'\n'+mark
 }
 function styled(node,text){
  const style=node.style||{}
  const decorate=(s,mark)=>s.replace(/^(\s*)([\s\S]*?\S)(\s*)$/,(_,a,b,c)=>a+mark+b+mark+c)
  if(['strong','b'].includes(node.tag)||style.fontWeight==='bold'||+style.fontWeight>=600)text=decorate(text,'**')
  if(['i','em'].includes(node.tag)||style.fontStyle==='italic')text=decorate(text,'*')
  if(['s','del'].includes(node.tag)||String(style.textDecoration).includes('line-through'))text=decorate(text,'~~')
  return text
 }
 function inline(node){
  if(typeof node==='string')return escape(node)
  const children=node.children||[]
  if(Object.keys(node.style||{}).some(k=>!['fontWeight','fontStyle','textDecoration'].includes(k))||
     String(node.style?.textDecoration).includes('underline')||/^(u|mark|sub|sup|small)$/.test(node.tag))notes.add('style')
  switch(node.tag){
   case 'br':return '  \n'
   case 'math':{
    const mark=node.block?'$$':'$'
    if(!node.tex.trim()||node.tex.includes('$$')||!node.block&&node.tex.includes('\n'))notes.add('formula')
    return mark+node.tex+mark
   }
   case 'img':{
    let src=node.src
    if(node.width)notes.add('style')
    if(src.startsWith('./media/')){
     // The new private copy has a different key and cannot borrow the old
     // local photo map. Materialize only images used by this document.
     const data=Object.hasOwn(images,src)&&images[src]
     if(!data||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('원본 사진을 찾을 수 없어요. 다시 첨부하세요.')
     src='data:image/webp;base64,'+data
    }
    if(src.startsWith('attachment:'))throw Error('이미지 파일을 다시 첨부하세요. 다른 원고의 이미지일 수 있어요.')
    if(/^https?:/.test(src))notes.add('remote')
    const alt=(node.alt||'').replace(/[\r\n]+/g,' ').replace(/([\\\[\]])/g,'\\$1')
    return '!['+alt+']('+(/[()]/.test(src)?'<'+src+'>':src)+')'
   }
   case 'code':{
    const s=plain(node),mark=ticks(s,1)
    const pad=/^`|`$|^ .* $/.test(s)?' ':''
    return mark+pad+s+pad+mark
   }
   case 'a':{
    const ref=parsePostHref(node.href)
    if(ref)return postLinkToken(ref)
    const label=children.map(inline).join(''),href=headingIds.get(node.href)||node.href
    if(typeof href!=='string'||!/^(?:https?:\/\/|mailto:|#|\.?\/(?!\/)|[a-z0-9][a-z0-9-]*\.html(?=[?#]|$))/i.test(href)||/["'<>\\\s]/.test(href)){
     notes.add('link');return label
    }
    return '['+label+'](<'+href+'>)'
   }
   case 'span':{
    if(/^eq-\d+$/.test(node.id)&&children.length===1&&children[0].tag==='math'){
     const tex=children[0].tex
     return '$$'+tex+'\\label{'+node.id+'}$$'
    }
    break
   }
   case 'table':case 'pre':case 'ol':case 'ul':case 'blockquote':case 'chart':case 'demo':return '\n\n'+block(node)+'\n\n'
  }
  return styled(node,children.map(inline).join(''))
 }
 function table(node){
  const rows=[],alignments=[]
  let caption=''
  function row(n){
   if(n.tag==='caption'){caption=inline(n);notes.add('style')}
   else if(n.tag==='tr'){
    const cells=[]
    for(const cell of n.children||[]){
     if(!['th','td'].includes(cell.tag))continue
     if(!rows.length)alignments[cells.length]=cell.style?.textAlign
     if(cell.colspan>1||cell.rowspan>1||(rows.length===0&&cell.tag!=='th'))notes.add('table')
     const text=blocks(cell.children||[]).replace(/ *\n+/g,'↵').replace(/\|/g,'\\|')
     cells.push(text)
     for(let c=1;c<Math.min(Number(cell.colspan),64);c++)cells.push('')
    }
    if(cells.length)rows.push(cells)
   }else n.children?.forEach(row)
  }
  row(node)
  if(!rows.length){notes.add('table');return caption}
  const columns=rows.reduce((n,r)=>Math.max(n,r.length),0)
  rows.splice(1,0,Array.from({length:columns},(_,i)=>({left:':---',center:':---:',right:'---:'}[alignments[i]]||'---')))
  return (caption?caption+'\n\n':'')+rows.map(r=>'| '+r.concat(Array(columns-r.length).fill('')).join(' | ')+' |').join('\n')
 }
 function block(n){
  const children=n.children||[]
  if(n.style&&Object.keys(n.style).length)notes.add('style')
  switch(n.tag){
   case 'hr':return '---'
   case 'chart':case 'demo':
    notes.add('widget')
    return fence(JSON.stringify(n),'qx-widget')
   case 'table':return table(n)
   case 'pre':{
    const lang=typeof n.language==='string'&&/^[\w+.#-]{1,70}$/.test(n.language)&&n.language!=='qx-widget'?n.language:''
    return fence(plain(n),lang)
   }
   case 'ol':case 'ul':{
    let number=Number.isInteger(n.start)&&n.start>=0?n.start:1
    return children.filter(c=>c.tag==='li').map(li=>{
     const mark=n.tag==='ol'?(number++)+'. ':'- '
     return mark+blocks(li.children||[]).replace(/^([☐☑])(?= )/,m=>m==='☑'?'[x]':'[ ]').replace(/\n(?=.)/g,'\n'+' '.repeat(mark.length))
    }).join('\n')
   }
   case 'blockquote':{
    const label=children[0]?.className==='callout-label'?'['+plain(children[0])+'] ':''
    return (label+blocks(label?children.slice(1):children)).split('\n').map(line=>'> '+line).join('\n')
   }
   case 'aside':{
    const kind=children[0]?.tag==='b'?plain(children[0]):''
    if(n.className==='inset'&&/^(definition|proof|intuition|theorem)$/.test(kind)){
     const title=typeof children[1]==='string'?children[1].trim():''
     return ':::'+kind+(title?'['+title+']':'')+'\n'+blocks(children.slice(typeof children[1]==='string'?2:1))+'\n:::'
    }
    notes.add('style');return blocks(children)
   }
   default:{
    const text=styled(n,blocks(children))
    if(/^h[1-6]$/.test(n.tag))return '#'.repeat(+n.tag[1])+' '+text.replace(/ *\n+/g,' ')
    return text
   }
  }
 }
 function blocks(nodes){
  const chunks=[]
  let line=''
  const flush=()=>{if(line.trim())chunks.push(line.replace(/(?:  \n)+$/,''));line=''}
  for(const n of nodes){
   if(/^(p|div|h[1-6]|blockquote|ol|ul|table|pre|hr|figure|figcaption|aside|demo|chart)$/.test(n.tag)){
    flush()
    const chunk=block(n)
    if(chunk.trim())chunks.push(chunk)
   }else line+=inline(n)
  }
  flush()
  return chunks.join('\n\n')
 }
 const body=blocks(doc.children)
 if(new TextEncoder().encode(body).length>24000000)throw Error('본문이 24MB를 넘었습니다. 이미지를 줄여 주세요.')
 return {body,notes:[...notes]}
}
