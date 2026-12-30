import { initialState, startBoard, validate } from './model.js'

export async function api(path,body,method=body?'POST':'GET') {
  const response = await fetch('/api/'+path,{
    method, signal:AbortSignal.timeout(12000),
    headers:body?{'Content-Type':'application/json'}:{},
    body:body?JSON.stringify(body):undefined
  })
  const result=await response.json().catch(()=>null)
  if (!response.ok || !result) throw Object.assign(Error(result?.error||'云端暂时不可用'),{status:response.status})
  return result
}

const guestKey='startab.guest.1'
function localBoard() {
  const saved=localStorage.getItem(guestKey)
  return saved ? validate(JSON.parse(saved)) : initialState()
}

let view = {loading:true}
const listeners=new Set()
export const subscribe = listener=>{listeners.add(listener);return ()=>listeners.delete(listener)}
export const snapshot = ()=>view
function patch(changes) {
  view={...view,...changes}
  listeners.forEach(fn=>fn())
}
function replace(data,remote,extras={}) {
  patch({loading:false, data, active:startBoard(data), signedIn:!!remote, revision:remote?.revision||0,
    pending:false, error:'', conflict:false, offline:false, configured:true, ...extras})
}
export async function load() {
  try {
    const remote=await api('state')
    if(remote.signedIn) {
      replace(remote.data?validate(remote.data):initialState(),remote)
    } else replace(localBoard(),null,{configured:remote.configured})
  } catch {
    try { replace(localBoard(),null,{offline:true}) }
    catch { patch({loading:false,fatal:'本地数据无法读取，请先备份浏览器中的站点数据。'}) }
  }
}

export async function login(password, useLocal) {
  const guest = view.signedIn ? null : view.data
  await api('login',{password})
  const remote=await api('state')
  if(!remote.signedIn) throw Error('请允许此站点使用 Cookie 后重试')
  if(view.signedIn && view.pending) {
    patch({conflict:remote.revision!==view.revision,error:''})
    if(!view.conflict) save()
    return
  }
  const seed=useLocal && !remote.data && guest
  replace(remote.data || seed || initialState(),remote)
  if(seed) {patch({pending:true});save()}
}

export async function logout() {
  if(view.pending) throw Error('还有未同步的修改，请先同步或备份')
  await api('logout',{})
  replace(localBoard(),null)
}

export function edit(fn) {
  const data=structuredClone(view.data)
  fn(data)
  validate(data)
  if(!view.signedIn) localStorage.setItem(guestKey,JSON.stringify(data))
  const active=data.boards.some(b=>b.id===view.active)?view.active:startBoard(data)
  patch({data,active,pending:view.signedIn})
  if(view.signedIn) save()
}

export function switchBoard(id,temporary=false) {
  if(!view.data.boards.some(b=>b.id===id)) return
  if(!temporary && view.data.prefs.remember && view.data.last!==id) edit(data=>{data.last=id})
  patch({active:id})
}

let saving=false
export async function save() {
  if(!view.signedIn||saving||view.conflict||!view.pending) return
  saving=true
  patch({error:''})
  try {
    while(view.pending && !view.conflict) {
      const {data,revision}=view
      const result=await api('state',{data,revision},'PUT')
      patch({revision:result.revision,pending:view.data!==data})
    }
  } catch(e) {
    patch({error:e.status===401?'登录已过期':e.status?e.message:'网络不可用，修改尚未同步',conflict:e.status===409})
  } finally {saving=false}
}

export async function resolveConflict(keepMine) {
  const remote=await api('state')
  if(!remote.signedIn) throw Error('登录已过期')
  if(keepMine) {
    patch({revision:remote.revision,conflict:false,error:''})
    await save()
  } else replace(remote.data||initialState(),remote)
}

let checking=false
export async function refresh() {
  if(checking||!view.signedIn||view.pending||document.hidden||document.querySelector('dialog,[data-moving]')) return
  const before=view
  checking=true
  try {
    const remote=await api('state?revision='+before.revision)
    if(view!==before || document.querySelector('dialog,[data-moving]')) return
    if(!remote.signedIn) replace(localBoard(),null,{error:'登录已过期，请重新登录'})
    else if(!remote.unchanged) {
      replace(validate(remote.data),remote)
      if(remote.data.boards.some(b=>b.id===before.active)) patch({active:before.active})
    } else if(view.offline) patch({offline:false})
  } catch {if(view===before)patch({offline:true})}
  finally {checking=false}
}
window.addEventListener('beforeunload',e=>{if(view.pending){e.preventDefault();e.returnValue=true}})
window.addEventListener('online',()=>view.pending?save():refresh())
window.addEventListener('focus',refresh)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('storage',e=>{
  if(!view.signedIn && e.key===guestKey && e.newValue) replace(localBoard(),null)
})
setInterval(refresh,60000)
