import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {manuscriptGroups,manuscriptTitle,sortManuscripts} from './sort.js'
import * as linkHelpers from '../assets/post-links.mjs'
import * as publicationHelpers from './publication-state.js'
import {createLibrarySearch,libraryIndexable} from './library-search.js'
import {insideCode} from './typing.js'
import {normalizeHome} from '../home.mjs'

// Exercise the same scripts as WebKit. The fake native bridge responds
// only when the test tells it to, so stale saves and opens are deterministic.
const source=['link-editor.js','post-map.js','sidebar.js','publication-badge.js','publication-ui.js','review-ui.js','title.js','textarea-layout.js','viewport.js','outline.js','studio.js','home.js'].map(file=>readFileSync(new URL(file,import.meta.url),'utf8')
 .replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n')
const turn=()=>new Promise(resolve=>setImmediate(resolve))
const doc=key=>({key,title:'Test '+key,format:'rich',body:'{"v":1,"children":[]}',draft:true,secret:true,visibility:'private',rev:1})
const noop=()=>{}
function element(id){
 const classes=new Set(),listeners=new Map(),attrs=new Map()
 return {
  id,hidden:true,open:false,disabled:false,value:'',textContent:'',options:[],children:[],dataset:{},
  addEventListener(name,fn){listeners.set(name,[...(listeners.get(name)||[]),fn])},
  fire(name,event={}){for(const fn of listeners.get(name)||[])fn({type:name,target:this,preventDefault:noop,stopImmediatePropagation:noop,...event})},
  getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,String(v)),removeAttribute:k=>attrs.delete(k),focus:noop,scrollIntoView:noop,
  style:{setProperty(k,v){this[k]=v}},setSelectionRange:noop,isConnected:true,scrollTop:0,scrollHeight:0,
  contains(node){return this===node||this.children.some(child=>child.contains?.(node))},
  setPointerCapture:noop,releasePointerCapture:noop,closest:()=>null,
  append(...nodes){this.children.push(...nodes.flatMap(n=>n?.id==='fragment'?n.children:[n]))},replaceChildren(...nodes){this.children=nodes},
  querySelector:()=>null,querySelectorAll:()=>[],
  classList:{toggle:(key,on)=>on?classes.add(key):classes.delete(key),remove:key=>classes.delete(key),contains:key=>classes.has(key)},
  close(){this.open=false;this.onclose?.()},showModal(){this.open=true}
 }
}
async function editor(initialDocumentKey='A',{width=910,initialGrouped=false,initialSidebar,timed=false,items=[doc('A'),doc('B')],opened,restoringTab=false,initialTabActive=true,library=false}={}){
 const calls=[],nodes=new Map()
 function get(id){
  if(!nodes.has(id))nodes.set(id,element(id))
  return nodes.get(id)
 }
 const visual={load(s){this.value=s},text:'body',body(){return this.value},expanded(){return this.value},focus:noop,changed:false}
 get('startup').hidden=false
 const win={...element('window'),webkit:{messageHandlers:{editor:{postMessage:m=>calls.push(m)}}},documentWindow:!library,initialDocumentKey,initialGrouped,initialSidebar,restoringTab,initialTabActive,getSelection:()=>null}
 class Observer{observe(){} disconnect(){} takeRecords(){return []}}
 Object.assign(win,{MutationObserver:Observer,ResizeObserver:Observer,requestAnimationFrame:noop})
 get('rail').append(...['railPin','railResize','search','librarySort','libraryMenu','items'].map(get))
 const document={
  ...element('document'),body:get('wrapper'),getElementById:get,createElement:element,createElementNS:(_,tag)=>element(tag),createDocumentFragment:()=>element('fragment'),activeElement:get('title'),
  querySelector:()=>null,querySelectorAll:()=>[...nodes.values()].filter(x=>x.open)
 }
 // Only sidebar tests advance a virtual clock. Save tests trigger editor actions directly.
 vm.runInNewContext(source+'\nwindow.autosaveLayout=autosaveLayout',{
  URL,structuredClone,pagePanel:{load(pages){this.pages=structuredClone(pages)},value(){return this.pages},valid:()=>true},
  window:win,document,queueMicrotask,setTimeout:timed?setTimeout:noop,clearTimeout:timed?clearTimeout:noop,createVisual:()=>visual,
  Option:class{constructor(text,value){this.textContent=text;this.value=value}},
  innerHeight:585,innerWidth:width,createLibrarySearch,libraryIndexable,insideCode,...linkHelpers,crypto,TextEncoder,...publicationHelpers,
  readingTime:()=>1,titleIdea:()=>'',composingFields:new WeakSet(),qxAutoButton:noop,
  qxMarkdownMath:()=>({reset:noop}),sortManuscripts,manuscriptGroups,manuscriptTitle,migratedSource:()=>false
 })
 const count=name=>calls.filter(m=>m.action===name).length
 function last(name){
  const call=calls.findLast(m=>m.action===name)
  assert.ok(call,'Missing '+name+' '+get('toast').textContent)
  return call
 }
 const respond=(name,value,ok=true)=>win.receive({ok,id:last(name).id,value,error:ok?null:'failure'})
 const title=value=>{const target=get('title');target.value=value;target.oninput({target})}
 const row=key=>get('items').children.find(r=>r.dataset.entry===key)
 const start=win.startEditor()
 respond('list',{items,connected:library?'mac':null})
 if(initialDocumentKey){
  await turn()
  if(!count('skipRestore')){
   assert.equal(last('claimDocument').key,initialDocumentKey)
   respond('claimDocument',true)
   await turn()
   respond('open',opened||doc(initialDocumentKey))
  }
 }
 await start
 assert.equal(count('ready')+count('skipRestore'),1)
 return {calls,win,get,count,last,respond,title,row,visual,document}
}

async function layoutEditor(){
 const app=await editor(null,{library:true})
 const {get,win,respond,last}=app
 get('limit').checkValidity=get('workLimit').checkValidity=()=>true
 get('pin').selectedOptions=[]
 const config=normalizeHome({motto:'',bio:'Original',limit:6,cover:0,pin:'one',activity:true,cv:'CV',
  studio:{intro:'',musescore:'',scores:[],music:[],art:[]},pages:{notes:{order:['one'],guides:[{title:'Group',posts:['one']}]}}})
 const state={config,pins:[{title:'One',slug:'one'}],rev:1,version:'published'}
 const opening=win.manageLayout()
 await turn();respond('home',state);await opening
 assert.ok(get('layout').open,get('toast').textContent)
 function edit(text){
  get('bio').value=text
  get('layoutInputs').oninput({target:get('bio')})
 }
 async function rejectStale(action='saveHome'){
  win.receive({ok:false,id:last(action).id,error:'다른 창에서 설정을 바꿨어요. 다시 열어 주세요.'})
  await turn()
 }
 function removed(bio){
  const next=structuredClone(state.config)
  next.bio=bio;next.pin='';next.pages.notes.order=[];next.pages.notes.guides=[]
  return {config:next,pins:[],rev:3,version:'withdrawn'}
 }
 return {...app,edit,rejectStale,removed,state}
}

