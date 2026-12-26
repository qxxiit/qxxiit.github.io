import {dirname} from 'node:path'
import fs from 'node:fs'
import {build} from './build.mjs'
import {pathToFileURL} from 'node:url'

// The public branch uses GitHub Pages' existing branch-based deployment.
export function exportSite(destination){
 build(false)
 try {
  fs.mkdirSync(destination,{recursive:true})
  const files=fs.readdirSync('dist',{recursive:true}).filter(p=>fs.statSync('dist/'+p).isFile())
  if(!files.includes('index.html')||files.some(p=>p.startsWith('.')||p.includes('editor.html')||p.includes('.private')))throw Error('공개 빌드 확인 필요')
  for(const p of files){
   fs.mkdirSync(dirname(destination+'/'+p),{recursive:true})
   fs.copyFileSync('dist/'+p,destination+'/'+p)
  }
  return files
 }finally{build(true)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.cwd().endsWith('/_src'))throw Error('Run from _src only')
 exportSite('../')
}
