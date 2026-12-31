import { DurableObject } from 'cloudflare:workers'
import { normalize, publicHost, declaredIcon, validate } from './model.js'
import {redirectTarget,lookupIcon,siteIcon,validThumbnail,rankIcons} from './favicons.js'

const enc = new TextEncoder()
const lifetime = 30*24*3600
const iconVersion='v2-'
const bytes = value => enc.encode(value)
const digest = text => crypto.subtle.digest('SHA-256', bytes(text))
const hex = buffer => Array.from(new Uint8Array(buffer), b=>b.toString(16).padStart(2,'0')).join('')
const equal = (a,b) => a.byteLength===b.byteLength && crypto.subtle.timingSafeEqual(a,b)
function json(data, status=200, headers={}) {
  return Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff',...headers}})
}
const error = (message,status=400)=>json({error:message},status)
const denied = ()=>error('请登录后再试',401)
const cookie = (token,isSecure)=>({
  'Set-Cookie':'star_session='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(token?lifetime:0)+(isSecure?'; Secure':'')
})

async function bounded(stream, limit, truncate=false) {
  if (!stream) throw Error('请求正文为空')
  const reader=stream.getReader(), decoder=new TextDecoder()
  let text=''
  try {
    while(true) {
      const {done,value}=await reader.read()
      if (done) break
      if (value.length>limit) {
        if (!truncate) throw Error('内容过大')
        text+=decoder.decode(value.slice(0,limit),{stream:true})
        break
      }
      text+=decoder.decode(value,{stream:true})
      limit-=value.length
    }
    return text+decoder.decode()
  } finally { await reader.cancel().catch(()=>{}) }
}

// No cookies, custom ports or redirects are forwarded to the destination.
async function titles(input) {
  try {
    const url = new URL(normalize(input))
    if (url.protocol!=='https:' || url.port || !publicHost(url.hostname)) throw Error()
    const res = await fetch(url.href,{redirect:'manual',signal:AbortSignal.timeout(5500),
      headers:{accept:'text/html','user-agent':'StarTab/1.0 (bookmark title lookup)'}})
    if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) {
      await res.body?.cancel()
      throw Error()
    }
    const html=await bounded(res.body,131072,true)
    let title='',og=''
    await new HTMLRewriter().on('title',{text(t){title+=t.text}})
      .on('meta[property="og:title"]',{element(el){og=el.getAttribute('content')||''}})
      .transform(new Response(html, {headers:{'content-type':'text/html;charset=utf-8'}})).text()
    const choices=[...new Set([title,og].map(v=>v.replace(/\s+/g,' ').trim()
      .replaceAll('&amp;','&').replaceAll('&quot;','"').replaceAll('&#39;',"'").slice(0,200)).filter(Boolean))]
    if (choices.length) return json({titles:choices})
  } catch {}
  return error('未能获取标题，请手动填写',422)
}

// Only read the public homepage. No bookmark paths, queries or session headers.
async function discoverIcons(host) {
  try{
    let base='https://'+host+'/'
    const options={redirect:'manual',signal:AbortSignal.timeout(5000),
      headers:{accept:'text/html','user-agent':'StarTab/1.0 (favicon lookup)'}}
    let res=await fetch(base,options)
    for(let i=0;i<2&&res.status>=300&&res.status<400;i++){
      await res.body?.cancel()
      const next=redirectTarget(res.headers.get('location'),base)
      if(!next||next===base)return []
      base=next
      res=await fetch(base,options)
    }
    if(!res.ok||!res.headers.get('content-type')?.includes('text/html')){
      await res.body?.cancel()
      return []
    }
    const html=await bounded(res.body,131072,true)
    const entries=[]
    await new HTMLRewriter().on('base[href]',{element(el){
      base=redirectTarget(el.getAttribute('href'),base)||base
    }}).on('link[rel][href]',{element(el){
      const rel=el.getAttribute('rel').toLowerCase().trim().split(/\s+/)
      const url=declaredIcon(el.getAttribute('href'),base)
      if(!url||entries.length>=64)return
      const touch=rel.includes('apple-touch-icon')||rel.includes('apple-touch-icon-precomposed')
      if(rel.includes('icon')||touch)entries.push({url,touch,
        sizes:el.getAttribute('sizes'),type:el.getAttribute('type')})
    }}).transform(new Response(html,{headers:{'content-type':'text/html;charset=utf-8'}})).text()
    return rankIcons(entries,'https://'+host+'/favicon.ico')
  }catch{return []}
}

