import fs from 'node:fs'
import {render,esc as e} from './render.mjs'
import {normalizeStudio} from './archive.mjs'
export function normalizeHome(value){
 const {motto,bio,cover,limit,pin,activity,cv}=value
 if(![motto,bio,pin,cv].every(x=>typeof x==='string')||!motto.trim()||!bio.trim()||!cv.trim()||motto.length>80||bio.length>200||cv.length>20000||!/^(?:[a-z0-9][a-z0-9-]{0,79})?$/.test(pin)||!Number.isInteger(cover)||cover<0||cover>99||!Number.isInteger(limit)||limit<3||limit>12||typeof activity!=='boolean')throw Error('Invalid homepage settings')
 const studio=normalizeStudio(value.studio)
 const selected=studio.art[cover]?.img?cover:Math.max(0,studio.art.findIndex(a=>a.img))
 return {motto,bio,cover:selected,limit,pin,activity,cv,studio}
}
export const loadHome=()=>normalizeHome(JSON.parse(fs.readFileSync(fs.existsSync('home.json')?'home.json':new URL('home.json',import.meta.url),'utf8')))
export function cvPage(config){
 const {html}=render(config.cv)
 return `<div class="cv"><div class="cvHead"><div><div class="eyebrow">CURRICULUM VITAE</div><h1>문정현 <span>qxxiit</span></h1><p>POSTECH · Computer Science &amp; Engineering</p><a href="https://github.com/qxxiit">github.com/qxxiit</a></div><button type="button" id="printCV">인쇄 / PDF 저장 ↗</button></div><article class="prose">`+html+'</article></div>'
}
export function activityBlock(entries){
 return `<section class="activity" aria-label="공개 글 발행 기록"><div class="historyTitle"><h2>기록</h2><span>공개 글 <b>`+entries.length+`</b>편</span><output class="dayHint" aria-live="polite"></output><select id="yearChoice" aria-label="기록 연도"></select></div><div class="gridScroll"><div class="calendar"></div></div></section>`
}
export function rss(entries){
 const base='https://qxxiit.github.io/'
 const items=entries.slice(0,20).map(p=>{
  const date=new Date((p.created?.replace(' ','T')||p.date+'T12:00:00')+'+09:00')
  return '<item><title>'+e(p.title)+'</title><link>'+base+p.url+'</link><guid>'+base+p.url+'</guid><category>'+e(p.tag)+'</category><pubDate>'+date.toUTCString()+'</pubDate><description>'+e(p.summary||p.subject)+'</description></item>'
 }).join('\n')
 return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>qxxiit</title><link>'+base+'</link><language>ko</language><description>문정현의 공개 노트</description>\n'+items+'</channel></rss>\n'
}
