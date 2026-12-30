import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {build,publicGraph,postIdentity,articleSummary} from './build.mjs'
import {postHeadings,postLinkToken,postLinkHref,postReferences,localPostTargets} from './assets/post-links.mjs'
import {render} from './render.mjs'

const note=(slug,title,body,more={})=>({slug,url:slug+'.html',title,date:'2026-12-29',subject:'Notes',tag:'Example',body,...more})
const rich=(...children)=>JSON.stringify({v:1,children})
const first=note('first','First','## Old title\n\nSection content.\n\n### Two')
const id=postIdentity(first),section={id,heading:'s1'}
const ref=postLinkToken(section)
const stale='Draft label should stay local'
const second=note('second','Second','See '+ref+' and '+postLinkToken({id})+'.',{readBefore:section})
const third=note('third','Third',rich({tag:'p',children:['See ',{tag:'a',href:postLinkHref(section),children:[stale]},'.']}),{format:'rich',readNext:{id}})
const rekey=(p,edits)=>({...p,postId:postIdentity(p),headingRefs:postHeadings(p),...edits})
test('Dynamic titles, slug and moved headings resolve for Markdown and rich text without rewriting stored links',()=>{
 const renamed=rekey(first,{slug:'renamed',url:'renamed.html',title:'Changed & <New>',body:'## Intro\n\n## Old title\n\n### Two'})
 const moved=rekey(renamed,{body:'## Intro\n\n## New section\n\n### Two'})
 assert.deepEqual(postHeadings(moved).map(h=>h.id),['s3','s1','s2'])
 assert.equal(postIdentity(moved),id)
 for(const p of [first,renamed,moved]){
  const g=publicGraph([p,second,third]),anchor=p===first?'#s1':'#s2'
  for(const key of ['second','third']){
   const {html,connections}=g.view(key)
   assert.ok(html.includes('href="'+p.url+anchor+'"'))
   assert.ok(connections.includes(key==='second'?'먼저 읽기':'이어 읽기'))
   assert.ok(html.includes(p===moved?'New section':'Old title'))
   assert.ok(html.includes(p===first?'First':'Changed &amp; &lt;New&gt;'))
   assert.doesNotMatch(html+connections+JSON.stringify(g.entries),/Draft label|\[\[w[a-f0-9]{24}\]\]|"headingRefs"|"postId"|"readBefore"/)
  }
  const links=g.view(p.slug).connections
  assert.match(links,/이 글을 언급한 글/)
  for(const slug of ['second','third'])assert.equal(links.split(slug+'.html').length,2)
 }
 assert.ok(second.body.includes(ref))
 assert.ok(third.body.includes(stale))
})
test('Section deletion cannot redirect a stored reference to the following or a new section',()=>{
 const deleted=rekey(first,{body:'### Two',headingSeq:2})
 assert.equal(postHeadings(deleted)[0].id,'s2')
 const inserted=rekey(deleted,{body:'### Two\n\n### Replacement'})
 assert.deepEqual(postHeadings(inserted).map(h=>h.id),['s2','s3'])
 assert.throws(()=>publicGraph([second,inserted]),{code:'POST_LINK_SECTION'})
 const visual=note('visual','Visual',rich({tag:'h2',id:'s77',children:['My title']}),{format:'rich'})
 const updated=rekey(visual,{body:rich({tag:'h2',id:'s77',children:['Updated']})})
 assert.equal(postHeadings(updated)[0].anchor,'s77')
 assert.equal(postHeadings(updated)[0].id,postHeadings(visual)[0].id)
})
test('Only actual inline links count. Manual local URLs keep their label and produce one backlink.',()=>{
 const example=note('example','Examples','`'+ref+'`\n\n~~~\n'+ref+'\n~~~')
 assert.deepEqual(postReferences(example),[])
 assert.equal(postReferences(second).length,3)
 assert.equal(postReferences(third).length,2)
 assert.match(render('**'+ref+'**',false,'markdown',true).html,/<strong><a href="#qx-w/)
 const local=note('local','Local','[Original](./first.html#s1) and [More](first.html). [Offsite](https://other.test/hidden.html)')
 assert.deepEqual(localPostTargets(local).map(r=>r.slug),['first','first'])
 const g=publicGraph([first,local])
 assert.match(g.view('local').html,/class="post-link" href="\.\/first.html#s1".*?>Original<\/a>/)
 assert.equal(g.view('first').connections.split('local.html').length,2)
})
test('Unknown or locked targets fail closed without interpolating any sensitive value',()=>{
 const unchanged=note('safe','Safe','Safe.')
 for(const p of [second,third,{...unchanged,readNext:{id}},{...unchanged,readBefore:section},
  {...unchanged,body:'[private](./locked.html#marker)'},{...unchanged,body:'[missing](https://qxxiit.github.io/private-entry.html)'},
  {...unchanged,body:'[locked](/sealed/marker.bin)'},{...unchanged,body:'[private](./%6c%6fcked.html#marker)'},
  {...unchanged,body:'[[private-entry'},{...unchanged,format:'rich',body:rich({tag:'a',href:'private-entry.html',children:['stale']})},
  {...unchanged,body:'[private](private-entry.html)'},{...unchanged,body:'[[private-entry]]'},
  {...unchanged,body:'[private](private-entry.html#%)'},{...unchanged,body:'[private](./private-entry.html/)'},
  {...unchanged,body:'![image](./private-entry.html)'},{...unchanged,body:'Read ./private-entry.html'},
  {...unchanged,body:'[private](#qx-invalid-marker)'},{...unchanged,summary:ref},
  {...unchanged,draft:true},{...unchanged,visibility:'private'},{...unchanged,secret:true}]){
  assert.throws(()=>publicGraph([p]),err=>err.code?.startsWith('POST_LINK_')&&!err.message.includes(id)&&!/marker|private-entry|Draft label/.test(err.message))
 }
 assert.throws(()=>publicGraph([first,{...second,postId:id}]),{code:'POST_LINK_INVALID'})
})
test('A rejected link cannot replace the previous site. Public files never serialize the editor graph.',t=>{
 const cwd=process.cwd(),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'qxxiit-public-graph-'))
 t.after(()=>{process.chdir(cwd);fs.rmSync(tmp,{recursive:true,force:true})})
 const src=path.join(tmp,'src')
 fs.mkdirSync(src)
 for(const file of ['assets','vendor','render.mjs','locked-fragment.html'])fs.cpSync(file,path.join(src,file),{recursive:true})
 process.chdir(src)
 fs.mkdirSync('.private/studio/drafts',{recursive:true})
 const hidden=note('private-entry','Only in private storage','Unpublished',{postId:postIdentity({key:'unpublished'})})
 fs.writeFileSync('.private/studio/drafts/marker.json',JSON.stringify(hidden))
 const sources=new Map([first,second,third].map(({body,url,...meta})=>[meta.slug,'---\n'+JSON.stringify({...meta,postId:postIdentity(meta)})+'\n---\n'+body]))
 build(false,sources)
 const read=file=>fs.readFileSync('dist/'+file,'utf8')
 const saved=read('second.html')
 assert.ok(saved.includes('data-preview-title="First › Old title"'))
 assert.ok(read('search.js').includes('First › Old title'))
 for(const file of fs.readdirSync('dist',{recursive:true}).filter(f=>/\.(html|js|xml|mjs)$/.test(f))){
  const text=read(file)
  for(const word of [hidden.postId,hidden.title,hidden.slug,stale,id,'readBefore','readNext','headingRefs'])assert.equal(text.includes(word),false,file)
 }
 sources.delete(first.slug)
 assert.throws(()=>build(false,sources),{code:'POST_LINK_PRIVATE'})
 assert.equal(read('second.html'),saved)
 assert.ok(read('first.html').includes('이 글을 언급한 글'))
})