test('Studio excludes unfinished artwork from Home without shifting the selected work or writing false flags',async()=>{
 const {get,win,document,respond,state,last}=await layoutEditor()
 await get('layoutClose').onclick()
 document.createElement=tag=>{
  const node=element(tag)
  Object.defineProperty(node,'firstElementChild',{get:()=>node.children[0]})
  node.querySelector=name=>node.children.flatMap(child=>child.children||[]).find(child=>child.id===name)
  return node
 }
 get('studioTitle').select=noop
 const {config}=state
 config.studio.art=[
  {title:'Sketch',img:'tea.jpg',url:'',wip:true},
  {title:'Portrait',img:'light.jpg',url:''},
  {title:'Cover',img:'violet.jpg',url:''}
 ]
 config.cover=2
 const open=win.manageLayout(true)
 await turn();respond('home',state);await open
 const cover=get('cover'),wip=get('studioWip')
 const choices=()=>cover.children.map(option=>option.value)
 const mark=value=>{wip.checked=value;wip.onchange()}
 assert.deepEqual(choices(),['1','2'])
 get('editArtwork').onclick()
 assert.equal(get('studioWipField').hidden,false)
 assert.equal(get('studioWipLabel').textContent,'작업 중 · 홈 표지에서 제외')
 get('studioEntries').children[1].onclick()
 mark(true)
 assert.equal(cover.value,'2')
 assert.equal(get('portraitTitle').textContent,'Cover')
 assert.equal(get('studioFeature').disabled,true)
 get('studioFeature').onclick()
 assert.equal(cover.value,'2')
 get('studioEntries').children[2].onclick();mark(true)
 assert.equal(cover.disabled,true);assert.equal(get('editPortrait').hidden,true)
 mark(false)
 assert.deepEqual(choices(),['2']);assert.equal(cover.disabled,false)
 get('studioEntries').children[0].onclick()
 assert.equal(wip.checked,true)
 mark(false)
 assert.deepEqual(choices(),['0','2']);assert.equal(cover.value,'2')
 const save=get('layoutSave').onclick()
 const input=last('saveHome').input
 assert.equal(input.cover,2)
 assert.equal(input.studio.art[1].wip,true)
 for(const i of [0,2])assert.ok(!Object.hasOwn(input.studio.art[i],'wip'))
 respond('saveHome',{config:input,rev:2});assert.ok(await save)
})

test('A withdrawn pinned post cannot block home autosave, revert or quit, or reappear through undo',async()=>{
 for(const action of ['quit','undo','autosave']){
  const {edit,rejectStale,removed,win,last,get,respond}=await layoutEditor()
  edit('Autosaved');win.autosaveLayout()
  respond('saveHome',{config:last('saveHome').input,rev:2,version:'published'});await turn()
  edit('New input')
  const undo=async()=>{await get('layoutRevert').onclick();await get('layoutRevert').onclick()}
  const closing=action==='quit'?win.finishEditing('quit'):action==='undo'?undo():win.autosaveLayout()
  await turn()
  assert.equal(last('saveHome').rev,2)
  await rejectStale()
  respond('home',removed('Autosaved'));await turn()
  const retry=last('saveHome')
  assert.equal(retry.rev,3);assert.equal(retry.version,'withdrawn')
  assert.equal(retry.input.pin,'')
  assert.equal(retry.input.pages.notes.order.length,0)
  assert.equal(retry.input.pages.notes.guides.length,0)
  assert.equal(retry.input.bio,action==='undo'?'Original':'New input')
  respond('saveHome',{config:retry.input,rev:4});await closing;await turn()
  if(action==='quit')assert.equal(last('close').saved,true)
  else{
   if(action==='autosave'){
    const revert=undo();await turn()
    const restore=last('saveHome')
    assert.equal(restore.rev,4);assert.equal(restore.input.bio,'Original');assert.equal(restore.input.pin,'')
    respond('saveHome',{config:restore.input,rev:5});await revert
   }
   assert.equal(get('pin').value,'');assert.equal(get('bio').value,'Original')
   await get('layoutClose').onclick()
   assert.equal(get('layout').open,false)
  }
 }
})

test('Overlapping edits remain visible until a confirmed reload, without overwriting the other window',async()=>{
 const {edit,rejectStale,state,get,respond,count}=await layoutEditor()
 edit('My draft')
 const saving=get('layoutSave').onclick()
 await rejectStale()
 const fresh={...state,rev:2,config:{...state.config,bio:'Another window'}}
 respond('home',fresh);assert.equal(await saving,false)
 assert.equal(get('bio').value,'My draft')
 assert.equal(get('layoutRevert').textContent,'다시 읽기')
 await get('layoutRevert').onclick()
 assert.equal(get('bio').value,'My draft')
 const reload=get('layoutRevert').onclick();respond('home',fresh);await reload
 assert.equal(get('bio').value,'Another window')
 await get('layoutClose').onclick()
 assert.equal(get('layout').open,false);assert.equal(count('saveHome'),1)
})

test('A stale layout confirmation cannot publish changes made in another window',async()=>{
 const {get,rejectStale,respond,removed,count}=await layoutEditor()
 await get('layoutPublish').onclick()
 const publish=get('layoutPublish').onclick();await turn()
 await rejectStale('publishHome')
 respond('home',removed('Another window'));await publish
 assert.equal(count('publishHome'),1)
 assert.equal(get('bio').value,'Another window');assert.equal(get('pin').value,'')
 assert.equal(get('layoutPublish').textContent,'변경 사항 발행')
 await get('layoutPublish').onclick()
 assert.equal(count('publishHome'),1)
})

test('Late home reads do not redraw over typing during an autosave conflict',async()=>{
 const {get,edit,win,rejectStale,respond,removed,count,last}=await layoutEditor()
 edit('My draft');win.autosaveLayout();await rejectStale()
 edit('Typing continues')
 respond('home',removed('Original'));await turn()
 assert.equal(count('saveHome'),1);assert.equal(get('bio').value,'Typing continues')
 const close=get('layoutClose').onclick()
 await rejectStale()
 respond('home',removed('Original'));await turn()
 const retry=last('saveHome')
 assert.equal(retry.input.bio,'Typing continues');assert.equal(retry.input.pin,'')
 respond('saveHome',{config:retry.input,rev:4});await close
 assert.equal(get('layout').open,false)
})

async function withBlankPost(){
 const app=await editor(null)
 const {get,last,respond,row}=app
 const opening=get('new').onclick()
 await turn()
 assert.equal(last('new').defer,true)
 respond('new',{...doc('C'),title:'',rev:0,unsaved:true})
 await turn()
 // The new row belongs to this window, not the on-disk list.
 respond('list',{items:[{...doc('A'),title:'',rev:0},doc('B')]})
 await opening
 assert.equal(last('activeDocument').key,'C')
 assert.equal(last('activeDocument').placeholder,true)
 assert.ok(row('C'))
 return app
}

test('An untouched post disappears only when a different post opens in this window',async()=>{
 const {get,row,respond,last,count}=await withBlankPost()
 await get('new').onclick()
 assert.equal(count('new'),1)
 row('B').onclick({metaKey:true})
 assert.equal(last('openWindow').key,'B')
 assert.ok(row('C'))
 const denied=row('B').onclick({})
 await turn();respond('claimDocument',false);await denied
 assert.ok(row('C'))
 const failed=row('B').onclick({})
 await turn();respond('claimDocument',true);await turn();respond('open',null,false);await failed
 assert.equal(last('activeDocument').key,'C')
 assert.ok(row('C'))
 const success=row('B').onclick({})
 await turn();respond('claimDocument',true);await turn()
 assert.ok(row('C'))
 respond('open',doc('B'));await success
 assert.equal(last('activeDocument').key,'B')
 assert.equal(row('C'),undefined)
 assert.ok(row('A'),'An existing blank draft must never be swept away')
 for(const action of ['save','trash','purgeTrash'])assert.equal(count(action),0)
})

