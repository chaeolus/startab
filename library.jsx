import { useState } from 'react'
import { Plus, Upload } from 'lucide-react'
import { AddModuleIcon } from './icons.jsx'
import { useUI } from './ui.jsx'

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
        {first?<Plus/>:<AddModuleIcon/>}{first?'添加面板':'创建新模块...'}</button>
      {first&&<>
        <span>或</span>
        <button className="btn" onClick={()=>open('import')}><Upload/>导入书签</button>
      </>}
    </div>
    {!first&&<div className="tips"><div>小提示（{current+1}/{tips.length}）<button onClick={()=>set((current+1)%tips.length)}>换一条</button></div>
      <p>{tips[current]}</p></div>}
  </div>
}
