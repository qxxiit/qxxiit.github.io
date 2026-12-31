import {Marked} from '../vendor/marked.mjs'
import {validateRich} from './rich.mjs'
import {searchAlgorithmStar,textImageLine} from '../render.mjs'

// Display copy for imported notes, never written back to an author's draft.
// Match the original title as well as the slug so a rename retires the copy.
const archiveExcerpts=new Map([
 ["tistory-73",["Final Exam Note (Lec8-16)","게임에서의 의사결정부터 확률적 추론, 논리, 신경망까지 인공지능 기말고사를 준비하며 정리한 노트."]],
 ["tistory-60",["Games: Minimax, Evaluation, Alpha-beta","상대의 다음 수를 어디까지 내다봐야 할까? 미니맥스로 행동을 결정하고 알파베타 가지치기로 불필요한 탐색을 줄인다."]],
 ["tistory-59",["RL 직접 돌려보기","같은 경험으로 학습해도 SARSA와 Q-learning은 왜 서로 다른 값에 수렴할까? 주사위 게임으로 확인한다."]],
 ["tistory-58",["Reinforcement Learning","환경의 규칙을 모르는 상태에서 경험만으로 행동의 가치를 추정하는 방법을 비교한다."]],
 ["tistory-57",["MDP 직접 돌려보기","주사위 게임과 트램 문제를 풀면서 반복 계산에 따라 가치와 정책이 어떻게 변하는지 확인한다."]],
 ["tistory-56",["UCS vs A* 직접 돌려보기","휴리스틱은 탐색량을 얼마나 줄여 줄까? 같은 그래프에서 두 알고리즘을 실행하고 A*가 오답을 내는 경우도 살펴본다."]],
 ["tistory-55",["Markov Decision Process","주사위를 한 번 더 굴리는 게 유리할까? 불확실한 상황에서 누적 보상의 기댓값을 최대화하는 정책을 구한다."]],
 ["tistory-50",["Fitting Models","How do optimizers turn gradients into parameter updates? From momentum and adaptive learning rates to Muon’s orthogonalization."]],
 ["tistory-47",["A* Search","A*는 어떻게 최단 경로를 보장하면서 탐색 범위를 줄일까? 좋은 휴리스틱의 조건과 구성 방법을 알아본다."]],
 ["tistory-45",["Backpropagation by hand","복잡한 함수를 계산 그래프로 분해하고, 각 연산의 미분을 직접 유도하며 기울기의 차원을 검증한다."]],
 ["tistory-72",["Final Exam Note","연속 신호를 표본으로부터 복원하는 조건과 다양한 신호 변환의 성질을 정리한 기말고사 손필기."]],
 ["tistory-44",["Chebyshev Inequality (& Hoeffding), ideas about RL","신뢰도를 95%에서 99%로 높이려면 표본이 얼마나 더 필요할까? 두 확률 부등식을 비교하고 강화학습에 활용할 가능성을 생각해 본다."]],
 ["tistory-31",["Final Exam Note (Lec.12-17)","그래프와 이항관계의 성질을 살펴보고 재귀적으로 정의된 구조를 귀납법으로 다루는 방법을 정리했다."]],
 ["tistory-26",["Applied Linear Algebra","행렬을 공간을 변형하는 연산으로 바라보며 대각화와 특이값 분해의 기하학적 의미를 이해해 본다."]],
 ["tistory-24",["Exam Note (Lec1-Lec21, hw01-hw04)","벡터공간의 차원과 행렬의 계수 사이의 관계부터 직교사영과 대각화까지 정리한 시험 대비 손필기."]],
 ["tistory-62",["10/13 SMP","C의 조건문과 반복문은 어셈블리에서 어떻게 실행될까? 조건 코드와 분기 명령어를 따라가며 살펴본다."]],
 ["tistory-49",["10/6 SMP","C 코드가 기계어로 변환되는 과정을 따라가며 x86-64 프로세서가 데이터를 읽고 연산하는 방식을 알아본다."]],
 ["tistory-46",["9/29 SMP","컴퓨터는 왜 0.1을 정확하게 저장하지 못할까? 부동소수점의 표현 방식에서 정밀도와 반올림 문제를 살펴본다."]],
 ["tistory-39",["9/20 SMP","같은 비트열도 해석하는 방식에 따라 다른 값이 된다. C에서 정수와 문자열이 메모리에 저장되는 원리를 정리한다."]],
 ["tistory-32",["Final Exam Note (Lec.6-9)","푸시다운 오토마타가 인식하는 언어에서 출발해 튜링 기계로도 판정할 수 없는 문제까지 다룬다."]],
 ["tistory-30",["Final Exam Note (Lec.8-12, Ex.5-7)","객체의 동작을 계약으로 명세하는 방법과 객체지향 설계 원칙을 강의와 연습문제 중심으로 정리했다."]],
 ["tistory-29",["SOLID & Design Patterns","요구사항이 바뀌어도 기존 코드를 적게 수정하려면 어떻게 설계해야 할까? 객체의 책임과 의존 관계를 중심으로 살펴본다."]],
 ["tistory-28",["Subtypes and Generics","Integer는 Number의 하위 타입인데, 두 타입을 담는 리스트도 같은 관계일까? Java 제네릭을 통해 알아본다."]],
 ["tistory-27",["Object Oriented Contracts","클래스가 보장해야 하는 동작과 내부 구현을 분리하고, 외부 코드가 객체의 불변식을 깨뜨리지 못하도록 설계하는 방법을 다룬다."]],
 ["tistory-38",["블로그 스킨 가이드","티스토리 Book Club을 기반으로 만든 블로그 스킨의 설치 방법과 수식·코드가 포함된 글을 작성하는 방법을 소개한다."]],
 ["tistory-33",["악보 링크","밴드 합주와 피아노 커버를 위해 직접 채보한 악보들을 MuseScore 링크와 함께 모았다."]],
 ["tistory-25",["Looking back on 2026 Spring-Summer","동아리에서 만난 친구들 덕분에 달라진 봄학기와, 계획만큼 진전되지 않아 아쉬웠던 여름 프로젝트를 돌아본다."]],
 ["tistory-1",["First Post","After successfully abandoning several websites, I somehow ended up starting another blog."]]
])

