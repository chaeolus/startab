import { useState, useRef, useLayoutEffect } from 'react'
import { EditIcon as SquarePen, DeleteIcon as Trash2, MoreIcon as MoreHorizontal,
  EnterIcon as CornerDownLeft, ConfirmIcon, BackIcon } from './icons.jsx'
import { Plus, ArrowUp, ArrowDown, ChevronDown,
  LoaderCircle, Download, Globe, Eye, EyeOff } from 'lucide-react'
import { uid, normalize, groups, addItem, locate, transfer, linkList, findLink, removeItem, takeInboxLinks, moveInboxLinks,
} from './model.js'
import { addEngines, engines, suggestions } from './catalog.js'
import { iconPng } from './favicons.js'
import { ImportDialog, ExportDialog, download } from './transfer.jsx'
import { api, edit, login, load, snapshot, resolveConflict } from './store.js'
import { useUI, IconButton, Handle, SiteIcon, IconImage, Modal, Actions, DeleteConfirm } from './ui.jsx'

function Field({label,children}) {
  return <label className="field"><span>{label}</span>{children}</label>
}
function Toggle({label,checked,set}) {
  return <label className="toggle">{label}<input type="checkbox" checked={checked} onChange={e=>set(e.target.checked)}/></label>
}
function Problem({text}) {return text?<p role="alert" className="problem">{text}</p>:null}
function fail(e){return e.name==='TimeoutError'?'连接超时，请稍后再试':e.message||'操作失败'}

// Decode locally and save only the small thumbnail, with no original metadata.
async function thumbnail(file){
  if(file.size>5*1024*1024)throw Error('请选择 5 MB 以内的图标')
  if(/\.svg$/i.test(file.name)){
    // Decode in image mode only. SVG markup never enters the document or storage.
    try{
      const image=new Image()
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(await file.text())
      await image.decode()
      return iconPng(image)
    }catch{throw Error('无法读取这张 SVG 图标')}
  }
  if(!/\.(ico|png|jpe?g|webp)$/i.test(file.name))throw Error('请选择 ICO、SVG、PNG、JPEG 或 WebP 文件')
  const bitmap=await createImageBitmap(file).catch(()=>{throw Error('无法读取这张图片')})
  try{return iconPng(bitmap)}finally{bitmap.close()}
}

