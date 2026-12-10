// 运动项目图标：全部用 Canvas 路径自绘，无图片文件、无第三方素材，任意 DPR 清晰。
// 坐标系固定在 100×100 内，调用方给出左上角与边长，内部按比例缩放。
const INK = '#6b5c48', PAPER = '#fffaf0', ORANGE = '#e08b4c', RED = '#cf7d62';
const GREEN = '#8fbf9a', BLUE = '#85aecb', GOLD = '#e9c87d', PINK = '#e6a3b1', SKIN = '#f3c9a6';
function line(c, points) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
function circle(c, x, y, r, fill, stroke = INK, width = 5) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
}
function shape(c, points, fill, stroke = INK, width = 5) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.lineWidth = width; c.strokeStyle = stroke; c.stroke(); }
}
function head(c, x, y, r = 8) { circle(c, x, y, r, SKIN); }
const ICONS = {
  篮球(c) {
    circle(c, 50, 52, 34, ORANGE);
    line(c, [[50, 18], [50, 86]]);
    line(c, [[16, 52], [84, 52]]);
    c.beginPath(); c.moveTo(36, 21); c.quadraticCurveTo(20, 52, 36, 83); c.stroke();
    c.beginPath(); c.moveTo(64, 21); c.quadraticCurveTo(80, 52, 64, 83); c.stroke();
  },
  羽毛球(c) {
    shape(c, [[24, 12], [76, 12], [61, 52], [39, 52]], PAPER);
    line(c, [[50, 12], [50, 52]]);
    line(c, [[32, 12], [43, 52]]);
    line(c, [[68, 12], [57, 52]]);
    line(c, [[31, 28], [69, 28]]);
    circle(c, 50, 66, 13, GOLD);
    line(c, [[50, 79], [50, 88]]);
  },
  足球(c) {
    circle(c, 50, 50, 34, PAPER);
    shape(c, [[50, 34], [62, 42], [58, 56], [42, 56], [38, 42]], '#4a4034', '#4a4034', 3);
    line(c, [[50, 34], [50, 18]]);
    line(c, [[62, 42], [78, 36]]);
    line(c, [[58, 56], [70, 70]]);
    line(c, [[42, 56], [30, 70]]);
    line(c, [[38, 42], [22, 36]]);
  },
  乒乓球(c) {
    c.save(); c.translate(44, 40); c.rotate(-0.5);
    circle(c, 0, 0, 24, RED);
    c.restore();
    c.save(); c.translate(58, 58); c.rotate(-0.5);
    c.fillStyle = GOLD; c.fillRect(-5, 0, 10, 30); c.lineWidth = 5; c.strokeStyle = INK; c.strokeRect(-5, 0, 10, 30);
    c.restore();
    circle(c, 76, 66, 11, PAPER);
  },
  游泳(c) {
    c.strokeStyle = BLUE; c.lineWidth = 6; c.lineCap = 'round';
    line(c, [[14, 78], [24, 72], [34, 78], [44, 72]]);
    line(c, [[52, 78], [62, 72], [72, 78], [82, 72]]);
    head(c, 40, 34, 9);
    c.strokeStyle = INK; c.lineWidth = 6; c.lineCap = 'round';
    line(c, [[48, 42], [66, 52]]);
    line(c, [[40, 46], [28, 58], [48, 58]]);
  },
  跑步(c) {
    head(c, 60, 24);
    line(c, [[55, 33], [46, 56]]);
    line(c, [[46, 56], [28, 80]]);
    line(c, [[46, 56], [66, 76]]);
    line(c, [[53, 40], [70, 50]]);
    line(c, [[52, 42], [34, 34]]);
  },
  快走(c) {
    head(c, 52, 22);
    line(c, [[52, 31], [52, 58]]);
    line(c, [[52, 58], [40, 84]]);
    line(c, [[52, 58], [64, 84]]);
    line(c, [[52, 38], [70, 46]]);
    line(c, [[52, 38], [34, 44]]);
  },
  骑行(c) {
    circle(c, 26, 72, 15, null);
    circle(c, 74, 72, 15, null);
    line(c, [[26, 72], [46, 48], [70, 48], [74, 72]]);
    line(c, [[46, 48], [40, 72]]);
    head(c, 54, 26, 7);
    line(c, [[54, 33], [50, 46]]);
    line(c, [[50, 46], [70, 48]]);
  },
  跳绳(c) {
    c.strokeStyle = PINK; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(20, 62); c.quadraticCurveTo(50, -14, 80, 62); c.stroke();
    circle(c, 20, 62, 6, GOLD, INK, 4);
    circle(c, 80, 62, 6, GOLD, INK, 4);
    c.strokeStyle = INK;
    head(c, 50, 36, 7);
    line(c, [[50, 43], [50, 56]]);
    line(c, [[50, 56], [42, 72]]);
    line(c, [[50, 56], [58, 72]]);
    line(c, [[50, 46], [34, 58]]);
    line(c, [[50, 46], [66, 58]]);
  },
  瑜伽(c) {
    head(c, 50, 24);
    line(c, [[50, 32], [50, 56]]);
    line(c, [[50, 38], [30, 20]]);
    line(c, [[50, 38], [70, 20]]);
    c.strokeStyle = INK; c.lineWidth = 6;
    line(c, [[50, 56], [30, 74]]);
    line(c, [[50, 56], [70, 74]]);
    line(c, [[30, 74], [70, 74]]);
  },
  健身操(c) {
    head(c, 50, 20, 7);
    line(c, [[50, 27], [50, 56]]);
    line(c, [[50, 33], [24, 22]]);
    line(c, [[50, 33], [76, 22]]);
    line(c, [[50, 56], [30, 86]]);
    line(c, [[50, 56], [70, 86]]);
  },
  力量训练(c) {
    c.fillStyle = INK; c.fillRect(30, 46, 40, 8);
    shape(c, [[18, 30], [30, 30], [30, 70], [18, 70]], BLUE);
    shape(c, [[70, 30], [82, 30], [82, 70], [70, 70]], BLUE);
    line(c, [[14, 40], [14, 60]]);
    line(c, [[86, 40], [86, 60]]);
  },
  爬山(c) {
    shape(c, [[10, 80], [40, 34], [58, 58], [72, 40], [92, 80]], GREEN);
    shape(c, [[40, 34], [31, 48], [40, 44], [49, 48]], PAPER, null);
    line(c, [[72, 40], [72, 20]]);
    shape(c, [[72, 20], [88, 25], [72, 30]], RED);
  },
  网球(c) {
    circle(c, 50, 50, 32, '#d8e284');
    c.strokeStyle = INK; c.lineWidth = 5;
    c.beginPath(); c.arc(30, 50, 26, -Math.PI / 2.4, Math.PI / 2.4); c.stroke();
    c.beginPath(); c.arc(70, 50, 26, Math.PI - Math.PI / 2.4, Math.PI + Math.PI / 2.4); c.stroke();
  },
  排球(c) {
    circle(c, 50, 50, 33, PAPER);
    c.strokeStyle = INK; c.lineWidth = 5;
    c.beginPath(); c.arc(50, 50, 33, -0.5, 0.9); c.stroke();
    c.beginPath(); c.arc(50, 50, 33, 1.6, 2.9); c.stroke();
    c.beginPath(); c.arc(50, 50, 33, 3.5, 4.7); c.stroke();
    line(c, [[50, 17], [40, 50], [50, 83]]);
  },
  舞蹈(c) {
    head(c, 50, 20, 7);
    line(c, [[50, 27], [46, 52]]);
    line(c, [[50, 33], [28, 18]]);
    line(c, [[50, 33], [74, 26]]);
    shape(c, [[38, 52], [58, 52], [70, 86], [26, 86]], PINK);
    line(c, [[40, 86], [34, 94]]);
    line(c, [[58, 86], [64, 94]]);
  },
  滑冰(c) {
    shape(c, [[30, 20], [62, 20], [62, 58], [82, 66], [82, 78], [30, 78]], BLUE);
    line(c, [[30, 60], [62, 60]]);
    line(c, [[44, 26], [44, 54]]);
    line(c, [[52, 30], [52, 54]]);
    c.lineWidth = 7; c.strokeStyle = INK;
    line(c, [[24, 88], [90, 88]]);
  },
  徒步(c) {
    shape(c, [[28, 26], [58, 26], [62, 60], [84, 68], [84, 80], [28, 80]], GREEN);
    line(c, [[28, 58], [60, 58]]);
    c.lineWidth = 7; c.strokeStyle = INK;
    line(c, [[22, 88], [90, 88]]);
    line(c, [[36, 26], [36, 34]]);
    line(c, [[50, 26], [50, 34]]);
  }
};
function drawSportIcon(c, sport, x, y, size) {
  const icon = ICONS[sport] || ICONS['跑步'];
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  c.lineWidth = 5;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  icon(c);
  c.restore();
}
// 兼容旧调用：图标已改为在界面上直接矢量绘制，不再拦截 fillText 或加载图片。
function installSportsArt() {}
module.exports = { drawSportIcon, installSportsArt };
