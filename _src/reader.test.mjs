import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {encrypt,decrypt} from './assets/decrypt.mjs'
import {render} from './render.mjs'

test('Locked reader opens only opted-in private articles and forgets content on exit',async()=>{
 const elements={},events={},fetched=[]
 function node(){
  return {dataset:{},value:'',hidden:false,children:[],textContent:'',add(item){this.children.push(item);this.value||=item.value},
   append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items;this.innerHTML='';this.textContent=''},
   scrollIntoView(){},focus(){},querySelectorAll(){return []}}
 }
 for(const [,key] of readFileSync('locked-fragment.html','utf8').matchAll(/id="([^"]+)"/g))elements[key]=node()
 const ids=['p01','s01','s02','s03']
 const owner=crypto.randomUUID(),other=crypto.randomUUID()
 const packages=new Map()
 for(const id of ids)packages.set(id,await encrypt(id,[{title:'Fixture '+id,body:'Body '+id,date:'2026-10-01',keywords:['FixtureTag'],series:'FixtureSeries',part:2,showToc:false}],id==='s03'?other:owner))
 const ctx=vm.createContext({
  document:{querySelector:s=>elements[s.slice(1)],createElement:node},
  window:{addEventListener(name,cb){events[name]=cb}},location:{hash:'#s01',hostname:'qxxiit.github.io',pathname:'/locked.html'},
  Option:class{constructor(text,value){Object.assign(this,{text,value})}},
  fetch:async(url,init)=>{
   if(url==='./protected-index.json')return Response.json(ids)
   assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
   const [,id]=/^\.\/sealed\/([sp]\d\d)\.bin$/.exec(url)
   fetched.push(id);return new Response(packages.get(id))
  },decrypt,render,hydrate(){},Uint8Array
 })
 const source=readFileSync('assets/locked.js','utf8').replace(/^import .*$/gm,'')
 await vm.runInContext('(async()=>{'+source+'})()',ctx)
 const {which,password,sameKey,together,unlock,lockList,lockedBody,personal,relock}=elements
 const open=async pass=>{password.value=pass;await unlock.onsubmit({preventDefault(){}});assert.equal(password.value,'')}
 assert.equal(which.value,'s01')
 await open(other);assert.equal(personal.hidden,true);assert.equal(lockList.children.length,0)
 await open(owner);assert.match(lockedBody.innerHTML,/Body s01/)
 assert.equal(lockedBody.dataset.toc,'off')
 assert.match(elements.lockedMeta.textContent,/FixtureSeries · 2편/)
 assert.match(elements.lockedMeta.textContent,/#FixtureTag/)
 relock.onclick();assert.equal(lockedBody.innerHTML,'')
 assert.equal(lockedBody.dataset.toc,undefined);assert.equal(elements.lockedMeta.textContent,'')
 assert.equal(together.hidden,false);sameKey.checked=true
 await open(owner)
 assert.deepEqual(fetched,['s01','s01','s01','s02','s03'])
 assert.equal(lockList.children.length,2);assert.match(elements.listMessage.textContent,/1편/)
 lockList.children[0].onclick();assert.match(lockedBody.innerHTML,/Body s0[12]/)
 events.pagehide()
 assert.equal(lockedBody.innerHTML,'');assert.equal(lockList.children.length,0);assert.equal(sameKey.checked,false)
 ctx.location.hash='#p01';events.hashchange();assert.ok(together.hidden)
 const late=open(owner);events.pagehide();await late
 assert.ok(personal.hidden);assert.equal(lockedBody.innerHTML,'')
})

test('Public and locked outlines keep fragment IDs and skip empty headings',()=>{
 const source=readFileSync('assets/reader.js','utf8')
 const code=source.slice(source.indexOf('function outlineHeadings('),source.indexOf('function articleTools('))
 const make=()=>({setAttribute(name,val){this[name]=val}})
 const {outlineHeadings,outlineLabel}=vm.runInNewContext(code+';({outlineHeadings,outlineLabel})',{make,all:(selector,root)=>root.querySelectorAll(selector)})
 const blank={id:'s3',textContent:'  ',querySelector(){return null},replaceWith(node){this.replacement=node}}
 const text={id:'s4',textContent:' RMSProp ',querySelectorAll(){return []},cloneNode(){return this}}
 const media={id:'s5',textContent:'',querySelector(){return {}},querySelectorAll(selector){
  if(selector==='img')return [{alt:' 그림 A ',replaceWith:label=>{this.textContent=label}}]
  return []
 },cloneNode(){return this}}
 const math={id:'s6',textContent:'xx',querySelectorAll(selector){
  if(selector==='.katex')return [{querySelector:()=>({textContent:'x'}),replaceWith:label=>{this.textContent=label}}]
  return []
 },cloneNode(){return this}}
 const out=outlineHeadings({querySelectorAll:()=>[blank,text,media,math]})
 assert.equal(blank.replacement.id,'s3')
 assert.equal(blank.replacement['aria-hidden'],'true')
 assert.deepEqual(Array.from(out,h=>h.id),['s4','s5','s6'])
 assert.deepEqual(Array.from(out,outlineLabel),['RMSProp','그림 A','x'])
})

