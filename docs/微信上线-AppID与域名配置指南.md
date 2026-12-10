# 微信上线：AppID 替换与域名配置操作指南

适用版本：本仓库 `zodiac-step-minigame`（小游戏工程 + 可选微信运动同步服务）。
本指南只做两件事：**把游客 AppID 换成你的正式 AppID**、**把步数同步服务挂到已备案的 HTTPS 域名并在微信后台放行**。

> 安全红线：`AppSecret` 只能出现在服务器环境变量里。不要发到聊天、不要写进 `src/`、不要提交 Git、不要放进任何压缩包。

## 0. 开工前准备好

| 项目 | 在哪拿 | 备注 |
|---|---|---|
| 小游戏 AppID | 公众平台 → 开发管理 → 开发设置 → 开发者 ID | 形如 `wx` + 16 位十六进制，注册时必须选「游戏」类目 |
| AppSecret | 同上，点「重置」后只显示一次 | 只交给服务器 |
| 域名 | 任意云厂商购买并解析 | 必须完成 ICP 备案才能配置 |
| 服务器 | 一台公网 Linux（1 核 1G 即可） | 开放 443，Node.js 18+ |
| 微信开发者工具 | 官方下载 | 用于导入、预览、上传 |
| 你的微信号 | 公众平台 → 成员管理 → 开发者/体验者 | 否则真机预览会提示无权限 |

备案与审核周期不可控，建议顺序：**先备案 → 再部署服务 → 再配域名 → 最后改 AppID 上传**。

## 1. 替换 AppID

### 1.1 改文件

编辑 `project.config.json`，把第 2 行：

```json
"appid": "touristappid",
```

改成：

```json
"appid": "wx你的16位AppID",
```

只改这一处。`game.json`、`game.js` 里没有 AppID 字段，不要去找。

### 1.2 重新导入开发者工具

1. 打开微信开发者工具 → **小游戏** → **导入项目**；
2. 目录选择本仓库根目录（能看到 `game.js`、`game.json`、`project.config.json` 的那一层）；
3. AppID 一栏确认显示你的正式 AppID（不是「游客模式」/`touristappid`）；
4. 如果仍显示旧的，关掉项目重新导入，不要用「测试号」。

### 1.3 真机权限

公众平台 → 成员管理 → 添加开发者（或体验者）→ 用该微信号扫码登录开发者工具，才能「预览 / 真机调试」。

> 游客模式不是「没配置」，而是根本拿不到 `wx.getWeRunData`，所以这一步不能跳过。

## 2. 域名与备案

### 2.1 备案

1. 在云厂商控制台给域名做 **ICP 备案**（个人主体最多 5 个小程序备案）；
2. 备案通过后，**新备案域名需约 24 小时**才能被微信后台接受；
3. 同时给域名申请 HTTPS 证书（云厂商免费证书或 Let's Encrypt 均可）。

### 2.2 微信后台放行域名

公众平台 → **开发管理 → 开发设置 → 服务器域名 → request 合法域名**，添加：

```
https://api.你的域名.com
```

规则（踩坑重点）：

- 只能填 **HTTPS 域名**，不能填 IP、不能带端口（连 `:443` 也不能写）；
- 只能填**域名根**，不要带 `/werun/sync` 路径；
- 域名必须先备案，否则保存会报错；
- 平台对修改次数有限制（通常每月 5 次，以页面提示为准），别反复试；
- `api.weixin.qq.com` **不能**配置为业务域名，所以必须走你自己的服务端（本仓库已经是这个方案）。

### 2.3 配置《用户隐私保护指引》

公众平台 → 设置 → 基本设置 → 服务内容声明 → **用户隐私保护指引**：

- 勾选并声明「**收集你的微信运动步数**」，用途写「用于步数排名与每日目标进度」；
- 保存后等待生效（通常几分钟）。没做这步，真机调用 `wx.getWeRunData` 会被拦截。

## 3. 部署步数服务

### 3.1 上传代码

把整个仓库（至少 `server/`、`src/`、`package.json`）放到服务器，例如 `/srv/zodiac`。
`server/werun.js` 依赖 `src/core.js`、`src/race-motion.js`、`src/new-years.js`、`src/skins.js`，不要只拷 `server/`。

### 3.2 环境变量

新建 `/etc/zodiac/werun.env`（权限 600）：

```bash
WECHAT_APPID=wx你的AppID
WECHAT_APPSECRET=你的AppSecret
SEASON_ID=s1
SEASON_START_BJ=2026-12-15
PORT=8787
```

- `SEASON_START_BJ` 是**北京时间**开赛日，建议填未来日期；
- `SEASON_ID` 只允许字母、数字、`_`、`-`，1–64 位；
- AppID 不符合 `wx` + 16 位格式时，服务启动会直接报配置错误（这是有意校验）。

