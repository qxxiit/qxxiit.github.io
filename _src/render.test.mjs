import test from 'node:test'
import assert from 'node:assert/strict'
import {render} from './render.mjs'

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
