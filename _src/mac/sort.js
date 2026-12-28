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
