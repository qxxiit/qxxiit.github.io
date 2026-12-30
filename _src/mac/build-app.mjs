import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {richFonts} from '../assets/rich.mjs'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const app='QxxiitEditor.app'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qxxiit-compile-'))
const root=path.join(dir,app,'Contents')
const bin=path.join(root,'MacOS'),resources=path.join(root,'Resources')
const ui=path.join(resources,'ui'),engine=path.join(resources,'engine')
const read=f=>fs.readFileSync(f,'utf8')
const run=(file,...args)=>execFileSync(file,args,{stdio:'inherit'})
const copy=(file,to)=>fs.cpSync(file,to,{recursive:true})
const machine=process.arch==='arm64'?'arm64':'x86_64'
const swift=['-swift-version','5','-module-cache-path',path.join(os.tmpdir(),'qx-swift-mod-cache'),'-target',machine+'-apple-macosx14.0']
try{
 for(const f of [bin,ui,path.join(engine,'mac')])fs.mkdirSync(f,{recursive:true})
 run('/usr/bin/swiftc',...swift,'mac/WindowSessions.swift','mac/TabStrip.swift','mac/EditorWindow.swift','mac/Main.swift','-o',path.join(bin,'QxxiitEditor'))
 const icon=path.join(dir,'Qxxiit.iconset')
 fs.mkdirSync(icon)
 run('/usr/bin/swiftc',...swift,'mac/Icon.swift','-o',path.join(dir,'icon'))
 run(path.join(dir,'icon'),icon)
 const tag=(id,data)=>{
  const header=Buffer.alloc(8);header.write(id,'ascii');header.writeUInt32BE(data.length+8,4)
  return Buffer.concat([header,data])
 }
 const sizes={icp4:'16x16',icp5:'32x32',icp6:'32x32@2x',ic07:'128x128',ic08:'256x256',ic09:'512x512',ic10:'512x512@2x',ic11:'16x16@2x',ic12:'32x32@2x',ic13:'128x128@2x',ic14:'256x256@2x'}
 const icons=Object.entries(sizes).map(([id,size])=>tag(id,fs.readFileSync(path.join(icon,'icon_'+size+'.png'))))
 fs.writeFileSync(path.join(resources,'Qxxiit.icns'),tag('icns',Buffer.concat(icons)))
 for(const file of ['mac/index.html','mac/studio.css','assets/main.css','assets/mark.svg','vendor'])copy(file,path.join(ui,path.basename(file)))
 for(const file of ['post-source.mjs','mac/engine.mjs','mac/deployment.mjs','mac/delivery.mjs','mac/publication-state.js','mac/publisher.mjs','mac/writing.mjs','home.mjs','assets','vendor','build.mjs','archive.mjs','render.mjs','access-store.mjs','locked-fragment.html','package.json'])copy(file,path.join(engine,file))
 fs.writeFileSync(path.join(ui,'index.html'),read('mac/index.html').replace('<!--LAYOUT-->',read('mac/home-fragment.html').replace('<!--PAGES-->',read('mac/pages.html'))+read('mac/migrate.html')).replace('<button id="layoutButton">','<button id="migrationButton">잠긴 글 이전 <span class="chevron">›</span></button><button id="layoutButton">'))
 fs.appendFileSync(path.join(ui,'studio.css'),'\n'+['mac/migrate.css','mac/visual.css','mac/insert.css','mac/properties.css','mac/link-editor.css','mac/pages.css'].map(read).join('\n'))
 for(const img of ['tea.jpg','light.jpg','violet.jpg','pink.jpg','will.avif','lemon.avif','diffusion.svg','rhythm.svg'])copy('assets/'+img,path.join(ui,img))
 const script=[
 '"use strict";(()=>{',
 'const Marked=(()=>{'+read('vendor/marked.mjs').split('export{')[0]+';return D})();',
 'const katex=(()=>{'+read('vendor/katex.mjs').split('export default')[0]+';return Xt.exports})();',
 ...['assets/charts.mjs','assets/demo.mjs','assets/rich.mjs','render.mjs','assets/post-links.mjs','assets/excerpts.mjs','assets/labs.js','assets/reading-time.js','mac/writing.mjs','mac/typing.js','mac/auto-math.js','mac/insert.js','mac/visual.js','mac/sort.js','mac/link-editor.js','mac/sidebar.js','mac/publication-state.js','mac/publication-badge.js','mac/publication-ui.js','mac/studio.js','mac/pages.js','mac/home.js','mac/migrate.js','mac/secondary-language.js','mac/editor-labels.js','mac/language.js'].map(f=>read(f).replace(/^import .*$/gm,'').replace(/^export /gm,'')),
 '})();'].join('\n')
 fs.writeFileSync(path.join(ui,'bundle.js'),script)
 run(process.execPath,'--check',path.join(ui,'bundle.js'))
 const esc=v=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const info={CFBundleExecutable:'QxxiitEditor',CFBundleName:'Qxxiit Editor',CFBundleDisplayName:'Qxxiit Editor',CFBundleIdentifier:'io.github.qxxiit.editor',CFBundleVersion:'28',CFBundleShortVersionString:'2.11.4',NSDocumentsFolderUsageDescription:'블로그 원고와 티스토리 백업을 읽고 편집한 초안을 이 Mac에 저장합니다.',CFBundlePackageType:'APPL',CFBundleIconFile:'Qxxiit.icns',LSMinimumSystemVersion:'14.0',NSPrincipalClass:'NSApplication',WorkspacePath:process.cwd()}
 info.EditorFaces=richFonts.map(f=>['system-ui','monospace','serif','sans-serif'].includes(f)?'':f).join('|')
 fs.writeFileSync(path.join(root,'Info.plist'),'<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>'+Object.entries(info).map(([k,v])=>'<key>'+k+'</key><string>'+esc(v)+'</string>').join('')+'<key>NSHighResolutionCapable</key><true/></dict></plist>')
 run('/usr/bin/codesign','--force','--sign','-','--timestamp=none',path.dirname(root))
 run('/usr/bin/codesign','--verify','--strict',path.dirname(root))
 if(fs.existsSync(app)){
  if(!read(app+'/Contents/Info.plist').includes('io.github.qxxiit.editor'))throw Error('Unrelated app exists')
  fs.renameSync(app,path.join(dir,'previous.app'))
 }
 try{
  fs.renameSync(path.dirname(root),app)
  // File Provider can keep adding the Finder bundle flag after a move.
  // Verify the installed signature, then strictly check the same bytes
  // without root FinderInfo in a temporary copy. Keep all other metadata.
  run('/usr/bin/codesign','--verify',app)
  // Inspect the snapshot, as the live bundle can gain FinderInfo
  // between an attribute check and strict verification.
  const check=path.join(dir,'installed.app')
  run('/bin/cp','-R',app,check)
  const attrs=execFileSync('/usr/bin/xattr',[check],{encoding:'utf8'}).split('\n')
  if(attrs.includes('com.apple.FinderInfo'))run('/usr/bin/xattr','-d','com.apple.FinderInfo',check)
  run('/usr/bin/diff','-rq',app,check)
  run('/usr/bin/codesign','--verify','--strict',check)
 }catch(error){
  if(fs.existsSync(app))fs.renameSync(app,path.join(dir,'failed.app'))
  if(fs.existsSync(path.join(dir,'previous.app')))fs.renameSync(path.join(dir,'previous.app'),app)
  throw error
 }
 console.log('Built '+app)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
