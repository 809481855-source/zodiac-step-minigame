const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/week-event');

test('每周赛事固定在周一 00:00 起算、周日 20:00 开赛', () => {
  const info = E.weekInfo('2026-12-10');
  assert.equal(info.key, '2026-12-07');
  assert.equal(info.sunday, '2026-12-13');
  assert.equal(info.raceAt, Date.parse('2026-12-13T12:00:00.000Z'));
  assert.equal(E.weekStart('2026-12-13'), '2026-12-07');
  assert.equal(E.weekStart('2026-12-14'), '2026-12-14');
});

test('开赛状态按周日 20:00 与 6 小时窗口切换', () => {
  const info = E.weekInfo('2026-12-10');
  assert.equal(E.statusAt(info.raceAt - 1, info.raceAt), 'upcoming');
  assert.equal(E.statusAt(info.raceAt, info.raceAt), 'open');
  assert.equal(E.statusAt(info.raceAt + 6 * 3600000, info.raceAt), 'closed');
});

test('步数分组覆盖边界值', () => {
  assert.equal(E.groupFor(0).name, '热身组');
  assert.equal(E.groupFor(2999).name, '热身组');
  assert.equal(E.groupFor(3000).name, '轻步组');
  assert.equal(E.groupFor(9000).name, '活跃组');
  assert.equal(E.groupFor(20000).name, '疾行组');
});

test('周步数只统计当前自然周', () => {
  const days = { '2026-12-06': 9000, '2026-12-07': 1000, '2026-12-10': 2500, '2026-12-13': 500 };
  assert.equal(E.weeklySteps(days, '2026-12-07'), 4000);
});

test('赛事赛道与场地在同一周内稳定', () => {
  assert.equal(E.trackIndex('2026-12-07'), E.trackIndex('2026-12-07'));
  assert.equal(E.fieldState('2026-12-07'), E.fieldState('2026-12-07'));
  assert.ok(E.trackIndex('2026-12-07') >= 0 && E.trackIndex('2026-12-07') < E.TRACKS.length);
});

test('复盘保存名次、分段与关键事件，并给出可执行建议', () => {
  const result = {
    runners: [{ id: 'you', animal: '龙' }, { id: 'a', animal: '兔' }, { id: 'b', animal: '狗' }],
    ranks: [
      { id: 'a', animal: '兔', ms: 50000, splits: [16000, 19000, 15000] },
      { id: 'b', animal: '狗', ms: 52000, splits: [16500, 19500, 16000] },
      { id: 'you', animal: '龙', ms: 55000, splits: [15000, 22000, 18000] }
    ],
    attacks: [{ attacker: 'b', target: 'you', at: 16000 }]
  };
  const review = E.reviewOf(result, [{ at: 22000, count: 1, animal: '狗' }]);
  assert.equal(review.rank, 3);
  assert.equal(review.ms, 55000);
  assert.deepEqual(review.splits, [15000, 22000, 18000]);
  assert.equal(review.field, 3);
  assert.equal(review.attacks, 1);
  assert.equal(review.events.length, 2);
  assert.match(E.suggestionOf(review), /坡道段|冲刺段|气性攻击/);
});

test('好友房房间码固定 6 位', () => {
  assert.match(E.roomCode(123), /^\d{6}$/);
  assert.match(E.roomCode(999999999), /^\d{6}$/);
});
