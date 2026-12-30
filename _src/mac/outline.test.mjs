import test from 'node:test'
import assert from 'node:assert/strict'
import {render} from '../render.mjs'
import {outlineLeft,outlineIndex,outlineTree,outlineMutation,outlineSourceStarts} from './outline.js'

test('The fixed outline depends on free space to the right of the text',()=>{
 assert.equal(outlineLeft(1000,1259.99),null)
 assert.equal(outlineLeft(1000,1260),1020)
 assert.equal(outlineLeft(1000,1600),1048)
 assert.equal(outlineLeft(1100,1200),null)
})

test('Skipped levels and repeated names have distinct collapsible parents',()=>{
 const nodes=[2,4,5,4,2,3].map(n=>({tagName:'H'+n}))
 const rows=outlineTree(nodes,['A','B','C','B','A','D'])
 assert.deepEqual(rows.map(x=>x.depth),[0,1,2,1,0,1])
 assert.equal(rows[3].parent,rows[0])
 assert.equal(rows[5].parent,rows[4])
 assert.deepEqual(rows.map(x=>!!x.branch),[true,true,false,false,true,false])
 assert.equal(new Set(rows.map(x=>x.key)).size,rows.length)
})

test('100k characters and 100 headings: body edits skip heading scans, scroll uses at most 7 probes',()=>{
 const body='한'.repeat(100000)
 let count=0
 const isText=heading=>({type:'characterData',target:{nodeType:3,parentElement:{closest:()=>heading}}})
 for(let i=0;i<body.length;i+=100)if(outlineMutation(isText(false)))count++
 assert.equal(count,0)
 assert.equal(outlineMutation(isText(true)),true)
 const h={nodeType:1,matches:()=>true}
 for(const way of ['addedNodes','removedNodes']){
  const record={type:'childList',target:{nodeType:1,closest:()=>false},addedNodes:[],removedNodes:[],[way]:[h]}
  assert.equal(outlineMutation(record),true)
 }
 for(let index=0;index<100;index++){
  let probes=0
  assert.equal(outlineIndex(100,i=>{probes++;return i*1000<=index*1000+1}),index)
  assert.ok(probes<=7)
 }
})

test('Markdown jumps follow rendered headings including duplicates, quotes, setext and fenced examples',()=>{
 const text=['## A','','~~~','## B','~~~','','## B','','## B','','> ### C','','D','===','','## E'].join('\n')
 let starts
 const result=render(text,true,'markdown',false,true,tokens=>{starts=outlineSourceStarts(text,tokens)})
 assert.deepEqual(result,render(text,true,'markdown',false,true))
 assert.equal(starts.length,result.toc.length)
 assert.deepEqual(starts.map(i=>text.slice(0,i).split('\n').length),[1,7,9,11,13,16])
})
