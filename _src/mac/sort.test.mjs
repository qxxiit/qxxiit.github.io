import test from 'node:test'
import assert from 'node:assert/strict'
import {manuscriptGroups,manuscriptTitle,sortManuscripts} from './sort.js'

const keys=(items,order)=>sortManuscripts(items,order).map(row=>row.key)

test('Publication sorting uses the shown day for drafts, with missing dates last in either direction',()=>{
 const rows=Object.freeze([
  {key:'a',date:'2026-03-11',updated:40},
  {key:'b',date:'2026-12-30',updated:30,draft:true},
  {key:'c',date:'',updated:90,draft:true},
  {key:'d',date:'2026-03-11',updated:70,draft:true},
  {key:'e',date:'2025-12-31'}
 ])
 assert.deepEqual(keys(rows,'newest'),['b','d','a','e','c'])
 assert.deepEqual(keys(rows,'oldest'),['e','d','a','b','c'])
 assert.deepEqual(keys(rows.filter(x=>x.draft),'oldest'),['d','b','c'])
 assert.deepEqual(rows.map(row=>row.key),['a','b','c','d','e'])
})

test('Title sorting uses the displayed Korean title, numeric order, and blank titles last',()=>{
 const rows=[
  {key:'a',title:' 강의 10 '},
  {key:'b',title:'  ',suggestedTitle:'강의 2'},
  {key:'c',title:'나의 노트'},
  {key:'d',title:''},
  {key:'e',title:'강의 1'}
 ]
 assert.equal(manuscriptTitle(rows[0]),'강의 10')
 assert.equal(manuscriptTitle(rows[1]),'강의 2')
 assert.deepEqual(keys(rows,'title'),['e','b','a','c','d'])
})

test('Recent edits move saved drafts to the top and use publication days for untouched entries',()=>{
 const rows=[
  {key:'a',date:'2026-12-29'},
  {key:'b',date:'2026-12-30'},
  {key:'c',date:'2026-01-01',updated:40,draft:true}
 ]
 assert.deepEqual(keys(rows,'recent'),['c','b','a'])
 rows[0].updated=50
 assert.deepEqual(keys(rows,'recent'),['a','c','b'])
 assert.deepEqual(keys(rows,'unknown'),keys(rows,'recent'))
})

test('Exact ties are ordered by stable key even after a refresh',()=>{
 const rows=['3','1','2'].map(key=>({key,title:'노트',date:'2026-01-01',updated:10}))
 for(const order of ['recent','newest','oldest','title']){
  assert.deepEqual(keys(rows,order),['1','2','3'])
  assert.deepEqual(keys(rows.toReversed(),order),['1','2','3'])
 }
})

test('Categories combine normalized versions of the same tag, retain spelling and keep untagged posts last',()=>{
 const rows=Object.freeze([
  {key:'a',tag:'  CS   10 ',title:'Lecture 10',subject:'Theory'},
  {key:'b',tag:'Math',visibility:'private'},
  {key:'c',tag:'cs 10',title:'Lecture 2',subject:'Math'},
  {key:'d',tag:' ',subject:'Math'},
  {key:'e',tag:'CS 2'},
  {key:'f',tag:'공부'.normalize('NFD')},
  {key:'g',tag:'공부'},
  {key:'h',tag:'미분류'},
  {key:'i'}
 ].map(Object.freeze))
 const groups=manuscriptGroups(rows,'title')
 assert.deepEqual(groups.map(g=>[g.name,g.rows.map(x=>x.key)]),[
  ['공부',['f','g']],['미분류',['h']],['CS 2',['e']],['CS 10',['c','a']],['Math',['b']],['',['d','i']]
 ])
 assert.equal(groups.at(-1).key,'')
 assert.deepEqual(manuscriptGroups([],'title'),[])
})

test('Each category respects the current sort and the filtered post set without reordering the library',()=>{
 const rows=[{key:'a',tag:'Music',updated:1,title:'A',date:'2026-12-31'},
  {key:'b',tag:'News',updated:2,title:'B'},
  {key:'c',tag:'Music',updated:3,title:'C',draft:true,date:'2026-11-01'}]
 for(const order of ['recent','newest','oldest','title']){
  const group=manuscriptGroups(rows,order)[0]
  assert.deepEqual(group.rows.map(p=>p.key),keys(rows.filter(p=>p.tag==='Music'),order))
 }
 assert.deepEqual(manuscriptGroups(rows.filter(p=>p.draft),'recent').map(g=>g.rows),[[rows[2]]])
 assert.deepEqual(rows.map(p=>p.key),['a','b','c'])
})
