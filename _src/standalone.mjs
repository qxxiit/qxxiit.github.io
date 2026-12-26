import fs from 'node:fs'
import {published,build} from './build.mjs'
import {pathToFileURL} from 'node:url'
const read=f=>fs.readFileSync(f,'utf8')
const base=()=>[
 'const Marked=(()=>{'+read('vendor/marked.mjs').split('export{')[0]+';return D})();',
 'const katex=(()=>{'+read('vendor/katex.mjs').split('export default')[0]+';return Xt.exports})();',
 ...['render.mjs','assets/labs.js','importer.js','editor.js'].map(f=>read(f).replace(/^import .*$/gm,'').replace(/^export /gm,''))
].join('\n')
export function editor(server){
 const script='(async()=>{const server='+server+',seed='+JSON.stringify(server?[]:published())+';\n'+base()+'\n})().catch(err=>document.querySelector("#state").textContent=err.message)'
 return read('editor.html').replace('<!--EDITOR-->',()=>'<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script>')
}
export function offline(){
 build(true)
 fs.writeFileSync('dist/editor.html',editor(false))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)offline()
