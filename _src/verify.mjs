// Run from _src. Rebuild privately and compare with the public tree.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {build,published,publicGraph} from './build.mjs'
import {richText} from './assets/rich.mjs'
import {readingTime} from './assets/reading-time.js'
import {loadHome,pagePosts} from './home.mjs'

const read=p=>fs.readFileSync(p,'utf8')
const {entries}=publicGraph(published())
assert.equal(new Set(entries.map(x=>x.slug)).size,entries.length)
const home=loadHome()
assert.ok(!home.pin||entries.some(p=>p.slug===home.pin),'Pinned article must be public')
build(false)
try{
 const diff=[]
 const paths=fs.readdirSync('dist',{recursive:true}).filter(p=>fs.statSync('dist/'+p).isFile())
 for(const p of paths){
  assert.doesNotMatch(p,/^\x2e|\.private|^vault\/|^editor\.html$|passwords\.html|\.app\//)
  if(!fs.existsSync('../'+p)||!fs.readFileSync('dist/'+p).equals(fs.readFileSync('../'+p)))diff.push(p)
 }
 assert.deepEqual(diff,[],'Outdated files in the Pages tree. Run node publish.mjs and review the result.')
 // A withdrawn article may still be accessible at its old URL even when
 // the catalog and every freshly built page look correct.
 const pages=fs.readdirSync('..',{withFileTypes:true})
  .filter(item=>item.isFile()&&item.name.endsWith('.html')).map(item=>item.name)
 const legacy='CSE/2026-05-09-CSED232-Principles-of-Software-Construction/index.html'
 if(fs.existsSync('../'+legacy))pages.push(legacy)
 assert.deepEqual(pages.filter(file=>!paths.includes(file)),[],'Unexpected public HTML. Check for withdrawn articles before deploying.')
 const feed=read('dist/feed.xml'),index=read('dist/index.html'),notes=read('dist/notes.html'),catalog=read('dist/catalog.js')
 assert.match(index,/href="cv\.html"/)
 assert.match(read('dist/cv.html'),/id="printCV"/)
 assert.doesNotMatch([feed,catalog,index,notes].join('\n'),/\.private\/|sealed\/|private-backups|secret-images/)
 const sitemap=read('dist/sitemap.xml')
 const fullText=JSON.parse(read('dist/search.js').slice('window.qxText='.length,-1))
 assert.deepEqual(Object.keys(fullText).sort(),entries.map(p=>p.slug).sort())
 assert.doesNotMatch(sitemap+feed,/locked\.html|sealed\/|404\.html|Invalid Date|editor\.html/)
 assert.doesNotMatch(JSON.stringify(fullText),/data:image\/[^;]+;base64,/i)
 assert.match(read('dist/locked.html'),/noindex,nofollow/)
 assert.match(read('dist/404.html'),/noindex,nofollow/)
 assert.match(read('dist/robots.txt'),/Sitemap: https:\/\/qxxiit\.github\.io\/sitemap.xml/)
 const posts=JSON.parse(catalog.slice('window.catalog='.length,-1)).filter(p=>p.slug)
 assert.deepEqual(posts.map(p=>p.slug).sort(),entries.map(p=>p.slug).sort())
 const listed=new Set(pagePosts('notes',home,entries).map(p=>p.slug))
 const listMarkup=notes.match(/<section id="entries"[^>]*>([\s\S]*?)<\/section>/)?.[1]||''
 for(const item of entries){
  const page=read('dist/'+item.url)
  assert.equal(listMarkup.includes('href="'+item.url+'"'),listed.has(item.slug),item.url)
  assert.ok(page.includes('class="reading"'),item.url)
  const card=posts.find(p=>p.slug===item.slug)
  const words=item.format==='rich'?richText(item.body):item.body
  if(item.format==='rich')assert.equal(fullText[item.slug],words)
  assert.equal(card.minutes,readingTime(words))
  assert.equal(card.text,undefined)
  assert.equal(card.body,undefined)
  assert.ok(sitemap.includes('<loc>https://qxxiit.github.io/'+item.url+'</loc>'))
  assert.ok(page.includes('rel="canonical" href="https://qxxiit.github.io/'+item.url+'"'))
  assert.doesNotMatch(page,/katex-error|class="missing"/)
  assert.ok(readingTime(words)>0)
  for(const [,src] of page.matchAll(/<img [^>]*src="(\.\/media\/[^"]+)"/g))assert.ok(fs.existsSync('dist/'+src),item.url+' → '+src)
 }
 for(const f of ['app.js','catalog.js','search.js','assets/locked.js','assets/demo.mjs','assets/rich.mjs','assets/charts.mjs','render.mjs'])execFileSync(process.execPath,['--check','dist/'+f])
 console.log('Verified '+entries.length+' public articles, feeds, assets, CV and '+paths.length+' generated files.')
}finally{build(true)}
