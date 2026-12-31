export const uid = () => crypto.randomUUID()
export const columns = () => Array.from({length: 5}, () => [])
// Presentation fallbacks only. The icons option controls the optional external fallback.
const displayOptions = {
  theme: 'system', width: '1200', newWindow: true, singleLine: false,
  notes: 'always', doubleClick: 'none', placement: 'bottom',
  newSearch: true, focus: true, remember: false, icons: true
}
export const preferences = data => ({...displayOptions,...data.prefs})

export function initialState() {
  return {schema:1, boards:[], home:null, last:null, inbox:[], engines:[], engine:null, prefs:{}}
}

export function normalize(input) {
  let value = input.trim()
  if (!value || value.length > 4096 || /[\r\n\\]/.test(value)) throw Error('请输入有效网址')
  if (!/^[a-z][a-z\d+.-]*:/i.test(value) || /^[\w.-]+:\d+(\/|$)/.test(value)) value = 'https://' + value
  let url
  try { url = new URL(value) } catch { throw Error('网址格式不正确') }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password)
    throw Error('仅支持不含账号密码的 HTTP 或 HTTPS 网址')
  return url.href
}

export function publicHost(host) {
  return typeof host==='string' && host.length<=253
    && !/\.(local|localhost|localdomain|lan|home|internal|intranet|corp|private|test|invalid|example|onion|arpa|alt)$/i.test(host)
    && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i.test(host)
}

export const startBoard = data => data.prefs.remember ? data.last : data.home
export const groups = data => data.boards.flatMap(b=>b.columns.flat())
export const linkList = (data, id) => id==='inbox' ? data.inbox : groups(data).find(g=>g.id===id)?.links
export const findLink = (data,id) => [data.inbox,...groups(data).map(g=>g.links)].find(list=>list.some(l=>l.id===id))
export const locate = (data,id) => data.boards.flatMap(b=>b.columns).find(col=>col.some(g=>g.id===id))

// Drop before a stable id. Removing first also handles moves within one list.
export function transfer(from,to,id,before=null) {
  if (!from || !to || id===before) return false
  const i = from.findIndex(x=>x.id===id)
  if (i<0 || (before && !to.some(x=>x.id===before))) return false
  const item = from.splice(i,1)[0]
  if ('note' in item && from!==to) item.created=Date.now()
  to.splice(before ? to.findIndex(x=>x.id===before) : to.length,0,item)
  return true
}

// Validate the whole selection before changing either list. IDs follow the displayed order.
export function takeInboxLinks(data,ids) {
  const byId=new Map(data.inbox.map(link=>[link.id,link]))
  const selected=new Set(ids)
  if(!ids.length||selected.size!==ids.length||ids.some(id=>!byId.has(id)))
    throw Error('收集箱内容已变化，请重新选择')
  data.inbox=data.inbox.filter(link=>!selected.has(link.id))
  return ids.map(id=>byId.get(id))
}

export function moveInboxLinks(data,ids,dest) {
  const target=groups(data).find(g=>g.id===dest)
  if(!target)throw Error('请选择有效的目标模块')
  const links=takeInboxLinks(data,ids)
  const now=Date.now()
  for(const link of links){
    link.created=now
    target.links.push(link)
  }
}

export function addItem(data,type,fields) {
  const id=uid()
  if(type==='boards') {
    data.boards.push({id,name:fields.name,columns:columns()})
    if(!data.home) data.home=data.last=id
  } else {
    data.engines.push({id,name:fields.name,url:fields.url})
    if(!data.engine) data.engine=id
  }
}

export function removeItem(data,type,id) {
  data[type]=data[type].filter(x=>x.id!==id)
  if(type==='boards'){
    if(data.home===id) data.home=data.boards[0]?.id??null
    if(data.last===id) data.last=data.home
  } else if(data.engine===id) data.engine=data.engines[0]?.id??null
}