export function LinkFields({item,group,quick,initialUrl=''}) {
  const {notify,close,open}=useUI()
  const [url,setUrl]=useState(item?.url||initialUrl),[name,setName]=useState(item?.name||''),[note,setNote]=useState(item?.note||'')
  const [problem,setProblem]=useState(''),[busy,setBusy]=useState(false),[options,choose]=useState([])
  const [customIcon,setIcon]=useState(item?.customIcon)
  const [preview,setPreview]=useState(item?.url)
  const [reading,setReading]=useState(false)
  const picker=useRef()
  async function selectIcon(e){
    const file=e.target.files?.[0]
    e.target.value=''
    if(!file)return
    setReading(true);setProblem('')
    try{setIcon(await thumbnail(file))}catch(e){setProblem(fail(e))}finally{setReading(false)}
  }
  const input=useRef(), manual=useRef(!!item?.name), last=useRef('')
  async function lookup(automatic=false) {
    if(!automatic&&options.length){choose([]);return}
    if(!url.trim()||quick||busy||(automatic&&(manual.current||last.current===url)))return
    last.current=url
    setBusy(true);setProblem('')
    try {
      const u=normalize(url)
      const res=await api('title',{url:u})
      if(input.current?.value!==url)return
      if(!manual.current)setName(res.titles[0])
      if(!automatic)choose([...new Set([...res.titles,new URL(u).hostname])])
    } catch(e){if(!automatic)setProblem(fail(e))} finally {setBusy(false)}
  }
  async function submit(e) {
    e.preventDefault()
    if(reading||busy&&(quick||!name.trim()))return
    try {
      const u=normalize(url)
      let title=name.trim()
      if(quick && !title) {
        setBusy(true)
        try{title=(await api('title',{url:u})).titles[0]}catch{}
      }
      const link={id:item?.id||uid(),url:u,name:title||new URL(u).hostname,note:note.trim(),created:item?.created||Date.now()}
      edit(d=>{
        if(item){
          const updated=Object.assign(findLink(d,item.id).find(l=>l.id===item.id),link)
          if(customIcon)updated.customIcon=customIcon
          else delete updated.customIcon
        }
        else linkList(d,group)[group==='inbox'||d.prefs.placement==='top'?'unshift':'push'](link)
      })
      if(quick) {
        setUrl('');setName('');setNote('');choose([]);setProblem('')
        requestAnimationFrame(()=>input.current?.focus())
      } else close()
      notify(item?'链接已更新':group==='inbox'?'已加入收集箱':'已添加链接')
    } catch(e){setProblem(fail(e))} finally {setBusy(false)}
  }
  function leaveAddress(e){
    if(quick)return
    // Resolve a complete address on blur. Never look up partial hostnames while typing.
    try{setPreview(normalize(url))}catch{setPreview(undefined)}
    if(e.relatedTarget?.closest('.inline input'))lookup(true)
  }
  const address=<input ref={input} required data-focus autoFocus={quick} placeholder={quick?'输入网址，快速收集...':'输入URL'}
    aria-label="地址" value={url} onChange={e=>{setUrl(e.target.value);setPreview(undefined);choose([]);setProblem('');if(!manual.current)setName('');last.current=''}}
    onBlur={leaveAddress} disabled={quick&&busy} maxLength={4096}/>
  return <form className={quick?'quick':'form'} onSubmit={submit}>
    {quick?<div className="inline">{address}
      <IconButton label="添加链接到收集箱" onClick={()=>open('link',{group:'inbox',initialUrl:url})}><MoreHorizontal/></IconButton>
      <button title="快速收集" aria-label="快速收集" type="submit" disabled={busy} className="icon">{busy?<LoaderCircle className="spinner"/>:<CornerDownLeft/>}</button>
    </div>:<div className="field">
      <span className="link-address">地址
        {item&&<span className="icon-picker">
          {customIcon&&<button type="button" disabled={reading} onClick={()=>setIcon(undefined)}>恢复自动</button>}
          <button type="button" disabled={reading} onClick={()=>picker.current.click()}>{customIcon?'更换图标':'选择本地图标'}</button>
          <input hidden ref={picker} type="file" accept=".ico,.svg,.png,.jpg,.jpeg,.webp" aria-label="图标文件" onChange={selectIcon}/>
        </span>}
      </span>
      <div className="inline link-url">
        {address}
        {customIcon?<IconImage src={customIcon} alt="自选图标"/>:preview&&<SiteIcon item={{url:preview}}/>}
      </div>
    </div>}
    {!quick&&<>
      <Field label="标题"><div className="inline">
        <input placeholder={busy?'正在尝试获取标题...':'请输入链接标题'} maxLength={200} value={name} onChange={e=>{manual.current=!!e.target.value;setName(e.target.value)}}/>
        {url&&<IconButton disabled={busy} label="自动获取标题" onClick={()=>lookup()}>{busy?<LoaderCircle className="spinner"/>:<MoreHorizontal/>}</IconButton>}
      </div></Field>
      {options.length>0&&<div className="choices">{options.map(t=><button key={t} type="button" onClick={()=>{manual.current=true;setName(t);choose([])}}>{t}</button>)}</div>}
      <Field label="备注"><textarea value={note} rows={2} maxLength={100} onChange={e=>setNote(e.target.value)} placeholder="输入备注"/><small>100字以内</small></Field>
    </>}
    <Problem text={problem}/>
    {!quick&&<Actions label={reading?'处理图标中…':busy&&!name.trim()?'获取标题中…':'提交'} disabled={reading||busy&&!name.trim()}/>}
  </form>
}

