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
const fixtureWindow=process.send&&process.argv[2]==='fixture-window'
if(fixtureWindow){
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

if(!fixtureWindow)test('Tab order, ownership and public-only restore survive 1,000 switches and a failed quit',t=>{
 const base=fs.mkdtempSync(join(tmpdir(),'qx-tab-test-'))
 t.after(()=>fs.rmSync(base,{recursive:true,force:true}))
 fs.copyFileSync(new URL('WindowSessions.swift',import.meta.url),join(base,'WindowSessions.swift'))
 fs.writeFileSync(join(base,'main.swift'),String.raw`
import Foundation

func check(_ ok: Bool, line: Int = #line) {
    if !ok { print("Tab session check failed at line \(line)"); exit(1) }
}

let file = URL(fileURLWithPath:"session.json")
if CommandLine.arguments.last == "reopen" {
    let windows = try JSONDecoder().decode([RestoredWindow].self,from:Data(contentsOf:file))
    check(windows.count == 2)
    check(windows[0].library && windows[0].keys == ["a-one","a-two"])
    check(windows[0].selected == 1)
    check(!windows[1].library && windows[1].keys == ["a-three"] && windows[1].selected == 0)
    exit(0)
}

let ids = (0..<10).map { _ in UUID() }
var tabs = TabOrder()
var owners = DocumentSessions()
check(tabs.next(1) == nil)
for (i,id) in ids.enumerated() {
    tabs.add(id,select:false)
    let key = "a-post-\(i)"
    check(owners.claim(key,for:id))
    check(!owners.claim(key,for:UUID()))
    check(owners.activate(key,for:id))
}
check(tabs.ids == ids && tabs.selected == ids[0])
check(tabs.next(-1) == ids[9] && tabs.next(21) == ids[1])

// Hold one publication open while cycling tabs and saving an unrelated key.
let queue = RequestQueues()
let started = DispatchSemaphore(value:0), release = DispatchSemaphore(value:0)
let saved = DispatchSemaphore(value:0)
let publishing = queue.submit(["a-post-0"],publish:true) {
    started.signal()
    _ = release.wait(timeout:.now()+10)
}
check(started.wait(timeout:.now()+5) == .success)
for i in 1...1000 {
    tabs.select(tabs.next(1)!)
    check(tabs.selected == ids[i % 10])
}
queue.submit(["a-post-1"],publish:false) { saved.signal() }
check(saved.wait(timeout:.now()+5) == .success && !publishing.isFinished)
release.signal()
publishing.waitUntilFinished()
check(owners.owner(of:"a-post-0") == ids[0])

tabs.add(ids[2])
tabs.move(ids[2],to:8)
check(tabs.ids.count == 10 && tabs.ids[8] == ids[2] && tabs.selected == ids[2])
tabs.move(ids[2],to:0)
tabs.select(UUID())
check(tabs.selected == ids[2] && tabs.ids.first == ids[2])
var quit = QuitGroup(tabs.ids)
check(!quit.receive(from:ids[5],saved:false))
check(!quit.receive(from:ids[5],saved:true))
for id in ids where id != ids[5] {
    check(quit.receive(from:id,saved:id != ids[6]) == (id == ids.last))
}
check(quit.failure == ids[5] && tabs.ids.count == 10)
tabs.select(quit.failure!)
tabs.remove(ids[2])
check(tabs.selected == ids[5])
tabs.remove(ids[5])
check(tabs.selected == ids[6])
for id in tabs.ids { tabs.remove(id) }
check(tabs.selected == nil && tabs.ids.isEmpty)

let rows: [(String?,Bool)] = [(nil,false),("a-one",false),("a-secret",true),
    ("a-two",false),("a-one",false),("a-secret",false),(" ",false)]
check(RestoredWindow(tabs:rows,selectedIndex:4,library:false)?.selected == 0)
check(RestoredWindow(tabs:[(nil,false),("a-secret",true),(" ",false)],selectedIndex:0,library:true) == nil)
let main = RestoredWindow(tabs:rows,selectedIndex:2,library:true)!
let second = RestoredWindow(tabs:[("a-three",false),("a-secret",true)],selectedIndex:1,library:false)!
let data = try JSONEncoder().encode([main,second])
check(!String(decoding:data,as:UTF8.self).contains("a-secret"))
try data.write(to:file,options:.atomic)
`)
 const options={cwd:base,encoding:'utf8',timeout:60000}
 try{
  const cache=join(tmpdir(),'qx-swift-mod-cache')
  execFileSync('swiftc',['-swift-version','5','-module-cache-path',cache,'WindowSessions.swift','main.swift','-o','sessions'],options)
 }catch(error){
  if(error.code==='ENOENT')return t.skip('Swift compiler unavailable')
  throw error
 }
 const run=mode=>execFileSync(join(base,'sessions'),[mode],options)
 run('save')
 run('reopen')
})