async function derive(password,salt,secret) {
  const pepper = await crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const material = await crypto.subtle.sign('HMAC',pepper,bytes('startab-password:'+password))
  const key=await crypto.subtle.importKey('raw',material,'PBKDF2',false,['deriveBits'])
  return crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:bytes(salt)},key,256)
}

export class Account extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env)
    this.sql=ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS attempts (ip TEXT PRIMARY KEY, n INTEGER, until INTEGER)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS exports (id TEXT PRIMARY KEY, created INTEGER, kind TEXT, icons INTEGER, snapshot TEXT)')
    this.sql.exec('CREATE TABLE IF NOT EXISTS favicons (host TEXT PRIMARY KEY, id TEXT UNIQUE, backup INTEGER, expires INTEGER, image TEXT)')
    this.sql.exec('CREATE INDEX IF NOT EXISTS favicon_expiry ON favicons(expires)')
  }
  iconIndex(){
    const now=Date.now()
    if(!this.icons){
      const rows=this.sql.exec('SELECT host,id,backup,expires FROM favicons WHERE expires>? ORDER BY expires',now)
      this.icons=new Map(Array.from(rows,r=>[r.host,{
        id:r.id,backup:!!r.backup,expires:r.expires,refresh:!r.id.startsWith(iconVersion)
      }]))
    }
    for(const [host,entry] of this.icons){
      if(entry.expires>now)break
      this.icons.delete(host)
    }
    return this.icons
  }
  saveIcon({host,image,backup}){
    if(!publicHost(host)||typeof backup!=='boolean'||!validThumbnail(image))return error('图标格式无效')
    const now=Date.now(),id=iconVersion+crypto.randomUUID(),expires=now+30*86400000
    const icons=this.iconIndex(),current=icons.get(host)
    // A late backup response must not replace a usable site icon.
    if(current&&!current.refresh&&(!current.backup||backup))return json(current)
    const oldest=!current&&icons.size>=2048?icons.keys().next().value:null
    this.ctx.storage.transactionSync(()=>{
      this.sql.exec('DELETE FROM favicons WHERE expires<=?',now)
      if(oldest)this.sql.exec('DELETE FROM favicons WHERE host=?',oldest)
      this.sql.exec('INSERT OR REPLACE INTO favicons VALUES (?,?,?,?,?)',host,id,Number(backup),expires,image)
    })
    if(oldest)icons.delete(oldest)
    icons.delete(host)
    icons.set(host,{id,backup,expires})
    return json({id,backup,expires})
  }
  readIcon(id){
    const now=Date.now()
    const row=this.sql.exec('SELECT image,expires FROM favicons WHERE id=? AND expires>?',id,now).toArray()[0]
    if(!row)return error('图标缓存已过期',404)
    return json({image:row.image},200,{
      'cache-control':'private, max-age='+Math.floor((row.expires-now)/1000)+', immutable',
      vary:'Cookie'
    })
  }
  async cleanExports(){
    const day=86400000
    this.sql.exec('DELETE FROM exports WHERE created<=?',Date.now()-day)
    const next=this.sql.exec('SELECT MIN(created) AS first FROM exports').one().first
    if(next!=null)await this.ctx.storage.setAlarm(next+day)
  }
  async alarm(){await this.cleanExports()}
  get(key) {
    const row=this.sql.exec('SELECT v FROM kv WHERE k=?',key).toArray()[0]
    return row ? JSON.parse(row.v) : null
  }
  set(key,value) {
    this.sql.exec('INSERT OR REPLACE INTO kv (k,v) VALUES (?,?)',key,JSON.stringify(value))
  }
  async fetch(req) {
    const url=new URL(req.url), action=req.method+' '+url.pathname
    const isSecure=url.protocol==='https:'
    const login=action==='POST /api/login',change=action==='POST /api/password'
    let body={}
    if (req.method!=='GET') {
      try {
        body=JSON.parse(await bounded(req.body,action==='PUT /api/state'?1550000:8192))
        if (!body || typeof body!=='object') throw Error()
      } catch {return error('请求无效或内容过大')}
    }
    const secret=this.env.ADMIN_PASSWORD
    const username=this.env.ADMIN_USERNAME?.trim()
    if (!username || username.length>64 || /[\r\n]/.test(username) ||
        !secret || secret.trim().length<12 || secret.length>256) {
      if(action==='GET /api/state') return json({signedIn:false,configured:false})
      return error('站点登录信息尚未配置完整',503)
    }
    const seed=hex(await digest('startab-secret:'+secret))
    const account=await digest(username)
    const nameHash=hex(account)
    const raw=req.headers.get('cookie')?.match(/(?:^|;\s*)star_session=([a-f0-9]{64})(?:;|$)/)?.[1]
    const sid=raw ? hex(await digest(raw)) : ''
    const authorized=await this.ctx.blockConcurrencyWhile(async()=>{
      // Renaming the account invalidates sessions but preserves in-app password changes.
      const resetPassword=this.get('seed')!==seed
      if(resetPassword || this.get('nameHash')!==nameHash) {
        this.ctx.storage.transactionSync(()=>{
          this.set('seed',seed)
          this.set('nameHash',nameHash)
          if(resetPassword) this.set('credential',null)
          this.sql.exec('DELETE FROM sessions')
          this.sql.exec('DELETE FROM attempts')
        })
      }
      return !!sid && this.sql.exec('SELECT 1 FROM sessions WHERE id=? AND expires>?',sid,Date.now()).toArray().length>0
    })
    if(action==='POST /api/logout') {
      if (sid) this.sql.exec('DELETE FROM sessions WHERE id=?',sid)
      return json({signedIn:false},200,cookie('',isSecure))
    }
    if(!login && !authorized) return action==='GET /api/state' ? json({signedIn:false,configured:true}) : denied()
    if(action==='POST /api/exports'){
      if(!['html','json'].includes(body.kind)||typeof body.icons!=='boolean')return error('请选择导出格式')
      const saved=this.get('data')
      if(!saved||body.revision!==this.get('revision'))return error('请先同步最新数据后再导出',409)
      const id=crypto.randomUUID(),created=Date.now()
      this.sql.exec('INSERT INTO exports VALUES (?,?,?,?,?)',id,created,body.kind,Number(body.icons),JSON.stringify(saved))
      await this.cleanExports()
      return json({id,created,kind:body.kind,icons:body.icons})
    }
    if(action==='GET /api/exports'){
      const after=Date.now()-86400000
      const id=url.searchParams.get('id')
      if(id){
        const row=this.sql.exec('SELECT * FROM exports WHERE id=? AND created>?',id,after).toArray()[0]
        if(!row)return error('此记录已过期',404)
        return json({...row,snapshot:JSON.parse(row.snapshot)})
      }
      const rows=this.sql.exec('SELECT id,created,kind,icons FROM exports WHERE created>? ORDER BY created DESC',after).toArray()
      return json({rows})
    }
    if(login || change) {
      if(typeof body.password!=='string'||body.password.length>256) return error('请输入有效密码')
      if(change && (typeof body.next!=='string'||body.next.trim().length<12||body.next.length>256||body.next===body.password))
        return error('请输入不同于当前密码的 12 至 256 位新密码')
      const ip=hex(await digest('attempt:'+seed+':'+(req.headers.get('cf-connecting-ip')||'local')))
      return this.ctx.blockConcurrencyWhile(async()=>{
        this.sql.exec('DELETE FROM attempts WHERE until<=?',Date.now())
        const attempts=this.sql.exec('SELECT n FROM attempts WHERE ip=?',ip).toArray()[0]?.n||0
        if(attempts>=8) return error('尝试次数过多，请 10 分钟后再试',429)
        const cred=this.get('credential')
        const ok=cred ? equal(bytes(cred.hash),bytes(hex(await derive(body.password,cred.salt,secret))))
          : equal(await digest(secret),await digest(body.password))
        const nameMatches=!login || (typeof body.username==='string' && equal(account,await digest(body.username.trim())))
        if (!ok || !nameMatches) {
          this.sql.exec('INSERT INTO attempts VALUES (?,1,?) ON CONFLICT(ip) DO UPDATE SET n=n+1',ip,Date.now()+600000)
          return error(login?'用户名或密码不正确':'当前密码不正确',403)
        }
        const token=hex(crypto.getRandomValues(new Uint8Array(32)))
        const id=hex(await digest(token))
        const salt=crypto.randomUUID()
        const replacement=change?{salt,hash:hex(await derive(body.next,salt,secret))}:null
        this.ctx.storage.transactionSync(()=>{
          if(change) {
            this.set('credential',replacement)
            this.sql.exec('DELETE FROM sessions')
          }
          this.sql.exec('DELETE FROM attempts WHERE ip=?',ip)
          this.sql.exec('DELETE FROM sessions WHERE expires<=? OR id=?',Date.now(),sid)
          this.sql.exec('INSERT INTO sessions VALUES (?,?)',id,Date.now()+lifetime*1000)
        })
        return json({signedIn:true},200,cookie(token,isSecure))
      })
    }
    if (action==='GET /api/state') {
      const revision=this.get('revision')||0
      if(url.searchParams.get('revision')===String(revision)) return json({signedIn:true,revision,unchanged:true})
      return json({signedIn:true,revision,data:this.get('data'),iconIndex:Object.fromEntries(this.iconIndex())})
    }
    if (action==='PUT /api/state') {
      const revision=this.get('revision')||0
      if(body.revision!==revision) return error('云端已有更新，请选择要保留的版本',409)
      try {validate(body.data)} catch {return error('数据格式或大小不符合要求')}
      this.ctx.storage.transactionSync(()=>{
        this.set('data',body.data)
        this.set('revision',revision+1)
      })
      return json({revision:revision+1})
    }
    if (action==='POST /api/title') return titles(body.url)
    if (action==='POST /api/icons/cache')return this.saveIcon(body)
    if (action.startsWith('GET /api/icons/'))return this.readIcon(url.pathname.slice('/api/icons/'.length))
    if (action==='POST /api/icons'){
      const {host,provider}=body
      if(!publicHost(host))return error('不支持此域名')
      if(provider==='site')return json(await siteIcon(host,discoverIcons))
      if(provider===undefined)return json({icons:await discoverIcons(host)})
      if(!['google','duckduckgo'].includes(provider))return error('不支持此图标服务')
      return json({icons:await lookupIcon(host,provider)})
    }
    return error('未找到请求的资源',404)
  }
}

export default {
  async fetch(req,env) {
    const url=new URL(req.url)
    if(!url.pathname.startsWith('/api/')) return error('未找到页面',404)
    if(req.method!=='GET' && (req.headers.get('origin')!==url.origin ||
      req.headers.get('content-type')?.split(';')[0]!=='application/json')) return error('请求来源无效',403)
    return env.ACCOUNTS.getByName('primary').fetch(req)
  }
}
