import {test} from 'node:test'
import assert from 'node:assert/strict'
import {iconUrl} from './model.js'
import {resolveIcon, lookupIcon, redirectTarget, siteIcon, validThumbnail, monochromeIcon, rankIcons} from './favicons.js'

const src=iconUrl({url:'https://docs.example.org/private?q=foo#bar'})
test('优先选标签页尺寸和矢量图标，同等条件取靠后的声明并去重',()=>{
  const entries=[
    {url:'legacy.ico'}, {url:'tile.png',sizes:'192x192'},
    {url:'touch.png',touch:true,sizes:'32x32'},
    {url:'small.png',sizes:'16x16'}, {url:'logo.svg'},
    {url:'tab.png',sizes:'16x16 32x32'}, {url:'tab.png'}
  ]
  assert.deepEqual(rankIcons(entries),['tab.png','logo.svg','small.png'])
  assert.deepEqual(rankIcons([{url:'touch.png',touch:true}],src),[src,'touch.png'])
  assert.deepEqual(rankIcons([{url:'a',sizes:'any'},{url:'b',type:'image/svg+xml'},{url:'b'}]),['b','a'])
})

test('透明底黑白单色图标跟随主题，保留彩色、双色、实底和空白图标',()=>{
  const clear=[0,0,0,0],black=[16,17,19,255],white=[255,255,255,255]
  const mono=(...rgba)=>monochromeIcon(new Uint8ClampedArray(rgba.flat()))
  assert.ok(mono(clear,white,[255,255,255,84]))
  assert.ok(mono(clear,black))
  assert.equal(mono(clear,black,white),false)
  assert.equal(mono(clear,white,[17,80,191,255]),false)
  assert.equal(mono(clear,[10,44,16,255]),false)
  assert.equal(mono(clear,[110,110,110,255]),false)
  assert.equal(mono(white,white),false)
  assert.equal(mono(clear,clear),false)
})

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAGUlEQVR4nO3BMQEAAADCoPVP7WENoAAAAG4MIAABt9NlCQAAAABJRU5ErkJggg=='
test('持久化缩略图只允许 32 × 32 的限长 PNG',()=>{
  assert.ok(validThumbnail(png))
  for(const input of [null,src,'data:image/png;base64,AAAA',png.replace('CAAAAAg','DAAAAAg'),png+'x'.repeat(8192)])
    assert.equal(validThumbnail(input),false)
})

test('获取网站图片时只访问公开 HTTPS 地址，不跟随跨站跳转或保存错误页',async()=>{
  const urls=[]
  const request=async(url,options)=>{
    urls.push(url)
    assert.equal(options.redirect,'manual')
    assert.equal(options.headers.cookie,undefined)
    if(url===src)return Response.redirect('https://elsewhere.org/',302)
    if(url.endsWith('error.png'))return new Response('<html>',{headers:{'content-type':'text/html'}})
    return new Response(Buffer.from(png.split(',')[1],'base64'),{headers:{'content-type':'image/png'}})
  }
  const discover=async()=>['https://127.0.0.1/private','https://docs.example.org/error.png','https://cdn.example.org/site.png']
  for(const host of ['localhost','docs.example.org:8443','example.org/login','internal.lan']){
    assert.deepEqual(await siteIcon(host,discover,request),{})
  }
  assert.equal((await siteIcon('docs.example.org',discover,request)).image,png)
  assert.deepEqual(urls,['https://docs.example.org/error.png','https://cdn.example.org/site.png'])
  urls.length=0
  await siteIcon('docs.example.org',async()=>[],request)
  assert.deepEqual(urls,[src,'https://docs.example.org/favicon.png'])
})

test('根图标和声明地址失效时，使用备用服务且只传主机名',async()=>{
  const calls=[]
  const lookup=async(host,provider)=>{
    calls.push([host,provider])
    if(!provider)return ['https://docs.example.org/removed.png']
    if(provider==='google')throw Error('timeout')
    return ['data:image/png;base64,AAAA']
  }
  const result=await resolveIcon(src,true,async url=>url.startsWith('data:'),lookup)
  assert.equal(result,'data:image/png;base64,AAAA')
  assert.deepEqual(calls,[[ 'docs.example.org',undefined ],['docs.example.org','google'],['docs.example.org','duckduckgo']])
})

test('声明优先于旧根图标，声明失效才回退，关闭备用服务后不向外查询',async()=>{
  const calls=[]
  const lookup=async(host,provider)=>{calls.push(provider);return ['https://docs.example.org/brand.svg']}
  assert.equal(await resolveIcon(src,true,async()=>true,lookup),'https://docs.example.org/brand.svg')
  assert.equal(await resolveIcon(src,true,async url=>url===src,lookup),src)
  assert.equal(await resolveIcon(src,false,async()=>false,lookup),'')
  assert.deepEqual(calls,[undefined,undefined,undefined])
})

test('自定义端口只在原地址尝试常用文件，内网地址完全跳过',async()=>{
  const urls=[],calls=[]
  const load=async url=>{urls.push(url);return url.endsWith('favicon.png')}
  const lookup=async(...args)=>{calls.push(args);return []}
  const host='https://cloud.example.org:8443'
  assert.equal(await resolveIcon(iconUrl({url:host+'/login'}),true,load,lookup),host+'/favicon.png')
  assert.equal(await resolveIcon(iconUrl({url:'https://host.local/'}),true,load,lookup),'')
  assert.deepEqual(urls,[host+'/favicon.ico',host+'/favicon.png'])
  assert.deepEqual(calls,[])
})

test('备用服务只接受成功返回的限量图片，跳过错误页、占位响应及超大图片',async()=>{
  const query=async(status,mime,bytes)=>lookupIcon('docs.example.org','duckduckgo',async()=>new Response(new Uint8Array(bytes),{status,headers:{'content-type':mime}}))
  assert.deepEqual(await query(404,'image/png',512),[])
  assert.deepEqual(await query(200,'text/html',256),[])
  assert.deepEqual(await query(200,'image/png',300000),[])
  assert.match((await query(200,'image/png',100))[0],/^data:image\/png;base64,/)
})

test('首页跳转仅允许当前 HTTPS 站点或其 www 形式',()=>{
  const base='https://example.org/'
  assert.equal(redirectTarget('/docs/',base),'https://example.org/docs/')
  assert.equal(redirectTarget('https://www.example.org/',base),'https://www.example.org/')
  for(const dest of ['http://example.org/','https://host.example.org/','https://example.org:8443/','//127.0.0.1/','//example.org.invalid/','https://a:b@example.org/'])
    assert.equal(redirectTarget(dest,base),'')
})

test('Google 只跟随图标 CDN 跳转，拒绝未知主机和带路径的参数',async()=>{
  const requests=[]
  const mock=async url=>{
    requests.push(url)
    return Response.redirect('https://example.org/no-icon',302)
  }
  assert.deepEqual(await lookupIcon('docs.example.org','google',mock),[])
  assert.deepEqual(await lookupIcon('docs.example.org/path?token=test','google',mock),[])
  assert.deepEqual(requests,['https://www.google.com/s2/favicons?sz=32&domain=docs.example.org'])
})
