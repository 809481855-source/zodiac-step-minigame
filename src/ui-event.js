const C = require('./core');
const E = require('./week-event');
const BOTS = require('./week-bots');
const { B, R, FS, BTN, NAV, num, ticks } = require('./ui-kit');
const { polygon } = require('./art');
// 赛事存档与流程在 week-store.js，本文件只负责页面绘制。
const { eventInfo, snapshotFor, openEventPrep, startEventRace, lockEventEntry, startFriendRace, createFriendRoom, recordEventResult, recordFriendResult, loadWeekStore, saveWeekStore } = require('./week-store');

const kinds=[['national','全国赛'],['province','省赛'],['daily','日赛'],['friend','好友赛']];
function eventPrimary(ctx, ev) {
  const ready = !!ev.store.ready, done = !!ev.store.result;
  if (ev.status === 'closed') return done ? { label: '查看本周复盘', action: () => ctx.go('review'), kind: 'primary' } : { label: '本周赛事已结束', action: null, kind: 'disabled' };
  if (ev.status === 'upcoming') return ready ? { label: '已就绪 · 修改准备', action: () => openEventPrep(ctx), kind: 'primary' } : { label: '报名并准备', action: () => openEventPrep(ctx), kind: 'primary' };
  if (done) return { label: ctx.simulationHome ? '再跑一场' : '查看本周复盘', action: ctx.simulationHome ? () => startEventRace(ctx) : () => ctx.go('review'), kind: 'primary' };
  if (ready) return { label: '进入本周比赛', action: () => startEventRace(ctx), kind: 'primary' };
  return { label: '报名并准备', action: () => openEventPrep(ctx), kind: 'primary' };
}
function eventPage(ctx, now) {
  const { simulationHome, header, rect, text, rule, pill, button, card, wrap, go, LW } = ctx;
  header('赛事大厅', '每 周 一 赛   /   WEEKLY CUP');
  const ev = eventInfo(ctx, now);
  if (!ev) return;
  const y = 88, { info, store, group, track, status, steps } = ev;
  const ready = !!store.ready, done = !!store.result;
  const board = BOTS.roster(info.key, E.GROUPS.indexOf(group), done ? store.result.ms : null);
  rect(20, y, LW - 40, 202, R.lg, '#fdf4e6', B.line);
  const tag = simulationHome ? (ready ? '已就绪' : '本地模拟赛事') : ready ? '已就绪' : status === 'upcoming' ? '报名中' : status === 'open' ? '开赛中' : '已结束';
  pill(tag, 34, y + 16, tag === '本地模拟赛事' ? 88 : 58, B.blush, B.pink);
  const clock = status === 'sim' ? '模拟 · 随时开赛' : status === 'upcoming' ? '距开赛 ' + E.countdown(info.raceAt - now) : status === 'open' ? '进行中 · 剩 ' + E.countdown(info.raceAt + 6 * 3600000 - now) : '本周已结束';
  text(clock, LW - 36, y + 28, FS.cap, B.dim, true, 'right');
  text(`第 ${info.weekNo} 周 · ${E.TRACKS[track]}`, 36, y + 58, 20, B.pink, true);
  text(`周日 20:00 · 12 道 · 约 60 秒 · 场地 ${ev.field}`, 36, y + 82, FS.cap, B.dim);
  rule(36, y + 96, LW - 36, y + 96, B.line);
  text(`步数分组 · ${group.name}（本周 ${num(steps)} 步）`, 36, y + 114, FS.sub, B.light, true);
  text(done ? `本周最佳 · 第 ${store.result.best} 名 · 奖励已发放` : '奖励：训练点 +1 · 点心 ×1（完赛发放）', 36, y + 136, FS.cap, B.dim);
  const main = eventPrimary(ctx, ev);
  button(main.label, 34, y + 146, LW - 68, BTN.sm, main.action, main.kind);
  // 三个入口卡片统一版式：标题 +22、说明 +46、按钮 +66（高 44），卡片高 122、卡片间距 12。
  const CARD_H = 122, CARD_GAP = 12;
  let cy = 302;
  card(20, cy, LW - 40, CARD_H, R.lg);
  text('本地练习赛 · 虚拟对手', 36, cy + 22, FS.h2, B.light, true);
  text('当前训练数据 · 11 位虚拟对手 · 不计入赛事', 36, cy + 46, FS.cap, B.dim);
  button('开始', 36, cy + 66, LW - 72, BTN.sm, () => { ctx.raceMode = 'practice'; ctx.result = null; go('race'); }, 'outline');
  cy += CARD_H + CARD_GAP;
  card(20, cy, LW - 40, CARD_H, R.lg);
  text(simulationHome ? '好友房 · 本地模拟' : '好友赛 · 线上', 36, cy + 22, FS.h2, B.light, true);
  if (simulationHome) {
    const room = store.friend;
    if (!room) {
      text('6 位房间码 · 最多 12 人 · 成绩不上传', 36, cy + 46, FS.cap, B.dim);
      button('创建好友房', 36, cy + 66, LW - 72, BTN.sm, () => createFriendRoom(ctx), 'primary');
    } else {
      const left = room.at - now;
      text(`房间码 ${room.code} · ${room.seats.length} / 12 已就绪`, 36, cy + 46, FS.cap, B.dim);
      text(left > 0 ? '距开赛 ' + E.countdown(left) : '已到开赛时间', LW - 36, cy + 22, FS.cap, B.dim, true, 'right');
      const bw = (LW - 72 - 10) / 2;
      button(left > 0 ? '立即开赛' : '进入好友赛', 36, cy + 66, bw, BTN.sm, () => startFriendRace(ctx), 'primary');
      button('解散房间', 36 + bw + 10, cy + 66, bw, BTN.sm, () => { ctx.weekCache.data.friend = null; saveWeekStore(ctx); }, 'outline');
    }
  } else {
    text('通过邀请码参加，名次由服务端结算', 36, cy + 46, FS.cap, B.dim);
    button('好友赛 · 线上邀请码', 36, cy + 66, LW - 72, BTN.sm, () => { ctx.eventKind = 'friend'; go('lobby'); }, 'primary');
  }
  cy += CARD_H + CARD_GAP;
  card(20, cy, LW - 40, CARD_H, R.lg);
  text(simulationHome ? '线上赛事 · 正式模式可用' : '线上步数赛事', 36, cy + 22, FS.h2, B.light, true);
  text(simulationHome ? '模拟模式不连接服务，成绩不上传' : '全国赛 / 省赛 / 日赛 · 服务端结算', 36, cy + 46, FS.cap, B.dim);
  button(simulationHome ? '查看赛事说明' : '进入线上赛事', 36, cy + 66, LW - 72, BTN.sm, () => go('lobby'), 'outline');
  cy += CARD_H + CARD_GAP;
  if (done) {
    const groupRank = store.result.groupRank || store.result.rank;
    const groupSize = store.result.groupSize || board.size;
    card(20, cy, LW - 40, 106, R.lg, '#fdf4e6');
    text('本周成绩', 36, cy + 22, FS.h3, B.light, true);
    text(`第 ${store.result.rank} 名 · 同组第 ${groupRank}`, 36, cy + 52, 20, B.pink, true);
    text(`12 道 · ${num(groupSize)} 人参赛 · ${E.TRACKS[store.result.track] || ''}`, 36, cy + 78, FS.cap, B.dim);
    button('查看复盘', LW - 150, cy + 18, 114, BTN.sm, () => go('review'), 'primary');
  } else {
    wrap(ctx.weekNote || '每周日 20:00 自动开赛；开赛前锁定训练、技能与出招快照。', 20, cy + 5, LW - 40, 18, B.dim, FS.cap);
  }
  const by = cy + 122;
  text(`同组排行 · ${group.name}`, 20, by, FS.h2, B.light, true);
  text(`${num(board.size)} 人参赛 · 在线 ${num(board.online)}`, LW - 36, by, FS.cap, B.dim, true, 'right');
  const ROW = 34;
  const listH = 40 + board.top.length * ROW + 30;
  rect(20, by + 18, LW - 40, listH, R.lg, B.panel, B.line);
  board.top.forEach((item, i) => {
    const ty = by + 18 + 28 + i * ROW;
    if (i % 2 === 0) rect(26, ty - 15, LW - 52, 30, R.sm, '#f8f3e8');
    text(String(i + 1).padStart(2, '0'), 36, ty, FS.cap, i < 3 ? B.pink : B.faint, true);
    text(item.name, 64, ty, FS.sub, B.light, true);
    text(item.animal, LW - 200, ty, FS.cap, B.dim);
    text(ticks(item.ms), LW - 130, ty, FS.sub, B.pink, true);
    text(`${num(item.steps)} 步`, LW - 36, ty, FS.cap, B.dim, false, 'right');
  });
  const yourY = by + 18 + 28 + board.top.length * ROW;
  if (done) {
    rect(26, yourY - 15, LW - 52, 30, R.sm, '#fde8f0');
    text(`第 ${store.result.groupRank || store.result.rank} 名`, 36, yourY, FS.cap, B.pink, true);
    text('你', 128, yourY, FS.sub, B.pink, true);
    text(ticks(store.result.ms), LW - 130, yourY, FS.sub, B.pink, true);
    text(`${num(store.result.groupSize || board.size)} 人同组`, LW - 36, yourY, FS.cap, B.dim, false, 'right');
  } else {
    text('你还没参赛 · 完赛后这里显示同组名次', 36, yourY, FS.cap, B.dim);
  }
  const feedTop = by + 18 + listH + 28;
  text('刚刚完赛', 20, feedTop, FS.h2, B.light, true);
  const feed = BOTS.feed(info.key, now, E.GROUPS.indexOf(group));
  // 卡片高度按实际条目数计算，行距 30、上下留白 44/22，避免最后一行被裁掉。
  const feedH = 44 + Math.max(0, feed.length - 1) * 30 + 22;
  rect(20, feedTop + 16, LW - 40, feedH, R.lg, B.panel, B.line);
  feed.forEach((item, i) => {
    text(`「${item.name}」 ${item.animal} · ${ticks(item.ms)}`, 36, feedTop + 44 + i * 30, FS.sub, B.dim);
  });
  // 页面滚动高度按真实排版结果回写，列表人数变化时不会多滚或少滚。
  ctx.eventContentHeight = feedTop + 16 + feedH + 20;
}
function eventPrep(ctx) {
  const { state, header, rect, text, rule, button, choose, show, persist, wrap, LW } = ctx;
  const ev = eventInfo(ctx);
  if (!ev) return;
  const { info, group, track, steps } = ev;
  header('本周赛事 · 赛前准备', `第 ${info.weekNo} 周   /   WEEKLY CUP`);
  const y = 95;
  rect(20, y, LW - 40, 158, R.lg, '#f6f0e3', B.line);
  text(`${E.TRACKS[track]} · ${group.name}`, 36, y + 26, FS.h2, B.light, true);
  text(`本周 ${num(steps)} 步 · 12 道 · 约 60 秒`, 36, y + 50, FS.sub, B.leaf);
  text(ev.status === 'sim' ? '模拟赛 · 随时可开赛' : ev.status === 'upcoming' ? `距开赛 ${E.countdown(info.raceAt - Date.now())}` : '比赛进行中', 36, y + 74, FS.sub, B.dim);
  text(`场地 ${ev.field} · 完赛奖励：训练点 +1 / 点心 ×1`, 36, y + 98, FS.cap, B.dim);
  const edge = 36, span = LW - 72;
  const pts = [[edge, y + 128], [edge + span * .265, y + 120], [LW / 2, y + 124], [edge + span * .735, y + 114], [LW - edge, y + 120]];
  polygon(ctx.g, pts.concat([[LW - edge, y + 148], [edge, y + 148]]), '#e9dfc9');
  for (let i = 1; i < pts.length; i++) rule(...pts[i - 1], ...pts[i], '#a08a60', 1.7);
  C.PHASES.forEach((phase, i) => text(phase, 36 + i * (span / 3), y + 142, FS.cap, B.dim));
  text('01 / 训练能力（比赛时锁定）', 20, 262, FS.body, B.light, true);
  button(`分配训练点 · 剩余 ${ctx.currentTraining().points}`, 20, 279, LW - 40, BTN.md, () => show('training'));
  choose('02 / 出招时机（指定路段自动释放）', C.PHASES, 20, 341, state.timing, i => { state.timing = i; persist(); });
  text('03 / 技能加成（按路段自动生效）', 20, 424, FS.body, B.light, true);
  const bonus = C.skillBonus(state.animal, state.skills) || [0, 0, 0];
  const boxStep = (LW - 40) / 3, boxW = boxStep - 6;
  C.PHASES.forEach((phase, i) => {
    const x = 20 + i * boxStep;
    rect(x, 442, boxW, 44, R.md, B.panel, B.line);
    text(phase, x + boxW / 2, 455, FS.cap, B.dim, false, 'center');
    text(`-${(bonus[i] / 1000).toFixed(2)} 秒`, x + boxW / 2, 474, FS.body, B.leaf, true, 'center');
  });
  button('锁定并报名', 20, 504, LW - 40, BTN.lg, () => lockEventEntry(ctx), 'primary');
  button('返回赛事大厅', 20, 566, LW - 40, BTN.md, () => ctx.go('event'));
  wrap('锁定后使用当前训练、技能与出招快照参赛；成绩只保存在本机，不上传。', 20, 622, LW - 40, 18, B.dim, FS.cap);
}
function reviewPage(ctx) {
  const { header, rect, text, card, button, wrap, go, LW } = ctx;
  const ev = eventInfo(ctx);
  header('赛事复盘', ev ? `第 ${ev.info.weekNo} 周   /   REVIEW` : 'REVIEW');
  const r = ev && ev.store.result;
  const y = 95;
  if (!r) {
    rect(20, y, LW - 40, 150, R.lg, B.panel, B.line);
    text('本周还没有比赛成绩', LW / 2, y + 56, FS.h2, B.light, true, 'center');
    text('完成一场本周赛事后，这里会给出分段与建议。', LW / 2, y + 88, FS.sub, B.dim, false, 'center');
    button('返回赛事大厅', 20, y + 168, LW - 40, BTN.lg, () => go('event'), 'primary');
    return;
  }
  card(20, y, LW - 40, 112, R.lg, '#fdf4e6');
  text(`第 ${r.rank} 名`, 36, y + 36, 30, B.pink, true);
  text(`用时 ${ticks(r.ms)} · 同组第 ${r.groupRank || r.rank} / ${num(r.groupSize || r.field)} 人`, 36, y + 70, FS.sub, B.dim);
  text(`${E.TRACKS[r.track] || ''} · ${r.at ? C.bjDay(r.at) : ''} · 冠军 ${r.winner ? r.winner.animal : ''}`, 36, y + 92, FS.cap, B.dim);
  text('分段耗时', 20, 236, FS.h2, B.light, true);
  (r.splits || []).forEach((ms, i) => {
    const top = 256 + i * 34, best = (r.winner && r.winner.splits && r.winner.splits[i]) || ms;
    rect(20, top, LW - 40, 28, R.sm, '#f8f3e8');
    text(E.PHASES[i], 36, top + 14, FS.sub, B.light, true);
    text(ticks(ms), 196, top + 14, FS.sub, B.pink, true);
    text(`冠军 ${ticks(best)}`, LW - 36, top + 14, FS.cap, B.dim, true, 'right');
  });
  text('关键事件', 20, 380, FS.h2, B.light, true);
  if (!r.events || !r.events.length) text('本场没有超越或被攻击的记录。', 36, 406, FS.sub, B.dim);
  (r.events || []).slice(0, 4).forEach((event, i) => text(`+${(event.at / 1000).toFixed(1)} 秒 · ${event.text}`, 36, 404 + i * 24, FS.sub, B.dim));
  const sy = 506;
  card(20, sy, LW - 40, 96, R.lg, '#f6f0e3');
  text('下周建议', 36, sy + 24, FS.h2, B.light, true);
  wrap(E.suggestionOf(r), 36, sy + 50, LW - 72, 20, B.dim, FS.sub);
  const halfW = (LW - 40 - 12) / 2;
  button('回看本场', 20, 618, halfW, BTN.md, () => { if (ev.store.ready) ctx.startRace(ev.store.ready.snapshot, true, 'event'); }, ev.store.ready ? 'primary' : 'disabled');
  button('返回赛事大厅', 20 + halfW + 12, 618, halfW, BTN.md, () => go('event'));
  button('重跑本周赛事', 20, 674, LW - 40, BTN.md, () => openEventPrep(ctx));
}
function lobby(ctx) {
  const { simulationHome, header, H, rect, wrap, button, card, text, rule, competition, go, kinds: list, eventKind, events, ranking, LW } = ctx;
  if(simulationHome) {
    header('本地模拟赛事','开发模拟 · 不连接网络');
    // 内容块（说明 → 按钮 → 说明卡 → 规则卡，共 386 高）在导航栏上方的可用区域内垂直居中
    const oy=Math.max(0,Math.round((H-NAV-95-386)/2)-71);
    wrap('模拟训练数据与虚拟对手，不上传成绩，不代表真实赛事。',20,166+oy,LW-40,20,B.dim,FS.body);
    button('本地练习赛 · 虚拟对手',20,206+oy,LW-40,BTN.lg,()=>go('race'),'primary');
    card(20,284+oy,LW-40,96);
    wrap('练习赛使用当前训练数据与 11 位虚拟对手，\n不计入真实赛事，也不影响排名。',36,320+oy,LW-72,20,B.dim,FS.sub);
    card(20,402+oy,LW-40,150);
    text('练习赛规则',36,432+oy,FS.h3,B.light,true);
    rule(36,448+oy,LW-36,448+oy,B.line);
    text('① 使用当前训练数据与虚拟对手',36,470+oy,FS.sub,B.dim);
    text('② 比赛结果不计入真实赛事排名',36,498+oy,FS.sub,B.dim);
    text('③ 可随时复看整场比赛',36,526+oy,FS.sub,B.dim);
    return;
  }
  header('赛事大厅','线上步数排行 · 非实时对战');
  rect(20,88,LW-40,75,R.md,'#f2f0e2',B.line);
  text(competition.authenticated?'已连接赛事会话':'未登录 / 未连接赛事服务',36,110,FS.h3,B.leaf,true);
  text(ctx.eventMessage||'仅统计服务端验证的微信运动步数',36,139,FS.cap,B.dim);
  button(ctx.province?'省份：'+ctx.province:'填写省份（首次登记后锁定）',20,175,LW-40,BTN.md,()=>ctx.eventInput('province'));
  button(competition.authenticated?'同步今日微信运动':'授权并登录赛事',20,229,LW-40,BTN.lg,()=>ctx.eventAction(async()=>{const data=await competition.login(ctx.province);ctx.eventMessage=`${data.date} 已同步 ${data.steps} 步。`;await ctx.loadEvents();}),'primary');
  button('本地练习赛 · 虚拟对手，不计入赛事',20,289,LW-40,BTN.md,()=>go('race'),'blue');
  const tabW=(LW-40-3*6)/4;
  list.forEach(([key,label],i)=>button(label,20+i*(tabW+6),343,tabW,BTN.sm,()=>{ctx.eventKind=key;ctx.ranking=null;ctx.scroll=0;},eventKind===key?'primary':'outline'));
  if(ranking) {
    text('已结算排行榜',20,400,FS.h2,B.light,true);
    button('返回列表',LW-140,382,120,BTN.sm,()=>{ctx.ranking=null;ctx.scroll=0;});
    text('仅展示服务器已结算阶段；未结算无排名。',20,430,FS.cap,B.dim);
    if(!ranking.results.length) text('暂无已结算成绩',20,463,FS.body,B.dim);
    ranking.results.forEach((r,i)=>{
      const y=451+i*42;
      rect(20,y,LW-40,36,R.sm,'#f7f1e5');
      text(`第 ${Number(r.stage)+1} 阶段 · ${r.rank} 名`,36,y+18,FS.sub,B.pink,true);
      text(String(r.user_id).slice(0,12)+'…',157,y+18,FS.cap,B.dim);
      text(num(r.score)+' 步',LW-36,y+18,FS.sub,B.light,true,'right');
    });
    return;
  }
  button('刷新赛事',LW-140,388,120,BTN.sm,()=>ctx.eventAction(()=>ctx.loadEvents()));
  text(list.find(k=>k[0]===eventKind)[1]+' / 最近赛事',20,408,FS.h2,B.light,true);
  let y=440;
  if(eventKind==='friend') {
    const bw=(LW-40-10)/2;
    button(ctx.inviteCode?'已输入邀请码':'输入好友邀请码',20,y,bw,BTN.sm,()=>ctx.eventInput('invite'));
    button('接受邀请',20+bw+10,y,bw,BTN.sm,()=>ctx.eventAction(async()=>{await competition.accept(ctx.inviteCode);ctx.inviteCode='';ctx.eventMessage='接受邀请成功，已报名。';}));
    y+=50;
  }
  const eventsList=events.filter(e=>e.kind===eventKind);
  if(!eventsList.length) {wrap(competition.authenticated?'暂无此类赛事，请稍后刷新。':'登录并同步后获取真实赛事；离线不会生成赛事。',20,y+15,LW-40,18,B.dim,FS.sub);y+=50;}
  eventsList.forEach(e=>{
    rect(20,y,LW-40,107,R.lg,B.panel,B.line);
    text(`${list.find(k=>k[0]===e.kind)[1]}${e.province?' · '+e.province:''}${e.day?' · '+e.day:''}`,36,y+20,FS.h3,B.light,true);
    text(`状态：${({open:'报名中',running:'进行中',finished:'已结束'})[e.status]||'未知'} · 已结算 ${e.stage} 阶段`,36,y+42,FS.cap,B.dim);
    button('排行榜',36,y+57,98,BTN.sm,()=>ctx.eventAction(async()=>{const data=await competition.ranking(e.id);if(!Array.isArray(data.results))throw Error('排行榜格式无效。');ctx.ranking=data;ctx.scroll=0;ctx.eventMessage='';}));
    if(e.status==='open') button(e.kind==='friend'?'生成邀请':'报名',144,y+57,98,BTN.sm,()=>ctx.eventAction(async()=>{
      if(e.kind==='friend') {const data=await competition.invite(e.id);if(!data.code)throw Error('未取得邀请码。');if(typeof ctx.wx.setClipboardData==='function')ctx.wx.setClipboardData({data:data.code,success:()=>{ctx.eventMessage='邀请码已复制，有效期 24 小时。';},fail:()=>{ctx.eventMessage='复制失败，请重试。';}});else ctx.eventMessage='当前环境无法复制邀请码。';}
      else {await competition.join(e.id);ctx.eventMessage='报名成功。';}
    }));
    y+=117;
  });
  wrap(ctx.eventMessage||'赛事由服务端创建和结算；省份自报，不验证地理位置。',20,y+12,LW-40,18,B.dim,FS.cap);
}
module.exports = { kinds, eventInfo, snapshotFor, openEventPrep, startEventRace, lockEventEntry, startFriendRace, createFriendRoom, recordEventResult, recordFriendResult, eventPrimary, eventPage, eventPrep, reviewPage, lobby, loadWeekStore, saveWeekStore };