function Group({item,col=0}) {
  const {active,change,close}=useUI()
  const [name,set]=useState(item?.name||'')
  const [column,position]=useState(col)
  function submit(e) {
    e.preventDefault()
    if(!name.trim())return
    if(change(d=>{
      if(item) groups(d).find(g=>g.id===item.id).name=name.trim()
      else d.boards.find(b=>b.id===active).columns[column].push({id:uid(),name:name.trim(),links:[]})
    }))close()
  }
  return <Modal centered title={item?'模块设置':'添加模块'}><form className="form" onSubmit={submit}>
    <Field label="模块名称"><input required data-focus={item?undefined:true} maxLength={64} value={name} placeholder="输入模块名称" onChange={e=>set(e.target.value)}/></Field>
    {!item&&<div className="field"><span>模块位置</span><div className="positions">
      {[0,1,2,3,4].map(i=><button type="button" key={i} aria-pressed={i===column} onClick={()=>position(i)}>列{i+1}</button>)}
    </div></div>}
    <Actions label="提交" disabled={!!name&&!name.trim()}/>
  </form></Modal>
}

function DeleteInbox({ids,onDone}) {
  const {change,close,notify}=useUI()
  function submit(e){
    e.preventDefault()
    if(change(d=>takeInboxLinks(d,ids))){
      close()
      onDone()
      notify('已删除 '+ids.length+' 条链接')
    }
  }
  return <Modal centered title="批量删除"><form className="form" onSubmit={submit}>
    <p>确定从收集箱删除选中的 <strong>{ids.length}</strong> 条链接吗？删除后无法恢复。</p>
    <Actions label="确认删除" alarm/>
  </form></Modal>
}

function Move({kind,item,inboxIds,onDone}) {
  const {data,active,close,notify,change}=useUI()
  const isLink=kind==='link'
  const [board,setBoard]=useState(active??'inbox')
  const [dest,setDest]=useState('')
  const cols=data.boards.find(b=>b.id===board)?.columns
  const options=isLink ? cols?.flat().map(g=>[g.id,g.name]) : cols.map((c,i)=>[String(i),'第 '+(i+1)+' 列'])
  function submit(e) {
    e.preventDefault()
    if(change(d=>{
      if(inboxIds)moveInboxLinks(d,inboxIds,dest)
      else if(isLink)transfer(findLink(d,item.id),linkList(d,board==='inbox'?'inbox':dest),item.id)
      else transfer(locate(d,item.id),d.boards.find(b=>b.id===board).columns[+dest],item.id)
    })){
      close()
      onDone?.()
      notify(inboxIds?'已移动 '+inboxIds.length+' 条链接':'已移动到目标位置')
    }
  }
  return <Modal centered title={inboxIds?'批量移动':'移动'+(isLink?'链接':'模块')}><form className="form" onSubmit={submit}>
    <p>{inboxIds?'已选中收集箱中的 '+inboxIds.length+' 条链接':item.name}</p>
    <Field label="移至"><select value={board} onChange={e=>{setBoard(e.target.value);setDest('')}}>
      {data.boards.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
      {isLink&&!inboxIds&&<option value="inbox">收集箱</option>}</select></Field>
    {board!=='inbox'&&<Field label={isLink?'模块':'列'}><select value={dest} required onChange={e=>setDest(e.target.value)}>
      <option value="">{options.length?'请选择位置':'请先在面板中创建模块'}</option>
      {options.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>}
    <Actions label="移动" disabled={board!=='inbox'&&!dest}/>
  </form></Modal>
}

function Choice({label,options,value,onChange}){
  const [show,set]=useState(false)
  const box=useRef(),trigger=useRef(),list=useRef()
  useLayoutEffect(()=>{
    if(!show)return
    const menu=list.current, bounds=box.current.closest('dialog').getBoundingClientRect()
    const button=trigger.current.getBoundingClientRect()
    const below=bounds.bottom-button.bottom-4,above=button.top-bounds.top-48
    const flip=menu.offsetHeight>below&&above>below
    menu.classList.toggle('above',flip)
    menu.style.maxHeight=Math.max(42,flip?above:below)+'px'
    menu.querySelector('[aria-selected=true]')?.focus({preventScroll:true})
  },[show])
  function choose(v){onChange(v);set(false);trigger.current.focus()}
  function key(e){
    if(e.key==='Escape'&&!show)return
    if(!['Escape','ArrowDown','ArrowUp','Home','End'].includes(e.key))return
    e.preventDefault();e.stopPropagation()
    if(e.key==='Escape'){set(false);trigger.current.focus();return}
    if(!show){set(true);return}
    const items=Array.from(list.current.children)
    const i=items.indexOf(e.target)
    items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+items.length+(e.key==='ArrowUp'?-1:1))%items.length].focus()
  }
  return <div className="select choice" ref={box} onKeyDown={key}
    onBlur={e=>{if(!box.current.contains(e.relatedTarget))set(false)}}>
    <span>{label}</span>
    <div className="choice-control">
      <button ref={trigger} type="button" aria-label={label} aria-expanded={show} aria-haspopup="listbox" onClick={()=>set(!show)}>
        {options[value]}<ChevronDown size={16}/></button>
      {show&&<div ref={list} role="listbox" aria-label={label} className="choice-list">
        {Object.entries(options).map(([key,title])=><button type="button" key={key} role="option" tabIndex={-1}
          aria-selected={key===value} onClick={()=>choose(key)}>{title}</button>)}
      </div>}
    </div>
  </div>
}

