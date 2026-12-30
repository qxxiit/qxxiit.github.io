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

export function publicationStatus(p,now=Date.now()){
 const m=p.publication||{}
 if(m.failed)return 'failed'
 if(!p.live)return 'draft'
 if(m.sentAt&&m.result!=='match'){
  if(m.sentAt+deploymentWait<=now)return 'check'
  return 'uploading'
 }
 if(m.different)return 'modified'
 if(m.result==='match'&&m.different===false&&!m.offline)return 'published'
 if(m.result==='waiting'||m.result==='error'||m.different===null)return 'check'
 return 'unknown'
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
 const offline=!!p.live&&(disconnected||m.offline)
 let state=publicationStatus(p,now)
 if(offline&&state==='published')state='unknown'
 const label=offline&&state==='unknown'?(english?'Offline':'오프라인'):labels[state]
 const times=(english?'Mac saved ':'맥 저장 ')+time(m.savedAt||(!p.unsaved&&p.updated))+
  (english?' · Blog updated ':' · 블로그 반영 ')+time(m.reflectedAt)
 let notice=''
 if(offline){
  const last=m.checkedAt?(m.lastMatch?labels.published:m.lastPending?labels.uploading:labels.check)+' '+time(m.checkedAt):(english?'No previous check':'확인 기록 없음')
  notice=(english?'Offline · Last check ':'오프라인 · 마지막 확인 ')+last
 }
 return {state,label,offline,notice,canRetry:state==='check'||(offline&&state==='unknown'),
  detail:[times,notice].filter(Boolean).join(' · ')}
}
