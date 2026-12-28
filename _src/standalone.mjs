import fs from 'node:fs'
import {published,build} from './build.mjs'
import {pathToFileURL} from 'node:url'
const read=f=>fs.readFileSync(f,'utf8')
const base=()=>[
 'const Marked=(()=>{'+read('vendor/marked.mjs').split('export{')[0]+';return D})();',
 'const katex=(()=>{'+read('vendor/katex.mjs').split('export default')[0]+';return Xt.exports})();',
 ...['assets/charts.mjs','assets/demo.mjs','assets/rich.mjs','render.mjs','assets/labs.js','mac/typing.js','mac/auto-math.js','mac/insert.js','mac/visual.js','mac/writing.mjs','importer.js','editor.js'].map(f=>read(f).replace(/^import .*$/gm,'').replace(/^export /gm,''))
].join('\n')
// editor(false, []) makes a portable, empty editor. Bundle every style and
// font so opening the single file never requires a network connection.
function portable(html){
 const mark='data:image/svg+xml;base64,'+fs.readFileSync('assets/mark.svg').toString('base64')
 const math=read('vendor/katex.min.css').replace(/src:url\((fonts\/[^)]*\.woff2)\)[^}]*/g,(_,path)=>
  'src:url(data:font/woff2;base64,'+fs.readFileSync('vendor/'+path).toString('base64')+') format("woff2")')
 return html.replaceAll('assets/mark.svg',mark).replace('<a href="index.html" class="logo">','<a href="#title" class="logo">')
  .replace('<link rel="stylesheet" href="vendor/katex.min.css">',()=>'<style>'+math+'</style>')
  .replace('<link rel="stylesheet" href="assets/main.css">',()=>'<style>'+read('assets/main.css')+'</style>')
  .replace('<script src="assets/theme.js"></script>',()=>'<script>'+read('assets/theme.js')+'</script>')
  .replace('</head>',()=>'<!--\n'+['vendor/KaTeX.LICENSE','vendor/marked.LICENSE.md'].map(read).join('\n').replaceAll('--','- -')+'\n--></head>')
}
export function editor(server,posts=server?[]:published()){
 const script='(async()=>{const server='+!!server+',seed='+JSON.stringify(posts).replaceAll('<','\\u003c')+';\n'+base()+'\n})().catch(err=>document.querySelector("#state").textContent=err.message)'
 const css=['mac/visual.css','mac/insert.css'].map(read).join('\n')
 let html=read('editor.html').replace('/*VISUAL*/',()=>css)
 if(!server&&!posts.length)html=portable(html)
 return html.replace('<!--EDITOR-->',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>')
}
export function offline(){
 build(true)
 fs.writeFileSync('dist/editor.html',editor(false))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)offline()
