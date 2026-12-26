// Run from _src. Rebuild privately and compare with the public tree.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {build,published} from './build.mjs'
import {readingTime} from './assets/reading-time.js'
import {loadHome} from './home.mjs'

const read=p=>fs.readFileSync(p,'utf8')
const entries=published()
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
 const feed=read('dist/feed.xml'),index=read('dist/index.html'),notes=read('dist/notes.html'),catalog=read('dist/catalog.js')
 assert.match(index,/href="cv\.html"/)
 assert.match(read('dist/cv.html'),/id="printCV"/)
 assert.doesNotMatch([feed,catalog,index,notes].join('\n'),/\.private\/|sealed\/|private-backups|secret-images/)
 const posts=JSON.parse(catalog.slice('window.catalog='.length,-1)).filter(p=>p.slug)
 assert.deepEqual(posts.map(p=>p.slug).sort(),entries.map(p=>p.slug).sort())
 for(const item of entries){
  const page=read('dist/'+item.url)
  assert.ok(notes.includes('href="'+item.url+'"'),item.url)
  assert.ok(page.includes('class="reading"'),item.url)
  assert.ok(readingTime(item.body)>0)
  for(const [,src] of page.matchAll(/<img [^>]*src="(\.\/media\/[^"]+)"/g))assert.ok(fs.existsSync('dist/'+src),item.url+' → '+src)
 }
 for(const f of ['app.js','catalog.js','assets/locked.js'])execFileSync(process.execPath,['--check','dist/'+f])
 console.log('Verified '+entries.length+' public articles, feeds, assets, CV and '+paths.length+' generated files.')
}finally{build(true)}
