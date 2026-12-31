import {Marked} from '../vendor/marked.mjs'
import {richText} from '../assets/rich.mjs'
import {markdownWidgetText,searchAlgorithmStar} from '../render.mjs'
import {migratedSource} from './writing.mjs'

// The local library indexes visible words, including headings and alternative
// text. Neither attachments, link destinations nor formatting are search hits.
let libraryMarkdown
function manuscriptWords(node){
 if(node.type==='html')return ' '
 if(node.type==='table')return [node.header,...node.rows].flat().map(manuscriptWords).join(' ')
 if(node.type==='br'||node.type==='space'||node.type==='hr')return ' '
 const items=node.items||node.tokens
 const text=items?items.map(manuscriptWords).join(''):node.text||''
 return /^(?:heading|paragraph|list_item|code|blockquote)$/.test(node.type)?' '+text+' ':text
}
export function libraryText(post){
 let text=post.body||''
 try{
  if(post.format==='rich')text=richText(text)
  else if(post.format!=='text'||migratedSource(post)){
   libraryMarkdown??=new Marked({gfm:true,extensions:[searchAlgorithmStar]})
   text=libraryMarkdown.lexer(markdownWidgetText(text)).map(manuscriptWords).join(' ')
  }else text=text.replace(/!\[([^\]\n]*)\]\([^)]+\)/g,' $1 ')
 }catch{return ''} // An unfinished document must not break other results.
 return text.replace(/data:image\/[^)\s]+|attachment:[a-f0-9]{12}|\[\[w[a-f0-9]{24}(?:#s\d+)?\]\]/gi,' ')
  .replace(/\s+/g,' ').trim().normalize('NFC')
}
export function libraryIndexable(p){
 return !p.secret&&p.visibility==='public'&&(!p.live||p.liveVisibility==='public')&&!p.requiresExposureConsent
}
export function libraryRecord(text){
 return {text,lower:text.toLowerCase()}
}
export function libraryMatch(record,words){
 if(!record||!words.length||!words.every(word=>record.lower.includes(word)))return null
 const term=words[0],at=record.lower.indexOf(term)
 // Preserve original casing and avoid cutting a surrogate pair at either edge.
 const left=Array.from(record.text.slice(Math.max(0,at-30),at)).slice(-14).join('')
 const tail=record.text.slice(at+term.length)
 const right=Array.from(tail.slice(0,96)).slice(0,46).join('')
 return {term:record.text.slice(at,at+term.length),before:(at>left.length?'…':'')+left,after:right+(right.length<tail.length?'…':'')}
}

// Fetch only missing, eligible revisions when a search starts. A second term
// can immediately reuse the same request. Never store this cache on disk.
export function createLibrarySearch(fetchRows,repaint,failed){
 const saved=new Map()
 let pending,active
 function search(rows,owner,revision,readCurrent){
  const allowed=new Map(rows.filter(libraryIndexable).map(row=>[row.key,row.rev||0]))
  for(const [key,item] of saved)if(allowed.get(key)!==item.rev)saved.delete(key)
  if(active?.owner!==owner||active?.revision!==revision)active=null
  const keys=[...allowed.keys()].filter(key=>!saved.has(key)&&key!==owner?.key)
  if(!pending&&keys.length){
   const ticket=pending={}
   fetchRows(keys).then(items=>{
    if(pending!==ticket)return
    pending=null
    for(const item of items){
     if(allowed.get(item.key)===item.rev)saved.set(item.key,{rev:item.rev,...libraryRecord(item.text)})
    }
    // A key may have been deleted or locked in a different window.
    for(const key of keys)if(!saved.has(key))saved.set(key,{rev:allowed.get(key),...libraryRecord('')})
    repaint()
   }).catch(error=>{
    if(pending!==ticket)return
    pending=null
    failed(error)
   })
  }
  return (row,words)=>{
   if(row.key!==owner?.key)return libraryMatch(saved.get(row.key),words)
   if(!active){
    let text=''
    try{text=libraryText(readCurrent())}catch{}
    active={owner,revision,...libraryRecord(text)}
   }
   return libraryMatch(active,words)
  }
 }
 return {search,get loading(){return !!pending},invalidate(key){
  pending=null
  if(key)saved.delete(key)
  else saved.clear()
  active=null
 },clearActive(){active=null}}
}
