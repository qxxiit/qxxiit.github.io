import {readSourceKey,sourcePath,openSource,sealSource} from './post-source.mjs'
import {draftId} from './access-store.mjs'
import {exportSite} from './publish.mjs'
import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {readPost,published,build,slugOk} from './build.mjs'
import {titleIdea,checkRichManuscript} from './mac/writing.mjs'
import {postHeadings} from './assets/post-links.mjs'
import {validateRich} from './assets/rich.mjs'
const dir='.private/'
const file=s=>dir+s+'.json'
function atomic(path,str){
 fs.writeFileSync(path+'.tmp',str,{mode:0o600})
 fs.renameSync(path+'.tmp',path)
}
function requireSlug(s){if(!slugOk(s))throw Error('영문 소문자와 숫자, 하이픈으로 주소를 입력하세요.')}
export function content(slug){
 requireSlug(slug)
 const pub=fs.existsSync(sourcePath(slug))
 return {...(fs.existsSync(file(slug))?JSON.parse(fs.readFileSync(file(slug),'utf8')):readPost(slug)),published:pub}
}
export function list(){
 const map=new Map(published().map(p=>[p.slug,{...p,published:true}]))
 if(fs.existsSync(dir))for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.json'))){
 const slug=f.slice(0,-5)
 map.set(slug,{...content(slug),draft:true})
 }
 return [...map.values()].map(({slug,title,tag,draft,published,body,format='markdown'})=>({
  slug,title,tag,draft,published,format,suggestedTitle:!title?.trim()&&['rich','text'].includes(format)?titleIdea(body,format):''
 }))
}
export function save(p,publish=false){
 const {slug,title,tag,date,subject,summary,body}=p
 requireSlug(slug)
 if(publish&&['.private/protected/','../sealed/'].some(folder=>fs.existsSync(folder+draftId(slug)+'.bin')))throw Error('비밀번호가 설정된 초안은 공개로 발행할 수 없습니다.')
 if(![title,tag,date,subject,summary,body].every(v=>typeof v==='string'))throw Error('입력값 확인 필요')
 const target=sourcePath(slug)
 const published=fs.existsSync(target)
 if(!p.published&&published)throw Error('이미 발행된 주소입니다.')
 // A legacy client may omit format. Keep the saved document's format.
 const format=p.format??((published||fs.existsSync(file(slug)))?content(slug).format:undefined)??'markdown'
 if(!['text','markdown','rich'].includes(format))throw Error('글 형식을 확인하세요.')
 if(format==='rich')validateRich(body)
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const meta={title,date,tag,subject,summary,...(format==='markdown'?{}:{format})}
 if(published){
  const existing=readPost(slug)
  // Older browser clients omit options they cannot edit.
  for(const key of ['keywords','series','part','showToc','showHits','postId','readBefore','readNext','headingRefs','headingSeq'])if(Object.hasOwn(existing,key))meta[key]=existing[key]
  if(existing.headingRefs||existing.body!==body){
   meta.headingRefs=postHeadings({...meta,body,headingRefs:existing.headingRefs||postHeadings(existing)})
   meta.headingSeq=meta.headingRefs.reduce((n,h)=>Math.max(n,+h.id.slice(1)),existing.headingSeq||postHeadings(existing).length)
  }
  if(existing.originalId)meta.originalId=existing.originalId
  if(existing.created)meta.created=date+existing.created.slice(10)
 }
 atomic(file(slug),JSON.stringify({...meta,slug,body}))
 if(!publish)return {draft:true}
 const time=Date.parse(date+'T12:00:00Z')
 if(!title.trim()||!body.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==date)throw Error('제목, 본문, 발행일을 확인하세요.')
 if(format==='rich')checkRichManuscript(body,{requireContent:true,localImage:node=>{
  if(!fs.existsSync('../'+node.src))throw Error('사진을 찾을 수 없어요. 이미지를 다시 첨부해 주세요.')
 }})
 const previous=published?fs.readFileSync(target):null
 const key=readSourceKey(),plain=Buffer.from('---\n'+JSON.stringify(meta)+'\n---\n'+body)
 if(!previous||!openSource(slug,previous,key).equals(plain)){
  const bytes=sealSource(slug,plain,key)
  if(!openSource(slug,bytes,key).equals(plain))throw Error('공개 원고 암호화를 확인할 수 없어요.')
  atomic(target,bytes)
 }
 try{build(true)}catch(err){
 if(previous)atomic(target,previous);else fs.unlinkSync(target)
 build(true);throw err
 }
 fs.unlinkSync(file(slug))
 return {published:true}
}
function git(...args){return execFileSync('git',args,{encoding:'utf8',env:{...process.env,GIT_TERMINAL_PROMPT:'0'},timeout:35000,stdio:['ignore','pipe','pipe']}).trim()}
export function canPush(){
 try{
 const remote=git('remote','get-url','--push','origin')
 return /^(https:\/\/github\.com\/|git@github\.com:)qxxiit\/qxxiit\.github\.io(?:\.git)?$/.test(remote)&&git('branch','--show-current')==='master'&&git('rev-parse','--show-prefix')==='_src/'&&git('ls-files','--error-unmatch','build.mjs')==='build.mjs'
 }catch{return false}
}
export function push(slug){
 requireSlug(slug)
 if(!canPush())throw Error('전용 원격 저장소와 master 브랜치를 확인하세요.')
 const target=sourcePath(slug)
 if(!fs.existsSync(target)||fs.existsSync(file(slug)))throw Error('먼저 현재 글을 블로그에 반영하세요.')
 try{
 openSource(slug,fs.readFileSync(target),readSourceKey())
 if(git('ls-files','--','posts').split('\n').some(p=>p&&!/^posts\/[a-z0-9-]+\.md\.enc$/.test(p)))throw Error()
 git('fetch','origin','master')
 const upstream=git('rev-parse','origin/master')
 const cwd='_src/'
 if(git('diff','--cached','--name-only'))throw Error()
 const edited=git('diff','--name-only','HEAD').split('\n').filter(Boolean)
 if(edited.some(x=>x!==cwd+target)||git('ls-files','--others','--exclude-standard','--','posts').split('\n').filter(Boolean).some(x=>x!==target))throw Error()
 if(git('status','--porcelain','--',target)){
 if(git('rev-parse','HEAD')!==upstream)throw Error()
 const files=exportSite('..')
 const paths=[target,...files.map(f=>'../'+f)]
 git('add','--',...paths)
 git('commit','--only','-m','Publish article','--',...paths)
 }else if(git('log','-1','--format=%s')!=='Publish article'||!git('diff','--name-only','HEAD^','HEAD','--',target)||git('rev-parse','HEAD^')!==upstream)throw Error()
 git('push','origin','HEAD:master')
 }catch{throw Error('Git 전송 실패. 인증, 미전송 변경, 스테이징 또는 원격 기록을 확인하세요. 로컬 글은 저장됐습니다.')}
}
