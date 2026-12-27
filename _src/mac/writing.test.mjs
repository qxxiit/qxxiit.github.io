import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {save,content,list} from '../storage.mjs'
import {storeFor,draftId} from '../access-store.mjs'
import {fileDraft,migratedSource,titleIdea,isWritingFile,portableRichFile,checkRichManuscript,normalizePostOptions,publishPostOptions} from './writing.mjs'

test('Plain text files keep their first line, blank lines, indentation and punctuation',()=>{
 const raw='# 첫 줄\n\n    들여쓰기\n**그대로** $식$\n'
 const value=fileDraft('첫 메모.TXT',Buffer.from('\ufeff'+raw.replaceAll('\n','\r\n')))
 assert.deepEqual(value,{title:'첫 메모',body:raw,format:'text',secret:true})
 assert.equal(titleIdea(value.body),'# 첫 줄')
 assert.equal(isWritingFile('a.txt.png'),false)
 assert.throws(()=>fileDraft('binary.txt',Buffer.from([255,0])))
 assert.throws(()=>fileDraft('a.txt',Buffer.from('a\0b')))
 assert.throws(()=>fileDraft('a.pdf',Buffer.from('a')))
})
test('Imported Markdown retains the rest of the manuscript and starts locked',()=>{
 const m=fileDraft('파일.md',Buffer.from('# 제목\n\n## 절\n\n공식 $x$\n'))
 assert.deepEqual(m,{title:'제목',body:'## 절\n\n공식 $x$\n',format:'markdown',secret:true})
 assert.equal(titleIdea(m.body,m.format),'절')
 assert.equal(titleIdea('![](data:image/webp;base64,AA==)\n\n새로운 글'),'새로운 글')
 assert.equal(titleIdea('![글](attachment:012345abcdef)\n'),'')
 assert.equal(titleIdea('😀'.repeat(100)),'😀'.repeat(47)+'…')
})

