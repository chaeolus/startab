import { useState } from 'react'
import { LayoutPanelTop, Library, Plus, Upload } from 'lucide-react'
import { useUI, Modal, Actions } from './ui.jsx'
import { catalog, appendSelected } from './catalog.js'
import { addItem } from './model.js'

const tips=[
  '按住模块、链接、面板或搜索引擎左侧的拖动手柄，可以调整排列顺序。',
  '先把暂未分类的网址放进收集箱，之后再拖进模块。',
  '拖动链接或模块到面板名称上稍停片刻，就能跨面板移动。',
  '把鼠标移到任意一列的空白处，点击出现的按钮添加模块。',
  '添加链接时，填完网址再切到标题栏，可自动获取网页标题。',
  '打开右上角的菜单，可以管理面板、搜索引擎和偏好设置。',
  '点击模块标题右侧的菜单，可以添加链接、修改或删除模块。',
  '点击链接右侧的菜单，可以编辑链接、复制网址或删除链接。'
]

export function EmptyBoard({first}){
  const {open}=useUI()
  const [current,set]=useState(0)
  return <div className="empty-panel">
    <p>{first?'还没有面板':'这里空空如也，请先添加模块'}</p>
    <div className="empty-options">
      <button className="btn" onClick={()=>first?open('boards'):open('group',{col:0})}>
        {first?<Plus/>:<LayoutPanelTop/>}{first?'添加面板':'创建新模块...'}</button>
      <span>或</span>
      <button className="btn" onClick={()=>first?open('import'):open('library')}>
        {first?<Upload/>:<Library/>}{first?'导入书签':'从库中选择...'}</button>
    </div>
    {!first&&<div className="tips"><div>小提示（{current+1}/{tips.length}）<button onClick={()=>set((current+1)%tips.length)}>换一条</button></div>
      <p>{tips[current]}</p></div>}
  </div>
}

function CheckGroup({group,selection,toggle}){
  const count=group.links.filter(e=>selection.has(e.url)).length
  return <section className="catalog-group">
    <label><input type="checkbox" ref={el=>{if(el)el.indeterminate=count>0&&count<group.links.length}}
      checked={count===group.links.length} onChange={e=>toggle(group.links,e.target.checked)}/>{group.name}</label>
    {group.links.map(link=><div key={link.url}>
      <input type="checkbox" checked={selection.has(link.url)} aria-label={link.name} onChange={e=>toggle([link],e.target.checked)}/>
      <a href={link.url} target="_blank" className="truncate" rel="noreferrer">{link.name}</a>
    </div>)}
  </section>
}

export function LibraryDialog(){
  const {active,change,close}=useUI()
  const [selection,set]=useState(()=>new Set())
  function toggle(links,on){
    const next=new Set(selection)
    for(const link of links)if(on)next.add(link.url);else next.delete(link.url)
    set(next)
  }
  return <Modal title="从库中选择..." wide>
    <form className="library" onSubmit={e=>{
      e.preventDefault()
      if(!selection.size)return
      if(change(d=>{
        if(!d.boards.length)addItem(d,'boards',{name:'导航'})
        appendSelected(d.boards.find(b=>b.id===active)||d.boards[0],selection)
      }))close()
    }}>
      <div className="catalog">{catalog.map(g=><CheckGroup key={g.name} group={g} selection={selection} toggle={toggle}/>)}</div>
      <footer><small>已选 {selection.size} 条，确认后加入当前面板。</small><Actions label="确定" disabled={!selection.size}/></footer>
    </form>
  </Modal>
}
