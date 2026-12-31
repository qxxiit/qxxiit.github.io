import test from 'node:test'
import {richText,validateRich} from './assets/rich.mjs'
import assert from 'node:assert/strict'
import {esc,plainSearchText,render,textImageLine} from './render.mjs'
import {articleSummary} from './assets/excerpts.mjs'

test('Korean A* mentions retain literal stars in prose, outlines, previews and excerpts',()=>{
 const line='UCS는 7개, A*는 4개를 탐색한다. A*의 비용을 비교한다.'
 for(const [locked,editing] of [[false,false],[true,false],[true,true]]){
  const {html,toc}=render('## A*와 A*의 조건\n\n'+line,locked,'markdown',editing)
  assert.equal(toc[0].text,'A*와 A*의 조건')
  assert.ok(html.includes('<p>'+line+'</p>'))
 }
 assert.equal(articleSummary({body:line}),line.split('. ')[0]+'.')
 const source='*A*와 A*의 *비용*, A*는 **최적**이다. [A*로](./A*로) `A*는 A*의`'
 assert.equal(render(source).html,'<p><em>A</em>와 A*의 <em>비용</em>, A*는 <strong>최적</strong>이다. <a href="./A*로" rel="noopener">A*로</a> <code>A*는 A*의</code></p>\n')
 assert.equal(render('A*강조*와 x*y*z').html,'<p>A<em>강조</em>와 x<em>y</em>z</p>\n')
})

test('Plain text preserves spaces and newlines without activating Markdown, HTML, math or demos',()=>{
 const body='\n  첫 문장\n둘째 문장\n\n\n\t# 제목\n---\n1. 목록\n**굵게** $x$\n[D](https://example.org)\n<script>alert("A & B")</script>\n<DenoiseDemo />   \n'
 for(const locked of [false,true]){
  const {html,toc}=render(body,locked,'text')
  assert.deepEqual(toc,[])
  assert.match(html,/white-space:pre-wrap;overflow-wrap:anywhere/)
  assert.equal(html.slice(html.indexOf('>')+1,-6),esc(body))
  assert.doesNotMatch(html,/<a |<script|<h1|<strong|<ol|class="lab"|class="katex"/)
 }
 assert.deepEqual(render(body),render(body,false,'markdown'))
})