test('Closing an untouched post never creates a file or a trash entry',async()=>{
 const {win,last,count}=await withBlankPost()
 await win.finishEditing('close')
 assert.equal(last('close').saved,true)
 for(const action of ['save','trash','purgeTrash'])assert.equal(count(action),0)
})

test('A first autosave creates the post exactly once even when the title is cleared',async()=>{
 const {win,title,last,respond,count,row}=await withBlankPost()
 title('A thought');title('')
 win.fire('blur')
 assert.equal(last('save').create,true)
 assert.equal(last('save').input.title,'')
 respond('save',{rev:1});await turn()
 assert.equal(last('activeDocument').placeholder,false)
 title('Next thought')
 const change=row('B').onclick({})
 assert.equal(count('save'),2)
 assert.notEqual(last('save').create,true)
 assert.equal(last('save').input.rev,1)
 respond('save',{rev:2});await turn()
 respond('claimDocument',true);await turn();respond('open',doc('B'));await change
 assert.equal(row('C').children[0].textContent,'Next thought')
})

test('A metadata-only draft survives a failed first save and a retry on switch',async()=>{
 const {get,respond,last,count,row}=await withBlankPost()
 get('tag').value='Study'
 get('tag').oninput({target:get('tag')})
 const failed=row('B').onclick({})
 assert.equal(last('save').create,true)
 respond('save',null,false);await failed
 assert.equal(count('claimDocument'),0)
 assert.equal(last('activeDocument').key,'C')
 assert.equal(get('tag').value,'Study')
 const retry=row('B').onclick({})
 assert.equal(count('save'),2)
 assert.equal(last('save').create,true)
 assert.equal(last('save').input.tag,'Study')
 respond('save',{rev:1});await turn()
 respond('claimDocument',true);await turn();respond('open',doc('B'));await retry
 assert.ok(row('C'))
})

test('Explicit save and moving an untouched post to a new tab both materialize it',async()=>{
 for(const action of ['saveDoc','openTab']){
  const {get,last,respond,count,row}=await withBlankPost()
  const request=get(action).onclick()
  assert.equal(last('save').create,true)
  assert.equal(last('save').input.key,'C')
  assert.equal(count('openWindow'),0)
  respond('save',{rev:1});await request
  assert.ok(row('C'))
  if(action==='openTab')assert.equal(last('moveDocument').key,'C')
  else assert.equal(last('activeDocument').key,'C')
 }
})

test('Rich completion honors composition, arrows, Escape, and Command-click in the document window',async()=>{
 const {get,respond,count,last,document,visual,win}=await editor()
 const id='w'+'b'.repeat(24),heading={id:'s5',text:'벡터',anchor:'s2'}
 respond('linkIndex',[{id,key:'B',title:'선형대수',headings:[heading],public:true,refs:[],liveRefs:[]}])
 await turn()
 assert.equal(count('save'),0)
 const paper=document.activeElement=get('visualBody')
 paper.contains=()=>true
 const anchor={nodeType:3,parentElement:{closest:()=>null},data:'위의 [[선형'}
 anchor.length=anchor.data.length
 const range={
  startContainer:anchor,startOffset:anchor.length,cloneRange(){return this},
  setStart(node,from){assert.equal(node,anchor);assert.equal(from,3)},
  getBoundingClientRect:()=>({top:86,bottom:110,left:42})
 }
 win.getSelection=()=>({isCollapsed:true,rangeCount:1,getRangeAt:()=>range})
 let inserted
 visual.select=r=>assert.equal(r,range)
 visual.insert=nodes=>{inserted=nodes[0]}
 paper.fire('input')
 assert.equal(get('postPicker').hidden,false)
 assert.equal(get('postOptions').children.length,2)
 paper.fire('keydown',{key:'Enter',isComposing:true})
 assert.equal(inserted,undefined)
 paper.fire('keydown',{key:'Escape'})
 assert.ok(get('postPicker').hidden)
 paper.fire('input')
 paper.fire('keydown',{key:'ArrowDown'})
 paper.fire('keydown',{key:'Enter'})
 assert.equal(inserted.href,'#qx-'+id+'-s5')
 const target={closest:()=>({getAttribute:()=>inserted.href})}
 paper.fire('click',{target,metaKey:true})
 assert.equal(last('openWindow').key,'B')
 assert.equal(last('openWindow').tab,true)
 get('preview').fire('click',{target,metaKey:true})
 assert.equal(last('openWindow').tab,true)
 assert.equal(count('save'),0)
})

test('Category mode retains folds across searches, skips folded rows and delegates opens without saving',async()=>{
 const items=[{...doc('A'),tag:'Life'},{...doc('B'),tag:'Life'},doc('C')]
 const {win,get,last,count}=await editor(null,{initialGrouped:true,items})
 const list=get('items'),search=get('search')
 assert.deepEqual(list.children.map(x=>x.className),['categoryHeading','categoryRows','categoryHeading','categoryRows'])
 assert.equal(list.children[0].children[0].textContent,'Life')
 assert.equal(list.children[0].children[1].textContent,2)
 assert.equal(list.children[2].children[0].textContent,'미분류')
 list.children[0].onclick()
 assert.equal(list.children[1].hidden,true)
 // Only the first visible entry should be reachable from the search field.
 let focused
 search.closest=()=>null
 list.querySelectorAll=selector=>{
  assert.equal(selector,'.entry')
  return list.children.filter(c=>c.className==='categoryRows').flatMap(panel=>panel.children.map(b=>{
   b.parentElement=panel;b.focus=()=>{focused=b.dataset.entry};b.scrollIntoView=noop
   return b
  }))
 }
 await search.onkeydown({target:search,key:'ArrowDown',preventDefault:noop})
 assert.equal(focused,'C')
 search.value='private test b';search.oninput()
 assert.equal(list.children.length,2)
 assert.equal(list.children[1].hidden,false)
 assert.equal(list.children[1].children.length,1)
 list.children[1].children[0].onclick({metaKey:true})
 assert.equal(last('openWindow').key,'B')
 search.value='';search.oninput()
 assert.equal(list.children[1].hidden,true)
 win.setGrouped(false)
 assert.equal(count('setGrouped'),0)
 assert.equal(list.children.length,3)
 get('libraryGrouped').onclick()
 assert.equal(last('setGrouped').enabled,true)
 assert.equal(list.children[1].hidden,true)
 assert.equal(count('save'),0)
})

test('Document windows start in edit mode, keep the sidebar in empty tabs, and delegate shared settings',async()=>{
 const {win,get,last,row,count}=await editor()
 assert.equal(last('activeDocument').key,'A')
 assert.ok(get('shell').classList.contains('article-window'))
 assert.ok(!get('shell').classList.contains('collapsed'))
 assert.equal(get('panes').dataset.mode,'edit')
 row('B').onclick({metaKey:true})
 assert.equal(last('openWindow').key,'B')
 assert.equal(last('openWindow').tab,true)
 row('B').onclick({metaKey:true,altKey:true})
 assert.equal(last('openWindow').tab,true)
 row('B').oncontextmenu({preventDefault:noop})
 assert.equal(last('documentMenu').key,'B')
 await win.manageLayout(true)
 assert.equal(last('manageLayout').studio,true)
 assert.equal(count('home'),0)
 const blank=await editor(null)
 assert.ok(!blank.get('shell').classList.contains('collapsed'))
 assert.equal(blank.count('claimDocument'),0)
 assert.equal(blank.count('new'),0)
})

