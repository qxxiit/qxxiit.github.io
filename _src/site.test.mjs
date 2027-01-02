import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {build,postIdentity} from './build.mjs'
import {normalizeHome,normalizePages,cvPage} from './home.mjs'
import {defaultStudio} from './archive.mjs'

// Exercise the complete static output without a local author key or manuscript.
function fixture(t,withFigures=false){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'qx-public-site-'))
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
 const cwd=process.cwd(),work=path.join(root,'src')
 fs.mkdirSync(work)
 for(const file of ['assets','vendor','render.mjs','locked-fragment.html'])fs.cpSync(file,path.join(work,file),{recursive:true})
 const home=normalizeHome(JSON.parse(fs.readFileSync('home.json','utf8')))
 home.pin='';home.limit=6;home.homepage.cvEmail=''
 home.studio=structuredClone(defaultStudio);home.cover=0
 home.cv='**[Research example](https://example.org/paper)** · Author · Dec 2026  \nDetails.\n\n**Study** · Speaker · Nov 2026  \nDetails.\n\n**Club** · Member · 2025–present  \nDetails.\n\n**Unknown** · No date'
 home.cv+='\n\n**English** · Example language exam 123/456'
 home.pages.about.subject='Life'
 home.pages.about.hidden=['excluded']
 home.pages.about.order=[]
 home.pages.about.showPosts=true
 home.pages.playground.showPosts=true
 home.pages.playground.hidden=[];home.pages.playground.subject='Playground'
 home.pages.playground.captions={denoising:{title:'Prediction between two points',summary:'A demo.'}}
 const sources=new Map()
 function add(slug,subject,title,body='Test body',extra={}){
  const meta={date:'2026-11-12',title,tag:'Notes',subject,...extra}
  sources.set(slug,'---\n'+JSON.stringify(meta)+'\n---\n\n'+body)
 }
 add('tistory-38','Life','블로그 스킨 가이드')
 add('tistory-72','Signal Processing','Final Exam Note','An informal opening.\n\n---\n\n### Lecture 8\n\nA signal is sampled.')
 if(withFigures){
  home.studio.art.push({title:'Sketch 1',img:'tea.jpg',url:'',wip:true},{title:'Sketch 2',img:'light.jpg',url:'',wip:true})
  fs.mkdirSync(path.join(root,'media'))
  const figures=(id,count)=>Array.from({length:count},(_,i)=>{
   const file='p'+id+'-0'+(i+1)+'.webp'
   fs.copyFileSync('../media/'+file,path.join(root,'media',file))
   return '![그림 '+(i+1)+'](./media/'+file+')\n\n*출처: CSED342 강의자료 (Hwanjo Yu)*'
  }).join('\n\n')
  add('linear-notes','Study','Matrix notes',figures(24,1)+'\n\n![A & B](./media/p24-01.webp)',
   {originalId:24,postId:postIdentity({slug:'tistory-24'})})
  for(const originalId of [57,59]){
   const article={originalId,title:'Example '+originalId,subject:'AI',tag:'CSED342',date:'2025-01-01'}
   sources.set('tistory-'+originalId,'---\n'+JSON.stringify(article)+'\n---\nExample text.')
  }
  const id=postIdentity({slug:'tistory-72'})
  const meta={title:'Related reading',subject:'Example',date:'2025-01-01',readNext:{id,heading:'s1'}}
  sources.set('related','---\n'+JSON.stringify(meta)+'\n---\nSee [['+id+'#s1]].')
  add('tistory-55','AI','Markov Decision Process',figures(55,6)+'\n\n$V(s)$\n\n*An author caption.*',{originalId:55,tag:'CSED342'})
  add('tistory-58','AI','Reinforcement Learning',figures(58,5),{originalId:58,tag:'CSED342'})
  add('games','AI','Games',figures(60,6)+'\n\n![My diagram](./media/p60-01.webp)\n\n*My caption.*',
   {originalId:60,tag:'CSED342',postId:postIdentity({slug:'tistory-60'})})
 }
 add('tistory-73','AI','Custom author title')
 add('denoising','Playground','Denoiser','## Predict\n\n<DenoiseDemo />\n\n## Explanation')
 add('dice-game','Playground','Dice game','<ValueIterationDemo gamma={1} />',withFigures?
  {tag:'CSED342',series:'Game demos'}:{postId:postIdentity({key:'unrelated-demo'})})
 add('third-lab','Playground','Other lab')
 add('excluded','Life','Not on timeline')
 function render(){
  fs.writeFileSync(path.join(work,'home.json'),JSON.stringify(home))
  try{process.chdir(work);build(false,sources)}finally{process.chdir(cwd)}
 }
 render()
 const dist=path.join(work,'dist')
 return {root,home,render,dist,read:file=>fs.readFileSync(path.join(dist,file),'utf8')}
}

