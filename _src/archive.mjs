export const art=[
 ['tea.jpg','종강 후 티타임','DX6s_MMGd7q'],
 ['light.jpg','빛을 안은 인물','DZjc5AsGU2H'],
 ['violet.jpg','보라색 머리의 인물','DX4mRd5DgNs'],
 ['pink.jpg','분홍색 포니테일','DX4mMdFmX3w']
].map(([img,title,id])=>({img,title,url:'https://www.instagram.com/qxxiit1/p/'+id+'/',tag:'Illustration'}))
export const music=[
 ['will.avif','last will','doriko','Rakdfkbpmyo','4:51'],
 ['lemon.avif','LEMON MELON COOKIE','TAK feat. 初音ミク','BkqA6Vhjq54','2:44']
].map(([img,title,artist,id,time])=>({img,title,artist,url:'https://www.youtube.com/watch?v='+id,time,tag:'Piano cover'}))
export const research=[
 {title:'When Diffusion Locks Onto a Training Example',tag:'CSED490M',url:'https://qxxiit.github.io/where-diffusion-generalizes/',summary:'As the training set grows, when does a perfect denoiser settle on a single training example?',img:'diffusion.svg'},
 {title:'Rhythm Chart Diffusion',tag:'UGRP 2026',url:'https://github.com/qxxiit/rhythm-chart-diffusion',summary:'곡의 리듬과 멜로디를 4키 채보로 옮기는 discrete diffusion 모델.',img:'rhythm.svg'}
]

// Seeded from the author's public 악보 링크 post and profile. Keep each share URL
// intact, including the optional MuseScore sharing suffix.
const scoreArchive=[
 ['40mP','恋愛裁判','35840069'],
 ['ClariS','Connect','32889557/s/jsJGP5','band',true],
 ['doriko','ロミオとシンデレラ','36285581/s/owzhWx'],
 ['HeavenZ','それがあなたの幸せとしても','33992768/s/nFCq0N','band',true],
 ['kemu','地球最後の告白を','36259322/s/nY5Mb5'],
 ['Kenshi Yonezu','IRIS OUT','29343356'],
 ['n-buna','花降らし','33737426/s/L661b5','band',true],
 ['Orangestar','時ノ雨、最終戦争','36241472/s/W2oWQ1'],
 ['Roselia','FIRE BIRD','33254033','keyboard'],
 ['Roselia','LOUDER','35122676/s/y_rhbG','keyboard'],
 ['YOASOBI','ハルカ','36224990/s/pmbGXV'],
 ['YOASOBI','たぶん','33504131/s/2tYHzn','keyboard'],
 ['Noz.','『知らぬがイム』','34595057/s/tWZRi9','piano',true],
 ['TAK','LEMON MELON COOKIE','26251117','piano',false,music[1].url],
 ['Chinozo/flower','굿바이 선언','8293040','piano']
]
const profile='https://musescore.com/user/31538405'
export const defaultStudio={
 intro:'밴드와 피아노를 위한 악보, 직접 연주한 커버와 그림을 모았습니다.',
 musescore:profile,
 art:art.map(({title,url,img})=>({title,url,img})),
 music:music.map(({title,artist,url,img,time})=>({title,artist,url,img,time})),
 scores:scoreArchive.map(([artist,title,id,kind='band',wip=false,video=''])=>({title,artist,url:profile+'/scores/'+id,kind,wip,video}))
}
const localCovers=new Set([...art,...music].map(item=>item.img))
function studioError(message){throw Error('Studio · '+message)}
function text(value,name,limit,required=false){
 if(value==null&&!required)return ''
 if(typeof value!=='string'||value.trim().length>limit||/[\0-\x08\v\f\x0e-\x1f]/.test(value))studioError(name+' 항목에 '+limit+'자까지 입력할 수 있어요.')
 if(required&&!value.trim())studioError(name+'을 입력하세요.')
 return value.trim()
}
function address(value,name,optional=false){
 const url=text(value,name,2048)
 if(!url&&optional)return ''
 let parsed
 try{parsed=new URL(url)}catch{}
 if(!parsed||parsed.protocol!=='https:'||!/^https:\/\/[^/]/i.test(url)||/[\s\\<>"']/.test(url)||parsed.username||parsed.password)studioError(name+'에 https://로 시작하는 링크를 입력하세요.')
 return url.replace(/^https:/i,'https:')
}
export function normalizeStudio(value=defaultStudio){
 if(!value||typeof value!=='object'||Array.isArray(value))studioError('설정을 불러오지 못했어요.')
 let bytes=0
 function image(value,name){
  if(value===''||value==null)return ''
  if(localCovers.has(value))return value
  if(typeof value!=='string'||value.length>2000000||!/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(value))studioError(name+' 이미지는 1.5MB 이하의 JPEG, PNG, WebP 파일을 사용하세요.')
  const [type,payload]=value.split(',')
  const prefix=atob(payload.slice(0,16))
  if(payload.length%4!==0||!(type.includes('/jpeg')?prefix.startsWith('\xff\xd8\xff'):
   type.includes('/png')?prefix.startsWith('\x89PNG\r\n\x1a\n'):prefix.startsWith('RIFF')&&prefix.slice(8,12)==='WEBP')){
   studioError(name+' 이미지 형식을 확인하세요.')
  }
  bytes+=value.length
  if(bytes>8000000)studioError('이미지 합계가 커요. 사진의 크기를 줄여 주세요.')
  return value
 }
 function group(key,label){
  const items=value[key]
  if(!Array.isArray(items)||items.length>100)studioError(label+' 목록에는 최대 100개까지 등록할 수 있어요.')
  return items.map((item,index)=>{
   const name=label+' '+(index+1)
   if(!item||typeof item!=='object')studioError(name+'번 항목을 확인하세요.')
   const title=text(item.title,name+' 제목',160,true),url=address(item.url,name+' 주소',key==='art')
   if(key==='art'){
    const img=image(item.img,name)
    if(!img&&!url)studioError(name+' 이미지를 선택하거나 작품 링크를 입력하세요.')
    if(item.wip!==undefined&&typeof item.wip!=='boolean')studioError(name+'의 작업 상태를 확인하세요.')
    return {title,url,img,...(item.wip?{wip:true}:{})}
   }
   const artist=text(item.artist,name+' 아티스트',120)
   if(key==='music'){
    const time=text(item.time,name+' 재생 시간',9)
    if(time&&!/^(?:\d{1,3}:|(?:\d{1,2}:)[0-5]\d:)[0-5]\d$/.test(time))studioError(name+' 재생 시간은 3:45 또는 1:23:45 형식으로 입력하세요.')
    return {title,artist,url,img:image(item.img,name),time}
   }
   const {kind,wip=false}=item
   if(!['band','keyboard','piano'].includes(kind)||typeof wip!=='boolean')studioError(name+'의 편성이나 작업 상태를 확인하세요.')
   return {title,artist,url,kind,wip,video:address(item.video,name+' 연주 영상',true)}
  })
 }
 const headings={}
 for(const [key,fallback] of Object.entries({scoreHeading:'Sheet music',musicHeading:'Piano covers',artHeading:'Illustration'})){
  const label=text(value[key],'섹션 제목',60)
  if(label&&label!==fallback)headings[key]=label
 }
 return {...headings,intro:text(value.intro,'소개',240),musescore:address(value.musescore,'MuseScore 프로필',true),
  art:group('art','그림'),music:group('music','연주'),scores:group('scores','악보')}
}
