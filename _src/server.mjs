import http from 'node:http'
import fs from 'node:fs'
import {build} from './build.mjs'
import {list,content,save,push,canPush} from './storage.mjs'
import {editor} from './standalone.mjs'
import {storeFor} from './access-store.mjs'
const protectedPosts=storeFor()
const address='127.0.0.1:4271'
build(true)
const types={xml:'application/xml',txt:'text/plain',webp:'image/webp',bin:'application/octet-stream',mjs:'text/javascript',html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',avif:'image/avif',woff2:'font/woff2'}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Referrer-Policy','no-referrer')
 const fail=(code,s)=>{res.statusCode=code;res.end(s)}
 if(req.headers.host!==address)return fail(403,'Host')
 const url=new URL(req.url,'http://'+address)
 const name=url.pathname.slice(1)||'index.html'
 if(req.method==='GET'&&['passwords.html','passwords.js'].includes(name)){
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none'")
  res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8')
  return res.end(fs.readFileSync(name))
 }
 if(req.method==='GET'&&name==='protected-index.json'){
  res.setHeader('Content-Type','application/json')
  const published=JSON.parse(fs.readFileSync('dist/protected-index.json','utf8'))
  return res.end(JSON.stringify([...new Set([...published,...protectedPosts.prepared()])]))
 }
 if(name==='passwords-api'||name.startsWith('prepare/')){
  if(req.method!=='POST'||req.headers.origin!=='http://'+address)return fail(403,'Origin')
  const read=name==='passwords-api'
  if(req.headers['content-type']!==(read?'application/json':'application/octet-stream'))return fail(415,'Content type')
  const parts=[];let size=0
  for await(const part of req){size+=part.length;if(size>(read?1024:24000000))return fail(413,'Size');parts.push(part)}
  const bytes=Buffer.concat(parts)
  try{
   if(read){
    const {action,id}=JSON.parse(bytes.toString('utf8'))
    res.setHeader('Content-Type','application/json')
    if(action==='list')return res.end(JSON.stringify(protectedPosts.list()))
    if(action==='get')return res.end(JSON.stringify(protectedPosts.prepare(id)))
    return fail(400,'Action')
   }
   protectedPosts.save(name.slice(8),bytes,req.headers['x-previous'])
   return res.end('Saved')
  }catch{return fail(409,'Check local source or refresh the page')}
 }
 if(req.method==='GET'&&/^sealed\/(owner|[ps](?:\d{2}|[a-f0-9]{24})|n[a-f0-9]{24})\.bin$/.test(name)){
  const bytes=protectedPosts.localBytes(name.slice(7,-4))
  if(bytes){res.setHeader('Content-Type','application/octet-stream');return res.end(bytes)}
 }
 if(name==='api'){
 if(req.method!=='POST'||req.headers.origin!=='http://'+address||req.headers['content-type']!=='application/json')return fail(403,'Origin')
 let body=''
 req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>25000000)return fail(413,'글 용량 제한 25MB')}
 try{
 const {action,p}=JSON.parse(body)
 let data={}
 if(action==='list')data={rows:list(),push:canPush()}
 else if(action==='get')data=content(p.slug)
 else if(action==='draft'||action==='publish')data=save(p,action==='publish')
 else if(action==='push')push(p.slug)
 else return fail(400,'Action')
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify(data))
 }catch(err){fail(400,err.message)}
 return
 }
 if(req.method!=='GET'||!/^((vendor\/fonts|vendor|assets|sealed|media)\/)?[a-zA-Z0-9_.-]+$/.test(name)||name.includes('..'))return fail(404,'Not found')
 const type=types[name.split('.').pop()]
 if(!type)return fail(404,'Not found')
 res.setHeader('Content-Type',type+(type.startsWith('text/')?'; charset=utf-8':''))
 if(name==='editor.html')return res.end(editor(true))
 if(!fs.existsSync('dist/'+name))return fail(404,'Not found')
 res.end(fs.readFileSync('dist/'+name))
}).listen(4271,'127.0.0.1',()=>console.log('http://'+address+'/editor.html'))
