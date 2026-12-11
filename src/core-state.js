// 存档规范化与同步：把任意来源的数据收敛成固定结构，并合并微信运动步数。
const { ZODIAC, QUALITIES, SNACKS, normalizeColor, playerName, snackCount, cleanSkills, cleanSkins, wornSkins, cleanCheckin } = require('./core-data');
const { SEASON_DAYS, DEMO, dateMs, dayPlus, seasonDay, validDay, qi, stage } = require('./core-time');
const { exerciseData, cleanBonus, cleanAdCounts, training, rewardDays, cleanDiaries } = require('./core-progress');
const { fieldSize } = require('./core-race');
function mergeSync(days, season, sync) {
  if (!season || !sync || sync.seasonId !== season.id || !validDay(seasonDay(sync.date, season.start)) || !Number.isSafeInteger(sync.steps) || sync.steps < 0) return days;
  const previous = days[sync.date];
  if (previous !== undefined && previous >= sync.steps) return days;
  return Object.assign({}, days, { [sync.date]: sync.steps });
}
function totals(days, season) {
  if (!season || !Number.isFinite(dateMs(season.start))) return null;
  const daily = Array.from({ length: SEASON_DAYS }, (_, i) => qi(days[dayPlus(season.start, i)] || 0));
  const total = daily.reduce((a, b) => a + b, 0);
  return { daily, total, stage: stage(total) };
}
function normalizeState(value) {
  const s = value && value.version === 1 ? value : {};
  const cleanDays = (days, season) => Object.keys(days || {}).reduce((acc, date) => mergeSync(acc, season, { seasonId: season.id, date, steps: days[date] }), {});
  const real = s.real && typeof s.real.id === 'string' && Number.isFinite(dateMs(s.real.start)) && typeof s.real.account === 'string'
    ? { id: s.real.id, start: s.real.start, account: s.real.account, days: cleanDays(s.real.days, s.real) } : null;
  if(real) { real.bonus=cleanBonus(s.real.bonus,real);real.adCounts=cleanAdCounts(s.real.adCounts,real.bonus,real);real.exercise=exerciseData(s.real.exercise,real);real.diaries=cleanDiaries(s.real.diaries);real.training=training(s.real.training,rewardDays(rewardDays(real.days,real.exercise.days),real.bonus),real); }
  const d = s.demo || {};
  const demoDays=cleanDays(d.days, DEMO);
  const demoBonus=cleanBonus(d.bonus,DEMO);
  const demoExercise=exerciseData(d.exercise,DEMO);
  const cleanChoice = x => [0, 1, 2].includes(x) ? x : 0;
  const replay = x => x && (x.version === 1 || x.version === 2) ? Object.assign({}, x, { color: normalizeColor(x.color) }) : null;
  const qualities=ZODIAC.reduce((result,animal)=>{
    if(QUALITIES.includes(s.qualities && s.qualities[animal])) result[animal]=s.qualities[animal];
    return result;
  },{});
  const snacks=Object.fromEntries(SNACKS.map(name=>[name,snackCount(s.snacks && s.snacks[name])]));
  const fed=Object.fromEntries(ZODIAC.map(animal=>[animal,snackCount(s.fed && s.fed[animal])]));
  const animal=ZODIAC.includes(s.animal) ? s.animal : '龙';
  const lineage=Array.isArray(s.lineage)?s.lineage.filter(a=>ZODIAC.includes(a)).slice(-100):s.version===1 && s.adopted!==false?[animal]:[];
  const skins=cleanSkins(s.skins), worn=wornSkins(s.worn,skins);
  return { version: 1, name: playerName(s.name)||animal, animal, color: normalizeColor(s.color), qualities, snacks, fed, lineage, skills:cleanSkills(s.skills), skins, worn, checkin:cleanCheckin(s.checkin), adopted: s.version===1 && s.adopted!==false,
    demo: { today: validDay(d.today) ? d.today : 0, days: demoDays, bonus:demoBonus, adCounts:cleanAdCounts(d.adCounts,demoBonus,DEMO), exercise:demoExercise, diaries:cleanDiaries(d.diaries), training:training(d.training,rewardDays(rewardDays(demoDays,demoExercise.days),demoBonus),DEMO) }, real,
    mode: real && s.mode === 'real' ? 'real' : 'demo',
    replay: { demo: replay(s.replay && s.replay.demo), real: replay(s.replay && s.replay.real) },
    train: cleanChoice(s.train), timing: cleanChoice(s.timing), field: fieldSize(s.field) };
}
function applyRealSync(state, payload) {
  if (!payload || payload.source !== 'wechat' || !/^[A-Za-z0-9_-]{1,64}$/.test(payload.seasonId || '') ||
      !/^[a-f0-9]{64}$/.test(payload.account || '') || !validDay(seasonDay(payload.date, payload.start)) ||
      !Number.isSafeInteger(payload.steps) || payload.steps < 0) return state;
  const same = state.real && state.real.id === payload.seasonId && state.real.start === payload.start && state.real.account === payload.account;
  const next = same ? state.real : { id: payload.seasonId, start: payload.start, account: payload.account, days: {}, bonus:{}, adCounts:{}, diaries:[] };
  const days = mergeSync(next.days, next, payload);
  return Object.assign({}, state, {
    mode: 'real', real: Object.assign({}, next, { days, exercise:next.exercise||exerciseData(null,next), training:training(next.training,rewardDays(rewardDays(days,(next.exercise||{}).days),next.bonus),next) }),
    replay: state.replay
  });
}

module.exports = { mergeSync, totals, normalizeState, applyRealSync };
