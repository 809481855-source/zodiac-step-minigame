# 构建、测试与预览

需要 Node.js 22+，没有第三方依赖，仓库里也没有 `package.json`，维护命令直接用 `node` 执行即可。双击试玩不需要这些命令。

## 构建产物

| 路径 | 用途 | 说明 |
| --- | --- | --- |
| `双击试玩.html` | 单文件离线试玩 | 生肖 PNG 与字体全部 base64 内联，可单独复制，双击即可玩，不联网也不需要本地服务器 |
| `index.html` | 线上版外壳 | 体积很小，先显示加载界面，脚本外链 |
| `web/game.js` | 线上版脚本 | 与外壳分离，可被浏览器缓存 |
| `game.js`（根目录） | 微信小游戏入口 | 不是网页入口，构建不会覆盖它 |

前三个由 `tools/build-offline.js` 生成，模板分别是 `tools/preview.html` 与 `tools/site.html`；根 `game.js` 是手写入口。

## 常用命令

```powershell
node tools/build-offline.js          # 重建 双击试玩.html、index.html、web/game.js
node tools/build-offline.js --check  # 只校验三个产物与源码是否一致，不写文件
node --test --test-concurrency=1 tests/*.test.js
node tools/preview.js                # 本地 HTTP 预览线上版
```

预览默认监听 `127.0.0.1:8765`，可用环境变量 `PREVIEW_PORT` 改端口，例如 `$env:PREVIEW_PORT=9000` 后再运行。预览只服务工作区内的静态文件，并在启动时用当前源码在内存中生成线上产物（不写盘），所以改完 `src/` 需要重启预览进程再刷新页面。

## 构建做了什么

- 模块注册：`tools/build-offline.js` 的 `modules` 数组按 `src/<name>.js` 读取源码，包成以 `'./name'` 为 key 的工厂函数，再配合一个极简 `load` 实现 CommonJS。新增 `src` 模块必须把名字加进这个数组，否则构建产物里找不到该模块。
- 资源：`assets` 表由 `src/art.js` 的 `IDS` 生成。离线版用 `pngDataUrl` 逐字节内联 PNG；线上版用 `assetUrl`，优先同名 `.webp`，缺图回退 `.png`。字体同样按内联或外链两种方式注入。
- 压缩：只做保守处理——去掉整行 `//` 注释、行首缩进和空行，不改字符串、模板与正则，并保留换行以免 ASI 语义变化。压缩结果会先交给 `vm.Script` 做语法校验，不合法就直接构建失败。
- 安全检查：离线版若出现 `</script>`、`<!--` 之类会被 HTML 解析器误读的片段就报错；线上外壳若出现内联 `<script>`（未带 `src`）也报错。模板里的 `/* INLINE_FONT */`、`/* INLINE_GAME */` 占位标记只能各出现一次，缺失或重复都会直接报错（线上外壳只替换字体标记）。
- 生成文件带固定注释头，不要手改；要改行为请编辑 `src/`、`tools/preview.html`、`tools/site.html` 或 `tools/browser-entry.js`。

微信端没有打包器：`src/` 下的 `require('./xxx')` 都是同目录平铺的相对路径，不能引用 `node:` 内置模块，也不能用 ESM 语法，否则真机加载失败。

## 测试

```powershell
node --test --test-concurrency=1 tests/*.test.js
```

- 测试文件覆盖核心规则、比赛模拟、皮肤与换色、音频、赛事计算、机器人、运动图标与浏览器构建。
- `tests/game.test.js` 会把 `双击试玩.html` 与当前源码重新构建的结果逐字比较，所以改动 `src/` 后要先运行 `node tools/build-offline.js` 再跑测试，否则会因产物过期而失败。
- `node tools/build-offline.js --check` 额外比对 `index.html` 与 `web/game.js`，适合提交前自查。

## 打包 ZIP

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/package.ps1
```

输出 `artifacts/zodiac-step-minigame.zip`。脚本在写包前会先确认这是公开演示配置（`project.config.json` 的 `appid` 为 `touristappid`、`src/config.js` 的 `stepEndpoint` 留空），再跑一次 `--check`，然后逐个确认文件存在。脚本内的文件清单是手写的：新增 `src` 模块或调整目录后要同步维护清单，否则打包会提示缺文件。

微信开发者工具的包体通过 `project.config.json` 的 `packOptions.ignore` 排除 `server/`、`tests/`、`tools/`、`web/`、`docs/`、`artifacts/`、`design/`、`双击试玩.html`、`index.html`、`README.md`、`.gitignore` 与 `.webp` 文件。

## 字体子集

```powershell
py -3 tools/subset-font.py <源字体.otf>
```

脚本扫描入口与 `src/*.js` 的实际用字，重写 `assets/fonts/GenKiGothic-Subset.ttf`。改了界面文案就要重跑，否则新字会回退到系统字体；细节见 `docs/assets.md`。

## 上线前清理

当前版本每次启动都默认进入开发者模式（模拟赛季）。上线前需要删除 `src/ui.js` 中以「开发者模式」开头的注释块、`DEV_MODE_DEFAULT` 常量、`mount` 的 `devMode` 参数与默认初始化代码段，以及 `game.js`、`tools/browser-entry.js` 中的对应标注。该开关不写入存档，重启后仍会重新开启。
