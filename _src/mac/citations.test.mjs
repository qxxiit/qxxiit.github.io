import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {desk} from './engine.mjs'
import {citationSource,citationKey,citationMatches,citationPlan,citationToken} from './citations.js'
import {render} from '../render.mjs'
import {markdownCopy} from './markdown.js'

const example={title:'출처 예시',author:'A. Researcher',year:'2026',url:'DOI: 10.1234/Sample'}
test('Validate sources, normalize DOI identity and search across locales without network requests',()=>{
 const source=citationSource(example)
 assert.equal(source.url,'https://doi.org/10.1234/sample')
 assert.equal(citationKey(source),citationKey(citationSource({...source,url:'https://dx.doi.org/10.1234/SAMPLE'})))
 assert.deepEqual(citationMatches([source],'reSearch 2026 출처'.normalize('NFD')),[source])
 assert.deepEqual(citationMatches([source],'10.1235'),[])
 for(const url of ['javascript:alert(1)','file:///tmp/file','https://user:pw@example.org/','http://example.org',
  'https://qxxiit.github.io/locked.html#secret','https://example.org/ a','https://doi.org/other','https://example.org/\\b']){
  assert.throws(()=>citationSource({...example,url}))
 }
 for(const bad of [{title:''},{author:'A\nB'},{year:'y26'},{title:'a'.repeat(301)}])assert.throws(()=>citationSource({...example,...bad}))
})

test('Visible references survive Markdown, rich copy and plain text, without duplicating entries',()=>{
 assert.equal(citationToken('본문 다음',3,'[1]'),'[1] ')
 assert.equal(citationToken('본문 다음',2,'[1]'),' [1]')
 assert.equal(citationToken('본문.',2,'[1]'),' [1]')
 const other={title:'Book [vol. 1] *proof*'}
 for(const format of ['markdown','text','rich']){
  const first=citationPlan('Hello',format,example)
  const body='Hello '+first.inline+first.suffix
  assert.equal(first.marker,'[1]')
  assert.equal(first.heading,'참고문헌')
  const again=citationPlan(body,format,example,true)
  assert.equal(again.marker,'[1]')
  assert.equal(again.suffix,'')
  const second=citationPlan(body,format,other,true)
  assert.equal(second.marker,'[2]')
  assert.equal(second.heading,'')
  assert.equal(citationPlan(body+second.suffix,format,other).suffix,'')
  if(format==='markdown'){
   const html=render(body+second.suffix).html
   assert.match(html,/<a href="https:\/\/doi.org\/10.1234\/sample"/)
   assert.match(html,/\[2\] Book \[vol\. 1\] \*proof\*/)
  }
 }
 const plan=citationPlan('Hello','rich',example,true)
 const doc={v:1,children:[{tag:'p',children:['hello ',plan.marker]},{tag:'h2',children:[plan.heading]},
  {tag:'p',children:[plan.entry,' ',{tag:'a',href:plan.url,children:[plan.url]}]}]}
 const md=markdownCopy(JSON.stringify(doc)).body
 assert.equal(citationPlan(md,'markdown',example).suffix,'')
 assert.equal(citationPlan('~~~\n## References\n[7] Book\n~~~','markdown',example,true).marker,'[1]')
 assert.throws(()=>citationPlan('~~~\n','markdown',example))
})

test('Private Mac source list is persistent, deduplicated and independent of drafts and publication',async()=>{
 const cwd=process.cwd(),root=fs.mkdtempSync(join(tmpdir(),'qx-citations-'))
 try{
  fs.mkdirSync(join(root,'posts'))
  process.chdir(root)
  const send=desk(),input=example,path='.private/studio/citations.json'
  assert.deepEqual(await send({action:'citations'}),[])
  const saved=await send({action:'saveCitation',input})
  assert.equal(fs.statSync(path).mode&0o777,0o600)
  assert.deepEqual(await desk()({action:'citations'}),saved)
  await assert.rejects(send({action:'saveCitation',input:{...input,url:saved[0].url}}),/이미/)
  await assert.rejects(send({action:'removeCitation',input:{...input,title:'other'}}),/바뀌/)
  assert.deepEqual(await send({action:'removeCitation',input}),[])
  assert.deepEqual(fs.readdirSync('posts'),[])
  assert.deepEqual(fs.readdirSync('.private/studio/drafts'),[])
  fs.writeFileSync(path,'invalid')
  await assert.rejects(send({action:'saveCitation',input}),/읽을 수 없/)
  assert.equal(fs.readFileSync(path,'utf8'),'invalid')
 }finally{process.chdir(cwd);fs.rmSync(root,{recursive:true,force:true})}
})
