import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {build,postIdentity} from '../build.mjs'
import {probeDeployment,publicProof} from './deployment.mjs'

function mockPages(files){
 const calls=[]
 const fetch=async(url,options)=>{
  const path=url.slice('https://qxxiit.github.io/'.length)
  calls.push({url,options,path})
  const data=files[path]
  if(data instanceof Error)throw data
  if(typeof data==='number'||!data)return new Response(null,{status:data||404})
  return new Response(data)
 }
 return {fetch,calls}
}

// Exercise the real generator with only two synthetic manuscripts.
function site(t){
 const cwd=process.cwd(),root=fs.mkdtempSync(join(os.tmpdir(),'qx-verification-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const dir=join(root,'_src')
 fs.mkdirSync(dir)
 for(const name of ['assets','vendor','render.mjs','locked-fragment.html'])fs.cpSync(name,join(dir,name),{recursive:true})
 fs.writeFileSync(join(dir,'home.json'),JSON.stringify({motto:'Example',bio:'About',cv:'CV',pin:'',limit:5,cover:0,activity:true}))
 const post=(title,body,extra)=>'---\n'+JSON.stringify({title,date:'2026-11-01',...extra})+'\n---\n'+body
 return (body,extra={},other='Another article')=>{
  const posts=new Map([['demo',post('Example',body,{summary:'Summary',...extra})],['other',post('Related',other)]])
  try{process.chdir(dir);build(false,posts)}
  finally{process.chdir(cwd)}
  return Object.fromEntries(['demo.html','other.html','catalog.js'].map(file=>[file,fs.readFileSync(join(dir,'dist',file))]))
 }
}

test('A real article and its public search row must both match before confirming Pages',async t=>{
 const generate=site(t),current=generate('Latest sample')
 const proof=publicProof(current['demo.html'],current['catalog.js'],'demo')
 assert.match(proof.article,/^[0-9a-f]{64}$/)
 assert.match(proof.catalog,/^[0-9a-f]{64}$/)
 assert.deepEqual(Object.keys(proof),['article','catalog'])
 assert.equal(publicProof(current['demo.html'],current['catalog.js'],'other'),null)
 const target={slug:'demo',proof}
 const check=pages=>probeDeployment(target,mockPages(pages))
 assert.equal(await check(current),'match')
 const stale=generate('Oldest sample')
 assert.equal(await check({...current,'demo.html':stale['demo.html']}),'waiting')
 const changed=generate('Latest sample',{summary:'New summary'})
 assert.equal(await check({...current,'demo.html':changed['demo.html']}),'waiting')
 assert.equal(await check({...current,'catalog.js':changed['catalog.js']}),'waiting')
 const incoming=generate('Latest sample',{},'See [['+postIdentity({slug:'demo'})+']].')
 assert.notDeepEqual(current['demo.html'],incoming['demo.html'])
 assert.equal(await check(incoming),'match','unrelated publication changed cache hashes and incoming links')
 const order=generate('Latest sample',{readNext:{id:postIdentity({slug:'other'})}})
 assert.equal(await check(order),'waiting')
 for(const [path,code,expected] of [['demo.html',404,'waiting'],['catalog.js',503,'error'],['demo.html',302,'error'],
   ['catalog.js',Error('network'),'offline'],['demo.html',Error('network'),'offline'],['catalog.js','broken script','error']]){
  assert.equal(await check({...current,[path]:code}),expected)
 }
 const pages=mockPages(current),cache=new Map()
 const other={slug:'other',proof:publicProof(current['other.html'],current['catalog.js'],'other')}
 assert.deepEqual(await Promise.all([target,other].map(p=>probeDeployment(p,{...pages,cache}))),['match','match'])
 assert.equal(pages.calls.filter(c=>c.path==='catalog.js').length,1)
 for(const {url,options} of pages.calls){
  assert.match(url,/^https:\/\/qxxiit\.github\.io\/(?:catalog\.js|(?:demo|other)\.html)$/)
  assert.equal(options.redirect,'manual')
  assert.equal(options.cache,'no-store')
  assert.equal(options.credentials,'omit')
  assert.equal(options.referrerPolicy,'no-referrer')
 }
})

test('An encrypted post requires index membership and the exact deployed ciphertext; no local identifier is requested',async()=>{
 const id='s'+'a'.repeat(24),path='sealed/'+id+'.bin',bytes=Buffer.from([1,2,0,255])
 const version=createHash('sha1').update('blob 4\0').update(bytes).digest('hex')
 const target={id,version,key:'local-only',title:'local post'}
 const files={[path]:bytes,'protected-index.json':JSON.stringify(['owner',id])}
 const pages=mockPages(files)
 assert.equal(await probeDeployment(target,pages),'match')
 assert.deepEqual(pages.calls.map(row=>row.url),['https://qxxiit.github.io/protected-index.json','https://qxxiit.github.io/'+path])
 const missing=mockPages({...files,'protected-index.json':'[]'})
 assert.equal(await probeDeployment(target,missing),'waiting')
 assert.equal(missing.calls.length,1)
 assert.equal(await probeDeployment(target,mockPages({...files,[path]:Buffer.from('stale')})),'waiting')
 assert.equal(await probeDeployment(target,mockPages({...files,[path]:404})),'waiting')
 assert.equal(await probeDeployment(target,mockPages({...files,[path]:Error('disconnected')})),'offline')
})

test('Invalid, absent or timed-out proofs cannot confirm a publication',async()=>{
 const pages=mockPages({})
 for(const item of [{slug:'demo'},{slug:'../demo',proof:{}},{id:'owner'},{id:'s01',version:'bad'},
  {id:'../../private',version:'b'.repeat(40)},{slug:'public',id:'p42',version:'b'.repeat(40)}]){
  assert.equal(await probeDeployment(item,pages),'error')
 }
 assert.equal(pages.calls.length,0)
 assert.equal(await probeDeployment({id:'p42',version:'b'.repeat(40)},{fetch:()=>new Promise(()=>{}),timeoutMs:10}),'offline')
})