test('References in headings cannot relay old labels through a third post',()=>{
 const b=note('middle','Middle',rich({tag:'h2',children:[{tag:'a',href:postLinkHref(section),children:[stale]}]}),{format:'rich'})
 const c=note('end','End',postLinkToken({id:postIdentity(b),heading:'s1'}))
 for(const middle of [b,{...b,format:'markdown',body:'## '+ref}]){
  const graph=publicGraph([c,middle,first])
  assert.match(graph.view('end').html,/Middle › First/)
  for(const row of graph.entries){
   assert.ok(!JSON.stringify(graph.view(row.slug)).includes(stale))
   assert.ok(!row.body.includes(stale))
  }
 }
})
test('Unused Markdown definitions and cached labels stay out of public search text',()=>{
 const doc=note('test','Test','[local]: '+postLinkHref(section)+'\n\nVisible.')
 assert.deepEqual(postReferences(doc),[])
 assert.match(publicGraph([doc]).view('test').html,/Visible/)
 assert.match(render(ref,true,'markdown',false,true).html,/href="#qx-/)
 assert.doesNotMatch(render(ref,true,'markdown').html,/href="#qx-/)
})

test('Private fields, typed queries and unexpanded links stay out of summaries and the catalog',()=>{
 const doc=note('note','Note','Visible.',{key:'local-only',publishedCard:{title:stale},liveSlug:'private-entry'})
 const entries=publicGraph([doc]).entries
 assert.doesNotMatch(JSON.stringify(entries),/local-only|Draft label|private-entry/)
 assert.equal(articleSummary({body:'Link '+ref+'.\n\nA clean sentence.'}),'A clean sentence.')
 assert.equal(articleSummary({body:'[[Pending link'}),'')
 assert.match(publicGraph([note('demo','Demo','\`[[example]]\`')]).view('demo').html,/<code>/)
})

test('Approved paths include the dice demo and CSED211. Recycled URLs cannot inherit the links.',()=>{
 const paths=[[47,56],[55,57,'dice-game',58,59],[45,50],[39,46,49,62]]
 const slug=n=>typeof n==='number'?'tistory-'+n:n
 const make=n=>note(slug(n),'Note '+n,n==='dice-game'?'[Example](./tistory-57.html)':'Example.',typeof n==='number'?{originalId:n}:{})
 const posts=paths.flat().map(make),graph=publicGraph(posts)
 for(const path of paths)for(const [i,n] of path.entries()){
  const html=graph.view(slug(n)).connections
  assert.deepEqual([...html.matchAll(/href="([^"]+)\.html"/g)].map(m=>m[1]),[path[i-1],path[i+1]].filter(Boolean).map(slug))
  assert.equal(html.includes('먼저 읽기'),i>0)
  assert.equal(html.includes('이어 읽기'),i+1<path.length)
  assert.doesNotMatch(html,/이 글을 언급한 글|#qx-/)
 }
 assert.ok(posts.every(p=>!('readBefore' in p)&&!('readNext' in p)))
 assert.throws(()=>publicGraph([make(47)]),{code:'POST_LINK_PRIVATE'})
 for(const n of [47,'dice-game']){
  const recycled={...make(n),postId:postIdentity({key:'another-post'}),body:'Unrelated.'}
  assert.equal(publicGraph([recycled]).view(recycled.slug).connections,'')
 }
 const renamed=publicGraph(posts.map(p=>p.slug==='dice-game'?rekey(p,{slug:'dice',url:'dice.html'}):p))
 for(const n of [57,58])assert.match(renamed.view(slug(n)).connections,/href="dice.html"/)
 assert.equal(renamed.view('dice').connections,graph.view('dice-game').connections)
 assert.throws(()=>publicGraph(posts.filter(p=>p.slug!=='dice-game')),{code:'POST_LINK_PRIVATE'})
 const override={...make(47),readNext:{id:postIdentity(first),heading:'s1'}}
 assert.match(publicGraph([override,first]).view(override.slug).connections,/first.html#s1/)
})