function Preferences() {
  const {data,close,change}=useUI()
  const [changes,set]=useState({})
  const prefs={...data.prefs,...changes}
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=prefs.theme
    return ()=>{document.documentElement.dataset.theme=data.prefs.theme}
  },[prefs.theme,data.prefs.theme])
  const toggle=(k,label)=><Toggle label={label} checked={prefs[k]} set={v=>set({...changes,[k]:v})}/>
  const select=(k,label,options)=><Choice label={label} options={options} value={prefs[k]} onChange={v=>set({...changes,[k]:v})}/>
  return <Modal title="偏好设置">
    <form className="form preferences" onSubmit={e=>{e.preventDefault();if(!Object.keys(changes).length||change(d=>Object.assign(d.prefs,changes)))close()}}>
      <h3>外观样式</h3>
      {select('theme','主题',{light:'浅色',dark:'深色',system:'跟随系统'})}
      {select('width','页面宽度',{960:'窄(960px)',1200:'默认(1200px)',1440:'宽(1440px)',full:'铺满(100%)'})}
      <h3>模块和链接</h3>
      {toggle('newWindow','在新窗口中打开链接')}
      {toggle('singleLine','链接标题显示为单行')}
      {select('notes','链接备注',{always:'始终显示',hover:'鼠标悬停时显示',never:'不显示'})}
      {select('doubleClick','双击模块标题快捷操作',{none:'无',settings:'模块设置',add:'添加链接'})}
      {select('placement','添加链接位于列表的',{top:'顶部',bottom:'底部'})}
      {toggle('icons','图标加载失败时尝试 Google 和 DuckDuckGo')}
      <h3>搜索</h3>
      {toggle('newSearch','在新窗口中打开搜索结果')}
      {toggle('focus','页面加载后自动聚焦搜索框')}
      <Actions/>
    </form></Modal>
}

