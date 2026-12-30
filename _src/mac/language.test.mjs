import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'

const source=['secondary-language.js','editor-labels.js','language.js']
 .map(file=>readFileSync(new URL(file,import.meta.url),'utf8')).join('\n')

// Only model the text, attributes and ancestry used by the localization pass.
// Deliver the mutations explicitly so no WebKit process or real drafts are needed.
function element(selector,attributes={},...children){
 const node={
  nodeType:1,isConnected:true,childNodes:[],
  hasAttribute:k=>Object.hasOwn(attributes,k),
  getAttribute:k=>attributes[k]??null,setAttribute:(k,v)=>{attributes[k]=v},
  matches:selectors=>selectors.split(',').includes(selector),
  closest(selectors){return this.matches(selectors)?this:this.parentElement?.closest(selectors)},
  append(child){
   if(typeof child==='string')child={nodeType:3,data:child}
   child.parentNode=child.parentElement=this
   this.childNodes.push(child)
   return child
  }
 }
 for(const child of children)node.append(child)
 return node
}
function editor(code,...children){
 const messages=[],toggle=element('[translate="no"]')
 const body=element('body',{},toggle,...children)
 const document={body,documentElement:{},getElementById:id=>id==='switchLanguage'?toggle:null}
 const window={editorLanguage:code,webkit:{messageHandlers:{editorLanguage:{postMessage:v=>messages.push(v)}}}}
 let notify
 class MutationObserver{
  constructor(callback){this.callback=callback}
  observe(){notify=this.callback}
  disconnect(){notify=null}
 }
 vm.runInNewContext(source,{document,window,MutationObserver,hideMenus(){}})
 return {window,toggle,messages,root:document.documentElement,mutate:(...changes)=>notify?.(changes)}
}

test('Language switches round-trip labels, preserve inputs and notify native preferences once per click',()=>{
 const first=element('button',{},'  발행 '),second=element('button',{},'발행하기')
 const title=element('input',{'aria-label':'글 제목',placeholder:'제목은 나중에 적어도 돼요'})
 title.value='비공개'
 const {root,window,toggle,messages}=editor('ko',first,second,title)
 assert.equal(root.lang,'ko')
 assert.equal(toggle.textContent,'English')
 toggle.onclick()
 assert.equal(root.lang,'en')
 assert.equal(toggle.textContent,'한국어')
 assert.equal(first.childNodes[0].data,'  Publish ')
 assert.equal(second.childNodes[0].data,'Publish')
 assert.equal(title.getAttribute('aria-label'),'Post title')
 assert.equal(title.getAttribute('placeholder'),'Add a title later')
 assert.equal(title.value,'비공개')
 window.setEditorLanguage('en') // native broadcast
 window.setEditorLanguage('invalid')
 assert.equal(root.lang,'en')
 assert.deepEqual(messages,['en'])
 toggle.onclick()
 assert.equal(root.lang,'ko')
 assert.equal(first.childNodes[0].data,'  발행 ')
 assert.equal(second.childNodes[0].data,'발행하기')
 assert.equal(title.getAttribute('aria-label'),'글 제목')
 assert.equal(title.getAttribute('placeholder'),'제목은 나중에 적어도 돼요')
 assert.deepEqual(messages,['en','ko'])
})

test('Restored English localizes live counts, new controls and changed accessible labels',()=>{
 const count=element('#counts',{},'1편'),menu=element('#items')
 const {root,window,mutate,messages}=editor('en',count,menu)
 assert.equal(root.lang,'en')
 const text=count.childNodes[0]
 assert.equal(text.data,'1 post')
 text.data='23편'
 const row=menu.append(element('button',{},'저장된 초안'))
 mutate({type:'characterData',target:text},{type:'childList',target:menu,addedNodes:[row]})
 assert.equal(text.data,'23 posts')
 assert.equal(row.childNodes[0].data,'Saved draft')
 row.setAttribute('aria-label','제목 없음 초안으로 복원')
 mutate({type:'attributes',target:row,attributeName:'aria-label'})
 assert.equal(row.getAttribute('aria-label'),'Restore as draft · 제목 없음')
 window.setEditorLanguage('ko')
 assert.equal(text.data,'23편')
 assert.equal(row.childNodes[0].data,'저장된 초안')
 assert.equal(row.getAttribute('aria-label'),'제목 없음 초안으로 복원')
 assert.deepEqual(messages,[])
})

