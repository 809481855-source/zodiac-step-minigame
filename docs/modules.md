# 模块清单

`src/` 下所有模块都是 CommonJS，路径以 `src/` 为根平铺（微信端没有打包器）。导出名以各文件 `module.exports` 为准。依赖方向自上而下，底层模块不反向依赖界面。

```text
入口 game.js / tools/browser-entry.js
        ↓
ui.js（组装 · 路由 · 存档 · 音频 · 赛事客户端）
        ↓
ui-*.js（页面与弹层） → art.js / sports-art.js / ui-kit.js
        ↓
core.js（门面） → core-data / core-time / core-progress / core-race / core-state
        ↓
skins.js / new-years.js / race-motion.js（最底层纯数据与算法）
```

## 核心规则

- `core.js` — 门面。不实现规则，只按注释分组重导出五个子模块的公开接口（`ZODIAC`、`SKINS`、`dateMs`、`training`、`race`、`normalizeState` 等）。依赖 `core-data`、`core-time`、`core-progress`、`core-race`、`core-state`。
- `core-data.js` — 静态数据与派生：生肖表、技能目录与加成（`skillBonus`、`skillInterval`）、配色（`COLOR_IDS`、`normalizeColor`）、品质、点心、训练阶段与属性上限、皮肤与签到规则的再导出。依赖 `skins.js`。
- `core-time.js` — 赛季日期换算与生肖归属。依赖 `new-years.js`、`core-data`。导出 `firstYear`、`lastYear`、`DAY`、`BEIJING`、`SEASON_DAYS`、`DEMO`、`dateMs`、`bjDay`、`dayPlus`、`seasonDay`、`validDay`、`zodiacByBirth`、`birthMonth`、`qi`、`stage`。
- `core-progress.js` — 步数如何变成奖励：18 项运动清单、广告与打卡次数上限、补充步数与智慧、品质概率、奖励发放、每日目标、训练点结算与属性分配。依赖 `core-data`、`core-time`。导出 `SPORTS`、`AD_LIMIT`、`AD_STEPS`、`EXERCISE_LIMIT`、`exerciseData`、`exerciseSteps`、`exerciseWisdom`、`completeExercise`、`qualityProbabilities`、`grantPool`、`adReward`、`rewardDays`、`cleanBonus`、`cleanAdCounts`、`dailyGoal`、`training`、`allocate`。
- `core-race.js` — 由快照确定性地生成名次、分段、实时名次与超越提示，不读写存档。依赖 `race-motion`、`core-data`、`core-time`。导出 `FIELDS`、`START_WINDOW`、`fieldSize`、`sprintPace`、`snapshot`、`standardSnapshot`、`race`、`position`、`liveStandings`、`overtakeCues`。
- `core-state.js` — 存档规范化与同步合并：`mergeSync`、`totals`、`normalizeState`、`applyRealSync`。依赖 `core-data`、`core-time`、`core-progress`、`core-race`。
- `skins.js` — 工厂函数 `module.exports = createSkins({ ZODIAC, ATTRIBUTE_CAPS, totalAttributes, cleanAttributes, SNACKS })`，返回皮肤目录与七日签到规则；由 `core-data.js` 注入基础能力以避开循环依赖。返回体包含 `SKINS`、`SKIN_COUNT`、`SKIN_BY_ID`、`SKIN_AD_CHANCE`、`skinsOf`、`cleanSkins`、`wornSkins`、`wornSkin`、`unownedSkins`、`grantSkin`、`wearSkin`、`skinBonus`、`wornBonus`、`totalWithSkin`、`trainWithSkin`、`CHECKIN_DAYS`、`CHECKIN_SNACKS`、`cleanCheckin`、`claimCheckin`。
- `new-years.js` — 1940 年起的春节公历日期表，导出 `firstYear`、`dates`。
- `config.js` — 三个可选端点：`stepEndpoint`、`competitionEndpoint`、`rewardedAdUnitId`，默认全为空字符串。不放任何密钥。

## 模拟与每周赛事

