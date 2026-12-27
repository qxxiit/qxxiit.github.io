import test from 'node:test'
import assert from 'node:assert/strict'
import {fileDraft,titleIdea,isWritingFile} from './writing.mjs'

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
