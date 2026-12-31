import {normalizePostOptions,readingOptions} from './writing.mjs'

// These are exactly the fields editable in the manuscript. Exclude revision
// counters, generated heading IDs, dates of saves and the publication receipt.
export function publicationText(p){
 const format=p.format||'markdown'
 let body=p.body||''
 if(format==='rich'&&body){
  // Property order can change in a round trip through the rich editor.
  body=JSON.stringify(JSON.parse(body),(key,value)=>value&&typeof value==='object'&&!Array.isArray(value)?
   Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value)
 }
 return JSON.stringify([p.title||'',format,body,p.date||'',p.subject||'',p.tag||'',p.summary||'',
  p.visibility,p.visibility==='public'?p.slug||'':'',normalizePostOptions(p),readingOptions(p)])
}

export const deploymentWait=5*60*1000
export const needsPublication=state=>['draft','modified','failed'].includes(state)

// A Pages check is about the version already sent to GitHub. It cannot
// establish whether the current manuscript still needs to be sent.
function pendingDeployment(m,now){
 if(m.sentAt&&m.result!=='match')return m.sentAt+deploymentWait<=now?'check':'uploading'
 if(m.result==='waiting'||m.result==='error')return 'check'
}

export function publicationStatus(p,now=Date.now()){
 const m=p.publication||{}
 if(m.failed)return 'failed'
 if(!p.live)return 'draft'
 // A match verifies the deployed file. Another Pages check cannot recover
 // a missing local baseline, so keep the draft visible as unpublished.
 if(m.different||(m.result==='match'&&m.different===null))return 'modified'
 if(m.result==='match'&&m.different===false&&!m.offline)return 'published'
 return pendingDeployment(m,now)??(m.different===null?'check':'unknown')
}

export function publicationView(p,english=false,disconnected=false,now=Date.now()){
 const m=p.publication||{}
 const labels=english?{draft:'Draft',modified:'Modified',uploading:'Uploading',published:'Published',failed:'Upload failed',check:'Check deployment',unknown:'Unverified'}:
  {draft:'초안',modified:'수정됨',uploading:'올리는 중',published:'발행됨',failed:'올리지 못함',check:'배포 확인 필요',unknown:'확인 전'}
 const time=stamp=>{
  if(!stamp)return '—'
  const d=new Date(stamp),pad=n=>String(n).padStart(2,'0')
  const day=d.toDateString()===new Date(now).toDateString()?'':(d.getMonth()+1)+'/'+d.getDate()+' '
  return day+pad(d.getHours())+':'+pad(d.getMinutes())
 }
 const offline=!!(p.live&&(disconnected||m.offline))
 let state=publicationStatus(p,now)
 if(offline&&state==='published')state='unknown'
 const label=offline&&state==='unknown'?(english?'Offline':'오프라인'):labels[state]
 const times=(english?'Mac saved ':'맥 저장 ')+time(m.savedAt||(!p.unsaved&&p.updated))+
  (english?' · Blog updated ':' · 블로그 반영 ')+time(m.reflectedAt)
 const previous=p.live&&m.different?pendingDeployment(m,now):undefined
 const notes=[]
 if(state==='modified'&&m.different===null)notes.push(english?'Cannot compare with the previous published version':'이전 발행본과 비교할 수 없음')
 if(previous==='check')notes.push(english?'Check previous deployment':'이전 버전 배포 확인 필요')
 else if(previous&&offline)notes.push(english?'Previous deployment unverified':'이전 버전 배포 미확인')
 else if(previous)notes.push(english?'Previous version deploying':'이전 버전 배포 중')
 if(offline){
  const last=m.checkedAt?(m.lastMatch?labels.published:m.lastPending?labels.uploading:labels.check)+' '+time(m.checkedAt):(english?'No previous check':'확인 기록 없음')
  notes.push((english?'Offline · Last check ':'오프라인 · 마지막 확인 ')+last)
 }
 const notice=notes.join(' · ')
 return {state,label,offline,notice,previous,canRetry:previous==='check'||state==='check'||(offline&&state==='unknown'),
  detail:[times,notice].filter(Boolean).join(' · ')}
}
