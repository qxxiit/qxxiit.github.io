import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

// The app and layout tests use identical UI resources and script ordering.
export function buildEditorUI(ui){
 const src=fileURLToPath(new URL('..',import.meta.url))
 const read=file=>fs.readFileSync(path.join(src,file),'utf8')
 const copy=(file,to)=>fs.cpSync(path.join(src,file),to,{recursive:true})
 fs.mkdirSync(ui,{recursive:true})
 for(const file of ['mac/index.html','mac/studio.css','assets/main.css','assets/mark.svg','vendor'])copy(file,path.join(ui,path.basename(file)))
 fs.writeFileSync(path.join(ui,'index.html'),read('mac/index.html').replace('<!--LAYOUT-->',read('mac/home-fragment.html').replace('<!--PAGES-->',read('mac/pages.html'))+read('mac/migrate.html')).replace('<button id="layoutButton">','<button id="migrationButton">잠긴 글 이전 <span class="chevron">›</span></button><button id="layoutButton">'))
 fs.appendFileSync(path.join(ui,'studio.css'),'\n'+['mac/migrate.css','mac/visual.css','mac/insert.css','mac/study.css','mac/properties.css','mac/link-editor.css','mac/post-map.css','mac/pages.css','mac/outline.css','mac/review.css','mac/citations.css'].map(read).join('\n'))
 for(const img of ['tea.jpg','light.jpg','violet.jpg','pink.jpg','will.avif','lemon.avif','diffusion.svg','rhythm.svg'])copy('assets/'+img,path.join(ui,img))
 const script=[
 '"use strict";(()=>{',
 'const Marked=(()=>{'+read('vendor/marked.mjs').split('export{')[0]+';return D})();',
 'const katex=(()=>{'+read('vendor/katex.mjs').split('export default')[0]+';return Xt.exports})();',
 ...['assets/charts.mjs','assets/demo.mjs','assets/rich.mjs','render.mjs','assets/post-links.mjs','assets/reading-guides.mjs','assets/excerpts.mjs','assets/labs.js','assets/reading-time.js','mac/writing.mjs','mac/markdown.js','mac/library-search.js','mac/typing.js','mac/auto-math.js','mac/insert.js','mac/visual.js','mac/sort.js','mac/link-editor.js','mac/post-map.js','mac/sidebar.js','mac/publication-state.js','mac/publication-badge.js','mac/publication-ui.js','mac/review-ui.js','mac/title.js','mac/textarea-layout.js','mac/viewport.js','mac/outline.js','mac/study-layout.js','mac/study-review.js','mac/study.js','mac/studio.js','mac/citations.js','mac/citation-ui.js','mac/guide-drag.js','mac/guides.js','mac/pages.js','mac/home.js','mac/migrate.js','mac/secondary-language.js','mac/editor-labels.js','mac/language.js'].map(f=>read(f).replace(/^import .*$/gm,'').replace(/^export /gm,'')),
 '})();'].join('\n')
 fs.writeFileSync(path.join(ui,'bundle.js'),script)
}
