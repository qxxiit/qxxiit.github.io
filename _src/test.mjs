import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {render} from './render.mjs'
import {build,published,slugOk} from './build.mjs'
const archive=published().filter(p=>p.originalId)
import {editor} from './standalone.mjs'
import {save,list,content} from './storage.mjs'
import {hydrate} from './assets/labs.js'
import vm from 'node:vm'
test('Public index and slugs',()=>{
 assert.equal(archive.length,28);assert.equal(new Set(archive.map(x=>x.url)).size,28)
 for(const bad of ['index','editor','notes','../abc','-a','a/b'])assert.equal(slugOk(bad),false)
})
test('Markdown, math, tables, code, safe URLs and callouts',()=>{
 const {html,toc}=render('## 제목\n\n:::definition[T]\n$x^2$와 **설명**\n:::\n\n| a | b |\n| --- | --- |\n| c | d |\n\n```python\nprint("$x$")\n```\n\n<script>alert(1)</script>\n\n[a](javascript:alert(1))\n\n![이미지](data:image/png;base64,aGk=)')
 assert.equal(toc.length,1)
 for(const part of ['class="inset"','class="katex"','<table>','<strong>설명','<pre>','$x$','<img'])assert.ok(html.includes(part),part)
 assert.doesNotMatch(html,/<script|href="javascript/)
})
test('Editor bundles compile and render identically',()=>{
 for(const mode of [false,true]){
 const code=editor(mode).split('<script>').pop().split('</script>')[0]
 new vm.Script(code)
 const prefix=code.split('const q=s=>document.querySelector(s),body=')[0]
 const s=published()[0].body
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
 for(const f of ['assets','posts','vendor','render.mjs','locked-fragment.html'])fs.cpSync(f,join(dir,f),{recursive:true})
 fs.mkdirSync(join(dir,'project'))
 for(const name of ['assets','posts','vendor','render.mjs','locked-fragment.html'])fs.renameSync(join(dir,name),join(dir,'project',name))
 for(const name of ['media','sealed'])if(fs.existsSync('../'+name))fs.cpSync('../'+name,join(dir,name),{recursive:true})
 process.chdir(join(dir,'project'))
 const p={slug:'example',title:'PRIVATE_TITLE',tag:'Tag',date:'2026-12-27',summary:'',subject:'Notes',body:'PRIVATE_BODY'}
 save(p);assert.equal(content(p.slug).body,p.body);assert.ok(list().some(x=>x.slug===p.slug&&x.draft))
 build();assert.ok(!fs.existsSync('dist/example.html'))
 save({...p,title:'Published',body:'Hello'},true)
 assert.ok(fs.readFileSync('dist/example.html','utf8').includes('Hello'))
 save({...p,published:true})
 assert.throws(()=>save(p,true))
 build()
 for(const name of fs.readdirSync('dist').filter(f=>f.endsWith('.html')||f.endsWith('.js'))){
 const text=fs.readFileSync('dist/'+name,'utf8')
 assert.doesNotMatch(text,/PRIVATE_BODY|PRIVATE_TITLE|editor\.html|katex-error/)
 if(name.endsWith('.html'))for(const [,file]of text.matchAll(/(?:src|href)="([^"]+)"/g)){
 if(!/^(?:https?:|#|data:|mailto:)/.test(file))assert.ok(fs.existsSync('dist/'+file),name+' → '+file)
 }
 }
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
 const code=editor(false).split('<script>').pop().split('</script>')[0]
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
