import {studyBlocks,studyRows} from './study-layout.js'
import {validateRich} from '../assets/rich.mjs'

// Source images are ordinary manuscript images only if explicitly kept.
// Neither raw PDF data nor alternate OCR versions go into the draft.
export function studyDraft(name,pages,english=false){
 const children=[]
 for(const page of pages){
  const title=(english?'Page ':'필기 ')+page.number+(english?'':'쪽')
  if(!Number.isSafeInteger(page.number)||page.number<1)throw Error('pdfPage')
  const text=page.text.trim().replace(/\r\n?/g,'\n').replace(/\0/g,'')
  if(!page.keep&&!text&&page.active!=='review')throw Error('pdfEmpty')
  children.push({tag:'h2',children:[title]})
  if(page.keep){
   if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(page.image))throw Error('pdfPage')
   children.push({tag:'p',children:[{tag:'img',src:page.image,width:100,alt:page.alt.trim().slice(0,500)||title}]})
  }
  if(page.active==='review'){
   const blocks=studyBlocks(page,title)
   if(!blocks.length&&!page.keep)throw Error('pdfEmpty')
   children.push(...blocks)
   continue
  }
  for(const paragraph of text.split(/\n{2,}/)){
   const parts=paragraph.split('\n').flatMap((line,i)=>i?[{tag:'br'},line]:[line])
   children.push({tag:'p',children:parts})
  }
 }
 if(!pages.length)throw Error('pdfEmpty')
 const body=JSON.stringify(validateRich({v:1,children}))
 if(new TextEncoder().encode(body).length>24000000)throw Error('pdfSize')
 return {title:name.replace(/\.pdf$/i,'').trim().slice(0,150),format:'rich',body,secret:true}
}
const studyText=(ko,en)=>window.editorLanguage==='en'?en:ko
function studyProblem(code){
 const messages={
  pdfReview:['미확인 영역을 확인하거나 원본 포함을 켜세요.','Review pending regions or keep the source image.'],
  pdfTextSize:['한 쪽의 텍스트가 2MB를 넘습니다. PDF 페이지를 나눠 주세요.','One page exceeds 2 MB of text. Split the PDF page first.'],
  pdfInvalid:['PDF를 읽지 못했어요. Goodnotes에서는 PDF로 내보내세요.','Cannot open this PDF. Export your Goodnotes file as PDF first.'],
  pdfLocked:['암호로 잠긴 PDF입니다. 잠금이 해제된 사본을 선택하세요.','Choose an unlocked PDF.'],
  pdfRestricted:['복사 권한이 없는 PDF입니다.','This PDF does not allow copying.'],
  pdfEmpty:['모든 쪽에 원본 이미지나 편집할 글이 필요합니다.','Keep an image or text on every page.'],
  pdfSize:['원고가 24MB를 넘어요. 페이지 범위를 줄이거나 일부 원본을 빼 주세요.','Draft exceeds 24 MB. Choose fewer pages or omit some page images.'],
  pdfRange:['가져올 범위를 확인하세요. 한 번에 최대 20쪽입니다.','Check the page range. Import up to 20 pages at a time.']
 }
 return studyText(...(messages[code]||['필기를 읽지 못했어요. 범위를 바꿔 다시 시도하세요.','Could not read these pages. Try a different range.']))
}
async function importStudy(file,commit){
 const t=studyText
 if(!file.size||file.size>48000000)throw Error(t('48MB 이하 PDF를 선택하세요.','Choose a PDF up to 48 MB.'))
 let info
 try{info=await api('studyPDFOpen',{data:(await asDataURL(file)).split(',')[1]})}
 catch(e){throw Error(studyProblem(e.message))}
 try{return await reviewStudy(file.name,info,commit)}
 finally{await api('studyPDFClose',{token:info.token}).catch(()=>{})}
}
function reviewStudy(name,{token,total},commit){
 return new Promise(resolve=>{
  const t=studyText
  const dialog=qxEl('dialog','qxInsert studyImport'),content=qxEl('div','ix-body'),pageList=qxEl('div','studyPages')
  const status=qxEl('div','ix-error')
  status.setAttribute('role','status')
  const from=qxInput(1,{type:'number',min:1,max:total}),to=qxInput(Math.min(total,5),{type:'number',min:1,max:total})
  const pages=[],edits=new Map()
  let running=false,cancelled=false,savingStudy=false
  const finish=result=>{cancelled=true;dialog.close();dialog.remove();resolve(result)}
  const cancel=qxAction(t('취소','Cancel'),()=>finish(null))
  const save=qxAction(t('비공개 초안 만들기','Create private draft'),async()=>{
   let draft
   try{draft=studyDraft(name,pages,window.editorLanguage==='en')}
   catch(e){status.textContent=studyProblem(e.message);return}
   savingStudy=save.disabled=cancel.disabled=content.inert=true
   status.textContent=t('저장 중…','Saving…')
   try{finish(await commit(draft))}
   catch(error){
    status.textContent=error.message||t('저장하지 못했습니다. 다시 시도하세요.','Could not save. Try again.')
    savingStudy=save.disabled=cancel.disabled=content.inert=false
   }
  },'ix-ok')
  function pageRow(data){
   const label=t(data.number+'쪽','Page '+data.number)
   const text=qxEl('textarea'),img=qxEl('img'),keep=qxInput('',{type:'checkbox',checked:true})
   const alt=qxInput('',{maxLength:500,placeholder:t('그림의 핵심 내용을 설명하세요','Describe the illustration')})
   const cached=edits.get(data.number)
   const rows=cached?.rows??studyRows(data.layout)
   const variants=cached?.variants||{layer:data.layer,ocr:data.ocr}
   const choices=[]
   if(rows.length)choices.push(['review',t('원본 대조','Review')])
   if(data.layer)choices.push(['layer',t('PDF 텍스트','PDF text')])
   if(data.ocr&&data.ocr.trim()!==data.layer.trim())choices.push(['ocr',t('이미지 인식','OCR')])
   const useful=data.layout?.hidden||data.layout?.tables?.length||data.layout?.notes?.length||!data.layer
   const initial=rows.length&&useful?'review':data.layer?'layer':'ocr'
   const page={number:data.number,image:data.image,keep:true,alt:'',active:initial,rows,variants,...cached}
   page.text=variants[page.active]||''
   pages.push(page)
   keep.checked=page.keep;alt.disabled=!page.keep;alt.value=page.alt
   const remember=()=>edits.set(data.number,{alt:page.alt,keep:page.keep,active:page.active,rows,variants,index:page.index,accept:page.accept})
   img.src=page.image;img.alt=label;img.loading='lazy'
   const marker=qxEl('span','studyMarker')
   marker.hidden=true
   const sheet=qxEl('div','studySheet',img,marker)
   // Scroll the source pane only. Moving the whole dialog here would also
   // move the field where the user is typing the correction.
   const revealMarker=()=>requestAnimationFrame(()=>{
    if(marker.hidden||!marker.isConnected||!img.naturalWidth)return
    const bounds=enlarge.getBoundingClientRect(),mark=marker.getBoundingClientRect()
    if(mark.top<bounds.top||mark.bottom>bounds.bottom)
     enlarge.scrollTop+=mark.top-bounds.top-Math.max(0,(bounds.height-mark.height)/2)
    if(mark.left<bounds.left||mark.right>bounds.right)
     enlarge.scrollLeft+=mark.left-bounds.left-Math.max(0,(bounds.width-mark.width)/2)
   })
   img.onload=revealMarker
   const zoom=qxAction(t('확대','Zoom in'),()=>{
    const large=sheet.classList.toggle('large')
    zoom.textContent=large?t('축소','Zoom out'):t('확대','Zoom in')
    zoom.setAttribute('aria-pressed',String(large))
    revealMarker()
   })
   zoom.setAttribute('aria-label',label+t(' 원본 확대 또는 축소',' toggle original size'))
   const enlarge=qxEl('div','studyImage',sheet)
   enlarge.tabIndex=0
   const highlight=box=>{
    marker.hidden=!box
    if(!box)return
    const [x,y,w,h]=box.map(value=>value*100+'%')
    Object.assign(marker.style,{left:x,top:y,width:w,height:h})
    revealMarker()
   }
   const note=qxEl('div','studyEdit')
   const heading=qxEl('strong','',label)
   text.placeholder=t('인식한 글이 없으면 여기에 직접 쓰세요.','No recognized text. Write here.')
   text.setAttribute('aria-label',label+t(' 편집본',' edited text'))
   text.oninput=()=>{variants[page.active]=page.text=text.value;remember()}
   alt.oninput=()=>{page.alt=alt.value;remember()}
   const row=qxRow(heading,zoom)
   const panel=qxEl('div','studyPanel')
   let review
   const select=next=>{
    page.active=next
    page.text=text.value=variants[next]||''
    if(next==='review')review=studyReview(page,data.layout,token,label,t,remember,highlight)
    else {review=null;highlight(null)}
    panel.replaceChildren(next==='review'?review.view:text)
    remember()
   }
   img.onclick=e=>{
    if(!review){zoom.click();return}
    const rect=img.getBoundingClientRect()
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height
    const targets=rows.map(({box:[l,u,w,h]},index)=>({index,area:w*h,inside:x>=l-.006&&x<=l+w+.006&&y>=u-.004&&y<=u+h+.004}))
     .filter(item=>item.inside).sort((a,b)=>a.area-b.area)
    if(targets.length)review.show(targets[0].index)
    else zoom.click()
   }
   keep.onchange=()=>{page.keep=keep.checked;alt.disabled=!page.keep;review?.refresh();remember()}
   if(choices.length>1){
    const choice=qxChoices(choices,page.active,select)
    choice.setAttribute('aria-label',label+t(' 텍스트 선택',' text source'));row.append(choice)
   }else row.append(qxHint(choices[0]?.[1]||t('원본만 인식됨','Image only')))
   if(data.layout?.ocrFailed)row.append(qxHint(t('이미지 인식 불가','OCR unavailable')))
   select(page.active)
   note.append(row,panel,qxEl('label','studyKeep',keep,t('원본 이미지도 본문에 포함','Keep original image in draft')),qxLabel(t('대체 설명','Alt text'),alt))
   pageList.append(qxEl('section','studyPage',enlarge,note))
  }
  function reset(){save.disabled=true;pages.length=0;pageList.replaceChildren();status.textContent=''}
  const read=qxAction(t('필기 읽기','Read pages'),async()=>{
   if(running)return
   const start=Number(from.value),end=Number(to.value)
   if(![start,end].every(Number.isInteger)||start<1||end>total||end<start||end-start>=20){status.textContent=studyProblem('pdfRange');return}
   reset();running=from.disabled=to.disabled=read.disabled=true
   try{
    for(let n=start;n<=end;n++){
     status.textContent=t('맥에서 인식 중 ','Recognizing locally ')+(n-start+1)+' / '+(end-start+1)
     const page=await api('studyPDFPage',{token,number:n})
     if(cancelled)return
     pageRow(page)
    }
    save.disabled=false;status.textContent=t('수식과 손글씨를 확인하세요.','Check formulas and handwriting.')
    read.disabled=true
   }catch(e){status.textContent=studyProblem(e.message)}
   finally{running=from.disabled=to.disabled=false;read.disabled=pages.length===end-start+1}
  })
  from.oninput=to.oninput=()=>{save.disabled=true;read.disabled=false;status.textContent=t('범위를 적용하려면 필기 읽기를 누르세요.','Select Read pages to apply this range.')}
  save.disabled=true
  dialog.onclose=()=>{cancelled=true;dialog.remove();resolve(null)}
  dialog.oncancel=e=>{e.preventDefault();if(!savingStudy)finish(null)}
  dialog.setAttribute('aria-label',t('필기 PDF 가져오기','Import PDF notes'))
  content.append(qxRow(qxLabel(t('시작 쪽','From'),from),qxLabel(t('끝 쪽','To'),to),qxHint(t('전체 '+total+'쪽',total+' pages')),read),
   qxHint(t('원본 대조에서 글자나 표를 누르면 해당 영역으로 이동합니다. 가려진 글자와 개인정보를 발행 전에 확인하세요.',
   'In Review, click a line or table on the original to inspect it. Check for hidden text and personal details before publishing.')),pageList)
  dialog.append(qxEl('div','ix-head',qxEl('h2','',t('필기 PDF 가져오기','Import PDF notes'))),content,qxEl('div','ix-foot',status,cancel,save))
  document.body.append(dialog);dialog.showModal();read.focus()
 })
}

