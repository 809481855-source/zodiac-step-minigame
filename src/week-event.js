// 每周赛事：按北京时间自然周计算开赛时间、步数分组、好友房与赛后复盘文案。
// 只做纯计算，不读写存储、不依赖界面，便于单独测试。
const DAY = 86400000;
const TRACKS = ['晨露草原', '苔石小径', '竹林赛道', '溪谷青青', '果岭草坪'];
const PHASES = ['起跑', '坡道', '冲刺'];
const GROUPS = [
  { name: '热身组', min: 0, max: 2999 },
  { name: '轻步组', min: 3000, max: 5999 },
  { name: '日常组', min: 6000, max: 8999 },
  { name: '活跃组', min: 9000, max: 11999 },
  { name: '疾行组', min: 12000, max: Infinity }
];
const pad = n => String(n).padStart(2, '0');
function dateMs(day) {
  const ms = Date.parse(day + 'T00:00:00.000Z');
  return Number.isFinite(ms) ? ms : NaN;
}
function shift(day, n) {
  const ms = dateMs(day);
  return Number.isFinite(ms) ? new Date(ms + n * DAY).toISOString().slice(0, 10) : null;
}
function weekStart(day) {
  const ms = dateMs(day);
  if (!Number.isFinite(ms)) return null;
  return shift(day, -((new Date(ms).getUTCDay() + 6) % 7));
}
function isoWeek(start) {
  const d = new Date(dateMs(start));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3);
  const first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7) + 3);
  return 1 + Math.round((d - first) / (7 * DAY));
}
// 周一为一周开始；比赛固定在周日北京时间 20:00（UTC 12:00）。
function weekInfo(day) {
  const start = weekStart(day);
  if (!start) return null;
  const sunday = shift(start, 6);
  return { key: start, start, sunday, raceAt: dateMs(sunday) + 12 * 3600000, weekNo: isoWeek(start), year: Number(start.slice(0, 4)) };
}
// 赛道与场地状态都由周次稳定推导，同一周内保持一致。
function trackIndex(key) {
  let hash = 7;
  for (const ch of String(key || '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % TRACKS.length;
}
function fieldState(key) {
  let hash = 11;
  for (const ch of String(key || '')) hash = (hash * 17 + ch.charCodeAt(0)) >>> 0;
  return hash % 3 === 0 ? '稍重' : hash % 3 === 1 ? '良' : '绝好';
}
function groupFor(steps) {
  const n = Math.max(0, Math.round(Number(steps) || 0));
  return GROUPS.find(group => n >= group.min && n <= group.max) || GROUPS[0];
}
function weeklySteps(days, key) {
  if (!days || !key) return 0;
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const value = days[shift(key, i)];
    if (Number.isSafeInteger(value) && value > 0) total += value;
  }
  return total;
}
function statusAt(now, raceAt, window = 6 * 3600000) {
  if (!Number.isFinite(raceAt)) return 'closed';
  if (now < raceAt) return 'upcoming';
  return now < raceAt + window ? 'open' : 'closed';
}
function countdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 3600) return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d} 天 ${h} 小时` : `${h} 小时 ${m} 分`;
}
function roomCode(seed) {
  const base = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : Math.floor(Math.random() * 1e9);
  return String(100000 + (base % 900000));
}
// 把一场比赛结果压缩成可保存的复盘数据（只保留数字、生肖与短文本）。
function reviewOf(result, cues = []) {
  const ranks = (result && result.ranks) || [];
  const you = ranks.find(r => r.id === 'you');
  if (!you) return null;
  const winner = ranks[0] || you;
  const attacks = ((result && result.attacks) || []).filter(a => a.attacker === 'you' || a.target === 'you');
  const received = attacks.filter(a => a.target === 'you').length;
  const events = [];
  for (const cue of cues) events.push({ at: cue.at, text: cue.count > 1 ? `超越 ${cue.count} 位选手` : `超越「${cue.animal}」` });
  for (const attack of attacks) {
    const other = (result.runners || []).find(r => r.id === (attack.attacker === 'you' ? attack.target : attack.attacker));
    if (!other) continue;
    events.push({ at: attack.at, text: attack.attacker === 'you' ? `气性攻击「${other.animal}」· 对手延误 0.6 秒` : `被「${other.animal}」气性攻击 · 延误 0.6 秒` });
  }
  events.sort((a, b) => a.at - b.at);
  return {
    rank: ranks.findIndex(r => r.id === 'you') + 1,
    ms: you.ms,
    splits: (you.splits || []).slice(0, 3),
    winner: { animal: winner.animal, ms: winner.ms, splits: (winner.splits || []).slice(0, 3) },
    field: ranks.length,
    attacks: received,
    made: attacks.length - received,
    events: events.slice(0, 6),
    gap: Math.max(0, you.ms - winner.ms)
  };
}
// 复盘建议：先解释输在哪一段，再给出下周可执行的一步。
function suggestionOf(review) {
  if (!review) return '';
  if (review.rank === 1) return '本周夺冠：保持当前训练分配，下周可以尝试更高分组或换一条赛道。';
  if (review.attacks >= 2) return `本周被气性攻击 ${review.attacks} 次，约损失 ${(review.attacks * 0.6).toFixed(1)} 秒；可提升气性，或把出招时机改到更稳的路段。`;
  const gaps = (review.splits || []).map((value, i) => value - (((review.winner || {}).splits || [])[i] ?? value));
  let worst = 0;
  gaps.forEach((gap, i) => { if (gap > gaps[worst]) worst = i; });
  if (gaps[worst] > 250) return `${PHASES[worst]}段比冠军慢 ${(gaps[worst] / 1000).toFixed(2)} 秒，建议把出招时机改到「${PHASES[worst]}」，并优先训练${['耐力', '力量', '速度'][worst]}。`;
  return `整体落后冠军 ${Math.max(0.01, review.gap / 1000).toFixed(2)} 秒，差距不大；保持分配，下周换一条赛道再试。`;
}
module.exports = { DAY, TRACKS, PHASES, GROUPS, dateMs, shift, weekStart, weekInfo, trackIndex, fieldState, groupFor, weeklySteps, statusAt, countdown, roomCode, reviewOf, suggestionOf };
