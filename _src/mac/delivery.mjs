import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {deploymentWait,publicationText} from './publication-state.js'
import {publicProof,probeDeployment} from './deployment.mjs'
import {slugOk} from '../build.mjs'

// The content baseline is written atomically with the local manuscript on
// Git acknowledgement. Network observations live separately, so checking a
// deployment never modifies an author's revision or races an autosave.
export const fingerprint=p=>createHash('sha256').update(publicationText(p)).digest('hex')
export function deliveryStore({base,write,baseline,lookup,lockCheck,fetch}){
 const dir=base+'delivery/'
 const path=key=>dir+key+'.json'
 function read(key){
  try{return JSON.parse(fs.readFileSync(path(key),'utf8'))||{}}
  catch{return {}}
 }
 function persist(key,info){
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  write(path(key),info)
 }
 const failure=key=>dir+key+'.failed'
 function clear(key){
  for(const file of [path(key),failure(key)])fs.rmSync(file,{force:true})
 }
 function receipt(p){
  if(!p.live)return null
  if(p.release?.version===p.version&&p.release?.fingerprint)return p.release
  const original=p.draft?baseline(p):p
  return {version:p.version,fingerprint:original?fingerprint(original):null}
 }
 function info(p){
  const savedAt=p.savedAt??p.updated
  const history=read(p.key)
  const failed=fs.existsSync(failure(p.key))&&fs.readFileSync(failure(p.key),'utf8')===String(p.rev||0)
  if(!p.live)return {savedAt,failed}
  const release=receipt(p)
  const same=p.version&&p.version===history.version&&release.sentAt===history.sentAt
  const different=release.fingerprint?fingerprint(p)!==release.fingerprint:null
  const {reflectedAt,checkedAt,lastMatch,lastPending}=history
  return {savedAt,failed,different,fingerprint:release.fingerprint,sentAt:release.sentAt,
   reflectedAt,checkedAt,lastMatch,lastPending,...(same?{result:history.result,offline:history.offline,attemptedAt:history.attemptedAt}:{})}
 }
 function fail(key,rev){
  // A conflict on an obsolete revision must not mark the newer copy failed.
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  write(failure(key),rev||0)
 }
 function target(p){
  if(p.liveVisibility!=='public')return {id:p.liveId,version:p.version}
  const slug=p.liveSlug
  let proof=p.release?.proof
  // Before deployment receipts existed, use only the local Pages output
  // paired with that exact published source. Never use an edited draft.
  if(!proof&&slugOk(slug)&&baseline(p,true)){
   try{proof=publicProof(fs.readFileSync('../'+slug+'.html'),fs.readFileSync('../catalog.js'),slug)}catch{}
  }
  return {slug,proof}
 }
 async function check(keys){
  const cache=new Map(),items=[]
  // Bound the number of in-flight article and sealed-file downloads.
  const queue=[...new Set(keys)]
  async function worker(){
   while(queue.length){
    const key=queue.shift()
    const before=lookup(key)
    if(!before?.live)continue
    const sentAt=before.release?.sentAt,startedAt=Date.now()
    const result=await probeDeployment(target(before),{fetch,cache})
    try{
     // Network checks never take the manuscript write lock. A save or
     // publish can proceed even while a slow response is being processed.
     await lockCheck(key,()=>{
      const p=lookup(key),history=read(key)
      if(!p?.live||p.version!==before.version||p.release?.sentAt!==sentAt)return
      if(history.startedAt>startedAt)return
      const now=Date.now(),match=result==='match'
      if(match||result==='waiting'){
       if(match&&(!history.reflectedAt||p.version!==history.version||!history.lastMatch))history.reflectedAt=now
       Object.assign(history,{checkedAt:now,lastMatch:match,lastPending:!!sentAt&&now<sentAt+deploymentWait})
      }
      const same=history.version===p.version&&sentAt===history.sentAt
      // A network error cannot establish or revoke the last observation.
      if(result!=='offline'||!same)history.result=result
      Object.assign(history,{version:p.version,sentAt,startedAt,attemptedAt:now,offline:result==='offline'})
      persist(key,history)
      items.push({key,rev:p.rev||0,publication:info(p)})
     })
    }catch(error){
     // Another tab is already recording its result.
     if(!error.forEditor)throw error
    }
   }
  }
  await Promise.all(Array.from({length:Math.min(4,queue.length)},worker))
  return {items}
 }
 return {info,receipt,fail,clear,check}
}
