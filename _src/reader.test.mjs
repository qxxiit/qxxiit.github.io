import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {encrypt,decrypt} from './assets/decrypt.mjs'
import {render} from './render.mjs'
import {reserveImageSizes} from './build.mjs'

function activityAt(instant,dates){
 const source=readFileSync('assets/reader.js','utf8')
 const catalog=dates.map((date,i)=>({slug:'p'+i,url:'p'+i+'.html',date,title:'Post '+i}))
 const copyright={textContent:'© 2026 qxxiit'},hint={},days=[]
 const select={options:[],add({value}){this.options.push(value);this.value??=value}}
 const chart={
  parentElement:{clientWidth:320},append(day){days.push(day)},replaceChildren(){days.length=0},
  querySelectorAll:()=>days.filter(day=>day.className==='day filled')
 }
 const elements={'footer.wrap':{querySelector:()=>copyright},'.calendar':chart,'#yearChoice':select,'.dayHint':hint}
 vm.runInNewContext(source.slice(0,source.indexOf('// Only a deliberate bookmark')),{
  Date:class extends Date{static now(){return Date.parse(instant)}},
  document:{querySelectorAll:()=>[],createElement:()=>({style:{},dataset:{},setAttribute(){},offsetLeft:0})},
  q:selector=>elements[selector],Option:class{constructor(label,value){this.value=value}},
  window:{catalog},location:{pathname:'/index.html'},matchMedia:()=>({}),readingTime:()=>1
 })
 return {select,hint,copyright,links:()=>chart.querySelectorAll().map(day=>day.href)}
}

test('Korean New Year advances the footer but keeps activity on the last year with posts until the first new post',()=>{
 const posts=['2025-04-03','2026-12-30','2024-02-01']
 const eve=activityAt('2026-12-31T23:59:59+09:00',posts)
 assert.equal(eve.select.value,'2026')
 assert.equal(eve.copyright.textContent,'© 2026 qxxiit')

 const jan=activityAt('2027-01-01T00:00:00+09:00',posts)
 assert.deepEqual(jan.select.options,['2027','2026','2025','2024'])
 assert.equal(jan.select.value,'2026')
 assert.deepEqual(jan.links(),['notes.html?date=2026-12-30'])
 assert.equal(jan.copyright.textContent,'© 2026–2027 qxxiit')
 jan.select.value='2027';jan.select.onchange()
 assert.equal(jan.hint.textContent,'2027 · 0 posts on 0 days')
 jan.select.value='2025';jan.select.onchange()
 assert.deepEqual(jan.links(),['notes.html?date=2025-04-03'])
 assert.equal(jan.copyright.textContent,'© 2026–2027 qxxiit')

 const first=activityAt('2027-01-01T12:00:00+09:00',[...posts,'2027-01-01'])
 assert.equal(first.select.value,'2027')
 assert.equal(first.hint.textContent,'2027 · 1 post on 1 day')
 assert.deepEqual(first.links(),['notes.html?date=2027-01-01'])
 assert.equal(first.copyright.textContent,'© 2026–2027 qxxiit')
})

test('Activity skips empty years and future dates, falling back to the current year for an empty blog',()=>{
 const instant='2029-03-01T00:00:00+09:00'
 const gap=activityAt(instant,['2026-12-31','2030-01-01','2025-01-01'])
 assert.equal(gap.select.value,'2026')
 assert.equal(gap.copyright.textContent,'© 2026–2029 qxxiit')
 const empty=activityAt(instant,[])
 assert.deepEqual(empty.select.options,['2029'])
 assert.equal(empty.hint.textContent,'2029 · 0 posts on 0 days')
})

test('Reading progress starts at zero and tracks the remaining distance after reflow',()=>{
 const source=readFileSync('assets/reader.js','utf8')
 const code=source.slice(source.indexOf('function readingProgress('),source.indexOf('function articleTools('))
 const progress=vm.runInNewContext(code+';readingProgress')
 for(const height of [630,844,900]){
  assert.equal(progress(0,height,1800,2100),0)
  assert.equal(progress(-20,height,1800,2100),0)
  assert.equal(progress((1800-height)/2,height,1800,2100),.5)
  assert.equal(progress(1800-height-.5,height,1800,2100),1)
  assert.equal(progress(2100-height,height,1800,2100),1)
 }
 assert.equal(progress(0,844,800,844),0)
 assert.equal(progress(100,844,800,1044),.5)
 assert.equal(progress(400,844,1644,2000),.5)
 assert.equal(progress(400,844,2444,2800),.25)
})

