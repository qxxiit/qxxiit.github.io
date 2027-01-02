import assert from 'node:assert/strict'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {postIdentity} from '../build.mjs'
import {postLinkHref,postLinkToken} from '../assets/post-links.mjs'
import {decrypt} from '../assets/decrypt.mjs'
import {openSource,sealSource} from '../post-source.mjs'
import {desk} from './engine.mjs'
import {publishHome} from './publisher.mjs'
import {seedSiteAssets} from './site-fixture.mjs'
import {fileDraft,portableRichFile,titleIdea} from './writing.mjs'

const rich=(...children)=>JSON.stringify({v:1,children})
const published={visibility:'public',secret:false}
const hidden={visibility:'private',secret:true}
const old='early-example',next='later-example'
const target={id:postIdentity({slug:old}),heading:'s1'}
const token=postLinkToken(target),anchor={tag:'a',href:postLinkHref(target),children:['See example']}

test('Portable links preserve reading order without copying document identity',()=>{
 const doc={title:'Copy',postId:postIdentity({slug:'source'}),body:rich({tag:'p',children:[anchor]}),readBefore:target}
 const file=portableRichFile(doc),copy=fileDraft('Copy.qxxiit',Buffer.from(file))
 assert.equal(copy.postId,undefined)
 assert.equal(copy.body,doc.body)
 assert.deepEqual(copy.readBefore,target)
 assert.equal(titleIdea(token+'\nFirst line','markdown'),'First line')
 assert.equal(titleIdea('[cached](#qx-'+target.id+')\nFirst line','markdown'),'First line')
 assert.equal(titleIdea(rich({tag:'p',children:[anchor,' First line']}),'rich'),'First line')
 assert.throws(()=>portableRichFile({...doc,readNext:{...target,title:'Draft'}}))
})

