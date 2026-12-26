export async function unlockKey(bytes,pass,grant){
 const alg={name:'AES-GCM',length:256}
 if(grant)return crypto.subtle.importKey('raw',Uint8Array.from(atob(grant),c=>c.charCodeAt(0)),alg,false,['encrypt','decrypt'])
 const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:bytes.slice(0,16),iterations:600000},material,alg,false,['encrypt','decrypt'])
}
export async function decrypt(id,bytes,pass,grant){
 const key=await unlockKey(bytes,pass,grant)
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28),additionalData:new TextEncoder().encode('qxxiit-v1/'+id)},key,bytes.slice(28))
 return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}
