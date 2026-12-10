const C = require('./core');
const E = require('./week-event');
const BOTS = require('./week-bots');
const { B, R, FS, BTN, NAV, num, ticks, trackPreview } = require('./ui-kit');
const { polygon } = require('./art');

const kinds=[['national','全国赛'],['province','省赛'],['daily','日赛'],['friend','好友赛']];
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
function eventPrimary(ctx, ev) {
  const ready = !!ev.store.ready, done = !!ev.store.result;
  if (ev.status === 'closed') return done ? { label: '查看本周复盘', action: () => ctx.go('review'), kind: 'primary' } : { label: '本周赛事已结束', action: null, kind: 'disabled' };
  if (ev.status === 'upcoming') return ready ? { label: '已就绪 · 修改准备', action: () => openEventPrep(ctx), kind: 'primary' } : { label: '报名并准备', action: () => openEventPrep(ctx), kind: 'primary' };
  if (done) return { label: ctx.simulationHome ? '再跑一场' : '查看本周复盘', action: ctx.simulationHome ? () => startEventRace(ctx) : () => ctx.go('review'), kind: 'primary' };
  if (ready) return { label: '进入本周比赛', action: () => startEventRace(ctx), kind: 'primary' };
  return { label: '报名并准备', action: () => openEventPrep(ctx), kind: 'primary' };
}
function eventPage(ctx, now) {
  const { simulationHome, header, rect, text, rule, pill, button, card, wrap, go } = ctx;
  header('赛事大厅', '每 周 一 赛   /   WEEKLY CUP');
  const ev = eventInfo(ctx, now);
  if (!ev) return;
  const y = 88, { info, store, group, track, status, steps } = ev;
  const ready = !!store.ready, done = !!store.result;
  const board = BOTS.roster(info.key, E.GROUPS.indexOf(group), done ? store.result.ms : null);
  rect(20, y, 350, 196, R.lg, '#fdf4e6', B.line);
  const tag = simulationHome ? (ready ? '已就绪' : '本地模拟赛事') : ready ? '已就绪' : status === 'upcoming' ? '报名中' : status === 'open' ? '开赛中' : '已结束';
  pill(tag, 34, y + 16, tag === '本地模拟赛事' ? 88 : 58, B.blush, B.pink);
  const clock = status === 'sim' ? '模拟 · 随时开赛' : status === 'upcoming' ? '距开赛 ' + E.countdown(info.raceAt - now) : status === 'open' ? '进行中 · 剩 ' + E.countdown(info.raceAt + 6 * 3600000 - now) : '本周已结束';
  text(clock, 354, y + 28, 11, B.dim, true, 'right');
  text(`第 ${info.weekNo} 周 · ${E.TRACKS[track]}`, 36, y + 56, 19, B.pink, true);
  text(`周日 20:00 · 12 道 · 约 60 秒 · 场地 ${ev.field}`, 36, y + 78, 11, B.dim);
  rule(36, y + 90, 354, y + 90, B.line);
  text(`步数分组 · ${group.name}（本周 ${num(steps)} 步）`, 36, y + 108, 13, B.light, true);
  text(done ? `本周最佳 · 第 ${store.result.best} 名 · 奖励已发放` : '奖励：训练点 +1 · 点心 ×1（完赛发放）', 36, y + 128, 11, B.dim);
  const main = eventPrimary(ctx, ev);
  button(main.label, 34, y + 140, 322, 44, main.action, main.kind);
  button('本地练习赛 · 虚拟对手，不计入赛事', 20, 289, 350, BTN.md, () => { ctx.raceMode = 'practice'; ctx.result = null; go('race'); });
  const fy = 341;
  card(20, fy, 350, 132, R.lg);
  text(simulationHome ? '好友房 · 本地模拟' : '好友赛 · 线上', 36, fy + 22, FS.h2, B.light, true);
  if (simulationHome) {
    const room = store.friend;
    if (!room) {
      text('6 位房间码 · 最多 12 人 · 成绩不上传', 36, fy + 46, 11, B.dim);
      button('创建好友房', 36, fy + 64, 318, 40, () => createFriendRoom(ctx), 'primary');
    } else {
      text(`房间码 ${room.code}`, 36, fy + 46, 15, B.pink, true);
      const left = room.at - now;
      text(left > 0 ? '距开赛 ' + E.countdown(left) : '已到开赛时间', 354, fy + 46, 11, B.dim, true, 'right');
      const mate = room.seats[1] ? room.seats[1].name.slice(0, 6) : '';
      text(`${room.seats.length} / 12 已就绪${mate ? ` · ${mate} 等` : ''}${room.result ? ` · 上局第 ${room.result.rank} 名` : ''}`, 36, fy + 66, 11, B.dim);
      button(left > 0 ? '立即开赛' : '进入好友赛', 36, fy + 84, 150, 40, () => startFriendRace(ctx), 'primary');
      button('解散房间', 196, fy + 84, 158, 40, () => { ctx.weekCache.data.friend = null; saveWeekStore(ctx); }, 'outline');
    }
  } else {
    text('通过邀请码参加，名次由服务端结算', 36, fy + 46, 11, B.dim);
    button('好友赛 · 线上邀请码', 36, fy + 68, 318, 40, () => { ctx.eventKind = 'friend'; go('lobby'); }, 'primary');
  }
  card(20, 485, 350, 96, R.lg);
  text(simulationHome ? '线上赛事 · 正式模式可用' : '线上步数赛事', 36, 507, FS.h2, B.light, true);
  text(simulationHome ? '模拟模式不连接服务，成绩不上传' : '全国赛 / 省赛 / 日赛 · 服务端结算', 36, 529, 11, B.dim);
  button(simulationHome ? '查看赛事说明' : '进入线上赛事', 36, 543, 318, 38, () => go('lobby'), 'outline');
  if (done) {
    const groupRank = store.result.groupRank || store.result.rank;
    const groupSize = store.result.groupSize || board.size;
    card(20, 593, 350, 96, R.lg, '#fdf4e6');
    text('本周成绩', 36, 615, FS.h3, B.light, true);
    text(`第 ${store.result.rank} 名 · 同组第 ${groupRank}`, 36, 641, 18, B.pink, true);
    text(`12 道 · ${num(groupSize)} 人参赛 · ${E.TRACKS[store.result.track] || ''}`, 36, 665, 11, B.dim);
    button('查看复盘', 246, 611, 108, 40, () => go('review'), 'primary');
  } else {
    wrap(ctx.weekNote || '每周日 20:00 自动开赛；开赛前锁定训练、技能与出招快照。', 20, 593, 350, 18, B.dim, FS.cap);
  }
  const by = 705;
  text(`同组排行 · ${group.name}`, 20, by, FS.h2, B.light, true);
  text(`${num(board.size)} 人参赛 · 在线 ${num(board.online)}`, 354, by, FS.cap, B.dim, true, 'right');
  const listH = 40 + board.top.length * 30 + 30;
  rect(20, by + 18, 350, listH, R.lg, B.panel, B.line);
  board.top.forEach((item, i) => {
    const ty = by + 18 + 26 + i * 30;
    if (i % 2 === 0) rect(26, ty - 13, 338, 26, R.sm, '#f8f3e8');
    text(String(i + 1).padStart(2, '0'), 36, ty, FS.cap, i < 3 ? B.pink : B.faint, true);
    text(item.name, 64, ty, FS.cap, B.light);
    text(item.animal, 196, ty, FS.cap, B.dim);
    text(ticks(item.ms), 264, ty, FS.cap, B.pink, true);
    text(`${num(item.steps)} 步`, 354, ty, FS.cap, B.dim, false, 'right');
  });
  const yourY = by + 18 + 26 + board.top.length * 30;
  if (done) {
    rect(26, yourY - 13, 338, 26, R.sm, '#fde8f0');
    text(`第 ${store.result.groupRank || store.result.rank} 名`, 36, yourY, FS.cap, B.pink, true);
    text('你', 128, yourY, FS.cap, B.pink, true);
    text(ticks(store.result.ms), 264, yourY, FS.cap, B.pink, true);
    text(`${num(store.result.groupSize || board.size)} 人同组`, 354, yourY, FS.cap, B.dim, false, 'right');
  } else {
    text('你还没参赛 · 完赛后这里显示同组名次', 36, yourY, FS.cap, B.dim);
  }
  const feedTop = by + 18 + listH + 26;
  text('刚刚完赛', 20, feedTop, FS.h2, B.light, true);
  const feed = BOTS.feed(info.key, now, E.GROUPS.indexOf(group));
  rect(20, feedTop + 16, 350, 96, R.lg, B.panel, B.line);
  feed.forEach((item, i) => {
    text(`「${item.name}」 ${item.animal} · ${ticks(item.ms)}`, 36, feedTop + 40 + i * 26, FS.sub, B.dim);
  });
}
function eventPrep(ctx) {
  const { state, header, rect, text, rule, button, choose, show, persist, wrap } = ctx;
  const ev = eventInfo(ctx);
  if (!ev) return;
  const { info, group, track, steps } = ev;
  header('本周赛事 · 赛前准备', `第 ${info.weekNo} 周   /   WEEKLY CUP`);
  const y = 95;
  rect(20, y, 350, 158, R.lg, '#f6f0e3', B.line);
  text(`${E.TRACKS[track]} · ${group.name}`, 36, y + 26, FS.h2, B.light, true);
  text(`本周 ${num(steps)} 步 · 12 道 · 约 60 秒`, 36, y + 50, FS.sub, B.leaf);
  text(ev.status === 'sim' ? '模拟赛 · 随时可开赛' : ev.status === 'upcoming' ? `距开赛 ${E.countdown(info.raceAt - Date.now())}` : '比赛进行中', 36, y + 74, FS.sub, B.dim);
  text(`场地 ${ev.field} · 完赛奖励：训练点 +1 / 点心 ×1`, 36, y + 98, FS.cap, B.dim);
  const pts = [[36, y + 128], [120, y + 120], [195, y + 124], [270, y + 114], [354, y + 120]];
  polygon(ctx.g, pts.concat([[354, y + 148], [36, y + 148]]), '#e9dfc9');
  for (let i = 1; i < pts.length; i++) rule(...pts[i - 1], ...pts[i], '#a08a60', 1.7);
  C.PHASES.forEach((phase, i) => text(phase, 36 + i * 110, y + 142, FS.cap, B.dim));
  text('01 / 训练能力（比赛时锁定）', 20, 262, FS.body, B.light, true);
  button(`分配训练点 · 剩余 ${ctx.currentTraining().points}`, 20, 279, 350, BTN.md, () => show('training'));
  choose('02 / 出招时机（指定路段自动释放）', C.PHASES, 20, 341, state.timing, i => { state.timing = i; persist(); });
  text('03 / 技能加成（按路段自动生效）', 20, 424, FS.body, B.light, true);
  const bonus = C.skillBonus(state.animal, state.skills) || [0, 0, 0];
  C.PHASES.forEach((phase, i) => {
    const x = 20 + i * 118;
    rect(x, 442, 112, 44, R.md, B.panel, B.line);
    text(phase, x + 56, 455, FS.cap, B.dim, false, 'center');
    text(`-${(bonus[i] / 1000).toFixed(2)} 秒`, x + 56, 474, FS.body, B.leaf, true, 'center');
  });
  button('锁定并报名', 20, 504, 350, BTN.lg, () => lockEventEntry(ctx), 'primary');
  button('返回赛事大厅', 20, 566, 350, BTN.md, () => ctx.go('event'));
  wrap('锁定后使用当前训练、技能与出招快照参赛；成绩只保存在本机，不上传。', 20, 622, 350, 18, B.dim, FS.cap);
}
function reviewPage(ctx) {
  const { header, rect, text, card, button, wrap, go } = ctx;
  const ev = eventInfo(ctx);
  header('赛事复盘', ev ? `第 ${ev.info.weekNo} 周   /   REVIEW` : 'REVIEW');
  const r = ev && ev.store.result;
  const y = 95;
  if (!r) {
    rect(20, y, 350, 150, R.lg, B.panel, B.line);
    text('本周还没有比赛成绩', 195, y + 56, FS.h2, B.light, true, 'center');
    text('完成一场本周赛事后，这里会给出分段与建议。', 195, y + 88, FS.sub, B.dim, false, 'center');
    button('返回赛事大厅', 20, y + 168, 350, BTN.lg, () => go('event'), 'primary');
    return;
  }
  card(20, y, 350, 112, R.lg, '#fdf4e6');
  text(`第 ${r.rank} 名`, 36, y + 36, 30, B.pink, true);
  text(`用时 ${ticks(r.ms)} · 同组第 ${r.groupRank || r.rank} / ${num(r.groupSize || r.field)} 人`, 36, y + 70, FS.sub, B.dim);
  text(`${E.TRACKS[r.track] || ''} · ${r.at ? C.bjDay(r.at) : ''} · 冠军 ${r.winner ? r.winner.animal : ''}`, 36, y + 92, FS.cap, B.dim);
  text('分段耗时', 20, 236, FS.h2, B.light, true);
  (r.splits || []).forEach((ms, i) => {
    const top = 256 + i * 34, best = (r.winner && r.winner.splits && r.winner.splits[i]) || ms;
    rect(20, top, 350, 28, R.sm, '#f8f3e8');
    text(E.PHASES[i], 36, top + 14, FS.sub, B.light, true);
    text(ticks(ms), 196, top + 14, FS.sub, B.pink, true);
    text(`冠军 ${ticks(best)}`, 354, top + 14, FS.cap, B.dim, true, 'right');
  });
  text('关键事件', 20, 380, FS.h2, B.light, true);
  if (!r.events || !r.events.length) text('本场没有超越或被攻击的记录。', 36, 406, FS.sub, B.dim);
  (r.events || []).slice(0, 4).forEach((event, i) => text(`+${(event.at / 1000).toFixed(1)} 秒 · ${event.text}`, 36, 404 + i * 24, FS.sub, B.dim));
  const sy = 506;
  card(20, sy, 350, 96, R.lg, '#f6f0e3');
  text('下周建议', 36, sy + 24, FS.h2, B.light, true);
  wrap(E.suggestionOf(r), 36, sy + 50, 318, 20, B.dim, FS.sub);
  button('回看本场', 20, 618, 169, BTN.md, () => { if (ev.store.ready) ctx.startRace(ev.store.ready.snapshot, true, 'event'); }, ev.store.ready ? 'primary' : 'disabled');
  button('返回赛事大厅', 201, 618, 169, BTN.md, () => go('event'));
  button('重跑本周赛事', 20, 674, 350, BTN.md, () => openEventPrep(ctx));
}
function lobby(ctx) {
  const { simulationHome, header, H, rect, wrap, button, card, text, rule, competition, go, kinds: list, eventKind, events, ranking } = ctx;
  if(simulationHome) {
    header('本地模拟赛事','开发模拟 · 不连接网络');
    // 内容块（说明 → 按钮 → 说明卡 → 规则卡，共 386 高）在导航栏上方的可用区域内垂直居中
    const oy=Math.max(0,Math.round((H-NAV-95-386)/2)-71);
    wrap('模拟训练数据与虚拟对手，不上传成绩，不代表真实赛事。',20,166+oy,350,20,B.dim,FS.body);
    button('本地练习赛 · 虚拟对手',20,206+oy,350,BTN.lg,()=>go('race'),'primary');
    card(20,284+oy,350,96);
    wrap('练习赛使用当前训练数据与 11 位虚拟对手，\n不计入真实赛事，也不影响排名。',36,320+oy,318,20,B.dim,FS.sub);
    card(20,402+oy,350,150);
    text('练习赛规则',36,432+oy,FS.h3,B.light,true);
    rule(36,448+oy,354,448+oy,B.line);
    text('① 使用当前训练数据与虚拟对手',36,470+oy,FS.sub,B.dim);
    text('② 比赛结果不计入真实赛事排名',36,498+oy,FS.sub,B.dim);
    text('③ 可随时复看整场比赛',36,526+oy,FS.sub,B.dim);
    return;
  }
  header('赛事大厅','线上步数排行 · 非实时对战');
  rect(20,88,350,75,R.md,'#f2f0e2',B.line);
  text(competition.authenticated?'已连接赛事会话':'未登录 / 未连接赛事服务',36,110,FS.h3,B.leaf,true);
  text(ctx.eventMessage||'仅统计服务端验证的微信运动步数',36,139,FS.cap,B.dim);
  button(ctx.province?'省份：'+ctx.province:'填写省份（首次登记后锁定）',20,175,350,BTN.md,()=>ctx.eventInput('province'));
  button(competition.authenticated?'同步今日微信运动':'授权并登录赛事',20,229,350,BTN.lg,()=>ctx.eventAction(async()=>{const data=await competition.login(ctx.province);ctx.eventMessage=`${data.date} 已同步 ${data.steps} 步。`;await ctx.loadEvents();}),'primary');
  button('本地练习赛 · 虚拟对手，不计入赛事',20,289,350,BTN.md,()=>go('race'),'blue');
  list.forEach(([key,label],i)=>button(label,20+i*89,343,83,BTN.sm,()=>{ctx.eventKind=key;ctx.ranking=null;ctx.scroll=0;},eventKind===key?'primary':'outline'));
  if(ranking) {
    text('已结算排行榜',20,400,FS.h2,B.light,true);
    button('返回列表',250,382,120,BTN.sm,()=>{ctx.ranking=null;ctx.scroll=0;});
    text('仅展示服务器已结算阶段；未结算无排名。',20,430,FS.cap,B.dim);
    if(!ranking.results.length) text('暂无已结算成绩',20,463,FS.body,B.dim);
    ranking.results.forEach((r,i)=>{
      const y=451+i*42;
      rect(20,y,350,36,R.sm,'#f7f1e5');
      text(`第 ${Number(r.stage)+1} 阶段 · ${r.rank} 名`,36,y+18,FS.sub,B.pink,true);
      text(String(r.user_id).slice(0,12)+'…',157,y+18,FS.cap,B.dim);
      text(num(r.score)+' 步',354,y+18,FS.sub,B.light,true,'right');
    });
    return;
  }
  button('刷新赛事',250,388,120,BTN.sm,()=>ctx.eventAction(()=>ctx.loadEvents()));
  text(list.find(k=>k[0]===eventKind)[1]+' / 最近赛事',20,408,FS.h2,B.light,true);
  let y=440;
  if(eventKind==='friend') {
    button(ctx.inviteCode?'已输入邀请码':'输入好友邀请码',20,y,170,BTN.sm,()=>ctx.eventInput('invite'));
    button('接受邀请',200,y,170,BTN.sm,()=>ctx.eventAction(async()=>{await competition.accept(ctx.inviteCode);ctx.inviteCode='';ctx.eventMessage='接受邀请成功，已报名。';}));
    y+=50;
  }
  const eventsList=events.filter(e=>e.kind===eventKind);
  if(!eventsList.length) {wrap(competition.authenticated?'暂无此类赛事，请稍后刷新。':'登录并同步后获取真实赛事；离线不会生成赛事。',20,y+15,350,18,B.dim,FS.sub);y+=50;}
  eventsList.forEach(e=>{
    rect(20,y,350,107,R.lg,B.panel,B.line);
    text(`${list.find(k=>k[0]===e.kind)[1]}${e.province?' · '+e.province:''}${e.day?' · '+e.day:''}`,36,y+20,FS.h3,B.light,true);
    text(`状态：${({open:'报名中',running:'进行中',finished:'已结束'})[e.status]||'未知'} · 已结算 ${e.stage} 阶段`,36,y+42,FS.cap,B.dim);
    button('排行榜',36,y+57,98,BTN.sm,()=>ctx.eventAction(async()=>{const data=await competition.ranking(e.id);if(!Array.isArray(data.results))throw Error('排行榜格式无效。');ctx.ranking=data;ctx.scroll=0;ctx.eventMessage='';}));
    if(e.status==='open') button(e.kind==='friend'?'生成邀请':'报名',144,y+57,98,BTN.sm,()=>ctx.eventAction(async()=>{
      if(e.kind==='friend') {const data=await competition.invite(e.id);if(!data.code)throw Error('未取得邀请码。');if(typeof ctx.wx.setClipboardData==='function')ctx.wx.setClipboardData({data:data.code,success:()=>{ctx.eventMessage='邀请码已复制，有效期 24 小时。';},fail:()=>{ctx.eventMessage='复制失败，请重试。';}});else ctx.eventMessage='当前环境无法复制邀请码。';}
      else {await competition.join(e.id);ctx.eventMessage='报名成功。';}
    }));
    y+=117;
  });
  wrap(ctx.eventMessage||'赛事由服务端创建和结算；省份自报，不验证地理位置。',20,y+12,350,18,B.dim,FS.cap);
}
module.exports = { kinds, eventInfo, snapshotFor, openEventPrep, startEventRace, lockEventEntry, startFriendRace, createFriendRoom, recordEventResult, recordFriendResult, eventPrimary, eventPage, eventPrep, reviewPage, lobby, loadWeekStore, saveWeekStore };
