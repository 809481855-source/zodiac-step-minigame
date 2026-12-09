const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core');
const rolls = values => {
  const queue = values.slice();
  return () => queue.length ? queue.shift() : 1;
};

test('每个生肖 12 款稀有皮肤，共 144 款且互不重复', () => {
  const ids = new Set();
  for (const animal of C.ZODIAC) {
    const list = C.skinsOf(animal);
    assert.equal(list.length, 12, animal);
    list.forEach(skin => {
      assert.equal(skin.animal, animal);
      assert.equal(skin.rarity, '稀有');
      assert.ok(skin.name.startsWith(animal + '·'), skin.name);
      assert.ok(!ids.has(skin.id), skin.id);
      ids.add(skin.id);
    });
  }
  assert.equal(C.SKIN_COUNT, 12);
  assert.equal(ids.size, 144);
  assert.equal(C.skinsOf('不存在').length, 0);
});

test('广告按概率解锁当前生肖未拥有的皮肤，不重复也不越界', () => {
  let state = C.normalizeState({ version: 1, animal: '虎' });
  // 前四项固定为点心/品质/生肖/技能，第五项为皮肤概率，第六项为皮肤序号
  const first = C.adReward(state, 'demo', '2000-01-01', rolls([0, 0.5, 0, 0, 0.01, 0]));
  assert.equal(first.skin, '虎-1');
  state = first.state;
  assert.deepEqual(state.skins, ['虎-1']);

  const miss = C.adReward(state, 'demo', '2000-01-01', () => 0.5);
  assert.equal(miss.skin, undefined);
  assert.deepEqual(miss.state.skins, ['虎-1']);

  for (let i = 0; i < 11; i++) {
    const reward = C.adReward(state, 'demo', '2000-01-01', rolls([0, 0.5, 0, 0, 0, 0]));
    assert.ok(reward.skin);
    state = reward.state;
  }
  assert.equal(state.skins.length, 12);
  assert.equal(new Set(state.skins).size, 12);
  assert.ok(state.skins.every(id => C.SKIN_BY_ID.get(id).animal === '虎'));

  const full = C.adReward(state, 'demo', '2000-01-01', rolls([0, 0.5, 0, 0]));
  assert.equal(full.skin, undefined);
  assert.equal(full.state.skins.length, 12);
});

test('皮肤只能穿戴当前生肖且已拥有的款式', () => {
  let state = C.normalizeState({ version: 1, animal: '兔', skins: ['兔-3', '兔-4'] });
  state = C.wearSkin(state, '兔-4');
  assert.equal(state.worn['兔'], '兔-4');
  assert.equal(C.wornSkin(state).name, '兔·竹影');
  state = C.wearSkin(state, '兔-1');
  assert.equal(state.worn['兔'], '兔-4');
  const other = C.wearSkin(state, '狗-1');
  assert.equal(other.worn['兔'], '兔-4');

  const normalized = C.normalizeState({ version: 1, animal: '兔', skins: ['兔-1', '不存在'], worn: { 兔: '兔-9', 狗: '狗-1' } });
  assert.deepEqual(normalized.skins, ['兔-1']);
  assert.deepEqual(normalized.worn, {});
});

test('每款皮肤加成都不同且不加智慧，穿戴后计入总属性', () => {
  const seen = new Set();
  for (const animal of C.ZODIAC) {
    for (const skin of C.skinsOf(animal)) {
      assert.equal(skin.bonus[3], 0, skin.id);
      assert.ok(skin.bonus.some(value => value >= 12), skin.id);
      seen.add(skin.bonus.join(','));
    }
  }
  assert.equal(seen.size, 12);

  const state = C.normalizeState({ version: 1, animal: '狗', skins: ['狗-2'], worn: { 狗: '狗-2' } });
  const base = C.totalAttributes('狗', [0, 0, 0, 0, 0, 0]);
  const withSkin = C.totalWithSkin(state, [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(withSkin, [base[0] + 30, base[1] + 6, base[2], base[3], base[4], base[5] + 6]);
  assert.deepEqual(C.trainWithSkin(state, [1, 0, 0, 0, 0, 0]), [31, 6, 0, 0, 0, 6]);
});

test('六项属性上限统一为 999', () => {
  assert.deepEqual(C.ATTRIBUTE_CAPS, [999, 999, 999, 999, 999, 999]);
  const state = C.normalizeState({ version: 1, animal: '狗', demo: { training: { attributes: [5000, 999, 0, 5000, 0, 0] } } });
  assert.deepEqual(state.demo.training.attributes, [999, 999, 0, 999, 0, 0]);
});

test('七日签到：每天一次，第七天必得未拥有的稀有皮肤', () => {
  let state = C.normalizeState({ version: 1, animal: '狗' });
  for (let day = 1; day < 7; day++) {
    const result = C.claimCheckin(state, `2000-01-0${day}`);
    assert.equal(result.claimed, true);
    assert.equal(result.day, day);
    state = result.state;
    assert.equal(state.checkin.last, `2000-01-0${day}`);
  }
  assert.equal(state.snacks[C.SNACKS[0]], 1);
  const again = C.claimCheckin(state, '2000-01-06');
  assert.equal(again.claimed, false);
  assert.equal(again.state, state);

  const seventh = C.claimCheckin(state, '2000-01-07', () => 0);
  assert.equal(seventh.day, 7);
  assert.equal(seventh.skin, '狗-1');
  assert.ok(seventh.state.skins.includes('狗-1'));
  assert.equal(seventh.state.checkin.index, 0);

  const full = C.normalizeState({ version: 1, animal: '狗', skins: C.skinsOf('狗').map(skin => skin.id), checkin: { index: 6, last: '' } });
  const fallback = C.claimCheckin(full, '2000-01-08');
  assert.equal(fallback.full, true);
  assert.equal(fallback.skin, undefined);
  assert.equal(fallback.state.snacks[fallback.snack], 5);
});

