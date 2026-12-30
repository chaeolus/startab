# StarTab

个人自托管的五列书签导航。参考 [StarTab](https://startab.cn/) 的操作和布局独立实现，使用 React、Cloudflare Workers 和 SQLite Durable Objects。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/chaeolus/startab)

## 一键部署

1. 点击上方按钮，登录 Cloudflare，按提示连接 GitHub 并创建自己的副本。副本仓库可以取其他名字，避免与模板重名。
2. 在部署页面设置两个 Worker Secret。用 `ADMIN_USERNAME` 设置登录用户名（1 至 64 个字符，区分大小写），用 `ADMIN_PASSWORD` 设置独立密码（12 至 256 位）。两者都由你指定，与 Cloudflare 账号无关。保留 `ACCOUNTS` 绑定和构建、部署命令。Wrangler 使用 `new_sqlite_classes` 创建存储，无需手建数据库或填写数据库 ID。
3. 打开部署成功后的站点地址，输入刚设置的用户名和密码登录。新实例没有预设面板、模块、书签或收集箱条目。点「添加面板」开始，也可以点「导入书签」读取已有文件。默认搜索引擎列表可以自由修改、排序或清空。

**升级已有部署**　请先在 Cloudflare 控制台该 Worker 的 Settings → Variables and Secrets 中补充 `ADMIN_USERNAME`，保留原有的 `ADMIN_PASSWORD` 并重新部署。若部署表单未显示这两项，可在这里以 Secret 类型添加。缺少任一项时无法登录。改用户名会使现有会话失效，保留书签和已修改的密码。不要把真实账号或密码写入代码、构建变量或示例文件。

部署机制见 [Cloudflare 部署按钮文档](https://developers.cloudflare.com/workers/platform/deploy-buttons/) 和 [Durable Objects 文档](https://developers.cloudflare.com/durable-objects/get-started/)。

## 操作

- **导航面板**　打开右上角菜单中的「面板管理」以增删、重命名和排序。可设默认面板，或记住上次使用的面板。仅有一个面板时自动隐藏标签栏。
- **模块和链接**　空白面板点击「创建新模块」并选择目标列。已有模块时，将光标移到列底部添加模块。模块标题右侧菜单可添加链接，链接右侧菜单可编辑、复制、移动和删除。网址可省略 https 前缀。输入地址并聚焦空白标题栏时自动获取网页标题，也可以点标题栏的更多按钮手动获取。
- **拖动**　拖动模块左侧的手柄或链接图标可调整顺序。拖至面板标签停留片刻即可跨面板移动。按 Esc 取消拖动，触屏也可从菜单选择「移动到」。
- **收集箱**　点击右上角收集箱图标，打开悬浮侧栏。输入网址回车，或展开表单填写标题和备注。向左拖出链接时侧栏会暂时隐藏，方便放到任意模块。蓝点表示收集箱里还有链接，全部移入模块后会消失。
- **搜索**　新用户默认可选 Bing、百度、Google、抖音、Bilibili、知乎、豆瓣和 DuckDuckGo。老用户可以在「搜索引擎」中补全默认列表。点击引擎名称旁边的更多按钮可选用其他常用模板。支持自定义模板和拖动排序，`%s` 会替换为编码后的关键词。按 `/` 聚焦，用方向键选择结果后回车。清空引擎后只搜索自己的书签。
- **偏好**　支持系统、浅色和深色主题、页面宽度、打开方式、标题换行、备注显示、双击动作、新链接位置和搜索框自动聚焦。菜单和弹窗跟随当前主题。
- **导出**　选择浏览器 HTML 书签或本站完整 JSON，可附带公开域名的图标地址。已同步数据的导出记录保存在当前 Worker 的 SQLite Durable Object 中，登录后可重新下载，24 小时后自动清理。没有每日次数限制。未同步的内容仅下载到本机。
- **导入**　选择或拖入原站 StarTab JSON、本站 JSON 或浏览器 HTML 文件。先核对数量和跳过提示，确认后才会同步。「追加导入」保留现有面板和偏好，重复导入可能产生重复内容。「覆盖恢复」会替换面板和收集箱，本站 JSON 还会替换偏好和引擎，请先备份。原站 JSON 保留面板、五列模块、链接、备注和收集箱。HTML 按文件夹组织，无法保存原始列位置。仅导入 HTTP 和 HTTPS 地址，不会导入登录凭据。

## 存储和隐私

- 未登录只显示登录页，退出后其他标签页也会返回登录页。已有云端数据不会被清空。旧版本的本机数据保留在原浏览器，不自动读取或导入。若要迁移，请在升级前导出 JSON 并在登录后恢复。
- 登录后每次修改自动保存。重新聚焦和页面可见时检查更新，前台每分钟也会检查一次。并发保存会提示选择版本，不自动合并。同步失败时请重试或导出备份，关闭页面会丢失未同步修改。
- 每个部署使用一个 SQLite Durable Object。书签、备注、偏好和引擎保存在同一个版本化快照中，紧凑 JSON 上限为 1.5 MB。服务器可以读取数据，请妥善管理 Cloudflare 权限。代码仓库不保存用户数据。
- 登录会话有效期为 30 天。菜单中修改密码会注销其他设备。忘记密码时，在 Cloudflare 中将 `ADMIN_PASSWORD` 更换为新的随机值并部署，首次访问时将重置登录密码和会话，保留书签。普通更新请保持该密钥不变。
- 书签、收集箱和搜索引擎优先加载网站自己的 favicon。浏览器先请求 HTTPS 根目录图标，失败时 Worker 读取首页声明，最多跟随两次同站 HTTPS 跳转。自定义 HTTPS 端口只由浏览器直连原地址。IP 地址、localhost、常见内网后缀和自定义 HTTP 端口不参与自动查询。
- 网站图标不可用时，默认由 Worker 依次向 Google 和 DuckDuckGo 查询公开域名，不发送书签路径、参数、备注或登录信息。可在「偏好设置」关闭「图标加载失败时尝试 Google 和 DuckDuckGo」。旧版已明确关闭的设置会保留。使用公开域名指向内网服务时，如不希望域名被查询，请关闭此选项。
- 内网、登录后才可见或没有公开图标的书签，可在「编辑链接」点「选择本地图标」。浏览器将图片缩为 32 × 32 的 PNG，提交后缩略图随书签同步，占用书签存储空间。点「恢复自动」可移除自选图标。备份时勾选「包含网站图标地址和自选图标」并使用 JSON 格式可完整恢复。
- 获取标题时 Worker 会访问输入的 HTTPS 网址，收集箱快速添加时也会尝试获取。登录墙、重定向、非标准端口或目标站限制可能导致获取失败，可手填标题。
- 此项目为单人使用，未接入原站服务。无开放注册、探索发现、公共导航或帮助页面。

## 开发

使用 Node.js 22.13+ 和 npm，在仓库目录中运行下列命令。

```sh
npm ci
cp .dev.vars.example .dev.vars
# 在 .dev.vars 中填写仅供本地测试的 ADMIN_USERNAME 和 ADMIN_PASSWORD
npm run dev
```

开发命令先构建页面再启动 Wrangler。修改前端后另开终端执行 `npm run build` 并刷新页面。Wrangler 在本地模拟存储，不会修改线上数据。

```sh
npm test
npm run test:integration
npm run build
npx wrangler deploy --dry-run
```

如直接使用命令行部署，依次运行 `npx wrangler login`、`npm run deploy`、`npx wrangler secret put ADMIN_USERNAME` 和 `npx wrangler secret put ADMIN_PASSWORD`，按终端提示输入各自的值。后续发布使用 `npm run deploy`。保持 Worker 名称、绑定、类名和迁移记录稳定以继续使用已有数据。