test('Public search, series ordering and the view counter respect per-post options',()=>{
 const main=readFileSync('assets/main.js','utf8'),reader=readFileSync('assets/reader.js','utf8')
 const code=main.slice(main.indexOf('const lower='),main.indexOf('function previewText('))+
  reader.slice(reader.indexOf('function isTag('),reader.indexOf('function tint('))+
  reader.slice(reader.indexOf('function hitBadge('),reader.indexOf('// Keep old fragment URLs'))
 const calls=[]
 const {matchPost,isTag,seriesKey,seriesOptions,compareParts,hitBadge}=vm.runInNewContext(code+';({matchPost,isTag,seriesKey,seriesOptions,compareParts,hitBadge})',{
  window:{},location:{origin:'https://qxxiit.github.io',pathname:'/post.html'},q:sel=>sel.includes('data-hits')?null:{append:()=>{}},
  go:href=>{calls.push(href);return {}},make:()=>({})
 })
 const p={url:'post.html',slug:'post',date:'2026-11-03',series:'신호 처리',part:3,keywords:['DSP','푸리에']}
 assert.ok(matchPost(p,['#dsp','처리','3편']))
 assert.ok(isTag(p,'dsp'));assert.ok(!isTag(p,'sp'))
 const names=seriesOptions([{series:'ML 실험'},{series:'ml 실험'.normalize('NFD')},{},{series:' '},p])
 assert.deepEqual([...names.values()],['ML 실험','신호 처리'])
 assert.equal(names.get(seriesKey(' Ml   실험 ')),'ML 실험')
 const series=[{...p,part:null},p,{...p,part:1}]
 assert.deepEqual(series.sort(compareParts).map(p=>p.part),[1,3,null])
 hitBadge({...p,showHits:false});assert.equal(calls.length,0)
 hitBadge(p);assert.equal(calls.length,1)
})

test('Notes deep links and bookmarks reach public posts outside a curated or disabled list',()=>{
 const reader=readFileSync('assets/reader.js','utf8')
 const code=reader.slice(reader.indexOf('const articles='),reader.indexOf('const postAt='))+
  reader.slice(reader.indexOf('function savedSlugs('),reader.indexOf("if(q('#entries'))"))
 const fixture=(slug,tag)=>({slug,url:slug+'.html',title:'<'+slug+'>',tag,date:'2026-01-12'})
 const catalog=[fixture('other','AI'),fixture('pinned','Notes'),{url:'https://example.org',tag:'AI'}]
 const make=(tag,cls,text)=>({tag,cls,text,children:[],append(...children){this.children.push(...children)}})
 const {noteView,catalogRows,savedSlugs}=vm.runInNewContext(code+';({noteView,catalogRows,savedSlugs})',{
  window:{catalog},localStorage:{getItem:()=>'["other","no-longer-public"]'},
  make,go:href=>({...make('a'),getAttribute:()=>href}),decorateRow(a,p){a.decorated=p.slug}
 })
 assert.deepEqual([...savedSlugs()],['other'])
 for(const view of [{date:'2026-01-12'},{onlySaved:true},{series:'S'},{keyword:'K'},{course:'AI'}]){
  assert.ok(noteView(view))
 }
 assert.equal(noteView({onlySaved:false,date:'',series:'',keyword:'',course:''}),false)
 assert.equal(noteView({topic:'Notes',q:'AI'}),false)
 const pinned={getAttribute:()=> 'pinned.html'}
 for(const chosen of [[pinned],[]]){
  const rows=catalogRows(chosen)
  assert.deepEqual(Array.from(rows,r=>r.getAttribute('href')),['other.html','pinned.html'])
  assert.equal(rows[0].children[1].text,'<other>')
  assert.equal(rows[0].decorated,'other')
  if(chosen.length)assert.equal(rows[1],pinned)
  assert.deepEqual(chosen,chosen.length?[pinned]:[])
 }
})
