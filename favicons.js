import {declaredIcon, publicHost} from './model.js'

// Only this site's HTTPS homepage (including its www alias) may redirect discovery.
export function redirectTarget(location,base){
  const next=declaredIcon(location,base)
  const host=url=>new URL(url).hostname.replace(/^www\./,'')
  return next&&host(next)===host(base)?next:''
}

// The browser probes the actual site first. No saved link, path or query is
// passed to lookup, and non-standard ports never leave the direct branch.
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
  if(await tryImages([src]))return src
  if(!port){
    const declared=await tryImages((await candidates()).slice(0,3))
    if(declared)return declared
  }
  const common=await tryImages([origin+'/favicon.png',origin+'/apple-touch-icon.png'])
  if(common||port||!allowBackup)return common
  for(const provider of ['google','duckduckgo']){
    const result=await tryImages(await candidates(provider))
    if(result)return result
  }
  return ''
}

// Worker only. Fetch from a fixed provider, with no browser headers or cookies.
// Limit both the MIME types and the streamed bytes before returning a data URL.
export async function lookupIcon(host,provider,request=fetch){
  if(!publicHost(host)||!['google','duckduckgo'].includes(provider))return []
  const url=provider==='google'
    ?'https://www.google.com/s2/favicons?sz=32&domain='+encodeURIComponent(host)
    :'https://icons.duckduckgo.com/ip3/'+encodeURIComponent(host)+'.ico'
  const options={redirect:'manual',signal:AbortSignal.timeout(3500)}
  const limit=131072
  try{
    let res=await request(url,options)
    if(provider==='google'&&res.status>=300&&res.status<400){
      await res.body?.cancel()
      const target=declaredIcon(res.headers.get('location'),url)
      if(!target||!/^t\d+\.gstatic\.com$/.test(new URL(target).hostname))return []
      res=await request(target,options)
    }
    const type=res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    if(res.status!==200||!/^image\/(png|jpeg|webp|x-icon|vnd\.microsoft\.icon)$/.test(type)
      ||Number(res.headers.get('content-length'))>limit){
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
  }catch{return []}
}
