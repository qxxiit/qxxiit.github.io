import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import {esc as e,render} from './render.mjs'
import {loadHome,cvPage,activityBlock,rss} from './home.mjs'
import {research,art,music} from './archive.mjs'
import {icon as i} from './assets/visuals.mjs'
export const slugOk=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(s)&&!['index','notes','research','playground','studio','about','editor','locked','passwords','cv'].includes(s)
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
const head=(title,active,local)=>`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="문정현의 컴퓨터과학 노트, 연구, 피아노 커버와 그림"><title>${e(title)} · qxxiit</title><link rel="icon" href="assets/mark.svg"><link rel="stylesheet" href="vendor/katex.min.css"><link rel="stylesheet" href="assets/main.css"><script src="assets/theme.js"></script></head><body>
<header><div class="wrap flex"><a class="logo" href="index.html">${img('mark.svg')}qxxiit</a>
<nav>${nav.map((n,j)=>link((j?n.toLowerCase():'index')+'.html',n,n===active?'active':'')).join('')}</nav>
<div class="actions"><button aria-label="검색" id="find">${i('search',20)}<kbd>/</kbd></button><button aria-label="테마 변경" id="theme">${i('moon',20)}${i('sun',20)}</button>${local?link('editor.html',i('pen',15)+'글쓰기','write'):''}<button aria-label="메뉴" id="menu">${i('menu')}</button></div></div></header><main class="wrap">`
const foot=`</main><footer class="wrap flex"><span>© 2026 qxxiit</span><a href="locked.html">잠긴 글</a><a href="#">맨 위로 ↑</a></footer>
<dialog><div class="flex">${i('search')}<input type="search" aria-label="검색어" placeholder="제목, 과목, 키워드로 검색" autofocus><button aria-label="닫기">${i('close')}</button></div><div id="results"></div></dialog><script src="catalog.js"></script><script src="app.js"></script></body></html>`
const row=p=>link(p.url,`<div class="meta"><span>${e(p.tag)}</span> <em>·</em> ${e(p.subject)}</div><div class="rowtitle">${e(p.title)}${p.url.startsWith('https:')?i('out',14):''}</div><time>${e(p.date.replaceAll('-','.'))}</time>`,'row')
const card=p=>link(p.url,`${img(p.img)}<div><small>${e(p.tag)}</small><h3>${e(p.title)} ${i('out',15)}</h3><p>${e(p.summary)}</p></div>`,'project')
const section=(name,url)=>`<div class="section flex"><h2>${name}</h2>${url?more(url):''}</div>`
const intro=(title,sub)=>`<div class="intro"><h1>${title}</h1><p>${sub}</p></div>`
const hero=home=>`<div class="hero"><div class="bio"><div class="eyebrow"><b></b> ${e(home.motto)}</div><h1>qxxiit<span>.</span></h1>
<div class="name">문정현 <span>POSTECH CSE ’25</span></div>
<p>${e(home.bio)}</p>${socials.replace('</div>','<a class="cvGo" href="cv.html">CV ↗</a></div>')}</div>
<div class="collage"><div class="score">${img('will.avif','last will 악보')}</div>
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
 for(const f of ['experience.css','reader.js','reading-time.js'])fs.rmSync('dist/assets/'+f)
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
 write('app.js','(()=>{const art='+JSON.stringify(art)+';'+js('labs')+'\n'+js('reading-time')+'\n'+js('main')+'\n'+js('reader')+'})();')
 function page(name,title,body,active=title){write(name+'.html',head(title,active,local)+body+foot)}
 write('catalog.js','window.catalog='+JSON.stringify([...entries,...research,...art,...music].map(({body,...p})=>({...p,text:body?.replace(/data:image\/[^)]+/g,'')})))+';')
 write('feed.xml',rss(entries))
 page('cv','CV',cvPage(home),'About')
 page('index','Home',hero(home)+(home.activity?activityBlock(entries):'')+`<div class="columns"><section>${section('Recent posts','notes.html')}${pin?'<div class="pinned"><small>고정 글</small>'+row(pin)+'</div>':''}${entries.filter(p=>p!==pin).slice(0,home.limit).map(row).join('')}</section><section>${section('Selected work','research.html')}${research.map(card).join('')}${section('Studio','studio.html')}<div class="strip">${[art[1],art[2],music[1]].map(p=>link(p.url,img(p.img,p.title))).join('')}</div></section></div>`)
 write('locked.html',head('Locked','Locked',local).replace('<head>',`<head><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'">`)+fs.readFileSync('locked-fragment.html','utf8').replace(/<a id="manage".*?<\/a>/,local?'$&':'<span id="manage" hidden></span>')+foot)
 page('notes','Notes',intro('Notes','강의 노트, 실험, 일상의 기록. <a href="locked.html" style="color:var(--red)">잠긴 글 열기 →</a>')+`<div class="flex filters"><input type="search" placeholder="제목, 본문, 과목 검색" aria-label="노트 검색"><select aria-label="과목"><option value="">모든 과목</option>${[...new Set(entries.map(p=>p.tag))].sort().map(x=>'<option>'+e(x)+'</option>').join('')}</select><output></output></div><div class="topics" aria-label="주제별 보기"></div><section id="entries">${entries.map(row).join('')}</section>`)
 page('research','Research',intro('Research','생성 모델과 음악을 주제로 한 실험과 프로젝트.')+'<div class="projects">'+research.map(card).join('')+'</div>'+posts.filter(p=>p.subject==='Research').map(row).join(''))
 page('playground','Playground',intro('Playground','숫자를 바꿔 가며 수식이 어떻게 작동하는지 확인해 보세요.')+labs.map(p=>link(p.url,'<small>'+e(p.tag)+'</small><h2>'+e(p.title)+' →</h2><p>'+e(p.summary)+'</p>','experiment')).join(''))
 page('studio','Studio',intro('Studio','@qxxiit1의 그림과 @qxxiit의 피아노 커버.')+gallery()+posts.filter(p=>p.subject==='Studio').map(row).join('')+posts.filter(p=>p.tag==='Life'&&p.subject==='Music').map(row).join(''))
 page('about','About',intro('About','문정현  ·  POSTECH CSE ’25  ·  Pohang, Korea')+`<article class="prose"><div class="cvLink"><a href="cv.html">CV · 학력과 프로젝트 ↗</a></div><h2>${e(home.motto)}</h2><p>컴퓨터과학을 공부하며 수식으로 배운 내용을 직접 구현해 봅니다. 최근에는 생성 모델이 학습 데이터를 어떻게 기억하고, 음악을 어떻게 리듬 게임 채보로 바꿀 수 있는지 탐구하고 있습니다.</p><p>공부 밖에서는 좋아하는 곡을 피아노로 연주하고 인물을 그립니다. ${link('studio.html','Studio')}에서 그림과 연주를 모아 볼 수 있습니다.</p>${socials}<h2>Archive</h2>${posts.filter(p=>p.tag==='Life').map(row).join('')}</article>`)
 for(const p of posts){
 const {html,toc}=render(p.body)
 page(p.slug,p.title,`<div class="reading"><article>${more('notes.html','Notes')}<h1>${e(p.title)}</h1><div class="meta">${e(p.tag)} · ${e(p.date)} ${local?link('editor.html?slug='+p.slug,'수정'):''}</div><div class="prose">${html}</div></article><aside><small>CONTENTS</small>${toc.filter(x=>x.depth<=3).map(x=>link('#'+x.id,e(x.text))).join('')}</aside></div>`,nav.includes(p.subject)?p.subject:'Notes')
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)build()
