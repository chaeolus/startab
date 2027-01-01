import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  LogOut, CloudCheck, CloudOff, LoaderCircle, ArrowRightLeft, X, Plus, Upload, Monitor, Sun, Moon
} from 'lucide-react'
import { EnterIcon as CornerDownLeft, InboxIcon as Archive, MenuIcon as Menu, MoreIcon as MoreHorizontal,
  FindIcon as Search, PreferencesIcon as UserRoundCog, PanelIcon as LayoutGrid, PasswordIcon as LockKeyhole,
  BackupIcon as CloudDownload, RefreshIcon as RefreshCw, CollapseIcon as ChevronLast,
  AddLinkIcon as BookmarkPlus, EditIcon as SquarePen, DeleteIcon as Trash2, CopyIcon as Copy, AddModuleIcon } from './icons.jsx'
import { groups, findLink, locate, preferences } from './model.js'
import { subscribe, snapshot, load, edit, switchBoard, logout, save, refresh } from './store.js'
import { UI, useUI, Handle, IconButton, SiteIcon, Popup, DeleteConfirm } from './ui.jsx'
import { Editor, LinkFields, LoginPage } from './editors.jsx'
import { EmptyBoard } from './library.jsx'
import './app.css'
import './components.css'

function SearchBox() {
  const {data,change,open,notify}=useUI()
  const engine=data.engines.find(e=>e.id===data.engine)
  const [q,setQ]=useState(''), [show,setShow]=useState(false), [index,setIndex]=useState(-1)
  const [engines,setEngines]=useState(false)
  const input=useRef(), box=useRef()
  const needle=q.trim().toLowerCase()
  const matches=needle && !(show&&engines) ? [...groups(data).flatMap(g=>g.links),...data.inbox].filter(l=>
    [l.name,l.note,l.url].some(v=>v.toLowerCase().includes(needle))).slice(0,6) : []
  function dismiss(){setShow(false);setEngines(false);setIndex(-1)}
  useEffect(()=>{
    if(show&&index>=0)box.current.querySelector('.searchlist .hover')?.scrollIntoView({block:'nearest'})
  },[show,index])
  useEffect(()=>{
    if(data.prefs.focus && innerWidth>700) input.current.focus()
    function outside(e){if(!box.current.contains(e.target))dismiss()}
    function shortcut(e){
      if(e.key==='/' && !e.metaKey&&!e.ctrlKey && !e.target.closest('input,textarea,dialog,select')&&!document.querySelector('dialog')){
        e.preventDefault();input.current.focus();input.current.select();dismiss()
      }
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',shortcut)
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',shortcut)}
  },[])
  function select(e) {
    change(d=>{d.engine=e.id})
    dismiss();input.current.focus()
  }
  function visit(url,blank){
    if(box.current.contains(document.activeElement))document.activeElement.blur()
    if(blank) window.open(url,'_blank','noopener,noreferrer')
    else location.assign(url)
    dismiss();setQ('')
  }
  function search(e) {
    e.preventDefault()
    if(show&&index>=0&&engines&&data.engines[index])return select(data.engines[index])
    if(show&&index>=0&&matches[index])return visit(matches[index].url,data.prefs.newWindow)
    if(needle&&engine)return visit(engine.url.replaceAll('%s',encodeURIComponent(q.trim())),data.prefs.newSearch)
    if(needle&&matches.length)return visit(matches[0].url,data.prefs.newWindow)
    if(!engine) {
      if(needle) notify('没有匹配的书签')
      else open('engines')
      return
    }
    input.current.focus();setEngines(true);setIndex(-1);setShow(true)
  }
  return <div className="searchbox" ref={box}>
    <form className="searchbar" onSubmit={search}>
      <IconButton label={engine?'切换搜索引擎 · '+engine.name:'添加搜索引擎'} aria-expanded={show&&engines} onClick={()=>{
        if(!engine)return open('engines')
        if(show&&engines)dismiss()
        else {setEngines(true);setShow(true);setIndex(-1)}
        input.current.focus()
      }}>
        {engine?<SiteIcon item={engine}/>:<Search/>}
      </IconButton>
      <input aria-label="搜索" ref={input} placeholder={engine?'使用 '+engine.name+' 进行搜索...':'搜索书签'} autoComplete="off" value={q}
        onClick={()=>{setEngines(false);setShow(!!needle);setIndex(-1)}}
        onChange={e=>{setQ(e.target.value);setIndex(-1);setEngines(false);setShow(true)}}
        onKeyDown={e=>{
          if(e.nativeEvent.isComposing)return
          const size=(engines||!needle?data.engines.length:matches.length)+1
          if(e.key==='Escape'||e.key==='Tab'){
            if(e.key==='Escape'&&show)e.stopPropagation()
            dismiss()
          }
          if(['ArrowDown','ArrowUp'].includes(e.key)){
            e.preventDefault();if(!needle)setEngines(true);setShow(true);setIndex((index+1+(e.key==='ArrowDown'?1:-1)+size)%size-1)
          }
        }}/>
      {q&&<IconButton className="clear-search" label="清空" onClick={()=>{setQ('');dismiss();input.current.focus()}}><X size={16}/></IconButton>}
      <button aria-label="搜索" className="icon" type="submit"><CornerDownLeft size={16}/></button>
    </form>
    {show&&((engines&&engine)||matches.length>0)&&<div className={'searchlist '+(engines?'engines':'')}>
      {matches.length>0&&<section>{matches.map((l,i)=><button key={l.id} className={index===i?'hover':''}
        onClick={()=>visit(l.url,data.prefs.newWindow)}><SiteIcon item={l}/><b>{l.name}</b><small>{new URL(l.url).hostname}</small></button>)}</section>}
      {engines&&<div>{data.engines.map((en,i)=><button key={en.id} title={en.url} aria-current={engine===en} onClick={()=>select(en)}
        className={(index===i+matches.length?'hover ':'')+(engine===en?'current':'')}><SiteIcon item={en}/>{en.name}</button>)}
      </div>}
    </div>}
  </div>
}

const themes={system:['跟随系统',Monitor],light:['白天',Sun],dark:['黑夜',Moon]}

function ThemeSwitch(){
  const {data,menu,change}=useUI()
  const current=data.prefs.theme
  const [label,Icon]=themes[current]
  function choose(e){
    const button=e.currentTarget
    menu(e,Object.entries(themes).map(([mode,[name,ModeIcon]])=>[
      name,ModeIcon,()=>{
        if(mode!==current)change(d=>{d.prefs.theme=mode})
        button.focus({preventScroll:true})
      },mode===current
    ]))
  }
  return <IconButton label={'切换主题 · '+label} className="theme-switch" aria-haspopup="menu" onClick={choose}>
    <Icon size={18}/>
  </IconButton>
}

function Header({sidebar,toggle}) {
  const {data,active,open,menu,notify,error,pending,offline,conflict}=useUI()
  const status=error||offline?'同步异常':pending?'正在同步':'已同步'
  const Status=error||offline?CloudOff:pending?LoaderCircle:CloudCheck
  function sync() {
    if(conflict)open('conflict')
    else if(pending)save()
    else refresh().then(()=>notify(snapshot().offline?'连接失败':'已检查云端版本'))
  }
  function options(e) {
    menu(e,[
      [status,Status,sync],['-'],
      ['偏好设置',UserRoundCog,()=>open('prefs')],['面板管理',LayoutGrid,()=>open('boards')],
      ['搜索引擎',Search,()=>open('engines')],
      ['修改密码',LockKeyhole,()=>open('password')],
      ['数据导出',CloudDownload,()=>open('backup')],['数据导入',Upload,()=>open('import')],['-'],
      ['退出登录',LogOut,()=>logout().catch(e=>notify(e.message))]
    ])
  }
  return <header>
    <div className="top wrap">
      <button className="brand" aria-label="StarTab 首页" onClick={()=>{switchBoard(data.home);window.scrollTo({top:0})}}>
        <span>StarTab</span>
      </button>
      <SearchBox/>
      <nav>
        {(offline||error||pending)&&<button className={'sync '+(error?'danger':'')} title={status} aria-label={status} onClick={sync}>
          <Status className={pending&&!error?'spinner':''}/>
        </button>}
        <ThemeSwitch/>
        <IconButton label={sidebar?'关闭收集箱':'收集箱'} className={sidebar?'selected':''} onClick={toggle}>
          <Archive/>{!!data.inbox.length&&<i/>}
        </IconButton>
        <IconButton label="菜单" onClick={options}><Menu/></IconButton>
      </nav>
    </div>
    {data.boards.length>1&&<div className="tabs wrap">{data.boards.map(b=>
      <button key={b.id} data-board={b.id} className={active===b.id?'active':''} onClick={()=>switchBoard(b.id)}>{b.name}</button>)}
      <IconButton label="面板管理" onClick={()=>open('boards')}><LayoutGrid size={16}/></IconButton>
    </div>}
  </header>
}

function LinkRow({item,group,selected,onSelect}) {
  const {data,open,menu,change,notify}=useUI()
  const {singleLine,notes,newWindow}=data.prefs
  const inbox=group==='inbox'
  const [confirm,ask]=useState(false)
  function remove(){
    change(d=>{
      const list=findLink(d,item.id);list.splice(list.findIndex(l=>l.id===item.id),1)
    })
  }
  const modify=()=>open('link',{group,item})
  const move=()=>open('move',{item,kind:'link'})
  function releaseFocus(e){
    if(e.button===0||e.button===1)e.currentTarget.blur()
  }
  function actions(e) {
    menu(e,[['编辑链接',SquarePen,modify],
      ['复制网址',Copy,async()=>{try{await navigator.clipboard.writeText(item.url);notify('网址已复制')}catch{notify('浏览器未允许复制')}}],
      ['移动到',ArrowRightLeft,move],
      ['删除链接',Trash2,remove,'confirm']])
  }
  const title=item.name+(item.note&&notes==='hover'?'\n'+item.note:'')+'\n'+item.url
  const content=<>
    <SiteIcon item={item}/>
    <span className="link-text"><span className={singleLine?'truncate':''}>{item.name}</span>
      {item.note&&notes==='always'&&<small>{item.note}</small>}
      {inbox&&<small className="truncate">{new URL(item.url).hostname}</small>}
    </span>
  </>
  if(onSelect)return <label className="inbox-option toggle" title={title}>
    <input type="checkbox" aria-label={'选择 '+item.name} checked={selected} onChange={()=>onSelect(item.id)}/>
    {content}
  </label>
  return <div className={'row'+(inbox?' collected':'')} data-drop="link" data-dest={group} data-item={item.id}>
    <Handle item={item} kind="link" onClick={move}/>
    <a href={item.url} target={newWindow?'_blank':'_self'} rel="noreferrer" onClick={releaseFocus} onAuxClick={releaseFocus}
      title={title}>{content}</a>
    {inbox?<div className={'inbox-tools'+(confirm?' confirming':'')}>
      {confirm?<DeleteConfirm variant="inbox" onConfirm={remove} onCancel={()=>ask(false)}/>:<>
        <IconButton label="编辑链接" onClick={modify}><SquarePen size={12}/>编辑</IconButton>
        <IconButton label="移动到" onClick={move}><ArrowRightLeft size={12}/>移动到</IconButton>
        <IconButton label="删除链接" onClick={()=>ask(true)}><Trash2 size={12}/>删除</IconButton></>}
    </div>:<IconButton label={'链接菜单 · '+item.name} className="more" onClick={actions}><MoreHorizontal/></IconButton>}
  </div>
}

function Card({group,col}) {
  const {open,menu,change,data}=useUI()
  const add=()=>open('link',{group:group.id})
  const settings=()=>open('group',{item:group})
  const move=()=>open('move',{item:group,kind:'group'})
  function actions(e){
    menu(e,[['添加链接',BookmarkPlus,add],['-'],['模块设置',SquarePen,settings],
      ['移动到',ArrowRightLeft,move],
      ['删除模块',Trash2,()=>change(d=>{
        const list=locate(d,group.id);list.splice(list.findIndex(x=>x.id===group.id),1)
      }),'confirm',group.links.length?'包含 '+group.links.length+' 条链接，无法恢复':'']])
  }
  const dbl={add,settings}[data.prefs.doubleClick]
  return <article data-drop="group" data-dest={col} data-item={group.id}>
    <div className="card-head">
      <Handle kind="group" item={group} onClick={move}/>
      <h2 title={group.name} onDoubleClick={dbl}>{group.name}</h2>
      <IconButton className="more" label={'模块菜单 · '+group.name} onClick={actions}><MoreHorizontal/></IconButton>
    </div>
    <div className="card-links" data-drop="link" data-dest={group.id}>
      {group.links.map(l=><LinkRow key={l.id} item={l} group={group.id}/>)}
      {!group.links.length&&<button className="empty" onClick={add}><Plus size={14}/>添加链接</button>}
    </div>
  </article>
}

function Sidebar({toggle}) {
  const {data,notify,open}=useUI()
  const [selection,setSelection]=useState(null)
  const selecting=selection!==null
  const finish=()=>setSelection(null)
  function select(id){
    setSelection(previous=>{
      const next=new Set(previous)
      if(next.has(id))next.delete(id)
      else next.add(id)
      return next
    })
  }
  useEffect(()=>{
    if(!data.inbox.length)setSelection(null)
  },[data.inbox.length])
  const dates=new Map()
  for (const item of data.inbox) {
    const date=item.created?new Date(item.created):null
    const day=date ? date.toLocaleDateString('sv-SE')+'  周'+'日一二三四五六'[date.getDay()] : '未标日期'
    if(!dates.has(day))dates.set(day,[])
    dates.get(day).push(item)
  }
  const ids=selecting?[...dates.values()].flatMap(items=>items.filter(l=>selection.has(l.id)).map(l=>l.id)):[]
  const all=ids.length>0&&ids.length===data.inbox.length
  function move(){
    if(!groups(data).length)return notify('请先在面板中创建模块')
    open('move',{kind:'link',inboxIds:ids,onDone:finish})
  }
  return <aside data-selecting={selecting||undefined} onKeyDown={e=>{
    if(selecting&&e.key==='Escape'){e.stopPropagation();finish()}
  }}>
    <div className="side-top"><h2><Archive size={14}/>收集箱 <small aria-live="polite">{selecting?'已选 '+ids.length+' 条':'共'+data.inbox.length+'条'}</small></h2>
      <button className="inbox-select" disabled={!data.inbox.length} onClick={()=>setSelection(selecting?null:new Set())}>{selecting?'取消':'多选'}</button>
      {!selecting&&<IconButton label="刷新收集箱" onClick={async()=>{await refresh();notify(snapshot().offline?'云端连接失败':'收集箱已刷新')}}><RefreshCw size={14}/></IconButton>}
      <IconButton label="收起收集箱" onClick={toggle}><ChevronLast size={14}/></IconButton>
    </div>
    <LinkFields group="inbox" quick/>
    {selecting&&<div className="inbox-batch">
      <label className="toggle"><input type="checkbox" checked={all}
        ref={el=>{if(el)el.indeterminate=!!ids.length&&!all}}
        onChange={()=>setSelection(new Set(all?[]:data.inbox.map(l=>l.id)))}/>全选</label>
      <button disabled={!ids.length} onClick={move}><ArrowRightLeft size={14}/>移动到</button>
      <button className="danger" disabled={!ids.length} onClick={()=>open('deleteInbox',{ids,onDone:finish})}><Trash2 size={14}/>删除</button>
    </div>}
    <div className="inbox-list" data-drop={selecting?undefined:'link'} data-dest="inbox">
      {[...dates].map(([day,items])=><section key={day}><h3>{day} <small>{items.length}条</small></h3>
        {items.map(l=><LinkRow key={(selecting?'select:':'link:')+l.id} item={l} group="inbox"
          selected={selection?.has(l.id)} onSelect={selecting?select:undefined}/>)}</section>)}
      {!data.inbox.length&&<div className="zero"><Archive size={36}/><p>收集箱是空的</p>输入网址或拖入链接，稍后再整理</div>}
    </div>
  </aside>
}

function Workspace() {
  const ui=useUI()
  const {data,active,error,conflict,open}=ui
  const [side,toggle]=useState(false)
  useEffect(()=>{
    function escape(e) {
      if(e.key==='Escape'&&!document.querySelector('dialog,.popup,[data-moving]'))toggle(false)
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[])
  const board=data.boards.find(b=>b.id===active)
  useEffect(()=>{document.title=board?board.name+' - StarTab':'StarTab';return ()=>{document.title='StarTab'}},[board?.name])
  return <div className="workspace" style={{'--width':data.prefs.width==='full'?'100%':data.prefs.width+'px'}}>
    <div className="surface">
      <Header sidebar={side} toggle={()=>toggle(!side)}/>
      {error&&<div className="notice"><span>{error}</span>
        <button onClick={()=>conflict?open('conflict'):save()}>
          {conflict?'处理冲突':'重试'}</button>
        <button onClick={()=>open('backup')}>备份</button></div>}
      {!board?<main><EmptyBoard first/></main>:<main className="wrap" key={board.id} aria-label={board.name}>
        {!board.columns.some(c=>c.length)&&<EmptyBoard/>}
        {board.columns.map((col,index)=>
          <section className="column" key={index} data-drop="group" data-dest={index}>
            {col.map(group=><Card key={group.id} col={index} group={group}/>)}
            <button className="new-module" aria-label={'在第 '+(index+1)+' 列添加模块'}
              title="添加模块" onClick={()=>open('group',{col:index})}><AddModuleIcon/></button>
          </section>)}
      </main>}
    </div>
    {side&&<><button className="scrim" aria-label="关闭侧栏" onClick={()=>toggle(false)}/><Sidebar toggle={()=>toggle(false)}/></>}
  </div>
}

function App() {
  const view=useSyncExternalStore(subscribe,snapshot)
  const [modal,setModal]=useState(null), [popup,setPopup]=useState(null)
  const [message,setMessage]=useState(''), timer=useRef()
  useEffect(()=>{load()},[])
  useEffect(()=>{
    document.documentElement.dataset.theme=view.data?.prefs.theme||'system'
  },[view.data?.prefs.theme])
  useEffect(()=>{setModal(null);setPopup(null);setMessage('')},[view.signedIn])
  const notify=text=>{setMessage(text);clearTimeout(timer.current);timer.current=setTimeout(()=>setMessage(''),2600)}
  const open=(type,props={})=>{setPopup(null);setModal({type,...props})}
  const menu=(e,items)=>{
    const anchor=e.currentTarget
    setPopup(popup?.anchor===anchor?null:{anchor,rect:anchor.getBoundingClientRect(),items,start:!!anchor.closest('article,aside')})
  }
  function change(fn) {
    try {edit(fn);return true} catch(e){notify(e.message);return false}
  }
  if(view.loading)return <div className="loading"><LoaderCircle className="spinner"/>正在打开导航…</div>
  if(!view.signedIn)return <LoginPage configured={view.configured} offline={view.offline}/>
  const data={...view.data,prefs:preferences(view.data)}
  return <UI.Provider value={{...view,data,open,menu,notify,change,close:()=>setModal(null)}}>
    <Workspace/>
    {popup&&<Popup popup={popup} dismiss={()=>setPopup(null)}/>}
    {modal&&<Editor key={modal.type} modal={modal}/>}
    {message&&<div className="toast" role="status">{message}</div>}
  </UI.Provider>
}

createRoot(document.getElementById('root')).render(<App/>)
