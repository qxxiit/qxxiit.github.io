import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {desk} from './engine.mjs'
import {createLibrarySearch,libraryIndexable,libraryText,libraryMatch,libraryRecord} from './library-search.js'

test('Search covers headings, tables, captions and formulae without indexing markup, links or attachments',()=>{
 const rich={format:'rich',body:JSON.stringify({v:1,children:[
  {tag:'h2',children:['확산 '.normalize('NFD'),{tag:'em',children:['MODEL']}]},
  {tag:'p',children:['둘 사이 ',{tag:'math',tex:'x_0',block:false}]},
  {tag:'img',alt:'가우시안 노이즈',src:'attachment:abcdef012345'}]})}
 assert.equal(libraryText(rich),'확산 MODEL 둘 사이 x_0 가우시안 노이즈')
 const body=[
  '## UCS와 A*는 다르다. A*의 특징','',
  '| 이름 | 설명 |','| --- | --- |','| [사례](https://example.org/sensitive) | **최단**거리 |',
  '','![설명](./media/p1-0.webp)','[[w'+'a'.repeat(24)+'#s2]]','',
  '~~~qx-widget','{"tag":"demo","kind":"QuizDemo","question":"동점","choices":["가","나"],"answer":1}','~~~'
 ].join('\n')
 assert.equal(libraryText({body,format:'markdown'}),'UCS와 A*는 다르다. A*의 특징 이름 설명 사례 최단거리 설명 동점 가 나')
 assert.equal(libraryText({body:'### raw\n![그림](data:image/webp;base64,QUJD)',format:'text'}),'### raw 그림')
 assert.equal(libraryText({body:'{',format:'rich'}),'')
 const record=libraryRecord(libraryText(rich))
 assert.deepEqual(libraryMatch(record,['model','사이']),{before:'확산 ',term:'MODEL',after:' 둘 사이 x_0 가우시안 노이즈'})
 assert.equal(libraryMatch(record,['model','마지막']),null)
})
test('A changed query shares one read, the live manuscript is cached per edit and stale responses cannot repopulate the index',async()=>{
 const requests=[],turn=()=>new Promise(resolve=>setImmediate(resolve))
 let calls=0,paint=0
 const rows=['a','b','c'].map((key,i)=>({key,rev:1,visibility:i===1?'public':'private',secret:i!==1}))
 const index=createLibrarySearch(keys=>new Promise(resolve=>requests.push({keys,resolve})),()=>paint++,assert.fail)
 const read=()=>({format:'text',body:'한글'.repeat(50000)+' end '+(++calls)})
 const first=index.search(rows,rows[0],1,read)
 assert.equal(first(rows[0],['end']).after,' 1')
 assert.equal(index.search(rows,rows[0],1,read)(rows[0],['한글']).term,'한글')
 assert.equal(calls,1)
 assert.equal(index.search(rows,rows[0],2,read)(rows[0],['end']).after,' 2')
 assert.equal(requests.length,1)
 assert.deepEqual(requests[0].keys,['b'])
 assert.equal(index.loading,true)
 index.invalidate('b')
 requests[0].resolve([{key:'b',rev:1,text:'old'}]);await turn()
 assert.equal(paint,0)
 assert.equal(index.search(rows,rows[0],2,read)(rows[1],['old']),null)
 requests[1].resolve([{key:'b',rev:1,text:'new'}]);await turn()
 assert.equal(paint,1)
 assert.equal(index.search(rows,rows[0],2,read)(rows[1],['new']).term,'new')
 assert.equal(requests.length,2)
 rows[1].secret=true;rows[1].visibility='protected'
 assert.equal(index.search(rows,null,3,read)(rows[1],['new']),null)
 assert.equal(index.search(rows,null,3,read)(rows[0],['end']),null)
 assert.equal(requests.length,2)
})
test('Local search excludes hidden drafts, pending lock changes, trash and unknown IDs, even if requested directly',async()=>{
 const cwd=process.cwd(),root=fs.mkdtempSync(join(tmpdir(),'qx-library-search-'))
 try{
  const src=join(root,'repo','_src')
  fs.mkdirSync(join(src,'posts'),{recursive:true})
  process.chdir(src)
  const send=desk()
  const records=[
   {visibility:'public',secret:false,live:true,liveVisibility:'public'},
   {visibility:'public',secret:false},
   {visibility:'private',secret:true,live:true,liveVisibility:'public'},
   {visibility:'protected',secret:true},
   {visibility:'public',secret:false,live:true,liveVisibility:'private',liveId:'s'+'a'.repeat(24)},
   {visibility:'public',secret:false,requiresExposureConsent:true},
   {visibility:'public',secret:false}
  ].map((p,i)=>({...p,key:'n'+String(i).repeat(24),title:'Sample',body:'## Section '+i,rev:3,format:'markdown',draft:true}))
  for(const p of records)fs.writeFileSync('.private/studio/drafts/'+p.key+'.json',JSON.stringify(p))
  fs.writeFileSync('.private/studio/trash/'+records[6].key+'.json',JSON.stringify({key:records[6].key,deletedAt:1,rev:3}))
  const keys=records.map(p=>p.key)
  const map=await send({action:'postMap'})
  assert.deepEqual(map.map(row=>row.key).sort(),keys.slice(0,2))
  assert.ok(!JSON.stringify(map).includes('Section 2'))
  const search=keys=>send({action:'libraryIndex',keys})
  assert.equal(libraryIndexable(records[4]),false)
  assert.deepEqual(await search(keys),records.slice(0,2).map((p,i)=>({key:p.key,rev:3,text:'Section '+i})))
  assert.deepEqual(await search([keys[1]]),[{key:keys[1],rev:3,text:'Section 1'}])
  assert.deepEqual(await search(['n'+'d'.repeat(24)]),[])
  await assert.rejects(search(['../outside']))
  assert.equal(JSON.stringify(await send({action:'list'})).includes('Section '),false)
  assert.deepEqual(fs.readdirSync('posts'),[])
  assert.deepEqual(fs.readdirSync('.private/studio').sort(),['drafts','trash'])
 }finally{process.chdir(cwd);fs.rmSync(root,{recursive:true,force:true})}
})

