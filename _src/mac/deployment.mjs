import {createHash} from 'node:crypto'
import {slugOk} from '../build.mjs'

const origin='https://qxxiit.github.io/'
const digest=value=>createHash('sha256').update(value).digest('hex')
const lockedID=/^(?:[ps](?:\d{2}|[a-f0-9]{24})|n[a-f0-9]{24})$/
const hashOK=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)

// Only parse our own generated format. Never execute the search script.
function catalogRows(bytes){
 const source=Buffer.from(bytes).toString().trim(),prefix='window.catalog='
 if(!source.startsWith(prefix)||!source.endsWith(';'))throw Error('catalog')
 const rows=JSON.parse(source.slice(prefix.length,-1))
 if(!Array.isArray(rows))throw Error('catalog')
 const hashes=new Map()
 for(const row of rows){
  if(!row?.slug)continue
  if(!slugOk(row.slug)||row.url!==row.slug+'.html'||hashes.has(row.slug))throw Error('catalog')
  // Extra labels supplied by the Playground layout are not manuscript edits.
  const {aliases,altSummary,...post}=row
  hashes.set(row.slug,digest(JSON.stringify(post)))
 }
 return hashes
}

function articleHash(bytes,slug){
 const source=Buffer.from(bytes).toString()
 const title=source.indexOf('<title>'),icon=source.indexOf('<link rel="icon"')
 const start=source.indexOf('<div class="reading"><article')
 const end=source.lastIndexOf('</aside></div></main>')
 if(title<0||icon<title||start<icon||end<start)return null
 const meta=source.slice(title,icon)
 if(!meta.includes('<link rel="canonical" href="'+origin+slug+'.html">')||
    !meta.includes('<meta property="og:type" content="article">'))return null
 // The header and footer contain global asset revisions, including search.js
 // and catalog.js which are rewritten after unrelated posts are published.
 // Keep the post, ordered reading links and TOC, omitting incoming mentions.
 const main=source.slice(start,end)
 const split=main.lastIndexOf('</article><aside')
 if(split<0)return null
 const related=main.lastIndexOf('<section class="articleConnections"')
 if(related<0)return digest(meta+main)
 const path=main.slice(related,split).match(/<div class="readingPath">([\s\S]*?)<\/div>/)?.[1]||''
 const links=Array.from(path.matchAll(/href="([^"]+)"[^>]*><small>([^<]+)<\/small>/g),m=>[m[1],m[2]])
 return digest(meta+main.slice(0,related)+(links.length?JSON.stringify(links):'')+main.slice(split))
}

// Store these two hashes locally. Nothing needs to be added to the blog.
export function publicProof(htmlBytes,catalogBytes,slug){
 if(!slugOk(slug))return null
 try{
  const article=articleHash(htmlBytes,slug),catalog=catalogRows(catalogBytes).get(slug)
  return article&&catalog?{article,catalog}:null
 }catch{return null}
}

async function download(path,fetchFn,signal){
 const url=origin+path
 let res
 try{
  res=await fetchFn(url,{cache:'no-store',redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',signal})
 }catch{throw Error('offline')}
 const limit=64*1024*1024
 if(res.status!==200||res.redirected||(res.url&&res.url!==url)||Number(res.headers.get('content-length'))>limit){
  res.body?.cancel().catch(()=>{})
  throw Error(res.status===404?'waiting':'error')
 }
 const chunks=[]
 let size=0
 try{
  for await(const chunk of res.body){
   size+=chunk.length
   if(size>limit)break
   chunks.push(chunk)
  }
 }catch{throw Error('offline')}
 if(size>limit)throw Error('error')
 return Buffer.concat(chunks,size)
}

// A cache is scoped to one sweep. Concurrent tabs may share the catalogue
// or the lock index, never an old response from a previous round of checks.
export async function probeDeployment({slug,proof,id,version},{fetch:fetchFn=globalThis.fetch,cache=new Map(),timeoutMs=10000}={}){
 const controller=new AbortController()
 const read=path=>download(path,fetchFn,controller.signal)
 function shared(path,parse){
  if(!cache.has(path))cache.set(path,read(path).then(parse))
  return cache.get(path)
 }
 async function check(){
  if(id!=null){
   if(slug||typeof id!=='string'||!lockedID.test(id)||typeof version!=='string'||!/^[a-f0-9]{40}$/.test(version))return 'error'
   const ids=await shared('protected-index.json',bytes=>{
    const list=JSON.parse(bytes.toString())
    if(!Array.isArray(list)||list.some(k=>typeof k!=='string'||(k!=='owner'&&!lockedID.test(k))))throw Error('index')
    return new Set(list)
   })
   // Only fetch a published opaque ID after the public index contains it.
   if(!ids.has(id))return 'waiting'
   const bytes=await read('sealed/'+id+'.bin')
   const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')
   return blob===version?'match':'waiting'
  }
  if(!slugOk(slug)||!hashOK(proof?.article)||!hashOK(proof?.catalog))return 'error'
  const rows=await shared('catalog.js',catalogRows)
  if(rows.get(slug)!==proof.catalog)return 'waiting'
  return articleHash(await read(slug+'.html'),slug)===proof.article?'match':'waiting'
 }
 let timer
 const deadline=new Promise(resolve=>{
  timer=setTimeout(()=>{controller.abort();resolve('offline')},timeoutMs)
 })
 try{return await Promise.race([check(),deadline])}
 catch(e){return ['waiting','offline'].includes(e.message)?e.message:'error'}
 finally{clearTimeout(timer)}
}