test('CV address is optional, printable, and never inferred from other profiles',()=>{
 const profile=JSON.parse(fs.readFileSync('home.json','utf8'))
 const choose=cvEmail=>normalizeHome({...profile,homepage:{...profile.homepage,cvEmail}})
 assert.ok(!cvPage(choose('')).split('class="prose"')[0].includes('mailto:'))
 const email='hello+notes@example.org'
 assert.ok(cvPage(choose(email)).includes('<a href="mailto:'+email+'">'+email+'</a>'))
 for(const bad of ['<script>','me@example.org?subject=spam','a@b.c\r\nBcc:test@example.org','someone@example.org,other@example.com']){
  assert.throws(()=>choose(bad),/이메일/)
 }
})

test('Dates, display aliases, source context and search labels survive a full build',t=>{
 const {read,home,render}=fixture(t)
 const about=read('about.html')
 const timeline=about.split('id="archive"')[1].split('</ol>')[0]
 assert.deepEqual(Array.from(timeline.matchAll(/<time datetime="([^"]+)"/g),m=>m[1]),['2026-12','2026-11-12','2026-11','2025'])
 assert.doesNotMatch(timeline,/Unknown|Not on timeline/)
 assert.match(read('cv.html'),/Example language exam 123\/456/)
 for(const file of ['index.html','about.html','research.html','catalog.js','search.js','feed.xml']){
  assert.doesNotMatch(read(file),/Example language exam|123\/456/,file)
 }
 assert.match(timeline,/Research example/)
 assert.match(timeline,/티스토리 Book Club/)
 assert.match(read('tistory-38.html'),/class="archiveNote"/)
 assert.match(read('tistory-73.html'),/<h1>Custom author title<\/h1>/)
 assert.match(read('tistory-72.html'),/Signal Processing · Final exam notes/)
 assert.match(read('feed.xml'),/<title>Final Exam Note<\/title>/)
 assert.equal(read('playground.html').match(/class="labThumb"/g)?.length,2)
 assert.match(read('playground.html'),/Other lab/)
 const catalog=JSON.parse(read('catalog.js').slice('window.catalog='.length,-1))
 assert.ok(catalog.find(p=>p.slug==='tistory-72').aliases.includes('Final Exam Note'))
 assert.ok(catalog.find(p=>p.slug==='denoising').aliases.includes('Why does a denoiser predict a point in between?'))
 assert.ok(catalog.find(p=>p.title==='恋愛裁判').aliases.includes('연애재판'))
 assert.match(read('studio.html'),/data-aliases="[^"]*renai saiban/)
 for(const page of ['index','cv','studio','research','about','playground','notes','locked','tistory-38','404']){
  const html=read(page+'.html')
  assert.doesNotMatch(html.match(/<nav .*?<\/nav>/)[0],/locked.html/)
  assert.match(html,/<footer [^>]*lang="en".*href="locked.html">Locked/)
  assert.match(html,/id="finder" lang="en" aria-label="Search the site"/)
 }
 home.pages.about.order=['tistory-73','tistory-38']
 render()
 const ordered=read('about.html').split('id="archive"')[1].split('</ol>')[0]
 assert.deepEqual(Array.from(ordered.matchAll(/<li><a [^>]*href="([^"]+)"/g),m=>m[1]).slice(0,3),
  ['tistory-73.html','tistory-38.html','https://example.org/paper'])
 home.pages.about.showPosts=false
 render()
 assert.doesNotMatch(read('about.html'),/id="archive"/)
})

