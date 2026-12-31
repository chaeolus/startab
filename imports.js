import { initialState, columns, uid, normalize, validate, groups } from './model.js'

// Only plain data is copied. Never render imported HTML, fetch URLs, or reuse foreign IDs.
const clean = value=>typeof value==='string'?value.trim():''
const list = Array.isArray
const invalid=()=>{throw Error('无法识别备份格式，请选择 StarTab JSON、本站 JSON 或浏览器书签 HTML 文件。')}

function fromOriginal(raw,source='StarTab JSON'){
  if(!list(raw.dashboard)||!list(raw.collect??[])) invalid()
  const data=initialState()
  let skipped=0, shortened=0
  function text(value,limit){
    const s=clean(value)
    if(s.length<=limit)return s
    shortened++
    return s.slice(0,limit).replace(/[\uD800-\uDBFF]$/,'')
  }
  function links(items){
    return items.flatMap(item=>{
      let url
      try{url=normalize(item.url);if(url.length>4096)throw Error()}catch{skipped++;return []}
      const row={id:uid(),name:text(item.title,200)||new URL(url).hostname.slice(0,200),url,note:text(item.remark,100)}
      const time=Date.parse(item.createAt)
      if(time>0)row.created=time
      return [row]
    })
  }
  for(const panel of raw.dashboard){
    if(!list(panel?.modules))invalid()
    const board={id:uid(),name:text(panel.title,200)||'面板 '+(data.boards.length+1),columns:columns()}
    for(const [index,column] of panel.modules.entries()){
      if(!list(column))invalid()
      for(const group of column){
        if(!list(group?.data)){skipped++;continue}
        board.columns[index%5].push({id:uid(),name:text(group.title,200)||'未命名模块',links:links(group.data)})
      }
    }
    data.boards.push(board)
  }
  data.last=data.home=data.boards[0]?.id??null
  data.inbox=links(raw.collect??[])
  if(!data.boards.length&&!data.inbox.length)invalid()
  return {source,data:validate(data),skipped,shortened}
}

function fromHtml(text){
  // Template contents stay inert even if an unrelated page is selected.
  if(!/<dl\b/i.test(text))invalid()
  const template=document.createElement('template')
  template.innerHTML=text
  const root=template.content.querySelector('dl')
  if(!root)invalid()
  const dashboard=[],collect=[]
  function tree(dl,depth=0){
    if(depth>64)throw Error('书签文件夹嵌套过深')
    const items=[],folders=[]
    let folder,last
    for(const el of dl.children){
      if(el.tagName==='DT'){
        const a=el.querySelector(':scope > a'),h=el.querySelector(':scope > h3')
        if(h){folder=h;last=null}
        if(a){
          const when=Number(a.getAttribute('add_date'))*1000
          last={title:a.textContent,url:a.getAttribute('href'),createAt:when>0&&when<8640000000000000?new Date(when).toISOString():''}
          items.push(last)
        }
      }
      if(el.tagName==='DD'&&last)last.remark=el.firstChild?.textContent
      const child=el.tagName==='DL'?el:el.querySelector(':scope > dl')
      if(child){
        folders.push({title:folder?.textContent.trim()||'书签',role:folder?.dataset.startab,...tree(child,depth+1)})
        folder=null;last=null
      }
    }
    return {items,folders}
  }
  function panel(title){
    const b={title,modules:columns()}
    dashboard.push(b)
    return b
  }
  function flatten(board,folder,prefix='',keepColumn=false){
    const title=prefix+folder.title
    if(folder.items.length||!folder.folders.length){
      const column=keepColumn&&/^column-([0-4])$/.exec(folder.role)
      let index
      if(column)index=Number(column[1])
      else{
        const counts=board.modules.map(col=>col.reduce((n,m)=>n+m.data.length+1,0))
        index=counts.indexOf(Math.min(...counts))
      }
      board.modules[index].push({title,data:folder.items})
    }
    for(const f of folder.folders)flatten(board,f,title+' / ')
  }
  const all=tree(root)
  // Older StarTab exports identify the inbox by its final position and name.
  // In generic browser files, keep the existing loose-folder import behavior.
  const legacy=template.content.querySelector('h1')?.textContent.trim()==='StarTab书签'
    &&all.folders.at(-1)?.title==='收集箱'&&!all.folders.some(f=>f.role)
  if(!root.querySelector('a[href]')&&!legacy&&!all.folders.some(f=>f.role==='board'))invalid()
  let general
  const loose=f=>flatten(general??=panel('导入的书签'),f)
  if(all.items.length)loose({title:'书签',items:all.items,folders:[]})
  for(const f of all.folders){
    const board=f.role==='board'||(legacy&&f!==all.folders.at(-1))
    if(!board&&!f.folders.length&&(f.role==='inbox'||f.title==='收集箱'))collect.push(...f.items)
    else if(!board&&!f.folders.length)loose(f)
    else {
      const b=panel(f.title)
      if(f.items.length)flatten(b,{title:f.title,items:f.items,folders:[]})
      f.folders.forEach(sub=>flatten(b,sub,'',board))
    }
  }
  return fromOriginal({dashboard,collect},'浏览器书签 HTML')
}

export function parseFile(text){
  const body=text.trim()
  if(body.startsWith('<'))return fromHtml(body)
  let raw
  try{raw=JSON.parse(body)}catch{invalid()}
  if(raw?.schema===1){
    if(list(raw.boards)&&list(raw.inbox)){
      for(const item of [...groups(raw).flatMap(g=>g.links),...raw.inbox])delete item.icon
    }
    return {source:'本站 JSON',native:true,data:validate(raw),skipped:0,shortened:0}
  }
  if(raw?.dashboard)return fromOriginal(raw)
  invalid()
}

export function stats(data){
  const modules=groups(data)
  return [data.boards.length, modules.length, modules.reduce((n,g)=>n+g.links.length,0),data.inbox.length]
}
export function combine(current,parsed,replace=false){
  if(replace&&parsed.native)return validate(structuredClone(parsed.data))
  const data=structuredClone(current)
  const incoming=structuredClone(parsed.data)
  if(replace){data.boards=[];data.home=data.last=null;data.inbox=[]}
  // Remap every incoming ID even for a second import of our own backup.
  for(const b of incoming.boards){
    b.id=uid()
    for(const g of b.columns.flat()){
      g.id=uid()
      for(const l of g.links)l.id=uid()
    }
    data.boards.push(b)
    if(!data.home)data.home=data.last=b.id
  }
  for(const l of incoming.inbox){l.id=uid();data.inbox.push(l)}
  if(parsed.native)for(const e of incoming.engines){
    if(!data.engines.some(x=>x.url===e.url)){
      e.id=uid()
      data.engines.push(e)
      data.engine??=e.id
    }
  }
  return validate(data)
}
