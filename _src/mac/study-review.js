// Only one excerpt per page is mounted. The original, OCR and user changes
// stay independent while switching sources or revisiting a page range.
function studyReview(page,layout,token,label,t,remember,highlight){
 const rows=page.rows
 const view=qxEl('div','studyReview')
 const pending=r=>r.kind==='table'?r.cells.some(line=>line.some(cell=>!cell.checked)):!r.checked&&!r.omit
 const first=rows.findIndex(pending)
 let index=page.index??Math.max(0,first)
 const name=(r,i)=>{
  const summary=r.kind==='table'?t('표','Table')+' '+r.cells.length+' × '+r.cells[0].length:
   r.clip?t('원본 조각','Original clip'):(r.math?.tex??r.text).slice(0,32)
  return (pending(r)?'• ':'')+(i+1)+'  '+summary
 }
 const pick=qxChoices(rows.map((r,i)=>[String(i),name(r,i)]),String(index),value=>show(+value))
 pick.setAttribute('aria-label',label+t(' 위치 선택',' location'))
 const step=(name,n)=>qxAction(name,()=>show((index+n+rows.length)%rows.length))
 const count=qxAction('',()=>{
  for(let offset=1;offset<=rows.length;offset++){
   const i=(index+offset)%rows.length
   if(pending(rows[i])){show(i);break}
  }
 },'studyPending')
 const nav=qxRow(step('‹',-1),pick,step('›',1),count)
 nav.firstChild.setAttribute('aria-label',t('이전 영역','Previous region'))
 nav.children[2].setAttribute('aria-label',t('다음 영역','Next region'))
 const area=qxEl('div','studyArea')
 const accept=qxInput('',{type:'checkbox',checked:!!page.accept})
 accept.onchange=()=>{page.accept=accept.checked;refresh()}
 const hint=qxHint('')
 view.append(nav,area,qxEl('label','studyKeep',accept,t('미확인 인식문도 글자로 넣기','Include unverified text')),hint)
 function refresh(){
  const n=rows.filter(pending).length
  pick.options[index].textContent=name(rows[index],index)
  count.disabled=!n
  count.textContent=n?t('검토 '+n+'곳 ›',n+' to check ›'):t('검토 대기 없음','No flags')
  hint.textContent=page.accept?t('기호와 숫자가 틀릴 수 있습니다.','Symbols and numbers may be incorrect.'):
   page.keep?t('미확인 줄은 원본에만 남고 표의 미확인 칸은 그림으로 유지됩니다.','Unchecked lines stay in the original. Unchecked table cells keep their images.'):
    t('원본을 뺄 때는 미확인 줄과 표를 검토하거나 위 옵션을 선택하세요.','Review unresolved rows and cells or include unverified text before removing the original.')
  remember()
 }
 function editFormula(tex,block,original,done){
  const dialog=openInsert('math',{tex,block,new:true},done)
  if(!dialog||!original)return
  const reference=original.cloneNode(true)
  reference.classList.add('studyReference')
  dialog.querySelector('.ix-body').prepend(reference)
 }
 function table(row){
  const table=qxEl('table','studyGrid')
  for(const [r,values] of row.cells.entries()){
   const tr=qxEl('tr')
   for(const [c,cell] of values.entries()){
    const title=t((r+1)+'행 '+(c+1)+'열','Row '+(r+1)+' column '+(c+1))
    const field=qxInput(cell.text,{placeholder:t('직접 입력','Type here')})
    const td=qxEl('td')
    if(cell.image)td.append(Object.assign(qxEl('img'),{src:cell.image,alt:title}))
    field.setAttribute('aria-label',title)
    const mark=()=>{
     cell.checked=true
     td.classList.add('verified')
     refresh()
    }
    field.oninput=()=>{cell.math=null;cell.text=field.value;mark()}
    if(cell.checked)td.classList.add('verified')
    if(cell.math)field.value=cell.math.tex
    const math=qxAction('∑',()=>editFormula(cell.math?.tex||'',false,td.querySelector('img'),node=>{
     cell.math=node;field.value=node.tex;mark()
    }))
    math.setAttribute('aria-label',title+t(' 수식으로 교정',' edit as math'))
    td.append(qxEl('div','studyCell',field,math));tr.append(td)
   }
   table.append(tr)
  }
  area.append(qxHint(t('원본 아래에 입력한 칸만 글자로 바뀝니다.','Type beneath a cell image to replace it with text.')),qxEl('div','studyGridWrap',table))
 }
 function show(i){
  index=page.index=i
  pick.value=String(i)
  const row=rows[i]
  highlight(row.box)
  area.replaceChildren()
  refresh()
  if(row.kind==='table'){table(row);return}
  const [x,y,w,h]=row.box
  const x0=Math.max(0,x-.014),y0=Math.max(0,y-.008)
  const box=[x0,y0,Math.min(1,x+w+.014)-x0,Math.min(1,y+h+.008)-y0]
  const region={token,number:page.number,box}
  const crop=qxEl('div','studySlice')
  const picture=qxEl('img')
  picture.alt=label+t(' 원본 영역',' original region')
  picture.onload=()=>{
   const aspect=(box[2]*picture.naturalWidth)/(box[3]*picture.naturalHeight)
   crop.style.aspectRatio=String(aspect)
   crop.style.maxWidth=Math.max(1,Math.round(150*aspect))+'px'
  }
  picture.style.width=100/box[2]+'%'
  picture.style.left=-100*box[0]/box[2]+'%'
  picture.style.top=-100*box[1]/box[3]+'%'
  picture.src=page.image;crop.append(picture)
  const input=qxEl('textarea')
  const feedback=qxHint('')
  const isCurrent=()=>input.isConnected&&!view.closest('[inert]')
  const source=qxRow()
  const selected=qxInput('',{type:'checkbox',checked:row.checked})
  const mark=qxEl('label','studyKeep',selected,t('이 줄 사용','Use this line'))
  const editText=()=>{
   row.math=null;row.clip=null;row.omit=false;row.text=input.value
   selected.checked=row.checked=true
   refresh()
  }
  selected.onchange=()=>{row.checked=selected.checked;row.omit=!row.checked;refresh()}
  input.setAttribute('aria-label',label+t(' 대조 편집',' review text'))
  input.value=row.text;input.oninput=editText
  function choice(name,value){
   if(!value)return
   const b=qxAction(name,()=>{input.value=value;editText();input.focus()})
   b.title=value
   source.append(b)
  }
  if(!row.clip&&!row.math&&row.pdf&&row.ocr&&row.pdf!==row.ocr){
   choice(t('PDF 글자','PDF text'),row.pdf)
   choice(t('이미지 인식','OCR'),row.ocr)
  }
  function formula(tex){
   editFormula(tex,true,crop,node=>{
    if(!isCurrent())return
    row.math=node;row.clip=null;row.omit=false;row.checked=true;show(index)
   })
  }
  const math=qxAction(t('줄 전체를 수식으로','Replace line with math'),()=>formula(row.math?.tex||''))
  const actions=qxRow(math)
  if(layout.formula){
   const ai=qxAction(t('맥에서 수식 읽기','Read math on Mac'),async()=>{
    ai.disabled=true
    feedback.textContent=t('선택한 영역을 읽는 중…','Reading the selected region…')
    try{
     const tex=await api('studyPDFFormula',region)
     if(!isCurrent()||document.querySelector('dialog[open]:not(.studyImport)'))return
     if(!tex)throw Error()
     feedback.textContent=t('후보를 원본과 대조하세요.','Check the suggestion against the original.')
     formula(tex)
    }catch{feedback.textContent=t('판독하지 못했어요. 직접 교정하세요.','Could not read the expression. Enter it manually.')}
    finally{ai.disabled=false}
   })
   actions.append(ai)
  }
  if(!row.math&&!row.clip&&!layout.ocrFailed){
   const retry=qxAction(t('확대 인식','Rescan'),async()=>{
    retry.disabled=true
    const before=input.value
    feedback.textContent=t('이 영역을 확대해 읽는 중…','Reading at higher resolution…')
    try{
     const text=await api('studyPDFRescan',region)
     if(!isCurrent())return
     if(!text||text===before){feedback.textContent=t('다른 결과가 없습니다.','No alternative found.');return}
     const apply=qxAction(t('이 결과 사용','Use result'),()=>{input.value=text;editText();feedback.replaceChildren()})
     feedback.replaceChildren(qxEl('div','studyAlternative',text),apply)
    }catch{feedback.textContent=t('다시 읽을 수 없습니다.','Could not rescan.')}
    finally{retry.disabled=false}
   })
   actions.append(retry)
  }
  const clip=qxAction(t('원본 조각 사용','Use image clip'),async()=>{
   if(!page.keep){feedback.textContent=t('원본 포함을 먼저 켜세요.','Enable the original image first.');return}
   clip.disabled=true
   try{
    const src=await api('studyPDFCrop',region)
    if(!isCurrent()||!page.keep)return
    row.math=null;row.clip=src;row.omit=false;row.checked=true;show(index)
   }catch{feedback.textContent=t('영역을 읽지 못했습니다.','Could not read this region.')}
   finally{clip.disabled=false}
  })
  if(!row.clip)actions.append(clip)
  if(row.math||row.clip){
   actions.append(qxAction(t('글자로 복귀','Back to text'),()=>{
    row.math=null;row.clip=null;row.checked=!row.reason;show(index)
   }))
   input.value=row.math?.tex||t('이 영역을 그림으로 넣습니다.','This region will be inserted as an image.')
   input.readOnly=true
  }else source.append(mark)
  const type=row.kind==='note'?t('입력한 주석','Typed annotation'):row.reason==='symbols'?t('기호·숫자 대조','Check symbols and numbers'):
   row.reason?t('인식문 확인','Check recognition'):t('원본 대조','Compare with source')
  area.append(qxEl('strong','studyType',type),crop,source,input,actions,feedback)
 }
 show(index)
 return {view,refresh,show}
}
