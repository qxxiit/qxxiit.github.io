import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {encrypt,decrypt} from './assets/decrypt.mjs'
import {render} from './render.mjs'

test('Locked reader opens only opted-in private articles and forgets content on exit',async()=>{
 const elements={},events={},fetched=[]
 function node(){
  return {value:'',hidden:false,children:[],textContent:'',add(item){this.children.push(item);this.value||=item.value},
   append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items;this.innerHTML='';this.textContent=''},
   scrollIntoView(){},focus(){},querySelectorAll(){return []}}
 }
 for(const [,key] of readFileSync('locked-fragment.html','utf8').matchAll(/id="([^"]+)"/g))elements[key]=node()
 const ids=['p01','s01','s02','s03']
 const owner=crypto.randomUUID(),other=crypto.randomUUID()
 const packages=new Map()
 for(const id of ids)packages.set(id,await encrypt(id,[{title:'Fixture '+id,body:'Body '+id,date:'2026-10-01'}],id==='s03'?other:owner))
 const ctx=vm.createContext({
  document:{querySelector:s=>elements[s.slice(1)],createElement:node},
  window:{addEventListener(name,cb){events[name]=cb}},location:{hash:'#s01',hostname:'qxxiit.github.io',pathname:'/locked.html'},
  Option:class{constructor(text,value){Object.assign(this,{text,value})}},
  fetch:async(url,init)=>{
   if(url==='./protected-index.json')return Response.json(ids)
   assert.equal(init.credentials,'omit');assert.equal(init.body,undefined)
   const [,id]=/^\.\/sealed\/([sp]\d\d)\.bin$/.exec(url)
   fetched.push(id);return new Response(packages.get(id))
  },decrypt,render,hydrate(){},Uint8Array
 })
 const source=readFileSync('assets/locked.js','utf8').replace(/^import .*$/gm,'')
 await vm.runInContext('(async()=>{'+source+'})()',ctx)
 const {which,password,sameKey,together,unlock,lockList,lockedBody,personal,relock}=elements
 const open=async pass=>{password.value=pass;await unlock.onsubmit({preventDefault(){}});assert.equal(password.value,'')}
 assert.equal(which.value,'s01')
 await open(other);assert.equal(personal.hidden,true);assert.equal(lockList.children.length,0)
 await open(owner);assert.match(lockedBody.innerHTML,/Body s01/)
 relock.onclick();assert.equal(lockedBody.innerHTML,'')
 assert.equal(together.hidden,false);sameKey.checked=true
 await open(owner)
 assert.deepEqual(fetched,['s01','s01','s01','s02','s03'])
 assert.equal(lockList.children.length,2);assert.match(elements.listMessage.textContent,/1편/)
 lockList.children[0].onclick();assert.match(lockedBody.innerHTML,/Body s0[12]/)
 events.pagehide()
 assert.equal(lockedBody.innerHTML,'');assert.equal(lockList.children.length,0);assert.equal(sameKey.checked,false)
 ctx.location.hash='#p01';events.hashchange();assert.ok(together.hidden)
 const late=open(owner);events.pagehide();await late
 assert.ok(personal.hidden);assert.equal(lockedBody.innerHTML,'')
})
