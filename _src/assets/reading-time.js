export function readingTime(source){
 let seconds=0
 const text=source.replace(/!\[[^\]]*\]\([^)]+\)/g,()=>{seconds+=12;return ' '})
 .replace(/\[([^\]]+)\]\([^)]+\)/g,'$1')
 .replace(/```[^\n]*\n([\s\S]*?)```/g,(_,code)=>{seconds+=Math.min(300,code.trim().split('\n').length*3);return ' '})
 .replace(/\$\$[\s\S]*?\$\$/g,()=>{seconds+=9;return ' '})
 .replace(/\$[^$\n]+\$/g,()=>{seconds+=2;return ' '})
 .replace(/https?:\/\/\S+/g,' ')
 const korean=(text.match(/[가-힣一-龥ぁ-ヿ]/g)||[]).length
 const words=(text.match(/[a-zA-Z0-9]+(?:['-]\w+)*/g)||[]).length
 return Math.max(1,Math.ceil(korean/440+words/210+seconds/60))
}
