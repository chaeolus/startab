import {declaredIcon, publicHost} from './model.js'

// Only this site's HTTPS homepage (including its www alias) may redirect discovery.
export function redirectTarget(location,base){
  const next=declaredIcon(location,base)
  const host=url=>new URL(url).hostname.replace(/^www\./,'')
  return next&&host(next)===host(base)?next:''
}

// A tab icon with the right size wins over a generic root file or touch tile.
// For equivalent declarations use the last one, as browsers do.
export function rankIcons(entries,root){
  function priority({url,sizes,type,touch,implicit}){
    if(touch)return 5
    if(implicit)return 4
    const hints=(sizes||'').toLowerCase().split(/\s+/)
    if(hints.includes('32x32')||hints.includes('any')||type==='image/svg+xml'||/\.svg(?:\?|$)/i.test(url))return 0
    if(hints.includes('16x16'))return 1
    return sizes?3:2
  }
  const sorted=[...entries].reverse()
  if(root)sorted.push({url:root,implicit:true})
  sorted.sort((a,b)=>priority(a)-priority(b))
  return [...new Set(sorted.map(entry=>entry.url))].slice(0,3)
}

// No saved link, path or query is passed to lookup. Non-standard ports
// never leave the browser's direct branch.
export async function resolveIcon(src,allowBackup,load,lookup){
  if(!src)return ''
  const {hostname,port,origin}=new URL(src)
  if(!publicHost(hostname))return ''
  const tried=new Set()
  async function tryImages(list){
    for(const url of list){
      if(!url||tried.has(url))continue
      tried.add(url)
      if(await load(url))return url
    }
    return ''
  }
  async function candidates(provider){
    try{return await lookup(hostname,provider)}catch{return []}
  }
  if(!port){
    const declared=await tryImages((await candidates()).slice(0,3))
    if(declared)return declared
  }
  const common=await tryImages([src,origin+'/favicon.png',origin+'/apple-touch-icon.png'])
  if(common||port||!allowBackup)return common
  for(const provider of ['google','duckduckgo']){
    const result=await tryImages(await candidates(provider))
    if(result)return result
  }
  return ''
}

// Only used as an <img> source. Never serve remote content as a document.
async function imageData(res,site=false){
  const limit=131072
  const type=res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  const allowed=/^image\/(png|jpeg|webp|x-icon|vnd\.microsoft\.icon)$/.test(type)
    ||site&&['image/svg+xml','image/gif','image/ico'].includes(type)
  if(res.status!==200||!allowed||Number(res.headers.get('content-length'))>limit||!res.body){
    await res.body?.cancel()
    return []
  }
  const reader=res.body.getReader()
  let binary=''
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    if(binary.length+value.byteLength>limit){await reader.cancel();return []}
    for(let i=0;i<value.length;i+=8192)binary+=String.fromCharCode(...value.subarray(i,i+8192))
  }
  return binary?['data:'+type+';base64,'+btoa(binary)]:[]
}

// The Worker derives every path from the public origin or its own homepage
// discovery. It never accepts an image URL supplied by the browser.
export async function siteIcon(host,discover,request=fetch){
  if(!publicHost(host))return {}
  const src='https://'+host+'/favicon.ico'
  const timeout=AbortSignal.timeout(9500)
  let image='',declared=[]
  await resolveIcon(src,false,async url=>{
    if(timeout.aborted||!declaredIcon(url,src))return false
    try{
      const options={redirect:'manual',signal:AbortSignal.any([timeout,AbortSignal.timeout(3000)]),
        headers:{accept:'image/*','user-agent':'StarTab/1.0 (favicon lookup)'}}
      let res=await request(url,options)
      if(res.status>=300&&res.status<400){
        await res.body?.cancel()
        const next=redirectTarget(res.headers.get('location'),url)
        if(!next||next===url)return false
        res=await request(next,options)
      }
      image=(await imageData(res,true))[0]
      return !!image
    }catch{return false}
  },async()=>declared=await discover(host))
  return {image,declared}
}

// Worker only. Fetch from a fixed provider, with no browser headers or cookies.
export async function lookupIcon(host,provider,request=fetch){
  if(!publicHost(host)||!['google','duckduckgo'].includes(provider))return []
  const url=provider==='google'
    ?'https://www.google.com/s2/favicons?sz=32&domain='+encodeURIComponent(host)
    :'https://icons.duckduckgo.com/ip3/'+encodeURIComponent(host)+'.ico'
  const options={redirect:'manual',signal:AbortSignal.timeout(3500)}
  try{
    let res=await request(url,options)
    if(provider==='google'&&res.status>=300&&res.status<400){
      await res.body?.cancel()
      const target=declaredIcon(res.headers.get('location'),url)
      if(!target||!/^t\d+\.gstatic\.com$/.test(new URL(target).hostname))return []
      res=await request(target,options)
    }
    return await imageData(res)
  }catch{return []}
}

export function iconPng(bitmap){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=32
  const ctx=canvas.getContext('2d')
  ctx.imageSmoothingQuality='high'
  const scale=32/Math.max(bitmap.width,bitmap.height)
  const w=bitmap.width*scale,h=bitmap.height*scale
  ctx.drawImage(bitmap,(32-w)/2,(32-h)/2,w,h)
  return canvas.toDataURL('image/png')
}

export function validThumbnail(image){
  return typeof image==='string'&&image.length<=7500
    &&/^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAg[A-Za-z0-9+/]+={0,2}$/.test(image)
}

// Only flat, nearly white or black artwork with a transparent background
// may follow the theme. Preserve multicolour logos and opaque tiles.
export function monochromeIcon(pixels){
  let transparent=0,light=false,dark=false
  for(let i=0;i<pixels.length;i+=4){
    if(pixels[i+3]<16){transparent++;continue}
    const min=Math.min(pixels[i],pixels[i+1],pixels[i+2])
    const max=Math.max(pixels[i],pixels[i+1],pixels[i+2])
    if(max-min>20)return false
    if(min>=220)light=true
    else if(max<=48)dark=true
    else return false
    if(light&&dark)return false
  }
  return (light||dark)&&transparent>=pixels.length/40
}