export function validate(data) {
  function check(ok) { if (!ok) throw Error('书签数据格式不正确，请检查文件或重新加载') }
  const ids = new Set(['inbox'])
  const str = (s,max)=>typeof s==='string' && s.length<=max
  function item(x) {
    check(str(x?.id,80) && /^[\w-]+$/.test(x.id) && !ids.has(x.id) && str(x.name,200) && x.name.trim())
    if(x.customIcon!==undefined)check(str(x.customIcon,8192)&&/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(x.customIcon))
    ids.add(x.id)
  }
  function link(x) {
    item(x)
    check(x.created===undefined||(Number.isSafeInteger(x.created)&&x.created>0&&x.created<8640000000000000))
    check(str(x.url,4096) && normalize(x.url)===x.url && str(x.note,100))
  }
  check(data?.schema===1 && Array.isArray(data.boards) && Array.isArray(data.engines) && Array.isArray(data.inbox))
  data.boards.forEach(b=>{
    item(b)
    check(Array.isArray(b.columns) && b.columns.length===5)
    b.columns.forEach(col=>{
      check(Array.isArray(col))
      col.forEach(g=>{item(g);check(Array.isArray(g.links));g.links.forEach(link)})
    })
  })
  data.inbox.forEach(link)
  data.engines.forEach(e=>{
    item(e)
    check(str(e.url,4096) && e.url.includes('%s') && normalize(e.url)===e.url)
  })
  for (const key of ['home','last']) check(data.boards.length?data.boards.some(b=>b.id===data[key]):data[key]===null)
  check(data.engines.length?data.engines.some(e=>e.id===data.engine):data.engine===null)
  const options = {theme:['system','light','dark'],width:['960','1200','1440','full'],
    notes:['always','hover','never'], doubleClick:['none','settings','add'],placement:['top','bottom']}
  check(data.prefs && typeof data.prefs==='object' && !Array.isArray(data.prefs))
  for (const [k,current] of Object.entries(data.prefs)) {
    check(Object.hasOwn(displayOptions,k))
    const v=displayOptions[k]
    check(typeof current===typeof v && (!Object.hasOwn(options,k)||options[k].includes(current)))
  }
  if (new TextEncoder().encode(JSON.stringify(data)).length>1500000) throw Error('书签数据已超过 1.5 MB，请先精简内容')
  return data
}

const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function iconUrl(item) {
  const url=new URL(item.url)
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!publicHost(url.hostname))return ''
  if(url.port&&url.protocol!=='https:')return ''
  return 'https://'+url.host+'/favicon.ico'
}

export function declaredIcon(href,base) {
  if(!href?.trim()||href.length>2048)return ''
  try {
    const url=new URL(href,base)
    if(url.protocol!=='https:'||url.port||url.username||url.password||!publicHost(url.hostname))return ''
    url.hash=''
    return url.href
  } catch {return ''}
}
export function bookmarkHtml(data,withIcons=false) {
  const lines = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>StarTab书签</TITLE>', '<H1>StarTab书签</H1>', '<DL><p>']
  const open = (name,role) => lines.push('<DT><H3 DATA-STARTAB="'+role+'">'+escape(name)+'</H3>', '<DL><p>')
  const close = () => lines.push('</DL><p>')
  const link = l => {
    const url=withIcons&&(l.customIcon||iconUrl(l))
    const extra=url?' '+(l.customIcon?'ICON':'ICON_URI')+'="'+escape(url)+'"':''
    const stamp=l.created?' ADD_DATE="'+Math.floor(l.created/1000)+'"':''
    lines.push('<DT><A HREF="'+escape(l.url)+'"'+stamp+extra+'>'+escape(l.name)+'</A>')
    if (l.note) lines.push('<DD>'+escape(l.note))
  }
  for (const b of data.boards) {
    open(b.name,'board')
    for (const [column,items] of b.columns.entries()) {
      for (const g of items) { open(g.name,'column-'+column);g.links.forEach(link);close() }
    }
    close()
  }
  open('收集箱','inbox'); data.inbox.forEach(link);close();close()
  return lines.join('\n')
}

export function exportText(data,html,icons){
  if(html)return bookmarkHtml(data,icons)
  const copy=structuredClone(data)
  for(const link of [...groups(copy).flatMap(g=>g.links),...copy.inbox]){
    if(!icons){delete link.customIcon;continue}
    if(link.customIcon)continue
    const url=iconUrl(link)
    if(url)link.icon=url
  }
  return JSON.stringify(copy,null,2)
}
