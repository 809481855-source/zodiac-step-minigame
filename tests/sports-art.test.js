const test = require('node:test');
const assert = require('node:assert/strict');
const { SPORTS } = require('../src/core');
const { drawSportIcon } = require('../src/sports-art');
const { build } = require('../tools/build-offline');

// 记录绘制操作，用来确认图标真的画了图形，而不是空函数。
function recorder() {
  const counts = { shapes: 0 };
  const noop = () => {};
  return {
    counts,
    ctx: {
      save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop,
      arc: noop, ellipse: noop, quadraticCurveTo: noop, fillRect: noop, strokeRect: noop,
      fill() { counts.shapes++; }, stroke() { counts.shapes++; }
    }
  };
}

test('18 个运动项目都用矢量路径绘制，未知项目安全回退', () => {
  assert.equal(SPORTS.length, 18);
  for (const sport of SPORTS) {
    const { ctx, counts } = recorder();
    drawSportIcon(ctx, sport, 10, 20, 44);
    assert.ok(counts.shapes >= 2, sport + ' 没有绘制图形');
  }
  const { ctx, counts } = recorder();
  drawSportIcon(ctx, '不存在的项目', 0, 0, 44);
  assert.ok(counts.shapes >= 2);
});

test('图标绘制不改变调用方画布状态（保存与恢复成对）', () => {
  const events = [];
  const ctx = new Proxy({}, {
    get(_, key) {
      if (key === 'fill' || key === 'stroke') return () => events.push(key);
      return (...args) => { events.push(key); };
    },
    set() { return true; }
  });
  drawSportIcon(ctx, '篮球', 0, 0, 44);
  assert.equal(events[0], 'save');
  assert.equal(events[events.length - 1], 'restore');
});

test('构建产物不再内联运动图片，也不带第三方许可署名', () => {
  const html = build();
  assert.doesNotMatch(html, /OpenMoji|CC BY-SA|assets\/sports/);
});
