import { useEffect, useState, useRef } from 'react'
import { Upload, Download, RefreshCw } from 'lucide-react'
import { snapshot, switchBoard, edit, api } from './store.js'
import { exportText, validate } from './model.js'
import { parseFile, combine, stats } from './imports.js'
import { Modal, Actions, IconButton, useUI } from './ui.jsx'

const stamp=date=>new Date(date).toISOString().slice(0,19).replace(/[-:T]/g,'')
const filename=r=>'StarTab_'+r.kind+'_'+stamp(r.created)+'.'+r.kind
export function download(r,data){
  const html=r.kind==='html'
  const file=new Blob([exportText(data,html,r.icons)],{type:html?'text/html;charset=utf-8':'application/json'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file)
  a.download=filename(r)
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}

export function ExportDialog(){
  const {open,revision,pending,notify}=useUI()
  const [kind,format]=useState('html'),[icons,include]=useState(false),[busy,set]=useState(false)
  const [history,rows]=useState([]),[error,fail]=useState('')
  const refresh=()=>api('exports').then(r=>rows(r.rows)).catch(()=>fail('导出记录暂时不可用'))
  useEffect(()=>{refresh()},[])
  async function run(id){
    if(busy)return
    set(true);fail('')
    try{
      if(id){
        const result=await api('exports?id='+encodeURIComponent(id))
        download(result,validate(result.snapshot))
      }else{
        const local=snapshot().data
        const record={kind,icons,created:Date.now()}
        download(record,local)
        if(revision&&!pending){
          await api('exports',{kind,icons,revision})
          await refresh()
        }else notify('已下载本地文件，本次未保存到导出记录')
      }
    }catch(e){fail(id?e.message:'已下载本地文件，本次未能保存导出记录')}
    finally{set(false)}
  }
  return <Modal title="数据导出">
    <div className="form transfer export">
      <strong>选择导出格式</strong>
      {[['html','Bookmarks (.html)','浏览器收藏夹兼容格式，包含导航和收集箱'],['json','JSON 数据 (.json)','完整备份所有面板、备注、收集箱、引擎和偏好']].map(([id,title,hint])=>
        <label key={id} className="radio"><input type="radio" name="format" checked={kind===id} onChange={()=>format(id)}/><span>{title}<small>{hint}</small></span></label>)}
      <label className="tick"><input type="checkbox" checked={icons} onChange={e=>include(e.target.checked)}/>包含网站图标地址和自选图标</label>
      <button type="button" className="btn primary" disabled={busy} onClick={()=>run()}>{busy?'正在导出…':'开始导出'}</button>
      {error&&<p className="problem" role="alert">{error}</p>}
      <div className="history-title"><strong>导出记录</strong><IconButton label="刷新导出记录" onClick={refresh}><RefreshCw/></IconButton></div>
      <small>已同步的导出副本在你的 Worker 上保留 24 小时。</small>
      {history.length>0&&<div className="history">{history.map(r=><button type="button" key={r.id} disabled={busy} onClick={()=>run(r.id)}>
        <Download size={16}/><span>{filename(r)}<small>{new Date(r.created).toLocaleString()}</small></span></button>)}</div>}
      <button className="btn" onClick={()=>open('import')}><Upload/>导入或恢复书签</button>
    </div>
  </Modal>
}

export function ImportDialog(){
  const {close,notify}=useUI()
  const [parsed,set]=useState(null),[error,fail]=useState(''),[replace,mode]=useState(false)
  const [confirm,allow]=useState(false), sequence=useRef(0)
  async function read(file){
    const id=++sequence.current
    set(null);fail('');mode(false);allow(false)
    if(!file)return
    try{
      if(file.size>12000000)throw Error('文件过大，请拆分后导入')
      const result=parseFile(await file.text())
      if(sequence.current===id)set(result)
    }catch(e){if(sequence.current===id)fail(e instanceof TypeError?'备份结构不完整，请检查文件':e.message)}
  }
  function restore(e){
    e.preventDefault()
    if(!parsed||(replace&&!confirm))return
    try{
      const current=snapshot().data
      const next=combine(current,parsed,replace)
      const active=replace?(next.prefs.remember?next.last:next.home):next.boards[current.boards.length]?.id
      edit(d=>Object.assign(d,next))
      if(active)switchBoard(active)
      close();notify(replace?'已恢复备份':'已追加导入')
    }catch(e){fail(e.message)}
  }
  return <Modal title="数据导入">
    <form className="form transfer" onSubmit={restore}>
      <p className="hint">支持 StarTab 原站 JSON、本站 JSON 备份和浏览器 HTML 书签。文件在浏览器中解析，确认导入后才同步。</p>
      <label className="file" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();read(e.dataTransfer.files[0])}}>
        <Upload/>选择文件或拖到这里<input type="file" accept=".json,.html,.htm" aria-label="导入书签文件" onChange={e=>{read(e.target.files[0]);e.target.value=''}}/>
      </label>
      {parsed&&<>
        <strong>{parsed.source}</strong>
        <div className="import-counts">{stats(parsed.data).map((n,i)=><span key={i}><b>{n}</b>{['面板','模块','链接','收集箱'][i]}</span>)}</div>
        {(parsed.skipped>0||parsed.shortened>0)&&<p className="problem">将跳过 {parsed.skipped} 个无效或不支持的项目，截短 {parsed.shortened} 个超长字段。</p>}
        <label className="radio"><input type="radio" name="mode" checked={!replace} onChange={()=>{mode(false);allow(false);fail('')}}/><span>追加导入<small>保留现有数据，重复导入会创建新的面板和链接。</small></span></label>
        <label className="radio"><input type="radio" name="mode" checked={replace} onChange={()=>{mode(true);fail('')}}/><span>覆盖恢复<small>{parsed.native?'替换全部面板、收集箱、搜索引擎及偏好。':'替换全部面板及收集箱，保留搜索引擎和偏好。'}</small></span></label>
        {replace&&<label className="tick danger"><input type="checkbox" checked={confirm} onChange={e=>allow(e.target.checked)}/>我已备份，确认覆盖现有数据</label>}
      </>}
      {error&&<p role="alert" className="problem">{error}</p>}
      <Actions alarm={replace} label={replace?'确认覆盖':'确认导入'} disabled={!parsed||(replace&&!confirm)}/>
    </form>
  </Modal>
}