function EngineChoices({options,choose,close}){
  const ref=useRef()
  useLayoutEffect(()=>{
    const list=ref.current,anchor=list.parentElement
    function position(){
      // Keep the menu visible outside the scrollable manager list.
      const r=anchor.getBoundingClientRect()
      list.style.left=r.left+1+'px'
      list.style.minWidth=r.width-2+'px'
      const below=innerHeight-r.bottom-10,above=r.top-10
      const flip=list.scrollHeight>below&&above>below
      list.style.maxHeight=Math.max(48,flip?above:below)+'px'
      list.style.top=(flip?r.top-list.offsetHeight-2:r.bottom+2)+'px'
    }
    position()
    window.addEventListener('scroll',position,true)
    window.addEventListener('resize',position)
    return ()=>{
      window.removeEventListener('scroll',position,true)
      window.removeEventListener('resize',position)
    }
  },[])
  return <div className="engine-choices" ref={ref} onKeyDown={e=>{
    if(!['ArrowUp','ArrowDown','Escape'].includes(e.key))return
    e.preventDefault();e.stopPropagation()
    if(e.key==='Escape'){close();return}
    const buttons=Array.from(ref.current.children)
    buttons[(buttons.indexOf(e.target)+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length].focus()
  }}>
    {options.map(e=><button key={e.url} type="button" onClick={()=>choose(e)}>
      <SiteIcon item={e}/>{e.name}</button>)}
  </div>
}

function Manager({type}) {
  const {data,change,close,active}=useUI()
  const list=data[type]
  const boards=type==='boards', noun=boards?'面板':'搜索引擎'
  const [editing,set]=useState(list.length?null:{name:'',url:''}),[deleting,del]=useState(null),[problem,err]=useState('')
  const current=boards?data.home:data.engine
  const form=useRef()
  const [more,show]=useState(false)
  const available=suggestions.filter(e=>!list.some(x=>x.id!==editing?.id&&x.url===e.url))
  function start(x) {
    set(x);err('');del(null);show(false)
    requestAnimationFrame(()=>form.current?.querySelector('input')?.focus())
  }
  function submit(e) {
    e.preventDefault()
    try{
      const name=editing.name.trim()
      if(!name)throw Error('名称不能为空')
      let url
      if(!boards){
        url=normalize(editing.url)
        if(!url.includes('%s'))throw Error('请在搜索地址中使用 %s 代替关键词')
      }
      edit(d=>{
        const fields=boards?{name}:{name,url}
        if(editing.id)Object.assign(d[type].find(x=>x.id===editing.id),fields)
        else addItem(d,type,fields)
      })
      start(editing.id?null:{name:'',url:''})
    }catch(e){err(fail(e))}
  }
  function remove(id) {
    change(d=>removeItem(d,type,id))
    del(null)
  }
  function dismissChoices(){
    show(false)
    form.current?.querySelector('button')?.focus()
  }
  const inline=editing&&<form ref={form} className={'manager-edit '+(boards?'panel-edit':'engine-edit')} onSubmit={submit}>
    {!editing.id&&<Plus aria-hidden="true" size={16} className="add-symbol"/>}
    <div className="edit-fields" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))show(false)}}>
      <input data-focus required aria-label={noun+'名称'} value={editing.name} placeholder={boards?'输入面板名称...':'输入名称...'} maxLength={64} onChange={e=>set({...editing,name:e.target.value})}/>
      {!boards&&<IconButton label="选择常用搜索引擎" disabled={!available.length} aria-expanded={more}
        onClick={()=>show(!more)} onKeyDown={e=>{
          if(!more)return
          if(e.key==='Escape'){e.preventDefault();dismissChoices()}
          if(e.key==='ArrowDown'){e.preventDefault();form.current.querySelector('.engine-choices button')?.focus()}
        }}><MoreHorizontal/></IconButton>}
      {more&&<EngineChoices options={available} choose={e=>{set({...editing,...e});dismissChoices()}} close={dismissChoices}/>}
    </div>
    {!boards&&<div className="edit-fields engine-address">
      <input required aria-label="搜索地址" value={editing.url} placeholder="输入地址... (用 %s 代替关键词)" maxLength={4096} onChange={e=>set({...editing,url:e.target.value})}/>
    </div>}
    <button type="submit" className="icon" aria-label="保存"><ConfirmIcon/></button>
    <IconButton label="取消" onClick={()=>start(null)}><BackIcon/></IconButton>
    <Problem text={problem}/>
  </form>
  return <Modal title={noun+'管理'}>
    <div className="manager-list">
      {list.map((x,i)=><div key={x.id} data-drop={type} data-item={x.id} className="manager-row">
        <Handle item={x} kind={type}/>
        {x.id===editing?.id?inline:<>
        {!boards&&<SiteIcon item={x}/>}
        <div className="item-text">
          {boards?<span className="panel-name" title="双击编辑面板" onDoubleClick={()=>start({...x})}>{x.name}</span>:
            <button title="选用此引擎" onClick={()=>{change(d=>{d.engine=x.id});close()}}>{x.name}</button>}
          {boards&&x.id===current&&!data.prefs.remember&&<em>(默认)</em>}
          {!boards&&<small className="truncate">{x.url}</small>}</div>
        {deleting===x.id?<DeleteConfirm variant="manager" onConfirm={()=>remove(x.id)} onCancel={()=>del(null)}
          hint={boards?'删除面板会清除其中的所有模块和数据，且无法恢复':undefined}/>:<div className="controls">
          <IconButton label="上移" disabled={!i} onClick={()=>change(d=>transfer(d[type],d[type],x.id,list[i-1].id))}><ArrowUp/></IconButton>
          <IconButton label="下移" disabled={i===list.length-1} onClick={()=>change(d=>transfer(d[type],d[type],x.id,list[i+2]?.id))}><ArrowDown/></IconButton>
          {boards&&!data.prefs.remember&&current!==x.id&&<button className="set-default" onClick={()=>change(d=>{d.home=x.id})}>设为默认</button>}
          <IconButton label={'编辑'+noun} onClick={()=>start({...x})}><SquarePen/></IconButton>
          <IconButton label={'删除'+noun} disabled={boards&&(list.length===1||!data.prefs.remember&&current===x.id)}
            title={boards&&list.length===1?'请至少保留 1 个面板':boards&&!data.prefs.remember&&current===x.id?'不能删除默认面板':'删除'+noun}
            onClick={()=>{start(null);del(x.id)}}><Trash2/></IconButton>
        </div>}</>}
      </div>)}
    </div>
    <div className="manager-foot">
      {editing&&!editing.id?inline:<button className="btn add" onClick={()=>start({name:'',url:''})}><Plus size={16}/>添加{noun}</button>}
      {!boards&&engines.some(e=>!list.some(v=>v.url===e.url||v.name===e.name))&&<button className="add-defaults" onClick={()=>change(addEngines)}>补全默认搜索引擎</button>}
      <div className="manager-end">{boards?<Toggle label="将最后使用的面板作为默认面板" checked={data.prefs.remember}
        set={value=>change(d=>{d.prefs.remember=value;if(value)d.last=active})}/>:<p>提示：在搜索引擎 URL 中使用 <b>%s</b> 代替搜索关键词</p>}
      <button className="btn" onClick={close}>完成</button></div>
    </div>
  </Modal>
}