const documentBody=(...children)=>JSON.stringify({v:1,children})
const photo={tag:'img',src:'./media/p14-01.webp',alt:'실험',width:67}
const bytes='UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
const inline={...photo,src:'data:image/webp;base64,'+bytes}
const chart={tag:'chart',kind:'line',title:'성능',labels:['A','B'],series:[{name:'초',values:[1.4,1.1]}]}
const demo={tag:'demo',kind:'DenoiseDemo'}
const math={tag:'math',tex:'x^2',block:true}
test('Post options travel with .qxxiit files and older manuscripts keep their defaults',()=>{
 const blank={keywords:[],series:'',part:null,showToc:true,showHits:true}
 assert.deepEqual(normalizePostOptions(),blank)
 assert.deepEqual(publishPostOptions(blank),{})
 const options={keywords:['C#','그래프 필터','📚'.repeat(32)],series:'신호 처리',part:8,showToc:false,showHits:false}
 const edited={...options,series:' 신호  처리 ',keywords:[' #C# ','c#','그래프   필터','그래프 필터'.normalize('NFD'),'📚'.repeat(32)]}
 assert.deepEqual(normalizePostOptions(edited),options)
 const file=portableRichFile({body:documentBody('문단'),...edited})
 const raw=JSON.parse(file)
 assert.deepEqual(normalizePostOptions(fileDraft('a.qxxiit',Buffer.from(file))),options)
 for(const invalid of [
  {series:''},{series:'x'.repeat(81)},{series:'a\nb'},{part:0},{part:1.5},{part:10000},{part:'2'},
  {keywords:'평균'},{keywords:['a,b']},{keywords:['#']},{keywords:['x'.repeat(33)]},
  {keywords:['a\nb']},{keywords:[null]},{keywords:Array.from({length:13},(_,i)=>String(i))},
  {showHits:0},{showToc:'false'}
 ]){
  assert.throws(()=>fileDraft('a.qxxiit',Buffer.from(JSON.stringify({...raw,...invalid}))))
 }
})
test('Portable rich manuscripts keep editable blocks and only their own images',()=>{
 const heading={tag:'h2',children:['실험 ',{tag:'b',children:['결과']}]}
 const body=documentBody(heading,chart,demo,math,inline)
 assert.equal(titleIdea(body,'rich'),'실험 결과')
 const draft={format:'rich',title:'첫 글',subject:'연구',tag:'UGRP',summary:'요약',date:'2026-02-28',body}
 const file=portableRichFile({...draft,secret:false,key:'x',slug:'secret',pass:'unused',rev:20,images:{extra:'unused'}})
 assert.equal(isWritingFile('문서.QXXIIT'),true)
 assert.deepEqual(JSON.parse(file),{v:1,...draft})
 const read=raw=>fileDraft('문서.qxxiit',Buffer.from(raw))
 assert.deepEqual(read(file),{...draft,secret:true})
 const original=portableRichFile({...draft,body:documentBody(heading,chart,demo,math,photo),images:{[photo.src]:bytes}})
 assert.deepEqual(read(original),{...draft,secret:true})
 for(const fields of [{v:2},{secret:false},{key:'p01'},{format:'text'},{date:'2026-02-29'},{body:documentBody(photo)},{body:documentBody({tag:'script'})}]){
  assert.throws(()=>read(JSON.stringify({v:1,...draft,...fields})))
 }
 assert.throws(()=>portableRichFile({...draft,body:documentBody(photo)}),/사진/)
})
test('Rich publication requires meaningful content and resolved images',()=>{
 const check=(...children)=>checkRichManuscript(documentBody(...children),{requireContent:true})
 for(const content of [chart,demo,math,inline,'글'])assert.doesNotThrow(()=>check(content))
 assert.throws(()=>check({tag:'p',children:[' ',{tag:'br'}]}),/본문/)
 for(const src of ['attachment:012345abcdef','https://example.invalid/example.png',photo.src]){
  assert.throws(()=>check({tag:'figure',children:[{...photo,src}]}))
 }
})
test('Fallback storage keeps unfinished rich drafts without allowing unfinished publication',()=>{
 const cwd=process.cwd(),dir=fs.mkdtempSync(join(tmpdir(),'qx-writing-'))
 try{
  process.chdir(dir)
  fs.mkdirSync('posts')
  const draft={format:'rich',title:'',slug:'sample',subject:'연구',tag:'UGRP',summary:'요약',date:'2026-02-28',body:documentBody('임시 저장')}
  save(draft)
  assert.equal(list()[0].suggestedTitle,'임시 저장')
  const store=storeFor('fixtures'),id=draftId(draft.slug)
  for(const body of [documentBody(),documentBody({...photo,src:'attachment:012345abcdef'})]){
   const incomplete={...draft,title:'작성 중',body}
   assert.throws(()=>save(incomplete,true),/사진|본문/)
   assert.equal(store.readDraft(id).body,body)
   assert.throws(()=>store.prepare(id),/사진|본문/)
   assert.ok(!fs.existsSync('posts/sample.md'))
  }
  const body=documentBody(inline,chart,math)
  save({...draft,title:'완성',body,format:undefined})
  assert.throws(()=>save({...draft,body:documentBody({tag:'script'})}))
  assert.equal(content(draft.slug).body,body)
  const [record]=store.prepare(id).posts
  assert.equal(record.format,'rich')
  assert.equal(record.body,body)
 }finally{process.chdir(cwd);fs.rmSync(dir,{recursive:true,force:true})}
})

test('Only legacy imports with Markdown structure use automatic source recovery',()=>{
 const input={key:'p03',format:'text',fixed:true,body:'### Sample\n\n| x | y |\n| --- | --- |\n| A | 1 |'}
 assert.ok(migratedSource(input))
 assert.ok(migratedSource({...input,body:'## Sample\n\n![사진](./media/p1-01.webp)'}))
 assert.ok(!migratedSource({...input,key:'n1234'}))
 assert.ok(!migratedSource({...input,body:'### 한 줄짜리 메모'}))
 assert.ok(!migratedSource({...input,format:'rich'}))
})
