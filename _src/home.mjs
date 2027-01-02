import fs from 'node:fs'
import {render,esc as e} from './render.mjs'
import {normalizeStudio,research} from './archive.mjs'

const defaults={
 about:{title:'About',intro:'Pohang, South Korea',heading:'Archive',subject:'Life',
  name:'Jeonghyeon Moon',byline:'POSTECH CSE ’25',affiliation:'Computer Science and Engineering · POSTECH',
  body:'I study computer science at POSTECH. I write small experiments to see how the equations I learn in class behave in code.\n\nI’m interested in how diffusion models remember training examples and how to turn music into playable rhythm game charts.\n\nOutside of class, I play the piano and draw portraits.'},
 research:{title:'Research',intro:'생성 모델과 음악을 주제로 한 실험과 프로젝트.',subject:'Research',projects:research},
 notes:{title:'Notes',intro:'강의 노트, 실험, 일상의 기록.'},
 playground:{title:'Playground',intro:'Change a parameter and watch the prediction or decision change.',subject:'Playground'},
 studio:{title:'Studio',heading:'Studio notes',subject:'Studio'}
}
function invalid(label){throw Error('페이지 · '+label+' 항목을 확인하세요.')}
function field(value,label,limit,required=false){
 if(typeof value!=='string'||value.length>limit||/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(value)||(required&&!value.trim()))invalid(label)
 return value.trim()
}
function webLink(value,label,optional=false){
 const url=field(value,label,2048,!optional)
 if(!url)return ''
 let parsed
 try{parsed=new URL(url)}catch{invalid(label)}
 if(!/^https:\/\/[^/]/i.test(url)||/[\s\\<>"']/.test(url)||parsed.username||parsed.password)invalid(label)
 return url.replace(/^https:/i,'https:')
}
function links(items,label){
 if(!Array.isArray(items)||items.length>50)invalid(label)
 return items.map((card,n)=>{
  const key=label+' '+(n+1)
  if(!card||typeof card!=='object')invalid(key)
  const url=webLink(card.url,key+' 링크')
  const img=card.img??''
  if(!['','diffusion.svg','rhythm.svg'].includes(img))invalid(key+' 표지')
  return {title:field(card.title,key+' 제목',160,true),tag:field(card.tag??'',key+' 분류',80),
   url,summary:field(card.summary??'',key+' 설명',500),img}
 })
}
function slugs(items,label){
 if(!Array.isArray(items)||items.length>10000||items.some(x=>typeof x!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(x)))invalid(label)
 return [...new Set(items)]
}
function notesGuides(source){
 if(source==null)return null
 const label='추천 학습 순서'
 if(!Array.isArray(source)||source.length>100)invalid(label)
 return source.map(item=>{
  if(!item||typeof item!=='object'||Array.isArray(item))invalid(label)
  const posts=slugs(item.posts,label)
  if(posts.length!==item.posts.length)invalid(label)
  return {title:field(item.title??'',label,160),posts}
 })
}
function captions(source={}){
 const label='Playground 글 설명'
 if(!source||typeof source!=='object'||Array.isArray(source))invalid(label)
 const out={}
 for(const slug of slugs(Object.keys(source),label)){
  const item=source[slug]
  if(!item||typeof item!=='object'||Array.isArray(item))invalid(label)
  const title=field(item.title??'','Playground 글 제목',160)
  const summary=field(item.summary??'',label,500)
  if(title||summary)out[slug]={title,summary}
 }
 return out
}
// Older settings files have no pages object. Always hand a fresh, complete
// model to the editor. Only explicitly supported fields can be published.
export function normalizePages(source={}){
 if(!source||typeof source!=='object'||Array.isArray(source))invalid('페이지 설정')
 const pages={}
 for(const [key,base] of Object.entries(defaults)){
  const raw=source[key]===undefined?{}:source[key]
  if(!raw||typeof raw!=='object'||Array.isArray(raw))invalid(base.title)
  const p={intro:'',body:'',heading:'',subject:'',showPosts:true,order:[],hidden:[],projects:[],...base,...raw}
  if(typeof p.showPosts!=='boolean')invalid(base.title+' 글 목록')
  const hidden=slugs(p.hidden,base.title+' 제외 목록'),excluded=new Set(hidden)
  const page={title:field(p.title,base.title+' 제목',80,true),intro:field(p.intro,base.title+' 소개',500),
   body:field(p.body,base.title+' 본문',20000),heading:field(p.heading,base.title+' 목록 제목',100),
   subject:field(p.subject,base.title+' 주제',100),showPosts:p.showPosts,
   order:slugs(p.order,base.title+' 순서').filter(x=>!excluded.has(x)),hidden,
   projects:['research','playground'].includes(key)?links(p.projects,base.title+' 카드'):[]}
  if(key==='about')Object.assign(page,{name:field(p.name,'이름',80),byline:field(p.byline,'홈 소개',160),affiliation:field(p.affiliation,'CV 소속',160)})
  if(key==='playground')page.captions=captions(p.captions)
  if(key==='notes')page.guides=notesGuides(p.guides)
  pages[key]=page
 }
 return pages
}
export function pagePosts(key,config,posts){
 const p=config.pages[key]
 if(!p.showPosts)return []
 const selected=new Map(),hidden=new Set(p.hidden),bySlug=new Map(posts.map(v=>[v.slug,v]))
 for(const slug of p.order)if(bySlug.has(slug)&&!hidden.has(slug))selected.set(slug,bySlug.get(slug))
 for(const post of posts){
  if(hidden.has(post.slug))continue
  const music=key==='studio'&&p.subject==='Studio'&&post.subject==='Music'&&(post.slug!=='tistory-33'||!config.studio.scores.length)
  if(music||(p.subject?post.subject===p.subject||post.tag===p.subject:key==='notes'))selected.set(post.slug,post)
 }
 const rows=[...selected.values()]
 // A Playground caption is a display override. The source article and
 // its title in Notes, global search and RSS must stay untouched.
 if(key!=='playground'||!p.captions)return rows
 return rows.map(post=>{
  if(!Object.hasOwn(p.captions,post.slug))return post
  const {title,summary}=p.captions[post.slug]
  return {...post,title:title||post.title,summary:summary||post.summary}
 })
}

function homepage(source={}){
 if(!source||typeof source!=='object'||Array.isArray(source))invalid('홈 설정')
 const {showWork=true,showStudio=true,workLimit=2}=source
 if(typeof showWork!=='boolean'||typeof showStudio!=='boolean')invalid('홈 섹션 표시')
 if(!Number.isInteger(workLimit)||workLimit<1||workLimit>12)invalid('홈 프로젝트 개수')
 const cvEmail=field(source.cvEmail??'','CV 공개 이메일',254)
 if(cvEmail&&!/^[a-zA-Z0-9_+.-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(cvEmail))invalid('CV 공개 이메일')
 const title=(name,fallback)=>field(source[name]===undefined?fallback:source[name],'홈 섹션 제목',80,true)
 const {github='https://github.com/qxxiit',youtube='https://www.youtube.com/@qxxiit',instagram='https://www.instagram.com/qxxiit/',art='https://www.instagram.com/qxxiit1/'}=source
 return {headline:title('headline','qxxiit'),github:webLink(github,'GitHub',true),youtube:webLink(youtube,'YouTube',true),
  instagram:webLink(instagram,'Instagram',true),art:webLink(art,'Art',true),cvEmail,
  recentTitle:title('recentTitle','Recent posts'),workTitle:title('workTitle','Selected work'),
  studioTitle:title('studioTitle','Studio'),activityTitle:title('activityTitle','Writing activity'),showWork,showStudio,workLimit}
}
export function normalizeHome(value){
 const {motto,bio,cover,limit,pin,activity,cv}=value
 if(![motto,bio,pin,cv].every(x=>typeof x==='string')||!bio.trim()||!cv.trim()||motto.length>80||bio.length>200||cv.length>20000||!/^(?:[a-z0-9][a-z0-9-]{0,79})?$/.test(pin)||!Number.isInteger(cover)||cover<0||cover>99||!Number.isInteger(limit)||limit<3||limit>12||typeof activity!=='boolean')throw Error('Invalid homepage settings')
 const studio=normalizeStudio(value.studio)
 const eligible=a=>a?.img&&!a.wip
 const selected=eligible(studio.art[cover])?cover:Math.max(0,studio.art.findIndex(eligible))
 return {motto:motto.trim(),bio,cover:selected,limit,pin,activity,cv,studio,pages:normalizePages(value.pages),homepage:homepage(value.homepage)}
}
export const loadHome=()=>normalizeHome(JSON.parse(fs.readFileSync(fs.existsSync('home.json')?'home.json':new URL('home.json',import.meta.url),'utf8')))
export function cvPage(config){
 const {html}=render(config.cv)
 const {name,affiliation}=config.pages.about
 const {github,cvEmail,instagram}=config.homepage
 const contact=!cvEmail&&instagram?'<a href="'+e(instagram)+'">Contact · '+e(instagram.slice(8).replace(/\/$/,''))+'</a>':''
 const email=cvEmail?'<a href="mailto:'+e(cvEmail)+'">'+e(cvEmail)+'</a>':''
 const profile=github?'<a href="'+e(github)+'">'+e(github.slice(8))+'</a>':''
 return `<div class="cv"><div class="cvHead"><div><div class="eyebrow">CURRICULUM VITAE</div><h1>${e(name||"qxxiit")}</h1><p>${e(affiliation)}</p><div class="cvContacts">${email}${profile}${contact}</div></div><button type="button" id="printCV">Print / Save PDF ↗</button></div><article class="prose">`+html+'</article></div>'
}
export function activityBlock(entries,title='Writing activity'){
 return `<section class="activity" aria-labelledby="activityHeading"><div class="historyTitle"><h2 id="activityHeading">${e(title)}</h2><span><b>${entries.length}</b> public ${entries.length===1?'post':'posts'}</span><output class="dayHint" aria-live="polite"></output><select id="yearChoice" aria-label="Publication year"></select></div><div class="gridScroll"><div class="calendar"></div></div></section>`
}
export function rss(entries){
 const base='https://qxxiit.github.io/'
 const items=entries.slice(0,20).map(p=>{
  const date=new Date((p.created?.replace(' ','T')||p.date+'T12:00:00')+'+09:00')
  return '<item><title>'+e(p.title)+'</title><link>'+base+p.url+'</link><guid>'+base+p.url+'</guid><category>'+e(p.tag)+'</category><pubDate>'+date.toUTCString()+'</pubDate><description>'+e(p.summary||p.subject)+'</description></item>'
 }).join('\n')
 return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>qxxiit</title><link>'+base+'</link><language>ko</language><description>문정현의 공개 노트</description>\n'+items+'</channel></rss>\n'
}
