import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {desk} from './engine.mjs'
import {publicationReview} from './publication-review.mjs'
import {studyDraft} from './study.js'

const post={title:'Note',visibility:'public',slug:'old',live:true,format:'markdown',body:'Text',date:'2026-12-31'}

test('Review distinguishes new, missing and identical releases from field edits',()=>{
 assert.equal(publicationReview(null,{...post,live:false}).kind,'first')
 assert.equal(publicationReview(null,post).kind,'unavailable')
 assert.equal(publicationReview(post,{...post,rev:120,updated:2,keywords:[]}).kind,'same')
 const target={id:'w'+'d'.repeat(24)}
 const next={...post,title:'비공개',summary:'안녕',date:'2026-12-30',visibility:'private',slug:'never-send',
  keywords:['hello'],series:'Lecture',part:2,showToc:false,showHits:false,subject:'Math',tag:'Notes',readBefore:target,readNext:target}
 const review=publicationReview(post,next)
 assert.equal(review.body,null)
 const fields=Object.fromEntries(review.changes.map(c=>[c.field,c.values]))
 assert.deepEqual(fields.title,['Note','비공개'])
 assert.deepEqual(fields.visibility,['public','private'])
 assert.deepEqual(fields.slug,['old',''])
 assert.equal(review.changes.length,14)
 assert.doesNotMatch(JSON.stringify(review),/never-send|w[d]{24}/)
})

test('Excerpt stays near an edit in a long note, tracks line insertion and never emits image data',()=>{
 const prefix='🍀'.repeat(50001)
 const before={...post,body:prefix+'OLD\nstable\nend'}
 const after={...post,body:prefix+'NEW\nstable\n![test](data:image/png;base64,aW1hZ2U=)\nend'}
 const review=publicationReview(before,after)
 assert.equal(review.body.samples.length,2)
 assert.match(review.body.samples[0][0],/OLD$/)
 assert.match(review.body.samples[0][1],/NEW$/)
 assert.equal(review.body.samples[1][0],null)
 assert.doesNotMatch(JSON.stringify(review),/data:image|aW1hZ2U=|\\ud[89ab][a-f0-9]{2}/i)
 assert.ok(JSON.stringify(review).length<600)
 const many=publicationReview({...post,body:'a\n'.repeat(99)},post)
 assert.equal(many.body.samples.length,4)
 assert.equal(many.body.excerpt,true)
})

test('Rich previews distinguish changed formulas, text and non-text edits',()=>{
 const rich=(tex,tag)=>({...post,format:'rich',body:JSON.stringify({v:1,children:[{tag,children:['Term ',{tag:'math',tex}]}]})})
 const first=rich('\\alpha','p')
 assert.deepEqual(publicationReview(first,rich('\\beta','p')).body.samples,[['Term \\alpha','Term \\beta']])
 assert.equal(publicationReview(first,rich('\\alpha','h2')).body.nonText,true)
})

test('Imported note pages and local attachments reveal changes without transferring source bytes',()=>{
 const draft=(text,payload,keep=true)=>({...post,...studyDraft('Fixture.pdf',[{
  number:1,text,image:'data:image/jpeg;base64,'+payload,alt:'필기 이미지',keep
 }])})
 const original=draft('first','AAAA'.repeat(25000))
 const replaced=publicationReview(original,draft('first','BBBB'.repeat(25000)))
 assert.deepEqual(replaced.body,{nonText:true,images:[1,1]})
 const removed=publicationReview(original,draft('second','',false))
 assert.deepEqual(removed.body.images,[1,0])
 assert.match(JSON.stringify(removed),/second/)
 const references=publicationReview(post,{...post,body:'![표](attachment:123456abcdef)\n![pdf](data:application/pdf;base64,SGVsbG8=)'})
 assert.doesNotMatch(JSON.stringify([replaced,removed,references]),/AAAA|BBBB|data:|base64|attachment:|123456abcdef|SGVsbG8=/)
})

test('Immutable acknowledged revision survives repeated local saves, stale and missing history fail safely',async()=>{
 const cwd=process.cwd(),root=fs.mkdtempSync(join(tmpdir(),'qx-review-'))
 try{
  fs.mkdirSync(join(root,'posts'))
  process.chdir(root)
  const send=desk(),key='n'+'b'.repeat(24),path='.private/studio/drafts/'+key+'.json'
  const saved={...post,key,version:'old-version',secret:false,rev:1,draft:false,updated:1,subject:'Math',tag:'Notes',summary:''}
  fs.writeFileSync(path,JSON.stringify(saved))
  const doc={...saved}
  const review=()=>send({action:'reviewPublication',key,rev:doc.rev})
  assert.equal((await review()).kind,'same')
  for(let i=0;i<12;i++){
   doc.body='Edited '+i
   doc.rev=(await send({action:'save',input:doc})).rev
  }
  const before=fs.readFileSync(path)
  assert.deepEqual((await review()).body.samples,[['Text','Edited 11']])
  assert.deepEqual(fs.readFileSync(path),before)
  await assert.rejects(send({action:'reviewPublication',key,rev:1}),/바뀌/)
  const history='.private/studio/history/'+key+'/1.json'
  fs.writeFileSync(history,JSON.stringify({...saved,body:'unrelated'}))
  assert.deepEqual(await review(),{kind:'unavailable'})
  fs.unlinkSync(history)
  assert.deepEqual(await review(),{kind:'unavailable'})
 }finally{process.chdir(cwd);fs.rmSync(root,{recursive:true,force:true})}
})
