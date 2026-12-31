// A source lives in the Mac library only. A deliberate insertion copies its
// visible text into the manuscript, never a library ID or a hidden payload.
export function citationSource(input){
 const field=(name,max)=>{
  const value=input?.[name]??''
  if(typeof value!=='string'||value.length>max||/[\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(value))throw Error('출처 입력값을 확인하세요.')
  return value.normalize('NFC').trim().replace(/\s+/g,' ')
 }
 const title=field('title',300),author=field('author',220),year=field('year',4)
 let url=field('url',1600)
 if(!title)throw Error('자료 제목을 입력하세요.')
 if(year&&!/^[1-9]\d{3}$/.test(year))throw Error('연도는 네 자리 숫자로 입력하세요.')
 if(url){
  if(/^(?:doi:\s*)?10\.\d{4,9}\//i.test(url))url='https://doi.org/'+url.replace(/^doi:\s*/i,'')
  let link
  try{link=new URL(url)}catch{}
  if(!link||!/^https:\/\//i.test(url)||/[\s<>"'\\]/.test(url)||link.username||link.password||
   /\/locked\.html$/i.test(link.pathname)||link.href.length>1600)throw Error('공개 HTTPS 주소나 DOI를 입력하세요.')
  if(link.hostname==='doi.org'||link.hostname==='dx.doi.org'){
   link.hostname='doi.org'
   if(!/^\/10\.\d{4,9}\/.+/i.test(link.pathname))throw Error('공개 HTTPS 주소나 DOI를 입력하세요.')
   link.pathname=link.pathname.toLowerCase()
  }
  url=link.href
 }
 return {title,author,year,url}
}
export function citationDescription({title,author,year}){
 return [author,year&&'('+year+')',title].filter(Boolean).join(' · ')
}
export function citationKey(item){
 return item.url||citationDescription(item).toLowerCase()
}
export function citationMatches(items,query){
 const terms=query.normalize('NFC').trim().toLowerCase().split(/\s+/)
 return items.filter(item=>{
  const text=(citationDescription(item)+' '+item.url).toLowerCase()
  return terms.every(term=>text.includes(term))
 })
}
export function citationToken(text,at,marker){
 const left=at&&!/\s/.test(text[at-1])?' ':''
 const right=at<text.length&&/[\p{L}\p{N}]/u.test(text[at])?' ':''
 return left+marker+right
}

// All three formats use a visible [n] and a trailing References section.
// Recognize the escaped brackets and links emitted by Markdown copy too.
export function citationPlan(text,format,input,english=false){
 const source=citationSource(input),description=citationDescription(source)
 const markdown=format==='markdown'
 const escape=s=>markdown?s.replace(/([\\*_\x60~$\[\]<>&])/g,'\\$1'):s
 const plain=s=>markdown?s.replace(/\\([\\*_\x60~$\[\]<>&])/g,'$1'):s
 let maximum=0,number=0,section=false,fence=''
 for(const matchLine of text.matchAll(/[^\n]+/g)){
  const line=matchLine[0].trim()
  if(markdown){
   const marker=/^(\x60{3,}|~{3,})/.exec(line)?.[1]
   if(fence){if(marker?.startsWith(fence)&&marker===line)fence='';continue}
   if(marker){fence=marker;continue}
  }
  if(/^(?:#{1,6}\s+)?(?:참고\s*문헌|references|bibliography)$/i.test(line)){section=true;continue}
  if(markdown&&/^#{1,6}\s+/.test(line)){section=false;continue}
  if(!section)continue
  const match=/^\[([1-9]\d{0,5})\]\s+(.+)/.exec(plain(line))
  if(!match)continue
  const n=Number(match[1]),entry=match[2]
  maximum=Math.max(n,maximum)
  const url=entry.match(/(?:\s|^|\()<\s*(https:\/\/[^\s<>]+)>\)?$/i)?.[1]||
    entry.match(/(?:\s|^)(https:\/\/[^\s<>]+)$/i)?.[1]
  if(source.url?url===source.url:entry.toLowerCase()===description.toLowerCase())number=n
 }
 if(fence)throw Error('코드 블록을 닫은 뒤 인용하세요.')
 if(!number&&maximum>=999999)throw Error('참고문헌 번호를 확인하세요.')
 const marker='['+(number||maximum+1)+']'
 const heading=section||number?'':english?'References':'참고문헌'
 const entry=number?'':marker+' '+description
 const link=source.url?(markdown?'<'+source.url+'>':source.url):''
 const suffix=entry?'\n\n'+[heading&&(markdown?'## ':'')+heading,escape(entry)+(link?' '+link:'')].filter(Boolean).join('\n\n'):''
 return {marker,inline:escape(marker),heading,entry,url:source.url,suffix}
}
