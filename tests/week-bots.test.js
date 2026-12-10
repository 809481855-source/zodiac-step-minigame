const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../src/week-bots');

test('同一周同一分组生成稳定的机器人榜单', () => {
  const a = B.roster('2026-12-07', 3, null);
  const b = B.roster('2026-12-07', 3, null);
  assert.equal(a.size, b.size);
  assert.equal(a.top.length, 6);
  assert.deepEqual(a.top.map(x => x.name), b.top.map(x => x.name));
  assert.ok(a.size > 2000, '活跃组应该有大量参赛者');
  for (let i = 1; i < a.top.length; i++) assert.ok(a.top[i - 1].ms <= a.top[i].ms, '榜单按成绩升序');
});

test('同组名次按完赛成绩插入，且落在合理区间', () => {
  const slow = B.roster('2026-12-07', 3, 999999);
  const fast = B.roster('2026-12-07', 3, 1);
  assert.equal(fast.myRank, 1);
  assert.equal(slow.myRank, slow.size + 1);
  const top = B.roster('2026-12-07', 3, null).top[0];
  assert.ok(B.roster('2026-12-07', 3, top.ms + 1).myRank <= 2);
});

test('好友房机器人名单为 11 位且不重复', () => {
  const mates = B.mates('2026-12-07', 3, 11);
  assert.equal(mates.length, 11);
  assert.equal(new Set(mates.map(m => m.name)).size, 11);
  mates.forEach(m => assert.ok(m.name && m.animal));
});

test('刚刚完赛播报固定 3 条并按时间轮换', () => {
  const a = B.feed('2026-12-07', 1000000, 3);
  const b = B.feed('2026-12-07', 1000000, 3);
  const c = B.feed('2026-12-07', 1042000, 3);
  assert.equal(a.length, 3);
  assert.deepEqual(a.map(x => x.name), b.map(x => x.name));
  assert.notDeepEqual(a.map(x => x.name), c.map(x => x.name));
});
