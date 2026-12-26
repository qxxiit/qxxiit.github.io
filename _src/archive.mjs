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
