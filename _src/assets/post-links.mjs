import {render} from '../render.mjs'

// The same two canonical encodings are used by the native editor and builder.
export function parsePostToken(value){
 const m=/^\[\[(w[a-f0-9]{24})(?:#(s[1-9]\d{0,5}))?\]\]$/.exec(value)
 return m?{id:m[1],heading:m[2]||''}:null
}
export function parsePostHref(value){
 const m=/^#qx-(w[a-f0-9]{24})(?:-(s[1-9]\d{0,5}))?$/.exec(value)
 return m?{id:m[1],heading:m[2]||''}:null
}
export function postLinkToken({id,heading}){
 return '[['+id+(heading?'#'+heading:'')+']]'
}
export function postLinkHref({id,heading}){
 return '#qx-'+id+(heading?'-'+heading:'')
}

// Each section has a stored identity, independent of its current HTML anchor.
// Match unchanged headings first (including moves). Resolve remaining renames
// by anchor. A retired number must never be assigned to an inserted heading.
export function postHeadings(p,view){
 if(!p.body||p.format==='text')return []
 const {toc}=view||render(p.body,false,p.format)
 const old=(p.headingRefs||[]).filter(h=>/^s[1-9]\d{0,5}$/.test(h.id))
 const remaining=new Set(old.map(h=>h.id))
 let seq=old.reduce((n,h)=>Math.max(n,+h.id.slice(1)),Number(p.headingSeq)||0)
 const rows=toc.map(({id:anchor,text})=>({id:'',text,anchor}))
 function match(row,rule){
  const prior=old.find(h=>remaining.has(h.id)&&rule(h))
  if(prior){remaining.delete(prior.id);row.id=prior.id}
 }
 for(const row of rows)match(row,h=>h.text===row.text&&h.anchor===row.anchor)
 for(const row of rows)if(!row.id)match(row,h=>h.text===row.text)
 for(const row of rows)if(!row.id)match(row,h=>(h.anchor||h.id)===row.anchor)
 for(const row of rows)if(!row.id)row.id='s'+(++seq)
 return rows
}

// Collect only real anchors. Quoted code examples are not references.
export function postHrefs(p,view){
 if(!view&&(!p.body||p.format==='text'||!/(?:\[\[|#qx-|\.html|href|\]\(|https?:|sealed|\.private|%)/i.test(p.body)))return []
 return [...(view||render(p.body,false,p.format)).html.matchAll(/<a\b[^>]*? href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'))
}
export function postReferences(p,view){
 const refs=[]
 for(const href of postHrefs(p,view)){
  const ref=parsePostHref(href)
  if(ref)refs.push({...ref,kind:'inline'})
 }
 for(const [key,kind] of [['readBefore','before'],['readNext','next']]){
  if(p[key])refs.push({id:p[key].id,heading:p[key].heading||'',kind})
 }
 return refs
}

export function localPostTarget(href){
 if(!href||href[0]==='#')return null
 let url,path,heading
 try{
  url=new URL(href,'https://qxxiit.github.io/')
  if(url.hostname.toLowerCase().replace(/\.$/,'')!=='qxxiit.github.io')return null
  path=decodeURIComponent(url.pathname).replace(/^\/+|\/+$/g,'')
  heading=decodeURIComponent(url.hash.slice(1))
 }catch{return {slug:'locked',heading:''}}
 if(path==='where-diffusion-generalizes')return null
 if(/^(?:locked(?:\.html)?(?:\/|$)|sealed\/|\.private\/|protected-index\.json|_src\/)/i.test(path))return {slug:'locked',heading}
 const slug=/^([a-z0-9][a-z0-9-]{0,79})(?:\.html)?$/i.exec(path)?.[1]
 if(!slug||/^(?:index|notes|research|playground|studio|about|cv|404)$/.test(slug))return null
 return {slug,heading}
}
export function localPostTargets(p,view){
 return postHrefs(p,view).map(localPostTarget).filter(Boolean)
}