test('A narrow library dismisses on selection, outside click and Escape without saving the post',async()=>{
 for(const width of [600,759,760,875,876,1100]){
  const {win,get,row,count,respond}=await editor('A',{width})
  const collapsed=()=>get('shell').classList.contains('collapsed')
  const toggle=()=>get('toggle').onclick()
  const overlay=width<600+276
  assert.equal(get('shell').classList.contains('rail-overlay'),overlay)
  if(collapsed())toggle()
  assert.equal(collapsed(),false)
  await row('A').onclick({})
  assert.equal(collapsed(),overlay)
  if(collapsed()){
   toggle()
   win.fire('pointerdown',{target:get('desk'),button:0,buttons:1})
   win.fire('pointerup',{target:get('desk'),button:0,buttons:0})
   assert.equal(collapsed(),true)
   toggle()
   await get('search').onkeydown({key:'Escape',target:{closest:()=>null},preventDefault:noop})
   assert.equal(collapsed(),true)
   toggle()
  }
  const change=row('B').onclick({})
  await turn()
  respond('claimDocument',true)
  await turn()
  respond('open',doc('B'))
  await change
  assert.equal(collapsed(),overlay)
  assert.equal(count('setSidebar'),0)
  assert.equal(count('save'),0)
 }
})

async function hoveringEditor(t){
 t.mock.timers.enable({apis:['setTimeout']})
 const app=await editor('A',{timed:true,initialSidebar:{width:314,autoHide:true}})
 const {win,get}=app
 const move=(clientX,id='visualBody',buttons=0)=>win.fire('pointermove',{target:get(id),pointerId:1,pointerType:'mouse',clientX,clientY:100,buttons})
 const collapsed=()=>get('shell').classList.contains('collapsed')
 assert.ok(collapsed())
 assert.ok(get('shell').classList.contains('auto-hide'))
 assert.equal(get('shell').style['--rail-width'],'314px')
 return {...app,move,collapsed,tick:ms=>t.mock.timers.tick(ms)}
}

test('Hover uses continuous 150/300 ms dwell without focusing, scrolling or writing preferences',async t=>{
 const {get,move,tick,collapsed,document,visual,count}=await hoveringEditor(t)
 const paper=document.activeElement=get('visualBody')
 paper.scrollTop=753
 get('search').focus=visual.focus=()=>assert.fail('Passive hover must not take focus or reset the caret')
 move(3);tick(100);move(500);tick(100)
 assert.ok(collapsed())
 for(const [x,target] of [[2,'visualBody'],[30,'toggle']]){
  move(x,target);tick(100);move(x+1,target);tick(49)
  assert.ok(collapsed())
  tick(1)
  assert.ok(!collapsed())
  move(550);tick(299);move(75,'rail');tick(100)
  assert.ok(!collapsed())
  move(550);tick(299)
  assert.ok(!collapsed())
  tick(1)
  assert.ok(collapsed())
 }
 assert.equal(document.activeElement,paper)
 assert.equal(paper.scrollTop,753)
 assert.equal(count('setSidebar'),0)
 assert.equal(count('save'),0)
})

test('Dragging a selection cancels pending reveals, including while crossing the toggle',async t=>{
 const {win,get,move,tick,collapsed}=await hoveringEditor(t)
 move(2);tick(140)
 win.fire('pointerdown',{target:get('visualBody'),clientX:325,button:0,buttons:1,pointerId:1})
 move(1,'visualBody',1);tick(200)
 assert.ok(collapsed())
 move(24,'toggle',1);tick(200)
 assert.ok(collapsed())
 win.fire('pointerup',{target:get('visualBody'),clientX:2,buttons:0,pointerId:1})
 tick(400)
 assert.ok(collapsed())
 move(500);move(2);tick(150)
 assert.ok(!collapsed())
})

test('Search, sorting and both library and native document menus hold an overlay open',async t=>{
 const {get,win,document,row,move,tick,collapsed}=await hoveringEditor(t)
 move(2);tick(150)
 document.activeElement=get('search')
 move(510);tick(800)
 assert.ok(!collapsed())
 move(85,'rail')
 document.activeElement=get('wrapper')
 get('rail').fire('focusout',{target:get('search')})
 get('librarySort').fire('pointerdown')
 win.fire('pointerout',{relatedTarget:null});tick(800)
 assert.ok(!collapsed())
 get('librarySort').fire('change')
 tick(300)
 assert.ok(collapsed())
 move(2);tick(150)
 get('libraryMenu').hidden=false
 move(510);tick(800)
 assert.ok(!collapsed())
 move(85,'rail')
 get('libraryMenu').hidden=true
 row('B').oncontextmenu({preventDefault:noop})
 move(510);tick(800)
 assert.ok(!collapsed())
 win.sidebarMenuClosed()
 tick(299)
 assert.ok(!collapsed())
 tick(1)
 assert.ok(collapsed())
})

test('Divider captures drags, clamps both limits, and only commits a completed resize',async t=>{
 const {get,win,count,last,move,tick,collapsed}=await hoveringEditor(t)
 const grip=get('railResize')
 let captured
 grip.setPointerCapture=id=>{captured=id}
 const width=()=>get('shell').style['--rail-width']
 const down=clientX=>grip.fire('pointerdown',{clientX,button:0,buttons:1,pointerId:1})
 move(2);tick(150)
 down(312);move(620,'railResize',1);tick(550)
 assert.equal(captured,1)
 assert.ok(!collapsed())
 assert.equal(width(),'420px')
 move(50,'railResize',1)
 assert.equal(width(),'200px')
 assert.equal(count('setSidebar'),0)
 win.fire('pointerup',{target:grip,clientX:50,buttons:0,pointerId:1})
 assert.equal(last('setSidebar').width,200)
 assert.equal(last('setSidebar').autoHide,undefined)
 down(198);move(265,'railResize',1)
 win.fire('pointercancel',{target:grip,pointerId:1})
 assert.equal(width(),'200px')
 assert.equal(count('setSidebar'),1)
 grip.fire('dblclick')
 assert.equal(width(),'276px')
 assert.equal(last('setSidebar').width,276)
})

test('Dragging a pinned rail past its widest stop keeps the new overlay visible',async()=>{
 const {win,get,last}=await editor('A',{width:910})
 const shell=get('shell'),grip=get('railResize')
 const position={pointerId:1,target:grip,clientX:467,clientY:300}
 grip.fire('pointerdown',{...position,clientX:272,button:0})
 win.fire('pointermove',{...position,buttons:1})
 win.fire('pointerup',position)
 assert.equal(last('setSidebar').width,420)
 assert.ok(shell.classList.contains('rail-overlay'))
 assert.ok(!shell.classList.contains('collapsed'))
 assert.ok(!shell.classList.contains('auto-hide'))
 grip.fire('dblclick')
 assert.ok(!shell.classList.contains('rail-overlay'))
 assert.ok(!shell.classList.contains('collapsed'))
})