- `simulation.js` — 模拟赛季：步数与训练进度随时间推进，暂停即停。依赖 `core`。导出 `createSimulation`、`startSeason`、`setRunning`、`advance`。
- `week-event.js` — 纯计算：自然周、开赛时间、赛道轮换、步数分组、邀请码、复盘与建议文案。无内部依赖。导出 `DAY`、`TRACKS`、`PHASES`、`GROUPS`、`dateMs`、`shift`、`weekStart`、`weekInfo`、`trackIndex`、`fieldState`、`groupFor`、`weeklySteps`、`statusAt`、`countdown`、`roomCode`、`reviewOf`、`suggestionOf`。
- `week-store.js` — 每周赛事的本地存档与流程（报名锁定、好友房、完赛记录、奖励），只做数据不做绘制。依赖 `core`、`week-event`、`week-bots`、`ui-kit`。导出 `loadWeekStore`、`saveWeekStore`、`eventInfo`、`snapshotFor`、`openEventPrep`、`startEventRace`、`lockEventEntry`、`startFriendRace`、`createFriendRoom`、`recordEventResult`、`recordFriendResult`。
- `week-bots.js` — 按周次与分组稳定生成的机器人阵容，纯计算加缓存。无内部依赖。导出 `ANIMALS`、`roster`、`mates`、`feed`。

## 平台能力

- `werun.js` — 微信运动读数：隐私授权、`scope.werun`、`wx.login`、`wx.getWeRunData` 与提交服务端，失败时保留既有读数。导出 `syncWeRun`。
- `competition.js` — 独立赛事服务的 HTTPS 客户端，维护登录令牌与错误文案映射。导出 `createCompetition`。
- `telemetry.js` — 本地错误日志，不联网、只保留最近若干条供手动复制。导出 `createTelemetry`、`ERROR_LOG_KEY`。

## 界面

- `ui.js` — 组装层。`mount({ canvas, wx, width, height, density, top, bottom, raf, stepEndpoint, competitionEndpoint, rewardedAdUnitId, roster, intro, devMode, storageNotice, onFrame, createAudioContext })` 返回带 `resize`、`touchStart`、`touchMove`、`touchEnd`、`touchCancel`、`scrollBy` 的应用对象；内部维护存档、页面路由（`loading`、`login`、`welcome`、`preview`、`home`、`records`、`lobby`、`event`、`review`、`race`、`codex`）、弹层、音频与赛事客户端。另导出 `setFontFamily`。依赖 `race-motion`、`race-camera`、`race-dialogue`、`werun`、`competition`、`race-audio`、`audio`、`simulation`、`telemetry`、`art`、`ui-kit`、`ui-home`、`ui-onboarding`、`ui-event`、`ui-race`、`ui-overlays`。
- `ui-kit.js` — 设计令牌与通用小工具：逻辑宽 `W`、存储键 `KEY`、导航高度 `NAV`、色板 `B`、圆角 `R`、字号 `FS`、按钮高度 `BTN`、间距 `PAD`、`ticks`、`fmtClock`、`num`、`snackIcons`、`feedDuration`、`feedBubbleStart`、`trackPreview`。无内部依赖。
- `ui-home.js` — 营地、记录、图鉴与血脉页。依赖 `core`、`ui-kit`、`art`。导出 `stepRule`、`seasonLabel`、`homeNote`、`noteExtra`、`camp`、`records`、`codex`、`learnedSkills`、`learnedHeight`。
- `ui-onboarding.js` — 开场动画、登录页、领养欢迎页、配色预览、出生年月选择。依赖 `core`、`ui-kit`、`art`。导出 `introView`、`loginView`、`welcome`、`colorPreview`、`birthView`。
- `ui-race.js` — 比赛页：赛前布置、跑动绘制、颁奖、名次表、战报。依赖 `core`、`race-camera`、`race-track`、`race-dialogue`、`week-bots`、`week-event`、`ui-kit`、`art`、`ui-event`。导出 `raceSetup`、`raceView`、`grassRace`、`podium`、`standings`、`report`、`runnerInk`、`clamp`。
- `ui-overlays.js` — 统一弹层容器，按 `modal` 分派到训练、点心、广告结果、皮肤、签到、运动计划、菜单、设置、模拟设置、改名、血脉详情、手选生肖、出生日期与二次确认。依赖 `core`、`simulation`、`ui-kit`、`art`、`ui-exercise`、`ui-skin`、`ui-growth`、`ui-onboarding`。导出 `overlay`。
- `ui-skin.js` — 皮肤图鉴、皮肤详情、七日签到弹窗。依赖 `core`、`ui-kit`。导出 `skins`、`skinDetail`、`checkin`。
- `ui-exercise.js` — 运动项目列表、计划锁定与打卡、提前结束。依赖 `core`、`ui-kit`、`art`、`sports-art`。导出 `sports`、`exercise`、`exerciseStop`。
- `ui-growth.js` — 训练加点、点心喂养与说明、智慧说明、广告结果页。依赖 `core`、`ui-kit`。导出 `training`、`snacks`、`snackHelp`、`wisdomHelp`、`adResultPage`。
- `ui-event.js` — 赛事大厅、报名准备、复盘页。只绘制，数据与流程取自 `week-store` 并原样再导出，便于 `ui-race` 复用。依赖 `core`、`week-event`、`week-bots`、`ui-kit`、`art`、`week-store`。导出 `kinds`、`eventInfo`、`snapshotFor`、`openEventPrep`、`startEventRace`、`lockEventEntry`、`startFriendRace`、`createFriendRoom`、`recordEventResult`、`recordFriendResult`、`eventPrimary`、`eventPage`、`eventPrep`、`reviewPage`、`lobby`、`loadWeekStore`、`saveWeekStore`。

