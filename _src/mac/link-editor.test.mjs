import {test} from 'node:test'
import assert from 'node:assert/strict'
import {postQuery,postChoices,postAtCursor,postMentions,unavailableLinks} from './link-editor.js'
import {parsePostHref,postLinkHref,postLinkToken,postReferences} from '../assets/post-links.mjs'
import {render} from '../render.mjs'

const self='w'+'1'.repeat(24),id='w'+'2'.repeat(24),other='w'+'3'.repeat(24)
const ref={id,heading:'s8'}
const headings=[{id:'s8',text:'변수의 분산',anchor:'s1'}]
const rows=[
 {id:self,key:'me',title:'현재 글',headings:[],refs:[],liveRefs:[]},
 {id,key:'there',title:'확률과 통계',slug:'statistics',public:true,headings,liveHeadings:headings,
  refs:[{id:self,kind:'before',heading:''}],liveRefs:[{id:self,kind:'inline',heading:'s7'}]},
 {id:other,key:'else',title:'Unpublished',public:false,headings:[],refs:[{id:self,kind:'url',heading:''}],liveRefs:[]}
]
test('Only the pending [[ query is replaced, excluding code, math, images and links',()=>{
 for(const text of ['설명 [[','첫 줄\n본문 [[확률#분산','[x](https://example.org/) [[통계']){
  const q=postQuery(text,text.length)
  assert.equal(text.slice(q.from,q.to),'[['+q.query)
 }
 for(const text of ['\\[[literal','![[pic','[url](https://example.org/[[x','[[closed]]','[[two\nlines','~~~\n[[x','\x60[[x','$$\n[[x','$[[x','\\[\n[[x'])
  assert.equal(postQuery(text,text.length),null,text)
 const token=postLinkToken(ref),line='before '+token+' after'
 assert.deepEqual(postAtCursor(line,9),ref)
 assert.equal(postAtCursor(line,line.length),null)
 assert.equal(postAtCursor('\x60'+line+'\x60',10),null)
})
test('Choose by normalized title, slug, or section, excluding self and preserving IDs across renames',()=>{
 for(const term of ['확률#분산','분산'.normalize('NFD'),'STATISTICS#','통계#변수']){
  const picks=postChoices(rows,self,term)
  assert.equal(picks.length,1)
  assert.deepEqual(picks[0].ref,ref)
 }
 assert.equal(postChoices(rows,self,'현재 글').length,0)
 assert.deepEqual(postChoices(rows,self,'통계')[0].ref,{id,heading:''})
 const renamed={...rows[1],title:'Statistics',slug:'new-site',headings:[{...headings[0],text:'Variance',anchor:'s2'}]}
 assert.deepEqual(postChoices([renamed],self,'Statistics#variance')[0].ref,ref)
})
test('Reading order and backlinks include a link removed only in the unsent draft',()=>{
 const refs=postMentions(rows,self)
 assert.equal(refs.length,2)
 assert.deepEqual(refs[0].refs.map(r=>[r.kind,r.live]),[['before',false],['inline',true]])
 assert.equal(refs[1].refs[0].kind,'url')
 assert.equal(postMentions(rows,other).length,0)
})
test('Manually pasted addresses are checked against the live URL, not a pending rename',()=>{
 const index=new Map([[id,{...rows[1],liveSlug:'old-name',slug:'new-name'}]])
 const issues=slug=>unavailableLinks({format:'markdown',body:'[link](./'+slug+'.html)'},index)
 assert.deepEqual(issues('old-name'),[])
 assert.equal(issues('new-name')[0].id,id)
 assert.equal(issues('locked')[0].kind,'url')
})
test('Rich and Markdown use identical references, including local-only previews',()=>{
 for(const doc of [
  {format:'markdown',body:'See '+postLinkToken(ref)},
  {format:'rich',body:JSON.stringify({v:1,children:[{tag:'a',children:['Statistics'],href:postLinkHref(ref)}]})}
 ]){
  assert.deepEqual(postReferences(doc),[{...ref,kind:'inline'}])
  const link=render(doc.body,true,doc.format,false,true).html.match(/href="([^"]*)"/)
  assert.deepEqual(parsePostHref(link?.[1]),ref)
  const index=new Map(rows.map(row=>[row.id,row]))
  assert.deepEqual(unavailableLinks(doc,index),[])
  assert.deepEqual(unavailableLinks({...doc,readBefore:{id:other}},index).map(r=>r.kind),['before'])
  assert.deepEqual(unavailableLinks({...doc,readNext:{id,heading:'s9'}},index).map(r=>r.kind),['next'])
  index.set(id,{...rows[1],public:false})
  assert.deepEqual(unavailableLinks(doc,index).map(r=>r.kind),['inline'])
  assert.deepEqual(unavailableLinks({...doc,secret:true},index),[])
 }
})
