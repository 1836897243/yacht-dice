# 快艇骰子 · Yacht Dice

直接游玩用 dist/index.html，所有游戏依赖已内嵌。根目录 index.html 是开发入口。优先使用 WebGL 2；不可用时自动切换到 Canvas 兼容渲染，保留物理模拟。浏览器必须启用 JavaScript。手机建议使用 HTTPS 网站打开，系统文件预览可能不支持脚本。

单人可离线玩。按住摇盅、松手揭盅，也可轻点快速投掷。点击骰子或手机下方按钮切换保留，点计分项结束回合。每人 12 回合。

联机时请使用相同版本。点好友联机，输入昵称，创建六位房号或加入。2 至 4 人均可开局。客人准备后由房主开始。房主页面须保持在线并在前台，房主退出会结束对局。客人掉线后可在同一标签页用原房号尝试重连。只与信任的好友分享房号。WebRTC 直连可能暴露网络地址，默认依赖公共 PeerJS 信令和 Google、Cloudflare STUN，无 TURN，严格 NAT 或网络限制可能导致连接失败。此版本未验证公网联机。

## 开发

在 Node.js 22.12 以上环境执行 npm ci，随后 npm run dev。运行 npm test 检查计分，npm run build 生成 dist/index.html。可在构建前设置 VITE_SIGNAL_URL 为自建 PeerServer 的 HTTPS 地址。生产部署只需上传 dist/index.html。

移动端触控冒烟测试需 /usr/bin/chromium。先执行 npm run build，再运行 npx vite preview --host 127.0.0.1 --port 4217，另开终端执行 node mobile.mjs。

## 摇一摇

在手机浏览器里通过 HTTPS 打开，点剩余次数旁的「摇一摇 · 关」并允许访问运动传感器。握稳手机轻轻往返摇动，停下约 0.44 秒后停止施力，待骰子停稳揭盅。只在自己的回合且摇盅按钮可见时响应。运动数据仅在本机处理。若本地文件、预览器或浏览器不提供传感器数据，仍可使用按钮。模拟传感器测试运行 node motion-test.mjs。

## 联机设置

进入「好友联机 → 高级设置」。各下拉菜单可分别搜索内置选项，不会从互联网抓取未知服务器。默认使用 PeerJS Cloud 以及 Google、Cloudflare STUN。自建 PeerServer 时请填写 HTTPS 地址（含服务路径），所有玩家使用相同信令地址。邀请链接不含自定义网络设置。STUN 支持多选，自定义地址每行一条。房间内会显示与本机相连的玩家使用直连还是中继。可选 TURN 使用自有服务商的临时账号，不要输入管理密钥。TURN 地址与凭据仅当前页面有效，其他地址保存在本地存储（如可用）。恢复默认后需保存。

检测连接会建立一个临时信令连接，并分别使用各 ICE 地址收集候选地址。未检测到地址可能与网络策略、NAT 或浏览器限制有关，测试无法证明两台设备能否互联。公共服务不保证可用性。
参考 https://peerjs.com/docs/ 和 https://developers.cloudflare.com/realtime/turn/

多人对局中，在计分表上左右滑动或点标题两侧箭头可循环查看各玩家分数。只有轮到自己时才能在自己的表上记分。换回合自动显示当前玩家。

## 项目结构与部署

- main.js 管理回合、界面和房间。房主负责物理模拟、校验操作和同步分数。
- rules.js 负责五骰计分。table.js 管理物理和 WebGL，canvas.js 用于兼容渲染。
- motion.js 处理传感器。network.js 负责网络配置和检测，routes.js 识别实际连接方式。
- 退出未开局的房间会恢复单人进度。多人开局后单人进度清空。

GitHub Pages 使用 main 分支的 /docs。更新时执行 npm run pages，提交源码及 docs/index.html。不要将私密凭据写入源码或构建环境中的 VITE 变量。

启动预览服务后可分别运行 node network-test.mjs、node motion-test.mjs、node render-test.mjs 和 NO_GL=1 node mobile.mjs。计分表手势测试依赖开发服务器，运行 npm run dev -- --host 127.0.0.1 --port 4355 后执行 node swipe-test.mjs。

同一开发服务器下执行 node room-test.mjs，使用 BroadcastChannel 模拟双人连接，验证房间退出、准备、投掷、计分和轮次同步。该测试不检查公网穿透。
