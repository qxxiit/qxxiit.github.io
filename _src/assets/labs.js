export function hydrate(root=document){
 root.querySelectorAll('.lab').forEach(el=>{
 const q=s=>el.querySelector(s)
 if(el.dataset.kind==='ValueIterationDemo'){
 el.innerHTML=`<div class="flex"><b>Dice game</b><output></output></div><svg viewBox="0 0 320 122" role="img" aria-label="단계별 가치 변화"></svg><label>할인율 γ <input type="range" min="0" max="1" step=".01" value="`+el.dataset.gamma+`"><strong></strong></label><div class="flex"><button>초기화</button><button>10단계</button><button class="primary">한 단계 →</button></div>`
 let n=0
 function draw(){
 const g=+q('input').value
 let v=0,stay=0,pts=[]
 for(let i=0;i<=n;i++){
 if(i){stay=4+2*g*v/3;v=Math.max(10,stay)}
 pts.push([26+i*280/Math.max(10,n),108-v*8])
 }
 q('strong').textContent=g.toFixed(2)
 q('output').textContent='t = '+n+'  ·  V = '+v.toFixed(3)+'  ·  '+(!n?'시작':Math.abs(stay-10)<1e-9?'동점':stay>10?'stay':'quit')
 q('svg').innerHTML=[0,5,10,12].map(x=>`<text x="4" y="`+(111-8*x)+`" font-size="9" fill="currentColor">`+x+`</text><path stroke="currentColor" opacity=".18" stroke-dasharray="3 3" d="M26 `+(108-8*x)+`h283"/>`).join('')+'<polyline fill="none" stroke="var(--red)" stroke-width="2" points="'+pts.join(' ')+'"/>'+pts.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="2.6" fill="var(--red)"/>').join('')
 }
 q('input').oninput=()=>{n=0;draw()}
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{n=Math.min(100,i?n+(i===1?10:1):0);draw()})
 draw()
 }else{
 el.innerHTML=`<div class="flex"><b>Clean prediction</b><output></output></div><label>관측값 y <input type="range" min="-2" max="2" step=".001" value="-.693"><strong></strong></label><div class="axis"><i hidden></i></div><div class="posterior" aria-hidden="true"><div></div></div><div class="flex"><span></span><span></span></div><p>어디를 예측할까?</p><div class="flex"><button>왼쪽 점</button><button>두 점 사이</button><button>오른쪽 점</button></div><div class="labReplay" hidden><button type="button">관측값 변화 재생</button><button type="button">처음부터</button></div>`
 const answers=[...el.querySelectorAll('button')],replay=q('.labReplay')
 let picked,frame
 const stop=()=>{
  if(frame)cancelAnimationFrame(frame)
  frame=null
  answers[3].textContent='관측값 변화 재생'
 }
 function draw(){
 const y=+q('input').value,p=1/(1+Math.exp(2*y))
 q('strong').textContent=y.toFixed(3)
 const parts=el.querySelectorAll('span')
 q('.posterior div').style.width=(100*p)+'%'
 parts[0].textContent='−1  ·  '+(100*p).toFixed(1)+'%'
 parts[1].textContent=((1-p)*100).toFixed(1)+'%  ·  +1'
 if(picked!==undefined){
 replay.hidden=false
 answers.slice(0,3).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===picked)))
 q('i').hidden=false;q('i').style.left=(1-p)*100+'%'
 q('output').textContent='예측값 '+(1-2*p).toFixed(3)
 q('p').textContent=(picked===1?'정답! ':'두 점 사이야. ')+'빨간 점이 두 값의 가중평균을 따라간다.'
 }
 }
 q('input').oninput=()=>{stop();draw()}
 answers.slice(0,3).forEach((b,i)=>b.onclick=()=>{stop();picked=i;draw()})
 answers[3].onclick=()=>{
  if(frame){stop();return}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   q('input').value=+q('input').value<0?0:+q('input').value===0 ? .693 : -.693
   draw();return
  }
  const start=performance.now(),initial=+q('input').value
  function tick(now){
   if(!el.isConnected||document.hidden){stop();return}
   const t=Math.min(1,(now-start)/5400)
   const from=t<.3?initial:t<.65?-1.45:1.45
   const to=t<.3?-1.45:t<.65?1.45:0
   const step=t<.3?t/.3:t<.65?(t-.3)/.35:(t-.65)/.35
   q('input').value=String(from+(to-from)*(.5-.5*Math.cos(Math.PI*step)))
   draw()
   if(t<1)frame=requestAnimationFrame(tick)
   else stop()
  }
  answers[3].textContent='일시 정지'
  frame=requestAnimationFrame(tick)
 }
 answers[4].onclick=()=>{
  stop();picked=undefined;replay.hidden=true;q('i').hidden=true
  q('p').textContent='어디를 예측할까?';q('output').textContent=''
  answers.slice(0,3).forEach(b=>b.removeAttribute('aria-pressed'))
  q('input').value='-.693';draw()
 }
 draw()
 }
 })
 root.querySelectorAll('button.copy').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='완료'}catch{b.textContent='복사 실패'}})
}