// Keep a representative extract available when the system model is disabled,
// downloading, or cannot answer. Mark the source and require explicit approval.
export function studyExtract(text,title=''){
 const terms=s=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu)||[])
 const topic=terms(title)
 const sentences=text.replace(/\$\$[\s\S]*?\$\$|\$[^\n$]*\$/g,' □ ').split(/(?<=[.!?。])\s+/u)
 const stat=new Map(),rows=[]
 for(const s of sentences.slice(0,1800)){
  if(s.length<12||s.length>160||/[□\\{}]|https?:|^(\d+\.|#)|[#*|]/.test(s))continue
  const words=terms(s)
  if(words.size<3)continue
  rows.push({s,words})
  for(const word of words)stat.set(word,(stat.get(word)||0)+1)
 }
 for(const row of rows)row.score=[...row.words].reduce((n,w)=>n+(topic.has(w)?4:0)+Math.log(stat.get(w)),0)/Math.sqrt(row.words.size)
 return rows.sort((a,b)=>b.score-a.score)[0]?.s||''
}
async function localSummaryCandidate(source,title,fallback,isCurrent){
 const t=studyText
 const text=libraryText(source)
 if(!text)throw Error(t('본문을 먼저 작성하세요.','Write some text first.'))
 const sample=text.length<=1500?text:[0,Math.floor(text.length/2)-247,text.length-495].map(i=>text.slice(i,i+495)).join('\n…\n')
 const answer=await api('studySummary',{text:sample,english:window.editorLanguage==='en'})
 if(!isCurrent()||document.querySelector('dialog[open]'))return null
 const automated=typeof answer==='string'&&answer.trim()&&answer.length<=160&&!/[\\$#{}]|https?:|[\r\n]/.test(answer)
 const candidate=automated?answer.trim():studyExtract(text,title)||fallback
 if(!candidate)throw Error(t('사용 가능한 요약 후보가 없습니다.','No summary suggestion available.'))
 return new Promise(resolve=>{
  const dialog=qxEl('dialog','qxInsert studySummary')
  const input=qxEl('textarea')
  input.rows=4;input.value=Array.from(candidate).slice(0,160).join('');input.maxLength=160
  const caption=t('요약 후보','Suggested summary')
  dialog.setAttribute('aria-label',caption)
  const explanation=automated?t('Mac의 기기 내 AI가 제안했습니다. 공개 전에 사실관계를 검토하세요.','Suggested by on-device AI. Check the facts before publishing.'):
   t('기기 내 AI 응답을 사용할 수 없어 본문에서 문장을 골랐습니다.','On-device AI is unavailable. This sentence was selected from your text.')
  const save=qxAction(t('요약에 적용','Use summary'),()=>{resolve(input.value.trim());dialog.close()},'ix-ok')
  dialog.onclose=()=>{dialog.remove();resolve(null)}
  input.oninput=()=>{save.disabled=!input.value.trim()}
  dialog.append(qxEl('div','ix-head',qxEl('h2','',caption)),qxEl('div','ix-body',qxHint(explanation),qxLabel(t('검색 및 공유 설명','Search and sharing description'),input)),qxEl('div','ix-foot',qxAction(t('취소','Cancel'),()=>dialog.close()),save))
  document.body.append(dialog);dialog.showModal();input.focus()
 })
}
