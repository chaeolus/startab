import { createContext, useContext, useState, useRef, useLayoutEffect } from 'react'
import { GripVertical, X, Check, ChevronRight, Globe } from 'lucide-react'
import { iconUrl, transfer, locate, findLink, linkList } from './model.js'
import { api, switchBoard, snapshot } from './store.js'

export const UI=createContext(null)
export const useUI=()=>useContext(UI)
export function IconButton({label,children,className='',...rest}) {
  return <button type="button" aria-label={label} title={label} className={'icon '+className} {...rest}>{children}</button>
}

// Share one homepage lookup across duplicate links and engine menus.
const lookups=new Map()
function discover(host){
  const cached=lookups.get(host)
  if(cached&&cached.until>Date.now())return cached.result
  const result=api('icons',{host}).then(r=>r.icons).catch(()=>[])
  if(lookups.size>=512)lookups.delete(lookups.keys().next().value)
  lookups.set(host,{result,until:Date.now()+300000})
  return result
}

function Favicon({src,google}){
  const [choices,set]=useState([src])
  const current=choices[0]
  async function next(){
    if(current!==src){set(choices.slice(1));return}
    set([])
    const host=new URL(src).hostname
    const alternatives=await discover(host)
    const backup=google?['https://www.google.com/s2/favicons?sz=32&domain='+encodeURIComponent(host)]:[]
    set([...new Set([...alternatives,...backup])].filter(url=>url!==src))
  }
  return current?<img key={current} className="siteicon" src={current} onError={next}
    referrerPolicy="no-referrer" loading="lazy" decoding="async" alt=""/>
    :<Globe className="siteicon" size={16} aria-hidden="true"/>
}

export function SiteIcon({item}) {
  const {data}=useUI()
  const src=iconUrl(item)
  return <Favicon key={src+':'+data.prefs.icons} src={src} google={data.prefs.icons}/>
}

export function Popup({popup,dismiss}) {
  const ref=useRef()
  const [confirm,ask]=useState(null)
  useLayoutEffect(()=>{
    const el=ref.current
    const {left,right,top,bottom}=popup.rect
    el.style.left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,popup.start?left:right-el.offsetWidth))+'px'
    el.style.top=Math.max(8,bottom+2+el.offsetHeight<innerHeight?bottom+2:top-2-el.offsetHeight)+'px'
    popup.anchor.dataset.open='true'
    const outside=e=>{ if(!el.contains(e.target)&&!popup.anchor.contains(e.target)) dismiss() }
    const key=e=>{
      if(e.key==='Escape') {dismiss();popup.anchor.focus()}
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault()
        const list=[...el.querySelectorAll('button')]
        const i=list.indexOf(document.activeElement)
        const next=i<0?(e.key==='ArrowUp'?list.length-1:0):(i+list.length+(e.key==='ArrowUp'?-1:1))%list.length
        list[next]?.focus()
      }
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',key)
    window.addEventListener('resize',dismiss)
    window.addEventListener('scroll',outside,true)
    return ()=>{
      delete popup.anchor.dataset.open
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('keydown',key)
      window.removeEventListener('resize',dismiss)
      window.removeEventListener('scroll',outside,true)
    }
  },[popup,confirm])
  return <div className={'popup '+(popup.start?'context':'')} ref={ref} role="menu">{popup.items.filter(Boolean).map(([name,Icon,run,flag,hint],i)=>
    name==='-'?<hr key={i}/>:confirm===i?<div key={i} className="popup-confirm">
      <span>确认删除</span><IconButton label="确认删除" onClick={()=>{dismiss();run()}}><Check/></IconButton>
      <IconButton label="取消删除" onClick={()=>ask(null)}><X/></IconButton>
      {hint&&<small>{hint}</small>}</div>:<button role="menuitem" className={flag==='danger'?'danger':''} key={i} onClick={()=>{
      if(flag==='confirm')return ask(i)
      dismiss();run()
    }}>{Icon && <Icon size={16}/>}<span>{name}</span>{flag===true?<Check size={15}/>:flag==='more'?<ChevronRight size={14}/>:null}</button>)}</div>
}

