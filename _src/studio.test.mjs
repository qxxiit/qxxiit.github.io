import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import {defaultStudio,normalizeStudio} from './archive.mjs'
import {build} from './build.mjs'
import {normalizeHome} from './home.mjs'

const read=file=>fs.readFileSync(file,'utf8')
const thumb='data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
test('Studio ships the original score links, their status and the public profile addition',()=>{
 const studio=normalizeStudio()
 assert.deepEqual(studio,defaultStudio)
 assert.equal(studio.musescore,'https://musescore.com/user/31538405')
 const urls=new Set(studio.scores.map(x=>x.url))
 assert.equal(urls.size,15)
 assert.ok(urls.has(studio.musescore+'/scores/8293040'))
 assert.equal(studio.scores.filter(x=>x.wip).length,4)
 assert.equal(studio.scores.filter(x=>x.kind==='keyboard').length,3)
 assert.equal(studio.scores.find(x=>x.title==='LEMON MELON COOKIE').video,studio.music[1].url)
 studio.scores.reverse()
 assert.deepEqual(normalizeStudio(studio),studio)
 assert.notEqual(defaultStudio.scores[0].title,studio.scores[0].title)
})

test('Studio accepts optional sections and thumbnails, rejects unsafe URLs, invalid images and types',()=>{
 const empty={intro:'',musescore:'',art:[],music:[],scores:[]}
 assert.deepEqual(normalizeStudio(empty),empty)
 const item={title:'교체할 작품',url:'https://example.org/art',img:thumb}
 assert.deepEqual(normalizeStudio({...empty,art:[item]}).art,[item])
 for(const entry of [
  {musescore:'javascript:alert(1)'},{intro:'x'.repeat(241)},{scores:Array(101).fill(defaultStudio.scores[0])},
  {music:[{...item,time:'4:98'}]},{art:[{...item,img:'../home.json'}]},{art:[{...item,img:'data:image/png;base64,QUJD'}]},
  {art:[{...item,url:'https://owner:pass@example.org/'}]},{art:[{...item,title:' '}]},
  {scores:[{...item,kind:'piano',wip:'true'}]},{scores:[{...item,kind:'piano',video:'http://site.test'}]}
 ])assert.throws(()=>normalizeStudio({...empty,...entry}),/Studio/)
})

test('Studio build is static, ordered, escaped and free of cover bytes and share tokens in search',()=>{
 const cwd=process.cwd(),base=fs.mkdtempSync(path.join(os.tmpdir(),'qx-studio-test-'))
 try{
  const dir=path.join(base,'source')
  fs.mkdirSync(path.join(dir,'posts'),{recursive:true})
  for(const name of ['assets','vendor','render.mjs','locked-fragment.html'])fs.cpSync(name,path.join(dir,name),{recursive:true})
  fs.writeFileSync(path.join(dir,'posts/tistory-33.md'),'---\n{"title":"악보 링크","date":"2026-08-06","tag":"Life","subject":"Music"}\n---\n\n원문')
  const config=JSON.parse(read('home.json'))
  process.chdir(dir)
  function pages(studio,cover=config.cover){
   fs.writeFileSync('home.json',JSON.stringify({...config,studio,cover}))
   build(false)
   return {page:read('dist/studio.html'),catalog:read('dist/catalog.js'),front:read('dist/index.html')}
  }
  const source=normalizeStudio(),initial=pages(source)
  assert.equal((initial.page.match(/class="scoreOpen"/g)||[]).length,source.scores.length)
  assert.ok(initial.page.includes('href="tistory-33.html"'))
  for(const s of source.scores)assert.ok(initial.page.includes('href="'+s.url+'"'))
  assert.ok(initial.page.includes('class="sheetLink"')&&initial.page.includes('class="scorePlay"'))
  const a={title:'X <script> & Y',img:thumb,url:'https://example.org/paint'}
  const edited=pages({...source,artHeading:'Line & <ink>',musicHeading:'Music!',scoreHeading:'Notes for piano',art:[a],intro:'<i>hello</i>',scores:[...source.scores].reverse()})
  assert.match(edited.page,/&lt;i&gt;hello&lt;\/i&gt;/)
  assert.ok(edited.page.includes('X &lt;script&gt; &amp; Y')&&edited.front.includes('X &lt;script&gt; &amp; Y'))
  assert.ok(edited.page.includes('Line &amp; &lt;ink&gt;')&&edited.page.includes('Music!')&&edited.page.includes('Notes for piano'))
  assert.ok(!edited.page.includes(thumb)&&!edited.front.includes('data-slides'))
  const file=edited.page.match(/media\/studio-[a-f0-9]{64}\.webp/)[0]
  assert.ok(edited.front.includes(file))
  assert.equal(fs.readFileSync('dist/'+file).toString('base64'),thumb.split(',')[1])
  assert.ok(edited.page.indexOf('굿바이 선언')<edited.page.indexOf('恋愛裁判'))
  assert.ok(edited.catalog.includes('studio.html#score-35840069'))
  assert.ok(!edited.catalog.includes('/s/jsJGP5'))
  assert.ok(!edited.catalog.includes(thumb)&&!edited.front.includes(thumb))
  const gallery={...source,art:[{...a,img:''},...source.art,a]}
  const mixed=pages(gallery,5)
  assert.ok(mixed.front.includes('05 / 05')&&mixed.front.includes('data-index="4"'))
  assert.equal(normalizeHome({...config,studio:gallery,cover:0}).cover,1)
  assert.throws(()=>normalizeStudio({...gallery,artHeading:'a'.repeat(61)}))
  const none=pages({intro:'',musescore:'',art:[],music:[],scores:[]})
  assert.doesNotMatch(none.front,/data-slides|class="collage|class="print"|last will|@qxxiit1/)
  assert.doesNotMatch(none.page,/scoreList|class="artwork"|class="studioCover"/)
  assert.match(none.page,/href="tistory-33\.html"/)
 }finally{
  process.chdir(cwd)
  fs.rmSync(base,{recursive:true,force:true})
 }
})
