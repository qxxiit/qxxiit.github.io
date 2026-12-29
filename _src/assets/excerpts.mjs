import {Marked} from '../vendor/marked.mjs'
import {validateRich} from './rich.mjs'
import {textImageLine} from '../render.mjs'

// Display copy for imported notes, never written back to an author's draft.
// Match the original title as well as the slug so a rename retires the copy.
const archiveExcerpts=new Map([
 ['tistory-73',['Final Exam Note (Lec8-16)','미니맥스와 알파베타 가지치기부터 베이즈 네트워크, 논리, 최적화, Transformer까지 인공지능 8~16강의 핵심을 정리했다.']],
 ['tistory-72',['Final Exam Note','전산신호처리 8~15강에서 다룬 샘플링과 신호 복원, 에일리어싱, DTFT, 라플라스 변환과 웨이블릿을 손필기 다섯 장에 정리했다.']],
 ['tistory-62',['10/13 SMP','조건 코드와 분기 명령어를 따라가며 C의 조건문, 반복문, switch 문이 x86 어셈블리로 어떻게 옮겨지는지 살펴본다.']],
 ['tistory-60',['Games: Minimax, Evaluation, Alpha-beta','게임 트리에서 상대의 수와 우연을 어떻게 반영할까? 미니맥스와 평가 함수로 수를 고르고 알파베타 가지치기로 탐색량을 줄이는 과정을 살펴본다.']],
 ['tistory-58',['Reinforcement Learning','전이 확률과 보상을 모를 때 행동의 가치를 어떻게 추정할까? Monte Carlo, SARSA, Q-learning이 학습에 사용하는 값을 비교한다.']],
 ['tistory-55',['Markov Decision Process','주사위 게임에서 언제 멈추는 게 유리할까? 정책 평가, 정책 반복, 가치 반복으로 최적의 선택을 구한다.']],
 ['tistory-50',['Fitting Models','How do Momentum, RMSProp, Adam, AdamW and Muon turn gradients into weight updates? Compare how they smooth, rescale and orthogonalize gradients.']],
 ['tistory-49',['10/6 SMP','C 코드가 기계어로 바뀌는 과정을 따라가며 x86-64의 레지스터, 메모리 주소 지정 방식, 산술 명령어를 살펴본다.']],
 ['tistory-47',['A* Search','A*는 최단 경로를 보장하면서 어떻게 탐색 범위를 줄일까? 휴리스틱의 일관성과 허용 가능성을 구분하고, 문제의 제약을 완화해 휴리스틱을 만드는 방법을 살펴본다.']],
 ['tistory-46',['9/29 SMP','컴퓨터는 왜 일부 소수를 정확히 표현하지 못할까? IEEE 부동소수점의 표현 방식과 정밀도, 반올림 규칙을 살펴본다.']],
 ['tistory-45',['Backpropagation by hand','벡터와 행렬을 거쳐 계산한 손실의 기울기를 손으로 구한다. 야코비안과 연쇄 법칙을 이용해 역전파의 각 단계를 따라간다.']],
 ['tistory-44',['Chebyshev Inequality (& Hoeffding), ideas about RL','신뢰도를 95%에서 99%로 높이려면 표본이 얼마나 더 필요할까? Chebyshev와 Hoeffding 부등식으로 비교하고, 강화학습에서 보상을 추정하는 문제로 이어 간다.']],
 ['tistory-39',['9/20 SMP','진법 변환과 비트 연산부터 C의 부호 있는 정수와 부호 없는 정수, 포인터와 문자열의 메모리 표현까지 정리했다.']],
 ['tistory-33',['악보 링크','밴드 합주와 피아노 커버를 위해 만든 악보를 곡별 MuseScore 링크로 모았다.']],
 ['tistory-32',['Final Exam Note (Lec.6-9)','CSED341 오토마타와 형식 언어 6~9강의 기말고사 대비 필기다.']],
 ['tistory-31',['Final Exam Note (Lec.12-17)','CSED261 이산수학 12~17강의 기말고사 대비 필기다.']],
 ['tistory-30',['Final Exam Note (Lec.8-12, Ex.5-7)','CSED232 소프트웨어 구성 원리 기말고사에 대비해 8~12강과 연습문제 5~7의 필기를 모았다.']],
 ['tistory-29',['SOLID & Design Patterns','변경에 유연한 클래스를 설계하는 방법을 Strategy, Observer, Adapter 패턴과 SOLID 원칙으로 살펴본다.']],
 ['tistory-28',['Subtypes and Generics','Integer는 Number의 하위 타입인데, 두 타입을 담는 상자도 같은 관계일까? 리스코프 치환 원칙과 Java 제네릭의 와일드카드로 살펴본다.']],
 ['tistory-27',['Object Oriented Contracts','클래스의 명세와 구현을 분리하는 방법을 알아보고, 불변식을 지키면서 내부 표현의 노출을 막는 방법을 정리한다.']],
 ['tistory-26',['Applied Linear Algebra','선형변환이 공간을 어떻게 바꾸는지 살펴보고, 대각화와 스펙트럼 분해, 특이값 분해의 기하학적 의미를 비교한다.']],
 ['tistory-24',['Exam Note (Lec1-Lec21, hw01-hw04)','MATH203 응용선형대수학 1~21강과 과제 1~4의 시험 대비 필기다. 네 번째 과제는 일부만 정리했다.']]
])