test('Keyboard width and pin changes synchronize across windows without echoing a native update',async()=>{
 const a=await editor('A',{width:1200}),b=await editor('B',{width:1200})
 const grip=a.get('railResize')
 for(const [key,value,shiftKey=false] of [['ArrowRight',286],['ArrowLeft',285,true],['End',420],['Home',200],['Enter',276]]){
  grip.fire('keydown',{key,shiftKey,stopPropagation:noop})
  assert.equal(grip.getAttribute('aria-valuenow'),String(value))
  assert.equal(a.last('setSidebar').width,value)
  b.win.setSidebarPreferences({width:value,autoHide:false})
  assert.equal(b.get('shell').style['--rail-width'],value+'px')
 }
 a.get('railPin').onclick()
 assert.equal(a.last('setSidebar').autoHide,true)
 assert.equal(a.last('setSidebar').width,undefined)
 b.win.setSidebarPreferences({width:276,autoHide:true})
 assert.ok(b.get('shell').classList.contains('auto-hide'))
 b.win.setSidebarPreferences({width:276,autoHide:false})
 assert.ok(!b.get('shell').classList.contains('collapsed'))
 assert.equal(b.count('setSidebar'),0)
 assert.equal(a.count('save')+b.count('save'),0)
})

test('Denied, failed, and stale opens each leave the original document intact',async()=>{
 const {get,row,respond,last,count,win}=await editor()
 const denied=row('B').onclick({})
 await turn();respond('claimDocument',false);await denied
 assert.equal(count('open'),1)
 assert.equal(last('activeDocument').key,'A')
 const failed=row('B').onclick({})
 await turn();respond('claimDocument',true);await turn();respond('open',null,false);await failed
 assert.equal(last('cancelClaim').key,'B')
 const raced=row('B').onclick({})
 await turn();respond('claimDocument',true);await turn()
 win.libraryChanged({action:'trash',key:'B'})
 respond('open',doc('B'));await raced
 assert.equal(count('cancelClaim'),2)
 assert.equal(last('activeDocument').key,'A')
 assert.equal(get('title').value,'Test A')
})

test('An outdated list never overwrites a newer refresh or edits in a different window',async()=>{
 const {get,respond,win,title,count}=await editor()
 title('edited locally')
 const refresh=get('openTrash').onclick()
 await turn()
 win.libraryChanged({action:'save',key:'B'})
 win.libraryChanged({action:'save',key:'B'})
 respond('save',{rev:2});await turn()
 win.libraryChanged({action:'save',key:'B'})
 win.libraryChanged({action:'trash',key:'B'})
 respond('list',{items:[]});await turn()
 assert.equal(get('items').children.length,2)
 respond('list',{items:[doc('A')]});await refresh
 assert.equal(count('list'),3)
 assert.equal(get('items').children.length,1)
 assert.equal(get('title').value,'edited locally')
})

test('Close waits for the latest revision and keeps all dialogs inert until the matching resume',async()=>{
 const {get,respond,last,win,title}=await editor()
 title('first')
 assert.equal(last('activeDocument').title,'first')
 const background=get('saveDoc').onclick()
 assert.equal(last('save').input.rev,1)
 title('latest')
 get('layout').open=true
 const close=win.finishEditing('first')
 assert.equal(get('wrapper').inert,true)
 assert.equal(get('layout').inert,true)
 respond('save',{rev:2});await turn()
 assert.equal(last('save').input.rev,2)
 assert.equal(last('save').input.title,'latest')
 respond('save',{rev:3})
 await background;await close
 assert.equal(last('close').saved,true)
 assert.equal(last('close').token,'first')
 win.resumeEditing('different')
 assert.equal(get('wrapper').inert,true)
 win.resumeEditing('first')
 assert.equal(get('wrapper').inert,false)
 assert.equal(get('layout').inert,false)
})

test('Save failure aborts closing, and a late reply cannot reopen a trashed document',async()=>{
 const {get,respond,last,win,title,count}=await editor()
 title('reject save')
 const close=win.finishEditing('failed')
 respond('save',null,false);await close
 assert.equal(last('close').saved,false)
 assert.equal(get('wrapper').inert,false)
 const writing=get('saveDoc').onclick()
 assert.equal(count('save'),2)
 win.libraryChanged({action:'trash',key:'A'})
 respond('save',{rev:5});await writing
 assert.equal(last('activeDocument').key,null)
 assert.equal(get('title').value,'')
 assert.equal(get('openWindow').disabled,true)
 assert.equal(get('openTab').disabled,true)
})

test('Moving to a new window or tab keeps the same WebView and ownership after a successful save',async()=>{
 const {calls,get,last,count,respond,title}=await editor(null)
 const opening=get('new').onclick()
 await turn();respond('new',doc('C'));await turn()
 respond('list',{items:[doc('C')]});await opening
 assert.equal(last('activeDocument').key,'C')
 assert.ok(!get('openWindow').disabled)
 title('Moving')
 const failed=get('openWindow').onclick()
 respond('save',null,false);await failed
 assert.equal(get('title').value,'Moving')
 assert.equal(count('moveDocument'),0)
 const move=get('openTab').onclick()
 respond('save',{rev:2});await move
 assert.equal(last('activeDocument').key,'C')
 assert.equal(last('moveDocument').key,'C')
 assert.equal(last('moveDocument').tab,true)
 assert.deepEqual(calls.slice(-2).map(c=>c.action),['activeDocument','moveDocument'])
 await get('openWindow').onclick()
 assert.equal(last('moveDocument').tab,false)
 assert.equal(last('moveDocument').key,'C')
 assert.equal(get('title').value,'Moving')
 assert.equal(count('openWindow'),0)
 assert.equal(get('shell').classList.contains('collapsed'),false)
})

test('Show the affected posts before GitHub login. Continuing from that dialog never deletes anything',async()=>{
 const id='w'+'a'.repeat(24)
 const opened={...doc('A'),postId:id,live:true,slug:'one',liveSlug:'one',draft:false,secret:false,visibility:'public',liveVisibility:'public'}
 const {get,respond,count}=await editor('A',{opened})
 const links=[{id:'w'+'b'.repeat(24),key:'B',title:'Public mention',public:true,headings:[],refs:[],liveRefs:[{id,kind:'inline',heading:''}]}]
 respond('linkIndex',links)
 await turn()
 const request=get('trashDoc').onclick()
 await turn()
 respond('linkIndex',links)
 await request
 assert.ok(get('trashConfirm').open)
 assert.equal(get('trashLinks').hidden,false)
 assert.equal(get('trashLinks').children[1].children[0].children[0].textContent,'Public mention')
 assert.equal(get('trashApply').textContent,'GitHub 연결하기 ↗')
 assert.equal(get('trashGuard').hidden,true)
 get('trashApply').onclick()
 assert.ok(get('login').open)
 assert.equal(count('trash'),0)
})

const publicDoc=key=>({...doc(key),visibility:'public',secret:false,live:true,liveVisibility:'public',draft:false})

test('Pending publication results require consent before a visibility change in either direction',async()=>{
 for(const locked of [true,false]){
  const opened={...doc('A'),date:'2026-01-02',slug:'test',visibility:locked?'private':'public',
   secret:locked,pendingVisibility:locked?'public':'private'}
  const {get,last,count,respond}=await editor('A',{opened,library:true})
  respond('linkIndex',[]);await turn()
  const confirm=get('publish').onclick()
  await turn();respond('linkIndex',[]);await confirm
  assert.ok(get('confirm').open,get('toast').textContent)
  assert.match(get('reason').textContent,/이전 .* 발행 결과/)
  assert.equal(get('approvalRow').hidden,false)
  assert.equal(get('scopeApproval').required,true)
  assert.equal(get('scopeApproval').checked,false)
  if(locked)get('first').value=get('second').value='test-only-credential'
  const submit=()=>get('publishForm').onsubmit({preventDefault:noop})
  await submit()
  assert.equal(count('publish'),0)
  get('scopeApproval').checked=true
  const publishing=submit()
  assert.equal(last('publish').confirmRelock,locked)
  assert.equal(last('publish').confirmExposure,!locked)
  respond('publish',null,false);await publishing
 }
})

