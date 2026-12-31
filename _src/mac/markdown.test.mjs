import assert from 'node:assert/strict'
import test from 'node:test'
import {markdownCopy} from './markdown.js'
import {markdownWidgetText,render} from '../render.mjs'
import {postReferences} from '../assets/post-links.mjs'
import {articleSummary} from '../assets/excerpts.mjs'

const doc=(...children)=>({v:1,children})
const n=(tag,...children)=>({tag,children})
const atoms=html=>Array.from(html.matchAll(/data-qx-node="([^"]+)"/g),m=>JSON.parse(m[1].replaceAll('&#39;',"'").replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')))
const edited=source=>render(source,true,'markdown',true).html

test('A Markdown copy retains the authored math, headings, lists, code, checked tasks and links',()=>{
 const formula={tag:'math',tex:'\\bar{\\alpha}_t + \\hat{x}_0',block:false}
 const display={tag:'math',tex:'\\sum_{i=1}^n i',block:true}
 const id='w'+'3'.repeat(24)
 const original=doc({...n('h2','A* 탐색'),id:'s9'},n('p',n('strong','설명'),'은 ',formula,' 와 ',n('code','x`y')),
  n('p',display),
  {...n('ol',n('li','첫째',n('ul',n('li','☑ 완료'),n('li','☐ 보류'))),n('li','다음')),start:4},
  n('p',{...n('a','이전 제목'),href:'#qx-'+id+'-s2'},' ',{...n('a','이 절'),href:'#s9'},' ',{...n('a','사이트'),href:'https://example.org/a(b)?c=d&e=f'}),
  {...n('pre',n('code','x == 1\n```\n  \n')),language:'python'},
  n('p','[[w'+'a'.repeat(24)+']] <script>not code</script> $5 **literal**'))
 const untouched=structuredClone(original),{body}=markdownCopy(original)
 assert.deepEqual(original,untouched)
 const html=edited(body)
 assert.deepEqual(atoms(html),[formula,display])
 assert.match(html,/<h2 id="s1">A\* 탐색<\/h2>/)
 assert.match(html,/<strong>설명<\/strong>은/)
 assert.match(html,/<code>x`y<\/code>/)
 assert.match(html,/<ol start="4">/)
 assert.equal(html.match(/type="checkbox"/g).length,2)
 assert.equal(html.match(/checked=""/g).length,1)
 assert.match(html,/<pre data-language="python"><code>x == 1\n```\n  \n<\/code>/)
 assert.match(html,/href="#s1"/)
 assert.ok(html.includes('href="https://example.org/a(b)?c=d&amp;e=f"'))
 assert.doesNotMatch(body,/이전 제목/)
 assert.doesNotMatch(html,/<script>|<strong>literal/)
 assert.deepEqual(postReferences({body}),[{id,heading:'s2',kind:'inline'}])
})
test('A separate private copy materializes only attached images used in this draft',()=>{
 const src='./media/p1-02.webp'
 const input=doc(n('p',{tag:'img',src,width:42,alt:'[그림] 수식 & 기호'}))
 const {body,notes}=markdownCopy(input,{[src]:'QUJD','./media/p4-05.webp':'RkFLRQ=='})
 assert.ok(notes.includes('style'))
 assert.doesNotMatch(body,/\.\/media|RkFLRQ==/)
 assert.match(edited(body),/alt="\[그림\] 수식 &amp; 기호" data-private="data:image\/webp;base64,QUJD"/)
 assert.throws(()=>markdownCopy(input),/원본 사진/)
 assert.throws(()=>markdownCopy(doc({tag:'img',src:'attachment:012345abcdef'})),/다른 원고/)
})
test('Tables keep pipes, alignment and line breaks and warn for merged cells',()=>{
 const table=n('table',n('tr',n('th','x|y'),{...n('th','z'),style:{textAlign:'right'}}),n('tr',n('td','a',n('br'),'b'),n('td','c')))
 const {body}=markdownCopy(doc(table))
 assert.match(edited(body),/<th>x\|y<\/th>/)
 assert.match(edited(body),/<td>a<br>b<\/td>/)
 assert.match(edited(body),/<td align="right">c<\/td>/)
 table.children[1].children[0].colspan=2
 assert.ok(markdownCopy(doc(table)).notes.includes('table'))
})
test('Validated demo and chart fences survive a rich → Markdown → rich roundtrip without HTML, JSON in search or summaries',()=>{
 const widgets=[
  {tag:'demo',kind:'CompareDemo',curves:[{name:'f',expression:'x'},{name:'g',expression:'x^2'}],xmin:-2,xmax:2,params:[]},
  {tag:'demo',kind:'QuizDemo',question:'Which number?',choices:['0','1'],answer:1,explanation:'```'},
  {tag:'demo',kind:'ValueIterationDemo',gamma:.85},
  {tag:'demo',kind:'StepsDemo',steps:[{title:'증명',body:'<script>never</script>'}]},
  {tag:'chart',kind:'bar',title:'거리',labels:['A','B'],series:[{name:'점수',values:[1,2]}]}
 ]
 const {body,notes}=markdownCopy(doc(...widgets,n('p','세 방법을 같은 데이터로 비교합니다.')))
 assert.deepEqual(notes,['widget'])
 assert.deepEqual(atoms(edited(body)),widgets)
 const html=render(body).html
 assert.doesNotMatch(html,/<script>|data-qx-node|<pre>/)
 assert.match(html,/class="lab"/)
 assert.match(html,/<svg/)
 const text=markdownWidgetText(body)
 assert.match(text,/Which number\?/)
 assert.match(text,/점수/)
 assert.doesNotMatch(text,/qx-widget|QuizDemo|"answer"|\{"/)
 assert.equal(articleSummary({body}),'세 방법을 같은 데이터로 비교합니다.')
 for(const bad of ['{','{"tag":"script"}','{"tag":"demo","kind":"QuizDemo"}','{"tag":"chart","kind":"foo"}','{"tag":"demo","kind":"ValueIterationDemo","gamma":"evil"}']){
  const source='```qx-widget\n'+bad+'\n```'
  assert.match(edited(source),/<pre data-language="qx-widget">/)
  assert.doesNotMatch(render(source).html,/class="lab"|<script>/)
 }
})
