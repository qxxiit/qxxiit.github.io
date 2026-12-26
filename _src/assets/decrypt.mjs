const utf8=new TextEncoder()
const aad=id=>utf8.encode('qxxiit-v2/'+id)
async function unlockKey(salt,pass){
 const material=await crypto.subtle.importKey('raw',utf8.encode(pass),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function encrypt(id,posts,pass){
 if(!pass.trim()||!posts.length)throw Error('Empty')
 const salt=crypto.getRandomValues(new Uint8Array(16))
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const key=await unlockKey(salt,pass)
 const zipped=await new Response(new Blob([JSON.stringify(posts)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(id)},key,zipped)
 return new Uint8Array(await new Blob([salt,iv,bytes]).arrayBuffer())
}
export async function decrypt(id,bytes,pass){
 const key=await unlockKey(bytes.slice(0,16),pass)
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28),additionalData:aad(id)},key,bytes.slice(28))
 return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