test('Session restoration requires a fresh public listing and a matching public open result',async()=>{
 const visible=publicDoc('A')
 for(const row of [null,doc('A'),{...visible,liveVisibility:'protected'},{...visible,secret:undefined},
  {...visible,visibility:undefined},{...visible,requiresExposureConsent:true}]){
  const {count}=await editor('A',{restoringTab:true,items:row?[row]:[]})
  assert.equal(count('skipRestore'),1)
  for(const command of ['claimDocument','open','activeDocument','save'])assert.equal(count(command),0)
 }
 const stale=await editor('A',{restoringTab:true,items:[visible],opened:doc('A')})
 assert.ok(stale.last('open').restoringTab)
 assert.equal(stale.count('skipRestore'),1)
 assert.equal(stale.count('activeDocument'),0)
 assert.equal(stale.last('cancelClaim').key,'A')
 const restored=await editor('A',{restoringTab:true,items:[visible],opened:visible})
 assert.equal(restored.count('skipRestore'),0)
 assert.equal(restored.last('activeDocument').locked,false)
 assert.equal(restored.last('activeDocument').dirty,false)
})

test('The native tab sees unsaved edits, title, lock state and the last successful revision',async()=>{
 const {get,last,title,respond,win}=await editor('A',{opened:publicDoc('A')})
 assert.equal(last('activeDocument').locked,false)
 get('body').oninput({target:get('body')})
 assert.equal(last('activeDocument').dirty,true)
 title('첫 제목')
 const first=get('saveDoc').onclick()
 title('새 제목')
 get('visibility').value='protected';get('visibility').onchange()
 assert.equal(last('activeDocument').locked,true)
 respond('save',{rev:2});await turn()
 assert.equal(last('activeDocument').title,'새 제목')
 assert.equal(last('activeDocument').dirty,true)
 respond('save',null,false);await first
 assert.equal(last('activeDocument').dirty,true)
 const retry=get('saveDoc').onclick()
 respond('save',{rev:3});await retry
 assert.equal(last('activeDocument').dirty,false)
 win.libraryChanged({action:'trash',key:'A'})
 const cleared=last('activeDocument')
 assert.equal(cleared.key,null)
 assert.equal(cleared.title,'')
 assert.equal(cleared.locked,false)
})

test('Ten live tabs survive rapid switches without reloading, replacing selection or moving scroll',async()=>{
 const tabs=await Promise.all(Array.from({length:10},(_,i)=>editor('post'+i,{initialTabActive:i===0})))
 for(const [i,app] of tabs.entries()){
  const {get,document,visual}=app
  visual.load=()=>assert.fail('Switching tabs must not erase the undo stack')
  const input=document.activeElement=get('title')
  input.selectionStart=i;input.selectionEnd=i+1;input.selectionDirection='backward'
  input.setSelectionRange=(a,b,d)=>Object.assign(input,{selectionStart:a,selectionEnd:b,selectionDirection:d})
  input.focus=()=>{document.activeElement=input}
  get('visualBody').scrollTop=488+i
  get('preview').scrollTop=906+i
 }
 for(let round=0;round<5;round++)for(const [i,{win,get,document,count}] of tabs.entries()){
  win.setTabActive(true)
  const input=get('title')
  assert.equal(document.activeElement,input)
  assert.deepEqual([input.selectionStart,input.selectionEnd,input.selectionDirection],[i,i+1,'backward'])
  assert.equal(get('visualBody').scrollTop,488+i)
  assert.equal(get('preview').scrollTop,906+i)
  assert.equal(count('open'),1)
  assert.equal(count('save'),0)
  win.setTabActive(false)
  document.activeElement=document.body
  input.selectionStart=input.selectionEnd=0
  get('visualBody').scrollTop=get('preview').scrollTop=0
 }
})

test('Rich range direction is restored, while an in-progress Hangul syllable stays untouched',async()=>{
 const {win,get,document,last,count,title,respond}=await editor()
 const paper=document.activeElement=get('visualBody')
 const anchor=element('anchor'),end=element('end')
 paper.append(anchor,end)
 const selection={rangeCount:1,anchorNode:anchor,anchorOffset:4,focusNode:end,focusOffset:2}
 let restored=0
 selection.setBaseAndExtent=(...args)=>{restored++;assert.deepEqual(args,[anchor,4,end,2])}
 win.getSelection=()=>selection
 win.setTabActive(false)
 selection.anchorOffset=0
 win.setTabActive(true)
 assert.equal(restored,1)
 document.fire('compositionstart',{target:paper})
 assert.equal(last('composing').active,true)
 title('입력 중')
 win.fire('blur')
 win.setTabActive(false)
 document.activeElement=document.body
 paper.focus=()=>assert.fail('Do not disturb a marked range')
 await win.finishEditing('composition')
 assert.equal(last('close').saved,false)
 assert.equal(count('save'),0)
 win.setTabActive(true)
 assert.equal(restored,1)
 document.activeElement=paper
 document.fire('compositionend',{target:paper})
 assert.equal(last('composing').active,false)
 const done=win.finishEditing('finish')
 respond('save',{rev:2})
 await done
 assert.equal(last('close').saved,true)
})

test('Switching while publishing keeps each reply in its original WebView and leaves Cmd-1 and Cmd-2 intact',async()=>{
 const a=await editor('A',{opened:publicDoc('A')}),b=await editor('B')
 const publishing=a.get('publishForm').onsubmit({preventDefault:noop})
 assert.equal(a.last('publish').key,'A')
 a.win.setTabActive(false);b.win.setTabActive(true)
 for(const [code,mode] of [['Digit2','split'],['Digit1','edit']]){
  b.document.onkeydown({code,metaKey:true,preventDefault:noop,target:b.get('visualBody')})
  assert.equal(b.get('panes').dataset.mode,mode)
 }
 b.title('다른 탭')
 const writing=b.get('saveDoc').onclick()
 assert.equal(b.last('save').input.key,'B')
 b.respond('save',{rev:2});await writing
 assert.equal(b.last('activeDocument').dirty,false)
 assert.equal(a.count('save'),0)
 a.respond('publish',{rev:2,publication:{sentAt:Date.now(),different:false}});await turn()
 a.respond('list',{items:[publicDoc('A')]});await publishing
 assert.equal(a.get('saveState').textContent,'올리는 중')
 assert.equal(b.get('title').value,'다른 탭')
 assert.equal(b.count('publish'),0)
})