const excerptLexer=new Marked({gfm:true})
// Keep a marker for inline formulas and code. Removing just the expression
// could reverse the meaning of a sentence or leave an orphaned Korean particle.
function excerptProse(node){
 if(typeof node==='string')return node
 const kind=node.tag||node.type
 if(/^(heading|h[1-6]|image|img|demo|chart|pre|table|html|space|hr|figure)$/.test(kind)||node.type==='code')return '\n\n'
 if(kind==='br')return '\n'
 if(kind==='math')return node.block?'\n\n':'\uFFFC'
 if(kind==='codespan'||kind==='code')return '\uFFFC'
 if(kind==='escape'&&/^\\[()[\]]/.test(node.raw))return node.raw
 const children=node.children||node.items||node.tokens
 const text=children?children.map(excerptProse).join(''):node.text||''
 return /^(p|paragraph|div|li|list_item|blockquote|aside)$/.test(kind)?'\n\n'+text+'\n\n':text
}
const excerptLabel=/^(?:\[(?:TL;DR|요약|핵심|summary)\]|TL;DR(?=[:：\s]|$)|(?:요약|핵심|summary)(?=[:：]))[:：]?\s*/i
const excerptDisplay=/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\begin\{(equation\*?|align\*?)\}[\s\S]*?\\end\{\1\}/g
const excerptInline=/\\\([^\n]*?\\\)|\$[^$\n]+\$(?!\d)/g
const excerptNoise=/\uFFFC|\\[a-z()[\]]|[\w}]\^|[a-z]_\{|\x60|https?:\/\//i

// Some study notes have a short diary entry, a divider and then the first
// section. Prefer the section, unless the preface itself has an explicit lead.
function excerptBlocks(blocks){
 const content=blocks.filter(node=>node.type!=='space')
 const kind=node=>node?.tag||node?.type
 const hr=content.findIndex(node=>kind(node)==='hr')
 if(hr>0&&hr<=3&&/^(heading|h[1-6])$/.test(kind(content[hr+1]))){
  const preface=content.slice(0,hr)
  if(preface.every(node=>/^(paragraph|p)$/.test(kind(node))&&!excerptLabel.test(excerptProse(node).trim())))return content.slice(hr+1)
 }
 return blocks
}

export function articleSummary({slug,title,summary,format,body=''}){
 if(summary?.trim())return summary.trim()
 const copy=archiveExcerpts.get(slug)
 if(copy&&title===copy[0])return copy[1]
 const text=format==='text'?body.replace(textImageLine,''):
  excerptBlocks(format==='rich'?validateRich(body).children:excerptLexer.lexer(body)).map(excerptProse).join('')
 // Mask entire expressions before splitting sentences. A period inside
 // a formula should never make its trailing TeX look like new prose.
 const lines=text.replace(excerptDisplay,'\uFFFC').replace(excerptInline,'\uFFFC')
  .replace(/data:image\/[^\s)]+|attachment:[a-f0-9]{12}/gi,' ')
  .normalize('NFC').split(/\r?\n/)
 let first='',partial='',carry='',priority=false
 for(const raw of lines){
  let line=raw.trim().replace(/^\[(?:note|정리|참고)\]\s*/i,'')
  if(!line||/^:::|^\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.$/.test(line)){partial||=carry;carry='';continue}
  if(excerptLabel.test(line)){
   priority=true;carry=''
   line=line.replace(excerptLabel,'')
   if(!line)continue
  }
  // A soft wrap can join two halves of a sentence. Never join across
  // blocks, or attach an equation-only line to the following explanation.
  const prose=((carry?carry+' ':'')+line).replace(/\s+/g,' ')
  carry=''
  let start=0
  for(const end of prose.matchAll(/[.!?][”’"')\]]*(?=\s|$)|[。！？]|$/gu)){
   const next=end.index+end[0].length
   const candidate=prose.slice(start,next).trim()
   start=next
   if(!/\p{L}/u.test(candidate)||excerptNoise.test(candidate))continue
   if(priority)return excerptLimit(candidate)
   if(end[0])first||=candidate
   else {
    carry=excerptLimit(candidate)
   }
  }
 }
 return excerptLimit(first||partial||carry)
}
function excerptLimit(text){
 const chars=Array.from(text.slice(0,482))
 return chars.length>240?chars.slice(0,239).join('').trimEnd()+'…':text
}
