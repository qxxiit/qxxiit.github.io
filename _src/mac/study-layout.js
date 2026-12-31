// Reading-order merge. Coordinates are fractions of the rendered crop box,
// measured from its top left. Only a chosen value may enter the manuscript.
const studyMid=(b,axis)=>b[axis]+b[axis+2]/2
function studyUnion(a,b){
 const x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1])
 return [x,y,Math.max(a[0]+a[2],b[0]+b[2])-x,Math.max(a[1]+a[3],b[1]+b[3])-y]
}
function studyOverlap(a,b,axis){
 return Math.max(0,Math.min(a[axis]+a[axis+2],b[axis]+b[axis+2])-Math.max(a[axis],b[axis]))
}
const studyCompact=s=>s.normalize('NFKC').replace(/\s/g,'')
function studyGeometry(a,b){
 const x=studyOverlap(a,b,0)/Math.min(a[2],b[2])
 const y=studyOverlap(a,b,1)/Math.min(a[3],b[3])
 const delta=Math.abs(studyMid(a,1)-studyMid(b,1))/Math.max(a[3],b[3])
 return x>=.38&&y>=.28&&delta<=.62?x+y-delta:0
}
function studyLineScore(text){
 const c=studyCompact(text)
 const count=re=>(c.match(re)||[]).length
 return (count(/[가-힣]/g)*2+count(/[a-zA-Z]/g)*.4+count(/\d/g)*.25
  -count(/[ぁ-ヿ\uFFFD]/g)*3-count(/\p{Script=Han}/gu)*1.5
  -count(/[A-Z]{4,}/g)*1.5-count(/[a-z][A-Z][a-z]/g))/Math.max(6,c.length)
}
function studyAmbiguous(value){
 // These cues trigger review. Never infer missing operators or rewrite numbers.
 return /[=±<>≤≥≠∑∏∫∞√≈∂∇∗^_{}|×÷→←α-ωΑ-Ω]|\w\s*\([^)]{1,12}\)|\d\s*[/+*-]\s*\w/u.test(value)
}
function studyGarbled(text){
 // Reject broken brackets and mixed tokens such as digits embedded in
 // words. These are common in OCR of diagrams, not proof of an equation.
 const stack=[]
 for(const ch of text){
  if('([{'.includes(ch))stack.push(ch)
  const at=')]}'.indexOf(ch)
  if(at>=0&&stack.pop()!=='([{'[at])return true
 }
 if(stack.length||/[\uFFFD]|[A-Z]{4,}\s+[A-Z]{3,}|[a-z][A-Z][a-z]|[a-zA-Z]\d+[a-zA-Z]|[a-z][A-Z]{2}/.test(text))return true
 if(/[ぁ-ヿ\p{Script=Han}]/u.test(text)&&/[A-Za-z]{3}/.test(text))return true
 if(/\w[*#&@%]|[*#&@%]\w|\.\.|[A-Za-z]{15,}/.test(text))return true
 return studyLineScore(text)<.12
}
function studyCombine(layer,scan,hidden){
 const pdf=layer?.text||'',ocr=scan?.text||''
 const box=layer&&scan?studyUnion(layer.box,scan.box):(layer||scan).box
 let text=pdf||ocr
 const agree=studyCompact(pdf)===studyCompact(ocr)
 // Respect born-digital PDF text. Handwritten PDF layers can be guesses
 // even when the PDF text API returns a perfectly valid string.
 if(hidden&&ocr&&pdf&&!agree){
  const score=studyLineScore(ocr)-studyLineScore(pdf)
  const confidence=scan.confidence??1
  const clearer=score>.08||studyGarbled(pdf)&&!studyGarbled(ocr)
  const comparable=score>=-.06&&ocr.length>=pdf.length*.8&&!/^[A-Z][a-z ]+[.]$/.test(pdf)
  if(confidence>=.5&&(clearer||comparable&&!studyGarbled(ocr)))text=ocr
 }
 const machine=!pdf||hidden
 const difference=pdf&&ocr&&!agree
 const sig=s=>studyCompact(s).match(/[\d=<>±≤≥≠+−∑∫∞^_α-ωΑ-Ω]+/gu)?.join(' ')||''
 const conflict=difference&&sig(pdf)!==sig(ocr)
 const math=studyAmbiguous(pdf)||studyAmbiguous(ocr)
 const noise=studyGarbled(text)||scan?.confidence<.5||difference&&studyLineScore(text)<.35
 const reason=!machine?'':math||conflict?'symbols':noise?'uncertain':''
 return {kind:'line',pdf,ocr,box,text,reason,checked:!reason}
}
// Join fragments split by PDFKit within one line without crossing columns.
function studyJoin(parts){
 const sorted=parts.slice().sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0])
 const rows=[]
 for(const item of sorted){
  const b=item.box
  const line=rows.slice(-6).findLast(row=>{
   const a=row.box,h=Math.min(a[3],b[3])
   const gap=Math.max(a[0]-b[0]-b[2],b[0]-a[0]-a[2])
   return Math.abs(studyMid(a,1)-studyMid(b,1))<h*.37&&gap<Math.min(.04,h*2)&&gap>-.015
  })
  if(line){
   line.parts.push(item)
   line.box=studyUnion(line.box,b)
  }else rows.push({parts:[item],box:b})
 }
 return rows.map(({parts,box})=>({box,text:parts.sort((a,b)=>a.box[0]-b.box[0]).map(v=>v.text).join(' ')}))
}
export function studyRows(layout){
 if(!layout)return []
 const {pdf=[],vision=[],notes=[],tables=[],hidden=false}=layout
 const inside=(a,b)=>studyOverlap(a,b,0)*studyOverlap(a,b,1)>.68*a[2]*a[3]
 const keep=line=>!tables.some(t=>inside(line.box,t.box))&&!notes.some(n=>
   inside(line.box,n.box)&&studyCompact(n.text).includes(studyCompact(line.text)))
 const lines=studyJoin(pdf.filter(keep))
 const scans=vision.filter(keep)
 const matches=new Map(),used=new Set()
 for(const line of lines){
  let best=0,target
  for(const scan of scans){
   const score=studyGeometry(line.box,scan.box)
   if(score>best){target=scan;best=score}
  }
  if(target){
   if(!matches.has(target))matches.set(target,[])
   matches.get(target).push(line)
   used.add(line)
  }
 }
 const rows=[]
 for(const scan of scans){
  const matched=matches.get(scan)
  if(matched){
   const layer={text:matched.map(l=>l.text).join(' '),box:matched.map(l=>l.box).reduce(studyUnion)}
   rows.push(studyCombine(layer,scan,hidden))
  }else if(hidden||!pdf.length||!lines.some(line=>inside(scan.box,line.box))){
   rows.push(studyCombine(null,scan,hidden))
  }
 }
 for(const line of lines)if(!used.has(line))rows.push(studyCombine(line,null,hidden))
 for(const note of notes)rows.push({kind:'note',text:note.text,box:note.box,checked:true})
 for(const grid of tables){
  const cells=grid.rows.map((row,i)=>row.map((text,j)=>({
   text,box:grid.cells[i][j],image:grid.images?.[i]?.[j],checked:false
  })))
  rows.push({kind:'table',box:grid.box,cells,checked:false,reason:'table'})
 }
 rows.sort((a,b)=>a.box[1]-b.box[1]||a.box[0]-b.box[0])
 return rows
}