test('Unpublished filter, VoiceOver labels, deployment retry and the tab use the same status',async()=>{
 const now=Date.now()
 const sample=(key,m)=>({...publicDoc(key),publication:{savedAt:now,different:false,...m}})
 const delayed=sample('late',{sentAt:now-publicationHelpers.deploymentWait-1,result:'waiting'})
 const items=[doc('draft'),sample('edit',{different:true,result:'match'}),sample('live',{result:'match',reflectedAt:now}),
  sample('upload',{sentAt:now}),sample('fail',{failed:true}),delayed]
 const {get,row,last,respond,win}=await editor('late',{items,opened:delayed})
 const badge=key=>row(key).children[1].children[1]
 assert.equal(badge('live').textContent,'발행됨')
 assert.match(badge('live').title,/맥 저장 .* · 블로그 반영 /)
 assert.equal(row('live').getAttribute('aria-description'),badge('live').title)
 assert.equal(badge('upload').dataset.state,'uploading')
 assert.equal(last('activeDocument').publication.label,'배포 확인 필요')
 const toggle=get('libraryPending')
 assert.equal(toggle.textContent,'안 올린 글 3편')
 toggle.onclick()
 assert.equal(toggle.getAttribute('aria-pressed'),'true')
 assert.deepEqual(get('items').children.map(b=>b.dataset.entry).sort(),['draft','edit','fail'])
 toggle.onclick()
 const retry=()=>get('items').children.find(b=>b.dataset.recheck==='late')
 assert.equal(retry().textContent,'다시 확인')
 const check=retry().onclick()
 assert.deepEqual([...last('checkPublications').keys],['late'])
 assert.equal(retry().textContent,'확인 중…')
 respond('checkPublications',{items:[{key:'late',rev:1,publication:{...delayed.publication,result:'match',reflectedAt:now,checkedAt:now,lastMatch:true}}]})
 await check
 assert.equal(retry(),undefined)
 assert.equal(badge('late').dataset.state,'published')
 assert.equal(last('activeDocument').publication.state,'published')
 win.navigator={onLine:false};win.fire('offline')
 assert.notEqual(badge('late').dataset.state,'published')
 assert.match(last('activeDocument').publication.detail,/마지막 확인 발행됨/)
 win.editorLanguage='en';win.publicationLanguageChanged()
 assert.equal(toggle.textContent,'3 unpublished')
 assert.equal(badge('fail').textContent,'Upload failed')
 win.navigator.onLine=true;win.fire('online')
 assert.equal(last('activeDocument').publication.label,'Published')
})

test('A verified deployment without a comparison baseline leaves the draft in the unpublished list',async()=>{
 const p={...doc('A'),live:true,liveVisibility:'private',publication:{different:null,result:'waiting'}}
 const {get,row,last,respond,win}=await editor('A',{items:[p],opened:p})
 const retry=()=>get('items').children.find(b=>b.dataset.recheck==='A')
 const pending=get('libraryPending')
 const check=retry().onclick()
 respond('checkPublications',{items:[{key:'A',rev:1,publication:{
  different:null,result:'match',checkedAt:Date.now(),lastMatch:true
 }}]})
 await check
 assert.equal(retry(),undefined)
 assert.equal(pending.textContent,'안 올린 글 1편')
 pending.onclick()
 assert.equal(row('A').children[1].children[1].textContent,'수정됨')
 assert.equal(row('A').children[1].children[2].textContent,'이전 발행본과 비교할 수 없음')
 assert.match(row('A').getAttribute('aria-description'),/이전 발행본과 비교할 수 없음/)
 assert.equal(last('activeDocument').publication.state,'modified')
 win.navigator={onLine:false};win.fire('offline')
 assert.equal(retry(),undefined)
 assert.match(last('activeDocument').publication.detail,/이전 발행본과 비교할 수 없음 .*오프라인 .*마지막 확인 발행됨/)
 win.editorLanguage='en';win.publicationLanguageChanged()
 assert.equal(pending.textContent,'1 unpublished')
 assert.match(row('A').getAttribute('aria-description'),/Cannot compare with the previous published version/)
})

test('A local edit stays unpublished in the tab and sidebar when a previous deployment is retried',async()=>{
 const now=Date.now(),receipt={sentAt:now-publicationHelpers.deploymentWait-1,different:false,result:'waiting'}
 const p={...publicDoc('A'),publication:receipt}
 const {get,row,last,respond,win,title}=await editor('A',{items:[p],opened:p})
 const badge=()=>row('A').children[1].children[1]
 const retry=()=>get('items').children.find(b=>b.dataset.recheck==='A')
 const toggle=get('libraryPending')
 assert.equal(toggle.textContent,'안 올린 글 0편')
 title('Newer local title')
 assert.equal(last('activeDocument').dirty,true)
 assert.equal(badge().dataset.state,'modified')
 assert.equal(toggle.textContent,'안 올린 글 1편')
 toggle.onclick()
 const writing=get('saveDoc').onclick()
 respond('save',{rev:2,publication:{...receipt,different:true}})
 await writing
 const tab=last('activeDocument')
 assert.equal(tab.dirty,false)
 assert.equal(tab.publication.state,'modified')
 assert.equal(tab.publication.detail,row('A').getAttribute('aria-description'))
 assert.match(tab.publication.detail,/이전 버전 배포 확인 필요/)
 assert.equal(row('A').children[1].children[2].textContent,'이전 버전 배포 확인 필요')
 assert.equal(retry().textContent,'이전 버전 다시 확인')
 win.editorLanguage='en';win.publicationLanguageChanged()
 assert.equal(badge().textContent,'Modified')
 assert.equal(retry().textContent,'Recheck previous version')
 const check=retry().onclick()
 assert.equal(retry().textContent,'Checking…')
 respond('checkPublications',{items:[{key:'A',rev:2,publication:{...receipt,different:true,result:'match',reflectedAt:now}}]})
 await check
 assert.equal(retry(),undefined)
 assert.equal(badge().dataset.state,'modified')
 assert.equal(last('activeDocument').publication.state,'modified')
 assert.equal(toggle.textContent,'1 unpublished')
 assert.doesNotMatch(badge().title,/previous deployment/)
})

test('Unsaved edits and undo reach a sibling sidebar before the Mac save finishes',async()=>{
 const p={...publicDoc('A'),date:'2026-12-30',subject:'Notes',tag:'Example',slug:'example'}
 const source=new TextEncoder().encode(publicationHelpers.publicationText(p))
 const fingerprint=Buffer.from(await crypto.subtle.digest('SHA-256',source)).toString('hex')
 p.publication={result:'match',different:false,fingerprint}
 const a=await editor('A',{timed:true,items:[p],opened:p})
 const b=await editor(null,{items:[p]})
 const transmit=()=>{
  const {key,publication}=a.last('publicationChanged')
  b.win.publicationChanged(key,publication)
  return b.row('A').children[1].children[1].dataset.state
 }
 a.title('Not yet on disk')
 assert.equal(transmit(),'modified')
 a.title(p.title)
 await new Promise(resolve=>setTimeout(resolve,220))
 assert.equal(a.last('activeDocument').publication.state,'published')
 assert.equal(a.last('activeDocument').dirty,true)
 assert.equal(transmit(),'published')
 const done=a.win.finishEditing('done')
 a.respond('save',{rev:2,publication:p.publication})
 await done
 assert.equal(a.last('activeDocument').dirty,false)
})

test('Only the polling tab checks Pages, and an in-flight check never blocks closing',async()=>{
 const p={...publicDoc('A'),publication:{sentAt:Date.now()-2000,different:false}}
 const a=await editor('A',{timed:true,items:[p],opened:p})
 const b=await editor(null,{timed:true,items:[p]})
 a.win.setPublicationLeader(true)
 await new Promise(resolve=>setTimeout(resolve,260))
 assert.equal(a.count('checkPublications'),1)
 assert.equal(b.count('checkPublications'),0)
 await a.win.finishEditing('done')
 assert.equal(a.last('close').saved,true)
 a.respond('checkPublications',{items:[{key:'A',rev:1,publication:{result:'match',different:false}}]})
 await turn()
 const {key,publication}=a.last('publicationChanged')
 b.win.publicationChanged(key,publication)
 assert.equal(b.row('A').children[1].children[1].dataset.state,'published')
})

