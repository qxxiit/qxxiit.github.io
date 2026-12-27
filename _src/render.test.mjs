import test from 'node:test'
import assert from 'node:assert/strict'
import {esc,plainSearchText,render,textImageLine} from './render.mjs'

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