export function LoginPage({configured,offline}) {
  const [problem,err]=useState(''),[busy,set]=useState(false),[show,reveal]=useState(false)
  const page=useRef()
  useLayoutEffect(()=>{
    const node=page.current,viewport=window.visualViewport
    // A software keyboard can resize the visual viewport without changing CSS vh.
    function resize(){
      const height=viewport&&viewport.scale===1?viewport.height:innerHeight
      node.style.setProperty('--available',height+'px')
      node.dataset.height=height<330?'short':height<460?'compact':'normal'
    }
    resize()
    viewport?.addEventListener('resize',resize)
    window.addEventListener('resize',resize)
    return ()=>{
      viewport?.removeEventListener('resize',resize)
      window.removeEventListener('resize',resize)
    }
  },[])
  async function submit(e) {
    e.preventDefault()
    if(busy)return
    const {username,password}=Object.fromEntries(new FormData(e.currentTarget))
    set(true);err('')
    try{await login(username,password)}
    catch(e){err(e.status?e.message:'登录未完成，请检查网络和浏览器 Cookie 设置。')}
    finally{set(false)}
  }
  return <main className="login-page" ref={page}>
    <section className="login-panel">
      <h1 className="brand"><span>StarTab</span></h1>
      {configured&&!offline?<form className="form" onSubmit={submit}>
        <Field label="用户名"><input name="username" required maxLength={64} autoFocus={matchMedia('(pointer:fine)').matches} autoCapitalize="none"
          autoComplete="username" spellCheck="false" placeholder="输入用户名"/></Field>
        <Field label="密码"><div className="inline">
          <input name="password" required maxLength={256} type={show?'text':'password'} placeholder="输入密码" autoComplete="current-password"/>
          <IconButton label={show?'隐藏密码':'显示密码'} onClick={()=>reveal(!show)}>{show?<EyeOff/>:<Eye/>}</IconButton>
        </div></Field>
        <Problem text={problem}/>
        <div className="actions"><button className="btn primary" disabled={busy} type="submit">{busy?'正在登录…':'登录'}</button></div>
      </form>:<div className="form">
        <p role="alert">{offline?'无法连接登录服务，请检查网络。':'登录尚未启用。请在 Cloudflare 设置 ADMIN_USERNAME 和 ADMIN_PASSWORD 后重新部署。'}</p>
        <button className="btn" onClick={load}>重新检查</button>
      </div>}
    </section>
  </main>
}