export function Modal({title,children,wide=false}) {
  const {close}=useUI()
  const ref=useRef()
  useLayoutEffect(()=>{
    const d=ref.current
    d.showModal()
    d.querySelector('[data-focus]')?.focus()
    return ()=>d.close()
  },[])
  return <dialog className={wide?'wide':''} aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===ref.current) {
      const r=e.target.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) close()
    }}}>
    <IconButton label="关闭" className="dismiss" onClick={close}><X/></IconButton>
    <div className="modal-top"><h2>{title}</h2></div>
    {children}
  </dialog>
}
export function Actions({label='保存',disabled=false,alarm=false,only=false}) {
  const {close}=useUI()
  return <div className="actions">
    {!only && <button className="btn" type="button" onClick={close}>取消</button>}
    <button disabled={disabled} type="submit" className={'btn '+(alarm?'red':'primary')}>{label}</button>
  </div>
}

function drag(event,kind,item,change,notify) {
  if (event.button!==0 || !event.isPrimary) return
  event.preventDefault()
  const x=event.clientX,y=event.clientY
  const original=snapshot().active
  const ghost=document.createElement('div')
  ghost.className='ghost'
  ghost.textContent=item.name
  const parent=event.target.closest('dialog')||document.body
  let hoverTimer,hovered='',target=null,before=null,moving=false,scrollFrame,point
  function paint() {
    target?.removeAttribute('data-insert')
    const {clientX:x,clientY:y}=point
    ghost.style.transform='translate('+ (x+12)+'px,'+(y+12)+'px)'
    const node=document.elementFromPoint(x,y)
    const board=['link','group'].includes(kind) && node?.closest('[data-board]')?.dataset.board
    if(board!==hovered){
      clearTimeout(hoverTimer)
      hovered=board
      if(board&&snapshot().active!==board) hoverTimer=setTimeout(()=>switchBoard(board,true),440)
    }
    target=node?.closest('[data-drop="'+kind+'"]')||null
    if(!target)return
    const rect=target.getBoundingClientRect()
    before=target.dataset.item && y<rect.top+rect.height/2 ? target.dataset.item : null
    let marker=before?'before':'after'
    if(!target.dataset.item) marker='inside'
    if(target.dataset.item && !before) {
      const next=target.nextElementSibling
      if(next?.dataset.drop===kind) before=next.dataset.item||null
    }
    target.dataset.insert=marker
  }
  function autoScroll() {
    const {clientX,clientY}=point
    const list=document.elementFromPoint(clientX,clientY)?.closest('.inbox-list, .manager-list')
    const {top,bottom}=list?.getBoundingClientRect()||{top:0,bottom:innerHeight}
    const delta=clientY<top+40?-10:clientY>bottom-40?10:0
    if(delta){(list||window).scrollBy(0,delta);paint()}
    scrollFrame=requestAnimationFrame(autoScroll)
  }
  function move(e) {
    point=e
    if(!moving && Math.hypot(e.clientX-x,e.clientY-y)<5)return
    if(!moving){
      moving=true
      document.body.dataset.moving=kind
      parent.append(ghost)
      autoScroll()
    }
    paint()
  }
  function done(e) {
    window.removeEventListener('pointermove',move)
    window.removeEventListener('pointerup',done)
    window.removeEventListener('pointercancel',done)
    window.removeEventListener('blur',done)
    window.removeEventListener('keydown',esc,true)
    cancelAnimationFrame(scrollFrame)
    clearTimeout(hoverTimer)
    ghost.remove()
    delete document.body.dataset.moving
    if(!moving)return
    target?.removeAttribute('data-insert')
    if(!target?.isConnected||e.type!=='pointerup'){
      switchBoard(original,true);return
    }
    const dest=target.dataset.dest
    const active=snapshot().active
    change(data=>{
      if(kind==='group') transfer(locate(data,item.id),data.boards.find(b=>b.id===active).columns[+dest],item.id,before)
      else if(kind==='link') transfer(findLink(data,item.id),linkList(data,dest),item.id,before)
      else transfer(data[kind],data[kind],item.id,before)
      if(data.prefs.remember)data.last=active
    })
    if(active!==original) notify('已移至当前面板')
  }
  function esc(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done(e)}}
  window.addEventListener('pointermove',move)
  window.addEventListener('pointerup',done)
  window.addEventListener('pointercancel',done)
  window.addEventListener('blur',done)
  window.addEventListener('keydown',esc,true)
}

export function Handle({kind,item,onClick}) {
  const {change,notify}=useUI()
  return <IconButton label={'拖动排序 · '+item.name} className="handle" onPointerDown={e=>drag(e,kind,item,change,notify)}
    onClick={e=>{if(!e.detail)onClick?.()}}><GripVertical size={15}/></IconButton>
}
