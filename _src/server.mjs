import http from 'node:http'
import fs from 'node:fs'
import {build} from './build.mjs'
import {list,content,save,push,canPush} from './storage.mjs'
import {editor} from './standalone.mjs'
const address='127.0.0.1:4271'
build(true)
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',avif:'image/avif',woff2:'font/woff2'}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Referrer-Policy','no-referrer')
 const fail=(code,s)=>{res.statusCode=code;res.end(s)}
 if(req.headers.host!==address)return fail(403,'Host')
 const url=new URL(req.url,'http://'+address)
 const name=url.pathname.slice(1)||'index.html'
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
 if(req.method!=='GET'||!/^((vendor\/fonts|vendor|assets)\/)?[a-zA-Z0-9_.-]+$/.test(name)||name.includes('..'))return fail(404,'Not found')
 const type=types[name.split('.').pop()]
 if(!type)return fail(404,'Not found')
 res.setHeader('Content-Type',type+(type.startsWith('text/')?'; charset=utf-8':''))
 if(name==='editor.html')return res.end(editor(true))
 if(!fs.existsSync('dist/'+name))return fail(404,'Not found')
 res.end(fs.readFileSync('dist/'+name))
}).listen(4271,'127.0.0.1',()=>console.log('http://'+address+'/editor.html'))
