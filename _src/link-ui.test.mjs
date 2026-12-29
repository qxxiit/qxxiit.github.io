import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {articleConnections} from './assets/link-ui.mjs'

test('Only connected articles render sections, with native links and escaped public text',()=>{
 assert.equal(articleConnections(), '')
 assert.equal(articleConnections({next:null,before:null,backlinks:[]}), '')
 const before={title:'A & B',url:'basics.html#s2',summary:'"x" <img>',headingTitle:'A < B',id:'internal-123'}
 const next={title:'다음',url:'part-2.html'}
 const html=articleConnections({before,next,backlinks:[{title:'관련 글',url:'part-3.html'}]})
 assert.match(html,/href="basics.html#s2" data-preview-title="A &amp; B › A &lt; B" data-preview-summary="&quot;x&quot; &lt;img&gt;"/)
 assert.match(html,/먼저 읽기.+A &amp; B › A &lt; B.+href="part-2.html".+이어 읽기.+다음/)
 assert.match(html,/이 글을 언급한 글.+href="part-3.html".+관련 글/)
 assert.doesNotMatch(html,/internal-123|<img>|undefined/)
 assert.doesNotMatch(articleConnections({next}),/먼저 읽기|이 글을 언급한 글/)
 assert.doesNotMatch(articleConnections({backlinks:[next]}),/readingPath/)
 for(const url of ['locked.html','https://example.org/a.html','javascript:alert(1)','bad.html#s2" onclick="x']){
  assert.equal(articleConnections({next:{...next,url}}),'')
 }
})

// Reader scripts are bundled without a DOM dependency. Use only the small
// event surface the preview touches, with a separate mobile viewport.
function previewFixture(width=1024){
 const listeners={}
 const addEventListener=(event,handler)=>{listeners[event]=handler}
 const make=(tag,className,textContent)=>({
  tag,className,textContent,children:[],style:{},
  append(...nodes){this.children.push(...nodes)},
  prepend(...nodes){this.children.unshift(...nodes)},
  replaceChildren(...nodes){this.children=nodes},
  setAttribute(name,value){this[name]=value},
  matches(){return true},
  getBoundingClientRect(){return {width:Math.min(360,width-24),height:135}},
  showModal(){this.open=true},
  close(){this.open=false;this.onclose()}
 })
 const go=(href,text)=>Object.assign(make('a','',text),{href})
 const link=go('example.html#s1','링크')
 link.dataset={previewTitle:'<Example>',previewSummary:'요약 & 그림'}
 link.getBoundingClientRect=()=>({left:width-100,top:435,bottom:460})
 const document={addEventListener,body:make('body'),documentElement:{clientWidth:width}}
 const src=readFileSync('assets/reader.js','utf8')
 const code=src.slice(src.indexOf('function postPreviews('))
 vm.runInNewContext(code+'\npostPreviews([link])',{
  link,document,make,go,window:{addEventListener},current:null,innerHeight:480,
  clearTimeout,setTimeout,matchMedia:()=>({matches:width<=650})
 })
 const [tip,sheet]=document.body.children
 let prevented=false
 function fire(name,options){
  prevented=false
  link['on'+name]({button:0,detail:1,preventDefault(){prevented=true},...options})
  return prevented
 }
 return {link,tip,sheet,fire,listeners}
}

test('Hover and keyboard previews are dismissible, preserve the fragment and keep ordinary navigation',()=>{
 const {tip,sheet,link,fire,listeners}=previewFixture()
 assert.equal(tip.hidden,true)
 fire('pointerenter',{pointerType:'mouse'})
 assert.equal(tip.hidden,false)
 assert.equal(tip.children[0].children[0].textContent,'<Example>')
 assert.equal(tip.children[0].children[1].textContent,'요약 & 그림')
 assert.ok(parseInt(tip.style.top)+135<=435)
 assert.ok(parseInt(tip.style.left)+360<=1024)
 listeners.keydown({key:'Escape'})
 assert.equal(tip.hidden,true)
 fire('focus')
 assert.equal(tip.hidden,false)
 assert.equal(fire('keydown',{key:'Enter'}),false)
 assert.equal(fire('click',{detail:0}),false)
 assert.equal(fire('keydown',{key:' '}),true)
 assert.equal(sheet.open,true)
 assert.equal(tip.hidden,true)
 const [close,open]=sheet.children.at(-1).children
 assert.equal(open.href,link.href)
 close.onclick()
 assert.equal(sheet.open,false)
 assert.equal(fire('click',{pointerType:'mouse'}),false)
})

test('Touch and narrow taps require a deliberate open, with native modified and keyboard clicks',()=>{
 for(const [width,pointerType] of [[320,'mouse'],[1024,'touch']]){
  const {tip,sheet,link,fire}=previewFixture(width)
  assert.equal(fire('click',{pointerType,metaKey:true}),false)
  assert.equal(fire('click',{pointerType,button:1}),false)
  assert.equal(fire('click',{detail:0}),false)
  assert.ok(!sheet.open)
  assert.equal(fire('click',{pointerType}),true)
  assert.ok(sheet.open)
  assert.equal(tip.hidden,true)
  const open=sheet.children.at(-1).children[1]
  assert.equal(open.href,link.href)
  open.onclick()
  assert.equal(sheet.open,false)
 }
})
