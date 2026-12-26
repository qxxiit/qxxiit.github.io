(()=>{const art=[{"img":"tea.jpg","title":"종강 후 티타임","url":"https://www.instagram.com/qxxiit1/p/DX6s_MMGd7q/","tag":"Illustration"},{"img":"light.jpg","title":"빛을 안은 인물","url":"https://www.instagram.com/qxxiit1/p/DZjc5AsGU2H/","tag":"Illustration"},{"img":"violet.jpg","title":"보라색 머리의 인물","url":"https://www.instagram.com/qxxiit1/p/DX4mRd5DgNs/","tag":"Illustration"},{"img":"pink.jpg","title":"분홍색 포니테일","url":"https://www.instagram.com/qxxiit1/p/DX4mMdFmX3w/","tag":"Illustration"}];function hydrate(root=document){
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
 el.innerHTML=`<div class="flex"><b>Clean prediction</b><output></output></div><label>관측값 y <input type="range" min="-2" max="2" step=".001" value="-.693"><strong></strong></label><div class="axis"><i hidden></i></div><div class="flex"><span></span><span></span></div><p>어디를 예측할까?</p><div class="flex"><button>왼쪽 점</button><button>두 점 사이</button><button>오른쪽 점</button></div>`
 let picked
 function draw(){
 const y=+q('input').value,p=1/(1+Math.exp(2*y))
 q('strong').textContent=y.toFixed(3)
 const parts=el.querySelectorAll('span')
 parts[0].textContent='−1  ·  '+(100*p).toFixed(1)+'%'
 parts[1].textContent=((1-p)*100).toFixed(1)+'%  ·  +1'
 if(picked!==undefined){
 q('i').hidden=false;q('i').style.left=(1-p)*100+'%'
 q('output').textContent='예측값 '+(1-2*p).toFixed(3)
 q('p').textContent=(picked===1?'정답! ':'두 점 사이야. ')+'빨간 점이 두 값의 가중평균을 따라간다.'
 }
 }
 q('input').oninput=draw
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{picked=i;draw()})
 draw()
 }
 })
 root.querySelectorAll('button.copy').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.nextElementSibling.textContent);b.textContent='완료'}catch{b.textContent='복사 실패'}})
}



const q=s=>document.querySelector(s)
q('#theme').onclick=()=>{const root=document.documentElement;root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';try{localStorage.theme=root.dataset.theme}catch{}}
q('#menu').onclick=()=>q('nav').classList.toggle('open')
const dialog=q('dialog'),input=q('dialog input')
function search(){
 const term=input.value.trim().toLowerCase()
 const r=q('#results')
 r.replaceChildren()
 for(const p of window.catalog.filter(p=>Object.values(p).join(' ').toLowerCase().includes(term))){
 const a=document.createElement('a');a.href=p.url;a.textContent=p.title
 const tag=document.createElement('small');tag.textContent=p.tag;a.prepend(tag);r.append(a)
 }
 if(!r.children.length)r.textContent='검색 결과가 없습니다.'
}
q('#find').onclick=()=>{dialog.showModal();input.focus();search()}
dialog.querySelector('button').onclick=()=>dialog.close()
input.oninput=search
document.onkeydown=ev=>{
 if(!dialog.open&&ev.key==='/'&&!ev.target.matches('input,select,textarea')){ev.preventDefault();q('#find').click()}
 if(dialog.open&&ev.key==='Enter'&&ev.target===input)q('#results a')?.click()
}
if(q('#entries')){
 const f=()=>{let count=0
 for(const a of document.querySelectorAll('.row')){
 a.hidden=!(a.textContent.toLowerCase().includes(q('.filters input').value.trim().toLowerCase())&&(!q('select').value||a.querySelector('span').textContent===q('select').value))
 if(!a.hidden)count++
 }
 q('.filters output').textContent=count+'편'}
 q('.filters input').oninput=q('select').onchange=f;f()
}
if(q('.changer')){
 let k=0
 document.querySelectorAll('.changer button').forEach((b,j)=>b.onclick=()=>{
 k=(k+(j?1:-1)+art.length)%art.length
 q('.print img').src='assets/'+art[k].img;q('.print img').alt=art[k].title
 q('.print').href=art[k].url;q('.changer output').textContent='0'+(k+1)+' / 04'
 })
}
hydrate()

const zoom=document.createElement('dialog')
zoom.id='photoZoom'
zoom.innerHTML='<button type="button" aria-label="이미지 닫기">×</button><img alt="">'
document.body.append(zoom)
function dismissImage(){zoom.close();zoom.querySelector('img').removeAttribute('src')}
zoom.onclick=dismissImage
zoom.onclose=()=>zoom.querySelector('img').removeAttribute('src')
window.addEventListener('pagehide',dismissImage)
document.addEventListener('click',ev=>{
 if(!ev.target.matches('.prose img')||ev.target.closest('a'))return
 zoom.querySelector('img').src=ev.target.src
 zoom.showModal()
 zoom.scrollTo(0,0)
})
})();