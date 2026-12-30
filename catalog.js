import { addItem, initialState, uid } from './model.js'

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

// This catalogue is only used by the opt-in picker, never by newWorkspace.
export const catalog = [
  ['新闻资讯','央视网 www.cctv.com','澎湃新闻 www.thepaper.cn','网易新闻 news.163.com','界面新闻 www.jiemian.com','今日头条 www.toutiao.com','凤凰网 www.ifeng.com','环球网 www.huanqiu.com'],
  ['科技','36氪 36kr.com','少数派 sspai.com','IT之家 www.ithome.com','虎嗅 www.huxiu.com','雷峰网 www.leiphone.com','爱范儿 www.ifanr.com','品玩 www.pingwest.com'],
  ['财经','雪球 xueqiu.com','东方财富网 www.eastmoney.com','财新网 www.caixin.com','同花顺财经 www.10jqka.com.cn','金十数据 www.jin10.com','钛媒体 www.tmtpost.com'],
  ['汽车','汽车之家 www.autohome.com.cn','易车 www.yiche.com','懂车帝 www.dongchedi.com','太平洋汽车 www.pcauto.com.cn','爱卡汽车 www.xcar.com.cn'],
  ['热门榜单','今日热榜 tophub.today','微博热搜 s.weibo.com/top/summary','百度热搜 top.baidu.com','知乎热榜 www.zhihu.com/hot','哔哩哔哩热门 www.bilibili.com/v/popular/all'],
  ['内容社区','微博 weibo.com','豆瓣 www.douban.com','小红书 www.xiaohongshu.com','知乎 www.zhihu.com','百度贴吧 tieba.baidu.com','快手 www.kuaishou.com','抖音 www.douyin.com'],
  ['购物消费','淘宝 www.taobao.com','京东 www.jd.com','天猫 www.tmall.com','唯品会 www.vip.com','当当 www.dangdang.com','什么值得买 www.smzdm.com'],
  ['体育赛事','虎扑 www.hupu.com','直播吧 www.zhibo8.com','懂球帝 www.dongqiudi.com','NBA china.nba.cn'],
  ['游戏','机核 www.gcores.com','TapTap www.taptap.cn','游民星空 www.gamersky.com','Steam store.steampowered.com'],
  ['文学阅读','微信读书 weread.qq.com','豆瓣阅读 read.douban.com','起点中文网 www.qidian.com','番茄小说 fanqienovel.com'],
  ['文档笔记','语雀 www.yuque.com','石墨文档 shimo.im','我来 www.wolai.com','WPS www.wps.cn','有道云笔记 note.youdao.com','腾讯文档 docs.qq.com'],
  ['音乐电台','网易云音乐 music.163.com','QQ音乐 y.qq.com','酷狗音乐 www.kugou.com','酷我音乐 www.kuwo.cn','喜马拉雅 www.ximalaya.com'],
  ['视频','哔哩哔哩 www.bilibili.com','腾讯视频 v.qq.com','优酷 www.youku.com','爱奇艺 www.iqiyi.com','芒果TV www.mgtv.com','西瓜视频 www.ixigua.com'],
  ['直播','虎牙 www.huya.com','斗鱼 www.douyu.com','哔哩哔哩直播 live.bilibili.com','YY www.yy.com'],
  ['动漫','腾讯动漫 ac.qq.com','快看漫画 www.kuaikanmanhua.com','哔哩哔哩漫画 manga.bilibili.com'],
  ['学习','网易公开课 open.163.com','中国大学MOOC www.icourse163.org','慕课网 www.imooc.com','得到 www.dedao.cn','极客时间 time.geekbang.org'],
  ['资源素材','花瓣网 huaban.com','Unsplash unsplash.com','Pixabay pixabay.com','Iconfont www.iconfont.cn','耳聆网 www.ear0.com'],
  ['旅行出游','中国铁路12306 www.12306.cn','携程旅行 www.ctrip.com','飞猪 www.fliggy.com','去哪儿 www.qunar.com','马蜂窝 www.mafengwo.cn','途牛 www.tuniu.com'],
  ['本地服务','大众点评 www.dianping.com','58同城 www.58.com','大麦网 www.damai.cn','猫眼电影 www.maoyan.com','秀动网 www.showstart.com'],
  ['求职招聘','BOSS直聘 www.zhipin.com','拉勾 www.lagou.com','猎聘 www.liepin.com','智联招聘 www.zhaopin.com','前程无忧 www.51job.com'],
  ['生活助手','快递100 www.kuaidi100.com','下厨房 www.xiachufang.com','中国天气 www.weather.com.cn','百度地图 map.baidu.com','高德地图 www.amap.com'],
  ['实用工具','帮小忙 tool.browser.qq.com','秀米 xiumi.us','创客贴 www.chuangkit.com','麦客表单 www.mikecrm.com','草料二维码 cli.im'],
  ['开发','GitHub github.com','MDN developer.mozilla.org','npm www.npmjs.com','Cloudflare dash.cloudflare.com','StackOverflow stackoverflow.com'],
  ['设计','Figma www.figma.com','站酷 www.zcool.com.cn','Behance www.behance.net','Dribbble dribbble.com'],
  ['运营','新榜 www.newrank.cn','运营派 www.yunyingpai.com','鸟哥笔记 www.niaogebiji.com','青瓜传媒 www.opp2.com'],
  ['广告营销','梅花网 www.meihua.info','数英网 www.digitaling.com','新片场 www.xinpianchang.com','TOPYS www.topys.cn']
].map(([name,...entries])=>({name,links:entries.map(text=>{
  const [name,path]=text.split(' ')
  return {name,url:'https://'+path}
})}))

export function appendSelected(board,selection){
  const weights=board.columns.map(col=>col.reduce((n,g)=>n+g.links.length+1,0))
  for(const g of catalog){
    const links=g.links.filter(item=>selection.has(item.url))
      .map(item=>({id:uid(),name:item.name,url:new URL(item.url).href,note:''}))
    if(!links.length)continue
    const i=weights.indexOf(Math.min(...weights))
    board.columns[i].push({id:uid(),name:g.name,links})
    weights[i]+=links.length+1
  }
}
