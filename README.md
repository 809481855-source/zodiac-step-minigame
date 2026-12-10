# 十二生肖 · 十五日竞速

一个原生微信小游戏，同时可双击试玩的 Canvas 2D 游戏：领养生肖、用运动步数训练、在练习赛与每周赛事中竞速。没有实时真人对战。

## 玩法概览

- 领养：按出生年月从 1940 年起的春节历表推算生肖，也可跳过手选；可选原色、樱粉、薄荷、雾蓝、星芋五套配色，换色不影响战力。
- 赛季：北京时间 15 日。每日目标从 8000 步起每日增加 500，第十五日为 15000 步，首次达标得 2 个训练点。
- 步数：微信运动授权后同步当天累计步数；模拟模式下前台每秒一步、切后台暂停，不补离线步数。
- 成长：训练点分配到耐力、速度、力量、气性与运气；智慧只由运动定制计划产出、自动加点。另有广告奖励、点心、皮肤图鉴与七日签到。
- 比赛：标准跨栏赛固定 12 个生肖、12 条等宽直道，默认赛程约 60 秒。比赛快照锁定配色、属性、技能与随机种子，结果可确定性复现。
- 战报：赛后保留赛时快照与分段，可复看整场；旧快照按当时规则回放。
- 赛事：本地练习赛完全离线；每周赛事大厅需要自建独立赛事服务。
- 试玩版不读取微信运动，模拟记录、训练、角色与本地练习赛分别保存在本机。

## 目录结构

```text
game.js                 微信小游戏入口（不是网页入口）
game.json               小游戏配置
project.config.json     微信开发者工具项目配置、包体排除项
index.html              线上版外壳（构建生成）
web/game.js             线上版脚本（构建生成）
双击试玩.html            单文件离线试玩（构建生成）
src/                    全部游戏源码，按功能平铺
assets/zodiac/          12 个生肖立绘（png，线上另配 webp）
assets/fonts/           界面子集字体
assets/brand/           站点图标与分享图
tools/                  构建、预览、打包、字体子集脚本
tests/                  自动化测试
server/                 可选的微信运动解包与赛事服务
docs/                   架构、模块、资源与构建文档
```

## 快速开始

双击 `双击试玩.html` 即可离线试玩；或用微信开发者工具选择「小游戏 → 导入项目」，指向 `game.js`、`game.json`、`project.config.json` 所在目录，默认使用 `touristappid` 游客配置编译。

需要 Node.js 22+，没有第三方依赖：

```powershell
node tools/build-offline.js          # 重建 双击试玩.html、index.html、web/game.js
node tools/build-offline.js --check  # 校验产物与源码一致
node --test --test-concurrency=1 tests/*.test.js
node tools/preview.js                # 本地预览线上版，可用 PREVIEW_PORT 改端口
```

改动 `src/` 后必须先构建再跑测试，否则产物过期会导致测试失败。当前版本默认进入开发者模式（模拟赛季），上线前的清理清单见构建文档。

## 文档索引

- [docs/architecture.md](docs/architecture.md) — 分层、数据流、存档与赛季结构
- [docs/modules.md](docs/modules.md) — 每个 `src` 模块的职责、导出与依赖方向
- [docs/assets.md](docs/assets.md) — 立绘、字体、品牌图与新增资源接入方式
- [docs/build.md](docs/build.md) — 构建产物、命令、测试、打包与字体子集

## 资源与授权

- 生肖立绘为随包提供的 12 张透明 PNG，按固定 ID 存放于 `assets/zodiac/`；线上版优先使用同名 WebP。原画版权归各自作者，使用前请自行确认授权范围。
- 界面字体为思源柔黑 GenKiGothic（思源黑体的圆角版），采用 SIL OFL 1.1，可免费商用，来源为 GitHub 上的 ButTaiwan/genyog-font 项目；随包文件是 `assets/fonts/GenKiGothic-Subset.ttf`，由 `tools/subset-font.py` 按实际用字生成子集。
- 运动图标由 `src/sports-art.js` 用 Canvas 路径自绘，音乐与音效由 `src/audio.js` 用 WebAudio 实时合成，均不包含第三方素材。
- `src/config.js` 只放可选的公开端点（运动同步、赛事服务、激励视频广告位），不要写入 AppSecret 或任何密钥。
