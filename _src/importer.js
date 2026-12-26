function toData(f){
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(f)})
}
// Parse in an inert template. Never attach the backup's HTML to the live page.
async function importBackup(files,known,storeDraft){
 const paths=new Map(files.map(f=>[f.webkitRelativePath.normalize('NFC'),f]))
 const taken=new Set(known.map(p=>p.slug))
 const docs=files.filter(f=>/\.html?$/i.test(f.name))
 let ok=0,skip=0,missing=0,fail=0
 for(const f of docs){
 try{
 const tpl=document.createElement('template')
 tpl.innerHTML=await f.text()
 const d=tpl.content, pick=s=>d.querySelector(s)?.textContent.trim()
 const title=pick('.title, .tit_blogview, .tit_post, h1, h2.title')||pick('title')||f.name.replace(/\.html?$/i,'')
 const root=d.querySelector('.tt_article_useless_p_margin, .contents_style, .entry-content, .article_view, .tt-body, .content, .contents, .article, article')||d
 const date=pick('time,.date,.post-date,.txt_date')?.match(/(20\d\d)\D+(\d{1,2})\D+(\d{1,2})/)
 const tag=pick('.category,.txt_category')||'Tistory'
 const folder=f.webkitRelativePath.split('/').at(-2)
 const id=/^\d+$/.test(folder)?folder:f.name.match(/^\d+/)?.[0]
 const slug='tistory-'+(id||Array.from(title).reduce((h,c)=>(h*31+c.codePointAt(0))>>>0,7).toString(36))
 if(taken.has(slug)){skip++;continue}
 const resolveFile=raw=>{
 try{
 const path=new URL(raw,'https://backup.invalid/'+f.webkitRelativePath.split('/').map(encodeURIComponent).join('/'))
 if(path.origin==='https://backup.invalid')return paths.get(decodeURIComponent(path.pathname.slice(1)).normalize('NFC'))
 }catch{}
 }
 for(const n of root.querySelectorAll('script,style,noscript,link,iframe,object,form,nav,button,meta,title,video,audio'))n.remove()
 for(const n of root.querySelectorAll('img')){
 const src=n.getAttribute('src')||n.getAttribute('data-src')||''
 const file=resolveFile(src)
 if(file&&/^image\/(webp|png|jpeg|gif|avif)$/.test(file.type))n.setAttribute('data-local',await toData(file))
 else if(!/^https?:\/\//i.test(src))missing++
 }
 function walk(n){
 if(n.nodeType===3)return n.textContent.replace(/\u00a0/g,' ')
 const k=n.localName
 const text=()=>Array.from(n.childNodes,walk).join('')
 if(k==='pre')return '\n\n```\n'+n.textContent+'\n```\n\n'
 if(k==='code')return '`'+n.textContent+'`'
 if(k==='br')return '  \n'
 if(k==='img'){
 const src=n.getAttribute('data-local')||n.getAttribute('src')||''
 return /^(https?:\/\/|data:image\/(?:webp|jpeg|png|gif|avif);base64,)/i.test(src)?'!['+(n.getAttribute('alt')||'이미지')+']('+src+')':'[이미지 확인 필요]'
 }
 if(k==='a'){
 const href=n.getAttribute('href')||''
 if(/^https?:\/\//i.test(href))return '['+text()+']('+href+')'
 if(href&&!href.startsWith('#')){missing++;return text()+' [첨부 확인 필요 · '+href+']'}
 }
 if(k==='strong'||k==='b')return '**'+text()+'**'
 if(k==='em'||k==='i')return '*'+text()+'*'
 if(/^h[1-6]$/.test(k))return '\n\n'+'#'.repeat(+k[1])+' '+text()+'\n\n'
 if(k==='li')return '\n- '+text().trim()
 if(k==='blockquote')return '\n\n> '+text().trim().replaceAll('\n','\n> ')+'\n\n'
 if(k==='table'){
 const rows=Array.from(n.querySelectorAll('tr'),r=>Array.from(r.cells,c=>walk(c).trim().replaceAll('|','\\|').replace(/\s+/g,' ')))
 if(rows.length)rows.splice(1,0,rows[0].map(()=>'---'))
 return '\n\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\n')+'\n\n'
 }
 return /^(div|p|figure|ul|ol|section)$/.test(k)?'\n\n'+text()+'\n\n':text()
 }
 const body=walk(root).trim().replace(/\n{3,}/g,'\n\n')
 if(!body){skip++;continue}
 await storeDraft({slug,title,date:date?date.slice(1).map(s=>s.padStart(2,'0')).join('-'):today(),tag,body,summary:'',subject:'Notes'})
 taken.add(slug);ok++
 }catch{fail++}
 }
 return '초안 '+ok+'편 · 건너뜀 '+skip+'편 · 실패 '+fail+'편 · 확인할 이미지/첨부 '+missing+'개'
}
