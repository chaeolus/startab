import { startBoard, validate } from './model.js'
import { newWorkspace } from './catalog.js'

export async function api(path,body,method=body?'POST':'GET') {
  const response = await fetch('/api/'+path,{
    method, signal:AbortSignal.timeout(12000),
    cache:method==='GET'&&path.startsWith('icons/')?'force-cache':'default',
    headers:body?{'Content-Type':'application/json'}:{},
    body:body?JSON.stringify(body):undefined
  })
  const result=await response.json().catch(()=>null)
  if(response.status===401 && view.signedIn) lock()
  if(response.status===503 && view.signedIn && result?.error==='站点登录信息尚未配置完整') lock(false)
  if (!response.ok || !result) throw Object.assign(Error(result?.error||'云端暂时不可用'),{status:response.status})
  return result
}

let view = {loading:true}
let draft=null,epoch=0
const sessions=typeof BroadcastChannel==='function' ? new BroadcastChannel('startab.session') : null
const listeners=new Set()
export const subscribe = listener=>{listeners.add(listener);return ()=>listeners.delete(listener)}
export const snapshot = ()=>view
function patch(changes) {
  view={...view,...changes}
  listeners.forEach(fn=>fn())
}
function lock(configured=true,offline=false) {
  epoch++
  if(view.pending) draft={data:view.data,revision:view.revision}
  patch({loading:false,signedIn:false,data:null,iconIndex:null,active:null,revision:0,
    pending:false,conflict:false,offline,configured,error:''})
}
function replace(data,remote) {
  patch({loading:false,data,active:startBoard(data),signedIn:true,revision:remote.revision,iconIndex:remote.iconIndex,
    pending:false,error:'',conflict:false,offline:false,configured:true})
}
export async function load() {
  const id=epoch
  try {
    const remote=await api('state')
    if(epoch!==id)return
    if(remote.signedIn) replace(remote.data?validate(remote.data):newWorkspace(),remote)
    else lock(remote.configured)
  } catch { if(epoch===id)lock(true,true) }
}

export async function login(username,password) {
  const id=++epoch
  await api('login',{username,password})
  const remote=await api('state')
  if(epoch!==id)return
  if(!remote.signedIn) throw Error('请允许此站点使用 Cookie 后重试')
  if(draft) {
    const {data,revision}=draft
    draft=null
    replace(data,{revision,iconIndex:remote.iconIndex})
    const conflict=remote.revision!==revision
    patch({pending:true,conflict,error:conflict?'云端已有更新，请选择要保留的版本':''})
    if(!view.conflict) save()
    return
  }
  replace(remote.data?validate(remote.data):newWorkspace(),remote)
}

export async function logout() {
  if(view.pending) throw Error('还有未同步的修改，请先同步或备份')
  await api('logout',{})
  lock()
  sessions?.postMessage('logout')
}

export function edit(fn) {
  if(!view.signedIn)throw Error('请先登录')
  const data=structuredClone(view.data)
  fn(data)
  validate(data)
  const active=data.boards.some(b=>b.id===view.active)?view.active:startBoard(data)
  patch({data,active,pending:true})
  save()
}

export function switchBoard(id,temporary=false) {
  if(!view.data?.boards.some(b=>b.id===id)) return
  if(!temporary && view.data.prefs.remember && view.data.last!==id) edit(data=>{data.last=id})
  patch({active:id})
}

let saving=false
export async function save() {
  if(!view.signedIn||saving||view.conflict||!view.pending) return
  saving=true
  const id=epoch
  patch({error:''})
  try {
    while(view.pending && !view.conflict) {
      const {data,revision}=view
      const result=await api('state',{data,revision},'PUT')
      if(epoch!==id)return
      patch({revision:result.revision,pending:view.data!==data})
    }
  } catch(e) {
    if(epoch===id)patch({error:e.status?e.message:'网络不可用，修改尚未同步',conflict:e.status===409})
  } finally {saving=false}
}

export async function resolveConflict(keepMine) {
  const remote=await api('state')
  if(!remote.signedIn)return lock(remote.configured)
  if(keepMine) {
    patch({revision:remote.revision,conflict:false,error:''})
    await save()
  } else replace(remote.data||newWorkspace(),remote)
}

let checking=false
export async function refresh() {
  if(checking||!view.signedIn||document.hidden) return
  const before=view
  checking=true
  try {
    const remote=await api('state?revision='+before.revision)
    if(view!==before)return
    if(!remote.signedIn)return lock(remote.configured)
    if(view.pending || document.querySelector('dialog,[data-moving]'))return
    if(!remote.unchanged) {
      replace(validate(remote.data),remote)
      if(remote.data.boards.some(b=>b.id===before.active)) patch({active:before.active})
    } else if(view.offline) patch({offline:false})
  } catch {if(view===before)patch({offline:true})}
  finally {checking=false}
}
window.addEventListener('beforeunload',e=>{if(view.pending||draft){e.preventDefault();e.returnValue=true}})
window.addEventListener('online',()=>view.pending?save():refresh())
window.addEventListener('focus',refresh)
document.addEventListener('visibilitychange',refresh)
sessions?.addEventListener('message',e=>{if(e.data==='logout')lock()})
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
setInterval(refresh,60000)
