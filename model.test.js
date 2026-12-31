import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState, validate, uid, columns, normalize, groups, publicHost, startBoard,
  transfer, takeInboxLinks, moveInboxLinks, addItem, removeItem, findLink, linkList, bookmarkHtml, preferences } from './model.js'

function populated(){
  const d=initialState()
  addItem(d,'boards',{name:'个人'})
  addItem(d,'engines',{name:'测试',url:'https://example.com/?q=%s'})
  for(const col of [0,1]) d.boards[0].columns[col].push({id:uid(),name:'模块',links:[
    {id:uid(),name:'链接',url:'https://example.com/',note:''}
  ]})
  return d
}
test('清空后的工作区可以不含面板、搜索引擎、书签或偏好',()=>{
  const d=initialState()
  assert.deepEqual(d,{schema:1,boards:[],engines:[],inbox:[],home:null,last:null,engine:null,prefs:{}})
  assert.equal(startBoard(d),null)
  assert.equal(preferences(d).icons,true)
  assert.equal(preferences({prefs:{icons:false}}).icons,false)
  assert.deepEqual(d.prefs,{})
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d)
  for(const key of ['home','last','engine'])assert.throws(()=>validate({...d,[key]:'missing'}))
})
test('从空白创建首项，清空后可以重新添加，已有配置保留',()=>{
  const d=populated()
  assert.equal(d.boards[0].columns.length,5)
  assert.equal(d.home,d.boards[0].id)
  assert.equal(d.engine,d.engines[0].id)
  d.prefs={...preferences(d),theme:'dark',icons:true}
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d)
  removeItem(d,'engines',d.engine)
  removeItem(d,'boards',d.home)
  assert.equal(d.home,null)
  assert.equal(d.engine,null)
  validate(d)
  addItem(d,'boards',{name:'新面板'})
  addItem(d,'engines',{name:'搜索',url:'https://example.org/?q=%s'})
  assert.equal(d.prefs.theme,'dark')
  validate(d)
})
test('移动书签可跨列、跨面板和收集箱',()=>{
  const d=populated(), b={name:'新面板',id:uid(),columns:columns()}
  d.boards.push(b)
  const col=d.boards[0].columns[0],g=col[0]
  transfer(col,b.columns[1],g.id)
  const id=g.links[0].id
  transfer(findLink(d,id),d.inbox,id)
  assert.ok(d.inbox[0].created)
  const target=groups(d)[0]
  transfer(d.inbox,linkList(d,target.id),id,target.links[0].id)
  assert.equal(target.links[0].id,id)
  assert.equal(b.columns[1][0],g)
  validate(d)
})
test('批量移动按显示顺序追加至另一面板的指定模块，保留备注、图标和未选链接',()=>{
  const d=populated()
  addItem(d,'boards',{name:'阅读'})
  const target={id:uid(),name:'收藏',links:[groups(d)[0].links.pop()]}
  d.boards[1].columns[3].push(target)
  const customIcon='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const links=['a','b','c','d'].map(id=>({id,url:'https://example.com/',name:id,note:id,customIcon}))
  d.inbox=links.slice()
  moveInboxLinks(d,['c','a'],target.id)
  assert.deepEqual(d.inbox.map(l=>l.id),['b','d'])
  assert.equal(target.links.length,3)
  assert.deepEqual(target.links.slice(1).map(l=>[l.id,l.note,l.customIcon]),[['c','c',customIcon],['a','a',customIcon]])
  validate(d)
})
test('批量删除仅影响选中项，过期选择、无效目标和重复选择都不产生部分修改',()=>{
  const d=populated()
  d.inbox=['a','b','c'].map(id=>({id,url:'https://example.com/',name:id,note:''}))
  const before=structuredClone(d)
  for(const ids of [[],['a','a'],['c','missing']]){
    assert.throws(()=>takeInboxLinks(d,ids))
    assert.throws(()=>moveInboxLinks(d,ids,groups(d)[0].id))
  }
  for(const dest of ['inbox','missing',undefined])assert.throws(()=>moveInboxLinks(d,['a','b'],dest))
  assert.deepEqual(d,before)
  takeInboxLinks(d,['a','c'])
  assert.deepEqual(d.inbox,[before.inbox[1]])
  assert.deepEqual(d.boards,before.boards)
  validate(d)
})
test('原地排序保留对象；无效目标不丢失书签',()=>{
  const list=[{id:'a'},{id:'b'},{id:'c'}]
  transfer(list,list,'a','c')
  assert.equal(transfer(list,list,'a','a'),false)
  assert.equal(transfer(list,list,'b','invalid'),false)
  assert.deepEqual(list.map(x=>x.id),['b','a','c'])
})
test('默认面板和最近面板删除后有可用回退',()=>{
  const d=populated(), original=d.home
  d.boards.push({id:uid(),name:'工作',columns:columns()})
  d.last=d.boards[1].id
  assert.equal(startBoard(d),original)
  d.prefs.remember=true
  assert.equal(startBoard(d),d.last)
  removeItem(d,'boards',d.last)
  assert.equal(startBoard(d),original)
  removeItem(d,'boards',original)
  assert.equal(startBoard(d),null)
  validate(d)
})
test('导入拒绝重复标识、缺列、非法链接与无效设置',()=>{
  for(const change of [
    d=>d.inbox.push(groups(d)[0].links[0]),
    d=>d.boards[0].columns.pop(),
    d=>d.engines[0].url='javascript:alert(%s)',
    d=>d.prefs.theme='unknown',
    d=>d.home='missing',
    d=>groups(d)[0].links[0].note='a'.repeat(101)
  ]){
    const d=populated()
    change(d)
    assert.throws(()=>validate(d))
  }
})
test('网址补齐、过滤本机域名与搜索模板',()=>{
  assert.equal(normalize('example.com'),'https://example.com/')
  assert.equal(normalize('http://localhost:3000'),'http://localhost:3000/')
  assert.equal(normalize('example.org/?q=%s'),'https://example.org/?q=%s')
  const privateUrl=new URL('https://example.com/')
  privateUrl.username=uid()
  privateUrl.password=uid()
  for(const u of ['file:///x','javascript:alert(1)','data:,abc',privateUrl.href])assert.throws(()=>normalize(u))
  for(const host of ['127.0.0.1','[::1]','localhost','test.local','foo.internal'])assert.equal(publicHost(host),false)
})
test('从 HTML 导出转义标签并保留收集箱和备注',()=>{
  const d=initialState()
  d.inbox.push({id:uid(),name:'<Test>',note:'x & y',url:'https://example.com/'})
  const html=bookmarkHtml(d)
  assert.match(html,/&lt;Test&gt;/)
  assert.match(html,/x &amp; y/)
  assert.match(html,/收集箱/)
})
