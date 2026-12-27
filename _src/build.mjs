import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {esc as e,render,plainSearchText} from './render.mjs'
import {loadHome,cvPage,activityBlock,rss} from './home.mjs'
import {research,art,music} from './archive.mjs'
import {richText} from './assets/rich.mjs'
import {readingTime} from './assets/reading-time.js'
import {icon as i} from './assets/visuals.mjs'
export const slugOk=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(s)&&!['index','notes','research','playground','studio','about','editor','locked','passwords','cv','404'].includes(s)
export function readPost(slug){
 if(!slugOk(slug))throw Error('잘못된 주소')
 const [,meta,body]=/^---\r?\n(.*?)\r?\n---\r?\n([\s\S]*)$/.exec(fs.readFileSync('posts/'+slug+'.md','utf8'))
 return {...JSON.parse(meta),body,slug,url:slug+'.html'}
}
export const published=()=>fs.readdirSync('posts').filter(f=>f.endsWith('.md')).map(f=>readPost(f.slice(0,-3)))
const link=(url,inner,cls='')=>`<a class="${cls}" href="${e(url)}" ${/^https:/.test(url)?'target="_blank" rel="noopener noreferrer"':''}>${inner}</a>`
const more=(url,title='전체 보기')=>link(url,title+i('arrow',16),'more')
const img=(p,alt='')=>`<img src="assets/${e(p)}" alt="${e(alt)}">`
const networks=[['github','GitHub','https://github.com/qxxiit'],['youtube','YouTube','https://www.youtube.com/@qxxiit'],['instagram','Instagram','https://www.instagram.com/qxxiit/'],['pen','Art','https://www.instagram.com/qxxiit1/']]
const socials='<div class="socials">'+networks.map(([id,label,url])=>link(url,i(id,18)+label)).join('')+'</div>'
const nav=['Home','Notes','Research','Playground','Studio','About','Locked']
const base='https://qxxiit.github.io/'
const descriptions={
 index:'컴퓨터과학 노트와 연구 프로젝트, 피아노와 그림을 한곳에 기록합니다.',
 notes:'과목과 주제별로 컴퓨터과학 강의 노트, 실험과 일상의 기록을 찾아보세요.',
 research:'생성 모델의 일반화와 리듬 게임 채보 생성을 탐구하는 프로젝트.',
 playground:'직접 값을 바꿔 보는 머신러닝과 알고리즘 노트.',
 studio:'qxxiit의 피아노 커버와 @qxxiit1의 일러스트.',
 cv:'문정현의 학력과 프로젝트, 인터랙티브 노트.',
 about:'컴퓨터과학을 공부하고 피아노를 치고 그림을 그리는 문정현의 소개.',
 locked:'비밀번호로 잠긴 글을 여세요.'
}
const searchText=body=>body.replace(/!\[[^\]]*\]\([^)]+\)/g,' ').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/data:image\/[^)\s]+/gi,' ').replace(/^[#> |*-]+/gm,'').replace(/\s+/g,' ').normalize('NFC').trim()
function metadata(name,title,post){
 const url=base+(name==='index'?'':name+'.html')
 const desc=e(post?(post.summary||post.tag+' · '+post.subject+' — '+post.title):descriptions[name]||title)
 const noIndex=['locked','404'].includes(name)
 const label=e((post?post.tag+' · ':'')+title+' · qxxiit')
 return '<title>'+label+'</title><meta name="description" content="'+desc+'"><link rel="alternate" type="application/rss+xml" title="qxxiit RSS" href="feed.xml">'+(noIndex?'<meta name="robots" content="noindex,nofollow">':
 '<link rel="canonical" href="'+url+'"><meta property="og:url" content="'+url+'"><meta property="og:site_name" content="qxxiit"><meta property="og:locale" content="ko_KR"><meta property="og:title" content="'+label+'"><meta property="og:description" content="'+desc+'"><meta property="og:type" content="'+(post?'article':'website')+'">'+(post?'<meta property="article:published_time" content="'+e(post.date)+'">':''))
}
const head=(title,active,local,name='locked',post)=>`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${metadata(name,title,post)}<link rel="icon" href="assets/mark.svg"><link rel="stylesheet" href="vendor/katex.min.css"><link rel="stylesheet" href="assets/main.css"><script src="assets/theme.js"></script></head><body>
<a class="skip" href="#content">본문으로 건너뛰기</a><header><div class="wrap flex"><a class="logo" href="index.html">${img('mark.svg')}qxxiit</a>
<nav aria-label="주 메뉴" id="primaryNav">${nav.map((n,j)=>link((j?n.toLowerCase():'index')+'.html',n,n===active?'active':'')).join('')}</nav>
<div class="actions"><button aria-label="검색" id="find">${i('search',20)}<kbd>/</kbd></button><button aria-label="테마 변경" id="theme">${i('moon',20)}${i('sun',20)}</button>${local?link('editor.html',i('pen',15)+'글쓰기','write'):''}<button aria-label="메뉴" id="menu" aria-controls="primaryNav" aria-expanded="false">${i('menu')}</button></div></div></header><main class="wrap" id="content" tabindex="-1">`
const foot=`</main><footer class="wrap flex"><span>© 2026 qxxiit</span><a href="locked.html">잠긴 글</a><a href="#">맨 위로 ↑</a></footer>
<dialog id="finder" aria-label="블로그 검색"><div class="flex">${i('search')}<input type="search" aria-label="검색어" aria-controls="results" placeholder="제목, 과목, 키워드로 검색" autofocus><button aria-label="닫기">${i('close')}</button></div><p id="matches" role="status"></p><div id="results"></div><div class="findKeys"><span>↑ ↓ 이동</span><span>↵ 열기</span><span>esc 닫기</span></div></dialog><script src="catalog.js"></script><script src="app.js"></script></body></html>`
const row=p=>link(p.url,`<div class="meta"><span>${e(p.tag)}</span> <em>·</em> ${e(p.subject)}</div><div class="rowtitle">${e(p.title)}${p.url.startsWith('https:')?i('out',14):''}</div><time>${e(p.date.replaceAll('-','.'))}</time>`,'row')
const card=p=>link(p.url,`${img(p.img)}<div><small>${e(p.tag)}</small><h3>${e(p.title)} ${i('out',15)}</h3><p>${e(p.summary)}</p></div>`,'project')
const section=(name,url)=>`<div class="section flex"><h2>${name}</h2>${url?more(url):''}</div>`
const intro=(title,sub)=>`<div class="intro"><h1>${title}</h1><p>${sub}</p></div>`
const hero=home=>`<div class="hero"><div class="bio"><div class="eyebrow"><b></b> ${e(home.motto)}</div><h1>qxxiit<span>.</span></h1>
<div class="name">문정현 <span>POSTECH CSE ’25</span></div>
<p>${e(home.bio)}</p>${socials.replace('</div>','<a class="cvGo" href="cv.html">CV ↗</a></div>')}</div>
<div class="collage"><a class="score" href="${e(music[0].url)}" target="_blank" rel="noopener noreferrer" aria-label="last will 피아노 커버 듣기">${img('will.avif','last will 악보')}</a>
<a class="print" data-index="${home.cover}" href="${art[home.cover].url}" target="_blank" rel="noopener">${img(art[home.cover].img,art[home.cover].title)}<span>@qxxiit1</span></a>
<svg class="doodles" viewBox="0 0 460 334" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<path d="M91 78l-3-29 27-10 5 27m-31-11 26-10"/><g fill="currentColor"><ellipse cx="85" cy="79" rx="7" ry="4" transform="rotate(-23 85 79)"/><ellipse cx="114" cy="67" rx="7" ry="4" transform="rotate(-23 114 67)"/></g>
<path stroke="var(--red)" d="M382 51q0 18 15 20-17 3-19 20-2-17-15-20 16-2 19-20m23 37v14m-7-7h14M53 256q17-13 53-8t14-10q-10-4-3 3t31 1m-9-6 10 6-9 9"/>
<path d="M152 30l7 11m-18-1 10 6m15-21v11M365 249q13-2 18-11m-11 21 17-4"/></svg>
<div class="changer"><button aria-label="이전 그림">←</button><output>0${home.cover+1} / 04</output><button aria-label="다음 그림">→</button></div></div></div>`
function gallery(){return `<div class="gallery">${art.map(p=>link(p.url,img(p.img,p.title)+'<span>'+p.title+' '+i('out',15)+'</span>')).join('')}</div>
${section('Piano covers','https://www.youtube.com/@qxxiit')}<div class="covers">${music.map(p=>link(p.url,img(p.img,p.title)+`<div class="flex"><h3>${p.title} ${i('out',16)}</h3><small>${p.time}</small></div><p>${p.artist}</p>`)).join('')}</div>`}
export function build(local=false){
 fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist')
 fs.cpSync('assets','dist/assets',{recursive:true})
 fs.appendFileSync('dist/assets/main.css','\n'+fs.readFileSync('assets/experience.css','utf8'))
 for(const f of ['experience.css','reader.js','reading-time.js','lightbox.js'])fs.rmSync('dist/assets/'+f)
 fs.rmSync('dist/assets/main.js');fs.rmSync('dist/assets/visuals.mjs')
 fs.cpSync('vendor','dist/vendor',{recursive:true})
 fs.copyFileSync('render.mjs','dist/render.mjs')
 if(fs.existsSync('../media'))fs.cpSync('../media','dist/media',{recursive:true})
 if(fs.existsSync('../sealed')){
  fs.mkdirSync('dist/sealed')
  for(const entry of fs.readdirSync('../sealed',{withFileTypes:true})){
   if(!entry.isFile()||!/^(owner|[ps]\d{2}|n[a-f0-9]{24})\.bin$/.test(entry.name))throw Error('배포용 폴더에 허용되지 않은 파일이 있습니다.')
   fs.copyFileSync('../sealed/'+entry.name,'dist/sealed/'+entry.name)
  }
 }
 if(fs.existsSync('posts/csed232-lecture-8.md')){
 const path='dist/CSE/2026-05-09-CSED232-Principles-of-Software-Construction'
 fs.mkdirSync(path,{recursive:true})
 fs.writeFileSync(path+'/index.html','<!doctype html><meta charset="utf-8"><title>Lecture 8</title><meta http-equiv="refresh" content="0; url=../../csed232-lecture-8.html"><a href="../../csed232-lecture-8.html">Lecture 8. Object Oriented Contracts</a>')
 }
 const ids=fs.existsSync('dist/sealed')?fs.readdirSync('dist/sealed').filter(f=>/^(owner|[ps]\d{2}|n[a-f0-9]{24})\.bin$/.test(f)).map(f=>f.slice(0,-4)).sort():[]
 fs.writeFileSync('dist/protected-index.json',JSON.stringify(ids))
 const posts=published().sort((a,b)=>(b.created||b.date).localeCompare(a.created||a.date))
 const entries=posts
 const home=loadHome()
 const pin=entries.find(p=>p.slug===home.pin)
 const labs=posts.filter(p=>p.subject==='Playground')
 const write=(f,s)=>fs.writeFileSync('dist/'+f,s)
 const js=file=>fs.readFileSync('assets/'+file+'.js','utf8').replace(/^import .*$/gm,'').replace('export function','function')
 write('app.js','(()=>{const art='+JSON.stringify(art)+';'+js('labs')+'\n'+js('reading-time')+'\n'+js('main')+'\n'+js('reader')+'\n'+js('lightbox')+'})();')
 const urls=[]
 function page(name,title,body,active=title,post){
  urls.push(base+(name==='index'?'':name+'.html'))
  write(name+'.html',head(title,active,local,name,post)+body+foot)
 }
 // A page view only needs metadata. Request the full text on the first search.
 write('catalog.js','window.catalog='+JSON.stringify([...entries,...research,...art,...music].map(({body,...p})=>body===undefined?p:{...p,minutes:readingTime(p.format==='rich'?richText(body):body)}))+';')
 write('search.js','window.qxText='+JSON.stringify(Object.fromEntries(entries.map(p=>[p.slug,p.format==='rich'?richText(p.body):p.format==='text'?plainSearchText(p.body):searchText(p.body)])))+';')
 write('feed.xml',rss(entries))
 page('cv','CV',cvPage(home),'About')
 page('index','Home',hero(home)+`<div class="columns"><section>${section('Recent posts','notes.html')}${pin?'<div class="pinned"><small>고정 글</small>'+row(pin)+'</div>':''}${entries.filter(p=>p!==pin).slice(0,home.limit).map(row).join('')}</section><section>${section('Selected work','research.html')}${research.map(card).join('')}${section('Studio','studio.html')}<div class="strip">${[art[1],art[2],music[1]].map(p=>link(p.url,img(p.img,p.title))).join('')}</div></section></div>`+(home.activity?activityBlock(entries):''))
 write('locked.html',head('Locked','Locked',local).replace('<head>',`<head><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'">`)+fs.readFileSync('locked-fragment.html','utf8').replace(/<a id="manage".*?<\/a>/,local?'$&':'<span id="manage" hidden></span>')+foot)
 page('notes','Notes',intro('Notes','강의 노트, 실험, 일상의 기록.')+`<div class="flex filters"><input type="search" placeholder="제목, 본문, 과목 검색" aria-label="노트 검색"><select aria-label="과목"><option value="">모든 과목</option>${[...new Set(entries.map(p=>p.tag))].sort().map(x=>'<option>'+e(x)+'</option>').join('')}</select><select id="order" aria-label="정렬"><option value="recent">최신순</option><option value="old">오래된순</option><option value="short">짧은 글부터</option></select><button id="favorites" aria-pressed="false" title="이 브라우저에 저장한 공개 글">책갈피</button><output aria-live="polite"></output></div><div class="topics" aria-label="주제별 보기"></div><section id="entries">${entries.map(row).join('')}</section>`)
 page('research','Research',intro('Research','생성 모델과 음악을 주제로 한 실험과 프로젝트.')+'<div class="projects">'+research.map(card).join('')+'</div>'+posts.filter(p=>p.subject==='Research').map(row).join(''))
 page('playground','Playground',intro('Playground','숫자를 바꿔 가며 수식이 어떻게 작동하는지 확인해 보세요.')+labs.map(p=>link(p.url,'<small>'+e(p.tag)+'</small><h2>'+e(p.title)+' →</h2><p>'+e(p.summary)+'</p>','experiment')).join(''))
 page('studio','Studio',intro('Studio','@qxxiit1의 그림과 @qxxiit의 피아노 커버.')+gallery()+posts.filter(p=>p.subject==='Studio').map(row).join('')+posts.filter(p=>p.tag==='Life'&&p.subject==='Music').map(row).join(''))
 page('about','About',intro('About','문정현  ·  POSTECH CSE ’25  ·  Pohang, Korea')+`<article class="prose"><div class="cvLink"><a href="cv.html">CV · 학력과 프로젝트 ↗</a></div><h2>${e(home.motto)}</h2><p>컴퓨터과학을 공부하며 수식으로 배운 내용을 직접 구현해 봅니다. 최근에는 생성 모델이 학습 데이터를 어떻게 기억하고, 음악을 어떻게 리듬 게임 채보로 바꿀 수 있는지 탐구하고 있습니다.</p><p>공부 밖에서는 좋아하는 곡을 피아노로 연주하고 인물을 그립니다. ${link('studio.html','Studio')}에서 그림과 연주를 모아 볼 수 있습니다.</p>${socials}<h2>Archive</h2>${posts.filter(p=>p.tag==='Life').map(row).join('')}</article>`)
 for(const p of posts){
 const {html,toc}=render(p.body,false,p.format)
 page(p.slug,p.title,`<div class="reading"><article>${more('notes.html','Notes')}<h1>${e(p.title)}</h1><div class="meta">${e(p.tag)} · ${e(p.date)} ${local?link('editor.html?slug='+p.slug,'수정'):''}</div><div class="prose">${html}</div></article><aside><small>CONTENTS</small>${toc.filter(x=>p.format==='rich'||x.depth<=3).map(x=>link('#'+x.id,e(x.text))).join('')}</aside></div>`,nav.includes(p.subject)?p.subject:'Notes',p)
 }
 write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(url=>'<url><loc>'+e(url)+'</loc></url>').join('\n')+'\n</urlset>\n')
 write('robots.txt','User-agent: *\nAllow: /\nSitemap: '+base+'sitemap.xml\n')
 const missing=head('페이지를 찾을 수 없어요','',false,'404').replace('<head>','<head><base href="/">')
 write('404.html',missing+intro('404','주소가 바뀌었거나 아직 발행되지 않은 글이에요.')+'<div class="missing">'+more('notes.html','전체 글에서 찾기')+more('index.html','홈으로 돌아가기')+'</div>'+foot)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)build()
