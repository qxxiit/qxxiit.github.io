import {richWords} from '../assets/rich.mjs'
import {publicationText} from './publication-state.js'
import {migratedSource,titleIdea} from './writing.mjs'

// Use the very same canonical values as the sidebar's publication status.
// Return only a bounded, plain-text review to the requesting WebView.
function fields(doc){
 const [title,format,body,date,subject,tag,summary,visibility,slug,options,reading]=JSON.parse(publicationText(doc))
 return {title,visibility,slug,date,subject,tag,summary,...options,...reading,format,body}
}
function clean(s){
 return s.replace(/data:(?:image\/|application\/pdf)[^)\s]+|attachment:[a-f0-9]{12}/gi,'[▧]')
  .replace(/\[\[w[a-f0-9]{24}(?:#s\d+)?\]\]/g,'[↗]')
}
function prose({format,body}){
 const images=[]
 if(format!=='rich'||!body){
  for(const hit of body.matchAll(/!\[[^\]\n]*\]\(([^)\s]+)\)/g))images.push(hit[1])
  return {text:clean(body),images}
 }
 const doc=JSON.parse(body)
 function collect(node){
  if(node.tag==='img')images.push(node.src)
  node.children?.forEach(collect)
 }
 collect(doc)
 const text=clean(doc.children.map(n=>richWords(n).replace(/^\n|\n$/g,'')).join('\n'))
 return {text,images}
}
function bodyChanges(before,after){
 const a=prose(before),b=prose(after),result=samples(a.text,b.text)
 if(a.images.length!==b.images.length||a.images.some((src,i)=>src!==b.images[i])){
  result.images=[a.images.length,b.images.length]
 }
 return result
}
function firstDifference(a,b){
 let i=0
 while(i<a.length&&a.charCodeAt(i)===b.charCodeAt(i))i++
 return i
}
function clip(s,at=0){
 const start=Math.max(0,Math.min(s.length-140,at-50)),end=Math.min(s.length,start+140)
 // Keep snippets around the edit, without splitting UTF-16 surrogate pairs.
 return (start?'…':'')+s.slice(start,end).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g,'')+(end<s.length?'…':'')
}
function pair(a,b){
 const i=firstDifference(a,b)
 return [clip(a,i),clip(b,i)]
}
// This is a preview. Avoid a quadratic full diff or unbounded line arrays
// for long notes. Align short insertions/deletions with the next common line.
function samples(a,b){
 if(a===b)return {nonText:true}
 if(a.length+b.length>1000000)return {samples:[pair(a,b)],excerpt:true}
 const before=a.split('\n',50001),after=b.split('\n',50001)
 if(before.length>50000||after.length>50000)return {samples:[pair(a,b)],excerpt:true}
 const samples=[]
 let i=0,j=0,excerpt=false
 while(i<before.length||j<after.length){
  if(before[i]===after[j]){i++;j++;continue}
  if(samples.length===4){excerpt=true;break}
  const left=before[i],right=after[j]
  if(left===undefined||left===after[j+1]){
   samples.push([null,clip(right)]);j++
  }else if(right===undefined||right===before[i+1]){
   samples.push([clip(left),null]);i++
  }else{
   samples.push(pair(left,right));i++;j++
  }
 }
 return {samples,excerpt}
}
export function publicationReview(previous,p){
 if(!p.live)return {kind:'first'}
 if(!previous)return {kind:'unavailable'}
 const before=fields(previous),after=fields(p)
 if(!after.title.trim())after.title=titleIdea(p.body,p.format||'markdown')
 if(migratedSource(p))after.format='markdown'
 const changes=[]
 for(const field of Object.keys(after)){
  if(field==='body')continue
  const a=before[field],b=after[field]
  if(JSON.stringify(a)===JSON.stringify(b))continue
  // Reading links are local objects. Do not send destination IDs or
  // cached titles into the comparison, including during scope changes.
  let values=[a,b]
  if(field==='readBefore'||field==='readNext')values=[!!a,!!b]
  else if(typeof a==='string'&&typeof b==='string')values=pair(clean(a),clean(b))
  changes.push({field,values})
 }
 const body=before.body===after.body?null:bodyChanges(before,after)
 if(!changes.length&&!body)return {kind:'same'}
 return {kind:'changes',changes,body}
}
