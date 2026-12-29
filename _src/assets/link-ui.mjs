import {esc} from '../render.mjs'

// Only emit display fields from the public graph. Never serialize a post or
// its internal link reference into the reader.
function connection(post,label=''){
 if(!post?.title||!/^(?!locked\.html)[a-z0-9][a-z0-9-]*\.html(?:#[a-zA-Z0-9_-]+)?$/.test(post.url))return ''
 const title=[post.title,post.headingTitle].filter(Boolean).join(' › ')
 const prefix=label?'<small>'+label+'</small>':''
 return '<a class="post-link" href="'+esc(post.url)+'" data-preview-title="'+esc(title)+
  '" data-preview-summary="'+esc(post.summary)+'">'+prefix+'<strong>'+esc(title)+'</strong></a>'
}

export function articleConnections({backlinks=[],before,next}={}){
 const path=connection(before,'먼저 읽기')+connection(next,'이어 읽기')
 const mentions=backlinks.map(post=>connection(post)).filter(Boolean)
 if(!path&&!mentions.length)return ''
 return '<section class="articleConnections" aria-label="관련 글">'+
  (path?'<div class="readingPath">'+path+'</div>':'')+
  (mentions.length?'<h2>이 글을 언급한 글</h2><ul role="list">'+mentions.map(link=>'<li>'+link+'</li>').join('')+'</ul>':'')+
  '</section>'
}
