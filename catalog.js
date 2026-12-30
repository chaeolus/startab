import { addItem, initialState } from './model.js'

export const engines = [
  ['Bing','https://cn.bing.com/search?q=%s'],
  ['百度','https://www.baidu.com/s?wd=%s'],
  ['Google','https://www.google.com/search?q=%s'],
  ['抖音','https://www.douyin.com/search/%s'],
  ['Bilibili','https://search.bilibili.com/all?keyword=%s'],
  ['知乎','https://www.zhihu.com/search?type=content&q=%s'],
  ['豆瓣','https://www.douban.com/search?q=%s'],
  ['DuckDuckGo','https://duckduckgo.com/?q=%s']
].map(([name,url])=>({name,url}))

export const suggestions = [...engines,
  ...[
    ['搜狗','https://www.sogou.com/web?query=%s'],
    ['快手','https://www.kuaishou.com/search/video?searchKey=%s'],
    ['Github','https://github.com/search?q=%s'],
    ['小红书','https://www.xiaohongshu.com/search_result?keyword=%s'],
    ['Wikipedia','https://zh.wikipedia.org/wiki/Special:Search?search=%s'],
    ['网易云音乐','https://music.163.com/#/search/m/?s=%s'],
    ['QQ音乐','https://y.qq.com/n/ryqq/search?w=%s'],
    ['优酷','https://so.youku.com/search_video/q_%s'],
    ['爱奇艺','https://so.iqiyi.com/so/q_%s'],
    ['腾讯视频','https://v.qq.com/x/search/?q=%s']
  ].map(([name,url])=>({name,url}))
]

export function addEngines(data){
  for(const e of engines) if(!data.engines.some(x=>x.url===e.url||x.name===e.name))addItem(data,'engines',e)
}
export function newWorkspace(){
  const data=initialState()
  addEngines(data)
  return data
}
