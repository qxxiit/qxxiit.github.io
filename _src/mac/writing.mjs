// Shared by the native library and the WebKit editor. Suggestions never
// replace a manuscript line or change the author's stored title on save.
export function titleIdea(body='',format='text'){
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
 if(!/\.(md|markdown|txt)$/i.test(name)||bytes.byteLength>24000000)throw Error('24MB 이하의 .txt 또는 .md 파일을 선택하세요.')
 let text
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/\r\n?/g,'\n')}
 catch{throw Error('UTF-8로 저장한 텍스트 파일을 선택하세요.')}
 if(text.includes('\0'))throw Error('텍스트가 아닌 파일은 가져올 수 없어요.')
 const plain=/\.txt$/i.test(name)
 const heading=!plain&&text.match(/^#[ \t]+([^\n]+)(?:\n|$)/)
 const title=heading?heading[1]:name.replace(/\.(md|markdown|txt)$/i,'')
 return {title,format:plain?'text':'markdown',body:heading?text.slice(heading[0].length).replace(/^\n/,''):text,secret:true}
}
export function isWritingFile(name){return /\.(md|markdown|txt)$/i.test(name)}
