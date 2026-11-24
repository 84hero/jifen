# 优+心愿罐

把每一个优+存进心愿罐，攒够了换心愿。

给家里小朋友记积分的小系统：家长记「优+」和奖励分，孩子随时看自己的余额，攒够了用积分换心愿。

一个部署可以跑**多个家庭**：每个家庭有自己的 5 位编码（如 `Ab3Xy`）、自己的家长、孩子、心愿和账本，数据互相隔离。分享链接是 `https://<域名>/jifen/entry?code=Ab3Xy`，旧的 `/jifen/Ab3Xy` 会 302 兼容跳转。

移动端优先，可以「添加到主屏幕」。数据全部存在自己的 SQLite，不上云。

---

## 功能

**家长端**（手机号 + 密码登录，密码至少 6 位，可自行修改）

- 从家庭链接进入 → 输手机号 + 密码；忘记密码可用建家庭时设的「安全问题」找回 owner 密码
- owner 可在「设置 → 家长账号」新增家长、按手机号重置密码、移除家长
- 一屏看到所有孩子的余额、本周获得、优+ 数量
- 点「记一笔」→ 选奖励项 → 选数量 → 提交；扣分必须填原因，误操作可撤销
- 奖励项管理：自定义名称、表情和分值，支持预设批量添加
- 家长中心默认静音，不朗读错误提示
- 家庭分享：设置页可复制分享链接
- 心愿管理：定价、上下架、库存；兑换后确认领取或退回积分
- 成员管理：新增 / 编辑孩子，登记生日
- 数据：每日自动备份（保留 7 份）、owner 一键导出 JSON

**孩子端**（从家庭链接点自己头像进入）

- 全屏 App 式布局，顶部头像栏固定、底部 Tab、适配刘海屏安全区
- 左上角头像切换小朋友
- 大字号余额 + 优+ 徽章 + 本周新增
- 积分明细（按日期分组，可筛选获得 / 花费）
- 激励清单：点卡片朗读「项目名 + 奖励分数」
- 心愿屋：输入 4 位支付密码兑换，积分当场扣除
- **声音只在这里**：儿童中心正常页面 + 家长开启语音设置时才朗读；入口、家庭选择、家长登录、家长中心全部静音
- 我的：累计统计、兑换记录、修改支付密码、切换身份

**权限**

- 所有查询按 `family_id` 作用域隔离
- 加分、扣分、审批、管理接口校验家长会话；新增家长 / 重置家长密码 / 改找回问题只允许 owner
- 积分单位名称和图标只允许 owner 查看和修改，其他家长只看到统一显示结果
- 孩子端只能读自己家庭的数据

---

## 架构

前后端完全分离，线上由同一域名的 openresty 分流：

```
Cloudflare -> cloudflared -> gw-openresty
                              ├─ /jifen/*      -> webroot/jifen（Next export 静态文件）
                              └─ /jifen/api/*  -> fp-jifen-api:8080（Go JSON API）
                                                        └─ /app/data/family.db
```

- 前端：Next.js 15 `output: 'export'`，构建产物是 `out/`，**没有 SSR**
- 静态站：直接发布到 openresty 的统一 webroot，由 openresty 读本地文件，不再单独跑 Nginx 容器
- 后端：`server-go/`，Go 1.24 + `modernc.org/sqlite`，单二进制
- 数据库只有一个写者：Go API。不要再同时启动旧 Node 容器
- API 容器不映射宿主机端口，只加入外部网络 `pwsg-gateway_gw-net`

openresty 的 webroot 映射：

```
宿主 /opt/pwsg-gateway/www  ->  容器 /usr/local/openresty/nginx/html
```

每个静态项目放一个子目录，例如 `/jifen`、`/tools`、`/docs`，发布时只更新对应子目录。

---

## 本地开发

先起 Go API（根路径模式）：

```powershell
cd F:\code\student\server-go
$env:BASE_PATH=''
$env:DB_PATH='F:\code\student\data\family.db'
$env:PORT='8080'
$env:SESSION_SECRET='family-points-local-secret'
go run .
```

再起前端（不设 basePath，API 请求会走 `/api/*`）：

```powershell
cd F:\code\student
$env:NEXT_PUBLIC_BASE_PATH=''
npm install
npm run dev          # http://localhost:3000
```

首次打开进入初始化向导：家庭名、owner 称呼 + 手机号 + 密码、找回问题、孩子（名字 + 生日）。

生产构建：

```powershell
$env:NEXT_PUBLIC_BASE_PATH='/jifen'
$env:NEXT_PUBLIC_APP_VERSION='20261154.007'
npm run build        # 生成 out/，不需要 npm start
```

---

## 部署

### Go API

```powershell
cd F:\code\student
Copy-Item .env.example .env      # 首次：把 SESSION_SECRET 换成随机 32 字节串
docker compose build api
docker compose up -d api
```

- `fp-jifen-api`：Go API，内部 8080，不映射宿主机端口
- 数据卷：宿主 `./data` ↔ 容器 `/app/data`（SQLite 主库和每日备份都在这里）
- `SESSION_SECRET` 只放在 `.env`；换掉会让所有已登录设备重新登录
- 数据目录权限：目录 `700`、文件 `600`、属主 `1000:1000`；权限丢失会 `SQLITE_CANTOPEN`

### 静态前端

静态站不再构建容器，直接把 `out/` 发布到 openresty webroot：

```powershell
cd F:\code\student
$env:NEXT_PUBLIC_BASE_PATH='/jifen'
$env:NEXT_PUBLIC_APP_VERSION='20261154.007'
npm run build
tar -czf jifen-out.tar.gz -C out .
scp jifen-out.tar.gz root@<server>:/tmp/
```

