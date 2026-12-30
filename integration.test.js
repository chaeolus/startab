import { unstable_dev } from 'wrangler'
import { strict as assert } from 'node:assert'
import { initialState } from './model.js'

const password=crypto.randomUUID(), next=crypto.randomUUID()
const worker=await unstable_dev('worker.js',{
  config:'wrangler.jsonc', local:true, persist:false, port:0, ip:'127.0.0.1',
  vars:{ADMIN_PASSWORD:password}, experimental:{disableExperimentalWarning:true}
})
const origin='http://'+worker.address+':'+worker.port
async function request(path, session='', body, expected=200, source=origin){
  const res=await fetch(origin+'/api/'+path,{
    method:body?(path==='state'?'PUT':'POST'):'GET',
    headers:{origin:source,'content-type':'application/json',cookie:session},
    body:body?JSON.stringify(body):undefined
  })
  const data=await res.json()
  assert.equal(res.status,expected,path+' '+(data.error||''))
  const cookie=res.headers.get('set-cookie')
  if(cookie)assert.match(cookie,/HttpOnly; SameSite=Strict/)
  return {...data,cookie:cookie?.split(';')[0]}
}
try{
  const home=await fetch(origin)
  assert.ok(home.ok)
  assert.match(await home.text(),/<title>startab/)
  assert.equal((await request('state')).signedIn,false)
  await request('login','',{password},403,'https://example.org')
  await request('login','',{password:'wrong'},403)
  const first=(await request('login','',{password})).cookie
  const second=(await request('login','',{password})).cookie
  assert.ok(first&&second&&first!==second)
  const data=initialState()
  await request('state','',{data,revision:0},401)
  await request('state',first,{data:{},revision:0},400)
  assert.equal((await request('state',first,{data,revision:0})).revision,1)
  assert.deepEqual((await request('state',second)).data,data)
  assert.ok((await request('state?revision=1',second)).unchanged)
  await request('state',second,{data,revision:0},409)
  await request('title',first,{url:'http://localhost/'},422)
  const updated=(await request('password',first,{password,next})).cookie
  assert.equal((await request('state',second)).signedIn,false)
  assert.deepEqual((await request('state',updated)).data,data)
  await request('logout',updated,{})
  assert.equal((await request('state',updated)).signedIn,false)
  await request('login','',{password},403)
  assert.ok((await request('login','',{password:next})).cookie)
  console.log('已验证静态资源、登录、跨会话同步、版本冲突、改密和退出')
}finally{await worker.stop()}
