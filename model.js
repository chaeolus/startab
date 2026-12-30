export const uid = () => crypto.randomUUID()
export const columns = () => Array.from({length: 5}, () => [])
export const defaults = {
  theme: 'system', width: '1200', newWindow: true, singleLine: false,
  notes: 'always', doubleClick: 'none', placement: 'bottom',
  newSearch: true, focus: true, remember: false, icons: true
}

export function initialState() {
  const content = [
    [
      ['常用', ['百度','www.baidu.com'], ['必应','cn.bing.com'], ['Google','www.google.com'], ['维基百科','zh.wikipedia.org'], ['高德地图','www.amap.com']],
      ['资讯', ['今日头条','www.toutiao.com'], ['澎湃新闻','www.thepaper.cn'], ['36氪','36kr.com'], ['少数派','sspai.com']]
    ],
    [
      ['社区', ['知乎','www.zhihu.com'], ['小红书','www.xiaohongshu.com'], ['豆瓣','www.douban.com'], ['微博','weibo.com'], ['即刻','web.okjike.com'], ['掘金','juejin.cn']],
      ['影音', ['哔哩哔哩','www.bilibili.com'], ['网易云音乐','music.163.com'], ['QQ 音乐','y.qq.com'], ['优酷','www.youku.com']]
    ],
    [
      ['效率工具', ['飞书','www.feishu.cn'], ['腾讯文档','docs.qq.com'], ['语雀','www.yuque.com'], ['Notion','www.notion.so'], ['WPS','www.wps.cn']],
      ['人工智能', ['ChatGPT','chatgpt.com'], ['DeepSeek','chat.deepseek.com'], ['豆包','www.doubao.com'], ['Kimi','www.kimi.com'], ['通义','tongyi.aliyun.com']]
    ],
    [
      ['开发', ['GitHub','github.com'], ['Cloudflare','dash.cloudflare.com'], ['MDN','developer.mozilla.org'], ['Stack Overflow','stackoverflow.com'], ['npm','www.npmjs.com'], ['CodePen','codepen.io']],
      ['设计', ['Figma','www.figma.com'], ['站酷','www.zcool.com.cn'], ['Behance','www.behance.net'], ['Unsplash','unsplash.com']]
    ],
    [
      ['生活', ['淘宝','www.taobao.com'], ['京东','www.jd.com'], ['大众点评','www.dianping.com'], ['铁路 12306','www.12306.cn'], ['携程旅行','www.ctrip.com']],
      ['阅读', ['微信读书','weread.qq.com'], ['豆瓣读书','book.douban.com'], ['中国大学 MOOC','www.icourse163.org'], ['TED','www.ted.com']]
    ]
  ]
  const board = { id: uid(), name: '导航', columns: content.map(col => col.map(([name, ...items]) => ({
    id: uid(), name, links: items.map(([name, host]) => ({id: uid(), name, url: 'https://' + host + '/', note: ''}))
  }))) }
  const engines = [
    ['Bing','https://cn.bing.com/search?q=%s'], ['百度','https://www.baidu.com/s?wd=%s'],
    ['Google','https://www.google.com/search?q=%s'], ['抖音','https://www.douyin.com/search/%s'],
    ['Bilibili','https://search.bilibili.com/all?keyword=%s'],
    ['知乎','https://www.zhihu.com/search?type=content&q=%s'], ['豆瓣','https://www.douban.com/search?q=%s']
  ].map(([name,url])=>({id:uid(), name, url}))
  return { schema:1, boards:[board], home:board.id, last:board.id, inbox:[],
    engines, engine:engines[0].id, prefs:{...defaults} }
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
  return host.includes('.') && !/(^|\.)(local|localhost|lan|home|internal|test|invalid|onion|arpa|\d+)$/i.test(host)
    && /^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(host)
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

export function removeBoard(data,id) {
  if (data.boards.length<=1) throw Error('请至少保留一个面板')
  data.boards = data.boards.filter(x=>x.id!==id)
  if (data.home===id) data.home = data.boards[0].id
  if (data.last===id) data.last = data.home
}

export function validate(data) {
  function check(ok) { if (!ok) throw Error('书签数据格式不正确，请检查文件或重新加载') }
  const ids = new Set(['inbox'])
  const str = (s,max)=>typeof s==='string' && s.length<=max
  function item(x) {
    check(str(x?.id,80) && /^[\w-]+$/.test(x.id) && !ids.has(x.id) && str(x.name,200) && x.name.trim())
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
  for (const key of ['home','last']) check(data.boards.some(b=>b.id===data[key]))
  check(data.engines.some(e=>e.id===data.engine))
  const options = {theme:['system','light','dark'],width:['960','1200','1440','full'],
    notes:['always','hover','never'], doubleClick:['none','settings','add'],placement:['top','bottom']}
  for (const [k,v] of Object.entries(defaults)) {
    const current = data.prefs?.[k]
    check(typeof current===typeof v && (!Object.hasOwn(options,k)||options[k].includes(current)))
  }
  if (new TextEncoder().encode(JSON.stringify(data)).length>1500000) throw Error('书签数据已超过 1.5 MB，请先精简内容')
  return data
}

const escape = value => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function bookmarkHtml(data) {
  const lines = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>startab书签</TITLE>', '<H1>startab书签</H1>', '<DL><p>']
  const open = name => lines.push('<DT><H3>'+escape(name)+'</H3>', '<DL><p>')
  const close = () => lines.push('</DL><p>')
  const link = l => {
    lines.push('<DT><A HREF="'+escape(l.url)+'">'+escape(l.name)+'</A>')
    if (l.note) lines.push('<DD>'+escape(l.note))
  }
  for (const b of data.boards) {
    open(b.name)
    for (const g of b.columns.flat()) { open(g.name);g.links.forEach(link);close() }
    close()
  }
  open('收集箱'); data.inbox.forEach(link);close();close()
  return lines.join('\n')
}
