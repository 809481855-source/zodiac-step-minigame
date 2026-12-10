# 资源与美术

运行包只保留实际加载的图片与字体。源 PSD、重复投影、界面参考图不要放进运行包，参考图只放在 `docs/ref-umawalk/` 这类不入包的位置。

## assets/zodiac

十二生肖立绘，全部为透明背景，文件名就是稳定 ID，顺序与 `src/art.js` 的 `IDS` 一致：

`rat`、`ox`、`tiger`、`rabbit`、`dragon`、`snake`、`horse`、`goat`、`monkey`、`rooster`、`dog`、`pig`

每个 ID 配两种格式：

- `<id>.png` — 原始图。微信包按 `assets/zodiac/<id>.png` 加载；离线构建把同一份 PNG 逐字节 base64 内联进 `双击试玩.html`，保证网页版与原生版共用同一份美术。
- `<id>.webp` — 线上版优先使用的压缩图。`tools/build-offline.js` 的 `assetUrl` 在存在同名 WebP 时返回 `.webp`，缺图回退 `.png`；离线内联始终使用 PNG。

换色、眨眼、待机的取色与遮罩都以原图像素坐标标注，因此替换立绘时必须同步更新下面这些坐标数据，而不是只换图片。

## assets/fonts

- `GenKiGothic-Subset.ttf` — 界面字体思源柔黑 GenKiGothic 的子集，SIL OFL 1.1 授权，可免费商用。
- 由 `tools/subset-font.py` 生成：扫描 `game.js`、`tools/browser-entry.js`、`tools/preview.html` 与 `src/*.js` 中实际出现的字符，只保留这些字，输出路径固定为 `assets/fonts/GenKiGothic-Subset.ttf`。脚本依赖 Python 与 fontTools。
- 微信入口通过 `wx.loadFont` 加载，再用 `setFontFamily` 生效；网页与离线版把字体 base64 内联进 `@font-face`。
- 改动界面文案后需要重新生成子集，否则新字会回退到系统字体。

## assets/brand

- `icon-64.png`、`icon-192.png` — 线上页面的站点图标（`tools/site.html` 的 favicon 与 apple-touch-icon）。
- `og-1200x630.png` — 分享卡片图，由 `tools/site.html` 的社交 meta 引用；部署到自己的域名时按实际地址调整。

## 美术代码

| 文件 | 负责内容 |
| --- | --- |
| `src/art.js` | 生肖花名册（`makeRoster`）、`sprite` 绘制、配色变体离屏缓存（上限为 `IDS.length + 4`）、`ellipse`/`diamond`/`polygon` 通用绘制原语 |
| `src/art-feet.js` | 待机时脚部遮罩与身体补边的几何数据 |
| `src/coats.js` | 各生肖毛、鳞、腹甲等材质的模板与 OKLab 换色算法 |
| `src/eyes.js` | 12 张原画各自的两处眼位，用于眨眼与眼珠转动 |
| `src/sports-art.js` | 18 项运动图标，100×100 坐标系内用 Canvas 路径自绘，不依赖图片 |

原色直接绘制 PNG；其它配色在 OKLab 空间按生肖分区调整明度与色相，保留五官、轮廓和未换色的饰物。营地、图鉴、选色预览、比赛与战报共用同一套原画。

## 新增或替换资源

1. 图片放入 `assets/zodiac/`，文件名必须等于 ID；需要线上加速时再补一份同名 `.webp`。
2. 在 `src/art.js` 的 `IDS` 中登记该 ID，并保持与 `src/core-data.js` 的 `ZODIAC` 顺序一致。
3. 如需换色与眨眼，在 `src/eyes.js` 补眼位、在 `src/coats.js` 补材质模板，否则这些效果取不到该生肖的坐标与配色数据。
4. 运行 `node tools/build-offline.js` 重新生成离线页（PNG 内联）与线上产物（外链 PNG/WebP）。
5. 微信包不需要额外登记图片：`src/art.js` 直接按 `assets/zodiac/<id>.png` 加载，`tools/package.ps1` 也会按 `IDS` 自动收集 PNG。
6. `tests/game.test.js` 会校验 ID 数量、PNG 为 RGBA、尺寸下限以及离线内联副本与源文件一致，替换资源后跑一次测试。

运动图标与音频都不随包携带第三方素材：图标由代码绘制，音乐与音效由 `src/audio.js` 用 WebAudio 实时合成，因此不存在需要随包分发的素材许可与署名。
