import {richText,validateRich} from '../assets/rich.mjs'

// The old Mac editor could mark untouched Markdown as plain text. Only
// recognize this in the original imported collection, not new .txt drafts.
export function migratedSource(doc){
 return doc.format==='text'&&doc.fixed&&/^(?:[ps]\d\d|a-.*)$/.test(doc.key)&&
  /^#{1,6}\s+.+$/m.test(doc.body)&&(/^\s*\|.*\|[\t ]*$/m.test(doc.body)||/!\[[^\]]*\]\(\.\/media\//.test(doc.body))
}

// Shared by the native library and the WebKit editor. Suggestions never
// replace a manuscript line or change the author's stored title on save.
export function titleIdea(body='',format='text'){
 if(format==='rich'){
  try{
   const doc=validateRich(body)
   for(const child of doc.children.slice(0,40)){
    const line=titleIdea(richText({v:1,children:[child]}),'text')
    if(line)return line
   }
   return ''
  }
  catch{return ''}
 }
 for(const raw of body.split('\n',40)){
  let line=raw.trim()
  if(!line||/^!\[[^\]]*\]\(/.test(line)||/data:image\/|attachment:[a-f0-9]{12}/i.test(line))continue
  if(format!=='text'){
   if(/^(\$\$|~~~|:::|<\w+Demo|---$)/.test(line)||line.startsWith('\x60\x60\x60'))continue
   line=line.replace(/^#{1,6}\s+|^>\s+/,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*([^*]+)\*\*/g,'$1')
  }
  const trimmed=line.replace(/\s+/g,' ').trim()
  if(!trimmed)continue
  const points=Array.from(trimmed.slice(0,112))
  return points.length>48?points.slice(0,47).join('').trimEnd()+'…':trimmed
 }
 return ''
}
export function fileDraft(name,bytes){
 if(!isWritingFile(name)||bytes.byteLength>24000000)throw Error('24MB 이하의 .qxxiit, .txt 또는 .md 파일을 선택하세요.')
 let text
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/\r\n?/g,'\n')}
 catch{throw Error('UTF-8로 저장한 텍스트 파일을 선택하세요.')}
 if(text.includes('\0'))throw Error('텍스트가 아닌 파일은 가져올 수 없어요.')
 if(/\.qxxiit$/i.test(name)){
  let doc
  try{doc=JSON.parse(text)}
  catch{throw Error('원고 파일을 읽을 수 없어요. 원본을 확인해 주세요.')}
  const draft=richFileFields(doc)
  checkRichManuscript(draft.body)
  // A portable file can only create a separate, initially locked draft.
  return {...draft,secret:true}
 }
 const plain=/\.txt$/i.test(name)
 const heading=!plain&&text.match(/^#[ \t]+([^\n]+)(?:\n|$)/)
 const title=heading?heading[1]:name.replace(/\.(md|markdown|txt)$/i,'')
 return {title,format:plain?'text':'markdown',body:heading?text.slice(heading[0].length).replace(/^\n/,''):text,secret:true}
}
export function isWritingFile(name){return /\.(md|markdown|txt|qxxiit)$/i.test(name)}

// Drafts can contain unfinished blocks. Before a publication or export,
// resolve photos from this manuscript only, never from arbitrary URLs.
export function checkRichManuscript(body,{requireContent=false,localImage}={}){
 const doc=validateRich(body)
 let content=false
 function visit(node){
  if(typeof node==='string'){if(node.trim())content=true;return}
  if(node.tag==='img'){
   if(/^\.\/media\/p\d+-\d+\.webp$/.test(node.src)&&localImage)localImage(node)
   else if(!/^data:image\/(?:png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(node.src)){
    throw Error('사진을 찾을 수 없어요. 이미지 파일을 직접 첨부하세요.')
   }
   content=true
  }
  if(node.tag==='chart'||node.tag==='demo'||(node.tag==='math'&&node.tex.trim()))content=true
  if(node.children)node.children.forEach(visit)
 }
 doc.children.forEach(visit)
 if(requireContent&&!content)throw Error('본문을 작성하거나 사진, 수식, 그래프 또는 데모를 넣어 주세요.')
 return doc
}

function richFileFields(doc){
 const keys=['v','format','title','body','date','tag','subject','summary']
 if(doc?.v!==1||doc.format!=='rich'||Object.keys(doc).some(k=>!keys.includes(k))||
    !keys.slice(2).every(k=>typeof doc[k]==='string'&&!doc[k].includes('\0'))){
  throw Error('지원하지 않는 원고 파일입니다. 형식과 버전을 확인하세요.')
 }
 const {format,title,body,date,tag,subject,summary}=doc
 const time=Date.parse(date+'T12:00:00Z')
 if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==date))throw Error('원고의 작성일을 확인하세요.')
 return {format,title,body,date,tag,subject,summary}
}

export function portableRichFile({title='',body,subject='',tag='',summary='',date='',images={}}){
 const file={v:1,format:'rich',title,body,subject,tag,summary,date}
 richFileFields(file)
 const limit=24000000,encoder=new TextEncoder()
 let total=0
 const doc=checkRichManuscript(body,{localImage(node){
  const data=images[node.src]
  if(!data||typeof data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('원본 사진을 찾을 수 없어요. 다시 첨부하세요.')
  total+=data.length
  if(total>limit)throw Error('원고 파일이 24MB를 넘었습니다. 이미지를 줄여 주세요.')
  node.src='data:image/webp;base64,'+data
 }})
 if(total)file.body=JSON.stringify(doc)
 const serialized=JSON.stringify(file)
 if(encoder.encode(serialized).byteLength>limit)throw Error('원고 파일이 24MB를 넘었습니다. 이미지를 줄여 주세요.')
 return serialized
}
