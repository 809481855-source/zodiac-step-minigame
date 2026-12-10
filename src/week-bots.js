// 赛事机器人：按周次与分组稳定生成同组选手，用于赛事大厅的人数、排行榜与完赛播报。
// 纯计算 + 缓存，不读写存储，也不参与正式成绩上传。
const ANIMALS = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
const PREFIX = ['云间', '小林', '阿七', '橘子', '慢慢', '北岸', '夜跑', '山风', '小满', '知了', '一只', '甜筒', '青柠', '大橘', '小鹿', '回路', '半糖', '南风', '白露', '远山', '早八', '晚风', '麦子', '海盐', '栗子', '土豆', '麻薯', '三花', '元气', '软糖', '拾光', '小葵', '阿呆', '跑跑', '咕咕', '咚咚', '小可', '米粒', '灰灰', '阿飞', '小鱼', '木木', '可乐', '雪碧', '布丁', '芝麻', '小星', '阿橙', '一川', '小野'];
const SUFFIX = ['', '', '', '的晨跑', '跑者', '同学', '小队长', '不加班', '在散步', '今天也跑', '呀', '酱', '君', '冲鸭', '打卡中', '慢跑中', '夜行者', '早鸟', '小跟班'];
const SIZES = [760, 1400, 2200, 3100, 4200];
const SPANS = [[0, 2999], [3000, 5999], [6000, 8999], [9000, 11999], [12000, 26000]];
const cache = new Map(), rankCache = new Map();
function hash(str) {
  let value = 2166136261;
  for (const ch of String(str)) { value ^= ch.charCodeAt(0); value = Math.imul(value, 16777619) >>> 0; }
  return value >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function build(key, groupIndex) {
  const ck = key + '|' + groupIndex;
  if (cache.has(ck)) return cache.get(ck);
  const rand = rng(hash(ck));
  const base = SIZES[groupIndex] ?? 1800;
  const size = Math.round(base * (0.9 + rand() * 0.35));
  const span = SPANS[groupIndex] || SPANS[2];
  const bots = [];
  const used = new Set();
  for (let i = 0; i < size; i++) {
    let name = PREFIX[Math.floor(rand() * PREFIX.length)] + SUFFIX[Math.floor(rand() * SUFFIX.length)];
    if (!name) name = '跑者';
    if (used.has(name)) name += used.size % 97;
    used.add(name);
    const steps = Math.round(span[0] + rand() * Math.max(1200, span[1] - span[0]));
    const ms = Math.round(64000 - (steps - span[0]) / Math.max(1, span[1] - span[0]) * 9000 - rand() * 6000);
    bots.push({ name, animal: ANIMALS[Math.floor(rand() * ANIMALS.length)], ms, steps });
  }
  bots.sort((a, b) => a.ms - b.ms);
  const data = { key, groupIndex, size, online: Math.round(size * (0.18 + rand() * 0.14)), bots };
  cache.set(ck, data);
  return data;
}
function roster(key, groupIndex, myMs) {
  const rk = key + '|' + groupIndex + '|' + (Number.isFinite(myMs) ? Math.round(myMs) : '');
  if (rankCache.has(rk)) return rankCache.get(rk);
  const data = build(key, groupIndex);
  const myRank = Number.isFinite(myMs) && myMs > 0 ? data.bots.filter(bot => bot.ms < myMs).length + 1 : null;
  const board = {
    size: data.size,
    online: data.online,
    top: data.bots.slice(0, 6),
    around: myRank ? data.bots.slice(Math.max(0, myRank - 2), myRank + 1) : [],
    myRank
  };
  rankCache.set(rk, board);
  if (rankCache.size > 32) rankCache.delete(rankCache.keys().next().value);
  return board;
}
function mates(key, groupIndex, count = 11) {
  return build(key, groupIndex).bots.slice(0, count).map(bot => ({ name: bot.name, animal: bot.animal }));
}
function feed(key, now, groupIndex) {
  const data = build(key, groupIndex);
  const step = Math.floor(now / 7000);
  const items = [];
  for (let i = 0; i < 3; i++) {
    const bot = data.bots[hash(key + '|feed|' + step + '|' + i) % data.bots.length];
    items.push({ name: bot.name, animal: bot.animal, ms: bot.ms });
  }
  return items;
}
module.exports = { ANIMALS, roster, mates, feed };