服务器上原子替换 `/jifen` 子目录：

```bash
WEBROOT=/opt/pwsg-gateway/www
rm -rf "$WEBROOT/.jifen-new"
mkdir -p "$WEBROOT/.jifen-new"
tar -xzf /tmp/jifen-out.tar.gz -C "$WEBROOT/.jifen-new"
chmod -R a+rX "$WEBROOT/.jifen-new"
rm -rf "$WEBROOT/.jifen-old"
[ -d "$WEBROOT/jifen" ] && mv "$WEBROOT/jifen" "$WEBROOT/.jifen-old"
mv "$WEBROOT/.jifen-new" "$WEBROOT/jifen"
rm -rf "$WEBROOT/.jifen-old"
docker exec gw-openresty nginx -t
docker exec gw-openresty nginx -s reload
```

新增其他静态项目时，按同样方式放到 `$WEBROOT/<项目名>/`，不需要新容器。

网关侧配置在 `deploy/gateway-nginx.conf`，核心分流：

```nginx
location /jifen/api/ {
    proxy_pass http://$jifen_api;   # fp-jifen-api:8080，路径原样透传
}
location /jifen/ {
    try_files $uri $uri/index.html $uri.html =404;
}
```

旧家庭链接兼容：

```nginx
location ~ ^/jifen/(?!(?:_next|entry|login|reset|setup)(?:/|$))([A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9][A-Za-z0-9])(?:/)?$ {
    return 302 /jifen/entry?code=$1;
}
```

改网关后：`docker exec gw-openresty nginx -t` → `nginx -s reload`。

常用运维：

```powershell
docker logs -f fp-jifen-api
docker compose up -d --build api   # 改 Go 代码后重建
docker ps -a --filter name=fp-jifen  # 应只剩 fp-jifen-api
```

---

## 版本号与缓存

版本号来源：`lib/version.ts` 的 `APP_VERSION`（构建期可用 `NEXT_PUBLIC_APP_VERSION` 覆盖）。当前 `20261154.007`。

- 页面只在家长中心「设置 → 关于」显示版本
- `GET /jifen/api/version` 返回 `{ version, label, basePath, assetPrefix }`
- 静态资源使用 Next 自带文件名 hash，`_next/static/*` 长缓存 1 年；HTML 每次 `no-cache`
- 不再使用 `/_v/<版本>/` 资源前缀，也不再需要 rewrite
- PWA manifest 是通用静态文件，`start_url=/jifen/`；安装后由入口页按登录角色跳转
- 首屏 CSS 内联，PWA 启动图在 `public/splash/`

发版流程：改 `lib/version.ts` → 重新 `npm run build` → 发布 `out/` 到 webroot。Go API 版本在 `server-go/http.go` / compose 的 `APP_VERSION`，改后重建 `api`。

---

## 手机 / iPad 怎么用

1. 手机、iPad 和电脑连同一个 WiFi
2. 电脑上同时运行 Go API（8080）和前端（3000）
3. 在 Safari / Chrome 打开电脑的局域网地址

**添加到桌面**

- iPad / iPhone（Safari）：分享按钮 → 「添加到主屏幕」
- Android（Chrome）：右上角菜单 → 「添加到主屏幕」/「安装应用」

添加后全屏打开、没有地址栏，图标是星星。

---

## 数据

- 主库：`data/family.db`（SQLite，WAL 模式）
- 所有表主键是 UUID；成员 / 心愿 / 流水之间用 UUID 关联
- 自动备份：`data/backups/`，每天首次启动备份一次，最多保留 7 份
- 手动备份：家长端「设置 → 立即备份」
- 导出：owner 在「设置 → 导出 JSON」（不含密码）
- 迁移：把 `data/` 整个目录拷走即可，**先停 Go API 再拷贝**

---

## 目录结构

```
app/
  page.tsx             入口：输入 5 位家庭编码
  entry/               家庭入口：?code=家庭编码，孩子头像 + 家长登录
  setup/               初始化向导
  login/               家长登录（手机号 + 密码，?code=家庭编码）
  reset/               找回 owner 密码
  kid/                 孩子端：首页 / 记录 / 心愿 / 激励 / 我的
  parent/              家长端：首页 / 记录 / 心愿 / 设置
  manifest.ts          通用 PWA manifest
components/            客户端交互组件
lib/                   前端类型、路径、音效、PWA 工具
server-go/             Go API：路由、SQLite、鉴权、积分 / 心愿 / 成员 / 家长
deploy/                网关 Nginx 配置
docker-compose.yml     仅 Go API 容器
out/                   静态构建产物，发布到 openresty webroot
scripts/               PWA 图标 / 启动图 / 本地启动脚本
docs/PRD.md            需求文档
```

---

## 技术栈

- Next.js 15（App Router，静态导出）+ TypeScript + React 19
- Tailwind CSS v4
- Go 1.24 + `modernc.org/sqlite` + `golang.org/x/crypto/scrypt`
- 自签 HMAC Cookie 会话（带 `familyId` / `sv` 版本），密码 / 安全问题 / 支付密码用 scrypt 哈希
- PWA manifest + standalone 全屏 + apple-touch-icon
- 音效与语音：Web Audio 合成 + 浏览器 zh-CN TTS，无音频文件依赖

---

## 说明

- 优+ 固定 1 个 = 1 分，记录时选数量，同时累计「优+ 总数」
- 余额永远等于流水求和，不存在单独余额字段
- 兑换采用「先扣分 → 家长确认领取」；退回时原路加回并恢复库存
