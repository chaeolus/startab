import { createContext, useContext, useState, useRef, useLayoutEffect, useEffect } from 'react'
import { X, Check, ChevronRight, Globe } from 'lucide-react'
import { GripIcon, QuestionIcon, ConfirmIcon, CancelIcon, BackIcon } from './icons.jsx'
import { iconUrl, transfer, locate, findLink, linkList } from './model.js'
import { api, switchBoard, snapshot } from './store.js'
import { resolveIcon, iconPng, monochromeIcon } from './favicons.js'

export const UI=createContext(null)
export const useUI=()=>useContext(UI)
export function IconButton({label,children,className='',...rest}) {
  return <button type="button" aria-label={label} title={label} className={'icon '+className} {...rest}>{children}</button>
}

// Share the entire load, including pending retries, across all lists.
const lookups=new Map()
function probe(url){
  return new Promise(resolve=>{
    const image=new Image()
    const finish=ok=>{
      clearTimeout(timer)
      image.onload=image.onerror=null
      if(!ok)image.removeAttribute('src')
      resolve(ok?image:null)
    }
    const timer=setTimeout(()=>finish(false),2500)
    image.referrerPolicy='no-referrer'
    image.onload=()=>finish(image.naturalWidth>1&&image.naturalHeight>1)
    image.onerror=()=>finish(false)
    image.src=url
  })
}

async function loadIcon(src,backup){
  const {hostname:host,port}=new URL(src)
  if(port)return resolveIcon(src,false,probe,async()=>[])
  const view=snapshot()
  if(!view.signedIn)return ''
  const cached=view.iconIndex?.[host]
  let previous=null
  if(cached?.expires>Date.now()&&(!cached.backup||backup)){
    try{
      const {image}=await api('icons/'+cached.id)
      previous=await probe(image)
      if(previous&&!cached.refresh)return image
    }catch(e){if(e.status!==404)return ''}
  }
  if(!snapshot().signedIn)return ''
  const site=await api('icons',{host,provider:'site'}).catch(()=>null)
  const fresh=site?.image&&await probe(site.image)
  // Keep a working thumbnail if revalidating an older cache entry fails.
  if(!site&&previous)return previous.src
  let decoded=fresh||previous
  const fromBackup=!fresh&&(!previous||cached.backup)
  if(!decoded){
    // Some sites only permit a normal browser request. Keep that path usable
    // even when its cross-origin pixels cannot be saved to a canvas.
    const url=await resolveIcon(src,backup,async url=>{
      decoded=await probe(url)
      return !!decoded
    },async(host,provider)=>{
      if(!provider&&site)return site.declared||[]
      const current=snapshot()
      if(!current.signedIn||provider&&current.data.prefs.icons===false)return []
      return (await api('icons',{host,provider})).icons||[]
    })
    if(!url||!url.startsWith('data:'))return url
  }
  try{
    const image=decoded===previous?previous.src:iconPng(decoded)
    if(snapshot().signedIn)await api('icons/cache',{host,backup:fromBackup,image})
    return image
  }catch{return decoded.src}
}

function sharedIcon(src,backup){
  const key=src+':'+backup
  const cached=lookups.get(key)
  if(cached&&cached.until>Date.now())return cached.promise
  const entry={until:Infinity}
  entry.promise=loadIcon(src,backup).catch(()=>'').then(url=>{
    entry.until=Date.now()+(url?3600000:15000)
    return url
  })
  if(lookups.size>=512)lookups.delete(lookups.keys().next().value)
  lookups.set(key,entry)
  return entry.promise
}

// Check the thumbnail on display, including icons saved by earlier versions.
// Remote images may be cross-origin, so never try to read their pixels.
function detectTone(e){
  const img=e.currentTarget
  img.removeAttribute('data-mono')
  if(!img.currentSrc.startsWith('data:image/png;'))return
  try{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=32
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0,32,32)
    if(monochromeIcon(ctx.getImageData(0,0,32,32).data))img.setAttribute('data-mono','')
  }catch{}
}

export function IconImage(props){
  return <img className="siteicon" alt="" referrerPolicy="no-referrer" onLoad={detectTone} {...props}/>
}

function Favicon({src,backup}){
  const [current,set]=useState('')
  const placeholder=useRef()
  useEffect(()=>{
    if(!src)return
    let active=true,observer
    function start(){
      observer?.disconnect()
      sharedIcon(src,backup).then(url=>{if(active)set(url)})
    }
    if('IntersectionObserver' in window){
      observer=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting))start()
      },{rootMargin:'256px'})
      observer.observe(placeholder.current)
    }else start()
    return ()=>{active=false;observer?.disconnect()}
  },[src,backup])
  return current?<IconImage src={current}
    onError={()=>{lookups.delete(src+':'+backup);set('')}}/>
    :<Globe ref={placeholder} className="siteicon" size={16} aria-hidden="true"/>
}