test('Plain image lines render embedded rasters and local media only, and keep the Mac preview offline',()=>{
 const formats=['png','jpeg','gif','avif','webp']
 const photos=[...formats.map(type=>'data:image/'+type+';base64,aGk='),'./media/p26-01.webp']
 const token='attachment:a91b02caeff0'
 const body=[...photos,token].map(ref=>'!["그림 & 설명"]('+ref+')').join('\r\n')
 assert.deepEqual([...body.matchAll(textImageLine)].map(m=>m[2]),[...photos,token])
 const publicView=render(body,false,'text').html
 assert.equal(publicView.match(/<img /g).length,photos.length)
 for(const ref of photos)assert.ok(publicView.includes('src="'+ref+'"'))
 assert.match(publicView,/alt="&quot;그림 &amp; 설명&quot;"/)
 assert.doesNotMatch(publicView,/src="attachment:|data-private=/)
 const local=render(body,true,'text').html
 assert.doesNotMatch(local,/ src=/)
 for(const ref of [...photos,token])assert.ok(local.includes('data-private="'+ref+'"'))
})

test('Plain writing never auto-fetches an image URL or turns inline examples into markup',()=>{
 const body=[
  '![외부](https://example.org/photo.png)','![상대](//example.org/tracker.gif)',
  '![파일](./media/../a.webp)','![SVG](data:image/svg+xml;base64,PHN2Zz4=)',
  '![형식 오류](data:image/gif;base64,?bad)','![첨부](attachment:123)',
  '인라인 ![그림](./media/p1-01.webp)','![](data:image/png;base64,aGk=) 뒤의 설명'
 ].join('\n')
 for(const locked of [true,false]){
  const {html}=render(body,locked,'text')
  assert.ok(html.includes(esc(body)))
  assert.doesNotMatch(html,/<img |<a |<svg/)
 }
})

test('Plain search retains punctuation, words, and captions but excludes attachment payloads',()=>{
 const body='# 기록\n> **내용** [링크](example.org)\n![사진](data:image/jpeg;base64,aGk=)\n![도표](./media/p12-02.webp)\n![그림](attachment:0123456789ab)\nbytes data:image/webp;base64,UklGRg=='
 assert.equal(plainSearchText(body),'# 기록 > **내용** [링크](example.org) 사진 도표 그림 bytes')
})

test('Lecture macros work in inline and display math without leaking definitions',()=>{
 const source='$\\R\\N\\Z\\C\\E\\Var\\KL\\softmax\\diag\\tr$\n\n$$\\argmin_x \\argmax_y \\bm{x}^\\T\\norm{x}\\abs{y}$$'
 const {html}=render(source)
 assert.equal(html.match(/class="katex"/g).length,2)
 assert.doesNotMatch(html,/katex-error|#cc0000/)
 assert.match(html,/double-struck/)
 assert.match(html,/∥|‖/)
 assert.match(html,/class="katex-display"/)
 const before=render('$\\R$').html
 render('$\\gdef\\R{changed}$')
 assert.equal(render('$\\R$').html,before)
})

test('Equation references resolve forward, respect manual tags and stay local to one article',()=>{
 const source=[
  '식 \\eqref{eq:a}와 식 \\eqref{eq:b}를 비교한다.',
  '\\begin{equation}\n x=a\\label{eq:a}\n\\end{equation}',
  '$$y=b\\tag{B}\\label{eq:b}$$',
  '식 $\\eqref{eq:a}$'
 ].join('\n\n')
 const {html}=render(source)
 assert.match(html,/<a href="#eq-1">\(1\)<\/a>/)
 assert.match(html,/<a href="#eq-2">\(B\)<\/a>/)
 assert.match(html,/id="eq-1"/)
 assert.match(html,/id="eq-2"/)
 assert.doesNotMatch(html,/katex-error|#cc0000|\\label|\\eqref/)
 assert.doesNotMatch(render(source,true).html,/href="#eq-/)
 assert.equal(render('\\eqref{eq:a}').html,'<p>\\eqref{eq:a}</p>\n')
 assert.doesNotMatch(render('\\begin{equation*}x\\end{equation*}').html,/id="eq-|class="tag"/)
})

test('Tistory callouts and labels distinguish ordinary Markdown quotes and links',()=>{
 const source=['> [정리 2.1] $x$의 성질','> TL;DR 요약','> Warning: 주의','> [느낀 점]  \n> 기록','> [참고](https://example.org)','> 일반 인용','**Idea:** 목표'].join('\n\n')
 const {html}=render(source)
 for(const tone of ['definition','idea','warning','note'])assert.ok(html.includes('data-tone="'+tone+'"'))
 assert.equal(html.match(/class="callout"/g).length,4)
 assert.match(html,/class="callout-label">정리 2\.1<\/span>/)
 assert.match(html,/<strong class="term">Idea:<\/strong>/)
 assert.match(html,/<p>기록<\/p>/)
 assert.match(html,/<a href="https:\/\/example.org" rel="noopener">참고<\/a>/)
 assert.match(html,/<blockquote>\n<p>일반 인용<\/p>/)
})

test('Korean particles and adjacent emphasis preserve formatting, including in outlines',()=>{
 const {html,toc}=render('## **선형변환**과 `SVD`\n\n**변환 $A \\in \\R$**는 **약어 (****FFN)**와 **설명 (ViT)**로 이어진다.')
 assert.match(html,/<strong>변환 .*<\/strong>는/)
 assert.match(html,/<strong>약어 \(<\/strong><strong>FFN\)<\/strong>와/)
 assert.match(html,/<strong>설명 \(ViT\)<\/strong>로/)
 assert.equal(toc[0].text,'선형변환과 SVD')
 assert.equal(render('**앞 *중간* 끝**').html,'<p><strong>앞 <em>중간</em> 끝</strong></p>\n')
})

test('Table breaks respect code and non-table text, and literal dollar prices stay text',()=>{
 const {html}=render('| A | B |\n|---|---|\n| **첫 ↵ 끝** | `↵` |\n\n↵ $5 and $10')
 assert.match(html,/<strong>첫 <br> 끝<\/strong>/)
 assert.match(html,/<code>↵<\/code>/)
 assert.match(html,/<p>↵ \$5 and \$10<\/p>/)
})

test('Rich text does not opt into arbitrary HTML, external locked media or code interpolation',()=>{
 const {html}=render('> [주의] <script>test</script>\n\n![이미지](https://example.org/pic.png)\n\n[x](javascript:alert(1))\n\n`\\eqref{test}`\n\n```js\n$bad$\n```',true)
 assert.doesNotMatch(html,/<script|href="javascript:|<img [^>]*src=|class="katex"/)
 assert.match(html,/data-private="https:\/\/example.org\/pic.png"/)
 assert.match(html,/<code>\\eqref\{test\}<\/code>/)
 assert.match(html,/\$bad\$/)
})

const richBody=(...children)=>JSON.stringify({v:1,children})
const richPreview=(...children)=>render(richBody(...children),false,'rich')
const qxAtoms=html=>Array.from(html.matchAll(/data-qx-node="([^"]+)"/g),m=>JSON.parse(m[1].replaceAll('&#39;',"'").replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')))
test('Visual manuscripts preserve text, styles, editable tables and stable outline links',()=>{
 const body=richBody(
  {tag:'h2',children:['새 문단']},
  {tag:'h3',id:'s1',children:['수', {tag:'em',children:['식']},'과 표']},
  {tag:'h2',id:'s1',children:['마지막']},
  {tag:'p',style:{textAlign:'right',lineHeight:1.8,marginLeft:'32px'},children:['공백  두 칸\n', {tag:'span',style:{fontFamily:'"Times New Roman"',fontSize:'23px',color:'rgb(12, 34, 56)',backgroundColor:'#FFEABB',fontWeight:'bold',fontStyle:'italic',textDecoration:'underline line-through'},children:['글꼴']}]},
  {tag:'blockquote',tone:'warning',className:'callout',children:[{tag:'span',className:'callout-label',children:['주의']}]},
  {tag:'table',children:[{tag:'tbody',children:[{tag:'tr',children:[{tag:'td',colspan:2,rowspan:3,children:['첫 칸']}]}]}]},
  {tag:'a',href:'#s1',children:['목차']},{tag:'pre',language:'js',children:[{tag:'code',children:['x < 3']}]}
 )
 const {toc,html}=render(body,false,'rich')
 assert.deepEqual(toc,[{depth:2,text:'새 문단',id:'s2'},{depth:3,text:'수식과 표',id:'s1'},{depth:2,text:'마지막',id:'s3'}])
 for(const value of ['공백  두 칸\n','text-align:right','line-height:1.8','margin-left:min(32px, 32%)','font-family:Times New Roman,serif','font-size:23px','color:rgb(12, 34, 56)','background-color:#FFEABB','font-weight:bold','font-style:italic','text-decoration:underline line-through','data-tone="warning"','class="callout-label"','class="scroll"><table>','<td colspan="2" rowspan="3">첫 칸','href="#s1"','<button class="copy">복사</button><code>x &lt; 3</code>'])assert.ok(html.includes(value),value)
 const edit=render(body,false,'rich',true).html
 assert.match(edit,/^<h2 id="s2">/)
 assert.match(edit,/<table><tbody><tr><td colspan="2" rowspan="3">/)
 assert.doesNotMatch(edit,/rich-body|class="scroll"|<button|contenteditable|data-qx-node/)
 assert.equal(richText(body),'새 문단 수식과 표 마지막 공백 두 칸 글꼴 주의 첫 칸 목차 x < 3')
})
test('Visual math, graphs and interactive examples retain editable data, not generated controls',()=>{
 const objects=[
  {tag:'math',tex:'\\frac{x}{1}',block:false,parts:[{type:'fraction',values:['x','1']}]},
  {tag:'math',tex:'\\sum_{i=1}^n i',block:true},
  {tag:'chart',kind:'bar',title:'평균 "<기사>"',labels:['서울','제주'],series:[{name:"A & B's",values:[3,-1],color:'#345678'}]},
  {tag:'demo',kind:'DenoiseDemo',caption:'잡음 <제거>'},
  {tag:'demo',kind:'ValueIterationDemo',gamma:0},
  {tag:'demo',kind:'FunctionDemo',fn:'quadratic',amplitude:2.5,shift:-2,offset:1,caption:'이차함수'}
 ]
 const body=richBody(...objects)
 const {html}=render(body,false,'rich')
 assert.doesNotMatch(html,/data-qx-node|contenteditable|katex-error|<기사>|<제거>/)
 for(const needle of ['class="katex"','class="katex-display"','<svg ','data-kind="DenoiseDemo"','data-kind="ValueIterationDemo" data-gamma="0"','data-fn="quadratic" data-amplitude="2.5" data-offset="1" data-shift="-2"','<figcaption>잡음 &lt;제거&gt;</figcaption>'])assert.ok(html.includes(needle),needle)
 assert.match(richText(body),/서울 제주 A & B's 잡음 <제거> Value Iteration 이차함수/)
 const edit=render(body,true,'rich',true).html
 assert.match(edit,/^<span class="qx-atom qx-math"/)
 assert.match(edit,/<div class="qx-atom qx-math"/)
 assert.equal(edit.match(/contenteditable="false"/g).length,objects.length)
 assert.deepEqual(qxAtoms(edit),objects)
})
test('Markdown conversion preserves math, demos, code and cells for visual editing',()=>{
 const body='한글 **굵게**와 $x+y$입니다.\n\n$$\\sqrt{x}$$\n\n<ValueIterationDemo gamma={0.8} />\n\n|변수|값|\n|---|---|\n|n|1|\n\n~~~js\nconst n = 3\n~~~\n\n![그림](./media/p7-01.webp)'
 const edit=render(body,false,'markdown',true).html
 assert.match(edit,/<strong>굵게<\/strong>와 <span class="qx-atom qx-math"/)
 assert.match(edit,/<span style="display:block" class="qx-atom qx-math"/)
 assert.match(edit,/<table>/)
 assert.match(edit,/<pre data-language="js"><code>const n = 3<\/code>/)
 assert.match(edit,/data-private="\.\/media\/p7-01.webp"/)
 assert.doesNotMatch(edit,/class="scroll"|class="copy"| src=/)
 assert.deepEqual(qxAtoms(edit),[{tag:'math',tex:'x+y',block:false},{tag:'math',tex:'\\sqrt{x}',block:true},{tag:'demo',kind:'ValueIterationDemo',gamma:.8}])
 const html=render(body,false,'markdown').html
 assert.doesNotMatch(html,/data-qx-node|contenteditable|data-private/)
 assert.match(html,/class="scroll"/)
})
test('Media remain inert in private and editing views, and are excluded from search and time estimates',()=>{
 const files=['./media/p7-12.webp','data:image/png;base64,aGVsbG8=','attachment:fad1e56c209a','https://example.org/alert.png']
 const body=richBody(...files.map((src,index)=>({tag:'img',src,alt:'사진'+index,width:60})))
 assert.equal(richText(body),'사진0 사진1 사진2 사진3')
 for(const html of [render(body,true,'rich').html,render(body,false,'rich',true).html]){
  assert.doesNotMatch(html,/ src=|data-qx-node/)
  for(const src of files)assert.ok(html.includes('data-private="'+src+'"'))
  assert.equal(html.match(/width:60%/g).length,4)
 }
 const edit=render(body,true,'rich',true).html
 assert.equal(edit.match(/data-width="60"/g).length,4)
 const publicHtml=render(body,false,'rich').html
 assert.match(publicHtml,/ src="data:image\/png;base64,aGVsbG8="/)
 assert.doesNotMatch(publicHtml,/attachment:|data-private|data-width/)
})
test('Visual documents isolate text from HTML, allow only known CSS, links, media, and widget types',()=>{
 const {html}=richPreview(
  '<script>alert(1)</script>',
  {tag:'p',className:'bad" onclick="bad',style:{position:'absolute',color:'red;display:none',fontFamily:'var(--danger)',fontSize:'8px;background:url(bad)',lineHeight:'expression(1)'},children:['보존']},
  {tag:'a',href:'javascript:alert(1)',children:['버튼']},
  {tag:'a',href:'https://example.org/a?a=1&b=2',children:['외부']},
  {tag:'a',href:'//example.org',children:['안전']},
  {tag:'math',tex:'\\href{javascript:alert(1)}{x}'}
 )
 assert.match(html,/&lt;script&gt;/)
 assert.match(html,/<p>보존<\/p><a>버튼<\/a>/)
 assert.match(html,/href="https:\/\/example.org\/a\?a=1&amp;b=2" rel="noopener noreferrer"/)
 assert.doesNotMatch(html,/<script|onclick=|href="javascript:|href="\/\/|position:absolute|--danger|display:none|url\(bad\)|expression\(1\)/)
 const bad=[{tag:'script'},{tag:'p',children:'text'},{tag:'svg'},{tag:'img',src:'data:image/svg+xml;base64,AQ=='},{tag:'img',src:'file:///etc/passwd'},{tag:'demo',kind:'CustomDemo'},{tag:'demo',kind:'FunctionDemo',amplitude:7},{tag:'demo',kind:'ValueIterationDemo',gamma:1.4},{tag:'math',tex:'x',parts:[{type:'raw',values:[true]}]},{tag:'chart',kind:'bar',series:[]}]
 for(const node of bad)assert.throws(()=>richPreview(node),/원고/)
 for(const doc of ['{','null','{}','{"v":2,"children":[]}',richBody(Array.from({length:90}).reduce(child=>({tag:'p',children:[child]}),'x'))])assert.throws(()=>validateRich(doc),/원고/)
 assert.deepEqual(validateRich(richBody('본문')),{v:1,children:['본문']})
})

test('Rich highlights and deep indents remain readable without changing the edit value',()=>{
 const doc=JSON.stringify({v:1,children:[{tag:'p',style:{marginLeft:'280px'},children:[
  {tag:'span',style:{backgroundColor:'#ffeb9b'},children:['note']},
  {tag:'span',style:{backgroundColor:'rgb(6, 12, 32)'},children:['dark']},
  {tag:'span',style:{color:'#660011',backgroundColor:'#ffff00'},children:['ink']}
 ]}]})
 const reader=render(doc,true,'rich').html
 assert.ok(reader.includes('margin-left:min(280px, 32%)'))
 assert.ok(reader.includes('background-color:#ffeb9b;color:#161616'))
 assert.ok(reader.includes('background-color:rgb(6, 12, 32);color:#fff'))
 assert.ok(reader.includes('color:#660011;background-color:#ffff00"'))
 assert.ok(render(doc,true,'rich',true).html.includes('margin-left:280px'))
})
