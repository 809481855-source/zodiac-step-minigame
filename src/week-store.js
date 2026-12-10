// 每周赛事的本地存档与流程：报名锁定、好友房、完赛记录与奖励发放。
// 只负责数据，不做任何绘制；页面渲染仍留在 ui-event.js。
const C = require('./core');
const E = require('./week-event');
const BOTS = require('./week-bots');
const { trackPreview } = require('./ui-kit');

// ===== 每周赛事（本地成绩，不上传） =====
const weekStoreKey = ctx => 'zodiac-week-event-v1:' + (ctx.simulationHome ? 'sim' : 'formal') + ':' + ctx.state.mode;
const validWeekStore = value => !!value && typeof value === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(value.week || '');
function loadWeekStore(ctx, info) {
  const key = weekStoreKey(ctx);
  const { wx } = ctx;
  if (ctx.weekCache.key !== key) {
    let raw = null;
    try { raw = wx.getStorageSync(key); } catch (_) {}
    ctx.weekCache = { key, data: validWeekStore(raw) ? raw : { week: info ? info.key : '', ready: null, result: null, friend: null } };
  }
  if (info && ctx.weekCache.data.week !== info.key) ctx.weekCache.data = { week: info.key, ready: null, result: null, friend: null };
  return ctx.weekCache.data;
}
function saveWeekStore(ctx) {
  try { ctx.wx.setStorageSync(ctx.weekCache.key, ctx.weekCache.data); ctx.weekNote = ''; }
  catch (_) { ctx.weekNote = '本机存储不可用，赛事准备只保留在本次会话。'; }
}
function eventInfo(ctx, now = Date.now()) {
  const info = E.weekInfo(C.bjDay(now));
  if (!info) return null;
  const store = loadWeekStore(ctx, info);
  if (store.ready && store.ready.week !== info.key) store.ready = null;
  if (store.result && store.result.week !== info.key) store.result = null;
  if (store.friend && store.friend.week !== info.key) store.friend = null;
  const steps = E.weeklySteps(ctx.active().days || {}, info.key);
  return { info, store, steps, group: E.groupFor(steps), track: E.trackIndex(info.key), field: E.fieldState(info.key), status: ctx.simulationHome ? 'sim' : E.statusAt(now, info.raceAt) };
}
const snapshotFor = (ctx, track) => ({ ...C.standardSnapshot({ animal: ctx.state.animal, mode: ctx.state.mode, total: 0, noQi: true, train: ctx.state.train, timing: ctx.state.timing, color: ctx.state.color, attributes: C.trainWithSkin(ctx.state, ctx.currentTraining().attributes), skills: ctx.state.skills, laneSeed: Math.floor(Math.random() * 4294967296) }), track: Number.isInteger(track) ? track : (trackPreview ?? 0) });
function openEventPrep(ctx) { ctx.raceMode = 'event'; ctx.result = null; ctx.scroll = 0; ctx.go('race'); }
function startEventRace(ctx) {
  const ev = eventInfo(ctx);
  if (!ev) return;
  if (!ev.store.ready) { openEventPrep(ctx); return; }
  ctx.startRace(ev.store.ready.snapshot, false, 'event');
}
function lockEventEntry(ctx) {
  const ev = eventInfo(ctx);
  if (!ev || ev.status === 'closed') return;
  ctx.weekCache.data.ready = { week: ev.info.key, track: ev.track, at: Date.now(), snapshot: snapshotFor(ctx, ev.track) };
  saveWeekStore(ctx);
  ctx.sound.play('confirm');
  ctx.go('event');
}
function startFriendRace(ctx) {
  const ev = eventInfo(ctx);
  if (!ev || !ev.store.friend) return;
  ctx.weekNote = '';
  ctx.startRace(snapshotFor(ctx, ev.track), false, 'friend');
}
function createFriendRoom(ctx) {
  const ev = eventInfo(ctx);
  if (!ev) return;
  const seats = [{ name: '你', animal: ctx.state.animal }, ...BOTS.mates(ev.info.key, E.GROUPS.indexOf(ev.group), 11)];
  ctx.weekCache.data.friend = { week: ev.info.key, code: E.roomCode(Date.now()), at: Date.now() + 10 * 60000, seats, result: null };
  saveWeekStore(ctx);
  ctx.sound.play('confirm');
}
function recordEventResult(ctx) {
  const info = E.weekInfo(C.bjDay(Date.now()));
  if (!info) return;
  const store = loadWeekStore(ctx, info);
  const review = E.reviewOf(ctx.result, ctx.cues);
  if (!review) return;
  const first = !(store.result && store.result.week === info.key);
  const best = first ? review.rank : Math.min(store.result.best || 99, review.rank);
  const ev = eventInfo(ctx);
  const board = ev ? BOTS.roster(ev.info.key, E.GROUPS.indexOf(ev.group), review.ms) : null;
  store.result = { ...review, week: info.key, at: Date.now(), track: ctx.result.snapshot.track, best, groupRank: board ? board.myRank : review.rank, groupSize: board ? board.size : 0 };
  saveWeekStore(ctx);
  if (first) grantEventReward(ctx);
}
// 完赛奖励：每周首场发放 1 训练点与 1 份随机点心，模拟模式只写模拟存档。
function grantEventReward(ctx) {
  const { state, simulation, simulationHome, persist } = ctx;
  if (simulationHome) {
    simulation.training = { ...simulation.training, points: Math.min(100000, (simulation.training.points || 0) + 1) };
  } else {
    const bucket = state[state.mode];
    bucket.training = { ...bucket.training, points: Math.min(100000, (bucket.training.points || 0) + 1) };
  }
  const snack = C.SNACKS[Math.floor(Math.random() * C.SNACKS.length)];
  state.snacks = { ...state.snacks, [snack]: Math.min(1000000, (state.snacks[snack] || 0) + 1) };
  persist();
  ctx.weekNote = `完赛奖励已发放：训练点 +1 · ${snack} ×1`;
}
function recordFriendResult(ctx) {
  const info = E.weekInfo(C.bjDay(Date.now()));
  if (!info) return;
  const store = loadWeekStore(ctx, info);
  const review = E.reviewOf(ctx.result, ctx.cues);
  if (!review || !store.friend) return;
  store.friend.result = { rank: review.rank, ms: review.ms, at: Date.now() };
  saveWeekStore(ctx);
}

module.exports = { loadWeekStore, saveWeekStore, eventInfo, snapshotFor, openEventPrep, startEventRace, lockEventEntry, startFriendRace, createFriendRoom, recordEventResult, recordFriendResult };
