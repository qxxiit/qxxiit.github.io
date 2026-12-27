// Owner-side only. Public HTML, media and the search index remain readable.
// Neither this module nor the source key belongs in browser assets.
import fs from 'node:fs'
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'

const keyPath='.private/keys/post-source.key'
const prefix='QXPOST1.'
function problem(message){
 const error=new Error(message)
 error.forEditor=true
 throw error
}
export function readSourceKey(){
 try{
  const info=fs.lstatSync(keyPath)
  if(info.isFile()&&info.size===32){
   const key=fs.readFileSync(keyPath)
   if(key.length===32)return key
  }
 }catch{}
 problem('공개 원고 암호화 키를 읽을 수 없어요. 이 Mac의 백업에서 _src/'+keyPath+' 파일을 복원하세요.')
}
export function sourcePath(slug){
 if(typeof slug!=='string'||!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug))problem('공개 원고 주소가 올바르지 않아요.')
 return 'posts/'+slug+'.md.enc'
}
const context=slug=>Buffer.from(prefix+sourcePath(slug))
export function sealSource(slug,plain,key){
 const nonce=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:16})
 cipher.setAAD(context(slug))
 const data=Buffer.concat([nonce,cipher.update(plain),cipher.final(),cipher.getAuthTag()])
 return Buffer.from(prefix+data.toString('base64')+'\n')
}
export function openSource(slug,bytes,key){
 try{
  const s=bytes.toString('utf8')
  if(!s.startsWith(prefix)||!s.endsWith('\n'))throw Error()
  const body=s.slice(prefix.length,-1)
  const data=Buffer.from(body,'base64')
  if(data.length<28||data.toString('base64')!==body)throw Error()
  const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(0,12),{authTagLength:16})
  decipher.setAAD(context(slug))
  decipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()])
 }catch{problem('공개 원고를 열 수 없어요. 원고 암호화 키와 파일을 확인하세요.')}
}
export function readSource(slug,key=readSourceKey()){
 return openSource(slug,fs.readFileSync(sourcePath(slug)),key)
}
