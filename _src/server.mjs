import http from 'node:http'
import fs from 'node:fs'
import {build} from './build.mjs'
import {list,content,save,push,canPush} from './storage.mjs'
import {editor} from './standalone.mjs'
const address='127.0.0.1:4271'
build(true)
const types={webp:'image/webp',bin:'application/octet-stream',mjs:'text/javascript',html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',avif:'image/avif',woff2:'font/woff2'}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('Referrer-Policy','no-referrer')
 const fail=(code,s)=>{res.statusCode=code;res.end(s)}
 if(req.headers.host!==address)return fail(403,'Host')
 const url=new URL(req.url,'http://'+address)
 const name=url.pathname.slice(1)||'index.html'
 if(/^save-locked\/(owner|p(?:0[1-9]|1[0-9]|2[0-4]))$/.test(name)){
  if(req.method!=='POST'||req.headers.origin!=='http://'+address||req.headers['content-type']!=='application/octet-stream')return fail(403,'Origin')
  const file=name.split('/')[1]+'.bin'
  const parts=[];let n=0
  for await(const part of req){n+=part.length;if(n>12000000)return fail(413,'Size');parts.push(part)}
  const data=Buffer.concat(parts)
  const path='../vault/'+file
  if(n<45||!fs.existsSync(path)||!data.subarray(0,16).equals(fs.readFileSync(path).subarray(0,16)))return fail(409,'Conflict')
  fs.writeFileSync(path+'.tmp',data,{mode:0o600});fs.renameSync(path+'.tmp',path);fs.copyFileSync(path,'dist/vault/'+file)
  return res.end('Saved')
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
 if(req.method!=='GET'||!/^((vendor\/fonts|vendor|assets|vault|media)\/)?[a-zA-Z0-9_.-]+$/.test(name)||name.includes('..'))return fail(404,'Not found')
 const type=types[name.split('.').pop()]
 if(!type)return fail(404,'Not found')
 res.setHeader('Content-Type',type+(type.startsWith('text/')?'; charset=utf-8':''))
 if(name==='editor.html')return res.end(editor(true))
 if(!fs.existsSync('dist/'+name))return fail(404,'Not found')
 res.end(fs.readFileSync('dist/'+name))
}).listen(4271,'127.0.0.1',()=>console.log('http://'+address+'/editor.html'))