test('Matching editor labels in authored titles, headings, categories and rich text stay untouched',()=>{
 const containers=['[translate="no"]','#confirmTitle','#previewTitle','#trashTitle','#oldTitle',
  '[contenteditable]','.prose','#keywordChips button','textarea'].map(selector=>element(selector,{},'제목 없음'))
 const {window,mutate}=editor('en',...containers)
 for(const node of containers){
  assert.equal(node.childNodes[0].data,'제목 없음')
  const child=node.append(element('strong',{},'발행'))
  mutate({type:'childList',target:node,addedNodes:[child]})
  assert.equal(child.childNodes[0].data,'발행')
  child.childNodes[0].data='분류별'
  mutate({type:'characterData',target:child.childNodes[0]})
  assert.equal(child.childNodes[0].data,'분류별')
 }
 window.setEditorLanguage('ko')
 for(const node of containers)assert.equal(node.childNodes[1].childNodes[0].data,'분류별')
})

test('Composed confirmation messages retain Git history, encryption and immediate publication warnings',()=>{
 const {window:{editorText}}=editor('en')
 assert.equal(editorText('공개 → 보호'),'Public → Protected')
 assert.equal(editorText('보호 → 비공개'),'Protected → Private')
 assert.equal(editorText('보기 2 삭제'),'Delete choice 2')
 const warning=editorText('발행하면 현재 공개 페이지와 검색 목록에서 빠집니다. 이전 공개 버전은 Git 기록에 남아요. '+
  '이 글을 공유할 사람에게 알려 줄 비밀번호를 정하세요. 제목과 본문, 사진은 암호화됩니다. 비밀번호를 아는 누구나 읽을 수 있습니다.')
 assert.match(warning,/Git history/)
 assert.match(warning,/encrypted/)
 assert.match(warning,/Anyone with the password/)
 assert.doesNotMatch(warning,/[가-힣]/)
 assert.match(editorText('발행일 2030-05-01 · 미래 날짜를 선택해도 예약되지 않고 지금 발행돼요.'),/2030-05-01.*immediately/)
 assert.match(editorText('공개했던 제목과 본문은 Git 기록에 남습니다. 휴지통에서 복원하면 이 Mac에 초안으로만 돌아와요. 블로그에 다시 올리려면 별도로 발행하세요.'),/Git history.*local draft/)
 assert.equal(editorText('짧은 비밀번호로 발행'),'Publish with Short Password')
})

test('Keyword text stays literal while removal labels and Auto Math help follow the UI',()=>{
 const chip=element('#keywordChips button',{'aria-label':'비공개 키워드 삭제',title:'비공개 삭제'},'비공개')
 const help=state=>'수식 자동 변환 '+state+' · \\lambda_i \\in \\R 뒤에 Space 또는 Tab · 바로 취소는 ⌫'
 const math=element('button',{title:help('켜짐')})
 const {window,mutate}=editor('en',chip,math)
 assert.equal(chip.childNodes[0].data,'비공개')
 assert.equal(chip.getAttribute('aria-label'),'Remove keyword 비공개')
 assert.equal(chip.getAttribute('title'),'Remove 비공개')
 assert.match(math.getAttribute('title'),/^Auto Math on.*Space or Tab/)
 math.setAttribute('title',help('꺼짐'))
 mutate({type:'attributes',target:math,attributeName:'title'})
 assert.match(math.getAttribute('title'),/^Auto Math off/)
 window.setEditorLanguage('ko')
 assert.equal(math.getAttribute('title'),help('꺼짐'))
 assert.equal(chip.getAttribute('aria-label'),'비공개 키워드 삭제')
})

test('Footer mentions and compact insert controls round-trip in both languages',()=>{
 const ko=['언급된 글','삽입','사진','구분선','코드 블록','줄 안 수식']
 const buttons=ko.map(label=>element('button',{},label))
 const {toggle}=editor('ko',...buttons)
 const names=()=>buttons.map(b=>b.childNodes[0].data)
 toggle.onclick()
 assert.deepEqual(names(),['Mentions','Insert','Image','Divider','Code Block','Inline Math'])
 toggle.onclick()
 assert.deepEqual(names(),ko)
})
