import fs from 'node:fs'
import {readSource,readSourceKey} from './post-source.mjs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {esc as e,render,plainSearchText,markdownWidgetText} from './render.mjs'
import {loadHome,cvPage,activityBlock,rss,pagePosts} from './home.mjs'
import {normalizeStudio} from './archive.mjs'
import {richText} from './assets/rich.mjs'
import {postHeadings,postReferences,parsePostHref,postLinkHref,localPostTarget} from './assets/post-links.mjs'
import {articleConnections} from './assets/link-ui.mjs'
import {articleSummary} from './assets/excerpts.mjs'
import {Marked} from './vendor/marked.mjs'
import {readingTime} from './assets/reading-time.js'
import {icon as i} from './assets/visuals.mjs'
export {articleSummary}

function linkError(code='POST_LINK_INVALID'){
 const message=code==='POST_LINK_PRIVATE'?'공개되지 않은 글로 연결됩니다. 링크를 지우거나 대상 글을 먼저 공개해 주세요.':
  code==='POST_LINK_SECTION'?'연결한 소제목이 없습니다. 소제목을 다시 선택해 주세요.':'글 링크를 확인해 주세요. 목록에서 연결할 글을 다시 선택하세요.'
 throw Object.assign(Error(message),{code,forEditor:true})
}
export function postIdentity(p){
 if(p.postId!=null){
  if(!/^w[a-f0-9]{24}$/.test(p.postId))linkError()
  return p.postId
 }
 if(!p.slug&&!p.key)linkError()
 return 'w'+createHash('sha256').update('qxxiit-post-v1:'+(p.slug||p.key)).digest('hex').slice(0,24)
}
// Approved reading paths for the imported notes and the dice demo. Bind by original identity,
// so a later occupant of a retired URL cannot inherit the old article's links.
// The editor may override either side independently, including explicit null.
const archivePaths=[[47,56],[55,57,'dice-game',58,59],[45,50],[39,46,49,62]].map(path=>path.map(key=>
 typeof key==='number'?{id:postIdentity({slug:'tistory-'+key}),originalId:key}:{id:postIdentity({slug:key})}
))
export function archiveReading(p){
 const id=postIdentity(p)
 for(const path of archivePaths){
  const i=path.findIndex(node=>node.id===id&&(!node.originalId||node.originalId===p.originalId))
  if(i<0)continue
  const reading={}
  if(i>0)reading.readBefore={id:path[i-1].id,heading:''}
  if(i+1<path.length)reading.readNext={id:path[i+1].id,heading:''}
  return reading
 }
 return {}
}
export const slugOk=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(s)&&!['index','notes','research','playground','studio','about','editor','locked','passwords','cv','404'].includes(s)
function parsePost(slug,bytes){
 if(!slugOk(slug))throw Error('잘못된 주소')
 const [,meta,body]=/^---\r?\n(.*?)\r?\n---\r?\n([\s\S]*)$/.exec(bytes.toString('utf8'))
 return {...JSON.parse(meta),body,slug,url:slug+'.html'}
}
export function readPost(slug){return parsePost(slug,readSource(slug))}
export function published(){
 const files=fs.readdirSync('posts',{withFileTypes:true}).filter(f=>!f.name.startsWith('.'))
 if(!files.length)return []
 const key=readSourceKey()
 return files.map(file=>{
  const slug=file.name.match(/^([a-z0-9-]+)\.md\.enc$/)?.[1]
  if(!file.isFile()||!slugOk(slug))throw Error('공개 원고 폴더에는 암호화한 .md.enc 파일만 둘 수 있어요.')
  return parsePost(slug,readSource(slug,key))
 })
}
const link=(url,inner,cls='')=>`<a class="${cls}" href="${e(url)}" ${/^https:/.test(url)?'target="_blank" rel="noopener noreferrer"':''}>${inner}</a>`
const more=(url,title='전체 보기')=>link(url,title+i('arrow',16),'more')
const img=(p,alt='')=>`<img src="assets/${e(p)}" alt="${e(alt)}">`
function socials(profiles,cv=false){
 const links=[['github','GitHub'],['youtube','YouTube'],['instagram','Instagram'],['art','Art']]
  .filter(([key])=>profiles[key]).map(([key,label])=>link(profiles[key],i(key==='art'?'pen':key,18)+label))
 if(cv)links.push('<a class="cvGo" href="cv.html">CV ↗</a>')
 return links.length?'<div class="socials">'+links.join('')+'</div>':''
}
const nav=['Home','Notes','Research','Playground','Studio','About']
const base='https://qxxiit.github.io/'
const englishPage=name=>['index','about','cv','playground','research','studio'].includes(name)
const descriptions={
 index:'컴퓨터과학 노트와 연구 프로젝트, 피아노와 그림을 한곳에 기록합니다.',
 notes:'과목과 주제별로 컴퓨터과학 강의 노트, 실험과 일상의 기록을 찾아보세요.',
 research:'생성 모델의 일반화와 리듬 게임 채보 생성을 탐구하는 프로젝트.',
 playground:'직접 값을 바꿔 보는 머신러닝과 알고리즘 노트.',
 studio:'밴드와 피아노 악보, qxxiit의 피아노 커버와 @qxxiit1의 그림.',
 cv:'문정현의 학력과 프로젝트, 인터랙티브 노트.',
 about:'컴퓨터과학을 공부하고 피아노를 치고 그림을 그리는 문정현의 소개.',
 locked:'비밀번호로 잠긴 글을 여세요.'
}
const searchText=body=>body.replace(/^ {0,3}\[[^\]\n]+\]:[ \t]*\S+.*$/gm,' ').replace(/!\[[^\]]*\]\([^)]+\)/g,' ').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/data:image\/[^)\s]+/gi,' ').replace(/^[#> |*-]+/gm,'').replace(/\s+/g,' ').normalize('NFC').trim()
const indexedBody=p=>p.format==='rich'?richText(p.body):p.format==='text'?plainSearchText(p.body):searchText(markdownWidgetText(p.body))
const lexer=new Marked({gfm:true})
const socialImage='<meta property="og:image" content="'+base+'assets/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="qxxiit">'
function metadata(name,title,post,description){
 const url=base+(name==='index'?'':name+'.html')
 const desc=e(post?(post.summary||[[post.tag,post.subject].filter(Boolean).join(' · '),post.title].filter(Boolean).join(' — ')):description||descriptions[name]||title)
 const noIndex=['locked','404'].includes(name)
 const label=e((post?.tag?post.tag+' · ':'')+title+' · qxxiit')
 return socialImage+'<title>'+label+'</title><meta name="description" content="'+desc+'"><link rel="alternate" type="application/rss+xml" title="qxxiit RSS" href="feed.xml">'+(noIndex?'<meta name="robots" content="noindex,nofollow">':
 '<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'"><meta property="og:site_name" content="qxxiit"><meta property="og:locale" content="'+(englishPage(name)?'en_US':'ko_KR')+'"><meta property="og:title" content="'+label+'"><meta property="og:description" content="'+desc+'"><meta property="og:type" content="'+(post?'article':'website')+'">'+(post?'<meta property="article:published_time" content="'+e(post.date)+'">'+(post.keywords||[]).map(k=>'<meta property="article:tag" content="'+e(k)+'">').join(''):''))
}
const head=(title,active,local,name='locked',post,description)=>`<!doctype html><html lang="${englishPage(name)?'en':'ko'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${metadata(name,title,post,description)}<link rel="icon" href="assets/mark.svg"><link rel="stylesheet" href="vendor/katex.min.css"><link rel="stylesheet" href="assets/main.css"><script src="assets/theme.js"></script></head><body>
<a class="skip" href="#content" lang="en">Skip to content</a><header lang="en"><div class="wrap flex"><a class="logo" href="index.html">${img('mark.svg')}qxxiit</a>
<nav aria-label="Primary navigation" id="primaryNav">${nav.map((n,j)=>link((j?n.toLowerCase():'index')+'.html',n,n===active?'active':'')).join('')}</nav>
<div class="actions"><button aria-label="Search" id="find">${i('search',20)}<kbd>/</kbd></button><button aria-label="Change theme" id="theme">${i('moon',20)}${i('sun',20)}</button>${local?link('editor.html',i('pen',15)+'글쓰기','write'):''}<button aria-label="Menu" id="menu" aria-controls="primaryNav" aria-expanded="false">${i('menu')}</button></div></div></header><main class="wrap" id="content" tabindex="-1">`
const foot=`</main><footer class="wrap flex" lang="en"><span>© 2026 qxxiit</span><a href="locked.html">Locked</a><a href="#">Back to top ↑</a></footer>
<dialog id="finder" lang="en" aria-label="Search the site"><div class="flex">${i('search')}<input type="search" aria-label="Search query" aria-controls="results" placeholder="Search notes, projects and music" autofocus><button aria-label="Close">${i('close')}</button></div><p id="matches" role="status"></p><div id="results"></div><div class="findKeys"><span>↑ ↓ Move</span><span>↵ Open</span><span>esc Close</span></div></dialog><script src="catalog.js"></script><script src="app.js" data-search="search.js"></script></body></html>`
const row=p=>link(p.url,`<div class="meta">${p.tag?'<span>'+e(p.tag)+'</span>':''}${p.tag&&p.subject?' <em>·</em> ':''}${e(p.subject)}</div><div class="rowtitle">${e(p.title)}${p.url.startsWith('https:')?i('out',14):''}</div><time>${e(p.date.replaceAll('-','.'))}</time>`,'row')
const card=p=>link(p.url,`${p.img?img(p.img):''}<div><small>${e(p.tag)}</small><h3>${e(p.title)} ${i('out',15)}</h3><p>${e(p.summary)}</p></div>`,'project')
const section=(name,url)=>`<div class="section flex"><h2>${e(name)}</h2>${url?more(url,'View all'):''}</div>`
const intro=(title,sub)=>'<div class="intro"><h1>'+e(title)+'</h1>'+(sub?'<p>'+e(sub)+'</p>':'')+'</div>'
const pageCopy=p=>p.body?'<article class="prose pageCopy">'+render(p.body).html+'</article>':''
const heading=p=>p.heading?'<h2 class="collectionTitle">'+e(p.heading)+'</h2>':''
// Match the old display label as well as its slug so a subsequent author
// rename always wins. Neither the source document nor its RSS title changes.
const archiveLabels=new Map([
 ['tistory-73',['Final Exam Note (Lec8-16)','Artificial Intelligence · Final exam notes, lectures 8–16']],
 ['tistory-72',['Final Exam Note','Signal Processing · Final exam notes']],
 ['tistory-32',['Final Exam Note (Lec.6-9)','Automata and Formal Languages · Final exam notes, lectures 6–9']],
 ['tistory-31',['Final Exam Note (Lec.12-17)','Discrete Mathematics · Final exam notes, lectures 12–17']],
 ['tistory-30',['Final Exam Note (Lec.8-12, Ex.5-7)','Software Construction · Final exam notes, lectures 8–12 and exercises 5–7']],
 ['tistory-24',['Exam Note (Lec1-Lec21, hw01-hw04)','Applied Linear Algebra · Exam notes, lectures 1–21 and homework 1–4']],
 ['tistory-39',['9/20 SMP','Bits, integers and base conversion']],
 ['tistory-46',['9/29 SMP','Floating-point representation and precision']],
 ['tistory-49',['10/6 SMP','From C to x86 assembly']],
 ['tistory-62',['10/13 SMP','Condition codes and control flow']],
 ['tistory-38',['블로그 스킨 가이드','티스토리 Book Club 스킨 가이드']],
 ['tistory-1',['First Post','First post on Tistory']]
])
function displayPost(p){
 const pair=archiveLabels.get(p.slug)
 return pair&&p.title===pair[0]?{...p,title:pair[1],aliases:[...(p.aliases||[]),p.title]}:p
}
// Use only explicit reading links. Hidden articles break the sequence.
export function readingGuides(notes,view){
 const visible=new Map(notes.map(p=>[p.slug,p])),links=new Map(),targets=new Set()
 for(const p of notes){
  const dest=view(p.slug).readNextSlug
  if(dest!==p.slug&&visible.has(dest)){links.set(p.slug,dest);targets.add(dest)}
 }
 const sequences=[]
 for(const [start] of links){
  if(targets.has(start))continue
  const seen=new Set(),chain=[]
  for(let key=start;key&&!seen.has(key);key=links.get(key)){seen.add(key);chain.push(visible.get(key))}
  sequences.push(chain)
 }
 if(!sequences.length)return ''
 const group=chain=>{
  const [head]=chain
  const title=[head.tag,head.title].filter(Boolean).join(' · ')
  return '<details><summary><span>'+e(title)+'</span><small>'+chain.length+'편</small></summary><ol>'+chain.map(p=>'<li><a href="'+e(p.url)+'">'+e(p.title)+'</a></li>').join('')+'</ol></details>'
 }
 return '<section class="studyGuides" aria-label="추천 학습 순서"><h2>추천 학습 순서</h2><div>'+sequences.sort((a,b)=>b.length-a.length).map(group).join('')+'</div></section>'
}
function archiveNote(p){
 if(!/^tistory-\d+$/.test(p.slug))return ''
 const why=p.slug==='tistory-38'?'아래 설치 방법은 당시 티스토리 Book Club 스킨을 기준으로 합니다.':
  p.slug==='tistory-1'?'티스토리 블로그를 시작하며 쓴 첫 글입니다.':'티스토리에서 옮긴 글입니다.'
 return '<p class="archiveNote"><span data-nosnippet>'+why+'</span></p>'
}
// Keep the source, editor and full-text search intact. Snippet exclusions
// apply to the published HTML only, including the TeX in MathML annotations.
const noteIntros=new Set(['tistory-26','tistory-72','tistory-73'])
// Descriptions of the published scans. Never overwrite an author's own alt
// text, a replacement attachment, or a post that reused an imported slug.
const scanDescriptions={
 24:[
  '응용선형대수 필기. LU 분해와 rank-nullity 정리에서 출발해 열공간, 영공간, 정사영의 관계를 정리했다.',
  '직교사영과 최소제곱법으로 선형 회귀를 구하고 행렬식, 여인수 전개, Cayley–Hamilton 정리와 고유값으로 이어지는 필기.',
  '스펙트럼 분해와 대각화, 최소다항식의 관계. 아래쪽에는 복소수와 오일러 공식, 행렬 지수함수를 정리했다.',
  '에르미트 내적과 정규행렬의 유니터리 대각화에서 특잇값 분해(SVD)를 구하는 절차와 양의 준정부호 조건으로 이어진다.',
  '양의 정부호와 준정부호 행렬의 고유값 조건, 코시 부등식과 선도 주소행렬식 판별법을 적은 필기.'
 ],
 26:['해가 지는 하늘 아래로 보이는 캠퍼스 건물과 불이 켜진 가로등.'],
 28:[
  'Java 제네릭 와일드카드에서 물음표는 미지의 타입, extends는 상한, super는 하한을 지정한다.',
  'Box 제네릭 타입의 상속 관계. Integer와 Number를 담는 상자에서 extends와 super의 화살표가 서로 다른 방향으로 이어진다.'
 ],
 30:[
  '객체 지향 계약 필기. 사전조건과 사후조건, 표현 불변식과 추상화 함수를 예제로 설명한다.',
  '서브타입과 Java 제네릭의 와일드카드, PECS 원칙과 컴파일 오류 예시.',
  '객체 설계 원칙. 단일 책임, 개방 폐쇄, 의존성 역전과 인터페이스 분리를 다룬다.',
  '함수형 인터페이스와 Java Stream의 파이프라인, 필터와 매핑을 거쳐 결과를 얻는 흐름도.',
  '클라이언트의 요구를 코드로 표현하고 메서드 호출과 별칭을 추론하는 Client Reasoning 필기.',
  '연습 5. 객체 구조를 트리로 그려 표현 불변식과 추상화 함수, equals의 동작을 설명한다.',
  'JUnit 테스트 작성 예시. 객체의 초기 상태를 준비한 뒤 호출 결과와 예상값을 비교한다.',
  '연습 6. Observer 패턴과 MVC에서 셀의 값이 바뀔 때 등록된 관찰자와 화면에 통지되는 과정.',
  '연습 7. 리스트 원소로 다중집합을 만드는 반복문의 불변식과 종료 조건을 검증한다.',
  '가변 다중집합의 add와 remove가 표현 불변식과 사후조건을 보존하는 과정.',
  'uniqueList가 각 원소를 한 번씩만 담는지 반복문 불변식과 종료 시점의 조건으로 확인한다.',
  '불변 다중집합의 add와 remove가 원본을 유지하고 복사한 리스트로 새 객체를 반환하는 코드.',
  'count가 리스트를 순회해 특정 값의 등장 횟수를 구하는 과정과 반복문 종료 증명.'
 ],
 31:[
  '그래프 이론. 그래프 종류와 차수, 부분 그래프와 이분 그래프를 예시로 비교한다.',
  '인접 행렬과 인접 리스트, 그래프 연결성, 경로, 오일러 회로와 해밀턴 회로 정리.',
  '수학적 귀납법과 강한 귀납법의 기초 단계와 귀납 단계를 예제 증명과 함께 정리했다.',
  '재귀적 정의와 구조적 귀납법, 재귀 알고리즘과 병합 정렬의 흐름을 정리했다.',
  '경우의 수 세기. 비둘기집 원리, 순열과 조합, 이항정리를 차례로 다룬다.',
  '확률의 기본 개념과 조건부 확률, 독립 사건, 베이즈 정리와 기댓값을 적은 필기.',
  '관계의 성질과 동치관계, 부분 순서, 관계의 합성과 폐포를 정리한 필기.',
  '모델 적합. 벡터 미분을 이용해 직선을 적합하고 최소제곱법(OLS)과 총최소제곱법(TLS)을 비교한다.',
  '이상치에 민감한 제곱 오차를 보완하는 강건한 손실함수와 RANSAC의 가설 생성 및 검증 과정.',
  '이진 분류와 퍼셉트론의 구조. 계단 함수, 시그모이드, ReLU를 비교하고 경사하강법으로 가중치를 구한다.',
  '연쇄법칙을 적용해 오차를 역전파하는 계산 그래프와 기본 경사하강법의 의사 코드.'
 ],
 32:[
  '푸시다운 오토마타(PDA)의 스택과 전이, 순간 기술, 입력을 받아들이는 조건을 정리했다.',
  '문맥 자유 문법(CFG)과 푸시다운 오토마타 사이를 양방향으로 변환하는 구성법.',
  '문맥 자유 문법의 정규형, 문맥 자유 언어의 펌핑 보조정리와 CYK 알고리즘 필기.',
  '문맥 자유 언어의 닫힘 성질. 정규 언어와의 교집합 및 역준동형에 대한 구성을 그림으로 설명한다.',
  '튜링 기계의 테이프, 헤드와 전이 함수, 언어의 수용과 정지 조건에 관한 필기.',
  '튜링 기계의 상태 전이 예제와 비결정적 튜링 기계를 결정적 기계로 모사하는 방법.',
  '결정 가능성과 언어들의 포함 관계. 재귀 언어와 재귀 열거 언어가 어떻게 구분되는지 정리했다.',
  '튜링 기계의 인코딩과 언어를 열거하는 방법에 관한 필기.',
  '대각선 논법과 보편 튜링 기계, 결정 불가능성과 라이스 정리의 관계를 설명한 필기.'
 ],
 39:['4비트 정수 해석. 0000부터 0111까지는 부호 유무에 관계없이 같고, 1000부터 1111까지는 두 해석의 차이가 16이다.'],
 46:[
  '이진 소수점 왼쪽의 각 비트는 1, 2, 4 순으로, 오른쪽은 1/2, 1/4 순으로 가중치가 변한다.',
  '부동소수점 수직선. 0 가까이에 비정규수가 있고 양쪽으로 정규수와 무한대가 이어진다.',
  '8비트 부동소수점 예시. 가장 작은 양의 비정규수는 1/512이고 가장 큰 유한 양수는 240이다.'
 ],
 49:[
  'CPU의 프로그램 카운터와 레지스터, 조건 코드가 메모리와 주소·명령·데이터를 주고받는 구조.',
  'C 소스가 컴파일러와 어셈블러를 거쳐 목적 파일이 되고 링커가 정적 라이브러리와 결합해 실행 파일을 만든다.',
  'x86-64의 정수 레지스터와 하위 32비트 이름을 나란히 표시한 표. 스택 포인터는 rsp다.',
  'movq의 즉시값, 레지스터, 메모리 피연산자 조합. 한 명령으로 메모리 사이의 직접 복사는 할 수 없다.',
  '두 메모리 위치의 값 0x232와 0x873을 레지스터를 거쳐 교환하는 과정을 명령별로 추적한 표.'
 ],
 56:[
  'S에서 G까지 A와 D를 거쳐 가는 경로. 각 간선 위에 원래 비용, 아래에 휴리스틱으로 조정한 비용을 표시했다.',
  '맨해튼 거리 휴리스틱을 쓴 격자 탐색. 벽이 없으면 UCS 30칸과 A* 7칸, 벽이 있으면 각각 33칸과 28칸을 탐색한다.',
  '일관성이 깨진 예. A에서 C로 가는 조정 비용이 −2라서 C를 먼저 확정하면 최적 비용 5 대신 비용 6인 경로를 고른다.'
 ],
 59:['주사위 게임에서 에피소드가 늘어날 때 Monte Carlo, SARSA, Q-learning의 추정값과 기준값 11.67 및 12를 비교한 그래프.'],
 62:[
  'x86-64 레지스터 배치. rsp는 스택 맨 위, rip는 명령 위치를 가리키며 CF, ZF, SF, OF가 조건을 기록한다.',
  '뺄셈과 비교 명령을 수행한 뒤 레지스터 값과 네 조건 플래그가 변하는 순서를 나타낸 표.',
  'switch의 case 값으로 점프 테이블을 인덱싱하고 대응하는 코드 블록으로 이동하는 과정.',
  'C switch 문에서 여러 case가 같은 분기 주소를 공유하거나 다음 블록으로 이어지는 점프 테이블 예시.'
 ],
 72:[
  '푸리에 급수와 푸리에 변환을 비교하고 임펄스열로 연속 신호를 샘플링하는 과정과 샘플링 정리를 정리했다.',
  '샘플링 주파수에 따라 스펙트럼 복사본이 분리되거나 겹치는 aliasing 그림과 보간, STFT 필기.',
  '라플라스 변환의 정의와 역변환, 수렴 영역(ROC)이 신호의 시간 방향에 따라 달라지는 조건.',
  '역라플라스 변환과 시간 이동 등 변환의 성질, 전달 함수와 선형 시불변 시스템에 관한 필기.',
  '라플라스 변환표 아래에 모 웨이블릿의 이동과 스케일 변화, 역웨이블릿 변환과 허용 조건, 합성곱 표현을 정리했다.'
 ]
}
function describeScan(post,html){
 const id=post.originalId,descriptions=scanDescriptions[id]
 if(!Array.isArray(descriptions)||postIdentity(post)!==postIdentity({slug:'tistory-'+id}))return html
 return html.replace(/<img loading="lazy" alt="그림 (\d+)" src="\.\/media\/p(\d+)-(\d+)\.webp"/g,(match,n,file,index)=>{
  const text=descriptions[n-1]
  if(!text||+file!==id||index!==n.padStart(2,'0'))return match
  return match.replace('alt="그림 '+n+'"','alt="'+e(text)+'"')
 })
}
const courseFigures={
 55:[
  'quit은 10을 받고 종료한다. stay는 4를 받고 주사위가 1이나 2이면 종료하고, 3부터 6이면 계속한다.',
  '항상 stay를 선택하면 보상이 4일 확률은 33.3%, 8은 22.2%, 12는 14.8%다. 전체 기댓값은 12다.',
  'Volcano crossing에서 한 경로의 누적 보상은 −50.4이고 같은 정책의 기댓값은 3.7이다.',
  '4씩 네 번 받을 때 할인율이 1, 0.5, 0이면 현재 가치는 각각 16, 7.5, 4다.',
  '항상 stay를 택하는 정책을 0부터 평가하면 두 번째 값은 6.67, 열 번째 값은 11.79로 12에 가까워진다.',
  '가치 반복의 첫 갱신에서는 quit의 10이 더 크고, 두 번째부터는 stay가 더 크다. 최적 가치는 12다.'
 ],
 58:[
  '에이전트가 환경에 행동을 보내면 환경이 보상과 새 상태를 돌려준다. 첫 관찰에서는 S1에서 A를 골라 3을 받고 S1로 돌아온다.',
  '할인율이 1일 때 S1에서 A를 고른 첫 번째, 세 번째, 네 번째 시점부터 받은 보상의 합은 각각 15, 12, 7이다. B를 고른 두 번째 시점을 제외하면 평균은 34/3 ≈ 11.33이다.',
  'ε-greedy는 확률 1−ε로 추정 Q가 가장 큰 행동을 고르고, 확률 ε로 모든 행동 중 하나를 균등하게 뽑는다. 행동이 4개이고 최댓값이 하나면 ε = 0.2에서 선택 확률은 85%, 5%, 5%, 5%다.',
  '5행 6열에서 동쪽으로 한 칸 이동하면 5행 7열이다. 서쪽 행동, 동쪽 행동, 현재 5행, 현재 6열의 지시 변수는 순서대로 0, 1, 1, 1이다.',
  '탐색에서는 내 행동이 다음 상태를 정한다. MDP와 RL에서는 환경이 확률에 따라 결과를 정하고, 두 사람의 게임에서는 상대가 다음 수를 고른다.'
 ],
 60:[
  'A, B, C의 두 수를 같은 확률로 뽑으면 각 상자의 평균은 0, 2, 5이고 최솟값은 −50, 1, −5다. 항상 A를 고르고 상대가 무작위로 뽑으면 기댓값은 0이다. Expectimax는 C로 5, Minimax는 B로 1을 얻는다.',
  '동전 뒷면이면 상자를 유지하고 앞면이면 A에서 C, B에서 A, C에서 B로 바꾼다. 상대가 작은 수를 고를 때 기댓값은 각각 −27.5, −24.5, −2로 C가 가장 크다.',
  '두 사람이 모두 무작위로 고르면 기댓값은 7/3 ≈ 2.3이다. 열 판의 결과 1, 3, 50, 50, 50, −50, −50, 50, 15, −5의 합은 114로 표본평균은 11.4다.',
  '왼쪽 MIN이 3과 5 중 3을 골라 루트의 하한이 3이 된다. 오른쪽 MIN에서 2를 보면 상한이 2가 되어 10은 생략한다. 루트는 왼쪽의 3을 고른다.',
  'MAX의 하한 6, MIN의 상한 8, MAX의 하한 3, MIN의 상한 5를 차례로 만난다. α는 6으로 유지되고 β는 8에서 5로 줄어 β ≤ α가 되므로 마지막 MIN의 남은 자식을 생략한다.',
  '탐색 순서를 바꿔 왼쪽 MIN에서 2와 10을 보면 하한은 2다. 오른쪽에서 3을 봐도 가지치기할 수 없어 5까지 확인한다. 루트는 오른쪽의 3을 고른다.'
 ]
}
function publicProse(post,html){
 const {slug,originalId}=post
 html=html.replaceAll('<span class="katex">','<span class="katex" data-nosnippet>')
 if(noteIntros.has(slug)){
  const end=html.indexOf('<hr>')
  if(end>0&&end<1200&&!html.slice(0,end).includes('<h'))html='<div data-nosnippet>'+html.slice(0,end)+'</div>'+html.slice(end)
 }
 // Match the imported note and the original image/caption pair. Keep later
 // author edits intact, including when the post moves to another URL.
 const figures=courseFigures[originalId]
 if(figures&&postIdentity(post)===postIdentity({slug:'tistory-'+originalId})){
  html=html.replace(/<p><img loading="lazy" alt="그림 (\d+)" src="\.\/media\/p(\d+)-0\1\.webp"><\/p>\s*<p><em>출처: CSED342 강의자료 \(Hwanjo Yu\)<\/em><\/p>/g,
   (pair,n,id)=>+id!==originalId||!figures[n-1]?pair:pair.replace('alt="그림 '+n+'"','alt="'+e(figures[n-1])+'"')
    .replace('출처: CSED342 강의자료 (Hwanjo Yu)','개념 참고 · CSED342 강의자료 (Hwanjo Yu) · 본문 예시로 새로 그린 도식'))
 }
 return html
}
// Only public, explicitly dated CV entries belong on this timeline. Respect
// partial dates instead of guessing a month or day. Undated items stay in CV.
function cvMoments(cv){
 const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
 const events=[]
 for(const line of cv.split('\n')){
  const m=/^\*\*(.+?)\*\* · (.+?)\s*$/.exec(line)
  if(!m)continue
  const parts=m[2].split(' · ')
  const date=/^(?:([A-Z][a-z]{2}) )?(\d{4})(?:–present)?$/.exec(parts.pop())
  if(!date||date[1]&&!months.includes(date[1]))continue
  const [,month,year]=date
  const title=m[1].replace(/^\[([^\]]+)\]\([^)]+\)$/,'$1')
  const key=year+(month?'-'+String(months.indexOf(month)+1).padStart(2,'0'):'')
  const url=/^\[[^\]]+\]\((https:\/\/[^()\s]+)\)$/.exec(m[1])?.[1]||'cv.html'
  events.push({date:key,title,url,detail:parts.join(' · ')||'Project',label:month||year})
 }
 return events
}
function aboutPage(p,items,profiles,cv){
 const dates=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
 // pagePosts has already applied the author's order and exclusions.
 const fixed=new Set(p.order)
 const events=items.map(post=>({pinned:fixed.has(post.slug),date:post.date,title:post.title,url:post.url,detail:post.subject||post.tag,
  label:dates.format(new Date(post.date+'T12:00:00Z'))}))
 if(p.showPosts)events.push(...cvMoments(cv))
 events.sort((a,b)=>a.pinned||b.pinned ? Number(!!b.pinned)-Number(!!a.pinned) : b.date.localeCompare(a.date))
 const history=events.map(({date,label,title,url,detail})=>{
  const year=date.length>4?'<span> '+e(date.slice(0,4))+'</span>':''
  const stamp='<time datetime="'+e(date)+'">'+e(label)+year+'</time>'
  const caption='<span class="moment"><strong>'+e(title)+'</strong>'+(detail?'<small>'+e(detail)+'</small>':'')+'</span>'
  return '<li>'+link(url,stamp+caption+i(url.startsWith('https:')?'out':'arrow',16))+'</li>'
 }).join('')
 const group=events.length?'<section class="aboutArchive" id="archive"><div>'+heading(p)+'</div><ol class="timeline" aria-label="Timeline">'+history+'</ol></section>':''
 return '<div class="aboutProfile"><div class="aboutIdentity">'+intro(p.title,p.intro)+
  '<h2>'+e(p.name)+'</h2>'+(p.byline?'<p>'+e(p.byline)+'</p>':'')+
  '<a class="aboutCV" href="cv.html">Curriculum vitae '+i('arrow',17)+'</a></div>'+
  '<div class="aboutStory">'+pageCopy(p)+socials(profiles)+'</div></div>'+group
}
// The two defaults use the same starting distribution and recurrence as the labs.
function experimentCard(p){
 let art=''
 if(p.slug==='denoising'){
  // The posterior mean is 20% of the way from −1 to +1 when P(left) = .8.
  art='<path d="M20 31H180" stroke="var(--muted)"/><circle cx="20" cy="31" r="5"/><circle cx="180" cy="31" r="5"/><circle cx="52" cy="31" r="6" fill="var(--red)"/>'+
   '<path d="M20 60H148" stroke="#467c91" stroke-width="8"/><path d="M148 60H180" stroke="#b88744" stroke-width="8"/>'
 }else if(p.slug==='dice-game'){
  let v=0
  const points=Array.from({length:11},(_,t)=>{
   if(t)v=Math.max(10,4+2*v/3)
   return (20+t*16)+','+(74-4.6*v).toFixed(1)
  })
  art='<path d="M20 28H180" stroke="var(--muted)" stroke-dasharray="3 4"/><polyline fill="none" stroke="var(--red)" stroke-width="2" points="'+points.join(' ')+'"/>'+
   points.map(pair=>{const [x,y]=pair.split(',');return '<circle cx="'+x+'" cy="'+y+'" r="2.6" fill="var(--red)"/>'}).join('')
 }
 const text='<small>'+e(p.tag)+'</small><h2>'+e(p.title)+' →</h2><p>'+e(p.summary)+'</p>'
 if(!art)return link(p.url,text,'experiment')
 const graphic='<svg class="labThumb" viewBox="0 0 200 92" fill="currentColor" aria-hidden="true" focusable="false">'+art+'</svg>'
 return link(p.url,graphic+'<div>'+text+'</div>','experiment labCard')
}
function projectGrid(list){
 return list.length?'<div class="projects">'+list.map(card).join('')+'</div>':''
}