function Password() {
  const {close,notify}=useUI()
  const [problem,err]=useState(''),[busy,set]=useState(false)
  async function submit(e){
    e.preventDefault()
    const {password,next,repeat}=Object.fromEntries(new FormData(e.currentTarget))
    set(true)
    try{
      if(next!==repeat) throw Error('两次输入的新密码不一致')
      await api('password',{password,next})
      close();notify('密码已修改，其他设备需重新登录')
    } catch(e){err(fail(e))} finally{set(false)}
  }
  return <Modal title="修改密码">
    <form className="form password" onSubmit={submit}>
      <Field label="旧密码"><input name="password" required type="password" placeholder="输入旧密码" autoComplete="current-password" maxLength={256}/></Field>
      <Field label="新密码"><input name="next" required type="password" placeholder="输入新密码（至少 12 位）" minLength={12} maxLength={256} autoComplete="new-password"/></Field>
      <Field label="确认密码"><input name="repeat" required type="password" placeholder="再次输入新密码" minLength={12} maxLength={256} autoComplete="new-password"/></Field>
      <Problem text={problem}/>
      <Actions label={busy?'请稍候…':'保存'} disabled={busy}/>
    </form>
  </Modal>
}

function Conflict() {
  const {close,notify}=useUI()
  const [problem,err]=useState(''),[choice,pick]=useState('')
  const backup=kind=>download({kind,created:Date.now()},snapshot().data)
  async function restore(e) {
    e.preventDefault()
    try {
      await resolveConflict(choice==='mine')
      close();notify('版本选择已保存')
    }catch(e){err(fail(e))}
  }
  return <Modal title="云端已有更新">
    <form className="form" onSubmit={restore}>
      <p className="hint">另一台设备已保存新版本。请先备份当前修改，再选择要保留的版本。</p>
      <div className="backup"><button type="button" className="btn" onClick={()=>backup('json')}><Download/>JSON 备份</button>
        <button type="button" className="btn" onClick={()=>backup('html')}><Globe/>HTML 书签</button></div>
      <Field label="保留版本"><select required value={choice} onChange={e=>pick(e.target.value)}>
        <option value="">请选择</option><option value="cloud">读取云端，放弃本机修改</option><option value="mine">保留本机，覆盖云端内容</option>
      </select></Field>
      <Problem text={problem}/>
      {choice&&<Actions alarm label="确认选择"/>}
    </form>
  </Modal>
}

export function Editor({modal}) {
  const {data}=useUI()
  switch(modal.type) {
    case 'group':return <Group {...modal}/>
    case 'link':return <Modal centered title={modal.item?'编辑链接':'添加链接到： '+(modal.group==='inbox'?'收集箱':groups(data).find(g=>g.id===modal.group)?.name)}><LinkFields {...modal}/></Modal>
    case 'move':return <Move {...modal}/>
    case 'deleteInbox':return <DeleteInbox {...modal}/>
    case 'prefs':return <Preferences/>
    case 'engines':
    case 'boards':return <Manager type={modal.type}/>
    case 'password':return <Password/>
    case 'backup':return <ExportDialog/>
    case 'import':return <ImportDialog/>
    case 'conflict':return <Conflict/>
  }
}