const excerptLexer=new Marked({gfm:true,extensions:[searchAlgorithmStar]})
// Keep a marker for inline formulas and code. Removing just the expression
// could reverse the meaning of a sentence or leave an orphaned Korean particle.
function excerptProse(node){
 if(typeof node==='string')return node
 const kind=node.tag||node.type
 if(/^(heading|h[1-6]|image|img|demo|chart|pre|table|html|space|hr|figure|figcaption|list|ul|ol)$/.test(kind)||node.type==='code')return '\n\n'
 if(kind==='br')return '\n'
 if(kind==='math')return node.block?'\n\n':'\uFFFC'
 if(kind==='codespan'||kind==='code')return '\uFFFC'
 if((kind==='link'||kind==='a')&&node.href?.startsWith('#'))return '\uFFFC'
 const children=node.children||node.items||node.tokens
 const text=children?children.map(excerptProse).join(''):node.text||''
 return /^(p|paragraph|div|li|list_item|blockquote|aside)$/.test(kind)?'\n\n'+text+'\n\n':text
}
const excerptLabel=/^(?:\[(?:TL;DR|요약|핵심|summary)\]|TL;DR(?=[:：\s]|$)|(?:요약|핵심|summary)(?=[:：]))[:：]?\s*/i
// Do this before Markdown splits multi-line formulas into separate tokens.
// Leave prices like "$5 or $10" alone. Reject incomplete TeX as a final guard.
const excerptDisplay=/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\begin\{([a-zA-Z]+\*?)\}[\s\S]*?\\end\{\1\}/g
const excerptInline=/\\\([\s\S]*?\\\)|\$(?!\s)(?:\\.|[^$\\])+\$(?!\d)/g
const excerptNoise=/\uFFFC|\[\[|#qx-|\bw[a-f0-9]{24}\b|\\[a-z()[\]]|[{}]|\$(?!\d)|[\w}]\^|\b[a-z]_[a-z0-9]|\x60|https?:\/\//i
function maskExcerptMath(text){
 return text.replace(excerptDisplay,'\uFFFC').replace(excerptInline,'\uFFFC')
}
const excerptOutline=/^(?:#{1,6}\s|[-*+•]\s|(?:\d+(?:\.\d+)*|[IVXLCDM]+|[A-Z가-힣])[.)]\s|[①-⑳]|\[[^\]]+\]\(#|(?:table of contents|contents|목차|주요 개념들?)\s*[:：]?$)/i
function shortLabel(line){
 // Keep ordinary soft-wrapped paragraphs, e.g. "We look at\nthe mean\nof X."
 return !!line&&line.length<=48&&!excerptLabel.test(line)&&
  !/[.!?。！？,，:：;；]/.test(line)&&!/(?:은|는|이|가|을|를|에서|으로|하고|하며)$/.test(line)&&
  line.split(/\s+/).length<=5&&!/\s[a-z]/.test(line)
}
function outlineLine(line){
 if(excerptOutline.test(line.replace(/\*\*|__/g,'')))return true
 if(/^(\*\*|__)(.+)\1$/.test(line)&&!/[.!?。！？](?:\*\*|__)$/.test(line))return true
 if(/[.!?。！？]$/.test(line))return false
 const parts=line.split(/\s*(?:→|›|»|[·|,，])\s*|\s+[&/]\s+/)
 return parts.length>=3&&parts.every(shortLabel)
}
// Pasted tables of contents can be separate paragraphs, hard breaks or
// single spaced lines. Drop runs of labels before finding sentence endings.
function excerptLines(text){
 const lines=text.replace(/data:image\/[^\s)]+|attachment:[a-f0-9]{12}/gi,' ')
  .normalize('NFC').split(/\r?\n/).map(x=>x.trim())
 let run=[]
 function finish(){
  if(run.length>1)for(const i of run)lines[i]=''
  run=[]
 }
 for(let i=0;i<lines.length;i++){
  if(!lines[i])continue
  if(shortLabel(lines[i]))run.push(i)
  else finish()
 }
 finish()
 return lines
}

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
 let text
 if(format==='rich')text=maskExcerptMath(excerptBlocks(validateRich(body).children).map(excerptProse).join(''))
 else if(format==='text')text=maskExcerptMath(body.replace(textImageLine,''))
 else text=excerptBlocks(excerptLexer.lexer(maskExcerptMath(body))).map(excerptProse).join('')
 const lines=excerptLines(text)
 let first='',partial='',carry='',priority=false
 for(const raw of lines){
  let line=raw.trim().replace(/^\[(?:note|정리|참고)\]\s*/i,'')
  if(outlineLine(line)){carry='';continue}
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