test('Public excerpts match the feed and OG; redrawn figures retain their descriptions and credit across renames',t=>{
 const {read}=fixture(t,true)
 const catalog=JSON.parse(read('catalog.js').slice('window.catalog='.length,-1))
 const note=read('tistory-72.html'),mdp=read('tistory-55.html')
 for(const [slug,html] of [['tistory-72',note],['tistory-55',mdp]]){
  const {summary}=catalog.find(p=>p.slug===slug)
  assert.ok(summary&&!summary.includes('An informal opening'))
  assert.ok(html.includes('name="description" content="'+summary+'"'))
  assert.ok(html.includes('property="og:description" content="'+summary+'"'))
  assert.ok(read('feed.xml').includes('<description>'+summary+'</description>'))
 }
 assert.match(note,/<div data-nosnippet><p>An informal opening\.<\/p>/)
 assert.match(read('search.js'),/An informal opening/)
 const scan=read('linear-notes.html')
 const words=JSON.parse(read('search.js').slice('window.qxText='.length,-1))['linear-notes']
 assert.match(scan,/alt="응용선형대수 필기.*LU 분해/)
 assert.match(scan,/alt="A &amp; B"/)
 assert.match(words,/rank-nullity/)
 assert.match(words,/A & B/)
 assert.doesNotMatch(words,/그림 1/)
 assert.match(mdp,/<span class="katex" data-nosnippet>/)
 assert.match(mdp,/An author caption\./)
 const rl=read('tistory-58.html'),games=read('games.html')
 for(const [page,count] of [[mdp,6],[rl,5],[games,6]]){
  assert.equal(page.match(/개념 참고 · CSED342 강의자료 \(Hwanjo Yu\)/g)?.length,count)
  const figures=Array.from(page.matchAll(/alt="([^"]+)" src="\.\/media\/p\d+-0[1-6]\.webp" width="(\d+)" height="(\d+)"[^>]*><\/p>\s*<p><em>개념 참고/g))
  assert.equal(new Set(figures.map(m=>m[1])).size,count)
  assert.ok(figures.every(([,alt,width,height])=>alt.length>30&&+width===1680&&+height>0))
 }
 assert.match(games,/alt="My diagram"[^>]+><\/p>\s*<p><em>My caption\./)
 assert.match(rl,/15, 12, 7[^"]*11\.33/)
 assert.match(rl,/85%, 5%, 5%, 5%/)
 assert.match(games,/−27\.5, −24\.5, −2/)
 assert.match(games,/114[^"]*11\.4/)
 assert.match(games,/10은 생략/)
})

// Headless Chrome runs the actual site JS and CSS with no external credentials.
// Use a loopback server so same-origin frames and local storage work normally.
function checks(){
 const out=document.querySelector('output')
 function check(value,label){if(!value)throw Error(label)}
 const frame=document.querySelector('iframe')
 async function page(name,width,height=844){
  frame.width=width
  frame.height=height
  await new Promise(resolve=>{frame.onload=resolve;frame.src=name+'.html'})
  const doc=frame.contentDocument
  check(doc.documentElement.scrollWidth<=width+1,name+' overflow at '+width+'px, measured '+doc.documentElement.scrollWidth)
  return sel=>doc.querySelector(sel)
 }
 function checkCourseLink(find){
  const link=find('.morePosts a')
  check(link?.getAttribute('href')==='notes.html?course=CSED342&sort=old'&&link.textContent==='CSED342 전체 보기 →','course link')
  check(!find('.morePosts .adjacent')&&find('.morePosts').querySelectorAll('a').length===1,'no chronological links on a chosen path')
 }
 async function run(){
  for(const width of [320,390,1280]){
   const home=await page('index',width)
   check([...home('.recentPosts').querySelectorAll('a.row')].filter(a=>a.offsetWidth).length===(width<=650?3:6),'visible rows '+width)
   if(width<650){
    for(const sel of ['#find','#menu','#theme','.changer button']){
     const button=home(sel)
     check(button.offsetWidth>=44&&button.offsetHeight>=44,'touch target '+sel)
    }
    const menu=home('#menu'),doc=menu.ownerDocument
    menu.focus();menu.click()
    check(doc.activeElement===home('#primaryNav a'),'menu opens on first link '+width)
    home('#primaryNav a+a').focus()
    check(menu.getAttribute('aria-expanded')==='true','menu stays open across links')
    doc.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
    check(doc.activeElement===menu&&menu.getAttribute('aria-expanded')==='false','Escape restores menu trigger')
    menu.click();home('#find').focus()
    check(menu.getAttribute('aria-expanded')==='false','menu closes on focus exit')
   }
   home('#find').click()
   check(home('#finder').open,'open search')
   const search=home('#finder input')
   search.value='renai saiban'
   await search.oninput()
   check(home('#results a')?.textContent.includes('恋愛裁判'),'global music alias')
   search.value='informal opening'
   await search.oninput()
   check(home('#results .snippet')?.textContent.includes('연속 신호'),'body result uses note summary')
   home('#finder').close()
   const related=await page('related',width)
   const a=related('.prose .post-link'),sheet=related('dialog.postPreview')
   check(a?.getAttribute('href')==='tistory-72.html#s1','section link')
   check(related('.readingPath a')?.textContent.includes('이어 읽기'),'manual reading order')
   a.focus()
   if(width<=650)a.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}))
   else{
    a.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}))
    check(!related('[role=tooltip].postPreview').hidden,'hover preview')
    a.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true}))
   }
   check(sheet?.open&&sheet.textContent.includes('연속 신호')&&sheet.textContent.includes('Lecture 8'),'preview text '+width)
   check(sheet.querySelector('a').href===a.href,'preview link')
   check(sheet.getBoundingClientRect().right<=width&&sheet.getBoundingClientRect().left>=0,'preview width')
   sheet.querySelector('button').click()
   check(!sheet.open,'close preview')
   const dest=await page('tistory-72',width)
   check(dest('#s1')&&dest('.articleConnections li a')?.getAttribute('href')==='related.html','backlink')
   check(dest('.morePosts .adjacent a'),'backlinks alone keep chronological links')
   const studio=await page('studio',width)
   studio('#work-in-progress img').click()
   check(studio('#photoZoom').open&&studio('#photoZoom .caption').textContent==='Sketch 1','open WIP preview')
   studio('#photoZoom').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))
   check(studio('#photoZoom .caption').textContent==='Sketch 2','step through WIP only')
   studio('#photoZoom').close()
   for(const [query,title] of [['연애재판','恋愛裁判'],['renai saiban','恋愛裁判'],['コネクト','Connect'],['요네즈 켄시','IRIS OUT'],['타분','たぶん']]){
    const box=studio('#scoreQuery')
    box.value=query;box.oninput()
    check(studio('#scoreList li:not([hidden]) strong')?.textContent===title,query)
   }
   const finder=studio('#finder'),field=studio('#finder input'),score=studio('#score-33254033')
   check(score.hidden,'Studio filter hides FIRE BIRD')
   studio('#find').click()
   field.value='FIRE BIRD';await field.oninput()
   const changed=new Promise(resolve=>frame.contentWindow.addEventListener('hashchange',resolve,{once:true}))
   studio('#results a .resultText').click()
   check(!finder.open,'same-page search closes on click')
   await changed
   check(frame.contentWindow.location.hash==='#'+score.id&&!score.hidden,'navigate to filtered score')
   studio('#scoreQuery').value='타분';studio('#scoreQuery').oninput()
   check(score.hidden,'hide selected score again')
   studio('#find').click()
   field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))
   check(!finder.open&&!score.hidden,'Enter reveals the same score without a hash change')
   const mdp=await page('tistory-55',width)
   check(mdp('.readingPath a')?.getAttribute('href')==='tistory-57.html','first article in reading order')
   checkCourseLink(mdp)
   const diagram=mdp('.prose img')
   check(diagram.width>width*0.45&&diagram.width<=width&&diagram.height>0,'responsive MDP figure '+width)
   const middle=await page('tistory-57',width)
   const links=[...middle('.articleConnections').querySelectorAll('a')]
   check(links.map(a=>a.getAttribute('href')).join(',')==='tistory-55.html,dice-game.html','paired navigation without duplicates')
   checkCourseLink(middle)
   check(links.every(a=>a.offsetHeight>=44),'reading order target size')
   const labs=await page('playground',width)
   check(labs('.labThumb').clientWidth>30,'thumbnail')
   const demo=await page('dice-game',width)
   checkCourseLink(demo)
   check([...demo('.readingPath').querySelectorAll('a')].map(a=>a.getAttribute('href')).join(',')==='tistory-57.html,tistory-58.html','dice demo in reading order')
   demo('.lab button.primary').click()
   demo('.lab button.primary').click()
   for(const [discount,decision] of [['0.89','quit'],['0.90','동점'],['0.91','stay']]){
    const range=demo('.lab input')
    range.value=discount;range.oninput()
    check(demo('.lab output').textContent.includes(decision),'discount '+discount)
   }
   if(width<650){
    const predict=await page('denoising',width,540)
    const dock=predict('.readerDock'),lab=predict('.lab').getBoundingClientRect()
    const rect=dock.getBoundingClientRect()
    check(rect.width&&rect.top<lab.bottom&&rect.bottom>lab.top,'demo crosses dock at '+width)
    check(getComputedStyle(dock).opacity==='0'&&getComputedStyle(dock).pointerEvents==='none','demo unobstructed '+width)
    predict('.openToc').focus()
    check(dock.ownerDocument.activeElement===predict('.openToc'),'keyboard access to dock')
    if(dock.ownerDocument.hasFocus())check(getComputedStyle(dock).opacity==='1','focused dock is visible')
    predict('.openToc').click()
    check(predict('.tocSheet').open,'open mobile outline')
    predict('.tocSheet button').click()
    check(!predict('.tocSheet').open,'close mobile outline')
   }
   const article=await page('denoising',width,1100)
   check(getComputedStyle(article('.readerDock')).opacity==='1','dock visible clear of demo')
   const notes=await page('notes',width)
   const guides=notes('.studyGuides')
   check(guides&&!guides.hidden,'learning paths visible')
   const route=guides.querySelector('details')
   route.open=true
   check(route.querySelectorAll('a').length>=2&&guides.scrollWidth<=guides.clientWidth+1,'readable path')
   const query=notes('.filters input')
   query.value='rank-nullity';await query.oninput()
   check(guides.hidden&&notes('#entries .row:not([hidden])')?.getAttribute('href')==='linear-notes.html','find handwritten note by alt')
   query.value='';await query.oninput()
   check(!guides.hidden&&route.open,'restore paths after search')
   for(const name of ['research','about','cv','tistory-72'])await page(name,width)
  }
 }
 run().then(()=>out.textContent='PASS',err=>out.textContent='FAIL '+err.message)
}
const chrome=['/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p=>fs.existsSync(p))
test('Production UI at 320, 390 and 1280 px',{skip:chrome?false:'Chrome not installed',timeout:60000},async t=>{
 const {root,dist}=fixture(t,true)
 const server=createServer((req,res)=>{
  const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:")
  if(!file){
   res.setHeader('Content-Type','text/html; charset=utf-8')
   res.end('<!doctype html><meta charset="utf-8"><output></output><iframe height="844"></iframe><script>('+checks.toString()+')()</script>')
   return
  }
  const mime={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',avif:'image/avif',woff2:'font/woff2',png:'image/png',webp:'image/webp'}[file.split('.').pop()]
  if(!mime||!/^[a-zA-Z0-9._/-]+$/.test(file)||file.includes('..')||!fs.statSync(path.join(dist,file),{throwIfNoEntry:false})?.isFile()){
   res.writeHead(404);res.end();return
  }
  res.setHeader('Content-Type',mime)
  res.end(fs.readFileSync(path.join(dist,file)))
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{
  const url='http://127.0.0.1:'+server.address().port+'/'
  const {stdout}=await promisify(execFile)(chrome,['--headless','--disable-background-networking','--no-first-run','--disable-extensions','--user-data-dir='+path.join(root,'chrome'),'--virtual-time-budget=25000','--dump-dom',url],{timeout:48000})
  assert.equal(stdout.match(/<output>(.*?)<\/output>/)?.[1],'PASS')
 }finally{server.closeAllConnections();server.close()}
})

test('Recommended paths respect visibility, direction, current titles and arbitrary cycles',async()=>{
 const {readingGuides}=await import('./build.mjs')
 const rows=['a','b','c','d'].map(slug=>({slug,url:slug+'.html',title:'<'+slug+'>',tag:'CS'}))
 const guides=(rows,edges)=>readingGuides(rows,slug=>({readNextSlug:edges[slug]}))
 const list=guides([...rows].reverse(),{a:'b',b:'c',c:'d'})
 assert.match(list,/4편/)
 assert.equal((list.match(/<details>/g)||[]).length,1)
 assert.match(list,/a\.html.*&lt;a&gt;.*b\.html.*c\.html.*d\.html/)
 assert.doesNotMatch(guides(rows.filter(p=>p.slug!=='b'),{a:'b',b:'c',c:'d'}),/[ab]\.html/)
 assert.equal(guides(rows,{a:'b',b:'a',c:'c'}),'')
})

test('Notes keeps manual group and post order, escapes headings and skips unavailable members',async()=>{
 const {readingGuides}=await import('./build.mjs')
 const posts=['a','b','c'].map(slug=>({slug,url:slug+'.html',title:slug.toUpperCase(),tag:'CS'}))
 const view=slug=>({readNextSlug:slug==='a'?'b':null})
 const render=guides=>readingGuides(posts,view,normalizePages({notes:{guides}}).notes.guides)
 assert.equal(render(),render(null))
 assert.match(render(),/CS · A.*a\.html.*b\.html/)
 assert.equal(render([]),'')
 const groups=[
  {title:' <Intro> & basics ',posts:['c']},
  {title:'Omit this heading',posts:['hidden']},
  {title:'Unfinished',posts:[]},
  {title:' ',posts:['hidden','b','c','a']}
 ]
 const html=render(groups)
 assert.equal((html.match(/<details>/g)||[]).length,2)
 assert.match(html,/&lt;Intro&gt; &amp; basics<.*1편.*c\.html.*CS · B<.*3편.*b\.html.*c\.html.*a\.html/)
 assert.doesNotMatch(html,/Omit this heading|Unfinished|hidden|<Intro>/)
 assert.deepEqual(groups[3].posts,['hidden','b','c','a'])
})

test('Notes rejects duplicate members, invalid slugs and malformed groups',()=>{
 for(const guides of [false,[null],[{}],[{posts:['a','a']}],[{posts:['../a']}],[{posts:[],title:'a'.repeat(161)}]]){
  assert.throws(()=>normalizePages({notes:{guides}}),/추천 학습 순서/)
 }
})