export function SiteIcon({item}) {
  const {data}=useUI()
  if(item.customIcon)return <IconImage src={item.customIcon}/>
  const src=iconUrl(item)
  return <Favicon key={src+':'+data.prefs.icons} src={src} backup={data.prefs.icons}/>
}

export function DeleteConfirm({variant,onConfirm,onCancel,hint}){
  const manager=variant==='manager'
  const Cancel=manager?BackIcon:CancelIcon
  return <div className={'delete-confirm '+variant} role="group" aria-label="确认删除">
    <span>{variant==='menu'&&<QuestionIcon/>}确认删除{manager?'?':variant==='inbox'?'？':''}</span>
    <div className="delete-actions">
      <button type="button" aria-label="确认删除" title={hint} aria-description={hint} onClick={onConfirm}><ConfirmIcon/></button>
      <button type="button" aria-label="取消删除" onClick={onCancel}><Cancel/></button>
    </div>
  </div>
}

export function Popup({popup,dismiss}) {
  const ref=useRef()
  const [confirm,ask]=useState(null)
  useLayoutEffect(()=>{
    const el=ref.current
    const {left,right,top,bottom}=popup.rect
    const width=el.offsetWidth,height=el.offsetHeight
    const side=popup.anchor.closest('.row')&&(right+width+10<=innerWidth||left>=width+10)
    let x=popup.start?left+1:right-width-1
    let y=bottom+3+height<=innerHeight-8?bottom+3:top-3-height
    if(side){
      x=right+width+10<=innerWidth?right+3:left-width-3
      y=top-2
    }
    el.style.left=Math.max(8,Math.min(innerWidth-width-8,x))+'px'
    el.style.top=Math.max(8,Math.min(innerHeight-height-8,y))+'px'
    popup.anchor.dataset.open='true'
    if(popup.anchor.hasAttribute('aria-haspopup')){
      popup.anchor.setAttribute('aria-expanded','true')
      el.querySelector('[aria-checked=true]')?.focus({preventScroll:true})
    }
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
      if(popup.anchor.hasAttribute('aria-haspopup'))popup.anchor.setAttribute('aria-expanded','false')
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('keydown',key)
      window.removeEventListener('resize',dismiss)
      window.removeEventListener('scroll',outside,true)
    }
  },[popup,confirm])
  return <div className={'popup '+(popup.start?'context':'')} ref={ref} role="menu">{popup.items.filter(Boolean).map(([name,Icon,run,flag,hint],i)=>
    name==='-'?<hr key={i}/>:confirm===i?<DeleteConfirm key={i} variant="menu" hint={hint}
      onConfirm={()=>{dismiss();run()}} onCancel={()=>ask(null)}/>:<button role={typeof flag==='boolean'?'menuitemradio':'menuitem'}
      aria-checked={typeof flag==='boolean'?flag:undefined} className={flag==='danger'?'danger':''} key={i} onClick={()=>{
      if(flag==='confirm')return ask(i)
      dismiss();run()
    }}>{Icon && <Icon size={16}/>}<span>{name}</span>{flag===true?<Check size={15}/>:flag==='more'?<ChevronRight size={14}/>:null}</button>)}</div>
}

export function Modal({title,children,centered=false}) {
  const {close}=useUI()
  const ref=useRef()
  useLayoutEffect(()=>{
    const d=ref.current
    d.showModal()
    d.querySelector('[data-focus]')?.focus()
    return ()=>d.close()
  },[])
  return <dialog className={centered?'centered':''} aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();close()}}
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

// Keep the sortable preview outside React state. Only a confirmed drop edits data.
function dragCopy(source,name) {
  const copy=source.cloneNode(true)
  copy.inert=true
  copy.setAttribute('aria-hidden','true')
  copy.classList.add(name)
  for(const node of [copy,...copy.querySelectorAll('[data-drop],[data-item],[id]')]){
    node.removeAttribute('id')
    node.removeAttribute('data-item')
    node.removeAttribute('data-drop')
  }
  return copy
}