function studyJPEG(src,alt){
 if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))throw Error('pdfPage')
 return {tag:'img',src,width:100,alt}
}
export function studyBlocks(page,title){
 const paragraphs=[]
 for(const row of page.rows){
  if(row.kind==='table'){
   const tr=row.cells.map((cells,r)=>({tag:'tr',children:cells.map((cell,c)=>{
    // A failed crop must not silently turn an unverified guess into text.
    const image=!cell.checked&&(!page.accept||!cell.text.trim())
    if(image&&(!page.keep||!cell.image))throw Error('pdfReview')
    if(cell.math)return {tag:'td',children:[{tag:'math',tex:cell.math.tex,block:false}]}
    const content=image?studyJPEG(cell.image,title+' · '+(r+1)+' × '+(c+1)):cell.text
    return {tag:'td',children:[content]}
   })}))
   paragraphs.push({tag:'table',children:[{tag:'tbody',children:tr}]})
   continue
  }
  if(row.omit)continue
  if(row.clip){
   if(!page.keep)throw Error('pdfReview')
   paragraphs.push({tag:'p',children:[studyJPEG(row.clip,title)]})
  }else if(row.math){
   paragraphs.push({tag:'p',children:[{tag:'math',tex:row.math.tex,block:row.math.block}]})
  }else if(row.checked||page.accept){
   const text=row.text.trim().replace(/\r\n?/g,'\n').replace(/\0/g,'')
   if(text)paragraphs.push({tag:'p',children:text.split('\n').flatMap((l,i)=>i?[{tag:'br'},l]:[l])})
  }else if(!page.keep)throw Error('pdfReview')
 }
 return paragraphs
}
