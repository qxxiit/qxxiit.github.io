import fs from 'node:fs'
import {join} from 'node:path'
import {build} from '../build.mjs'

// Create the public bundles from the code under test, independent of the
// author's Pages checkout, posts, configuration and source key.
export function seedSiteAssets(site){
 const src=join(site,'_src'),cwd=process.cwd()
 const dir=fs.mkdtempSync(join(site,'builder-'))
 try{
  for(const file of ['assets','vendor','locked-fragment.html','render.mjs'])fs.cpSync(file,join(dir,file),{recursive:true})
  fs.copyFileSync('locked-fragment.html',join(src,'locked-fragment.html'))
  for(const name of fs.readdirSync('assets').filter(f=>/\.(m?js|css)$/.test(f))){
   fs.copyFileSync('assets/'+name,join(src,'assets',name))
  }
  fs.writeFileSync(join(dir,'home.json'),JSON.stringify({bio:'Test',cv:'Test',motto:'',pin:'',cover:0,limit:5,activity:false}))
  process.chdir(dir)
  const revisions=build(false,new Map())
  for(const name of revisions.keys()){
   if(name==='catalog.js'||name==='search.js')continue
   fs.cpSync('dist/'+name,join(site,name))
  }
 }finally{
  process.chdir(cwd)
  fs.rmSync(dir,{recursive:true,force:true})
 }
}
