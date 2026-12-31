import { unstable_dev } from 'wrangler'
import { strict as assert } from 'node:assert'
import { initialState, addItem } from './model.js'

const username='测试用户'+crypto.randomUUID(), password=crypto.randomUUID(), next=crypto.randomUUID()
const start=vars=>unstable_dev('worker.js',{
  config:'wrangler.jsonc', local:true, persist:false, port:0, ip:'127.0.0.1',
  vars, logLevel:'error', experimental:{disableExperimentalWarning:true}
})
let worker
async function request(path, session='', body, expected=200, source){
  const origin='http://'+worker.address+':'+worker.port
  const res=await fetch(origin+'/api/'+path,{
    method:body?(path==='state'?'PUT':'POST'):'GET',
    headers:{origin:source??origin,'content-type':'application/json',cookie:session},
    body:body?JSON.stringify(body):undefined
  })
  const data=await res.json()
  assert.equal(res.status,expected,path+' '+(data.error||''))
  const cookie=res.headers.get('set-cookie')
  if(cookie)assert.match(cookie,/HttpOnly; SameSite=Strict/)
  return {...data,cookie:cookie?.split(';')[0]}
}
for(const vars of [{ADMIN_USERNAME:'',ADMIN_PASSWORD:password},{ADMIN_USERNAME:username,ADMIN_PASSWORD:''}]){
  worker=await start(vars)
  try{
    const state=await request('state')
    assert.equal(state.signedIn,false)
    assert.equal(state.configured,false)
    await request('login','',{username,password},503)
  }finally{await worker.stop()}
}
worker=await start({ADMIN_USERNAME:username,ADMIN_PASSWORD:password})
try{
  const origin='http://'+worker.address+':'+worker.port
  const home=await fetch(origin)
  assert.ok(home.ok)
  assert.match(await home.text(),/<title>StarTab/)
  assert.equal((await request('state')).signedIn,false)
  await request('login','',{username,password},403,'https://example.org')
  await request('login','',{password},403)
  await request('login','',{username:'wrong',password},403)
  await request('login','',{username,password:'wrong'},403)
  const first=(await request('login','',{username,password})).cookie
  const second=(await request('login','',{username,password})).cookie
  assert.ok(first&&second&&first!==second)
  assert.equal((await request('state',first)).data,null)
  const data=initialState()
  await request('state','',{data,revision:0},401)
  await request('state',first,{data:{},revision:0},400)
  assert.equal((await request('state',first,{data,revision:0})).revision,1)
  assert.deepEqual((await request('state',second)).data,data)
  assert.ok((await request('state?revision=1',second)).unchanged)
  await request('state',second,{data,revision:0},409)
  addItem(data,'boards',{name:'工作'})
  await request('state',first,{data,revision:1})
  await request('exports','',null,401)
  await request('exports',first,{kind:'json',revision:1,icons:false},409)
  const record=await request('exports',first,{kind:'json',revision:2,icons:false})
  assert.equal((await request('exports',second)).rows[0].id,record.id)
  assert.deepEqual((await request('exports?id='+record.id,second)).snapshot,data)
  await request('exports?id='+record.id,'',null,401)
  await request('exports?id=missing',first,null,404)
  assert.equal((await request('state')).data,undefined)
  await request('title',first,{url:'http://localhost/'},422)
  await request('icons','',{host:'example.org'},401)
  await request('icons',first,{host:'localhost'},400)
  await request('icons',first,{host:'example.org/private'},400)
  await request('icons','',{host:'example.org',provider:'google'},401)
  for(const host of ['localhost','router.lan','192.168.0.1','[::1]','internal.corp','example.org:8443','example.org?a=b','a@b.org','https://example.org/path'])
    await request('icons',first,{host,provider:'duckduckgo'},400)
  await request('icons',first,{host:'example.org',provider:'unknown'},400)
  const host='docs.example.org'
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAGUlEQVR4nO3BMQEAAADCoPVP7WENoAAAAG4MIAABt9NlCQAAAABJRU5ErkJggg=='
  const icon={host,image,backup:true}
  await request('icons/cache','',icon,401)
  for(const invalid of [{host:'internal.lan'},{host:'example.org:8443'},{image:'data:image/png;base64,AAAA'},{backup:1}])
    await request('icons/cache',first,{...icon,...invalid},400)
  const saved=await request('icons/cache',first,icon)
  assert.ok(saved.expires>Date.now()+29*86400000)
  const path='icons/'+saved.id
  await request(path,'',undefined,401)
  assert.equal((await request(path,second)).image,image)
  const cached=await fetch(origin+'/api/'+path,{headers:{cookie:first}})
  assert.match(cached.headers.get('cache-control'),/^private, max-age=\d+, immutable$/)
  assert.equal(cached.headers.get('vary'),'Cookie')
  await cached.body.cancel()
  const state=await request('state',second)
  assert.equal(state.revision,2)
  assert.deepEqual(state.data,data)
  assert.equal(state.iconIndex[host].id,saved.id)
  assert.equal(state.iconIndex[host].backup,true)
  assert.ok(!JSON.stringify(state).includes(image))
  assert.equal((await request('state?revision=2',first)).iconIndex,undefined)
  assert.equal((await request('state')).iconIndex,undefined)
  const primary=await request('icons/cache',second,{...icon,backup:false})
  assert.notEqual(primary.id,saved.id)
  assert.equal((await request('icons/cache',first,icon)).id,primary.id)
  await request(path,second,undefined,404)
  assert.equal((await request('state',first)).iconIndex[host].backup,false)
  console.log('已验证图标鉴权、缓存复用、原站图标优先及书签版本隔离')
  const updated=(await request('password',first,{password,next})).cookie
  assert.equal((await request('state',second)).signedIn,false)
  assert.deepEqual((await request('state',updated)).data,data)
  await request('logout',updated,{})
  assert.equal((await request('state',updated)).signedIn,false)
  await request('login','',{username,password},403)
  const again=(await request('login','',{username,password:next})).cookie
  assert.deepEqual((await request('state',again)).data,data)
  console.log('已验证部署配置、用户名和密码、空白初始化、同步冲突、改密与退出')
}finally{await worker.stop()}
