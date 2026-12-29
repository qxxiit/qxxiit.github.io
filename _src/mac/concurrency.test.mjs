import assert from 'node:assert/strict'
import {execFileSync,fork} from 'node:child_process'
import {once} from 'node:events'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {setTimeout as sleep} from 'node:timers/promises'
import {desk} from './engine.mjs'

// Each window gets an independent desk, process and event loop. Only the
// temporary manuscript folder and the local bare repository are shared.
if(process.send&&process.argv[2]==='fixture-window'){
 const handle=desk(()=>{},join(process.cwd(),'../../remote.git'))
 process.on('message',async cmd=>{
  try{process.send({value:await handle(cmd)})}
  catch(err){process.send({error:err.message})}
 })
}else test('Publishing one private document does not block another window or revive a withdrawn draft',{timeout:24000},async t=>{
 const base=fs.mkdtempSync(join(tmpdir(),'qx-windows-'))
 const repo=join(base,'repo'),src=join(repo,'_src'),remote=join(base,'remote.git')
 const env={PATH:'/usr/bin:/bin',HOME:base,TMPDIR:base,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'}
 const git=(...args)=>execFileSync('/usr/bin/git',['-c','user.name=Fixture','-c','user.email=test@example.invalid',...args],
  {cwd:repo,env,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:4000}).trim()
 const windows=[]
 const release=join(remote,'release')
 t.after(async()=>{
  if(fs.existsSync(remote))fs.writeFileSync(release,'')
  await Promise.all(windows.map(async child=>{
   if(!child.connected)return
   const done=once(child,'exit')
   child.disconnect()
   await done
  }))
  fs.rmSync(base,{recursive:true,force:true})
 })
 function openWindow(){
  const child=fork(new URL(import.meta.url),['fixture-window'],{cwd:src,env,execArgv:[]})
  windows.push(child)
  return async cmd=>{
   const reply=once(child,'message',{signal:AbortSignal.timeout(14000)})
   child.send(cmd)
   const [{value,error}]=await reply
   if(error)throw Error(error)
   return value
  }
 }
 fs.mkdirSync(join(src,'posts'),{recursive:true})
 fs.mkdirSync(join(repo,'assets'))
 fs.copyFileSync(new URL('../assets/decrypt.mjs',import.meta.url),join(repo,'assets/decrypt.mjs'))
 fs.writeFileSync(join(repo,'protected-index.json'),'[]')
 git('init','-b','master')
 git('add','assets/decrypt.mjs','protected-index.json')
 git('commit','-m','Empty test blog')
 git('clone','--bare',repo,remote)
 const tree=()=>git('--git-dir',remote,'rev-parse','master^{tree}')
 const initial=tree()
 // Pause the first real push before Git updates the ref. Fail closed if the
 // test process exits without releasing the hook.
 fs.mkdirSync(join(remote,'hooks'),{recursive:true})
 fs.writeFileSync(join(remote,'hooks/pre-receive'),`#!/bin/sh
set -e
touch receiving
i=0
while [ ! -f release ]; do
 i=$((i+1))
 [ "$i" -lt 160 ] || exit 1
 sleep 0.05
done
`,{mode:0o700})
 const first=openWindow(),second=openWindow()
 const create=async (send,title)=>{
  const doc=await send({action:'new',format:'text'})
  assert.equal(doc.visibility,'private')
  const input={...doc,title,body:title+' body'}
  return {...input,...await send({action:'save',input})}
 }
 const [a,b]=await Promise.all([create(first,'First'),create(second,'Second')])
 const pass=crypto.randomUUID()
 const publishing=first({action:'publish',key:a.key,rev:a.rev,pass,confirm:pass})
 const early=publishing.then(()=>assert.fail('Publish finished before the receive hook was released'))
 let published
 try{
  const deadline=Date.now()+9000
  do{
   assert.ok(Date.now()<deadline,'Receive hook did not start')
   await Promise.race([early,sleep(40)])
  }while(!fs.existsSync(join(remote,'receiving')))
  const saved=await second({action:'save',input:{...b,body:'Second window autosave'}})
  assert.equal(saved.rev,b.rev+1)
  await assert.rejects(second({action:'save',input:a}),/다른 창/)
  assert.equal(tree(),initial)
 }finally{
  fs.writeFileSync(release,'')
  published=await publishing
 }
 assert.equal(published.liveVisibility,'private')
 assert.notEqual(tree(),initial)
 assert.equal((await first({action:'open',key:b.key})).body,'Second window autosave')
 const stale=await second({action:'open',key:a.key})
 const removed=await first({action:'trash',key:a.key,rev:published.rev,expectedVersion:published.version,confirm:true})
 assert.ok(removed.withdrawn)
 await assert.rejects(second({action:'save',input:{...stale,body:'Stale autosave'}}),/휴지통/)
 const {items,trash}=await second({action:'list'})
 assert.deepEqual(items.map(p=>p.key),[b.key])
 assert.deepEqual(trash.map(p=>p.key),[a.key])
 assert.equal(tree(),initial)
 await first({action:'restoreTrash',key:a.key,rev:removed.rev})
 const restored=await second({action:'open',key:a.key})
 assert.equal(restored.body,a.body)
 assert.equal(restored.live,false)
})