// Keep full thumbnails out of HTML, catalog and JS. The editor retains
// its original data URLs and publishes only the current gallery assets.
const studioFile=/^studio-[a-f0-9]{64}\.(?:webp|jpg|png)$/
function buildGallery(config){
 const files=new Map()
 function materialize(item){
  if(!item.img.startsWith('data:'))return item
  if(!files.has(item.img)){
   const [prefix,data]=item.img.split(',')
   const bytes=Buffer.from(data,'base64')
   const ext=prefix.split(/[\/;]/)[1].replace('jpeg','jpg')
   const name='studio-'+createHash('sha256').update(bytes).digest('hex')+'.'+ext
   fs.mkdirSync('dist/media',{recursive:true})
   fs.writeFileSync('dist/media/'+name,bytes)
   files.set(item.img,name)
  }
  return {...item,img:files.get(item.img)}
 }
 // A standalone illustration links to the published copy everywhere, including
 // the home carousel and search. Never store this generated path in the draft.
 const art=config.art.map(materialize).map(a=>a.url?a:{...a,url:studioSrc(a.img)})
 return {...config,art,music:config.music.map(materialize)}
}
const studioSrc=file=>(studioFile.test(file)?'media/':'assets/')+file
const countLabel=n=>String(n).padStart(2,'0')
function hero(home,studio){
 const items=studio.art.filter(a=>a.img)
 const active=studio.art[home.cover]
 const index=Math.max(0,items.indexOf(active))
 const art=items[index],music=studio.music.find(m=>m.img)
 const score=music?`<a class="score" href="${e(music.url)}" target="_blank" rel="noopener noreferrer" aria-label="Listen to ${e(music.title)}"><img src="${e(studioSrc(music.img))}" alt="${e(music.title)}"></a>`:''
 const card=art?`<a class="print" data-index="${index}" href="${e(art.url)}" target="_blank" rel="noopener noreferrer" title="${e(art.title)}"><img src="${e(studioSrc(art.img))}" alt="${e(art.title)}"><span aria-hidden="true">${e(art.title)}</span></a>`:''
 const slides=items.map(a=>({src:studioSrc(a.img),title:a.title,url:a.url}))
 const change=items.length<2?'':`<div class="changer" data-slides="${e(JSON.stringify(slides))}" role="group" aria-label="Artwork"><button aria-label="Previous artwork">←</button><output>${countLabel(index+1)} / ${countLabel(items.length)}</output><button aria-label="Next artwork">→</button><span class="studioSR" aria-live="polite"></span></div>`
 const collage=!art&&!music?'':`<div class="collage${art&&music?'':' solo'}">${score}${card}
<svg class="doodles" viewBox="0 0 460 334" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<path d="M91 78l-3-29 27-10 5 27m-31-11 26-10"/><g fill="currentColor"><ellipse cx="85" cy="79" rx="7" ry="4" transform="rotate(-23 85 79)"/><ellipse cx="114" cy="67" rx="7" ry="4" transform="rotate(-23 114 67)"/></g>
<path stroke="var(--red)" d="M382 51q0 18 15 20-17 3-19 20-2-17-15-20 16-2 19-20m23 37v14m-7-7h14M53 256q17-13 53-8t14-10q-10-4-3 3t31 1m-9-6 10 6-9 9"/>
<path d="M152 30l7 11m-18-1 10 6m15-21v11M365 249q13-2 18-11m-11 21 17-4"/></svg>
${change}</div>`
 return `<div class="hero${collage?'':' noGallery'}"><div class="bio">${home.motto?'<div class="eyebrow"><b></b> '+e(home.motto)+'</div>':''}<h1>${e(home.homepage.headline)}<span>.</span></h1>
<div class="name">${e(home.pages.about.name)}${home.pages.about.byline?'<span>'+e(home.pages.about.byline)+'</span>':''}</div>
<p>${e(home.bio)}</p>${socials(home.homepage,true)}</div>
${collage}</div>`
}
const scoreKinds={band:'밴드',piano:'피아노',keyboard:'키보드'}
// Shared links from search use the MuseScore ID so reordering the list
// does not change a score's fragment. Never put a share token in a fragment.
function scoreId(item,index,list){
 const id=item.url.match(/^https:\/\/(?:www\.)?musescore\.com\/[^?#]*\/scores\/(\d+)/)?.[1]
 if(!id)return 'score-row-'+(index+1)
 const collision=list.slice(0,index).some(x=>x.url.split('/scores/')[1]?.split(/[/?#]/)[0]===id)
 return 'score-'+id+(collision?'-'+(index+1):'')
}
const studioImage=({img:file,title})=>file
 ?'<img loading="lazy" decoding="async" src="'+e(studioSrc(file))+'" alt="'+e(title)+'">'
 :''
// Feed both search interfaces from the same public titles and artists.
// No score URLs or share tokens are copied into these search terms.
const previousArtTitles=new Map([
 ['빛을 안고','빛을 안은 인물'],['바이올렛','보라색 머리의 인물'],['핑크 포니테일','분홍색 포니테일']
])
const songNames=new Map([
 ['恋愛裁判',['연애재판','연애 재판','renai saiban','renai trial','love trial']],
 ['Connect',['コネクト','커넥트','konekuto']],
 ['ロミオとシンデレラ',['로미오와 신데렐라','romeo and cinderella','romio to shinderera']],
 ['それがあなたの幸せとしても',['그것이 당신의 행복이라 할지라도','그것이 당신의 행복이라 해도','sore ga anata no shiawase to shitemo']],
 ['地球最後の告白を',['지구 최후의 고백을','chikyuu saigo no kokuhaku wo','chikyuu saigo no kokuhaku o']],
 ['花降らし',['꽃내림','꽃을 내리다','hanafurashi','hana furashi']],
 ['時ノ雨、最終戦争',['시간의 비 최종전쟁','시간의 비 최종 전쟁','toki no ame saishuu sensou']],
 ['ハルカ',['하루카','haruka']],
 ['たぶん',['아마도','타분','tabun','probably']],
 ['『知らぬがイム』',['모르는 게 약','시라누가 이무','shiranu ga imu','shiranuga imu']],
 ['굿바이 선언',['グッバイ宣言','goodbye declaration','goodbye sengen','good bye sengen']],
 ['IRIS OUT',['아이리스 아웃','アイリスアウト']],
 ['LEMON MELON COOKIE',['레몬 멜론 쿠키','レモンメロンクッキー']]
])
const artistNames=new Map([
 ['初音ミク',['하츠네 미쿠','hatsune miku']],['YOASOBI',['요아소비','ヨアソビ']],
 ['Kenshi Yonezu',['요네즈 켄시','米津玄師','yonezu kenshi']],['ClariS',['클라리스','クラリス']],
 ['Roselia',['로젤리아','ロゼリア']],['n-buna',['나부나','ナブナ']],['Orangestar',['오렌지스타','오렌지 스타']],
 ['Chinozo',['치노조','チノゾー']],['doriko',['도리코']],['kemu',['케무']],['40mP',['40미터P']]
])
function studioAliases(title,artist=''){
 const names=[...(songNames.get(title)||[])]
 for(const [artistName,others] of artistNames)if(artist.includes(artistName))names.push(...others)
 return names
}
function studioCatalog(studio){
 // Keep image bytes and score share suffixes out of the site-wide search index.
 return [
  ...studio.art.map(({title,url})=>({title,url,...(previousArtTitles.has(title)?{aliases:[previousArtTitles.get(title)]}:{}),tag:studio.artHeading||'Illustration',subject:'Studio 그림 Illustration'})),
  ...studio.music.map(({title,artist,url})=>({title,artist,url,aliases:studioAliases(title,artist),tag:'Piano cover',subject:'Studio 피아노 커버 '+(studio.musicHeading||'')})),
  ...studio.scores.map((item,index)=>({title:item.title,artist:item.artist,aliases:studioAliases(item.title,item.artist),url:'studio.html#'+scoreId(item,index,studio.scores),
   tag:'악보 · '+scoreKinds[item.kind],subject:'Studio MuseScore '+(studio.scoreHeading||'')+' '+item.kind+(item.wip?' WIP 작업 중':'')}))
 ]
}
// Keep the original Notes, RSS and article titles. Index the alternate labels
// on their existing public records, never as extra posts in the calendar.
export function searchCatalog(entries,home,studio){
 const {playground,research}=home.pages
 const notes=entries.map(({body,...p})=>{
  if(p.slug==='tistory-33')p.hasScoreArchive=true
  const caption=playground.captions[p.slug]
  if(caption?.title&&caption.title!==p.title)p.aliases=[caption.title,...(p.aliases||[])]
  if(p.slug==='denoising'&&caption?.title){
   const prior='Why does a denoiser predict a point in between?'
   if(prior!==caption.title)(p.aliases??=[]).push(prior)
  }
  if(caption?.summary&&caption.summary!==p.summary)p.altSummary=caption.summary
  p.minutes=readingTime(p.format==='rich'?richText(body):body)
  return p
 })
 const projects=[...research.projects,...playground.projects].map(card=>({...card}))
 function alias(card,title){
  if(title!==card.title&&!card.aliases?.includes(title))(card.aliases??=[]).push(title)
 }
 const diffusion=projects.find(card=>card.url===base+'where-diffusion-generalizes/')
 if(diffusion)alias(diffusion,'Where Diffusion Generalizes?')
 // The CV names projects with a leading bold link. The result for a project
 // without a card points to the public CV, not a raw Markdown destination.
 for(const block of lexer.lexer(home.cv)){
  const lead=block.tokens?.[0],link=lead?.tokens?.[0]
  if(block.type!=='paragraph'||lead?.type!=='strong'||link?.type!=='link'||!link.text)continue
  const card=projects.find(item=>item.url===link.href)
  if(card)alias(card,link.text)
  else projects.push({title:link.text,tag:'CV',url:'cv.html'})
 }
 return [...notes,...projects,...studioCatalog(studio)]
}
function studioStrip(studio){
 const local=item=>item.img
 const covers=studio.music.filter(local),images=studio.art.filter(local)
 const items=[...images.slice(0,covers.length?2:3),...covers].slice(0,3)
 return items.length?'<div class="strip">'+items.map(a=>link(a.url,studioImage(a))).join('')+'</div>':''
}
function studioTitle(title,id,source,label){
 return '<div class="section flex"><h2 id="'+id+'">'+e(title)+'</h2>'+(source?link(source,label+' '+i('out',14),'studioSource'):'')+'</div>'
}
function scoresSection(studio,post){
 const {scores}=studio
 if(!scores.length)return ''
 const chips=[['','전체'],...Object.entries(scoreKinds),['wip','작업 중']].map(([kind,name])=>{
  const count=scores.filter(x=>!kind||(kind==='wip'?x.wip:x.kind===kind)).length
  return count?'<button type="button" aria-pressed="'+!kind+'" data-kind="'+kind+'">'+name+'<span>'+count+'</span></button>':''
 }).join('')
 const rows=scores.map((p,index)=>{
  const kind=scoreKinds[p.kind]
  const play=p.video?link(p.video,i('play',15)+'<span>연주</span><span class="studioSR">'+e(p.title)+'</span>','scorePlay'):''
  const number='<span class="scoreIndex" aria-hidden="true">'+String(index+1).padStart(2,'0')+'</span>'
  const byline=p.artist?'<span class="scoreBy">'+e(p.artist)+'</span>':''
  const tags='<span class="scoreMarks"><span>'+kind+'</span>'+(p.wip?'<span class="scoreWIP">작업 중</span>':'')+'</span>'
  const main=number+'<span class="scoreName"><strong>'+e(p.title)+'</strong>'+byline+'</span>'+tags+i('out',16)
  return '<li id="'+scoreId(p,index,scores)+'" data-kind="'+p.kind+'" data-wip="'+p.wip+'" data-aliases="'+e(studioAliases(p.title,p.artist).join(' '))+'">'+link(p.url,main,'scoreOpen')+play+'</li>'
 }).join('')
 const original=post?link(post.url,'악보 링크 원문 '+i('arrow',15),'studioOriginal'):''
 return '<section id="scores" aria-labelledby="scoreHeading">'+studioTitle(studio.scoreHeading||'Sheet music','scoreHeading',studio.musescore,'MuseScore')+
  '<div id="scoreFilters" hidden><label class="scoreSearch">'+i('search',17)+'<input id="scoreQuery" type="search" placeholder="곡명, 아티스트 검색" aria-label="악보 검색" aria-controls="scoreList"><output id="scoreCount" aria-live="polite"></output></label>'+
  '<div class="scoreTypes" role="group" aria-label="악보 분류">'+chips+'</div></div>'+
  '<ol id="scoreList">'+rows+'</ol><div id="scoreEmpty" hidden>일치하는 악보가 없어요. <button type="button">전체 보기</button></div>'+original+'</section>'
}
function coversSection(studio,profiles){
 if(!studio.music.length)return ''
 const rows=studio.music.map(p=>{
  const score=studio.scores.find(s=>s.video===p.url)
  const frame=p.img?'<span class="coverFrame">'+studioImage(p)+'<span class="coverPlay">'+i('play',18)+'</span></span>':''
  const title='<span class="coverName"><strong>'+e(p.title)+'</strong>'+i('out',15)+(p.time?'<time>'+e(p.time)+'</time>':'')+'</span>'
  const sheet=score?link(score.url,'악보 '+i('out',13),'sheetLink'):''
  return '<div class="studioCover">'+link(p.url,frame+title,'coverLink')+'<div class="flex"><p>'+e(p.artist)+'</p>'+sheet+'</div></div>'
 }).join('')
 return '<section id="piano" aria-labelledby="pianoHeading">'+studioTitle(studio.musicHeading||'Piano covers','pianoHeading',profiles.youtube,'YouTube')+
  '<div class="studioCovers">'+rows+'</div></section>'
}
function artSection(studio,profiles){
 if(!studio.art.length)return ''
 const cards=studio.art.map(p=>link(p.url,studioImage(p)+'<span>'+e(p.title)+' '+i('out',14)+'</span>','artwork')).join('')
 return '<section id="illustration" aria-labelledby="artHeading">'+studioTitle(studio.artHeading||'Illustration','artHeading',profiles.art,'Instagram')+
  '<div class="studioArt">'+cards+'</div></section>'
}
function studioPage(studio,posts,settings,journal,profiles){
 const original=settings.showPosts&&!settings.hidden.includes('tistory-33')&&posts.find(p=>p.slug==='tistory-33')

 const {scores,music,art}=studio
 const tabs=[['scores','악보',scores],['piano','연주',music],['illustration','그림',art],['studioNotes','기록',journal]]
  .filter(([, ,items])=>items.length).map(([id,name,items])=>link('#'+id,name+' <span>'+items.length+'</span>')).join('')
 const links=tabs?'<div class="studioJumps" role="navigation" aria-label="Studio 바로가기">'+tabs+'</div>':''
 const top='<div class="studioIntro"><div class="intro"><h1>'+e(settings.title)+'</h1>'+(studio.intro?'<p>'+e(studio.intro)+'</p>':'')+'</div>'+links+'</div>'
 const media=coversSection(studio,profiles)+artSection(studio,profiles)
 const notes=journal.length?'<section id="studioNotes" aria-labelledby="studioPosts">'+studioTitle(settings.heading||settings.title,'studioPosts')+journal.map(row).join('')+'</section>':''
 const list=scoresSection(studio,original)
 const empty=studio.musescore&&!scores.length?link(studio.musescore,'MuseScore '+i('out',15),'studioSource'):''
 return top+pageCopy(settings)+empty+'<div class="studioLayout'+(list&&media?'':' single')+'">'+list+(media?'<div class="studioMedia">'+media+'</div>':'')+'</div>'+notes
}


// Only inspect public image bytes already present for this build. No image
// decoders, requests to external URLs, or changes to the source are needed.
function rasterSize(b){
 if(!b||b.length<10)return
 const type=b.toString('ascii',0,4)
 if(type==='RIFF'&&b.toString('ascii',8,12)==='WEBP'){
  const chunk=b.toString('ascii',12,16)
  if(chunk==='VP8X'&&b.length>=30)return [1+b.readUIntLE(24,3),1+b.readUIntLE(27,3)]
  if(chunk==='VP8L'&&b.length>=25&&b[20]===0x2f){
   const bits=b.readUInt32LE(21)
   return [1+(bits&0x3fff),1+((bits>>>14)&0x3fff)]
  }
  if(chunk==='VP8 '&&b.length>=30&&b.readUIntBE(23,3)===0x9d012a)return [b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff]
 }
 if(b.length>=24&&b.readUInt32BE(0)===0x89504e47&&b.toString('ascii',12,16)==='IHDR')return [b.readUInt32BE(16),b.readUInt32BE(20)]
 if(type==='GIF8')return [b.readUInt16LE(6),b.readUInt16LE(8)]
 if(b.readUInt16BE(0)===0xffd8){
  // JPEG frame headers can follow variable-length EXIF and profile segments.
  for(let i=2;i+9<=b.length&&b[i]===0xff;){
   const marker=b[i+1],size=b.readUInt16BE(i+2)
   if(size<2||marker===0xda||marker===0xd9)break
   if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker))return [b.readUInt16BE(i+7),b.readUInt16BE(i+5)]
   i+=2+size
  }
 }
 if(b.toString('ascii',4,8)==='ftyp'&&/^avi[fs]$/.test(b.toString('ascii',8,12))){
  const i=b.indexOf('ispe',12)
  if(i>=0&&i+16<=b.length)return [b.readUInt32BE(i+8),b.readUInt32BE(i+12)]
 }
}
function localPhoto(name){
 const file='dist/'+name
 if(!fs.lstatSync(file,{throwIfNoEntry:false})?.isFile())return
 const header=Buffer.alloc(30),fd=fs.openSync(file,'r')
 try{return header.subarray(0,fs.readSync(fd,header))}finally{fs.closeSync(fd)}
}
export function reserveImageSizes(html,readPhoto){
 // All three public manuscript renderers emit this escaped tag prefix.
 // Leave author sizing styles, unknown images and non-public URLs untouched.
 return html.replace(/<img loading="lazy" alt="[^"]*" src="([^"]+)"/g,(tag,src)=>{
  let bytes
  if(/^\.?\/media\/p\d+-\d+\.webp$/.test(src))bytes=readPhoto(src.replace(/^\.?\//,''))
  else if(/^data:image\/(?:png|jpeg|gif|webp|avif);base64,/.test(src))bytes=Buffer.from(src.slice(src.indexOf(',')+1),'base64')
  const [w,h]=rasterSize(bytes)||[]
  return w>0&&h>0&&w<=65535&&h<=65535?tag+' width="'+w+'" height="'+h+'"':tag
 })
}

// Build the graph exclusively from the public snapshot. No lookups of drafts,
// vault entries or editor indexes, including when reporting a missing target.
export function publicGraph(posts){
 const byId=new Map(),bySlug=new Map()
 for(const p of posts){
  if(p.secret||p.draft||p.visibility&&p.visibility!=='public')linkError('POST_LINK_PRIVATE')
  const id=postIdentity(p)
  if(byId.has(id)||bySlug.has(p.slug))linkError()
  const view=render(p.body,false,p.format)
  const row={p,view,title:displayPost(p).title,headings:postHeadings(p,view),incoming:new Set()}
  byId.set(id,row);bySlug.set(p.slug,row)
 }
 function target(ref){
  if(typeof ref.id!=='string'||ref.heading!=null&&typeof ref.heading!=='string'||!parsePostHref(postLinkHref(ref)))linkError()
  const to=byId.get(ref.id)
  if(!to)linkError('POST_LINK_PRIVATE')
  const section=ref.heading&&to.headings.find(h=>h.id===ref.heading)
  if(ref.heading&&!section)linkError('POST_LINK_SECTION')
  return {to,section}
 }
 const label=({to,section})=>[to.title,section?.text].filter(Boolean).join(' › ')
 const card=({to,section})=>({title:to.title,url:to.p.url+(section?'#'+section.anchor:''),summary:to.entry.summary,headingTitle:section?.text})
 const token=/\[\[(w[a-f0-9]{24})(?:#(s[1-9]\d{0,5}))?\]\]/g
 const reserved=/#qx-|\bw[a-f0-9]{24}\b|\[\[/i
 const invalidText=text=>reserved.test(text)||/(?:^|[\s(/])(?:locked\.html[?#]|sealed\/|\.private\/|protected-index\.json)/i.test(text)
 function replaceRich(body,describe){
  const doc=JSON.parse(body)
  function visit(node){
   if(typeof node==='string')return
   if(node.tag==='a'&&node.href?.startsWith('#qx-')){
    const ref=parsePostHref(node.href)
    if(!ref)linkError()
    node.children=[describe(target(ref))]
   }else node.children?.forEach(visit)
  }
  doc.children.forEach(visit)
  return JSON.stringify(doc)
 }
 // Compute current, public section names before following any incoming edge.
 // A link inside a section name contributes only the post title to the
 // destination label. That also bounds cycles between two headings.
 for(const {p,headings} of byId.values()){
  if(!headings.length)continue
  if(p.format==='rich'&&p.body.includes('#qx-')){
   const {toc}=render(replaceRich(p.body,d=>d.to.title),false,'rich')
   for(const h of headings)h.text=toc.find(t=>t.id===h.anchor)?.text||''
  }else if(p.format!=='rich'){
   for(const h of headings)h.text=h.text.replace(token,(_,id,heading)=>target({id,heading}).to.title)
  }
 }
 for(const row of byId.values()){
  const {p,view}=row
  for(const ref of postReferences({...archiveReading(p),...p},view)){
   const dest=target(ref)
   if(dest.to!==row)dest.to.incoming.add(row)
   if(ref.kind!=='inline'){
    if(dest.to===row)linkError()
    row[ref.kind]=dest
   }
  }
  // Only public, current labels are used for metadata, search and the TOC.
  // A stale rich-text child can still contain a title from an old draft.
  let body=p.body
  if(p.format==='rich'&&body.includes('#qx-')){
   body=replaceRich(body,label)
   row.view=render(body,false,'rich')
  }else if(p.format!=='rich'&&p.format!=='text'){
   const describe=(_,id,heading)=>label(target({id,heading}))
   body=body.replace(token,describe).replace(/\[[^\]\n]*\]\((#qx-[^)]*)\)/g,(_,href)=>{
    const ref=parsePostHref(href)
    if(!ref)linkError()
    return label(target(ref))
   })
   for(const item of view.toc)item.text=item.text.replace(token,describe)
  }
  // Newly added editor fields must opt in to the public catalog.
  const entry={body}
  for(const key of ['slug','url','title','date','created','format','tag','subject','summary','keywords','series','part','showToc','showHits','aliases','originalId']){
   if(Object.hasOwn(p,key))entry[key]=p[key]
  }
  entry.summary=articleSummary(entry)
  const {body:ignored,...meta}=entry
  if(invalidText(JSON.stringify(meta)))linkError()
  const text=indexedBody(entry)
  if(/#qx-|\bw[a-f0-9]{24}\b/i.test(text))linkError()
  for(const [,url] of text.matchAll(/(?:^|[\s(<])((?:https?:\/\/[^\s/]+\/|\.?\/)[a-z0-9-]+\.html)(?=[\s/?#)>]|$)/gi)){
   const dest=localPostTarget(url)
   if(dest&&!bySlug.has(dest.slug))linkError('POST_LINK_PRIVATE')
  }
  row.entry=entry
 }
 for(const row of byId.values()){
  const {view}=row
  for(const [,url] of view.html.matchAll(/<img\b[^>]*? src="([^"]+)"/g)){
   const dest=localPostTarget(url)
   if(dest&&!bySlug.has(dest.slug))linkError('POST_LINK_PRIVATE')
  }
  view.html=view.html.replace(/<a\b[^>]*? href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g,(original,encoded,inner)=>{
   const href=encoded.replaceAll('&amp;','&')
   const ref=parsePostHref(href),direct=localPostTarget(href)
   if(!ref&&!direct)return original
   let dest
   if(ref)dest=target(ref)
   else{
    const to=bySlug.get(direct.slug)
    if(!to)linkError('POST_LINK_PRIVATE')
    if(row!==to)to.incoming.add(row)
    dest={to,section:to.headings.find(h=>h.anchor===direct.heading)}
   }
   const preview=card(dest),title=label(dest)
   return '<a class="post-link" href="'+(ref?e(preview.url):encoded)+'" data-preview-title="'+e(title)+'" data-preview-summary="'+e(preview.summary)+'">'+(ref?e(title):inner)+'</a>'
  })
  // Do not interpret literal [[examples]] inside code as unfinished links.
  if(invalidText(view.html.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g,''))||
     /#qx-|\bw[a-f0-9]{24}\b/i.test(view.html)||view.toc.some(h=>invalidText(h.text)))linkError()
 }
 for(const row of byId.values()){
  // Keep all links for validation, but don't duplicate the same article
  // directly below a reciprocal reading path.
  const adjacent=new Set([row.before?.to,row.next?.to])
  row.view.html=describeScan(row.p,publicProse(row.p,row.view.html))
  row.view.readNextSlug=row.next?.to.p.slug
  row.view.connections=articleConnections({
   before:row.before&&card(row.before),next:row.next&&card(row.next),
   backlinks:[...row.incoming].filter(to=>!adjacent.has(to)).map(to=>card({to}))
  })
 }
 return {entries:[...bySlug.values()].map(row=>row.entry),view:slug=>bySlug.get(slug).view}
}

export function build(local=false,sources,readPhoto=localPhoto){
 // The Mac publisher supplies the authenticated remote snapshot in memory.
 // Read and verify every source before replacing a previous build.
 const posts=sources?Array.from(sources,([slug,bytes])=>parsePost(slug,bytes)):published()
 posts.sort((a,b)=>(b.created||b.date).localeCompare(a.created||a.date))
 const {entries,view}=publicGraph(posts)
 fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist')
 fs.cpSync('assets','dist/assets',{recursive:true})
 fs.appendFileSync('dist/assets/main.css','\n'+fs.readFileSync('assets/experience.css','utf8'))
 for(const f of ['experience.css','reader.js','reading-time.js','lightbox.js'])fs.rmSync('dist/assets/'+f)
 for(const f of ['main.js','visuals.mjs','excerpts.mjs','post-links.mjs','link-ui.mjs'])fs.rmSync('dist/assets/'+f)
 fs.cpSync('vendor','dist/vendor',{recursive:true})
 fs.copyFileSync('render.mjs','dist/render.mjs')
 if(fs.existsSync('../media'))fs.cpSync('../media','dist/media',{recursive:true,filter:path=>!studioFile.test(path.split('/').pop())})
 if(fs.existsSync('../sealed')){
  fs.mkdirSync('dist/sealed')
  for(const entry of fs.readdirSync('../sealed',{withFileTypes:true})){
   if(!entry.isFile()||!/^(owner|[ps](?:\d{2}|[a-f0-9]{24})|n[a-f0-9]{24})\.bin$/.test(entry.name))throw Error('배포용 폴더에 허용되지 않은 파일이 있습니다.')
   fs.copyFileSync('../sealed/'+entry.name,'dist/sealed/'+entry.name)
  }
 }
 if(posts.some(p=>p.slug==='csed232-lecture-8')){
 const path='dist/CSE/2026-05-09-CSED232-Principles-of-Software-Construction'
 fs.mkdirSync(path,{recursive:true})
 fs.writeFileSync(path+'/index.html','<!doctype html><meta charset="utf-8"><title>Lecture 8</title>'+socialImage+'<meta http-equiv="refresh" content="0; url=../../csed232-lecture-8.html"><a href="../../csed232-lecture-8.html">Lecture 8. Object Oriented Contracts</a>')
 }
 const ids=fs.existsSync('dist/sealed')?fs.readdirSync('dist/sealed').filter(f=>/^(owner|[ps](?:\d{2}|[a-f0-9]{24})|n[a-f0-9]{24})\.bin$/.test(f)).map(f=>f.slice(0,-4)).sort():[]
 fs.writeFileSync('dist/protected-index.json',JSON.stringify(ids))
 const listed=entries.map(displayPost)
 const home=loadHome()
 const studio=buildGallery(home.studio||normalizeStudio())
 const pin=listed.find(p=>p.slug===home.pin)
 const pages=home.pages
 const research=pages.research.projects
 const group=key=>pagePosts(key,home,listed)
 const notes=group('notes')
 const labs=group('playground')
 const studies=group('research')
 const desc={index:home.bio,about:pages.about.name+' · '+home.bio,cv:pages.about.name+' · '+pages.about.affiliation,studio:studio.intro}
 for(const key of ['research','notes','playground'])desc[key]=pages[key].intro
 const pageIntro=p=>intro(p.title,p.intro)+pageCopy(p)

 const write=(f,s)=>fs.writeFileSync('dist/'+f,s)
 const js=file=>fs.readFileSync('assets/'+file+'.js','utf8').replace(/^import .*$/gm,'').replace('export function','function')
 const demoJS=fs.readFileSync('assets/demo.mjs','utf8').replace(/^export /gm,'')
 write('app.js','(()=>{'+demoJS+'\n'+js('labs')+'\n'+js('reading-time')+'\n'+js('main')+'\n'+js('reader')+'\n'+js('lightbox')+'})();')
 // A page view only needs metadata. Request the full text on the first search.
 write('catalog.js','window.catalog='+JSON.stringify(searchCatalog(listed,home,studio))+';')
 write('search.js','window.qxText='+JSON.stringify(Object.fromEntries(entries.map(p=>{
  const plain=indexedBody(p)
  const images=Array.from(view(p.slug).html.matchAll(/<img\b[^>]*? alt="([^"]+)"/g),m=>m[1])
  const entities={'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}
  const descriptions=[...new Set(images.map(label=>label.replace(/&(?:amp|lt|gt|quot|#39);/g,m=>entities[m])))]
   .filter(label=>!plain.includes(label)).join(' ')
  return [p.slug,descriptions?plain+' '+descriptions:plain]
 })))+';')
 write('feed.xml',rss(entries))
 // Hash the final bytes including concatenated CSS and generated search data.
 const revisions=new Map()
 const versioned=html=>html.replace(/\b(src|href|data-search)="([\w./-]+\.(?:m?js|css)|assets\/mark\.svg)"/g,
  (_,attribute,file)=>{
   if(!revisions.has(file))revisions.set(file,createHash('sha256').update(fs.readFileSync('dist/'+file)).digest('hex').slice(0,12))
   return attribute+'="'+file+'?v='+revisions.get(file)+'"'
  })
 const urls=[]
 function page(name,title,body,active=title,post){
  if(!post){
   for(const [,url] of body.matchAll(/<(?:a|img)\b[^>]*? (?:href|src)="([^"]+)"/g)){
    const dest=localPostTarget(url)
    if(dest&&!posts.some(p=>p.slug===dest.slug))linkError('POST_LINK_PRIVATE')
   }
   if(/#qx-|\bw[a-f0-9]{24}\b|locked\.html[?#]/i.test(body))linkError()
  }
  urls.push(base+(name==='index'?'':name+'.html'))
  let top=head(title,active,local,name,post,desc[name]),bottom=foot
  top=versioned(top);bottom=versioned(bottom)
  write(name+'.html',top+reserveImageSizes(body,file=>readPhoto(file,name))+bottom)
 }
 page('cv','CV',cvPage(home),'About')
 const prefs=home.homepage
 const work=prefs.showWork&&research.length?section(prefs.workTitle,'research.html')+research.slice(0,prefs.workLimit).map(card).join(''):''
 const strip=prefs.showStudio?studioStrip(studio):''
 const extras=work+(strip?section(prefs.studioTitle,'studio.html')+strip:'')
 const recent=p=>row({...p,title:pages.playground.captions?.[p.slug]?.title||p.title})
 page('index','Home',hero(home,studio)+
  '<div class="columns'+(extras?'':' singleColumn')+'"><section class="recentPosts">'+section(prefs.recentTitle,'notes.html')+
  (pin?'<div class="pinned"><small>Pinned</small>'+recent(pin)+'</div>':'')+
  listed.filter(p=>p!==pin).slice(0,home.limit).map(recent).join('')+'</section>'+
  (extras?'<section>'+extras+'</section>':'')+'</div>'+(home.activity?activityBlock(entries,prefs.activityTitle):''))
 write('locked.html',versioned(head('Locked','Locked',local).replace('<head>',`<head><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'">`)+fs.readFileSync('locked-fragment.html','utf8').replace(/<a id="manage".*?<\/a>/,local?'$&':'<span id="manage" hidden></span>')+foot))
 page('notes',pages.notes.title,pageIntro(pages.notes)+'<div id="notesCollection"'+(pages.notes.showPosts?'':' hidden')+'>'+heading(pages.notes)+readingGuides(notes,view)+`<div class="flex filters"><input type="search" placeholder="제목, 본문, 과목 검색" aria-label="노트 검색"><select aria-label="과목"><option value="">모든 과목</option>${[...new Set(notes.map(p=>p.tag).filter(tag=>tag?.trim()))].sort().map(x=>'<option>'+e(x)+'</option>').join('')}</select><select id="order" aria-label="정렬"><option value="recent">최신순</option><option value="old">오래된순</option><option value="short">짧은 글부터</option></select><button id="favorites" aria-pressed="false" title="이 브라우저에 저장한 공개 글">책갈피</button><output aria-live="polite"></output></div><div class="topics" aria-label="주제별 보기"></div><section id="entries" data-ordered="${pages.notes.order.length>0}">${notes.map(row).join('')}</section></div>`,'Notes')
 page('research',pages.research.title,intro(pages.research.title,pages.research.intro)+projectGrid(research)+pageCopy(pages.research)+
  (studies.length?heading(pages.research)+studies.map(row).join(''):''),'Research')
 page('playground',pages.playground.title,pageIntro(pages.playground)+projectGrid(pages.playground.projects)+
  (labs.length?heading(pages.playground)+labs.map(experimentCard).join(''):''),'Playground')
 page('studio',pages.studio.title,studioPage(studio,posts,pages.studio,group('studio'),prefs),'Studio')
 page('about',pages.about.title,aboutPage(pages.about,group('about'),prefs,home.cv),'About')
 for(const p of listed){
 const {html,toc,connections}=view(p.slug)
 page(p.slug,p.title,`<div class="reading"><article${p.showHits===false?' data-hits="off"':''}>${more('notes.html','Notes')}<h1>${e(p.title)}</h1><div class="meta">${p.tag?e(p.tag)+' · ':''}${e(p.date)} ${local?link('editor.html?slug='+p.slug,'수정'):''}</div>${archiveNote(p)}<div class="prose">${html}</div>${connections}</article><aside${p.showToc===false?' hidden':''}><small>CONTENTS</small>${toc.filter(x=>p.format==='rich'||x.depth<=3).map(x=>link('#'+x.id,e(x.text))).join('')}</aside></div>`,nav.includes(p.subject)?p.subject:'Notes',p)
 }
 write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(url=>'<url><loc>'+e(url)+'</loc></url>').join('\n')+'\n</urlset>\n')
 write('robots.txt','User-agent: *\nAllow: /\nSitemap: '+base+'sitemap.xml\n')
 const missing=head('페이지를 찾을 수 없어요','',false,'404').replace('<head>','<head><base href="/">')
 write('404.html',versioned(missing+intro('404','주소가 바뀌었거나 아직 발행되지 않은 글이에요.')+'<div class="missing">'+more('notes.html','전체 글에서 찾기')+more('index.html','홈으로 돌아가기')+'</div>'+foot))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)build()