// Only synthetic text and the generator enter this file-system-only remote.
// The source key is created after the clone and is never staged.
function fixture(t,imports=[]){
 const cwd=process.cwd(),base=fs.mkdtempSync(join(tmpdir(),'qx-link-publish-'))
 t.after(()=>{process.chdir(cwd);fs.rmSync(base,{recursive:true,force:true})})
 const site=join(base,'site'),src=join(site,'_src'),remote=join(base,'remote.git')
 const git=(...args)=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','user.name=Fixture','-c','user.email=test@example.invalid',...args],
  {cwd:site,env:{PATH:'/usr/bin:/bin',HOME:base,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'},stdio:['ignore','pipe','pipe']})
 const blob=file=>git('--git-dir',remote,'show','master:'+file)
 const get=file=>blob(file).toString()
 const head=()=>git('--git-dir',remote,'rev-parse','master').toString()
 const sourceKey=randomBytes(32)
 fs.mkdirSync(join(src,'posts'),{recursive:true})
 fs.mkdirSync(join(src,'assets'))
 fs.mkdirSync(join(site,'assets'))
 for(const name of ['build.mjs','archive.mjs','render.mjs','home.mjs','post-source.mjs'])fs.copyFileSync(name,join(src,name))
 seedSiteAssets(site)
 for(const name of ['assets/decrypt.mjs','assets/rich.mjs','assets/charts.mjs','assets/demo.mjs','assets/locked.js','assets/labs.js','render.mjs'])fs.copyFileSync(name,join(site,name))
 fs.writeFileSync(join(site,'protected-index.json'),'[]')
 fs.writeFileSync(join(src,'home.json'),JSON.stringify({motto:'Hello',bio:'Test',cv:'Test',pin:old,limit:5,cover:0,activity:true}))
 const meta={title:'Prior example',format:'markdown',showToc:true,date:'2026-02-02',customField:'Keep'}
 const source=Buffer.from('---\n'+JSON.stringify(meta)+'\n---\n## One\n\nOriginal.')
 fs.writeFileSync(join(src,'posts',old+'.md.enc'),sealSource(old,source,sourceKey))
 for(const originalId of imports){
  const slug='tistory-'+originalId
  const post=Buffer.from('---\n'+JSON.stringify({title:'Example '+originalId,date:'2026-02-01',originalId})+'\n---\nSample.')
  fs.writeFileSync(join(src,'posts',slug+'.md.enc'),sealSource(slug,post,sourceKey))
  fs.writeFileSync(join(site,slug+'.html'),'Initial')
 }
 git('init','-b','master');git('add','.');git('commit','-m','Test site')
 git('clone','-q','--bare',site,remote)
 process.chdir(src)
 fs.mkdirSync('.private/keys',{recursive:true,mode:0o700})
 fs.writeFileSync('.private/keys/post-source.key',sourceKey,{mode:0o600})
 // Start a fresh desk on each request, like the native window bridge.
 const run=cmd=>desk(()=>{},remote)(cmd)
 const open=key=>run({action:'open',key})
 const save=async(key,changes)=>run({action:'save',input:{...await open(key),...changes}})
 const publish=async(key,flags={})=>run({action:'publish',key,rev:(await open(key)).rev,confirmExposure:true,...flags})
 const trash=async key=>{
  const p=await open(key)
  return run({action:'trash',key,rev:p.rev??0,expectedVersion:p.version,confirm:true})
 }
 const index=()=>run({action:'linkIndex'})
 const create=async data=>{
  const {key}=await run({action:'new',format:data.format})
  await save(key,data)
  return key
 }
 return {blob,get,head,sourceKey,open,save,publish,trash,index,create,run,git,remote}
}

test('Publication rejects a newer reader or mismatched static bundle without changing the remote',async t=>{
 const {run,git,head,remote,get}=fixture(t)
 const {config,version}=await run({action:'home'})
 const publish=()=>publishHome({...config,motto:'New text'},version,undefined,remote)
 for(const file of ['_src/assets/reader.js','app.js','assets/main.css']){
  const path=join('..',file),original=fs.readFileSync(path)
  fs.appendFileSync(path,'\n/* updated */')
  git('commit','-am','New asset')
  git('push',remote,'master')
  const before=head()
  assert.throws(publish,file.startsWith('_src/')?/생성기/:/사이트 파일/)
  assert.equal(head(),before)
  fs.writeFileSync(path,original)
  git('commit','-am','Matching asset')
 }
 git('push',remote,'master')
 publish()
 assert.match(get('index.html'),/app\.js\?v=[a-f0-9]{12}/)
})

test('A clean page cache follows a verified newer checkout without replacing a draft or writing on open',async t=>{
 const {run,git,remote}=fixture(t)
 const home=()=>run({action:'home'})
 const initial=await home(),cache='.private/studio/home.json'
 const oldState={version:initial.version,rev:7,config:initial.config,draft:false}
 const writeCache=state=>fs.writeFileSync(cache,JSON.stringify(state))
 writeCache(oldState)
 const update=value=>fs.writeFileSync('home.json',JSON.stringify({...initial.config,cv:value}))
 update('Local edit')
 assert.equal((await home()).config.cv,initial.config.cv)
 git('add','_src/home.json');git('commit','-m','Profile update')
 update('New public CV')
 git('add','_src/home.json');git('commit','-m','Profile update 2')
 git('push',remote,'master')
 const current=await home()
 assert.equal(current.rev,oldState.rev)
 assert.equal(current.config.cv,'New public CV')
 assert.equal(current.version,git('rev-parse','HEAD:_src/home.json').toString().trim())
 assert.deepEqual(JSON.parse(fs.readFileSync(cache)),oldState)
 await assert.rejects(run({action:'saveHome',rev:oldState.rev,version:oldState.version,input:initial.config}),/다른 창/)
 update('Uncommitted')
 assert.equal((await home()).version,oldState.version)
 update('New public CV')
 for(const changed of [{draft:true},{config:{...initial.config,cv:'Unsaved'}},{version:'a'.repeat(40)}]){
  const state={...oldState,...changed}
  writeCache(state)
  assert.equal((await home()).version,state.version)
  assert.equal((await home()).config.cv,state.config.cv)
 }
 writeCache(oldState)
 const published=await run({action:'publishHome',rev:current.rev,version:current.version,input:{...current.config,motto:'Updated from editor'}})
 // This checkout is now behind the editor's successful publication.
 assert.equal((await home()).version,published.version)
 assert.equal((await home()).config.motto,'Updated from editor')
})

test('Notes groups are page-only, support legacy edits, and purge withdrawn placements locally and remotely',async t=>{
 const {run,get,head,save,create,publish,trash,blob,remote}=fixture(t)
 const home=()=>run({action:'home'})
 const incoming=await create({...published,slug:'origin',title:'Published origin',body:'Text',readNext:target})
 await publish(incoming)
 const privateKey=await create({...hidden,slug:'secret-draft',title:'Private draft',body:'Private text'})
 const secret=await run({action:'open',key:privateKey})
 await save(incoming,{readNext:{id:secret.postId,heading:''},title:'Unpublished change'})
 const before=await home(),initial=head()
 assert.deepEqual(before.guideLinks,{origin:old})
 assert.doesNotMatch(JSON.stringify(before),/secret-draft|Private draft|Unpublished change/)
 const bad=structuredClone(before.config)
 bad.pages.notes.guides=[{title:'Invalid',posts:[secret.slug]}]
 await assert.rejects(run({action:'saveHome',input:bad,rev:before.rev}),/페이지/)
 assert.throws(()=>publishHome(bad,before.version,undefined,remote),/페이지/)
 assert.equal(head(),initial)
 const paths=[old,'origin'].map(slug=>'_src/posts/'+slug+'.md.enc')
 const bytes=paths.map(path=>blob(path))
 const input=structuredClone(before.config)
 const guides=[{title:'Course B',posts:['origin']},{title:'Course A',posts:[old,'origin']},{title:'',posts:[]}]
 input.pages.notes.guides=guides
 const saved=await run({action:'saveHome',input,rev:before.rev})
 assert.equal(head(),initial)
 assert.deepEqual((await home()).config.pages.notes.guides,guides)
 // A pre-feature panel omits guides, which is different from explicit null.
 delete input.pages.notes.guides
 await run({action:'publishHome',input,rev:saved.rev})
 const publicConfig=()=>JSON.parse(get('_src/home.json'))
 assert.deepEqual(publicConfig().pages.notes.guides,guides)
 const notes=get('notes.html')
 assert.ok(notes.includes('Course B')&&notes.indexOf('Course B')<notes.indexOf('Course A'))
 assert.doesNotMatch(notes,/Unpublished change|Private draft|secret-draft/)
 assert.deepEqual(paths.map(path=>blob(path)),bytes)
 await trash(incoming)
 const remaining=[{title:'Course A',posts:[old]},{title:'',posts:[]}]
 assert.deepEqual(publicConfig().pages.notes.guides,remaining)
 const cleaned=await home()
 assert.deepEqual(cleaned.config.pages.notes.guides,remaining)
 assert.deepEqual(cleaned.guideLinks,{})
 assert.doesNotMatch(get('notes.html'),/Course B|origin\.html/)
 await save('a-'+old,{...hidden})
 const pass='test only'
 await publish('a-'+old,{pass,confirm:pass,confirmRelock:true})
 const locked=await home()
 assert.deepEqual(publicConfig().pages.notes.guides,[{title:'',posts:[]}])
 assert.deepEqual(locked.config.pages.notes.guides,publicConfig().pages.notes.guides)
 assert.doesNotMatch(get('notes.html'),/Course A|early-example\.html/)
 locked.config.pages.notes.guides=null
 await run({action:'publishHome',input:locked.config,rev:locked.rev})
 assert.equal((await home()).config.pages.notes.guides,null)
})

test('A public URL change preserves incoming links, identifiers, other sources and layout settings across restarts',async t=>{
 const {blob,get,head,sourceKey,open,save,publish,index,create,run}=fixture(t)
 const key='a-'+old,original=await open(key)
 assert.equal(original.postId,target.id)
 assert.equal(original.headingRefs[0].id,target.heading)
 const incoming=await create({...published,slug:'origin',title:'Public origin',body:'See '+token})
 await publish(incoming)
 const bytes=blob('_src/posts/origin.md.enc')
 const home=await run({action:'home'})
 home.config.pages.notes.order=[old]
 home.config.pages.notes.guides=[{title:'Read this',posts:['origin',old]}]
 home.config.pages.about.hidden=[old]
 home.config.pages.playground.captions[old]={title:'Caption',summary:'Text'}
 await run({action:'publishHome',input:home.config,rev:home.rev})
 const newer=await save(key,{title:'Changed example',slug:next,body:'## Inserted\n\n## One\n\nRevision.',postId:postIdentity({slug:'forged'})})
 assert.equal(newer.postId,target.id)
 assert.equal(newer.liveSlug,old)
 assert.equal(newer.headingRefs[1].id,target.heading)
 assert.equal((await open(key)).link,'https://qxxiit.github.io/'+old+'.html')
 assert.equal((await run({action:'home'})).pins.find(p=>p.slug===old).title,original.title)
 const before=(await index()).find(p=>p.key===key)
 assert.equal(before.liveHeadings[0].text,'One')
 assert.equal(before.headings[0].text,'Inserted')
 const failed=fs.renameSync,interruption=t.mock.method(fs,'renameSync',(from,to)=>{
  if(to==='.private/studio/drafts/'+key+'.json')throw Error('interrupted acknowledgment')
  return failed(from,to)
 })
 try{await assert.rejects(publish(key),/interrupted acknowledgment/)}
 finally{interruption.mock.restore()}
 const accepted=head()
 assert.equal((await publish(key)).unchanged,true)
 assert.equal(head(),accepted)
 assert.equal((await open(key)).liveSlug,next)
 assert.deepEqual(blob('_src/posts/origin.md.enc'),bytes)
 assert.throws(()=>blob('_src/posts/'+old+'.md.enc'))
 assert.throws(()=>blob(old+'.html'))
 assert.ok(get('origin.html').includes(next+'.html#s2'))
 assert.ok(get('origin.html').includes('Changed example'))
 assert.ok(get(next+'.html').includes('Public origin'))
 const cipher=blob('_src/posts/'+next+'.md.enc')
 const meta=JSON.parse(openSource(next,cipher,sourceKey).toString().split('\n')[1])
 assert.equal(meta.customField,'Keep')
 assert.equal(meta.postId,target.id)
 assert.equal(meta.headingRefs[1].id,target.heading)
 assert.equal(meta.headingSeq,2)
 for(const config of [JSON.parse(get('_src/home.json')),(await run({action:'home'})).config]){
  assert.equal(config.pin,next)
  assert.deepEqual(config.pages.notes.order,[next])
  assert.deepEqual(config.pages.notes.guides,[{title:'Read this',posts:['origin',next]}])
  assert.deepEqual(config.pages.about.hidden,[next])
  assert.equal(config.pages.playground.captions[next].title,'Caption')
 }
 // An old archive, the newly pulled URL and the original working key can
 // coexist until a checkout catches up. Only one logical entry may open.
 fs.writeFileSync('posts/'+next+'.md.enc',cipher)
 assert.deepEqual((await index()).filter(p=>p.id===target.id).map(p=>p.key),[key])
 await assert.rejects(open('a-'+next),/중복/)
 await save(key,{slug:'origin'})
 await assert.rejects(publish(key),/주소/)
 assert.equal(head(),accepted)
})

test('Only published connections survive, including through draft edits, failed locks, deletion and restoration',async t=>{
 const {run,head,open,save,publish,trash,index,create,get,blob,git,remote}=fixture(t)
 const key='a-'+old,pass='test only',lock={pass,confirm:pass,confirmRelock:true}
 const draft=await create({...hidden,title:'Hidden sentinel',slug:'invisible-sentinel',body:'## Secret heading'})
 const secret=await open(draft)
 const incoming=await create({...published,slug:'origin',title:'Public origin',format:'rich',body:rich({tag:'p',children:[anchor]}),readNext:target})
 await publish(incoming)
 await publish(key)
 const stable=head()
 const edited=await save(incoming,{body:rich('Updated text'),readNext:null})
 const item=(await index()).find(p=>p.key===incoming)
 assert.deepEqual(item.refs,[])
 assert.deepEqual(item.liveRefs.map(ref=>ref.kind),['inline','next'])
 await assert.rejects(trash(key),/참조/)
 await save(key,{...hidden})
 await assert.rejects(publish(key,lock),/참조/)
 assert.equal(head(),stable)
 const privateRef={id:secret.postId,heading:''}
 await assert.rejects(save(incoming,{readBefore:{id:secret.postId,title:secret.title}}),/먼저 읽기/)
 assert.equal((await open(incoming)).rev,edited.rev)
 for(const data of [
  {readBefore:privateRef},
  {readBefore:null,format:'markdown',body:postLinkToken(privateRef)},
  {body:'[draft](./'+secret.slug+'.html)'},
  {body:'[locked](./locked.html#s01)'},
  {format:'rich',readBefore:null,body:rich({tag:'p',children:[{...anchor,href:postLinkHref(privateRef)}]})}
 ]){
  await save(incoming,data)
  await assert.rejects(publish(incoming),/링크/)
  assert.equal(head(),stable)
 }
 await save(incoming,{format:'markdown',body:'Removed',readNext:null,readBefore:null})
 await publish(incoming)
 const sealed=await publish(key,lock)
 const [record]=await decrypt(sealed.liveId,blob('sealed/'+sealed.liveId+'.bin'),pass)
 assert.equal(record.postId,target.id)
 assert.equal(record.headingRefs[0].id,target.heading)
 assert.equal((await index()).find(p=>p.key===key).public,false)
 assert.throws(()=>get(old+'.html'))
 await save(incoming,{body:token})
 await assert.rejects(publish(incoming),/링크/)
 const deleted=await trash(key)
 assert.ok(!(await index()).some(p=>p.id===target.id))
 await run({action:'restoreTrash',key,rev:deleted.rev})
 const restored=await open(key)
 assert.equal(restored.postId,target.id)
 assert.ok(!restored.live&&restored.draft)
 await assert.rejects(publish(incoming),/링크/)
 const messages=git('--git-dir',remote,'log','--format=%B').toString()
 for(const text of [messages,...['catalog.js','search.js','origin.html','index.html','notes.html','feed.xml','sitemap.xml'].map(get)]){
  for(const value of [secret.postId,secret.slug,secret.title,target.id,old,'Prior example'])assert.ok(!text.includes(value))
 }
 assert.doesNotMatch(messages,/locked|protected|private|origin/i)
})

test('A direct URL, a retired section or another publisher changing the source stops a move safely',async t=>{
 const {index,open,create,publish,save,head,get,blob}=fixture(t)
 const key='a-'+old
 const previous=blob('_src/posts/'+old+'.md.enc')
 await publish(key)
 assert.deepEqual(blob('_src/posts/'+old+'.md.enc'),previous)
 const incoming=await create({...published,title:'Origin',slug:'origin',body:'[Earlier](./'+old+'.html#s1)'})
 await publish(incoming)
 assert.deepEqual((await index()).find(p=>p.key===incoming).liveRefs,[{...target,kind:'url'}])
 const snapshot=head()
 await save(key,{slug:next})
 await assert.rejects(publish(key),/참조/)
 assert.equal(head(),snapshot)
 assert.equal(JSON.parse(get('_src/home.json')).pin,old)
 await save(incoming,{body:token})
 await publish(incoming)
 const stable=head()
 await save(key,{body:'Removed heading.'})
 await save(key,{body:'## Other\n\nReplacement.'})
 assert.equal((await open(key)).headingRefs[0].id,'s2')
 await assert.rejects(publish(key),/참조|링크/)
 assert.equal(head(),stable)
 await save(incoming,{body:'No reference.'})
 await publish(incoming)
 // Simulate a second Mac updating the original between the first Mac
 // taking its snapshot and attempting to move it to a different URL.
 const path='.private/studio/drafts/'+key+'.json',prior=fs.readFileSync(path)
 await save(key,{slug:old,title:'A newer version'})
 await publish(key)
 const latest=head()
 fs.writeFileSync(path,prior)
 await assert.rejects(publish(key),/GitHub/)
 assert.equal(head(),latest)
 assert.ok(get(old+'.html').includes('A newer version'))
 assert.throws(()=>get(next+'.html'))
})

test('Inherited reading order survives renames, stays outside unedited sources and honors explicit clearing on another Mac',async t=>{
 const {blob,get,open,save,publish,index,trash,sourceKey,run}=fixture(t,[47,56])
 const links=async()=>(await run({action:'home'})).guideLinks
 assert.deepEqual(await links(),{'tistory-47':'tistory-56'})
 const left='a-tistory-47',right='a-tistory-56'
 const filename='_src/posts/tistory-47.md.enc',ref={id:postIdentity({slug:'tistory-56'}),heading:''}
 const original=blob(filename)
 assert.deepEqual((await open(left)).readNext,ref)
 assert.deepEqual((await open(right)).readBefore,{id:postIdentity({slug:'tistory-47'}),heading:''})
 assert.deepEqual((await index()).find(row=>row.key===left).liveRefs,[{...ref,kind:'next'}])
 await publish(left)
 assert.deepEqual(blob(filename),original)
 assert.match(get('tistory-47.html'),/class="readingPath".*?href="tistory-56.html"/)
 await assert.rejects(trash(right),/참조/)
 await save(right,{slug:'updated-slug',title:'Updated title'})
 assert.deepEqual(await links(),{'tistory-47':'tistory-56'})
 await publish(right)
 assert.deepEqual(blob(filename),original)
 assert.match(get('tistory-47.html'),/class="readingPath".*?href="updated-slug.html".*?Updated title/)
 assert.match(get('updated-slug.html'),/class="readingPath".*?href="tistory-47.html"/)
 await save(left,{readNext:null})
 assert.deepEqual(await links(),{'tistory-47':'updated-slug'})
 assert.equal((await open(left)).readNext,null)
 await publish(left)
 assert.deepEqual(await links(),{})
 assert.doesNotMatch(get('tistory-47.html'),/class="readingPath"/)
 const updated=blob(filename)
 assert.equal(JSON.parse(openSource('tistory-47',updated,sourceKey).toString().split('\n')[1]).readNext,null)
 fs.writeFileSync('posts/tistory-47.md.enc',updated)
 fs.unlinkSync('.private/studio/drafts/'+left+'.json')
 assert.equal((await open(left)).readNext,null)
 await trash(right)
 assert.doesNotMatch(get('tistory-47.html'),/updated-slug|Updated title/)
})
