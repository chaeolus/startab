# startab

个人自托管的五列书签导航。参考 [StarTab](https://startab.cn/) 的操作和布局独立实现，使用 React、Cloudflare Workers 和 SQLite Durable Objects。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/chaeolus/startab)

## 一键部署

1. 点击上方按钮，登录 Cloudflare，按提示连接 GitHub 并创建自己的副本。副本仓库可以取其他名字，避免与模板重名。
2. 在部署表单中填写 `ADMIN_PASSWORD`，使用密码管理器生成并保存独立的 12 至 256 位密码。保持 `ACCOUNTS` 绑定和构建、部署命令的默认值。Wrangler 使用 `new_sqlite_classes` 创建存储，无需手建数据库或填写数据库 ID。
3. 部署成功后，打开控制台给出的站点地址，点「登录同步」。同一站点使用一个个人密码，无需注册。可将此地址设为浏览器首页。

如果表单没有显示密码项，在 Cloudflare 控制台该 Worker 的 Settings → Variables and Secrets 中添加类型为 Secret 的 `ADMIN_PASSWORD` 并重新部署。未设置有效密码时，云端接口关闭，仅本机模式可用。不要把真实密码写入代码、构建变量或示例文件。

部署机制见 [Cloudflare 部署按钮文档](https://developers.cloudflare.com/workers/platform/deploy-buttons/) 和 [Durable Objects 文档](https://developers.cloudflare.com/durable-objects/get-started/)。

## 操作

- **导航面板**　打开右上角菜单中的「面板管理」以增删、重命名和排序。可设默认面板，或记住上次使用的面板。仅有一个面板时自动隐藏标签栏。
- **模块和链接**　将光标移到列底部添加模块，选择目标列。模块标题右侧菜单可添加链接，链接右侧菜单可编辑、复制、移动和删除。网址可省略 https 前缀。登录后在标题栏点击获取按钮，可选择网页标题。
- **拖动**　拖动模块左侧的手柄或链接图标可调整顺序。拖至面板标签停留片刻即可跨面板移动。按 Esc 取消拖动，触屏也可从菜单选择「移动到」。
- **收集箱**　点击右上角收集箱图标，输入网址回车，或展开表单填写标题和备注。链接按日期分组，可以拖到模块中。
- **搜索**　按 `/` 聚焦，用左侧图标切换引擎。支持自定义模板和拖动排序，`%s` 会替换为编码后的关键词。输入关键词也会匹配现有书签，按方向键选择后回车。
- **偏好**　支持系统、浅色和深色主题、页面宽度、打开方式、标题换行、备注显示、双击动作、新链接位置和搜索框自动聚焦。菜单和弹窗跟随当前主题。
- **备份**　「数据导出」可下载浏览器通用 HTML 书签和完整 JSON 备份。恢复只接受本项目的 JSON，确认后会替换当前数据。删除模块或面板前建议先备份。

## 存储和隐私

- 未登录的数据留在当前浏览器的 localStorage。首次登录时，云端为空才可导入本机数据。本机副本仍会保留。之后登录读取云端版本。原站账号和书签不会自动迁移。
- 登录后每次修改自动保存。重新聚焦和页面可见时检查更新，前台每分钟也会检查一次。并发保存会提示选择版本，不自动合并。同步失败时请重试或导出备份，关闭页面会丢失未同步修改。
- 每个部署使用一个 SQLite Durable Object。书签、备注、偏好和引擎保存在同一个版本化快照中，紧凑 JSON 上限为 1.5 MB。服务器可以读取数据，请妥善管理 Cloudflare 权限。代码仓库不保存用户数据。
- 登录会话有效期为 30 天。菜单中修改密码会注销其他设备。忘记密码时，在 Cloudflare 中将 `ADMIN_PASSWORD` 更换为新的随机值并部署，首次访问时将重置登录密码和会话，保留书签。普通更新请保持该密钥不变。
- 网站图标默认通过 Google 获取，仅发送公开格式的主机名。可在「数据导出」中关闭。获取标题时 Worker 会访问输入的 HTTPS 网址，收集箱快速添加时也会尝试获取。登录墙、重定向、非标准端口或目标站限制可能导致获取失败，可手填标题。
- 此项目为单人使用，未接入原站服务。无开放注册、探索发现、公共导航或帮助页面。

## 开发

使用 Node.js 22.13+ 和 npm，在仓库目录中运行下列命令。

```sh
npm ci
cp .dev.vars.example .dev.vars
# 在 .dev.vars 中填写仅供本地测试的 ADMIN_PASSWORD
npm run dev
```

开发命令先构建页面再启动 Wrangler。修改前端后另开终端执行 `npm run build` 并刷新页面。Wrangler 在本地模拟存储，不会修改线上数据。

```sh
npm test
npm run test:integration
npm run build
npx wrangler deploy --dry-run
```

如直接使用命令行部署，运行 `npx wrangler login`、`npm run deploy` 和 `npx wrangler secret put ADMIN_PASSWORD`。最后一步在终端提示时输入部署密码。后续发布使用 `npm run deploy`。保持 Worker 名称、绑定、类名和迁移记录稳定以继续使用已有数据。