## 比赛表现

- `race-motion.js` — 运动学：三段赛程、障碍与跳跃、单调 Hermite 插值、位置与超越判定。无内部依赖。导出 `COURSE`、`PANORAMA`、`HAZARDS`、`FINISH_HOLD`、`modern`、`obstacleSplits`、`position`、`worldPosition`、`jumpAt`、`jumpEvents`、`canSettle`、`passes`。
- `race-camera.js` — 镜头阶段与取景计划。依赖 `race-motion`（并在运行时读取 `core.liveStandings`）。导出 `stages`、`center`、`cameraPlan`、`projection`、`raceFrame`、`COURSE_BOUNDS`、`TRACK_SCALE`。
- `race-track.js` — 把赛道、障碍、号码牌与提示画到画布上。依赖 `race-camera`、`race-themes`。导出 `paintCourse`、`THEMES`、`themeFor`（后两者为再导出）。
- `race-themes.js` — 赛道配色主题。无内部依赖。导出 `THEMES`、`themeFor`。
- `race-dialogue.js` — 解说与对话文案的时间轴排布。依赖 `core`。导出 `dialoguePlan`、`layoutDialogue`。
- `race-audio.js` — 镜头阶段与冲刺的提示音，单独一条音效通道。无内部依赖。导出 `createRaceAudio`。

## 音频

- `audio.js` — WebAudio 合成引擎，含音乐、音效两条总线与音量保存；缺少 WebAudio 时静默降级。依赖 `audio-tracks`、`audio-sfx`。导出 `createAudioEngine`。
- `audio-tracks.js` — 曲谱常量与频率工具：`DEFAULT_MUSIC`、`DEFAULT_SFX`、`clamp`、`hz`、`TRACKS`（`menu`、`raceIntro`、`race`、`raceCharge`）。无内部依赖。
- `audio-sfx.js` — 交互音效表，只描述触发与音色参数。依赖 `audio-tracks`。导出 `playSfx`。

## 美术

- `art.js` — 生肖 PNG 花名册与绘制入口：`sprite` 绘制、`makeRoster` 加载 12 张原画并按配色生成离屏变体、`IDS` 稳定顺序、`palette`、`tintPixels`、`eyePose`、`idleFeet`、`fillIdleBand`、`ellipse`、`diamond`、`polygon`。依赖 `eyes`、`coats`、`core`、`art-feet`。
- `art-feet.js` — 待机脚部遮罩与补边的纯几何数据。无内部依赖。导出 `idleFeet`、`idleLift`、`idlePeriod`、`footPath`、`fillIdleBand`。
- `coats.js` — 各生肖毛色、鳞片、腹甲的材质模板与着色算法。依赖 `core`、`eyes`。导出 `palette`、`tintPixels`、`eyelids`。
- `eyes.js` — 12 张原画各自的两处眼位坐标（原图像素），默认导出数组，无命名导出。
- `sports-art.js` — 18 项运动图标，100×100 坐标系内用 Canvas 路径自绘。无内部依赖。导出 `drawSportIcon`、`installSportsArt`。
