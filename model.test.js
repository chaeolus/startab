import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState, validate, uid, columns, normalize, groups, publicHost, startBoard,
  transfer, removeBoard, findLink, linkList, bookmarkHtml } from './model.js'

test('默认布局有五列，备份往返一致',()=>{
  const d=initialState()
  assert.equal(d.boards[0].columns.length,5)
  assert.equal(d.engines.length,7)
  assert.deepEqual(validate(JSON.parse(JSON.stringify(d))),d)
})
test('移动书签可跨列、跨面板和收集箱',()=>{
  const d=initialState(), b={name:'新面板',id:uid(),columns:columns()}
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
test('原地排序保留对象；无效目标不丢失书签',()=>{
  const list=[{id:'a'},{id:'b'},{id:'c'}]
  transfer(list,list,'a','c')
  assert.equal(transfer(list,list,'a','a'),false)
  assert.equal(transfer(list,list,'b','invalid'),false)
  assert.deepEqual(list.map(x=>x.id),['b','a','c'])
})
test('默认面板和最近面板删除后有可用回退',()=>{
  const d=initialState(), original=d.home
  d.boards.push({id:uid(),name:'工作',columns:columns()})
  d.last=d.boards[1].id
  assert.equal(startBoard(d),original)
  d.prefs.remember=true
  assert.equal(startBoard(d),d.last)
  removeBoard(d,d.last)
  assert.equal(startBoard(d),original)
  assert.throws(()=>removeBoard(d,original))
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
    const d=initialState()
    change(d)
    assert.throws(()=>validate(d))
  }
})
test('网址补齐、过滤本机域名与搜索模板',()=>{
  assert.equal(normalize('example.com'),'https://example.com/')
  assert.equal(normalize('http://localhost:3000'),'http://localhost:3000/')
  assert.equal(normalize('example.org/?q=%s'),'https://example.org/?q=%s')
  for(const u of ['file:///x','javascript:alert(1)','data:,abc','https://name:pass@example.com'])assert.throws(()=>normalize(u))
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
