// Localize the chrome in place. Rebuilding the editor would lose the active
// selection, undo stack and unsaved fields. Never use the displayed copy as
// application state, and do not observe the contents of the writing surface.
;(()=>{
 const labels=window.editorTranslations
 const exact=s=>Object.hasOwn(labels,s)?labels[s]:s
 const quantity=(n,noun)=>n+' '+noun+(n==='1'?'':'s')
 const visibility=label=>exact(label).toLowerCase()
 const dynamic=[
  [/^(\d+)편$/,(_,n)=>quantity(n,'post')],
  [/^잠긴 글 (\d+)편 미발행$/,(_,n)=>n+' unpublished'],
  [/^이어서 쓰기\s*·$/,()=>'Continue writing ·'],
  [/^최근 수정 (.+) · 발행일 (.+)$/,(_,time,date)=>'Modified '+time+' · Date '+exact(date)],
  [/^이 Mac에 저장 · (.+)$/,(_,time)=>'Saved on this Mac · '+time],
  [/^(\d+)자$/,(_,n)=>quantity(n,'character')],
  [/^([\d,]+)자 · ([\d,]+) 단어 · 약 (\d+)분$/,(_,chars,words,mins)=>chars+' chars · '+quantity(words,'word')+' · ~'+mins+' min'],
  [/^목차 · (\d+)$/,(_,n)=>'Contents · '+n],
  [/^같은 시리즈에 공개 글 (\d+)편$/,(_,n)=>quantity(n,'public post')+' in this series'],
  [/^(\d+)회로 설정$/,(_,n)=>'Set part '+n],
  [/^(\d+)곳을 바꿨어요\. ⌘Z로 되돌릴 수 있어요\.$/,(_,n)=>'Replaced '+quantity(n,'match')+'. Press ⌘Z to undo.'],
  [/^(.+) 키워드 삭제$/,(_,word)=>'Remove keyword '+word],
  [/^(.+) 영구 삭제$/,(_,name)=>'Delete permanently · '+name],
  [/^(.+) 초안으로 복원$/,(_,name)=>'Restore as draft · '+name],
  [/^전체 (\d+)편 중 (\d+)편$/,(_,total,n)=>n+' of '+total],
  [/^총 (\d+)편$/,(_,n)=>quantity(n,'post')],
  [/^현재 발행된 (공개|보호|비공개) 글의 링크$/,(_,v)=>'Live '+visibility(v)+' link'],
  [/^(공개|보호|비공개)로 발행$/,(_,v)=>'Publish as '+visibility(v)],
  [/^(공개|보호|비공개) 발행$/,(_,v)=>'Publish · '+exact(v)],
  [/^발행일 (\d{4}-\d\d-\d\d)(?: · (.*))?$/,(_,day,warn)=>'Date '+day+(warn?' · '+exact(warn):'')],
  [/^사이드바 (접기|펼치기)(\s+⌘.*)$/,(_,v,key)=>exact('사이드바 '+v)+key],
  [/^(티스토리 백업|원고 폴더) 연결을 기다리고 있어요$/,(_,v)=>'Waiting for access to '+exact(v)],
  [/^(티스토리 백업|원고 폴더)[을를] 확인해 주세요$/,(_,v)=>'Check the '+exact(v)],
  [/^(티스토리 백업|원고 폴더) 선택…$/,(_,v)=>'Choose '+exact(v)+'…'],
  [/^사이트의 (공개|보호|비공개) 글은 발행할 때까지 그대로예요\.\s+(.+)$/,(_,v,change)=>'Your '+visibility(v)+' post stays unchanged until you publish.  '+translate(change)],
  [/^이 Mac에만 저장한 초안이에요\.\s+(.+)$/,(_,change)=>'Local draft.  '+translate(change)],
  [/^(공개|보호|비공개)(?: → (공개|보호|비공개))?(?: · (날짜 미정|\d{4}\.\d\d\.\d\d))?$/,(_,a,b,date)=>exact(a)+(b?' → '+exact(b):'')+(date?' · '+exact(date):'')],
  [/^이전 (공개|보호|비공개) 글$/,(_,v)=>'Previously '+visibility(v)],
  [/^(공개|보호|비공개) · 미발행$/,(_,v)=>exact(v)+' · Unpublished'],
  [/^(휴지통|현재 블로그) · (.+)$/,(_,v,scope)=>(v==='휴지통'?'Trash':'Live')+' · '+translate(scope)],
  [/^(.+) · (.+) 이동$/,(_,scope,time)=>translate(scope)+' · Trashed '+time],
  [/^(qxxiit\.github\.io\/[a-z0-9-]+\.html) 에 제목과 본문, 첨부 이미지를 공개합니다\.$/,(_,url)=>'The title, text and attached images will be public at '+url+'.'],
  [/^(.+?) (· .+)$/,(_,prefix,message)=>Object.hasOwn(labels,message)?prefix+' '+exact(message):null]
 ]
 // A dialog may concatenate complete messages, some with several sentences.
 const messages=Object.keys(labels).filter(s=>s.endsWith('.')).sort((a,b)=>b.length-a.length)
 function translate(s){
  if(!/[가-힣]/.test(s))return s
  if(Object.hasOwn(labels,s))return labels[s]
  for(const [pattern,format] of dynamic){
   const m=s.match(pattern)
   if(m){const result=format(...m);if(result!=null)return result}
  }
  const secondary=window.secondaryText?.(s)
  if(secondary&&secondary!==s)return secondary
  if(s.endsWith(' 삭제'))return 'Remove '+s.slice(0,-3)
  const prefix=messages.find(message=>s.startsWith(message+' '))
  return prefix?exact(prefix)+' '+translate(s.slice(prefix.length).trimStart()):s
 }
 window.editorText=s=>window.editorLanguage==='en'?translate(s):s
 const attrs=['title','placeholder','aria-label','aria-description','aria-valuetext']
 const content=[
  '[translate="no"]','[contenteditable]','.prose','.lab','script','style','textarea','datalist',
  '#previewTitle','#previewDescription','#confirmTitle','#trashTitle','#oldTitle','#historyList',
  '#keywordChips button','#outline option:not(:first-child)','option:not([value])','.katex',
  '.qx-font-row>span:last-child','.ix-chartPreview figure','.ix-tones span'
 ].join(',')
 // A WeakMap lets removed rows and closed dialogs go. Remember the source
 // for each individual node, even if two labels have identical English text.
 const originals=new WeakMap()
 function localize(node,attribute){
  const value=attribute?node.getAttribute(attribute):node.data
  if(value==null)return
  const saved=originals.get(node)?.[attribute]
  const source=saved?.shown===value?saved.raw:value
  if(!/[가-힣]/.test(source))return
  const shown=window.editorLanguage==='en'?source.replace(/\S(?:[\s\S]*\S)?/,translate):source
  if(shown===value)return
  if(!originals.has(node))originals.set(node,{})
  originals.get(node)[attribute]={raw:source,shown}
  if(attribute)node.setAttribute(attribute,shown)
  else node.data=shown
 }
 function visit(node){
  if(node.nodeType===3){localize(node,'');return}
  if(node.nodeType!==1||node.matches('[translate="no"]'))return
  for(const attr of attrs)if(node.hasAttribute(attr))localize(node,attr)
  if(node.matches(content))return
  for(const child of node.childNodes)visit(child)
 }
 function refresh(mutations){
  if(window.editorLanguage!=='en')return
  for(const m of mutations){
   const el=m.target.nodeType===3?m.target.parentElement:m.target
   if(!el?.isConnected)continue
   if(m.type==='attributes'){
    if(!el.matches('[translate="no"]')&&!el.parentElement?.closest(content))localize(el,m.attributeName)
   }else if(!el.closest(content)){
    if(m.type==='characterData')localize(m.target,'')
    else for(const node of m.addedNodes)if(node.parentNode===el)visit(node)
   }
  }
 }
 const observer=new MutationObserver(refresh)
 const toggle=document.getElementById('switchLanguage')
 window.setEditorLanguage=code=>{
  if(!['ko','en'].includes(code))return
  observer.disconnect()
  window.editorLanguage=document.documentElement.lang=code
  toggle.lang=code==='en'?'ko':'en'
  toggle.textContent=code==='en'?'한국어':'English'
  window.publicationLanguageChanged?.()
  window.reviewLanguageChanged?.()
  window.outlineLanguageChanged?.()
  window.guidesLanguageChanged?.()
  visit(document.body)
  if(typeof postEditor!=='undefined')postEditor.language()
  if(code==='en')observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs})
 }
 toggle.onclick=()=>{
  const next=window.editorLanguage==='en'?'ko':'en'
  hideMenus()
  window.setEditorLanguage(next)
  window.webkit?.messageHandlers?.editorLanguage?.postMessage(next)
 }
 window.setEditorLanguage(window.editorLanguage==='en'?'en':'ko')
})()