test('One truncated draft is reported by filename, kept intact and never silently used for publication',async t=>{
 const cwd=process.cwd(),root=fs.mkdtempSync(join(tmpdir(),'qx-draft-recovery-'))
 t.after(()=>{process.chdir(cwd);fs.rmSync(root,{recursive:true,force:true})})
 const src=join(root,'repo','_src')
 fs.mkdirSync(join(src,'posts'),{recursive:true})
 process.chdir(src)
 const send=desk(()=>{},join(root,'unused.git'))
 const good=await send({action:'new'}),bad=await send({action:'new'})
 const path='.private/studio/drafts/'+bad.key+'.json',original=fs.readFileSync(path)
 const input={...good,visibility:'public',secret:false,body:'Surviving note',title:'Good'}
 const {rev}=await send({action:'save',input})
 for(const bytes of ['{"title":"NEVER PRINT THIS"', 'null', JSON.stringify({...bad,body:[],title:'NEVER PRINT THIS'})]){
  fs.writeFileSync(path,bytes)
  const result=await send({action:'list'})
  assert.deepEqual(result.items.map(p=>p.key),[good.key])
  assert.deepEqual(result.skipped,[bad.key+'.json'])
  assert.doesNotMatch(JSON.stringify(result),/NEVER PRINT THIS/)
  assert.equal((await send({action:'open',key:good.key})).body,input.body)
  assert.deepEqual((await send({action:'linkIndex'})).map(row=>row.key),[good.key])
  await assert.rejects(send({action:'publish',key:good.key,rev,confirmExposure:true}),/초안 파일/)
  await assert.rejects(send({action:'open',key:bad.key}),/초안 파일/)
  await assert.rejects(send({action:'save',input:bad}),/초안 파일/)
  assert.equal(fs.readFileSync(path,'utf8'),bytes)
 }
 await send({action:'save',input:{...input,rev,title:'Still editable'}})
 fs.writeFileSync(path,original)
 const fixed=await send({action:'list'})
 assert.deepEqual(fixed.skipped,[])
 assert.equal(fixed.items.length,2)
})