function sortPreview(source,kind) {
  const slot=dragCopy(source,'drag-slot')
  const link=kind==='link'
  const selector=link?'.row':'article'
  const items=':scope > '+selector+'[data-item]'
  const originalNext=source.nextElementSibling?.dataset.item
  if(slot.classList.contains('collected')){
    slot.classList.remove('collected')
    slot.querySelector('.inbox-tools')?.remove()
    slot.querySelector('small.truncate')?.remove()
  }
  const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
  let activeColumn,hidden=source
  function highlight(column){
    if(column===activeColumn)return
    activeColumn?.removeAttribute('data-over')
    activeColumn=column
    if(column)column.dataset.over=''
  }
  function place(column,y) {
    highlight(column)
    if(!column)return null
    const origin=source.isConnected?source:document.querySelector(selector+'[data-item="'+CSS.escape(source.dataset.item)+'"]')
    if(origin)hidden=origin
    const siblings=[...column.querySelectorAll(items)].filter(el=>el!==origin)
    const previous=slot.parentElement===column?slot:origin?.parentElement===column?origin:null
    if(slot.parentElement===column){
      const box=slot.getBoundingClientRect()
      if(y>=box.top && y<=box.bottom)return slot.nextElementSibling?.dataset.item||null
    }
    // In the same list, move past the row under the pointer. In other lists,
    // choose the nearest boundary. Measure layout positions independent of animation.
    const edge=link&&previous?(y>previous.getBoundingClientRect().top?0:1):.5
    const next=siblings.find(el=>{
      const rect=el.getBoundingClientRect()
      const transform=getComputedStyle(el).transform
      const dy=transform==='none'?0:new DOMMatrixReadOnly(transform).m42
      return y<rect.top-dy+rect.height*edge
    })||column.querySelector(link?'.empty':'.new-module')
    if(slot.parentElement!==column || slot.nextElementSibling!==next){
      const affected=[...new Set([slot.parentElement,origin?.parentElement,column].filter(Boolean))]
      const rows=motion?affected.flatMap(col=>[...col.querySelectorAll(items)]).filter(el=>el!==origin):[]
      const tops=rows.map(el=>el.getBoundingClientRect().top)
      if(origin)origin.dataset.dragSource=''
      slot.classList.toggle('displaced',column!==origin?.parentElement||next?.dataset.item!==originalNext)
      column.insertBefore(slot,next)
      rows.forEach((el,i)=>{
        el.getAnimations().filter(a=>a.id==='reorder').forEach(a=>a.cancel())
        const dy=tops[i]-el.getBoundingClientRect().top
        if(dy)el.animate([{transform:'translateY('+dy+'px)'},{transform:'none'}],{id:'reorder',duration:150,easing:'ease-out'})
      })
    }
    return next?.dataset.item||null
  }
  function clear(){
    slot.remove()
    hidden.removeAttribute('data-drag-source')
    highlight(null)
  }
  return {place,clear}
}

function drag(event,kind,item,change,notify,dragged) {
  if (event.button!==0 || !event.isPrimary) return
  event.preventDefault()
  const startX=event.clientX,startY=event.clientY
  const original=snapshot().active
  const source=event.currentTarget.closest('[data-item]')
  if(!source)return
  const rect=source.getBoundingClientRect()
  let ghost,preview
  const parent=event.target.closest('dialog')||document.body
  const inbox=event.target.closest('aside')
  let hoverTimer,hovered='',target=null,before=null,moving=false,scrollFrame,point
  function paint() {
    target?.removeAttribute('data-insert')
    const {clientX:x,clientY:y}=point
    ghost.style.transform='translate3d('+(rect.left+x-startX)+'px,'+(rect.top+y-startY)+'px,0)'
    const node=document.elementFromPoint(x,y)
    const board=['link','group'].includes(kind) && node?.closest('[data-board]')?.dataset.board
    if(board!==hovered){
      clearTimeout(hoverTimer)
      hovered=board
      if(board&&snapshot().active!==board)hoverTimer=setTimeout(()=>{
        preview?.clear()
        switchBoard(board,true)
      },440)
    }
    if(kind==='group'){
      target=node?.closest('.column')||null
      before=preview.place(target,y)
      return
    }
    if(kind==='link'){
      const list=node?.closest('.card-links')
      if(list){
        target=list
        before=preview.place(list,y)
        return
      }
      preview.clear()
    }
    target=node?.closest('[data-drop="'+kind+'"]')||null
    if(!target)return
    const dropRect=target.getBoundingClientRect()
    before=target.dataset.item && y<dropRect.top+dropRect.height/2 ? target.dataset.item : null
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
    if(!moving && Math.hypot(e.clientX-startX,e.clientY-startY)<5)return
    // Leave vertical sorting intact, but reveal covered columns when dragging out.
    if(inbox && e.clientX<startX-32)inbox.dataset.dragOut=''
    if(!moving){
      moving=true
      dragged.current=true
      ghost=dragCopy(source,'ghost')
      ghost.style.width=rect.width+'px'
      ghost.style.height=rect.height+'px'
      if(kind==='group'||kind==='link')preview=sortPreview(source,kind)
      else source.dataset.dragging=''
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
    ghost?.remove()
    preview?.clear()
    source.removeAttribute('data-dragging')
    inbox?.removeAttribute('data-drag-out')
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
  const dragged=useRef(false)
  return <IconButton label={'拖动排序 · '+item.name} className="handle" title={onClick?'点击移动到其他位置，拖动排序':'拖动排序'}
    onPointerDown={e=>{dragged.current=false;drag(e,kind,item,change,notify,dragged)}}
    onClick={e=>{if(!e.detail||!dragged.current)onClick?.()}}><GripIcon/></IconButton>
}