### 3.3 systemd

`/etc/systemd/system/zodiac-werun.service`：

```ini
[Unit]
Description=Zodiac WeRun service
After=network.target

[Service]
EnvironmentFile=/etc/zodiac/werun.env
ExecStart=/usr/bin/node /srv/zodiac/server/werun.js
Restart=always
User=zodiac

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now zodiac-werun
sudo systemctl status zodiac-werun
```

服务只监听 `127.0.0.1:8787`，不要直接对公网暴露 8787。

### 3.4 Nginx + 证书

```nginx
server {
  listen 443 ssl http2;
  server_name api.你的域名.com;

  ssl_certificate     /etc/letsencrypt/live/api.你的域名.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/api.你的域名.com/privkey.pem;

  client_max_body_size 32k;

  location = /werun/sync {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
  }

  location / { return 404; }
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

### 3.5 服务自检

在任意能上网的机器执行（返回 `400 {"error":"LOGIN"}` 就说明链路通了，这个 400 是正常的参数校验）：

```bash
curl -i -X POST https://api.你的域名.com/werun/sync \
  -H "content-type: application/json" -d "{}"
```

其他结果对照：

| 返回 | 含义 |
|---|---|
| `404 NOT_FOUND` | 路径写错，必须正好是 `/werun/sync` |
| `415 PAYLOAD` | 少了 `content-type: application/json` |
| 502/504 | Nginx 到了，Node 服务没起或端口不对 |
| 证书错误 | 证书域名不匹配或未续期 |

## 4. 客户端填地址并重新构建

编辑 `src/config.js`：

```js
module.exports = {
  stepEndpoint: "https://api.你的域名.com/werun/sync",
  competitionEndpoint: "",
  rewardedAdUnitId: ""
};
```

- `stepEndpoint` 是**完整路径**（含 `/werun/sync`），和后台放行的域名根不是一回事；
- 改完执行：

```powershell
node tools/build-offline.js
node tools/build-offline.js --check
node --test tests/*.test.js
```

`--check` 必须输出 up to date，测试必须全绿，再上传。

上线前还要关掉开发者模式：把 `src/ui.js` 里 `DEV_MODE_DEFAULT` 改为 `false`（或删除开发者模式入口），重新构建后再上传。

## 5. 上传与真机验收

开发者工具 → 上传 → 后台「版本管理」设为体验版 → 手机微信打开体验版，按下面清单验收：

1. 营地 → 微信运动 → 显示「授权并同步」；
2. 首次点击弹出《用户隐私保护指引》同意框（拒绝应提示且不改数据）；
3. 同意后弹 `scope.werun` 授权，允许；
4. 同步成功，显示当日步数，赛季进度更新；
5. 重复同步不会重复加进度（同日取最大累计值）；
6. 关闭网络再同步，提示失败且**原有步数不被覆盖**；
7. 当天未产生微信运动记录时，提示「没有返回今天的累计记录」，属正常；
8. 次日再同步，日期切换正确。

真机验收通过后再「提交审核 → 审核通过 → 全量发布」。

## 6. 常见报错对照

| 现象 | 原因 | 处理 |
|---|---|---|
| `request:fail url not in domain list` | 域名没放行或不匹配 | 后台加 `https://域名`，注意不能带端口/路径 |
| `未授权微信运动` | 用户拒过授权 | 点「授权设置」重新开启 |
| `未同意隐私保护指引` | 隐私指引未声明或用户拒绝 | 后台补声明；真机重新同意 |
| `微信运动服务暂不可用` | AppSecret 错、服务器时钟偏差大、微信接口抖动 | 核对密钥、校准时间 |
| `微信登录凭证无效` | code 过期/重复使用 | 重新同步（每次都会取新 code） |
| `没有返回今天的累计记录` | 用户今天还没产生/同步步数 | 稍后重试，不是故障 |
| `尚未配置 HTTPS 运动服务` | `stepEndpoint` 为空 | 按第 4 节填写并重新构建 |

## 7. 密钥泄露怎么办

1. 公众平台 → 开发设置 → 重置 AppSecret；
2. 服务器更新 `/etc/zodiac/werun.env` 并 `systemctl restart zodiac-werun`；
3. 检查 Git 历史与构建产物里没有出现密钥（本仓库不含密钥，`project.private.config.json` 已在 `.gitignore`）。

## 8. 可选：广告位

「看广告得皮肤/点心」需要小游戏流量主开通后才有广告位：

1. 累计 UV > 500 后，公众平台 → 流量主 → 开通；
2. 创建**激励视频**广告位，复制 `adunit-` 开头的 ID；
3. 填入 `src/config.js` 的 `rewardedAdUnitId`，重新构建上传。

未配置时按钮会显示「广告未配置」，属预期行为。
