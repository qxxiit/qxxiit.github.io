import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,randomBytes} from 'node:crypto'
import {desk} from './engine.mjs'
import {deploymentWait,publicationStatus,publicationView} from './publication-state.js'
import {publishHome} from './publisher.mjs'
import {seedSiteAssets} from './site-fixture.mjs'
import {decrypt} from '../assets/decrypt.mjs'
import {openSource,sealSource} from '../post-source.mjs'

test('Mac demo templates stay local, validated and reusable across editor sessions',async()=>{
 const cwd=process.cwd(),base=fs.mkdtempSync(join(tmpdir(),'qx-templates-'))
 try{
  const src=join(base,'repo','_src'),file='.private/studio/demo-templates.json'
  fs.mkdirSync(join(src,'posts'),{recursive:true})
  process.chdir(src)
  const send=desk(),list=()=>send({action:'demoTemplates'})
  const quiz={tag:'demo',kind:'QuizDemo',question:'1+1?',choices:['1','2'],answer:1}
  const plot={tag:'demo',kind:'PlotDemo',expression:'sin(x)',xmin:-5,xmax:5,params:[]}
  const compare={tag:'demo',kind:'CompareDemo',curves:[{name:'f',expression:'x'},{name:'g',expression:'x^2'}],xmin:-2,xmax:2,params:[]}
  const save=(name,node=quiz)=>send({action:'saveDemoTemplate',name,node})
  const remove=name=>send({action:'removeDemoTemplate',name})
  assert.deepEqual(await list(),[])
  for(const name of [null,'  ','두\n줄','가'.repeat(51)])await assert.rejects(save(name),/이름/)
  for(const node of [null,{tag:'p'},{tag:'demo',kind:'CustomDemo'},{...quiz,answer:2},{...plot,expression:'x+'},
    {tag:'demo',kind:'FunctionDemo',amplitude:6},{tag:'demo',kind:'DenoiseDemo',children:[quiz]}]){
   await assert.rejects(save('입력 오류',node),/데모/)
  }
  assert.ok(!fs.existsSync(file))
  const one={name:'연습',node:quiz},two={name:'그래프',node:plot}
  assert.deepEqual(await save('  연습  '),[one])
  assert.equal(fs.statSync(file).mode&0o777,0o600)
  await assert.rejects(save('연습'.normalize('NFD'),plot),/이미/)
  assert.deepEqual(await save(two.name,plot),[two,one])
  assert.deepEqual(await desk()({action:'demoTemplates'}),[two,one])
  assert.deepEqual(await remove(one.name),[two])
  await save('함수 비교',compare)
  assert.deepEqual((await desk()({action:'demoTemplates'}))[0].node,compare)
  assert.deepEqual(await remove('함수 비교'),[two])
  await assert.rejects(remove(one.name),/찾을 수 없어요/)
  const limit='🌙'.repeat(50)
  await save(limit,{tag:'demo',kind:'ValueIterationDemo',gamma:.7})
  for(let i=0;i<28;i++)await save('반복 '+i)
  await assert.rejects(save('초과'),/30개/)
  assert.equal((await remove(limit)).length,29)
  assert.equal((await save('빈자리')).length,30)
  assert.deepEqual((await send({action:'list'})).items,[])
  assert.deepEqual(fs.readdirSync('posts'),[])
  fs.writeFileSync(file,'[')
  await assert.rejects(save('보존 확인'),/읽을 수 없어요/)
  assert.equal(fs.readFileSync(file,'utf8'),'[')
 }finally{process.chdir(cwd);fs.rmSync(base,{recursive:true,force:true})}
})

test('Opening old drafts keeps their scope and bytes when creating a new private draft',async()=>{
 const cwd=process.cwd(),base=fs.mkdtempSync(join(tmpdir(),'qx-draft-default-'))
 try{
  const src=join(base,'repo','_src')
  fs.mkdirSync(join(src,'posts'),{recursive:true})
  process.chdir(src)
  const send=desk()
  const old=[false,true].map((secret,index)=>{
   const key='n'+String(index).repeat(24)
   const path='.private/studio/drafts/'+key+'.json'
   const bytes=JSON.stringify({key,secret,draft:true,body:'기존 원고',title:'저장된 초안'})
   fs.writeFileSync(path,bytes)
   return {key,path,bytes,visibility:secret?'protected':'public'}
  })
  const fresh=await send({action:'new',format:'rich'})
  const reopened=desk(),{items}=await reopened({action:'list'})
  assert.equal(items.find(p=>p.key===fresh.key).visibility,'private')
  const restore=key=>reopened({action:'open',key,restoringTab:true})
  assert.equal((await restore(old[0].key)).visibility,'public')
  await assert.rejects(restore(old[1].key),/자동으로 복원/)
  await assert.rejects(restore(fresh.key),/자동으로 복원/)
  for(const {key,path,bytes,visibility} of old){
   assert.equal((await reopened({action:'open',key})).visibility,visibility)
   assert.equal(fs.readFileSync(path,'utf8'),bytes)
  }
  // Simulate the public draft being locked between list and open.
  fs.writeFileSync(old[0].path,JSON.stringify({...JSON.parse(old[0].bytes),secret:true,visibility:'private'}))
  await assert.rejects(restore(old[0].key),/자동으로 복원/)
 }finally{process.chdir(cwd);fs.rmSync(base,{recursive:true,force:true})}
})

test('Untouched posts stay out of drafts, trash and link suggestions until the first successful save',async()=>{
 const cwd=process.cwd(),base=fs.mkdtempSync(join(tmpdir(),'qx-unsaved-'))
 try{
  const src=join(base,'repo','_src')
  fs.mkdirSync(join(src,'posts'),{recursive:true})
  process.chdir(src)
  // Each request gets a fresh worker, as it would from a different window.
  const run=cmd=>desk()(cmd)
  const regular=await run({action:'new',format:'rich'})
  const path=key=>'.private/studio/drafts/'+key+'.json'
  const original=fs.readFileSync(path(regular.key))
  const newPost=()=>run({action:'new',format:'rich',defer:true})
  const empty=await newPost(),post=await newPost()
  assert.notEqual(empty.key,post.key)
  assert.equal(post.unsaved,true)
  assert.equal(post.visibility,'private')
  const save=input=>run({action:'save',input,create:true})
  await assert.rejects(run({action:'open',key:post.key}),/찾을 수/)
  await assert.rejects(run({action:'save',input:post}),/찾을 수/)
  await assert.rejects(save({...post,body:'invalid'}),/서식/)
  await assert.rejects(save({...post,key:'a-example'}),/다른 창/)
  await assert.rejects(save(regular),/다른 창/)
  assert.deepEqual(fs.readdirSync('.private/studio/drafts'),[regular.key+'.json'])
  assert.deepEqual((await run({action:'list'})).items.map(r=>r.key),[regular.key])
  assert.deepEqual((await run({action:'linkIndex'})).map(r=>r.key),[regular.key])
  assert.deepEqual((await run({action:'list'})).trash,[])
  assert.deepEqual(fs.readdirSync('.private/studio/trash'),[])

  const first=await save({...post,tag:'Course',postId:regular.postId})
  assert.equal(first.rev,1)
  assert.equal(first.postId,post.postId)
  await assert.rejects(save({...post,title:'stale'}),/다른 창/)
  const saved=await run({action:'open',key:post.key})
  assert.equal(saved.tag,'Course')
  assert.equal(saved.title,'')
  assert.equal(saved.unsaved,undefined)
  assert.equal(saved.visibility,'private')
  assert.equal((await run({action:'linkIndex'})).length,2)
  const edited=await run({action:'save',input:{...saved,title:'Updated'}})
  assert.equal(edited.rev,2)
  await run({action:'trash',key:post.key,rev:edited.rev,confirm:true})
  await assert.rejects(save(post),/다른 창/)
  assert.equal((await run({action:'list'})).trash.length,1)
  assert.equal(fs.existsSync(path(empty.key)),false)
  assert.deepEqual(fs.readFileSync(path(regular.key)),original)
 }finally{process.chdir(cwd);fs.rmSync(base,{recursive:true,force:true})}
})

