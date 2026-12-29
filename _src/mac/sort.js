const manuscriptCollator=new Intl.Collator('ko-KR',{numeric:true,sensitivity:'base'})

export function manuscriptTitle(row){
 return row.title?.trim()||row.suggestedTitle?.trim()||''
}

// Order a view, not the engine's list. "이어서 쓰기" always needs the most recent draft.
export function sortManuscripts(rows,order){
 const byTitle=(a,b)=>{
  const x=manuscriptTitle(a),y=manuscriptTitle(b)
  return Number(!x)-Number(!y)||manuscriptCollator.compare(x,y)
 }
 // The date field is an ISO calendar day, including the day chosen for a
 // draft. A temporarily cleared field belongs last in either direction.
 const byDate=(a,b)=>Number(!a.date)-Number(!b.date)||
  (order==='oldest'?1:-1)*String(a.date||'').localeCompare(b.date||'')
 const byEdit=(a,b)=>(b.updated||0)-(a.updated||0)
 const [first,second,third]=order==='title'?[byTitle,byDate,byEdit]:
  order==='newest'||order==='oldest'?[byDate,byEdit,byTitle]:[byEdit,byDate,byTitle]
 return [...rows].sort((a,b)=>first(a,b)||second(a,b)||third(a,b)||a.key.localeCompare(b.key))
}

// The editor's 분류 field is tag. A subject or privacy scope isn't a category.
// The empty key stays distinct even if someone names a category "미분류".
export function manuscriptGroups(rows,order){
 const groups=new Map()
 for(const row of rows){
  const name=(row.tag||'').normalize().trim().replace(/\s+/g,' '),key=name.toLowerCase()
  if(!groups.has(key))groups.set(key,{key,name,rows:[]})
  groups.get(key).rows.push(row)
 }
 return [...groups.values()].sort((a,b)=>Number(!a.key)-Number(!b.key)||
  manuscriptCollator.compare(a.key,b.key)||a.key.localeCompare(b.key))
  .map(group=>({...group,rows:sortManuscripts(group.rows,order)}))
}