test('Lazy public images get intrinsic sizes in Markdown, plain and rich content without fetching unknown paths',()=>{
 const vp8=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64')
 vp8.writeUInt16LE(2271,26);vp8.writeUInt16LE(2937,28)
 const vp8l=Buffer.from(vp8);vp8l.write('VP8L',12);vp8l[20]=0x2f;vp8l.writeUInt32LE(199+(299<<14),21)
 const vp8x=Buffer.from(vp8);vp8x.write('VP8X',12);vp8x.writeUIntLE(599,24,3);vp8x.writeUIntLE(399,27,3)
 const requests=[]
 const photo=file=>{requests.push(file);return vp8}
 const body='![손필기](./media/p72-02.webp)'
 for(const mode of ['text','markdown']){
  const html=render(body,false,mode).html
  assert.equal(reserveImageSizes(html,photo),html.replace('src="./media/p72-02.webp"','src="./media/p72-02.webp" width="2271" height="2937"'))
 }
 const rich=JSON.stringify({v:1,children:[{tag:'img',src:'./media/p72-02.webp',alt:'사진',width:60}]})
 assert.match(reserveImageSizes(render(rich,false,'rich').html,photo),/width="2271" height="2937" style="width:60%/)
 for(const [bytes,w,h] of [[vp8l,200,300],[vp8x,600,400]]){
  const src='data:image/webp;base64,'+bytes.toString('base64')
  assert.ok(reserveImageSizes(render('![photo]('+src+')').html,photo).includes('width="'+w+'" height="'+h+'"'))
 }
 for(const file of ['https://example.invalid/p72-02.webp','./media/../x.webp','data:image/webp;base64,AA==']){
  const html=render('![photo]('+file+')').html
  assert.equal(reserveImageSizes(html,photo),html)
 }
 const locked=render(body,true).html
 assert.equal(reserveImageSizes(locked,photo),locked)
 assert.deepEqual(requests,Array(3).fill('media/p72-02.webp'))
})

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

test('Public search indexes alternate titles once and ranks them above metadata, summaries and body text',async()=>{
 const {searchCatalog}=await import('./build.mjs')
 const url='https://qxxiit.github.io/where-diffusion-generalizes/'
 const study='When Diffusion Locks Onto a Training Example'
 const demo='Why does a denoiser predict a point in between?'
 const dice='Value iteration with a die'
 const captions={denoising:{title:demo,summary:'Move a noisy observation'},dice:{title:dice},withdrawn:{title:'Do not list'}}
 const home={
  pages:{playground:{captions,projects:[]},research:{projects:[{title:study,url}]}},
  cv:'**['+study+']('+url+')**\n\n**[Crimson Echoes](https://example.org/game)** · 2024'
 }
 const entries=[
  {slug:'incidental',title:'Fitting Models',body:'A gradient with a value iteration example.'},
  {slug:'dice',title:'주사위 게임으로 보는 Value Iteration',body:'demo'},
  {slug:'denoising',title:'Denoiser가 두 점 사이를 가리키는 이유',body:'demo'}
 ]
 const catalog=searchCatalog(entries,home,{art:[],scores:[],music:[]})
 assert.equal(catalog.length,5)
 assert.equal(catalog[1].title,entries[1].title)
 assert.ok(!catalog.some(c=>c.body||c.title==='Do not list'))
 assert.equal(entries[1].aliases,undefined)
 const main=readFileSync('assets/main.js','utf8')
 const code=main.slice(main.indexOf('const lower='),main.indexOf('function selectResult('))
 const {searchWords,matchPost,previewText}=vm.runInNewContext(code+';({searchWords,matchPost,previewText})',{
  window:{qxText:Object.fromEntries(entries.map(p=>[p.slug,p.body]))}
 })
 const find=(query,rows=catalog)=>rows.map(p=>matchPost(p,searchWords(query))).filter(Boolean).sort((a,b)=>b.score-a.score)
 assert.deepEqual(find(dice).map(hit=>hit.p.slug),['dice'])
 assert.equal(find('주사위 게임'.normalize('NFD'))[0].p.slug,'dice')
 assert.equal(find(demo)[0].p.slug,'denoising')
 assert.equal(previewText(find('  WHY  does a denoiser  ')[0]),demo)
 assert.equal(find('noisy observation')[0].p.slug,'denoising')
 // Even a body search cannot reintroduce rejected math or a table of contents.
 const mathOnly={slug:'equation',title:'Example',text:'\\lambda_i \\in \\R',summary:''}
 const hit=find('lambda',[mathOnly])[0]
 assert.equal(hit.score,1)
 assert.equal(previewText(hit),'')
 assert.equal(previewText({...hit,p:{...mathOnly,summary:'A clean description.'}}),'A clean description.')
 assert.equal(find(study)[0].p.url,url)
 assert.equal(find('Where Diffusion Generalizes?')[0].p.url,url)
 assert.equal(find('Crimson Echoes')[0].p.url,'cv.html')
 const ranked=find(dice,[{text:dice},{summary:dice},{keywords:[dice]},{title:'Guide to '+dice},catalog[1]])
 assert.deepEqual(ranked.map(hit=>hit.score),[6,5,3,2,1])
 assert.deepEqual(find('').map(h=>h.p),catalog)
})

test('Unlinked CV project names are searchable once and follow the rendered project heading',async()=>{
 const {searchCatalog}=await import('./build.mjs')
 const study={title:'Research demo',url:'https://example.org/demo'}
 const home={
  pages:{playground:{captions:{},projects:[]},research:{projects:[study]}},
  cv:'## Education\n\n**English** · Exam\n\n## Research and projects\n\n'+
   '**Research demo** · Team\n\n**Hikari** · macOS  \nA study tool.\n\n**Qxxiit Editor** · macOS\n\n'+
   '## Talks and activities\n\n**Study group** · Speaker'
 }
 const catalog=()=>searchCatalog([],home,{art:[],scores:[],music:[]})
 assert.deepEqual(catalog(),[study,
  {title:'Hikari',tag:'CV',url:'cv.html#s2'},
  {title:'Qxxiit Editor',tag:'CV',url:'cv.html#s2'}
 ])
 home.cv='## Profile\n\n'+home.cv
 const target=catalog().find(item=>item.title==='Hikari').url
 assert.equal(target,'cv.html#s3')
 assert.ok(render(home.cv).html.includes('<h2 id="'+target.split('#')[1]+'">Research and projects</h2>'))
})
