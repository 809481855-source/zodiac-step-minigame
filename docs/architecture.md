# 架构说明

一套 Canvas 2D 源码，三种运行形态：

| 运行形态 | 入口 | 资源 |
| --- | --- | --- |
| 微信小游戏 | 根目录 `game.js` | 包内 `assets/zodiac/*.png`、`assets/fonts/GenKiGothic-Subset.ttf` |
| 单文件离线 | `双击试玩.html`（由 `tools/build-offline.js` 生成） | PNG 与字体以 base64 内联 |
| 线上网页 | `index.html` 外壳 + `web/game.js` | 外链 `assets/`，生肖图优先 WebP |

三者共用 `src/` 下全部模块，差异只在入口如何提供 Canvas、`wx` 兼容对象、存储与音频上下文。根目录 `game.js` 是微信入口，不是网页入口。

## 分层

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 入口层 | `game.js`、`tools/browser-entry.js` | 创建屏幕 Canvas、窗口尺寸与安全区、触摸/指针事件、加载字体、启动 `ui.mount` |
| 组装与路由 | `src/ui.js` | 持有存档 `state`、当前页面 `page`、滚动与弹层、音频引擎实例、赛事客户端实例，组装 `ctx` 交给各页面 |
| 界面层 | `src/ui-kit.js`、`ui-home.js`、`ui-onboarding.js`、`ui-race.js`、`ui-overlays.js`、`ui-skin.js`、`ui-exercise.js`、`ui-growth.js`、`ui-event.js` | 只负责绘制与命中区域，不含规则计算 |
| 核心规则 | `src/core.js`（门面）、`core-data.js`、`core-time.js`、`core-progress.js`、`core-race.js`、`core-state.js`、`skins.js`、`new-years.js` | 生肖与技能数据、日期与赛季换算、步数换奖励、比赛结果生成、存档规范化 |
| 模拟与赛事数据 | `src/simulation.js`、`week-event.js`、`week-store.js`、`week-bots.js` | 模拟赛季推进、每周赛事时间与分组、赛事本地存档、机器人阵容 |
| 比赛表现 | `src/core-race.js`、`race-motion.js`、`race-camera.js`、`race-track.js`、`race-themes.js`、`race-dialogue.js`、`race-audio.js`、`ui-race.js` | 结果 → 运动学轨迹 → 镜头 → 赛道绘制 → 解说与镜头音效 |
| 音频 | `src/audio.js`、`audio-tracks.js`、`audio-sfx.js` | WebAudio 实时合成，无音频文件 |
| 美术 | `src/art.js`、`art-feet.js`、`coats.js`、`eyes.js`、`sports-art.js` | 生肖 PNG 加载与配色、待机脚部遮罩、材质模板、眼位、运动图标矢量绘制 |
| 平台能力 | `src/werun.js`、`competition.js`、`config.js`、`telemetry.js` | 微信运动读数、独立赛事服务、可配置端点、本地错误日志 |
| 工具链 | `tools/`、`tests/` | 构建、预览、打包、字体子集、自动化测试 |

## 数据流

1. 取数：`werun.syncWeRun` 走隐私授权 → `scope.werun` → `wx.login` → `wx.getWeRunData` → 服务端解包，只回传当天累计步数。
2. 入档：`core.applyRealSync` 校验赛季标识、账户与日期后调用 `mergeSync`，同日取较大值；`core.normalizeState` 把任意来源的数据收敛成固定结构。
3. 训练与奖励：`core.dailyGoal` 给出每日目标，`core.training` 按达标日发放训练点，`core.allocate` 分配属性；运动打卡经 `completeExercise` 产出补充步数与智慧，`core.adReward` 处理广告奖励，`core.qualityProbabilities` 决定品质档位。
4. 比赛快照：`core.snapshot` / `core.standardSnapshot` 锁定生肖、配色、属性、技能与随机种子（`SEED` 常量）。快照之外的变化不影响该场比赛。
5. 确定性模拟：`core.race` 由快照算出名次、分段、超越提示；`race-motion` 把分段还原成位置曲线，`race-camera` 生成镜头计划，`ui-race` 与 `race-track` 绘制。
6. 回放与复盘：回放读取存档中锁定的快照（`state.replay.demo` / `state.replay.real`）；每周赛事由 `week-event.reviewOf` 压缩成复盘数据，`week-store` 负责保存与奖励发放。

## 存档与赛季

本地存储键：

| 键 | 内容 |
| --- | --- |
| `zodiac-five-days-v1` | 主存档（`ui-kit.KEY`） |
| `zodiac-simulation-v1` | 模拟赛季步数与模拟档案 |
| `zodiac-week-event-v1:sim\|formal:<mode>` | 每周赛事准备与结果 |
| `zodiac-audio-music`、`zodiac-audio-sfx`、`zodiac-audio-muted` | 音量与静音 |

浏览器端由 `tools/browser-entry.js` 给键加前缀（`file://` 下为 `offline-preview-`，HTTP 预览为 `preview-`），避免与同域其它页面串档。禁用存储时仅保留在本次会话。

主存档固定 `version: 1`，分两类数据：

- 角色与资源：`name`、`animal`、`color`、`qualities`、`snacks`、`fed`、`lineage`、`skills`、`skins`、`worn`、`checkin`、`adopted`。
- 赛季数据：`real` 与 `demo` 同形（`id`、`start`、`days`、`bonus`、`adCounts`、`exercise`、`training`），另有 `mode`、`replay`、`train`、`timing`、`field`。

赛季按北京时间计算，长度固定 `SEASON_DAYS = 15`（`core-time.js`）。`seasonDay` 把日期折算成第几日，`validDay` 限定 0–14；`totals` 生成每日进度与阶段。模拟赛季使用固定常量 `DEMO = { id: 'demo-v1', start: '2000-01-01' }`，真实赛季的 `id`、`start`、`account` 全部来自服务端同步，两者互不覆盖。

## 为什么拆模块

- `core.js` 只是门面，保持 `require('./core')` 的导出形状不变，调用方无需感知内部拆分。
- `core-*`、`week-event`、`race-motion` 等纯计算模块不碰存储与画布，可被 `node --test` 直接测试。
- 规则与绘制分离：`week-store` 存赛事数据、`ui-event` 只画页面；`race-themes` 配色、`race-track` 绘制。
- 微信端没有打包器，`require` 平铺在 `src/` 下；离线与线上构建由 `tools/build-offline.js` 的 `modules` 数组显式注册模块。
