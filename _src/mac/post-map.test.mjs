import test from 'node:test'
import assert from 'node:assert/strict'
import {linkedPosts,mapFilter,mapWithLocal} from './post-map.js'

const sample=(n,extra={})=>({key:'n'+String(n).repeat(24),id:'w'+String(n).repeat(24),slug:'test-'+n,
 title:'노트 '+n,tag:'CSED342',headings:[],refs:[],...extra})
const ref=(n,kind='inline')=>({id:sample(n).id,kind})
test('The post map deduplicates inverse reading choices, preserves cycles and does not invent unavailable nodes',()=>{
 const inputs=[sample(4,{tag:'Physics'}),sample(2,{refs:[ref(1,'before'),ref(3,'next')]}),
  sample(1,{refs:[ref(2,'next'),ref(2,'next'),ref(7)]}),
  sample(3,{refs:[ref(1,'url'),ref(3)],headings:[{text:'동점 처리'}]})]
 const graph=linkedPosts(inputs)
 assert.deepEqual(graph.rows.map(row=>row.title),['노트 1','노트 2','노트 3','노트 4'])
 assert.equal(graph.edges.length,3)
 assert.equal(graph.edges.filter(e=>e.kind==='reading').length,2)
 assert.equal(graph.nodes.get(sample(3).id).outgoing[0].to,sample(1).id)
 assert.deepEqual(mapFilter(graph,'csed342 '+'동점'.normalize('NFD'),'linked').map(n=>n.title),['노트 3'])
 assert.deepEqual(mapFilter(graph,'phys','isolated').map(n=>n.title),['노트 4'])
 assert.equal(mapFilter(graph,'','all').length,4)
 assert.equal(mapFilter(graph,'physics','linked').length,0)
})
test('Local map overlays unsaved body and reading links and removes a pending lock without touching saved rows',()=>{
 const [a,b,c]=[sample(1),sample(2),sample(3)]
 const post={...a,postId:a.id,visibility:'public',secret:false,format:'markdown',title:'Edited',
  body:'## New header\n\n[['+b.id+']] and [example](./test-3.html)',readNext:ref(2)}
 const graph=linkedPosts(mapWithLocal([a,b,c],post))
 assert.equal(graph.nodes.get(a.id).title,'Edited')
 assert.equal(graph.nodes.get(a.id).outgoing.length,3)
 assert.equal(mapFilter(graph,'header','all')[0].id,a.id)
 const hidden=linkedPosts(mapWithLocal([a,b,c],{...post,secret:true,visibility:'private'}))
 assert.equal(hidden.nodes.has(a.id),false)
 assert.equal(hidden.edges.length,0)
 assert.deepEqual(a.refs,[])
})
