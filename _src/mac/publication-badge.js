// Keep the visible label in the button's accessible name. VoiceOver can
// also read the times without having to hover over the status indicator.
function publicationEntry(button,meta,tag,info,recheck){
 tag.className='publicationBadge'
 tag.dataset.state=info.state
 tag.setAttribute('translate','no')
 tag.textContent=info.label
 tag.title=info.detail
 button.setAttribute('aria-description',info.detail)
 if(info.notice){
  const note=document.createElement('span')
  note.setAttribute('translate','no')
  note.className='publicationNotice'
  note.textContent=info.notice
  meta.append(note)
 }
 if(!info.canRetry)return button

 // Keep both controls at the same level. List navigation and category
 // folding rely on .entry being a direct child of its panel.
 const pair=document.createDocumentFragment(),retry=document.createElement('button')
 retry.type='button'
 retry.className='publicationRetry'
 retry.dataset.recheck=button.dataset.entry
 retry.setAttribute('translate','no')
 const english=window.editorLanguage==='en'
 retry.textContent=info.previous?(english?'Recheck previous version':'이전 버전 다시 확인'):(english?'Check again':'다시 확인')
 if(info.checking){
  retry.textContent=english?'Checking…':'확인 중…'
  retry.setAttribute('aria-disabled','true')
 }
 const title=button.children[0]
 retry.id='recheck-'+button.dataset.entry
 title.id='entryTitle-'+button.dataset.entry
 retry.setAttribute('aria-labelledby',retry.id+' '+title.id)
 retry.onkeydown=event=>{
  // Otherwise the list would open its first manuscript on Return.
  if(event.key==='Enter')event.stopPropagation()
 }
 retry.onclick=()=>{if(!info.checking)return recheck()}
 pair.append(button,retry)
 return pair
}
