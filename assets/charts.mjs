// SVG is rendered locally from bounded, typed chart data. No scripts,
// foreign objects, image URLs or arbitrary SVG attributes are accepted.
const chartColors=['#3378C4','#D06443','#2C9484','#9168BE','#CD9840','#C45287','#667085','#55A0C4']
export function chartSpecValid(node){
 if(!node||node.tag!=='chart'||!['line','bar','scatter','pie'].includes(node.kind))return false
 const {kind,title='',labels,series}=node
 if(typeof title!=='string'||title.length>200||!Array.isArray(labels)||!labels.length||labels.length>1000)return false
 if(!Array.isArray(series)||!series.length||series.length>8)return false
 const finite=x=>Number.isFinite(x)&&Math.abs(x)<=1e12&&(x===0||Math.abs(x)>=1e-100)
 for(const s of labels)if(typeof s!=='string'||s.length>120||(kind==='scatter'&&(!s.trim()||!finite(Number(s)))))return false
 for(const s of series){
  if(!s||typeof s.name!=='string'||s.name.length>80||!Array.isArray(s.values)||s.values.length!==labels.length)return false
  if(s.color!==undefined&&(typeof s.color!=='string'||!/^#[\da-f]{6}$/i.test(s.color)))return false
  for(const v of s.values)if(!finite(v))return false
 }
 return kind!=='pie'||series.length===1&&series[0].values.every(v=>v>=0)&&series[0].values.some(v=>v>0)
}
export function chartHTML(node){
 if(!chartSpecValid(node))return ''
 const {kind,labels,series,title=''}=node,n=labels.length
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const round=v=>+v.toFixed(3)
 const fmt=v=>v===0?'0':Math.abs(v)>=1e5||Math.abs(v)<.001?v.toExponential(1):String(+v.toPrecision(4))
 const short=(s,len=9)=>{const chars=Array.from(s);return escape(chars.length>len?chars.slice(0,len-1).join('')+'…':s)}
 const label=i=>labels[i]||String(i+1)
 const color=i=>series[i].color||chartColors[i]
 const name=i=>series[i].name||'계열 '+(i+1)
 const desc=({bar:'막대그래프',line:'꺾은선그래프',pie:'원그래프',scatter:'산점도'})[kind]
 const tip=text=>'<title>'+escape(text)+'</title>'
 let svg='',legend=[]
 const key=(tone,text)=>'<span style="display:inline-flex;align-items:center;gap:6px;max-width:100%;overflow-wrap:anywhere"><i aria-hidden="true" style="width:10px;height:10px;flex:none;border-radius:3px;background:'+tone+'"></i>'+escape(text)+'</span>'
 if(kind==='pie'){
  const values=series[0].values,sum=values.reduce((a,b)=>a+b,0)
  let angle=-Math.PI/2
  const cx=300,cy=145,r=109
  const pt=t=>round(cx+r*Math.cos(t))+' '+round(cy+r*Math.sin(t))
  values.forEach((value,i)=>{
   const fraction=value/sum,next=angle+2*Math.PI*fraction,shade=i?chartColors[i%8]:color(0)
   const info=label(i)+' · '+round(fraction*100).toFixed(1)+'%'
   if(value>0){
    const circle=fraction>=1-1e-9
    const trace=circle?'<circle cx="300" cy="145" r="109"':'<path d="M300 145 L'+pt(angle)+' A109 109 0 '+(fraction>.5?1:0)+' 1 '+pt(next)+' Z"'
    svg+=trace+' fill="'+shade+'" stroke="var(--paper,#fff)" stroke-width="1.2">'+tip(info+' ('+value+')')+(circle?'</circle>':'</path>')
   }
   if(n<=14||i<8)legend.push(key(shade,info))
   angle=next
  })
  if(n>14)legend.push('외 '+(n-8)+'개 항목')
 }else{
  const left=85,top=17,w=493,h=237,bottom=top+h
  const values=series.flatMap(s=>s.values)
  let min=Math.min(...values),max=Math.max(...values)
  if(kind==='bar'){min=Math.min(min,0);max=Math.max(max,0)}
  if(min===max){const pad=Math.abs(max)*.1||1;min-=pad;max+=pad}
  const y=v=>round(bottom-h*((v-min)/(max-min)))
  const xValues=labels.map((l,i)=>kind==='scatter'?Number(l):i)
  let start=Math.min(...xValues),end=Math.max(...xValues)
  if(start===end){const d=Math.abs(end)*.1||1;start-=d;end+=d}
  const x=i=>round(left+w*(kind==='bar'?(i+.5)/n:(xValues[i]-start)/(end-start)))
  for(let j=0;j<=4;j++){
   const val=j===0?min:j===4?max:min+(max-min)*j/4,pos=y(val)
   svg+='<path fill="none" stroke="currentColor" opacity=".16" d="M'+left+' '+pos+'h'+w+'"/><text x="'+(left-12)+'" y="'+(pos+5)+'" text-anchor="end">'+fmt(val)+'</text>'
  }
  if(min<0&&max>0)svg+='<path fill="none" stroke="currentColor" opacity=".5" d="M'+left+' '+y(0)+'h'+w+'"/>'
  if(kind==='scatter'){
   for(let j=0;j<=4;j++)svg+='<text text-anchor="middle" x="'+(left+w*j/4)+'" y="281">'+fmt(start+(end-start)*j/4)+'</text>'
  }else{
   const ticks=Math.min(n,6)
   for(let j=0;j<ticks;j++){
    const i=Math.round(j*(n-1)/Math.max(1,ticks-1))
    const align=x(i)>550?'end':x(i)<110?'start':'middle'
    svg+='<text x="'+x(i)+'" y="281" text-anchor="'+align+'">'+tip(label(i))+short(label(i),ticks>4?6:10)+'</text>'
   }
  }
  series.forEach((s,k)=>{
   const c=color(k)
   legend.push(key(c,name(k)))
   if(kind==='line')svg+='<polyline fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" stroke="'+c+'" points="'+s.values.map((v,i)=>x(i)+','+y(v)).join(' ')+'"/>'
   if(kind==='line'&&n>100)return
   s.values.forEach((v,i)=>{
    const hover=tip(name(k)+' · '+label(i)+' → '+v)
    if(kind==='bar'){
     const width=w/n*.76/series.length
     svg+='<rect x="'+round(x(i)+width*(k-series.length/2))+'" y="'+Math.min(y(v),y(0))+'" width="'+round(width*.92)+'" height="'+round(Math.abs(y(v)-y(0)))+'" rx="'+Math.min(3,round(width/6))+'" fill="'+c+'">'+hover+'</rect>'
    }else svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(kind==='scatter'&&n>100?2.3:4.5)+'" fill="'+c+'" fill-opacity="'+(kind==='scatter'?'.82':'1')+'">'+hover+'</circle>'
   })
  })
 }
 const summary=title.trim()||desc
 return '<figure class="qxChart" style="margin:1.3em auto;max-width:720px;width:100%;break-inside:avoid;text-align:center">'+
  (title.trim()?'<figcaption style="font-size:1em;font-weight:650;color:inherit;overflow-wrap:anywhere">'+escape(title)+'</figcaption>':'')+
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 296" role="img" aria-label="'+escape(summary)+'" style="width:100%;max-width:100%;height:auto;display:block;overflow:visible" font-size="14" fill="currentColor">'+tip(desc+' · '+labels.length+'개 항목')+svg+'</svg>'+
  '<div style="display:flex;justify-content:center;flex-wrap:wrap;gap:6px 18px;font-size:.85em">'+legend.join('')+'</div></figure>'
}