test('Full publishing cycle against isolated Git with no network or account',async t=>{
 const cwd=process.cwd(),base=fs.mkdtempSync(join(tmpdir(),'qx-fixture-'))
 const site=join(base,'repo'),remote=join(base,'remote.git'),src=join(site,'_src')
 const git=(...args)=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','user.name=Editor','-c','user.email=test@example.invalid',...args],{cwd:site,env:{PATH:'/usr/bin:/bin',HOME:base,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1'},stdio:['ignore','pipe','pipe']})
 const sourceKey=randomBytes(32),keyFile=join(src,'.private/keys/post-source.key')
 const manuscript=/^_src\/posts\/([a-z0-9-]+)\.md$/
 const blob=(key,ref='master')=>git('--git-dir',remote,'show',ref+':'+key)
 const get=(key,ref='master')=>{
  const match=manuscript.exec(key)
  if(!match)return blob(key,ref)
  assert.throws(()=>blob(key,ref),'Plaintext manuscript in Git')
  const bytes=blob(key+'.enc',ref)
  assert.ok(!bytes.includes(sourceKey))
  return openSource(match[1],bytes,sourceKey)
 }
 const absent=key=>{
  assert.throws(()=>blob(key))
  if(manuscript.test(key))assert.throws(()=>blob(key+'.enc'))
 }
 const head=()=>git('--git-dir',remote,'rev-parse','master').toString().trim()
 const secret='fixture-'+crypto.randomUUID()
 try{
  fs.mkdirSync(join(src,'posts'),{recursive:true})
  for(const f of ['build.mjs','archive.mjs','render.mjs','home.mjs','post-source.mjs'])fs.copyFileSync(f,join(src,f))
  // Start with a legacy homepage. The real author's page placements,
  // projects and thumbnails need not exist in this one-post checkout.
  fs.writeFileSync(join(src,'home.json'),JSON.stringify({motto:'Hello',bio:'Test blog',cv:'Test CV',pin:'',limit:6,cover:0,activity:true}))
  const lecture='csed232-lecture-8',lectureFile='_src/posts/'+lecture+'.md.enc'
  const meta={title:'Sample lecture',date:'2026-05-09',created:'2026-05-09 16:22:00',tag:'CSE',subject:'CSED232',summary:'Test summary',
   keywords:['소프트웨어'],series:'설계',part:8,customField:'retain this'}
  const source=Buffer.from('---\n'+JSON.stringify(meta)+'\n---\n## Exercise\n\nSample lecture body.')
  fs.writeFileSync(join(site,lectureFile),sealSource(lecture,source,sourceKey))
  fs.mkdirSync(join(src,'assets'))
  fs.mkdirSync(join(site,'assets'))
  seedSiteAssets(site)
  for(const f of ['assets/decrypt.mjs','assets/rich.mjs','assets/charts.mjs','assets/demo.mjs','assets/locked.js','assets/labs.js','render.mjs'])fs.copyFileSync(f,join(site,f))
  fs.writeFileSync(join(site,'protected-index.json'),'[]')
  fs.writeFileSync(join(site,'keep.txt'),'other')
  git('init','-b','master');git('add','.');git('commit','-m','Test site')
  git('clone','-q','--bare',site,remote)
  fs.mkdirSync(join(src,'.private/keys'),{recursive:true,mode:0o700})
  fs.writeFileSync(keyFile,sourceKey,{mode:0o600})
  const backup=join(base,'private-backups')
  fs.mkdirSync(join(backup,'converted'),{recursive:true})
  fs.mkdirSync(join(backup,'secret-images'))
  fs.writeFileSync(join(backup,'visibility.json'),JSON.stringify({protected:[12,14],private:[13,15]}))
  for(const i of [12,13,14,15]){
   fs.writeFileSync(join(backup,'converted',i+'.json'),JSON.stringify({title:'잠긴 글 '+i,date:'2026-02-20',body:secret+' ![사진](./media/p'+i+'-01.webp)',images:1}))
   fs.writeFileSync(join(backup,'secret-images','p'+i+'-01.webp'),Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64'))
  }
  process.chdir(src)
  const send=desk(()=>{},remote)
  await t.test('Native engine returns one response through an aliased entry path',()=>{
   const alias=join(base,'Editor link.mjs')
   fs.symlinkSync(fileURLToPath(new URL('./engine.mjs',import.meta.url)),alias)
   const call=()=>execFileSync(process.execPath,[alias],{cwd:src,input:'{"action":"list","startup":true,"id":11}\n',encoding:'utf8',timeout:8000})
    .trim().split('\n').map(s=>JSON.parse(s))
   const log=call()
   assert.deepEqual(log.filter(o=>o.backup!==undefined).map(o=>o.backup),[false,false,true,false])
   const replies=log.filter(o=>o.id)
   assert.equal(replies.length,1)
   assert.equal(replies[0].id,11)
   assert.equal(replies[0].value.items.length,5)
   assert.equal(replies[0].value.backupAvailable,true)
   const folder=join(backup,'converted')
   fs.renameSync(folder,folder+'.bak')
   try{
    const failed=call()
    assert.equal(failed.filter(o=>o.backup!==undefined).at(-1).backup,true)
    const failure=failed.find(o=>o.id)
    assert.equal(failure.ok,false)
    assert.match(failure.error,/백업/)
    assert.ok(!failure.error.includes(base))
   }finally{fs.renameSync(folder+'.bak',folder)}
  })
  const rows=await send({action:'list'})
  assert.equal(rows.items.length,5)
  assert.equal(rows.items.find(p=>p.key==='p02').rev,0)
  await t.test('A missing or wrong source key and damaged ciphertext stop publication before any push',async()=>{
   const {config,version}=await send({action:'home'})
   const apply=target=>publishHome({...config,motto:'Should never go live'},version,undefined,target)
   const before=head(),bytes=blob(lectureFile)
   assert.deepEqual(get('_src/posts/'+lecture+'.md'),source)
   try{
    fs.unlinkSync(keyFile)
    assert.throws(()=>apply(remote),/원고 암호화 키/)
    fs.writeFileSync(keyFile,randomBytes(32),{mode:0o600})
    assert.throws(()=>apply(remote),/원고 암호화 키/)
   }finally{fs.writeFileSync(keyFile,sourceKey,{mode:0o600})}
   assert.equal(head(),before)
   assert.deepEqual(blob(lectureFile),bytes)
   // Only a separate, expendable remote receives the damaged fixture.
   const broken=join(base,'broken.git'),path=join(site,lectureFile)
   try{
    fs.writeFileSync(path,bytes.subarray(0,bytes.length-16))
    git('commit','-m','Damaged fixture','--',lectureFile)
    git('clone','-q','--bare',site,broken)
    const revision=()=>git('--git-dir',broken,'rev-parse','master').toString().trim()
    const initial=revision()
    assert.throws(()=>apply(broken),/원고 암호화 키/)
    assert.equal(revision(),initial)
   }finally{fs.writeFileSync(path,bytes)}
  })
  const original=await send({action:'open',key:'p01'})
  const pass=crypto.randomUUID(),next=crypto.randomUUID()
  const publish=(key,pass,rev)=>send({action:'publish',key,pass,confirm:pass,rev})
  const publicScope={visibility:'public',secret:false}
  const publishPublic=(key,rev)=>send({action:'publish',key,rev,confirmExposure:true})
  const save=input=>send({action:'save',input})
  const richBody=(...children)=>JSON.stringify({v:1,children})
  await t.test('Bulk migration requires explicit unpublished originals and matches saved revisions',async()=>{
   const original=await send({action:'open',key:'p02'})
   const entry={...original,tag:'',summary:'',format:'rich',body:richBody(
    {tag:'p',children:['수정한 글']},{tag:'img',src:'./media/p14-01.webp',alt:'이전 원본',width:100}
   )}
   const batch=input=>send({action:'publishBatch',input})
   const a={key:'p02',pass,confirm:pass,rev:0},b={key:'s02',pass:next,confirm:next,rev:0}
   const before=head()
   await assert.rejects(batch([]),/미발행/)
   await assert.rejects(batch([a,a]),/미발행/)
   await assert.rejects(batch([a,{...b,key:'a-csed232-lecture-8'}]),/미발행/)
   await assert.rejects(batch([a,{...b,confirm:pass}]),/비밀번호/)
   const saved=await save(entry)
   assert.ok(Number.isSafeInteger(saved.updated))
   assert.equal(saved.updated,(await send({action:'open',key:a.key})).updated)
   await assert.rejects(batch([a,b]),/바뀌었습니다/)
   const revisions=await send({action:'history',key:a.key})
   assert.deepEqual(revisions.items.map(r=>r.rev),[0])
   const prior=await send({action:'revision',key:a.key,rev:0})
   assert.deepEqual(prior.images,original.images)
   assert.equal(prior.body,original.body)
   assert.equal(prior.format??'markdown','markdown')
   assert.equal((await send({action:'open',key:a.key})).body,entry.body)
   assert.equal(head(),before)
   const submitting=batch([{...a,rev:saved.rev},b])
   await assert.rejects(save({...entry,rev:saved.rev}),/다른 창/)
   const result=await submitting
   assert.equal(result.unchanged,false)
   assert.deepEqual(result.items.map(p=>p.rev),[2,1])
   assert.equal(git('--git-dir',remote,'rev-parse','master^').toString().trim(),before)
   assert.deepEqual(git('--git-dir',remote,'diff','--name-only',before,'master').toString().trim().split('\n'),
    ['protected-index.json','sealed/p02.bin','sealed/s02.bin'])
   const [converted]=await decrypt(a.key,get('sealed/p02.bin'),pass)
   assert.equal(converted.body,entry.body)
   assert.equal(converted.format,'rich')
   assert.deepEqual(converted.images,original.images)
   const privatePost=(await decrypt(b.key,get('sealed/s02.bin'),next))[0]
   assert.equal(privatePost.title,'잠긴 글 15')
   assert.deepEqual(Object.keys(privatePost.images),['./media/p15-01.webp'])
   await assert.rejects(decrypt(b.key,get('sealed/s02.bin'),pass))
   await assert.rejects(batch([b]),/미발행/)
   // Simulate a lost response after the server committed, before the Mac
   // recorded the final state. Matching content can be acknowledged in place.
   const after=head(),path='.private/studio/drafts/s02.json'
   const {version}=JSON.parse(fs.readFileSync(path))
   fs.unlinkSync(path)
   await assert.rejects(batch([b]),/다른 버전/)
   fs.writeFileSync('.private/studio/s02.pending.json',JSON.stringify({name:'sealed/s02.bin',expected:null,version}))
   await assert.rejects(batch([{...b,pass,confirm:pass}]),/개별 확인/)
   assert.equal((await batch([b])).unchanged,true)
   assert.equal(fs.existsSync('.private/studio/s02.pending.json'),false)
   assert.equal(head(),after)
   assert.equal((await send({action:'open',key:b.key})).live,true)
  })
  await t.test('Local autosaves retain bounded revisions and reject missing or remote photos',async()=>{
   const before=head(),draft=await send({action:'new'})
   const edited={...draft,secret:true,visibility:'protected',title:'원고',body:''}
   for(let i=0;i<9;i++){
    edited.body='본문 '+i
    edited.rev=(await save(edited)).rev
   }
   const {key}=edited
   const {items}=await send({action:'history',key})
   assert.deepEqual(items.map(r=>r.rev),[8,7,6,5,4,1])
   assert.equal((await send({action:'revision',key,rev:8})).body,'본문 7')
   await assert.rejects(send({action:'revision',key,rev:'../profile'}),/저장 기록/)
   for(const body of ['![원격][img]\n\n[img]: https://example.invalid/photo.png','![없음](./media/p999-01.webp)']){
    edited.rev=(await save({...edited,body})).rev
    await assert.rejects(publish(key,pass,edited.rev),/사진/)
   }
   assert.equal(head(),before)
  })
  await assert.rejects(save({...original,secret:false}),/공개 범위/)
  await assert.rejects(send({action:'publish',key:'p01',pass,confirm:next}),/비밀번호/)
  const first=await publish('p01',pass)
  assert.equal(first.link,'https://qxxiit.github.io/locked.html#p01')
  const bytes=get('sealed/p01.bin')
  const changed=git('--git-dir',remote,'diff','--name-only','master^','master').toString().trim().split('\n')
  assert.deepEqual(changed,['protected-index.json','sealed/p01.bin'])
  assert.ok(!bytes.includes(secret)&&!bytes.includes(pass))
  const [p]=await decrypt('p01',bytes,pass)
  assert.equal(p.body,original.body)
  assert.deepEqual(p.images,original.images)
  assert.equal((await publish('p01',next,first.rev)).unchanged,false)
  await assert.rejects(decrypt('p01',get('sealed/p01.bin'),pass))
  assert.equal((await decrypt('p01',get('sealed/p01.bin'),next))[0].title,original.title)
  await publish('s01',pass)
  const a=await send({action:'new'})
  const edited={...a,...publicScope,title:'테스트 수식',body:'$2+2=4$',slug:'first-public-post'}
  const draft=await save(edited)
  await assert.rejects(save(edited),/다른 창/)
  await assert.rejects(publish(a.key,undefined,draft.rev),/동의/)
  const firstPublic=await publishPublic(a.key,draft.rev)
  assert.equal(firstPublic.unchanged,false)
  const firstSource='_src/posts/'+edited.slug+'.md',firstBytes=blob(firstSource+'.enc')
  assert.ok(!firstBytes.includes(edited.title)&&!firstBytes.includes(edited.body))
  assert.ok(get(firstSource).includes(edited.body))
  const postHead=head()
  const repeated=await publish(a.key,undefined,firstPublic.rev)
  assert.equal(repeated.unchanged,true)
  assert.equal(repeated.link,firstPublic.link)
  assert.equal(head(),postHead)
  assert.equal(fs.existsSync('.private/studio/'+a.key+'.pending.json'),false)
  assert.equal((await send({action:'open',key:a.key})).unchanged,undefined)
  assert.deepEqual(blob(firstSource+'.enc'),firstBytes)
  assert.ok(get('first-public-post.html').includes('katex'))
  assert.ok(get('sitemap.xml').includes('first-public-post.html'))
  assert.ok(get('search.js').includes('2+2=4'))
  assert.ok(!get('search.js').includes(secret))
  for(const f of ['notes.html','catalog.js','index.html']){
   const page=get(f).toString()
   assert.ok(page.includes('테스트 수식')&&!page.includes(secret)&&!page.includes('잠긴 글 12'))
  }
  const home=await send({action:'home'})
  assert.equal(home.pins.some(p=>p.title===original.title),false)
  const prefs={...home.config,motto:'Hello from home',pin:edited.slug,cv:'## Education\n\nUpdated CV'}
  const saved=await send({action:'saveHome',input:prefs,rev:home.rev})
  await assert.rejects(send({action:'publishHome',input:prefs,rev:home.rev}),/다른 창/)
  const liveHome=await send({action:'publishHome',input:prefs,rev:saved.rev})
  assert.equal(liveHome.unchanged,false)
  const homeHead=head()
  assert.equal((await send({action:'publishHome',input:prefs,rev:liveHome.rev})).unchanged,true)
  assert.equal(head(),homeHead)
  assert.equal(fs.existsSync('.private/studio/home.pending.json'),false)
  assert.equal((await send({action:'home'})).unchanged,undefined)
  assert.deepEqual(blob(firstSource+'.enc'),firstBytes)
  assert.ok(get('index.html').includes('Hello from home'))
  assert.ok(get('cv.html').includes('Updated CV'))
  assert.ok(get('feed.xml').includes(edited.title))
  assert.ok(!get('feed.xml').includes(secret))
  assert.ok(!get('index.html').includes(secret))
  const existing=await send({action:'open',key:'a-csed232-lecture-8'})
  assert.deepEqual(existing.keywords,['소프트웨어'])
  assert.equal(existing.series,'설계')
  assert.equal(existing.part,8)
  // A legacy post has a custom field following its keywords. Generating its
  // missing page is a change, but must not reorder and reseal its frontmatter.
  const legacyBytes=blob(lectureFile)
  const rebuilt=await publish(existing.key,undefined,0)
  assert.equal(rebuilt.unchanged,false)
  assert.deepEqual(blob(lectureFile),legacyBytes)
  const legacyHead=head()
  assert.equal((await publish(existing.key,undefined,rebuilt.rev)).unchanged,true)
  assert.equal(head(),legacyHead)
  assert.deepEqual(blob(lectureFile),legacyBytes)
  const republished=JSON.parse(get('_src/posts/csed232-lecture-8.md').toString().split('\n')[1])
  assert.equal(republished.customField,'retain this')
  assert.deepEqual(republished.keywords,existing.keywords)
  await t.test('Edit publication day on an existing post without changing its body, address or KST time',async()=>{
   const key=existing.key,version=head(),old=get(lecture+'.html')
   const entry=await send({action:'open',key})
   const invalid=await save({...entry,date:'2027-02-29'})
   await assert.rejects(publish(key,undefined,invalid.rev),/날짜|발행일/)
   assert.equal(head(),version)
   const date='2032-02-29'
   const ready=await save({...entry,date,subject:'Life',rev:invalid.rev})
   assert.equal((await send({action:'open',key})).date,date)
   assert.deepEqual(get(lecture+'.html'),old)
   const result=await publish(key,undefined,ready.rev)
   assert.equal(result.link,'https://qxxiit.github.io/'+lecture+'.html')
   const md=get('_src/posts/'+lecture+'.md').toString()
   const meta=JSON.parse(md.split('\n')[1])
   assert.equal(meta.date,date)
   assert.equal(meta.created,date+' 16:22:00')
   assert.equal(md.slice(md.indexOf('\n---\n')+5),entry.body)
   assert.ok(get(lecture+'.html').includes(date))
   const cards=JSON.parse(get('catalog.js').toString().slice('window.catalog='.length,-1)).filter(p=>p.slug)
   assert.equal(cards[0].slug,lecture)
   assert.equal(cards[0].date,date)
   assert.ok(get('about.html').includes('datetime="'+date+'"'))
   assert.ok(get('feed.xml').includes(new Date(date+'T16:22:00+09:00').toUTCString()))
   const restore=await save({...entry,rev:result.rev})
   await publish(key,undefined,restore.rev)
   assert.ok(get(lecture+'.html').includes(entry.date))
  })
  assert.ok(get('index.html').includes('Hello from home'))
  const b=await send({action:'new'})
  const hidden=await save({...b,secret:true,visibility:'protected',title:'비밀 초안',body:'테스트'})
  await publish(b.key,next,hidden.rev)
  assert.deepEqual(JSON.parse(get('protected-index.json')).sort(),[b.key,'p01','p02','s01','s02'].sort())
  assert.equal(get('keep.txt').toString(),'other')
  const file='.private/studio/drafts/p01.json'
  const state=JSON.parse(fs.readFileSync(file));state.version='0'.repeat(40)
  fs.writeFileSync(file,JSON.stringify(state))
  await assert.rejects(publish('p01',pass,state.rev),/다른 버전/)
  await t.test('Plain text drafts preserve literal lines through public and locked publication',async()=>{
   // Existing clients omit format and continue to publish Markdown.
   assert.equal(a.format??'markdown','markdown')
   assert.match(get('first-public-post.html').toString(),/class="katex"/)
   const plain=await send({action:'new',format:'text'})
   assert.equal(plain.format,'text')
   const firstLine='아침 메모',body=firstLine+'\n# 목차\n**그대로** $x+1$'
   const slug='plain-text-note',before=head()
   assert.equal(plain.visibility,'private')
   await save({...plain,...publicScope,format:'text',body,slug})
   const open=()=>send({action:'open',key:plain.key})
   const saved=await open()
   assert.equal(saved.format,'text')
   assert.equal(saved.body,body)
   assert.equal(saved.title,'')
   const row=(await send({action:'list'})).items.find(p=>p.key===plain.key)
   assert.equal(row.suggestedTitle,firstLine)
   await assert.rejects(publishPublic(plain.key,saved.rev),/제목/)
   assert.equal(head(),before)
   const titled=await save({...saved,title:'확정한 제목',format:'text'})
   await publishPublic(plain.key,titled.rev)
   const raw=get('_src/posts/'+slug+'.md').toString()
   assert.equal(JSON.parse(raw.split('\n')[1]).format,'text')
   assert.equal(raw.slice(raw.indexOf('\n---\n')+5),body)
   const html=get(slug+'.html').toString()
   assert.ok(html.replace(/<br\s*\/?>\n?/gi,'\n').replace(/<[^>]+>/g,'').includes(body))
   await save({...await open(),format:'markdown'})
   const changed=await open()
   assert.equal(changed.format,'markdown')
   assert.equal(changed.body,body)
   assert.equal(get('_src/posts/'+slug+'.md').toString(),raw)

   const privateDraft=await send({action:'new',format:'text'})
   const title='비공개 제목 '+crypto.randomUUID(),marker='개인 원고 '+crypto.randomUUID()
   const lockedBody=marker+'\n**메모**\n![그대로](https://example.invalid/photo.png)'
   const locked=await save({...privateDraft,secret:true,visibility:'protected',format:'text',title,body:lockedBody})
   await publish(privateDraft.key,pass,locked.rev)
   const bin='sealed/'+privateDraft.key+'.bin'
   const paths=git('--git-dir',remote,'diff','--name-only','master^','master').toString().trim().split('\n')
   assert.deepEqual(paths,['protected-index.json',bin])
   for(const bytes of [...paths.map(path=>get(path)),git('--git-dir',remote,'log','-1','--format=%B')]){
    assert.ok(!bytes.includes(title)&&!bytes.includes(marker)&&!bytes.includes(pass))
   }
   const [record]=await decrypt(privateDraft.key,get(bin),pass)
   assert.equal(record.format,'text')
   assert.equal(record.title,title)
   assert.equal(record.body,lockedBody)
  })
  await t.test('Rich formats survive revision, publication, reopening and encryption',async()=>{
   const draft=await send({action:'new',format:'rich'})
   assert.equal(draft.format,'rich')
   assert.deepEqual(JSON.parse(draft.body),{v:1,children:[]})
   const before=head(),slug='rich-manuscript',title='서식과 실험'
   const open=()=>send({action:'open',key:draft.key})
   assert.equal(draft.visibility,'private')
   const blank=await save({...draft,...publicScope,title,slug})
   await assert.rejects(publishPublic(draft.key,blank.rev),/본문/)
   await assert.rejects(save({...await open(),body:richBody({tag:'script'})}),/서식/)
   assert.equal((await open()).rev,blank.rev)
   for(const src of ['https://example.invalid/a.png','attachment:012345abcdef','./media/p999-01.webp']){
    const saved=await save({...await open(),body:richBody({tag:'img',src})})
    await assert.rejects(publishPublic(draft.key,saved.rev),/사진/)
   }
   assert.equal(head(),before)
   const photo={tag:'img',src:'data:image/webp;base64,'+original.images['./media/p12-01.webp'],alt:'실험',width:60}
   const examples=[
    {tag:'demo',kind:'CompareDemo',curves:[{name:'f',expression:'x'},{name:'g',expression:'x^2'}],xmin:-2,xmax:2,params:[]},
    {tag:'demo',kind:'PlotDemo',expression:'a*sin(x)',xmin:-3,xmax:3,params:[{name:'a',min:-5,max:5,step:.1,value:1.1}]},
    {tag:'demo',kind:'QuizDemo',question:'1 + 1?',choices:['1','2'],answer:1,explanation:'하나 더하기 하나'},
    {tag:'demo',kind:'StepsDemo',steps:[{title:'시작',body:'첫 단계'},{title:'계속',body:'다음 단계'}]}
   ]
   const body=richBody({tag:'h2',children:['연구 노트']},{tag:'p',children:[{tag:'strong',children:['한글 문단']}]},...examples,
    {tag:'table',children:[{tag:'tr',children:[{tag:'td',children:['결과']}]}]},
    {tag:'math',tex:'x^2',block:true},photo,{tag:'demo',kind:'DenoiseDemo'},
    {tag:'chart',kind:'bar',title:'데이터',labels:['A','B'],series:[{name:'y',values:[4,9]}]})
   const untitled=await save({...await open(),title:'',body})
   assert.equal((await send({action:'list'})).items.find(p=>p.key===draft.key).suggestedTitle,'연구 노트')
   const titled=await save({...await open(),title})
   const revision=await send({action:'revision',key:draft.key,rev:untitled.rev})
   assert.equal(revision.body,body)
   assert.equal(revision.format,'rich')
   await publishPublic(draft.key,titled.rev)
   const raw=get('_src/posts/'+slug+'.md').toString()
   assert.equal(JSON.parse(raw.split('\n')[1]).format,'rich')
   assert.equal(raw.slice(raw.indexOf('\n---\n')+5),body)
   const html=get(slug+'.html').toString()
   assert.ok(html.includes('src="'+photo.src+'" width="1" height="1"'))
   for(const demo of examples)assert.ok(html.includes('data-kind="'+demo.kind+'"'))
   for(const fragment of ['<strong>한글 문단</strong>','<table','katex','data-kind="DenoiseDemo"','데이터',photo.src])assert.ok(html.includes(fragment),fragment)
   assert.ok(get('search.js').includes('한글 문단'))
   assert.ok(!get('search.js').includes(photo.src))
   assert.equal((await open()).format,'rich')
   assert.equal((await open()).body,body)

   const privateDraft=await send({action:'new',format:'rich'})
   const marker=crypto.randomUUID(),privateTitle=crypto.randomUUID()
   const lockedBody=richBody({tag:'p',children:[marker]},photo,...examples)
   const bad=await save({...privateDraft,secret:true,visibility:'protected',title:privateTitle,body:richBody({tag:'img',src:'./media/p14-01.webp'})})
   await assert.rejects(publish(privateDraft.key,pass,bad.rev),/사진/)
   const locked=await save({...privateDraft,rev:bad.rev,secret:true,visibility:'protected',title:privateTitle,body:lockedBody})
   await publish(privateDraft.key,pass,locked.rev)
   const bin='sealed/'+privateDraft.key+'.bin'
   const paths=git('--git-dir',remote,'diff','--name-only','master^','master').toString().trim().split('\n')
   assert.deepEqual(paths,['protected-index.json',bin])
   for(const path of paths){
    const content=get(path)
    assert.ok(!content.includes(marker)&&!content.includes(privateTitle)&&!content.includes(pass))
   }
   const [record]=await decrypt(privateDraft.key,get(bin),pass)
   assert.equal(record.format,'rich')
   assert.equal(record.title,privateTitle)
   assert.equal(record.body,lockedBody)
   assert.deepEqual(record.images,{})
  })
  const open=key=>send({action:'open',key})
  const changeScope=async(key,visibility,extra={})=>{
   const doc=await open(key)
   return save({...doc,visibility,secret:visibility!=='public',...extra})
  }
  const commitScope=(key,rev,pass,flags={})=>send({action:'publish',key,pass,confirm:pass,rev,...flags})
  await t.test('Post options survive autosave, history, legacy clients and transitions without leaking locked metadata',async()=>{
   const draft=await send({action:'new'}),{key,slug}=draft
   const uid=crypto.randomUUID().slice(0,12)
   const base={series:'시리즈 '+uid,part:4,keywords:['#실습 '+uid,' #FFT ','fft'],showToc:false,showHits:false}
   const expected={...base,keywords:['실습 '+uid,'FFT']}
   const check=(post,options=expected)=>{
    for(const field of Object.keys(options))assert.deepEqual(post[field],options[field],field)
   }
   const defaults={keywords:[],series:'',part:null,showToc:true,showHits:true}
   check(draft,defaults)
   const first={...draft,...publicScope,title:'속성 테스트',body:'본문',...base,summary:'요약 '+uid,tag:'분류 '+uid,subject:'주제 '+uid}
   const firstSave=await save(first)
   check(firstSave);check(await open(key))
   const row=(await send({action:'list'})).items.find(p=>p.key===key)
   check(row)
   for(const prop of ['tag','subject','summary'])assert.equal(row[prop],first[prop])
   for(const change of [{part:-1},{keywords:['x'.repeat(33)]},{showHits:'false'}]){
    await assert.rejects(save({...first,rev:firstSave.rev,...change}),/회차|태그|조회수/)
   }
   assert.equal((await open(key)).rev,firstSave.rev)
   const legacy={...first,rev:firstSave.rev,title:'본문 수정'}
   for(const field of Object.keys(expected))delete legacy[field]
   const second=await save(legacy)
   check(second)
   check((await send({action:'history',key})).items[0])
   check(await send({action:'revision',key,rev:firstSave.rev}))
   const published=await publishPublic(key,second.rev)
   const source='_src/posts/'+slug+'.md'
   const header=()=>JSON.parse(get(source).toString().split('\n')[1])
   check(header())
   const initialBytes=blob(source+'.enc')
   const cleared=await save({...await open(key),...defaults,rev:published.rev})
   await publish(key,undefined,cleared.rev)
   assert.notDeepEqual(blob(source+'.enc'),initialBytes)
   for(const field of Object.keys(defaults))assert.ok(!Object.hasOwn(header(),field))
   const restored=await save({...await open(key),...base})
   await publish(key,undefined,restored.rev)
   assert.notDeepEqual(blob(source+'.enc'),initialBytes)
   check(header())
   let prior='public'
   for(const scope of ['protected','private']){
    const staged=await changeScope(key,scope)
    const live=await commitScope(key,staged.rev,next,{confirmRelock:prior==='public'})
    const [record]=await decrypt(live.liveId,get('sealed/'+live.liveId+'.bin'),next)
    check(record);check(await open(key))
    for(const prop of ['tag','subject','summary'])assert.equal(record[prop],first[prop])
    absent(source);absent(slug+'.html')
    for(const file of ['search.js','index.html','notes.html','catalog.js','feed.xml','sitemap.xml','studio.html','protected-index.json']){
     assert.ok(!get(file).includes(uid),file)
    }
    assert.ok(!git('--git-dir',remote,'log','-1','--format=%B').includes(uid))
    prior=scope
   }
  })
  await t.test('Private → public → protected → private moves exactly one live copy and needs approval',async()=>{
   const key='s02',slug='from-private',src='_src/posts/'+slug+'.md'
   const before=head(),doc=await open(key),oldId=doc.liveId,image='media/p15-01.webp'
   assert.equal(doc.visibility,'private')
   assert.equal(doc.slugFixed,false)
   assert.equal(doc.prepared,false)
   const staged=await changeScope(key,'public',{slug})
   assert.equal(staged.visibility,'public')
   assert.equal(staged.liveVisibility,'private')
   assert.equal(staged.requiresExposureConsent,true)
   assert.equal(staged.link,doc.link)
   await assert.rejects(commitScope(key,staged.rev),/동의/)
   const second=await changeScope(key,'public')
   await assert.rejects(commitScope(key,second.rev),/동의/)
   assert.equal(head(),before);absent(src);absent(image)
   const exposed=await commitScope(key,second.rev,undefined,{confirmExposure:true})
   assert.equal(exposed.liveVisibility,'public')
   assert.equal(exposed.requiresExposureConsent,false)
   assert.equal(exposed.link,'https://qxxiit.github.io/'+slug+'.html')
   assert.equal(exposed.slugFixed,true)
   assert.ok(get(src).includes(doc.body))
   assert.equal(get(image).toString('base64'),doc.images['./'+image])
   assert.ok(get(slug+'.html').includes('src="./'+image+'" width="1" height="1"'))
   // Rebuilding the same article reads the image from Git, not its initial upload.
   const repeated=await publish(key,undefined,exposed.rev)
   assert.equal(repeated.unchanged,true)
   assert.ok(get(slug+'.html').includes('src="./'+image+'" width="1" height="1"'))
   assert.ok(!JSON.parse(get('protected-index.json')).includes(oldId))
   absent('sealed/'+oldId+'.bin')
   assert.equal(get('catalog.js').includes(doc.title),true)
   const ready=await changeScope(key,'protected',{slug:'should-not-change'})
   assert.equal(ready.slug,slug)
   assert.equal(ready.link,exposed.link)
   assert.equal((await open(key)).visibility,'protected')
   await assert.rejects(commitScope(key,ready.rev,next),/Git 기록/)
   const published=await commitScope(key,ready.rev,next,{confirmRelock:true})
   assert.equal(published.liveVisibility,'protected')
   assert.equal(published.key,key)
   assert.match(published.liveId,/^p[a-f0-9]{24}$/)
   assert.ok(!published.link.includes(slug))
   const path='sealed/'+published.liveId+'.bin'
   const [record]=await decrypt(published.liveId,get(path),next)
   assert.equal(record.body,doc.body)
   assert.deepEqual(record.images,doc.images)
   absent(slug+'.html');absent(src);absent(image)
   for(const file of ['search.js','index.html','notes.html','feed.xml','catalog.js','sitemap.xml','research.html','playground.html','studio.html','about.html']){
    const bytes=get(file)
    assert.ok(!bytes.includes(doc.title)&&!bytes.includes(slug)&&!bytes.includes(secret),file)
   }
   const again=await changeScope(key,'private')
   assert.equal(again.link,published.link)
   const locked=await commitScope(key,again.rev,pass)
   assert.match(locked.liveId,/^s[a-f0-9]{24}$/)
   assert.equal(locked.key,key)
   assert.equal((await open(key)).link,locked.link)
   absent(path)
   const ids=JSON.parse(get('protected-index.json'))
   assert.ok(ids.includes(locked.liveId)&&!ids.includes(published.liveId))
   const bytes=get('sealed/'+locked.liveId+'.bin')
   await assert.rejects(decrypt(locked.liveId,bytes,next))
   assert.equal((await decrypt(locked.liveId,bytes,pass))[0].title,doc.title)
   const backed=await changeScope(key,'protected')
   assert.equal(backed.liveVisibility,'private')
   const restored=await changeScope(key,'private')
   assert.equal(restored.link,locked.link)
   assert.equal((await open(key)).lockId,locked.liveId)
  })
  await t.test('New drafts default to private and keep that scope on reopen and publication',async()=>{
   const item=await send({action:'new'})
   assert.equal(item.visibility,'private')
   assert.equal(item.secret,true)
   assert.equal(item.group,'비공개')
   assert.equal((await desk(()=>{},remote)({action:'open',key:item.key})).visibility,'private')
   const change=await save({...item,title:'잠긴 기록',body:'안녕하세요'})
   assert.equal(change.liveVisibility,null)
   const beforePublish=head()
   await assert.rejects(commitScope(item.key,change.rev),/비밀번호/)
   assert.equal(head(),beforePublish)
   const result=await commitScope(item.key,change.rev,pass)
   assert.equal(result.liveVisibility,'private')
   assert.match(result.liveId,/^s[a-f0-9]{24}$/)
   const reloaded=await open(item.key)
   assert.equal(reloaded.liveId,result.liveId)
   assert.equal(reloaded.link,result.link)
   const before=head(),request=await changeScope(item.key,'public')
   await assert.rejects(commitScope(item.key,request.rev),/동의/)
   assert.equal(before,head())
   assert.ok(!get('search.js').includes(item.slug))
  })
  await t.test('Page edits publish all five pages using only published metadata, never a newer draft',async()=>{
   const base=await open(a.key)
   const hiddenTitle='초안 '+crypto.randomUUID()
   await save({...base,title:hiddenTitle,tag:'draft tag',subject:'draft subject',date:'2035-01-03',summary:'draft summary'})
   const home=await send({action:'home'})
   const {title,tag,subject,date,slug,summary}=base
   assert.deepEqual(home.pins.find(post=>post.slug===slug),{title,tag,subject,date,slug,summary})
   assert.ok(!JSON.stringify(home.pins).includes(hiddenTitle))
   const input=structuredClone(home.config)
   const keys=['about','research','notes','playground','studio']
   for(const name of keys)input.pages[name].body='Page copy for '+name
   input.pages.research.order=[slug]
   input.pages.about.hidden=[slug]
   input.pages.playground.order=[slug]
   input.pages.playground.captions[slug]={title:'An interactive example',summary:'Adjust the inputs.'}
   input.pages.notes.order=['csed232-lecture-8',slug]
   input.motto=''
   input.homepage.activityTitle='Public activity'
   input.homepage.recentTitle='Notes & articles'
   input.pages.research.projects=[{title:'Working model',tag:'Code',summary:'Research preview',url:'https://example.org/model',img:''}]
   const unpublished=await send({action:'new'})
   const previous=head()
   for(const [field,bad] of [['order',unpublished.slug],['hidden','p01']]){
    const invalid=structuredClone(input)
    invalid.pages.about[field]=[bad]
    await assert.rejects(send({action:'saveHome',input:invalid,rev:home.rev}),/페이지/)
    // Bypass the local picker to simulate another Mac withdrawing the post.
    assert.throws(()=>publishHome(invalid,home.version,undefined,remote),/페이지/)
   }
   for(const bad of ['../outside',unpublished.slug,'s01']){
    const invalid=structuredClone(input)
    invalid.pages.playground.captions[bad]={title:'Must not publish'}
    await assert.rejects(send({action:'saveHome',input:invalid,rev:home.rev}),/페이지/)
    assert.throws(()=>publishHome(invalid,home.version,undefined,remote),/페이지/)
   }
   for(const workLimit of [0,13,1.5]){
    const invalid={...input,homepage:{...input.homepage,workLimit}}
    await assert.rejects(send({action:'saveHome',input:invalid,rev:home.rev}),/페이지/)
   }
   const invalid=structuredClone(input)
   invalid.pages.research.projects[0].url='javascript:void(0)'
   await assert.rejects(send({action:'saveHome',input:invalid,rev:home.rev}),/페이지/)
   const draft=await send({action:'saveHome',input,rev:home.rev})
   assert.equal(head(),previous)
   assert.equal((await send({action:'home'})).config.pages.about.body,input.pages.about.body)
   await send({action:'publishHome',input,rev:draft.rev})
   // Updating the index after other posts and a layout change must preserve
   // the image size hints on previously published articles.
   assert.match(get('rich-manuscript.html').toString(),/<img loading="lazy" [^>]*width="1" height="1"/)
   for(const name of keys){
    const html=get(name+'.html').toString()
    assert.ok(html.includes(input.pages[name].body),name)
    assert.ok(!html.includes(secret)&&!html.includes(hiddenTitle),name)
   }
   assert.ok(get('research.html').includes('Working model'))
   assert.ok(get('catalog.js').includes('Working model'))
   const front=get('index.html').toString()
   assert.ok(front.includes('Public activity')&&front.includes('Notes &amp; articles'))
   assert.ok(!front.includes('Hello from home'))
   assert.ok(get('playground.html').includes('An interactive example'))
   assert.ok(get('playground.html').includes('Adjust the inputs.'))
   assert.ok(get('notes.html').includes(title))
   const indexed=JSON.parse(get('catalog.js').toString().slice('window.catalog='.length,-1)).find(post=>post.slug===slug)
   assert.equal(indexed.title,title)
   assert.deepEqual(indexed.aliases,['An interactive example'])
   for(const name of ['feed.xml','notes.html',slug+'.html','_src/posts/'+slug+'.md']){
    assert.ok(!get(name).includes('An interactive example'),name)
   }
   assert.ok(!get('_src/home.json').includes(hiddenTitle))
   assert.equal(get('keep.txt').toString(),'other')
  })
  await t.test('Withdrawing a pinned post cleans all placements and preserves unsent page edits',async()=>{
   const key=a.key
   const change=await changeScope(key,'private',{title:'Pending private title',summary:'Pending private text'})
   const publishedHome=await send({action:'home'})
   const visible=publishedHome.pins.find(p=>p.slug===edited.slug)
   assert.equal(visible.title,edited.title)
   assert.equal(visible.summary,edited.summary)
   assert.ok(!JSON.stringify(publishedHome.pins).includes('Pending private'))
   const input=structuredClone(publishedHome.config)
   input.pages.about.body='Unpublished page draft'
   input.pages.studio.order=[edited.slug]
   await send({action:'saveHome',input,rev:publishedHome.rev})
   const before=await send({action:'home'})
   assert.equal(before.config.pin,edited.slug)
   const result=await commitScope(key,change.rev,next,{confirmRelock:true})
   assert.equal(result.liveVisibility,'private')
   assert.ok(!get('index.html').includes(edited.title))
   assert.equal(JSON.parse(get('_src/home.json')).pin,'')
   const after=await send({action:'home'})
   assert.equal(after.config.pin,'')
   const remoteConfig=JSON.parse(get('_src/home.json'))
   assert.ok(!JSON.stringify(remoteConfig.pages).includes(edited.slug))
   assert.ok(!JSON.stringify(after.config.pages).includes(edited.slug))
   assert.deepEqual(remoteConfig.pages.playground.captions,{})
   assert.deepEqual(after.config.pages.playground.captions,{})
   assert.ok(!get('playground.html').includes('An interactive example'))
   assert.deepEqual(after.config.pages.notes.order,['csed232-lecture-8'])
   assert.equal(after.draft,true)
   assert.equal(after.config.pages.about.body,input.pages.about.body)
   assert.equal(remoteConfig.pages.about.body,publishedHome.config.pages.about.body)
   assert.equal(after.version,git('--git-dir',remote,'rev-parse','master:_src/home.json').toString().trim())
   assert.equal(after.rev,before.rev+1)
   assert.ok(!after.pins.some(x=>x.slug===edited.slug))
   assert.equal(after.config.motto,before.config.motto)
   await assert.rejects(send({action:'publishHome',rev:before.rev,input:before.config}),/다른 창/)
  })
  await t.test('Changing an originally fixed public entry does not leak the old slug via the lock ID',async()=>{
   const slug='csed232-lecture-8',key='a-'+slug
   const entry=await open(key)
   assert.equal(entry.slugFixed,true)
   assert.equal(entry.visibility,'public')
   const change=await changeScope(key,'protected')
   const live=await commitScope(key,change.rev,next,{confirmRelock:true})
   assert.match(live.liveId,/^p[a-f0-9]{24}$/)
   assert.ok(!live.link.includes(slug))
   const encrypted=get('sealed/'+live.liveId+'.bin')
   assert.equal((await decrypt(live.liveId,encrypted,next))[0].body,entry.body)
   absent(slug+'.html');absent('_src/posts/'+slug+'.md')
   assert.deepEqual(JSON.parse(get('_src/home.json')).pages.notes.order,[])
   assert.deepEqual((await send({action:'home'})).config.pages.notes.order,[])
   const alias='CSE/2026-05-09-CSED232-Principles-of-Software-Construction/index.html'
   absent(alias)
   const restore=await changeScope(key,'public')
   await assert.rejects(commitScope(key,restore.rev),/동의/)
   await commitScope(key,restore.rev,undefined,{confirmExposure:true})
   assert.ok(get(alias).includes(slug+'.html'))
   assert.ok(get(slug+'.html').includes(entry.title))
   absent('sealed/'+live.liveId+'.bin')
  })
  await t.test('Studio settings publish to the public page and catalog without altering hidden drafts',async()=>{
   const home=await send({action:'home'})
   assert.ok(home.config.studio.scores.length>=14)
   const input=structuredClone(home.config),intro='Piano, scores and art',title='정리한 악보'
   input.studio.intro=intro
   input.studio.scores[0].title=title
   const invalid=structuredClone(input)
   invalid.studio.scores[0].url='javascript:void(0)'
   await assert.rejects(send({action:'saveHome',rev:home.rev,input:invalid}),/Studio/)
   const before=head()
   const draft=await send({action:'saveHome',rev:home.rev,input})
   assert.equal(head(),before)
   const updated=await send({action:'publishHome',rev:draft.rev,input})
   assert.equal(updated.config.studio.intro,intro)
   assert.ok(get('studio.html').includes(intro))
   assert.ok(get('studio.html').includes(title))
   assert.ok(get('catalog.js').includes(title))
   assert.ok(!get('search.js').includes(secret))
  })
  await t.test('Studio thumbnails are added once, retained while referenced, and withdrawn only when unused',async()=>{
   const initial=await send({action:'home'})
   const config=structuredClone(initial.config)
   const bytes=Buffer.from(original.images['./media/p12-01.webp'],'base64')
   const file='media/studio-'+createHash('sha256').update(bytes).digest('hex')+'.webp'
   const picture={title:'새 그림',img:'data:image/webp;base64,'+bytes.toString('base64'),url:''}
   config.studio.art.unshift(picture)
   config.cover=0
   config.studio.music[0].img=picture.img
   const before=head()
   const draft=await send({action:'saveHome',input:config,rev:initial.rev})
   assert.equal(head(),before)
   absent(file)
   const reopened=await desk(()=>{},remote)({action:'home'})
   assert.deepEqual(reopened.config.studio.art[0],picture)
   assert.deepEqual(reopened.config.studio.art.slice(1),initial.config.studio.art)
   picture.title='그림 제목 변경'
   let rev=draft.rev
   const apply=async input=>{rev=(await send({action:'publishHome',input,rev})).rev}
   await apply(config)
   assert.equal((await send({action:'home'})).covers[0],picture.title)
   assert.deepEqual(get(file),bytes)
   for(const name of ['studio.html','index.html']){
    const html=get(name).toString()
    assert.ok(html.includes(picture.title)&&html.includes('href="'+file+'"')&&!html.includes(picture.img),name)
   }
   assert.ok(get('catalog.js').includes(picture.title)&&get('catalog.js').includes(file))
   assert.equal(JSON.parse(get('_src/home.json')).studio.art[0].url,'')
   const withCV={...initial.config,cv:initial.config.cv+'\n\n[작품](https://qxxiit.github.io/'+file+')'}
   await apply(withCV)
   assert.deepEqual(get(file),bytes)
   const post=await send({action:'new'})
   const saved=await save({...post,...publicScope,title:'사진 링크',body:'[작품](https://qxxiit.github.io/'+file+')'})
   await publishPublic(post.key,saved.rev)
   await apply(initial.config)
   assert.deepEqual(get(file),bytes)
   const removed=await save({...await open(post.key),body:'링크 제거'})
   await publish(post.key,undefined,removed.rev)
   await apply({...initial.config,motto:'Updated after artwork removal'})
   absent(file)
   assert.equal(get('keep.txt').toString(),'other')
  })
  const restart=()=>desk(()=>{},remote)
  async function loseAcknowledgement(t,key,request){
   const rename=fs.renameSync
   const failure=t.mock.method(fs,'renameSync',(source,target)=>{
    if(target==='.private/studio/drafts/'+key+'.json')throw Error('fixture: local acknowledgement interrupted')
    return rename(source,target)
   })
   try{await assert.rejects(request(),/local acknowledgement interrupted/)}
   finally{failure.mock.restore()}
   assert.ok(fs.existsSync('.private/studio/'+key+'.pending.json'))
  }
  await t.test('A lost first public acknowledgement cannot leave the old page live after a private publication',async t=>{
   const draft=await send({action:'new'}),{key,slug}=draft
   const body='First publication '+crypto.randomUUID(),newBody='Private revision '+crypto.randomUUID()
   const saved=await save({...draft,...publicScope,title:'Interrupted',body})
   await loseAcknowledgement(t,key,()=>publishPublic(key,saved.rev))
   const published=head(),receipt='.private/studio/'+key+'.pending.json'
   assert.ok(get(slug+'.html').includes(body))
   const reopened=await restart()({action:'open',key})
   assert.equal(reopened.pendingVisibility,'public')
   assert.ok(!reopened.live)
   const locked=await changeScope(key,'private',{body:newBody})
   assert.equal(locked.pendingVisibility,'public')
   await assert.rejects(commitScope(key,locked.rev,pass),/Git 기록/)
   assert.equal(head(),published)
   const result=await restart()({action:'publish',key,rev:locked.rev,pass,confirm:pass,confirmRelock:true})
   assert.equal(result.liveVisibility,'private')
   assert.equal(result.pendingVisibility,null)
   assert.equal(fs.existsSync(receipt),false)
   assert.equal(git('--git-dir',remote,'rev-parse','master^').toString().trim(),published)
   absent(slug+'.html');absent('_src/posts/'+slug+'.md')
   for(const file of ['search.js','index.html','notes.html','feed.xml','catalog.js','sitemap.xml']){
    const content=get(file)
    assert.ok(!content.includes(slug)&&!content.includes(body)&&!content.includes(newBody),file)
   }
   const [stored]=await decrypt(result.liveId,get('sealed/'+result.liveId+'.bin'),pass)
   assert.equal(stored.body,newBody)
   assert.equal((await open(key)).liveVisibility,'private')
  })
  await t.test('An interrupted initial URL is removed on rename, and an ambiguous receipt cannot delete or publish',async t=>{
   const draft=await send({action:'new'}),{key,slug}=draft
   const saved=await save({...draft,...publicScope,title:'Rename after failure',body:'Prior text'})
   await loseAcknowledgement(t,key,()=>publishPublic(key,saved.rev))
   const published=head(),receipt='.private/studio/'+key+'.pending.json'
   const prior=fs.readFileSync(receipt),nextSlug=slug+'-new'
   const edit=await changeScope(key,'public',{slug:nextSlug,body:'Next text'})
   for(const broken of ['{',JSON.stringify({...JSON.parse(prior),key:'different-post'})]){
    fs.writeFileSync(receipt,broken)
    assert.equal((await open(key)).body,'Next text')
    await assert.rejects(publishPublic(key,edit.rev),/이전 발행 주소/)
    assert.equal(fs.readFileSync(receipt,'utf8'),broken)
    assert.equal(head(),published)
   }
   const invalid=JSON.stringify({...JSON.parse(prior),version:'0'.repeat(40)})
   fs.writeFileSync(receipt,invalid)
   await assert.rejects(publishPublic(key,edit.rev),/이전 발행 결과/)
   assert.equal(fs.readFileSync(receipt,'utf8'),invalid)
   assert.equal(head(),published)
   absent(nextSlug+'.html')
   fs.writeFileSync(receipt,prior)
   const moved=await publishPublic(key,edit.rev)
   assert.equal(moved.liveSlug,nextSlug)
   absent(slug+'.html');absent('_src/posts/'+slug+'.md')
   assert.ok(get(nextSlug+'.html').includes('Next text'))
   assert.ok(!get('catalog.js').includes(slug+'.html'))
  })
  await t.test('A new public URL replaces an unacknowledged private destination only with approval',async t=>{
   const draft=await send({action:'new'}),{key,slug}=draft
   const saved=await save({...draft,title:'First private post',body:'Test post'})
   await loseAcknowledgement(t,key,()=>publish(key,pass,saved.rev))
   const name=JSON.parse(fs.readFileSync('.private/studio/'+key+'.pending.json')).name
   const id=name.slice('sealed/'.length,-4)
   assert.ok(JSON.parse(get('protected-index.json')).includes(id))
   const edit=await changeScope(key,'public')
   await assert.rejects(publish(key,undefined,edit.rev),/동의/)
   const result=await publishPublic(key,edit.rev)
   assert.equal(result.liveSlug,slug)
   absent(name)
   assert.ok(!JSON.parse(get('protected-index.json')).includes(id))
   assert.ok(get(slug+'.html').includes('Test post'))
  })
  const trash=(key,rev)=>send({action:'trash',key,rev,confirm:true})
  const inTrash=async(request,key,scope)=>{
   const list=await request({action:'list'})
   assert.ok(!list.items.some(row=>row.key===key))
   const rows=list.trash.filter(row=>row.key===key)
   assert.equal(rows.length,1)
   const [row]=rows
   assert.equal(row.liveVisibility,scope)
   assert.ok(Number.isSafeInteger(row.deletedAt)&&row.deletedAt>1e12)
   assert.ok(Number.isSafeInteger(row.rev))
   await assert.rejects(request({action:'open',key}))
   return row
  }
  const assertPurged=async key=>{
   const request=restart(),{items,trash}=await request({action:'list'})
   assert.ok(![...items,...trash].some(row=>row.key===key))
   await assert.rejects(request({action:'open',key}))
  }
  await t.test('Offline draft trash requires confirmation and current revisions, including after reopening',async()=>{
   const before=head(),offline=()=>desk(()=>{},join(base,'missing.git')),request=offline()
   const draft=await request({action:'new'}),{key}=draft
   const input={...draft,title:'초안 보존',body:'마지막 저장 내용'}
   const {rev}=await request({action:'save',input})
   await assert.rejects(request({action:'trash',key,rev}))
   await assert.rejects(request({action:'trash',key,rev:rev-1,confirm:true}))
   assert.equal((await open(key)).body,input.body)
   assert.equal((await request({action:'trash',key,rev,confirm:true})).key,key)
   const again=offline(),deleted=await inTrash(again,key,null)
   await assert.rejects(save({...input,rev}))
   await assert.rejects(again({action:'restoreTrash',key,rev:deleted.rev+1}))
   assert.equal((await again({action:'restoreTrash',key,rev:deleted.rev})).key,key)
   const restored=await open(key)
   assert.equal(restored.body,input.body)
   assert.ok(restored.draft&&!restored.live)
   await again({action:'trash',key,rev:restored.rev,confirm:true})
   const next=await inTrash(again,key,null)
   await assert.rejects(again({action:'purgeTrash',key,rev:next.rev}))
   await assert.rejects(again({action:'purgeTrash',key,rev:next.rev-1,confirm:true}))
   assert.equal((await again({action:'purgeTrash',key,rev:next.rev,confirm:true})).key,key)
   await assertPurged(key)
   await assert.rejects(again({action:'restoreTrash',key,rev:next.rev}))
   assert.equal(head(),before)
  })
  await t.test('Trash refuses to withdraw a newer remote version and leaves the manuscript intact',async()=>{
   // p01 has the deliberately outdated local version installed above.
   const key='p01',doc=await open(key),before=head(),sealed=blob('sealed/p01.bin')
   await assert.rejects(trash(key,doc.rev),/다른 버전|변경/)
   assert.equal(head(),before)
   assert.deepEqual(blob('sealed/p01.bin'),sealed)
   assert.equal((await open(key)).body,doc.body)
   assert.ok(!(await send({action:'list'})).trash.some(row=>row.key===key))
  })
  await t.test('Public trash recovers a lost reply, keeps pending edits and can republish at the same address',async t=>{
   const draft=await send({action:'new'}),{key,slug}=draft,name='_src/posts/'+slug+'.md'
   const title='삭제 확인 '+slug,body='새로 수정한 본문'
   const saved=await save({...draft,...publicScope,title,body:'처음 공개한 본문'})
   await publishPublic(key,saved.rev)
   const other=blob(lectureFile),locked=blob('protected-index.json')
   const home=await send({action:'home'})
   await send({action:'publishHome',input:{...home.config,pin:slug},rev:home.rev})
   const pending=await changeScope(key,'private',{body})
   const before=head()
   await assert.rejects(send({action:'trash',key,rev:pending.rev}))
   await assert.rejects(trash(key,saved.rev))
   await assert.rejects(send({action:'trash',key,rev:pending.rev,confirm:true,expectedVersion:'0'.repeat(40)}))
   assert.equal(head(),before)
   assert.ok(get(slug+'.html').includes(title))
   // A normal git pull may already have copied this post into the local
   // checkout. That stale copy must not reappear as a second a-<slug> row.
   const local='posts/'+slug+'.md.enc'
   fs.writeFileSync(local,blob(name+'.enc'))
   try{
    const request=restart(),cmd={action:'trash',key,rev:pending.rev,confirm:true}
    // Fail only the local acknowledgement after the isolated push. A new
    // engine should recover via the receipt without creating a second commit.
    const rename=fs.renameSync,receipt='.private/studio/'+key+'.pending.json'
    const failure=t.mock.method(fs,'renameSync',(source,target)=>{
     if(target==='.private/studio/trash/'+key+'.json')throw Error('fixture: interrupted after withdrawal')
     return rename(source,target)
    })
    try{await assert.rejects(request(cmd),/interrupted after withdrawal/)}
    finally{failure.mock.restore()}
    const withdrawn=head()
    assert.notEqual(withdrawn,before)
    assert.equal(JSON.parse(fs.readFileSync(receipt)).action,'withdraw')
    assert.equal((await restart()(cmd)).key,key)
    assert.equal(head(),withdrawn)
    assert.equal(fs.existsSync(receipt),false)
    absent(name);absent(slug+'.html')
    for(const f of ['search.js','index.html','notes.html','feed.xml','catalog.js','sitemap.xml','research.html','playground.html','studio.html','about.html']){
     const bytes=get(f)
     assert.ok(!bytes.includes(slug)&&!bytes.includes(body),f)
    }
    assert.deepEqual(blob(lectureFile),other)
    assert.deepEqual(blob('protected-index.json'),locked)
    assert.equal(JSON.parse(get('_src/home.json')).pin,'')
    const after=head(),again=restart(),deleted=await inTrash(again,key,'public')
    const state=await again({action:'home'})
    assert.equal(state.config.pin,'')
    assert.ok(!state.pins.some(p=>p.slug===slug))
    assert.ok(!(await again({action:'list'})).items.some(row=>row.slug===slug))
    await assert.rejects(again({action:'open',key:'a-'+slug}))
    await again({action:'restoreTrash',key,rev:deleted.rev})
    const doc=await again({action:'open',key})
    assert.ok(doc.draft&&!doc.live&&!doc.link)
    assert.equal(doc.liveVisibility,null)
    assert.equal(doc.visibility,'private')
    assert.equal(doc.body,body)
    assert.equal(doc.slug,slug)
    assert.equal(head(),after)
    const ready=await changeScope(key,'public')
    await commitScope(key,ready.rev,undefined,{confirmExposure:true})
    assert.ok(get(name).includes(body))
    assert.ok(get(slug+'.html').includes(body))
    assert.ok(get('sitemap.xml').includes(slug+'.html'))
    assert.equal((await restart()({action:'list'})).items.filter(row=>row.slug===slug).length,1)
   }finally{fs.rmSync(local,{force:true})}
  })
  for(const [key,scope] of [['p02','protected'],['s02','private']]){
   await t.test('Trash removes only the live '+scope+' record and purge suppresses its original backup',async()=>{
    const doc=await open(key),id=doc.liveId,name='sealed/'+id+'.bin'
    assert.equal(doc.liveVisibility,scope)
    if(scope==='private')assert.notEqual(id,key)
    const before=head(),ids=JSON.parse(get('protected-index.json'))
    assert.ok(ids.includes(id))
    const pending=await changeScope(key,'public',{title:'수정한 제목 '+key})
    await trash(key,pending.rev)
    absent(name)
    assert.deepEqual(JSON.parse(get('protected-index.json')),ids.filter(entry=>entry!==id))
    assert.deepEqual(git('--git-dir',remote,'diff','--name-only',before,'master').toString().trim().split('\n'),
     ['protected-index.json',name])
    const after=head(),again=restart(),deleted=await inTrash(again,key,scope)
    await again({action:'restoreTrash',key,rev:deleted.rev})
    const restored=await open(key)
    assert.ok(restored.draft&&!restored.live&&!restored.link)
    assert.equal(restored.title,'수정한 제목 '+key)
    assert.equal(restored.body,doc.body)
    assert.deepEqual(restored.images,doc.images)
    assert.equal(restored.liveVisibility,null)
    await trash(key,restored.rev)
    const row=await inTrash(again,key,null)
    await send({action:'purgeTrash',key,rev:row.rev,confirm:true})
    await assertPurged(key)
    assert.equal(head(),after)
   })
  }
  await t.test('Sidebar tracks local edits, failed publication and actual Pages revisions across restarts',async()=>{
   // Git may be ahead of Pages. Serve only the selected snapshot of this bare fixture.
   let deployed=head(),offline=false
   const fakeFetch=async url=>{
    if(offline)throw Error('fixture offline')
    try{return new Response(blob(new URL(url).pathname.slice(1),deployed))}
    catch{return new Response(null,{status:404})}
   }
   const request=cmd=>desk(()=>{},remote,()=>{},fakeFetch)(cmd)
   const {key,slug}=await request({action:'new',format:'markdown'})
   const row=async()=> (await request({action:'list'})).items.find(p=>p.key===key)
   const edit=async patch=>save({...await open(key),...patch})
   const check=async()=>{
    const {items}=await request({action:'checkPublications',keys:[key]})
    const item=await row()
    assert.deepEqual(items[0].publication,item.publication)
    return item
   }
   const draft=await edit({...publicScope,title:'Status fixture',body:'Version one',summary:'Test summary'})
   assert.equal(publicationStatus(await row()),'draft')
   const unavailable=desk(()=>{},join(base,'absent.git'))
   await assert.rejects(unavailable({action:'publish',key,rev:draft.rev,confirmExposure:true}),/GitHub/)
   assert.equal(publicationView(await row()).label,'올리지 못함')
   await publishPublic(key,draft.rev)
   assert.equal(publicationStatus(await row()),'uploading')
   const waiting=await check()
   assert.equal(waiting.publication.result,'waiting')
   const late=publicationView(waiting,false,false,waiting.publication.sentAt+deploymentWait)
   assert.equal(late.label,'배포 확인 필요')
   assert.ok(late.canRetry)
   deployed=head()
   const confirmed=await check()
   assert.equal(publicationStatus(confirmed),'published')
   assert.equal(confirmed.publication.savedAt,draft.updated)
   assert.match(publicationView(confirmed).detail,/맥 저장 \d\d:\d\d · 블로그 반영 \d\d:\d\d/)
   offline=true
   const disconnected=await check()
   assert.notEqual(publicationView(disconnected).state,'published')
   assert.match(publicationView(disconnected).notice,/마지막 확인 발행됨 \d\d:\d\d/)
   assert.equal(disconnected.publication.checkedAt,confirmed.publication.checkedAt)
   offline=false
   assert.equal(publicationStatus(await check()),'published')
   const baseline=await open(key)
   for(const patch of [{title:'Another title'},{visibility:'private',secret:true},{showHits:false},{keywords:['tag']},{body:'Edited'}]){
    await edit(patch)
    assert.equal(publicationStatus(await row()),'modified')
    await save({...baseline,rev:(await open(key)).rev})
    assert.equal(publicationStatus(await row()),'published')
   }
   await publishPublic(key,(await edit({body:'Version two'})).rev)
   assert.equal(publicationStatus(await check()),'uploading','the old HTML still returns 200')
   deployed=head()
   assert.equal(publicationStatus(await check()),'published')
   const title=crypto.randomUUID(),locked=await changeScope(key,'private',{title})
   await commitScope(key,locked.rev,pass,{confirmRelock:true})
   assert.equal(publicationStatus(await check()),'uploading')
   deployed=head()
   const privateRow=await check()
   assert.equal(publicationStatus(privateRow),'published')
   absent(slug+'.html')
   for(const path of ['catalog.js','search.js','feed.xml','notes.html','protected-index.json']){
    const content=blob(path)
    for(const marker of [title,privateRow.publication.fingerprint,'reflectedAt','checkedAt'])assert.ok(!content.includes(marker),path)
   }
   // Simulate a locked draft from before receipts. Its deployed bytes are
   // verifiable, but there is no matching editable revision on this Mac.
   const path=join(src,'.private/studio/drafts',key+'.json')
   const legacy=JSON.parse(fs.readFileSync(path,'utf8'))
   delete legacy.release
   legacy.draft=true
   legacy.body='New local text'
   fs.writeFileSync(path,JSON.stringify(legacy))
   const uncomparable=await check()
   assert.equal(uncomparable.publication.result,'match')
   assert.equal(uncomparable.publication.different,null)
   assert.equal(publicationStatus(uncomparable),'modified')
   assert.equal(publicationView(uncomparable).canRetry,false)
   await commitScope(key,uncomparable.rev,pass)
   assert.equal(publicationStatus(await check()),'uploading')
   deployed=head()
   const republished=await check()
   assert.equal(republished.publication.different,false)
   assert.equal(publicationStatus(republished),'published')
   assert.equal(publicationView(await row()).notice,'')
  })
  for(const file of fs.readdirSync('.private/studio/drafts')){
   const data=fs.readFileSync('.private/studio/drafts/'+file)
   assert.ok(!data.includes(next)&&!data.includes(pass))
  }
  const history=git('--git-dir',remote,'log','--name-only','--format=','master','--','_src/posts','_src/.private')
  for(const path of history.toString().split('\n').filter(Boolean))assert.match(path,/^_src\/posts\/[a-z0-9-]+\.md\.enc$/)
 }finally{process.chdir(cwd);fs.rmSync(base,{recursive:true,force:true})}
})
