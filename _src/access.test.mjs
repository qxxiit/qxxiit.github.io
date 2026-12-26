import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {encrypt,decrypt} from './assets/decrypt.mjs'
import {storeFor,draftId} from './access-store.mjs'
import {save} from './storage.mjs'

test('Set, verify and replace individual passwords without publishing sources',async()=>{
 const home=process.cwd(),dir=mkdtempSync(join(tmpdir(),'qxxiit-lock-'))
 const json=(name,obj)=>writeFileSync(name,JSON.stringify(obj))
 try{
  process.chdir(dir)
  for(const path of ['source/converted','source/secret-images','posts'])mkdirSync(path,{recursive:true})
  json('source/visibility.json',{private:[10,11],protected:[12]})
  for(const i of [10,11,12])json('source/converted/'+i+'.json',{title:'원고 '+i,body:'테스트 자료 '+i,date:'2026-01-01',images:i===10?1:0})
  writeFileSync('source/secret-images/p10-01.webp','image bytes')
  const store=storeFor('source')
  assert.deepEqual(store.prepared(),[])
  assert.throws(()=>store.prepare('../source'))
  assert.throws(()=>store.save('p99',Buffer.alloc(80),'new'))
  assert.equal(store.prepare('owner').posts.length,2)
  assert.equal(store.prepare('p01').posts[0].title,'원고 12')
  assert.ok(store.prepare('s01').posts[0].images['./media/p10-01.webp'])
  const {posts,version}=store.prepare('s01')
  const pass=crypto.randomUUID(),next=crypto.randomUUID()
  const locked=await encrypt('s01',posts,pass)
  await assert.rejects(encrypt('s01',posts,' '))
  store.save('s01',locked,version)
  const bytes=store.localBytes('s01')
  assert.ok(!bytes.includes('테스트 자료')&&!bytes.includes(pass))
  assert.deepEqual(await decrypt('s01',bytes,pass),posts)
  await assert.rejects(decrypt('s02',bytes,pass))
  await assert.rejects(decrypt('s01',bytes,next))
  const changed=Uint8Array.from(bytes);changed[changed.length-1]^=1
  await assert.rejects(decrypt('s01',changed,pass))
  const replacement=await encrypt('s01',posts,next)
  assert.throws(()=>store.save('s01',replacement,version))
  store.save('s01',replacement,store.prepare('s01').version)
  assert.deepEqual(await decrypt('s01',store.localBytes('s01'),next),posts)
  await assert.rejects(decrypt('s01',store.localBytes('s01'),pass))
  assert.deepEqual(store.prepared(),['s01'])
  const draft={slug:'sample',body:'미발행',title:'초안',subject:'',date:'2026-01-01',tag:'',summary:''}
  save(draft)
  const id=draftId(draft.slug)
  assert.equal(store.list().find(p=>p.slug===draft.slug).id,id)
  store.save(id,await encrypt(id,store.prepare(id).posts,next),'new')
  assert.throws(()=>save(draft,true),/비밀번호/)
  assert.ok(!existsSync('posts/sample.md'))
  assert.ok(!existsSync('sealed'))
 }finally{process.chdir(home);rmSync(dir,{recursive:true,force:true})}
})