test('Publishing from a tab propagates upload and failure without leaking passwords to its siblings',async()=>{
 const a=await editor('A',{items:[publicDoc('A')],opened:publicDoc('A')}),b=await editor(null,{items:[publicDoc('A')]})
 const update=()=>{
  const message=a.last('publicationChanged')
  assert.ok(!JSON.stringify(message).includes('test-only-sentinel'))
  b.win.publicationChanged(message.key,message.publication)
  const badge=b.row('A').children[1].children[1]
  assert.equal(badge.dataset.state,a.last('activeDocument').publication.state)
  return badge.textContent
 }
 a.get('first').value='test-only-sentinel'
 const submit=a.get('publishForm').onsubmit({preventDefault:noop})
 assert.equal(update(),'올리는 중')
 a.respond('publish',null,false)
 await submit
 assert.equal(update(),'올리지 못함')
 assert.equal(b.get('libraryPending').textContent,'안 올린 글 1편')
})

test('Publication comparison includes editable options and reading order, independent of timestamps',()=>{
 const {publicationText,publicationView}=publicationHelpers
 const base={...publicDoc('A'),body:'{"children":[],"v":1}',slug:'a'}
 const same={...base,rev:502,updated:Date.now(),draft:false,body:'{"v":1,"children":[]}'}
 assert.equal(publicationText(same),publicationText(base))
 for(const patch of [{date:'2026-12-30'},{tag:'A'},{subject:'Study'},{summary:'New summary'},
   {series:'X',part:2},{showToc:false},{showHits:false},{keywords:['x']},{slug:'b'},
   {readNext:{id:'w'+'a'.repeat(24)}},{readBefore:{id:'w'+'b'.repeat(24),heading:'s3'}}]){
  assert.notEqual(publicationText({...base,...patch}),publicationText(base))
 }
 const unverified=publicationView({...base,publication:{offline:true,different:false,result:'offline'}})
 assert.notEqual(unverified.state,'published')
 assert.match(unverified.notice,/확인 기록 없음/)
})

test('Header keeps draft, modified or published through saves and language switches',async()=>{
 const draft=await withBlankPost()
 const label=app=>app.get('saveState').textContent
 assert.equal(label(draft),'초안')
 draft.title('임시 글')
 const saved=draft.get('saveDoc').onclick()
 draft.respond('save',{rev:1})
 await saved
 assert.equal(label(draft),'초안')
 draft.win.editorLanguage='en';draft.win.publicationLanguageChanged()
 assert.equal(label(draft),'Draft')
 const p={...publicDoc('A'),publication:{result:'match',different:false}}
 const a=await editor('A',{opened:p,items:[p]})
 assert.equal(label(a),'발행됨')
 for(const different of [true,false]){
  a.title(different?'바뀐 제목':'Test A')
  if(different)assert.equal(label(a),'수정됨')
  const saving=a.get('saveDoc').onclick()
  a.respond('save',{rev:different?2:3,publication:{result:'match',different}})
  await saving
  assert.equal(label(a),different?'수정됨':'발행됨')
 }
 a.title('실패')
 const failure=a.get('saveDoc').onclick()
 a.respond('save',null,false)
 await failure
 a.win.publicationLanguageChanged()
 assert.equal(label(a),'저장 실패')
})

test('Library search combines metadata and Korean heading text and opens the first match on Enter',async()=>{
 const pub={...doc('B'),title:'Diffusion demo',secret:false,visibility:'public',tag:'Research'}
 const {win,get,respond,last,row,count,visual}=await editor(null,{items:[pub,doc('A')]})
 const input=get('search'),list=get('items')
 input.value='research '+'가중'.normalize('NFD');input.oninput()
 assert.equal(list.getAttribute('aria-busy'),'true')
 assert.deepEqual([...last('libraryIndex').keys],['B'])
 input.value+='치';input.oninput()
 assert.equal(count('libraryIndex'),1)
 respond('libraryIndex',[{key:'B',rev:1,text:'1. 가중치 계산'}])
 await turn()
 assert.equal(list.getAttribute('aria-busy'),'false')
 assert.equal(row('A'),undefined)
 const excerpt=row('B').children[1]
 assert.equal(excerpt.getAttribute('translate'),'no')
 assert.equal(excerpt.children[1].textContent,'가중치')
 assert.equal(row('B').children[0].textContent,pub.title)
 row('B').onclick({metaKey:true})
 assert.equal(last('openWindow').key,'B')
 assert.equal(last('openWindow').tab,true)
 const range={};let found
 visual.find=term=>term==='가중치'?[range]:[]
 visual.select=value=>{found=value}
 list.querySelectorAll=()=>list.children.map(b=>{b.parentElement={hidden:false};return b})
 const opening=input.onkeydown({target:input,key:'Enter',preventDefault:noop})
 await turn();respond('claimDocument',true)
 await turn();respond('open',{...pub,body:JSON.stringify({v:1,children:[{tag:'h2',children:['가중치 계산']}]})})
 await opening
 assert.equal(last('activeDocument').key,'B')
 assert.equal(get('findBar').hidden,false)
 assert.equal(get('find').value,'가중치')
 assert.equal(found,range)
 assert.equal(count('save'),0)
 win.libraryChanged({action:'save',key:'B'})
})

test('Current unsaved text stays in the local WebView and a locked post stops matching when closed',async()=>{
 const {get,row,respond,count,visual,title,calls}=await editor('A')
 const input=get('search')
 visual.value=JSON.stringify({v:1,children:[{tag:'h3',children:['비공개 검색어']}]})
 title('Newest')
 input.value='newest 검색어';input.oninput()
 assert.equal(row('A').dataset.match,'검색어')
 assert.equal(count('libraryIndex'),0)
 assert.equal(count('save'),0)
 assert.ok(!JSON.stringify(calls).includes('비공개 검색어'))
 input.value='';input.oninput()
 const opening=row('B').onclick({})
 await turn();respond('save',{rev:2})
 await turn();respond('claimDocument',true)
 await turn();respond('open',doc('B'))
 await opening
 input.value='검색어';input.oninput()
 assert.equal(row('A'),undefined)
 assert.equal(count('libraryIndex'),0)
})

test('Map nodes and keyboard navigation use existing claims and a closed map discards late results',async()=>{
 const {get,last,count,respond}=await editor(null)
 const graph=[
  {key:'A',id:'first',title:'First',refs:[{kind:'next',id:'second'}]},
  {key:'B',id:'second',title:'Second',refs:[]}
 ]
 const request=get('openMap').onclick()
 get('mapClose').onclick()
 respond('postMap',graph);await request
 assert.equal(get('mapPosts').children.length,0)
 const show=get('openMap').onclick()
 respond('postMap',graph);await show
 const [one,two,rails]=get('mapPosts').children[0].children
 assert.equal(one.getAttribute('aria-current'),'true')
 assert.equal(rails.children.length,1)
 two.focus=two.onfocus
 one.onkeydown({key:'ArrowDown',preventDefault:noop})
 assert.equal(two.getAttribute('aria-current'),'true')
 assert.equal(two.tabIndex,0)
 assert.equal(one.tabIndex,-1)
 two.onclick({metaKey:true})
 assert.equal(get('postMap').open,false)
 assert.equal(last('openWindow').key,'B')
 assert.equal(last('openWindow').tab,true)
 assert.equal(count('save'),0)
 const reopen=get('openMap').onclick()
 respond('postMap',graph);await reopen
 get('mapPosts').children[0].children[0].onclick({})
 await turn()
 assert.equal(last('claimDocument').key,'A')
 respond('claimDocument',false);await turn()
 assert.equal(count('open'),0)
})
