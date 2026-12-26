// Public index only. The originals and attachments remain on Tistory.
const index = `73 1204 CSED342 AI Final Exam Note (Lec8–16)
72 1204 CSED355 Signal_Processing Final Exam Note
60 1106 CSED342 AI Games: Minimax, Evaluation, Alpha-beta
59 1014 CSED342 AI RL 직접 돌려보기
58 1014 CSED342 AI Reinforcement Learning
62 1013 CSED211 Systems 10/13 SMP
57 1013 CSED342 AI MDP 직접 돌려보기
56 1011 CSED342 AI UCS vs A* 직접 돌려보기
55 1010 CSED342 AI Markov Decision Process
50 1007 CSED490M AI Fitting Models
49 1006 CSED211 Systems 10/6 SMP
47 1004 CSED342 AI A* Search
46 0930 CSED211 Systems 9/29 SMP
45 0927 CSED342 AI Backpropagation by hand
44 0924 MATH230 Math Chebyshev Inequality (& Hoeffding), ideas about RL
25 0923 Life Journal Looking back on 2026 Spring-Summer
39 0920 CSED211 Systems 9/20 SMP
38 0920 Life Random 블로그 스킨 가이드
33 0806 Life Music 악보 링크
32 0609 CSED341 Theory Final Exam Note (Lec.6-9)
31 0609 CSED261 Theory Final Exam Note (Lec.12-17)
30 0609 CSED232 Software Final Exam Note (Lec.8-12, Ex.5-7)
29 0603 CSED232 Software SOLID & Design Patterns
28 0603 CSED232 Software Subtypes and Generics
27 0603 CSED232 Software Object Oriented Contracts
26 0602 MATH203 Math Applied Linear Algebra
24 0530 MATH203 Math Exam Note (Lec1-Lec21, hw01-hw04)
1 0525 Life Random First Post`
export const archive=index.split('\n').map(line=>{
 const [id,d,tag,subject,...words]=line.split(' ')
 return {title:words.join(' '),tag,subject:subject.replace('_',' '),date:'2026-'+d.slice(0,2)+'-'+d.slice(2),url:'https://qxxiit.tistory.com/'+id}
})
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
 {title:'Where Diffusion Generalizes?',tag:'CSED490M',url:'https://qxxiit.github.io/where-diffusion-generalizes/',summary:'학습 데이터가 늘어나면 diffusion 모델은 언제부터 새로운 샘플을 만들까?',img:'diffusion.svg'},
 {title:'Rhythm Chart Diffusion',tag:'UGRP 2026',url:'https://github.com/qxxiit/rhythm-chart-diffusion',summary:'곡의 리듬과 멜로디를 4키 채보로 옮기는 discrete diffusion 모델.',img:'rhythm.svg'}
]
