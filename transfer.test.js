import test from 'node:test'
import assert from 'node:assert/strict'
import { initialState, validate, removeItem, groups, exportText } from './model.js'
import { addEngines, newWorkspace, appendSelected, suggestions, catalog } from './catalog.js'
import { parseFile, stats, combine } from './imports.js'

function example(){
  return {dashboard:[
    {title:'A',modules:[[],[{title:'新闻',data:[{title:'新闻1',url:'https://example.org/',remark:'备注'}, {title:'测试',url:'example.net'}]}],[],[],[{title:'空模块',data:[]}]]},
    {title:'B',modules:[[{title:'书签',data:[{url:'https://example.com/',remark:null}]}]]}
  ],collect:[{url:'https://example.org/1',title:'稍后阅读',remark:null,createAt:'2026-01-01T00:00:00Z'}]}
}
test('初始仅提供原站七个引擎和 DuckDuckGo，删除后不重新创建',()=>{
  const d=newWorkspace()
  assert.deepEqual(stats(d),[0,0,0,0])
  assert.deepEqual(d.engines.map(x=>x.name),['Bing','百度','Google','抖音','Bilibili','知乎','豆瓣','DuckDuckGo'])
  assert.equal(d.engine,d.engines[0].id)
  for(const e of suggestions)validate({...d,engines:[{...e,id:'test'}],engine:'test'})
  for(const e of [...d.engines])removeItem(d,'engines',e.id)
  assert.deepEqual(validate(d),initialState())
  addEngines(d);addEngines(d)
  assert.equal(d.engines.length,8)
})
test('只导入主动勾选的模块和链接，链接可独立编辑',()=>{
  const b={columns:[[],[],[],[],[]]}
  appendSelected(b,new Set())
  assert.equal(b.columns.flat().length,0)
  appendSelected(b,new Set([catalog[1].links[0].url]))
  assert.equal(b.columns.flat().length,1)
  assert.equal(b.columns[0][0].links.length,1)
  const d=newWorkspace()
  appendSelected(b,new Set(catalog.flatMap(g=>g.links.map(l=>l.url))))
  d.boards=[{id:'one',name:'A',...b}];d.home=d.last='one'
  validate(d)
})
test('原站 JSON 保持面板、列、模块顺序、备注和收集时间',()=>{
  const raw=example(),parsed=parseFile('\ufeff'+JSON.stringify(raw))
  assert.deepEqual(stats(parsed.data),[2,3,3,1])
  const d=combine(newWorkspace(),parsed)
  assert.equal(d.boards[0].columns[1][0].links[0].note,'备注')
  assert.equal(d.boards[0].columns[4][0].name,'空模块')
  assert.equal(d.boards[1].columns[0][0].links[0].name,'example.com')
  assert.equal(d.inbox[0].created,Date.parse(raw.collect[0].createAt))
  assert.equal(d.inbox[0].note,'')
  assert.equal(d.engines.length,8)
})
test('追加、重复导入、覆盖互不污染，外部导入不改偏好和引擎',()=>{
  const file=parseFile(JSON.stringify(example()))
  const base=combine(newWorkspace(),file)
  base.prefs.theme='dark'
  const more=combine(base,file)
  assert.deepEqual(stats(more),[4,6,6,2])
  assert.equal(more.home,base.home)
  assert.notEqual(more.boards[0].id,more.boards[2].id)
  const restored=combine(more,file,true)
  assert.deepEqual(stats(restored),[2,3,3,1])
  assert.equal(restored.prefs.theme,'dark')
  assert.equal(restored.engines.length,8)
  assert.deepEqual(stats(base),[2,3,3,1])
})
test('含图标的本站 JSON 可以无损恢复，HTML 导出包含备注和图标地址',()=>{
  const d=combine(newWorkspace(),parseFile(JSON.stringify(example())))
  const file=parseFile(exportText(d,false,true))
  assert.deepEqual(combine(initialState(),file,true),d)
  assert.equal(combine(d,file).engines.length,8)
  assert.match(exportText(d,true,true),/ICON_URI=/)
  assert.match(exportText(d,true,false),/<DD>备注/)
  assert.ok(!exportText(d,false,false).includes('favicons'))
})
test('无效内容给出跳过统计，未知结构和危险地址不进入工作区',()=>{
  const raw=example()
  raw.collect.push({url:'javascript:alert(1)'},null,{url:'file:///x'})
  raw.dashboard[0].modules[1][0].data[0].remark='a'.repeat(102)
  const {skipped,shortened,data}=parseFile(JSON.stringify(raw))
  assert.equal(skipped,3);assert.equal(shortened,1)
  assert.equal(groups(data)[0].links[0].note.length,100)
  for(const s of ['{}','[]','bad','null','{"dashboard":[{"modules":[null]}]}'])assert.throws(()=>parseFile(s))
})
