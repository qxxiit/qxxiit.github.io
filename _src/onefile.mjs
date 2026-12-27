// Produce a portable, offline edition. It contains only public posts.
import fs from 'node:fs'
import vm from 'node:vm'
import {offline} from './standalone.mjs'
offline()
const read=f=>fs.readFileSync('dist/'+f,'utf8')
const types={avif:'image/avif',svg:'image/svg+xml',jpg:'image/jpeg',png:'image/png',webp:'image/webp',woff2:'font/woff2'}
function data(file){return 'data:'+types[file.split('.').pop()]+';base64,'+fs.readFileSync('dist/'+file).toString('base64')}
const paths=fs.readdirSync('dist/assets').filter(s=>/\.(jpg|avif|svg)$/.test(s)).map(s=>'assets/'+s)
// Include generated Studio thumbnails only, never the entire media directory.
if(fs.existsSync('dist/media'))for(const s of fs.readdirSync('dist/media')){
 if(/^studio-[a-f0-9]{64}\.(jpg|png|webp)$/.test(s))paths.push('media/'+s)
}
const images=Object.fromEntries(paths.map(path=>[path,data(path)]))
const css=read('assets/main.css')+'\n'+read('vendor/katex.min.css').replace(/url\(fonts\/([^)]+\.woff2)\) format\("woff2"\),[^;}]*/g,(_,f)=>'url('+data('vendor/fonts/'+f)+') format("woff2")')
const pages={}
for(const file of fs.readdirSync('dist').filter(s=>s.endsWith('.html'))){
 const html=read(file)
 const markup=html.split('<body>')[1].split('<script')[0]
 pages[file]=(file==='editor.html'?html.match(/<style>[\s\S]+?<\/style>/)[0]:'')+markup.replace(/(<img\b[^>]*?\s)src="([^"]+)"/g,
  (tag,before,path)=>Object.hasOwn(images,path)?before+'data-offline="'+path+'"':tag)
}
const body=pages['index.html'].replace(/data-offline="([^"]+)"/g,(_,path)=>'src="'+images[path]+'"')
const editor=read('editor.html').split('<script>')[1].split('</script>')[0]
const main=read('app.js')
const js=`
const images=${JSON.stringify(images)}
const pages=${JSON.stringify(pages)}
${read('catalog.js')}
${read('search.js')}
function mountEditor(){${editor}}
function mountSite(){${main}}
function route(){
 const [file,search]=location.hash.slice(1).split('?')
 const page=Object.hasOwn(pages,file)?file:'index.html'
 document.onkeydown=null;window.onbeforeunload=null
 window.editorSlug=new URLSearchParams(search).get('slug')
 const view=document.getElementById('site')
 view.innerHTML=pages[page]
 for(const img of view.querySelectorAll('img[data-offline]'))img.src=images[img.dataset.offline]
 // Hydrate each slide before the shared carousel reads its configuration.
 const changer=view.querySelector('.changer[data-slides]')
 if(changer){
  const slides=JSON.parse(changer.dataset.slides)
  for(const slide of slides)slide.src=images[slide.src]||slide.src
  changer.dataset.slides=JSON.stringify(slides)
 }
 document.title=page==='editor.html'?'글쓰기 · qxxiit':'qxxiit · Archive'
 if(page==='editor.html')mountEditor();else mountSite()
 window.scrollTo(0,0)
}
document.addEventListener('click',ev=>{
 const a=ev.target.closest('a')
 if(!a||a.target==='_blank')return
 const url=a.getAttribute('href')
 if(url.startsWith('#')){ev.preventDefault();if(url==='#')window.scrollTo(0,0);else document.getElementById(url.slice(1))?.scrollIntoView();return}
 if(!Object.hasOwn(pages,url.split('?')[0]))return
 ev.preventDefault()
 if(document.querySelector('#body')&&window.onbeforeunload){
 const test={preventDefault(){this.block=true}}
 window.onbeforeunload(test)
 if(test.block&&!confirm('아직 저장되지 않은 내용이 있습니다. 나갈까요?'))return
 }
 if(location.hash==='#'+url)route()
 else location.hash=url
})
window.addEventListener('hashchange',route)
route()
`
new vm.Script(js)
const output='<!doctype html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>qxxiit Archive</title><link rel="icon" href="'+images['assets/mark.svg']+'"><style>'+css+'</style><script>'+read('assets/theme.js')+'</script></head><body><div id="site">'+body+'</div><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>'
fs.writeFileSync('../qxxiit.html',output.replace('</body>','<!--\n'+fs.readFileSync('vendor/KaTeX.LICENSE','utf8')+'\n'+fs.readFileSync('vendor/marked.LICENSE.md','utf8').replaceAll('--','- -')+'\n--></body>'))
