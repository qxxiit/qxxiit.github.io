import {studyRows} from './study-layout.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {studyDraft,studyExtract} from './study.js'
import {checkRichManuscript} from './writing.mjs'
import {richText} from '../assets/rich.mjs'

const page={number:2,image:'data:image/jpeg;base64,YWJj',keep:true,alt:'빨간 원',text:'수정한 필기\nline 2\n\n<not HTML>',ocr:'unused OCR',token:'not exported'}
test('PDF review keeps edited text, optional original and line breaks, never the PDF or discarded variant',()=>{
 const result=studyDraft('노트.pdf',[page,{...page,keep:false,image:'ignore',number:4,text:'text only'}])
 assert.equal(result.title,'노트')
 assert.equal(result.secret,true)
 assert.equal(result.format,'rich')
 const doc=checkRichManuscript(result.body,{requireContent:true})
 assert.equal(doc.children[0].children[0],'필기 2쪽')
 assert.equal(doc.children[2].children[1].tag,'br')
 assert.deepEqual(doc.children[1].children[0],{tag:'img',src:page.image,alt:page.alt,width:100})
 assert.equal(result.body.match(/data:image/g).length,1)
 assert.doesNotMatch(result.body,/unused OCR|not exported|ignore/)
 assert.match(richText(result.body),/빨간 원 수정한 필기 line 2 <not HTML> 필기 4쪽 text only/)
 assert.match(studyDraft('demo.PDF',[page],true).body,/Page 2/)
})
test('PDF review rejects a blank discarded page, foreign image and an oversized draft',()=>{
 assert.throws(()=>studyDraft('x.pdf',[{...page,keep:false,text:'  '}]),/pdfEmpty/)
 assert.throws(()=>studyDraft('x.pdf',[{...page,image:'https://example.org/photo'}]),/pdfPage/)
 assert.throws(()=>studyDraft('x.pdf',[{...page,text:'x'.repeat(24000000)}]),/pdfSize/)
})
test('Local fallback uses an existing topical sentence, excluding markup and raw formulas',()=>{
 const answer='The sampling theorem explains aliasing in a discrete signal.'
 const body='First things first. $\\alpha_t$ should never appear here. '+answer+' More sampling makes aliasing less likely.'
 assert.equal(studyExtract(body,'sampling theorem'),answer)
 assert.equal(studyExtract('## Table of contents \\frac{1}{3}'),'')
})
test('Native PDF import renders a drawing and a Preview-style shape, extracts text boxes and discards closed sessions',
 {skip:process.platform!=='darwin'&&'requires macOS PDFKit'},t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'qx-pdf-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 const file=name=>fileURLToPath(new URL(name,import.meta.url))
 fs.copyFileSync(file('StudyImportTest.swift'),join(dir,'main.swift'))
 execFileSync('swiftc',['-swift-version','5','-module-cache-path',join(tmpdir(),'qx-swift-mod-cache'),file('StudyImport.swift'),file('StudyLayout.swift'),file('StudyTables.swift'),file('StudyTablesTest.swift'),file('StudyFormula.swift'),'main.swift','-o','check'],{cwd:dir,timeout:120000})
 const result=execFileSync(join(dir,'check'),[join(dir,'dummy.pdf')],{cwd:dir,encoding:'utf8',timeout:90000,stdio:['ignore','pipe','pipe']})
 assert.match(result,/Preview text box/)
 assert.match(result,/PASS/)
})
const studyLine=(text,y,x=.1,w=.45)=>({text,box:[x,y,w,.032]})
const testStudy=(rows,more={})=>studyDraft('study.pdf',[{...page,text:'',active:'review',rows,...more}])
test('Review compares matching lines, preserves typed annotations in place and prefers legible handwriting',()=>{
 const note=studyLine('First line\nTyped Korean 주석',.33)
 const rows=studyRows({hidden:true,notes:[note],pdf:[studyLine('CXYT PADF KTF',.1),studyLine('Sample data.',.5)],vision:[
  studyLine('한글 문장입니다.',.101),note,studyLine('Sample datx.',.505)
 ]})
 assert.deepEqual(rows.map(r=>r.text),['한글 문장입니다.',note.text,'Sample data.'])
 const doc=checkRichManuscript(testStudy(rows).body,{requireContent:true})
 assert.equal(doc.children[3].children[1].tag,'br')
 assert.doesNotMatch(JSON.stringify(doc),/CXYT|datx|vision|box|confidence/)
 const typed=studyRows({pdf:[studyLine('2π',.1)],vision:[studyLine('25',.1)]})
 assert.equal(typed[0].text,'2π')
 assert.ok(typed[0].checked)
})
test('Review leaves conflicting operators and digits out of draft text until verified',()=>{
 const rows=studyRows({hidden:true,pdf:[studyLine('x > y',.2),studyLine('길이 π',.4)],
  vision:[studyLine('x = y',.2),studyLine('길이 25',.4)]})
 assert.ok(rows.length===2&&rows.every(row=>row.reason==='symbols'&&!row.checked))
 assert.doesNotMatch(testStudy(rows).body,/x [=>]|길이/)
 assert.throws(()=>testStudy(rows,{keep:false}),/pdfReview/)
 assert.match(testStudy(rows,{keep:false,accept:true}).body,/길이/)
 rows[0].math={tex:'x>y',block:true}
 rows[1].checked=true;rows[1].text='길이 2π'
 const draft=testStudy(rows,{keep:false})
 assert.match(draft.body,/"tag":"math","tex":"x>y"/)
 assert.match(draft.body,/길이 2π/)
 assert.doesNotMatch(draft.body,/data:image|25/)
 rows[0].clip='https://example.org/photo'
 assert.throws(()=>testStudy(rows),/pdfPage/)
})
test('Recognized table materializes as editable cells and never exports discarded cell images',()=>{
 const table={box:[0,.2,1,.4],rows:[['A','2S'],['B','3']],images:[[page.image,page.image],[page.image,page.image]],
  cells:[[.2,.3],[.4,.5]].map(pair=>pair.map(y=>[.1,y,.22,.05]))}
 const rows=studyRows({tables:[table],vision:[studyLine('merged garbage',.3)]})
 assert.equal(rows.length,1)
 const first=rows[0].cells[0][1]
 first.checked=true;first.text='2π'
 const draft=testStudy(rows)
 const doc=checkRichManuscript(draft.body,{requireContent:true})
 assert.equal(doc.children[2].tag,'table')
 assert.equal(draft.body.match(/data:image/g).length,4)
 assert.doesNotMatch(draft.body,/2S|garbage/)
 assert.match(draft.body,/2π/)
 assert.doesNotMatch(testStudy(rows,{keep:false,accept:true}).body,/data:image/)
})
test('A missing cell crop never silently accepts OCR, even when the full page is kept',()=>{
 const cell={text:'2S',image:'',checked:false}
 const rows=[{kind:'table',cells:[[cell]]}]
 assert.throws(()=>testStudy(rows),/pdfReview/)
 assert.match(testStudy(rows,{accept:true}).body,/2S/)
 cell.text=''
 assert.throws(()=>testStudy(rows,{accept:true}),/pdfReview/)
 cell.checked=true;cell.text='2π'
 assert.match(testStudy(rows).body,/2π/)
})
test('An explicit omission takes precedence over including other unreviewed text',()=>{
 const rows=studyRows({hidden:true,pdf:[studyLine('missing )',.1),studyLine('value < 2',.3)]})
 assert.equal(rows[0].reason,'uncertain')
 rows[0].omit=true
 const out=testStudy(rows,{keep:false,accept:true})
 assert.doesNotMatch(out.body,/missing/)
 assert.match(out.body,/value < 2/)
})
test('An edited table formula is serialized as math, never as stale cell OCR or a duplicate image',()=>{
 const rows=[{kind:'table',cells:[[{text:'bad OCR',math:{tex:'x^2'},image:page.image,checked:true}]]}]
 const out=testStudy(rows,{keep:false})
 assert.doesNotMatch(out.body,/bad OCR|data:image/)
 assert.match(out.body,/"tag":"math","tex":"x\^2","block":false/)
})
