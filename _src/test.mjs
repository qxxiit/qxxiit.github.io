import {openSource,sealSource} from './post-source.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {render} from './render.mjs'
import {build,slugOk,articleSummary} from './build.mjs'
const archive=fs.readdirSync('posts').filter(f=>f.endsWith('.md.enc'))
import {editor} from './standalone.mjs'
import {save,list,content} from './storage.mjs'
import {hydrate} from './assets/labs.js'
import vm from 'node:vm'
test('Public index and slugs',()=>{
 assert.ok(archive.every(f=>slugOk(f.slice(0,-7))))
 for(const bad of ['index','editor','notes','../abc','-a','a/b'])assert.equal(slugOk(bad),false)
})
test('Public excerpts prefer author summaries and skip formatting, headings and images',()=>{
 assert.equal(articleSummary({summary:'My summary.',body:'Other.'}),'My summary.')
 assert.equal(articleSummary({summary:'   ',body:'## Intro\n\n![Alt](./cover.jpg)\n\n> TL;DR 값은 **3.14** 입니다. 다음 문장.'}),'값은 3.14 입니다.')
 assert.equal(articleSummary({body:'A [linked](https://example.org) sentence! Second.'}),'A linked sentence!')
 assert.equal(articleSummary({format:'text',body:'![test](data:image/png;base64,AAAA)\nHello\nworld? More.'}),'Hello world?')
 assert.equal(articleSummary({format:'rich',body:JSON.stringify({v:1,children:[
  {tag:'h2',children:['Title']},{tag:'p',children:['One ',{tag:'strong',children:['sentence.']},' Two.']}
 ]})}),'One sentence.')
 assert.equal(articleSummary({body:'![no text](data:image/png;base64,AAAA)'}),'')
})
test('Imported study notes use display copy only for the original slug and title',()=>{
 const previews=[
  ['tistory-73','Final Exam Note (Lec8-16)',/게임에서의 의사결정.*신경망/],
  ['tistory-72','Final Exam Note',/연속 신호.*신호 변환/],
  ['tistory-44','Chebyshev Inequality (& Hoeffding), ideas about RL',/신뢰도.*확률 부등식/],
  ['tistory-50','Fitting Models',/optimizers.*Muon/],
  ['tistory-55','Markov Decision Process',/주사위.*누적 보상/]
 ]
 for(const [slug,title,topics] of previews){
  const post={slug,title,summary:' ',body:'A different opening.'}
  assert.match(articleSummary(post),topics)
  assert.equal(articleSummary({...post,summary:' My own wording. '}),'My own wording.')
  assert.equal(articleSummary({...post,title:'A new title'}),post.body)
  assert.equal(articleSummary({...post,slug:'a-new-post'}),post.body)
  assert.equal(post.summary,' ')
 }
})
test('Excerpts select a clean sentence, preferring an explicit takeaway over the introduction',()=>{
 assert.equal(articleSummary({body:'오늘은 늦게 일어났다.\n\n---\n\n## 1강\n\n신호의 복원 조건을 살펴본다.'}),'신호의 복원 조건을 살펴본다.')
 assert.equal(articleSummary({body:'TL;DR: 중요한 요약.\n\n---\n\n## 내용\n\n다음 문장.'}),'중요한 요약.')
 const body='오늘은 늦게 일어났다.\n\n> **TL;DR**: $\\mu$를 구한다. 표본이 늘면 오차가 줄어든다. 다음 문장.'
 assert.equal(articleSummary({body}),'표본이 늘면 오차가 줄어든다.')
 assert.equal(articleSummary({body:'Intro.\n\n> [요약] **핵심**을 [그림](./fig)으로 설명한다.'}),'핵심을 그림으로 설명한다.')
 assert.equal(articleSummary({body:'2026. 6. 1.\n\n$$\nx + y = 1\n$$\n\n\x60fit(x)\x60을 실행한다. 두 방법을 비교한다.'}),'두 방법을 비교한다.')
 for(const format of ['text','markdown']){
  for(const expression of ['\\beta \\in [0,1)','\\(x+y\\)','$x+y$','x/2^k']){
   assert.equal(articleSummary({format,body:expression+' appears here. We compare the updates.'}),'We compare the updates.')
  }
  assert.equal(articleSummary({format,body:'\\mu and \\sigma. $$x^2$$'}),'')
  assert.equal(articleSummary({format,body:'The value $\\text{e.g. variance}$ is used. Compare estimates.'}),'Compare estimates.')
  assert.equal(articleSummary({format,body:'Use $$x^2$$ in the proof. Compare estimates.'}),'Compare estimates.')
  assert.equal(articleSummary({format,body:'A short\nexample'}),'A short example')
  assert.equal(articleSummary({format,body:'It costs $5 or $10. Next.'}),'It costs $5 or $10.')
 }
 const rich=children=>articleSummary({format:'rich',body:JSON.stringify({v:1,children})})
 const math={tag:'math',tex:'\\mu'}
 const noise=[{tag:'pre',children:['const x = 1.']},{...math,block:true},{tag:'p',children:[math,' is the mean.']}]
 assert.equal(rich(noise),'')
 assert.equal(rich([...noise,{tag:'p',children:['Compare ',{tag:'em',children:['two means.']},' Another idea.']}]),'Compare two means.')
 assert.equal(articleSummary({body:'## Heading\n\n~~~js\nconsole.log(1)\n~~~\n\n|a|b|\n|--|--|\n|1|2|'}),'')
 assert.equal(articleSummary({body:'가'.repeat(241)}),'가'.repeat(239)+'…')
})
test('Math cannot supply a partial excerpt through Markdown, rich or plain text',()=>{
 const clean='두 추정량의 오차를 비교한다.'
 for(const format of ['text','markdown','rich']){
  for(const math of ['\\begin{gather*}\nx_i = 2.\n\\end{gather*}','\\text{e.g. mean}을 쓴다.',
   '$x_i\n+ y_j$를 대입한다.','\\[x + y.\\]','\\(\\lambda_i \\in \\R\\)','x_i = 3.']){
   const doc=text=>format==='rich'?JSON.stringify({v:1,children:[{tag:'p',children:[text]}]}):text
   assert.equal(articleSummary({format,body:doc(math)}),'',format+' '+math)
   assert.equal(articleSummary({format,body:doc(math+'\n\n'+clean)}),clean,format+' '+math)
  }
 }
})
test('A table of contents never becomes a description or a prefix to the first sentence',()=>{
 const lead='두 방법의 계산 비용을 비교한다.'
 for(const outline of ['# Contents\n### A\n### B','I. Sampling\nII. Aliasing\nIII. Recovery',
  '1. 가설 2. 검정 3. 결론','목차\n- 개요\n- 실험','[Intro](#intro)\n[Results](#results)',
  '**Momentum**\n**Adam**\n**SGD**','Sampling · Aliasing · Recovery','목차\n\n설계\n\n실험',
  '개요, 구현, 결과','1. Subtyping vs. Subclassing']){
  for(const format of ['text','markdown']){
   assert.equal(articleSummary({format,body:outline}),'',format+' '+outline)
   assert.equal(articleSummary({format,body:outline+'\n\n'+lead}),lead,format+' '+outline)
  }
 }
 const rich=children=>articleSummary({format:'rich',body:JSON.stringify({v:1,children})})
 const contents=[{tag:'h2',children:['목차']},{tag:'ol',children:['Intro','Results'].map((name,i)=>
  ({tag:'li',children:[{tag:'a',href:'#s'+i,children:[name]}]}))}]
 assert.equal(rich(contents),'')
 assert.equal(rich([...contents,{tag:'p',children:[lead]}]),lead)
 for(const format of ['text','markdown']){
  assert.equal(articleSummary({format,body:'이번 주의 목표는 세 가지다:\n공부, 합주, 운동.'}),'이번 주의 목표는 세 가지다: 공부, 합주, 운동.')
  assert.equal(articleSummary({format,body:'We study\nthe mean\nof a sample.'}),'We study the mean of a sample.')
  assert.equal(articleSummary({format,body:'측정값을\n여러 번 더해\n평균을 구한다.'}),'측정값을 여러 번 더해 평균을 구한다.')
 }
})
test('Markdown, math, tables, code, safe URLs and callouts',()=>{
 const {html,toc}=render('## 제목\n\n:::definition[T]\n$x^2$와 **설명**\n:::\n\n| a | b |\n| --- | --- |\n| c | d |\n\n```python\nprint("$x$")\n```\n\n<script>alert(1)</script>\n\n[a](javascript:alert(1))\n\n![이미지](data:image/png;base64,aGk=)')
 assert.equal(toc.length,1)
 for(const part of ['class="inset"','class="katex"','<table>','<strong>설명','<pre>','$x$','<img'])assert.ok(html.includes(part),part)
 assert.doesNotMatch(html,/<script|href="javascript/)
})
test('Editor bundles compile and render identically',()=>{
 for(const mode of [false,true]){
 const code=editor(mode,[]).split('<script>').pop().split('</script>')[0]
 new vm.Script(code)
 const prefix=code.split('const q=s=>document.querySelector(s),body=')[0]
 const s='## 확인\n\n$\\lambda_i \\in \\R$'
 returnCheck(prefix,s)
 }
 function returnCheck(prefix,s){
 const ctx={source:s}
 vm.runInNewContext(prefix+'globalThis.html=render(source).html;})()',ctx)
 assert.equal(ctx.html,render(s).html)
 }
})
test('Save, reopen, publish, edit privately and clean build in isolation',()=>{
 const cwd=process.cwd(),dir=fs.mkdtempSync(join(tmpdir(),'qxxiit-check-'))
 try{
 for(const f of ['assets','vendor','render.mjs','locked-fragment.html'])fs.cpSync(f,join(dir,f),{recursive:true})
 fs.mkdirSync(join(dir,'project'))
 for(const name of ['assets','vendor','render.mjs','locked-fragment.html'])fs.renameSync(join(dir,name),join(dir,'project',name))
 for(const name of ['media','sealed'])if(fs.existsSync('../'+name))fs.cpSync('../'+name,join(dir,name),{recursive:true})
 process.chdir(join(dir,'project'))
 fs.mkdirSync('posts')
 fs.mkdirSync('.private/keys',{recursive:true,mode:0o700})
 const key=randomBytes(32)
 fs.writeFileSync('.private/keys/post-source.key',key,{mode:0o600})
 const p={slug:'example',title:'PRIVATE_TITLE',tag:'Tag',date:'2026-12-27',summary:'',subject:'Notes',body:'PRIVATE_BODY'}
 save(p);assert.equal(content(p.slug).body,p.body);assert.ok(list().some(x=>x.slug===p.slug&&x.draft))
 build();assert.ok(!fs.existsSync('dist/example.html'))
 save({...p,title:'Published',body:'Hello'},true)
 assert.ok(fs.readFileSync('dist/example.html','utf8').includes('Hello'))
 const ciphertext=fs.readFileSync('posts/example.md.enc')
 assert.ok(!ciphertext.includes('Published'))
 assert.ok(!fs.existsSync('posts/example.md'))
 const plain=openSource('example',ciphertext,key)
 assert.ok(plain.includes('Hello'))
 assert.notDeepEqual(sealSource('example',plain,key),ciphertext)
 assert.throws(()=>openSource('other',ciphertext,key))
 assert.throws(()=>openSource('example',ciphertext,randomBytes(32)))
 const live=content('example')
 assert.throws(()=>save({...p,published:true,date:'2027-02-29'},true),/발행일/)
 assert.equal(content('example').title,p.title) // Invalid publication keeps the draft for correction.
 assert.deepEqual(fs.readFileSync('posts/example.md.enc'),ciphertext)
 save({...live,date:'2028-02-29'},true)
 assert.equal(content('example').date,'2028-02-29')
 assert.ok(fs.readFileSync('dist/example.html','utf8').includes('2028-02-29'))
 save({...p,published:true})
 assert.throws(()=>save(p,true))
 build()
 for(const name of fs.readdirSync('dist').filter(f=>f.endsWith('.html')||f.endsWith('.js'))){
 const text=fs.readFileSync('dist/'+name,'utf8')
 assert.doesNotMatch(text,/PRIVATE_BODY|PRIVATE_TITLE|editor\.html|katex-error/)
 if(name.endsWith('.html')){
  assert.ok(text.includes('property="og:image" content="https://qxxiit.github.io/assets/og.png"'),name)
  assert.ok(fs.existsSync('dist/assets/og.png'))
  const assets=['assets/main.css','assets/mark.svg','app.js','catalog.js','assets/theme.js','vendor/katex.min.css','search.js']
  if(name==='locked.html')assets.push('assets/locked.css','assets/locked.js')
  for(const asset of assets){
   const id=createHash('sha256').update(fs.readFileSync('dist/'+asset)).digest('hex').slice(0,12)
   assert.ok(text.includes('"'+asset+'?v='+id+'"'))
  }
 }
 if(name.endsWith('.html'))for(const [,file]of text.matchAll(/(?:src|href)="([^"]+)"/g)){
 if(!/^(?:https?:|#|data:|mailto:)/.test(file))assert.ok(fs.existsSync('dist/'+file.replace(/\?v=[a-f0-9]{12}$/,'')),name+' → '+file)
 }
 }
 assert.match(fs.readFileSync('dist/feed.xml','utf8'),/<description>Hello<\/description>/)
 assert.match(fs.readFileSync('dist/example.html','utf8'),/name="description" content="Hello"/)
 assert.match(fs.readFileSync('dist/catalog.js','utf8'),/"summary":"Hello"/)
 execFileSync(process.execPath,['--check','dist/app.js'])
 }finally{process.chdir(cwd);fs.rmSync(dir,{recursive:true,force:true})}
})
function demo(kind){
 const nodes={input:{value:kind==='DenoiseDemo'?-.693:1},strong:{},i:{},output:{},svg:{},p:{},button:Array.from({length:5},()=>({setAttribute(){},removeAttribute(){}})),span:[{},{}],'.posterior div':{style:{}},'.labReplay':{}}
 nodes.i.style={}
 hydrate({querySelectorAll:s=>s==='.lab'?[{dataset:{kind,gamma:'1'},querySelector:s=>nodes[s],querySelectorAll:s=>nodes[s]}]:[]})
 return nodes
}
test('Dice decisions and discount boundary',()=>{
 const d=demo('ValueIterationDemo')
 d.button[2].onclick();assert.match(d.output.textContent,/10.000.*quit/)
 d.button[2].onclick();assert.match(d.output.textContent,/10.667.*stay/)
 d.input.value=.9;d.input.oninput();d.button[1].onclick();assert.match(d.output.textContent,/동점/)
})
test('Denoising mean',()=>{
 const d=demo('DenoiseDemo');d.button[1].onclick();assert.match(d.output.textContent,/-0.600/)
 assert.equal(d['.labReplay'].hidden,false)
 d.input.value=0;d.input.oninput();assert.match(d.output.textContent,/ 0.000/)
 assert.equal(d['.posterior div'].style.width,'50%')
 d.button[4].onclick();assert.equal(d.i.hidden,true);assert.equal(d.output.textContent,'')
})
test('Offline editor, save a Korean draft, reopen and check preview',async()=>{
 const nodes=new Map()
 function get(s){
 if(!nodes.has(s))nodes.set(s,{value:'',textContent:'',hidden:false,addEventListener(){},replaceChildren(){},focus(){},querySelectorAll:()=>[]})
 return nodes.get(s)
 }
 const code=editor(false,[]).split('<script>').pop().split('</script>')[0]
 const store={}
 const ctx={document:{querySelector:get,querySelectorAll:()=>[]},window:{localStorage:store},location:{search:''},URLSearchParams,Option:function(){},clearTimeout,setTimeout}
 await vm.runInNewContext(code,ctx)
 assert.equal(get('#state').textContent,'새 초안')
 get('#title').value='테스트'
 get('#slug').value='hello'
 get('#format').value='markdown';get('#format').onchange()
 get('#body').value='안녕 **테스트** $x^2$'
 get('#body').oninput()
 await get('#save').onclick()
 assert.ok(store['qxxiit:hello'])
 await get('#new').onclick()
 await get('#docs').onchange({target:{value:'hello'}})
 assert.equal(get('#title').value,'테스트')
 assert.match(get('article').innerHTML,/<strong>테스트<\/strong>/)
 assert.match(get('article').innerHTML,/class="katex"/)
})

test('Portable editor includes its fonts and scripts but no seed posts or network dependencies',()=>{
 const html=editor(false,[])
 const page=html.split('<script>').at(0)
 assert.doesNotMatch(page,/<link rel="stylesheet"|<script src=|url\(fonts\/|<img src="assets/)
 assert.match(page,/data:font\/woff2;base64,/)
 assert.match(page,/id="visual"[^>]+contenteditable="true"/)
 assert.match(page,/id="toolbar"/)
 assert.match(page,/\.qx-toolbar/)
 assert.match(page,/\.qxInsert/)
 assert.match(html,/const server=false,seed=\[\];/)
 assert.match(html,/function createVisual\(/)
 assert.match(html,/function portableRichFile\(/)
 const code=html.split('<script>').pop().split('</script>')[0]
 new vm.Script(code)
 const hostile=editor(false,[{slug:'check',title:'</script><script>alert(1)</script>',body:'<!--<script></script> -->'}])
 assert.doesNotMatch(hostile,/<script>alert\(1\)<\/script>/)
})

test('Visual draft saves preserve unchanged source and only convert body edits',async()=>{
 // Exercise the adapter independently of browser selection and layout APIs.
 const nodes=new Map()
 function get(s){
  if(!nodes.has(s))nodes.set(s,{value:'',textContent:'',hidden:false,addEventListener(){},replaceChildren(){},focus(){},querySelectorAll:()=>[]})
  return nodes.get(s)
 }
 const store={},post={slug:'test',title:'원본 제목',body:'## 원본\n\n한글 **굵게**',subject:'Notes',date:'2026-12-27'}
 const ctx={document:{querySelector:get,querySelectorAll:()=>[],createRange(){}},window:{localStorage:store},location:{search:'?slug=test'},URLSearchParams,Option:function(){},clearTimeout,setTimeout,
  fakeVisual({onChange}){
   const visual={changed:false,empty:false,load(source,format){this.source=source;this.type=format;this.changed=false},focus(){},body(){return this.source},expanded(){return this.source},onChange}
   ctx.view=visual;return visual
  }}
 const code=editor(false,[post]).split('<script>').pop().split('</script>')[0]
 await vm.runInNewContext(code.replace('?createVisual({','?fakeVisual({'),ctx)
 assert.equal(get('#format').value,'rich')
 assert.equal(get('#body').hidden,true)
 assert.equal(ctx.view.type,'markdown')
 get('#title').value='고친 제목'
 await get('#save').onclick()
 const stored=()=>JSON.parse(store['qxxiit:test'])
 assert.equal(stored().format,'markdown')
 assert.equal(stored().body,post.body)
 assert.equal(stored().title,'고친 제목')
 const edited=JSON.stringify({v:1,children:[{tag:'p',children:['본문 ',{tag:'b',children:['굵게']}]}]})
 ctx.view.source=edited;ctx.view.changed=true;ctx.view.onChange()
 await get('#save').onclick()
 assert.equal(stored().format,'rich')
 assert.equal(stored().body,edited)
 await get('#new').onclick()
 assert.equal(ctx.view.type,'rich')
 await get('#docs').onchange({target:{value:'test'}})
 assert.equal(ctx.view.source,edited)
 await get('#toggle').onclick()
 assert.match(get('article').innerHTML,/<p>본문 <b>굵게<\/b><\/p>/)
})
