// Match the old display label as well as its slug so a subsequent author
// rename always wins. Neither the source document nor its RSS title changes.
const archiveLabels=new Map([
 ['tistory-73',['Final Exam Note (Lec8-16)','Artificial Intelligence · Final exam notes, lectures 8–16']],
 ['tistory-72',['Final Exam Note','Signal Processing · Final exam notes']],
 ['tistory-32',['Final Exam Note (Lec.6-9)','Automata and Formal Languages · Final exam notes, lectures 6–9']],
 ['tistory-31',['Final Exam Note (Lec.12-17)','Discrete Mathematics · Final exam notes, lectures 12–17']],
 ['tistory-30',['Final Exam Note (Lec.8-12, Ex.5-7)','Software Construction · Final exam notes, lectures 8–12 and exercises 5–7']],
 ['tistory-24',['Exam Note (Lec1-Lec21, hw01-hw04)','Applied Linear Algebra · Exam notes, lectures 1–21 and homework 1–4']],
 ['tistory-39',['9/20 SMP','Bits, integers and base conversion']],
 ['tistory-46',['9/29 SMP','Floating-point representation and precision']],
 ['tistory-49',['10/6 SMP','From C to x86 assembly']],
 ['tistory-62',['10/13 SMP','Condition codes and control flow']],
 ['tistory-38',['블로그 스킨 가이드','티스토리 Book Club 스킨 가이드']],
 ['tistory-1',['First Post','First post on Tistory']]
])
export function displayPost(p){
 const pair=archiveLabels.get(p.slug)
 return pair&&p.title===pair[0]?{...p,title:pair[1],aliases:[...(p.aliases||[]),p.title]}:p
}

// Missing settings follow "Read next"; [] deliberately hides the section.
// A computed heading never gets saved as a stale copy of a post's title.
export function automaticGuides(notes,next){
 const visible=new Set(notes.map(p=>p.slug)),links=new Map(),targets=new Set()
 for(const {slug} of notes){
  const dest=next(slug)
  if(dest!==slug&&visible.has(dest)){links.set(slug,dest);targets.add(dest)}
 }
 const groups=[]
 for(const start of links.keys()){
  if(targets.has(start))continue
  const seen=new Set()
  for(let key=start;key&&!seen.has(key);key=links.get(key))seen.add(key)
  groups.push({title:'',posts:[...seen]})
 }
 return groups.sort((a,b)=>b.posts.length-a.posts.length)
}
export function guideHeading(first){
 return first?[first.tag,first.title].filter(Boolean).join(' · '):''
}
export function resolveGuides(notes,next,custom){
 const lookup=new Map(notes.map(p=>[p.slug,p]))
 const visible=[]
 for(const group of custom??automaticGuides(notes,next)){
  const posts=group.posts.map(slug=>lookup.get(slug)).filter(Boolean)
  if(posts.length)visible.push({title:group.title.trim()||guideHeading(posts[0]),posts})
 }
 return visible
}
