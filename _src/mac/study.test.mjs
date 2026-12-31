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
 execFileSync('swiftc',['-swift-version','5','-module-cache-path',join(tmpdir(),'qx-swift-mod-cache'),file('StudyImport.swift'),'main.swift','-o','check'],{cwd:dir,timeout:120000})
 const result=execFileSync(join(dir,'check'),[join(dir,'dummy.pdf')],{cwd:dir,encoding:'utf8',timeout:90000,stdio:['ignore','pipe','pipe']})
 assert.match(result,/Preview text box/)
 assert.match(result,/PASS/)
})
