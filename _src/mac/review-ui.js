// This panel and its request token belong to one document's WebView. Never
// broadcast the review to other tabs or insert manuscript text as HTML.
const publicationReviewPanel=(()=>{
 let request=0,review=null
 function clear(){
  request++
  review=null
  el('publicationReview').replaceChildren()
  el('send').disabled=false
 }
 function paint(){
  if(!review)return
  const root=el('publicationReview')
  const tr=(ko,en)=>window.editorLanguage==='en'?en:ko
  const create=(tag,text)=>{
   const node=document.createElement(tag)
   if(text!=null)node.textContent=text
   return node
  }
  const previous=root.children[0]
  const expanded=previous?.open??(innerHeight>=680&&!current?.secret)
  root.replaceChildren()
  const message={
   loading:tr('마지막 발행본과 비교 중…','Comparing with the last version sent…'),
   first:tr('처음 발행하는 글입니다.','This is the first publication of this post.'),
   same:tr('마지막으로 보낸 원고와 같습니다.','The manuscript matches the last version sent.'),
   unavailable:tr('이 Mac에 마지막 발행본이 없어 변경 내용을 비교할 수 없어요.','No verified copy of the last publication is available on this Mac.'),
   error:tr('원고를 확인하지 못했어요. 닫고 글을 다시 열어 주세요.','Could not check the manuscript. Close this dialog and reopen the post.')
  }
  if(review.kind!=='changes'){
   root.append(create('span',message[review.kind]))
   return
  }
  const names={
   title:tr('제목','Title'),visibility:tr('공개 범위','Visibility'),slug:tr('주소','URL'),
   date:tr('발행일','Date'),subject:tr('주제','Subject'),tag:tr('분류','Category'),
   summary:tr('요약','Summary'),keywords:tr('키워드','Keywords'),series:tr('시리즈','Series'),
   part:tr('회차','Part'),showToc:tr('목차','Contents'),showHits:tr('조회수','Views'),
   readBefore:tr('먼저 읽기','Read first'),readNext:tr('이어 읽기','Read next'),
   format:tr('본문 형식','Format'),body:tr('본문','Body')
  }
  const options={public:tr('공개','Public'),protected:tr('보호','Protected'),private:tr('비공개','Private'),
   rich:tr('서식 편집','Rich text'),text:tr('일반 텍스트','Plain text'),markdown:'Markdown'}
  function value(field,v){
   if(field==='visibility'||field==='format')return options[v]
   if(Array.isArray(v))return v.join(', ')
   if(typeof v==='boolean')return v?tr('켬','On'):tr('끔','Off')
   return v
  }
  const details=create('details'),summary=create('summary'),table=create('dl')
  details.open=expanded
  const fields=review.changes.map(c=>names[c.field])
  if(review.body)fields.push(names.body)
  summary.append(create('strong',tr('마지막 발행본과 비교','Changes since last sent')),
   create('span',fields.slice(0,3).join(' · ')+(fields.length>3?' +'+(fields.length-3):'')))
  function addPair(box,values){
   values.forEach((v,i)=>{
    if(v==null)return
    const row=create('div')
    row.className=i?'after':'before'
    row.append(create('b',i?tr('이번','New'):tr('이전','Old')),create('span',v||tr('(빈 줄)','(blank line)')))
    box.append(row)
   })
  }
  for(const {field,values} of review.changes){
   const box=create('dd')
   table.append(create('dt',names[field]),box)
   if(field==='readBefore'||field==='readNext'){
    const [a,b]=values
    box.textContent=!a?tr('링크 추가','Link added'):!b?tr('링크 삭제','Link removed'):tr('연결 대상 변경','Link target changed')
   }else addPair(box,values.map(v=>value(field,v)||tr('없음','None')))
  }
  if(review.body){
   const box=create('dd')
   table.append(create('dt',tr('본문 발췌','Excerpts')),box)
   if(review.body.images){
    const [from,to]=review.body.images
    box.append(create('div',from===to?tr('이미지 교체 또는 순서 변경','Images replaced or reordered'):
     tr('이미지 '+from+'장 → '+to+'장','Images '+from+' → '+to)))
   }
   if(review.body.nonText){
    if(!review.body.images)box.textContent=tr('표시할 텍스트 차이가 없어요. 서식, 링크, 그림 또는 데모를 확인하세요.','No text difference to display. Check formatting, links, images or demos.')
   }else{
    for(const sample of review.body.samples)addPair(box,sample)
    if(review.body.excerpt)box.append(create('small',tr('변경된 부분 중 일부만 표시합니다.','Showing a selection of the changes.')))
   }
  }
  details.append(summary,table)
  root.append(details)
 }
 async function open(owner){
  const token=++request,rev=owner.rev||0,serial=version
  review={kind:owner.pendingVisibility?'unavailable':owner.live?'loading':'first'}
  el('send').disabled=review.kind==='loading'
  paint()
  if(review.kind!=='loading')return
  let result
  try{result=await api('reviewPublication',{key:owner.key,rev})}catch{result=null}
  if(request!==token||!el('confirm').open||owner!==current)return
  const valid=(owner.rev||0)===rev&&serial===version&&!dirty&&['same','unavailable','changes'].includes(result?.kind)
  review=valid?result:{kind:'error'}
  paint()
  el('send').disabled=!valid
 }
 window.reviewLanguageChanged=paint
 return {open,clear}
})()
