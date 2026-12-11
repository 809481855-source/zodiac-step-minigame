const C = require('./core');
const { cameraPlan, raceFrame, stages: raceStages } = require('./race-camera');
const { paintCourse } = require('./race-track');
const { layoutDialogue } = require('./race-dialogue');
const BOTS = require('./week-bots');
const E = require('./week-event');
const { W, B, FS, BTN, ticks, num } = require('./ui-kit');
const { ellipse, diamond, polygon, palette } = require('./art');
const { eventInfo, eventPrep } = require('./ui-event');

const laneInk={you:B.pink,wind:B.leaf,ridge:'#9c4845',moon:'#6f5596'};
const inkPool=['#445e81','#885a36','#65558d','#5f6730','#805126','#426b77','#3f6d50','#875a86','#3a647b','#755378','#7f684d','#905259'];
const runnerInk = r => laneInk[r.id] || inkPool[C.ZODIAC.indexOf(r.animal)] || B.dim;
const rankNum = n => String(n).padStart(2,'0');
const clamp = (n,a=0,b=1) => Math.max(a,Math.min(b,n));
const ease = t => { const u=clamp(t);return u*u*(3-2*u); };
const startCount = t => Math.ceil(-t/970);
function standings(ctx, r, y) {
  const { state, text, rect, g, fontFamily, LW } = ctx;
  text('终点排名 / 分段耗时',20,y,FS.h3,B.light,true);
  r.ranks.forEach((runner,i)=>{
    const top=y+14+i*34;
    rect(20,top,LW-40,30,10,runner.id==='you'?'#f9e8ef':'#f8f3e8');
    text(rankNum(i+1),36,top+15,FS.sub,runnerInk(runner),true);
    const name=runner.id==='you'?`${state.name} · ${runner.animal}`:runner.name;
    g.font='bold '+FS.body+'px '+fontFamily;
    let shortened=name;
    while(shortened && g.measureText(shortened+(shortened===name?'':'…')).width>84) shortened=Array.from(shortened).slice(0,-1).join('');
    text(shortened+(shortened===name?'':'…'),60,top+15,FS.body,B.light,true);
    text(runner.splits.map(ticks).join(' / '),148,top+15,FS.sub,B.dim);
    text(ticks(runner.ms),LW-36,top+15,FS.h3,runnerInk(runner),true,'right');
  });
}
function grassRace(ctx, raceTime) {
  const { result, plan, dialogue, cues, raceMode, isReplay, sound, audio, wx, H, rect, text, rule, draw, g, button, bar, LW } = ctx;
  const raceH=Math.max(620,H), fit=Math.min(1,H/raceH), left=Math.max(0,(LW-LW*fit)/2);
  g.save();g.translate(left,0);g.scale(fit,fit);ctx.hitScale=fit;ctx.hitX=left;
  const elapsed=Math.max(0,raceTime), staging=raceTime<0;
  const order=C.liveStandings(result,elapsed), you=order.find(n=>n.runner.id==='you');
  const field=result.runners.length, many=field>6;
  const display=elapsed===0?order.slice().sort((a,b)=>a.number-b.number):order;
  const panelH=many?86:67, progressY=panelH-7, captionY=raceH-58;
  const shot=raceFrame(result,plan,order,raceTime,LW,raceH,{top:panelH+52,bottom:captionY-5});
  audio.update(shot.camera.stage,Date.now(),shot.camera.target);
  // 起跑发令：倒数三声提示后接枪声，进入比赛音乐
  if(raceTime<0) { const count=startCount(raceTime);if(count!==ctx.stagingCount) {ctx.stagingCount=count;sound.play('countdown');} }
  else if(!ctx.gunFired) {ctx.gunFired=true;sound.play('gun');sound.music('race');}
  // 进入冲刺（冲锋）阶段：镲片过门 + 切到高潮段音乐
  if(!ctx.chargeStarted && raceTime>=0 && shot.camera.stage==='sprint') {ctx.chargeStarted=true;sound.play('crash');sound.music('raceCharge');}
  paintCourse({g,rect,text,rule,draw,ellipse,polygon,runnerInk},shot,{w:LW,h:raceH},raceTime,field,result.snapshot.track);
  for(const bubble of layoutDialogue(dialogue,shot,raceTime,LW,panelH+94,captionY-8)) {
    rect(bubble.x,bubble.y,bubble.w,bubble.h,8,'#ffffff','#292929');
    text(bubble.text,bubble.x+bubble.w/2,bubble.y+bubble.h/2,12,'#111111',true,'center');
    polygon(g,[[bubble.anchorX-4,bubble.y+bubble.h-1],[bubble.anchorX+4,bubble.y+bubble.h-1],[bubble.anchorX,bubble.anchorY]],'#ffffff');
  }
  rect(10,10,LW-20,panelH,16,'#fffffff4');
  const event=isReplay?`${raceMode==='event'?'本周赛事':raceMode==='friend'?'好友房':'本地练习赛'} · 回放`:raceMode==='event'?'本周赛事 · 虚拟对手':raceMode==='friend'?'好友房 · 本地模拟':'本地练习赛 · 虚拟对手';
  text(event,19,20,11,B.light,true);
  const segment=staging?'即将发令 / 计时未开始':you.phase===3?'你已冲线':`第 ${you.phase+1} 段 / ${C.PHASES[you.phase]}`;
  text(segment,LW-96,20,11,B.dim,true,'right');
  text(ticks(Math.min(elapsed,result.duration)),LW-19,20,15,B.light,true,'right');
  const youRank=order.findIndex(q=>q.runner.id==='you')+1;
  if(ctx.lastYouRank && youRank<ctx.lastYouRank && elapsed>0) ctx.rankGlow=Date.now();
  ctx.lastYouRank=youRank;
  const glow=Date.now()-ctx.rankGlow<700;
  // 顶部只显示赛道编号：圆形号码，自己的赛道加粗并套高亮环（每行 6 个）
  const slot=(LW-36)/6;
  display.forEach((q,i)=>{
    const cx=18+slot*(i%6)+slot/2, cy=31+Math.floor(i/6)*24, you=q.runner.id==='you';
    if(you){
      if(glow)ellipse(g,cx,cy,18,18,'#f2cd74cc');
      ellipse(g,cx,cy,14,14,'#e5abc4');
    }
    ellipse(g,cx,cy,you?12:10.5,you?12:10.5,runnerInk(q.runner));
    text(String(q.number),cx,cy,you?14:13,'#ffffff',true,'center');
  });
  const barX=90, barW=LW-180;
  text(elapsed===0?'出发编号':'实时名次',19,progressY,11,'#46624c',true);
  bar(barX,progressY-3,barW,6,you.progress,'#6e9c72');
  for(const u of [1/3,2/3]) ellipse(g,barX+barW*u,progressY,2,2,'#ffffffcc');
  ellipse(g,barX+barW*you.progress,progressY,4,4,'#466a55');
  text(Math.floor(you.progress*100)+'%',LW-19,progressY,11,'#46624c',true,'right');
  // 进度条可拖动回看：拖动时冻结画面，松手后从该位置继续。
  const seekBase=ctx.hitX+barX*ctx.hitScale, seekSpan=barW*ctx.hitScale;
  ctx.seekZone={x:seekBase-10*ctx.hitScale,y:(progressY-14)*ctx.hitScale,w:seekSpan+20*ctx.hitScale,h:32*ctx.hitScale,at:vx=>clamp((vx-seekBase)/seekSpan)};
  const y=panelH+13;
  button('跳过 ›',LW-90,y,80,37,()=>ctx.finishRace(),'outline',FS.h3);
  button(audio.isMuted()?'音效关':'音效开',LW-90,y+45,80,37,()=>{audio.setMuted(!audio.isMuted());try {wx.setStorageSync('zodiac-audio-muted',audio.isMuted());} catch (_) {}},'outline',FS.h3);
  const count=startCount(raceTime), stage=shot.camera.stage;
  const cue=stage==='player'&&cues.find(e=>elapsed>=e.at&&elapsed<e.at+1150);
  const activeAttacks=result.attacks?result.attacks.filter(e=>elapsed>=e.at&&elapsed<e.at+2200):[];
  const attack=activeAttacks.length?activeAttacks[Math.floor((elapsed-activeAttacks[0].at)/500)%activeAttacks.length]:null;
  const ownJump=shot.runners.find(q=>q.runner.id==='you').jump;
  const boxW=LW-151;
  if(staging||raceTime<480) {
    rect(11,y,boxW,44,13,staging?'#29463a':'#f9ecd0');
    text(staging?count:'开跑！',26,y+22,22,staging?'#fff6d5':'#654924',true);
    text(staging?'起跑线就位':'计时已开始',LW-156,y+22,12,staging?'#ebf3d4':'#654924',true,'right');
  } else if(shot.camera.locked) {
    rect(11,y,boxW,44,13,'#29463a');
    text(`已冲线 ${shot.finishers} / ${field}`,24,y+22,13,'#fff5d1',true);
    if(you.phase===3)text(`你用时 ${ticks(you.runner.ms)}`,LW-153,y+22,12,'#fff5d1',true,'right');
  } else if(attack) {
    const attacker=result.runners.find(r=>r.id===attack.attacker), target=result.runners.find(r=>r.id===attack.target);
    rect(11,y,boxW,44,13,'#713e45');
    text('气性攻击',24,y+13,10,'#ffe4b9',true);
    text(`${attacker.animal} → ${target.animal} · 延误 0.6 秒`,24,y+31,12,'#fff',true);
  } else if(ownJump) {
    rect(11,y,boxW,44,13,'#29463a');
    text(ownJump.hazard.label,24,y+22,15,'#fff3c9',true);
    text(ownJump.state==='takeoff'?'起跳':ownJump.state==='clearance'?'跨越':'落地',LW-155,y+22,12,'#fff3c9',true,'right');
  } else if(cue) {
    rect(11,y,boxW,44,13,'#29463a');
    text('超越特写',24,y+13,10,'#ffecb9',true);
    text(cue.count>1?`你的生肖超越 ${cue.count} 位选手`:`你的生肖超越了「${cue.animal}」`,24,y+31,12,'#fff',true);
  } else if(stage==='sprint') {
    rect(11,y,boxW,44,13,'#29463a');
    text('进入冲刺',24,y+22,15,'#fff3c9',true);
    text(`剩余 ${Math.max(0,Math.ceil((1-you.progress)*100))}%`,LW-155,y+22,12,'#fff3c9',true,'right');
  }
  rect(10,captionY,LW-20,48,14,'#233f35ee');
  const rank=order.findIndex(q=>q.runner.id==='you')+1;
  text(raceStages[stage],23,captionY+13,10,'#fff2bd',true);
  text(elapsed===0?'同线起跑':`你当前第 ${rank} 名`,LW-19,captionY+13,12,'#e2eed3',true,'right');
  const caption=stage==='grid'?'所有选手就位，倒数后统一发令。':stage==='launch'?'镜头随起跑队列前进，选手逐渐拉开。':stage==='leaders'?'镜头推近领跑群，完整名次见上方号码牌。':stage==='player'?'镜头锁定你的生肖，接近障碍会自动起跳。':stage==='fast'?`跟拍极速选手「${result.runners.find(r=>r.id===shot.camera.target).animal}」。`:stage==='wide'?'拉远镜头，观察赛场整体走势。':stage==='attack'?'跟拍实际触发攻击的选手。':stage==='sprint'?'最后一段直道，全力冲过终点！':shot.finishers===field?'全员完赛，即将结算。':'冲线后继续跑，等最后一位选手过线。';
  const attackCaption=attack&&shot.camera.locked?`气性攻击：${result.runners.find(r=>r.id===attack.attacker).animal} → ${result.runners.find(r=>r.id===attack.target).animal} · 延误 0.6 秒`:caption;
  text(attackCaption,23,captionY+33,12,'#fff',true);
  ctx.hitScale=1;ctx.hitX=0;g.restore();
}
const pHex = n => Math.round(n*255).toString(16).padStart(2,'0');
function podium(ctx, now) {
  const { result, awardsAt, draw, g, text, rect, button, raceMode, LW } = ctx;
  const view=Math.max(650,ctx.H), fit=Math.max(0,ctx.H)/view, left=Math.max(0,(LW-LW*fit)/2);
  g.save();g.translate(left,0);g.scale(fit,fit);ctx.hitScale=fit;ctx.hitX=left;
    const t=Math.max(0,now-awardsAt);
    const bg=g.createLinearGradient(0,0,0,view);
    bg.addColorStop(0,'#faf5eb');bg.addColorStop(.52,'#fffdfb');bg.addColorStop(1,'#f1e8e8');
    rect(0,0,LW,view,0,bg);
    const mid=LW/2, center=Math.max(270,view*.63), top=Math.min(112,view*.14), total=result.runners.length;
    const playerRank=result.ranks.findIndex(r=>r.id==='you')+1;
    const glow=g.createRadialGradient(mid,center-105,10,mid,center-105,193);
    glow.addColorStop(0,'#f5d89b9a');glow.addColorStop(1,'#f5d89b00');ellipse(g,mid,center-105,193,181,glow);
    text('星 岭 草 地 · 终 点 礼',mid,top-40,11,B.gold,true,'center');
    text('前三名颁奖',mid,top,28,B.light,true,'center');
    text(`${total} 个生肖完赛  ·  你的名次 第 ${playerRank} 名`,mid,top+36,13,B.dim,false,'center');
    const origin=Math.min(view*.70,center+36), positions=[{x:mid,rank:1,label:'冠军',rise:110,color:'#f2d38b',ink:'#755021',medal:'#d19737'},{x:mid-118,rank:2,label:'亚军',rise:78,color:'#dbe4ec',ink:'#456177',medal:'#8499ad'},{x:mid+118,rank:3,label:'季军',rise:53,color:'#efcdbd',ink:'#844d3d',medal:'#b87357'}];
    for(let i=0;i<31;i++) {
      const life=clamp((t+45*i)/2600), fade=(1-ease((t-880)/1800))*.79;
      if(fade<.01)break;
      const x=(i*67+20)%LW+Math.sin(life*4+i)*9, y=top+38+life*(origin-top-50);
      g.save();g.globalAlpha=fade;g.translate(x,y);g.rotate(life*4+i);
      rect(-2,-4,4,8,1,['#d5a451','#c688a2','#8fa789','#a596b1'][i%4]);g.restore();
    }
    for(const p of positions) {
      const r=result.ranks[p.rank-1], stage=origin-p.rise, reveal=ease((t-(p.rank===1?530:p.rank===2?310:120))/750);
      rect(p.x-55,stage,110,p.rise+18,10,p.color+pHex(reveal));
      if(reveal<.02)continue;
      g.save();g.globalAlpha=reveal;g.translate(0,(1-reveal)*17);
      const place=r.id==='you'?`${r.animal} · 你`:r.animal;
      const hop=t>900?Math.pow(Math.max(0,Math.sin((t-900)/250+p.rank*1.3)),1.2)*40:0;
      const sy=stage-47-hop;
      if(r.id==='you')ellipse(g,p.x,stage-4,42,5,'#ffebaf');
      draw(p.x,sy,95,r.animal,now,r.coat);
      const mx=p.x-36,my=stage-77;
      polygon(g,[[mx-7,my-13],[mx-2,my-13],[mx+4,my-1],[mx-1,my+1]],p.medal);
      polygon(g,[[mx+2,my-13],[mx+7,my-13],[mx+2,my+1],[mx-3,my-1]],p.medal);
      ellipse(g,mx,my+4,10,10,p.medal);text(p.rank,mx,my+4,11,'#fff',true,'center');
      text(p.label,p.x,stage+17,14,p.ink,true,'center');
      text(`${place}  ${ticks(r.ms)}`,p.x,stage+38,11,p.ink,true,'center');
      g.restore();
    }
    if(t>=900) {
      rect(mid-90,top+56,180,28,8,'#ffffff','#000000');
      text('一起庆祝！',mid,top+70,13,'#000000',true,'center');
    }
    button('查看完整排名',20,view-118,LW-40,49,()=>{ctx.awardsAt=0;ctx.scroll=0;},'primary');
    const halfW=(LW-40-14)/2;
    button('重播本场',20,view-58,halfW,44,()=>ctx.startRace(result.snapshot,true,raceMode));
    button(raceMode==='event'?'本周复盘':'查看赛后战报',20+halfW+14,view-58,halfW,44,()=>raceMode==='event'?ctx.go('review'):ctx.go('report'));
    ctx.hitScale=1;ctx.hitX=0;g.restore();
}
function raceSetup(ctx) {
  const { state, header, rect, text, rule, button, choose, show, persist, wrap, LW } = ctx;
  if (ctx.raceMode === 'event') { eventPrep(ctx); return; }
  const y = 95;
  header('星岭练习赛','离 线 赛 道   /   PRACTICE');
  rect(20,y,LW-40,152,18,'#f6f0e3',B.line);
  text('五景随机 / 本地固定种子',36,y+26,FS.h2,B.light,true);
  text(`${state.animal} · ${palette(state.animal,state.color).label}`,36,y+52,FS.sub,B.leaf);
  const points=[[36,y+111],[36+(LW-72)*.17,y+101],[36+(LW-72)*.33,y+106],[36+(LW-72)*.49,y+74],[36+(LW-72)*.62,y+84],[36+(LW-72)*.76,y+103],[LW-36,y+93]];
  polygon(ctx.g,points.concat([[LW-36,y+133],[36,y+133]]),'#e9dfc9');
  for(let j=1;j<points.length;j++) rule(...points[j-1],...points[j],'#a08a60',1.7);
  [36,36+(LW-72)*.33,36+(LW-72)*.67].forEach((x,i)=>text(C.PHASES[i],x+5,y+126,FS.cap,B.dim));
  text('01 / 训练能力（比赛时锁定）',20,y+181,FS.body,B.light,true);
  button(`分配训练点 · 剩余 ${ctx.currentTraining().points}`,20,y+198,LW-40,BTN.md,()=>show('training'));
  choose('02 / 出招时机（指定路段自动释放）',C.PHASES,20,y+265,state.timing,i=>{state.timing=i;persist();});
  rect(20,y+352,LW-40,52,14,'#f0f2e3');
  text('本地练习 · 虚拟对手 / 12 道',36,y+369,FS.body,B.leaf,true);
  text('约 60 秒 · 单栏 / 木障 / 连续双栏',36,y+387,FS.cap,B.dim);
  button('锁定快照 · 开始比赛',20,y+423,LW-40,BTN.lg,()=>ctx.startRace(ctx.practiceSnapshot()),'primary');
  wrap('六项能力影响比赛：气性每 8 秒有机会攻击最近对手，双方进入保护冷却；同一快照结果相同。',20,y+492,LW-40,18,B.dim,FS.sub);
}
function raceView(ctx, now) {
  const { result, started, raceSeek, awardsAt, raceMode, isReplay, header, card, text, button, go, draw, LW } = ctx;
  if(!result){raceSetup(ctx);return;}
  if(started){grassRace(ctx,raceSeek!==null?raceSeek:now-started-C.START_WINDOW);return;}
  if(awardsAt){podium(ctx,now);return;}
  const y=95, isEvent=raceMode==='event';
  header(isEvent?'本周赛事':raceMode==='friend'?'好友房':'星岭练习赛',isReplay?'回放结算 / 同一快照':isEvent?'赛事 / 完赛':raceMode==='friend'?'好友房 / 完赛':'练习赛 / 完赛');
  card(20,y,LW-40,126,18,'#fdf4e6');
  const snap=result.snapshot;
  draw(LW-80,y+58,100,snap.animal,undefined,snap.color);
  text(`${snap.animal} · ${palette(snap.animal,snap.color).label}`,36,y+28,20,B.pink,true);
  text(`快照 · ${snap.attributes?(snap.version===2?'六项能力':'五项能力'):C.TRAIN[snap.train]} / ${C.PHASES[snap.timing]}出招`,36,y+61,FS.body,B.light,true);
  let fieldLine = `${result.runners.length} 个参赛生肖`;
  if (isEvent) {
    const ev = eventInfo(ctx);
    if (ev) {
      const saved = ev.store.result;
      const size = saved && saved.groupSize ? saved.groupSize : BOTS.roster(ev.info.key, E.GROUPS.indexOf(ev.group), null).size;
      fieldLine = saved && saved.groupRank ? `12 道 · 同组第 ${saved.groupRank} 名 / ${num(size)} 人` : `12 道 · 同组 ${num(size)} 人参赛`;
    }
  }
  text(fieldLine,36,y+88,FS.sub,B.dim);
  const halfW=(LW-40-12)/2;
  button('重播同一快照',20,y+137,halfW,BTN.md,()=>ctx.startRace(snap,true,raceMode),'primary');
  button(isEvent?'修改准备':'调整训练',20+halfW+12,y+137,halfW,BTN.md,()=>{ctx.result=null;ctx.scroll=0;});
  button('再看颁奖',20,y+191,halfW,BTN.md,()=>{ctx.awardsAt=Date.now();ctx.scroll=0;});
  button('查看赛后战报',20+halfW+12,y+191,halfW,BTN.md,()=>go('report'));
  if(isEvent) {
    button('查看本周复盘',20,y+245,LW-40,BTN.md,()=>go('review'),'primary');
    button('返回赛事大厅',20,y+299,LW-40,BTN.md,()=>go('event'));
    standings(ctx,result,y+360);
  } else standings(ctx,result,y+260);
}
function report(ctx) {
  const { state, header, rect, text, draw, button, go, card, LW } = ctx;
  const s=state.replay[state.mode], y=95;
  header('本地比赛战报','星 岭 档 案   /   REPORT');
  if(!s) {
    rect(20,y,LW-40,161,18,B.panel,B.line);diamond(ctx.g,LW/2,y+35,12,B.pink);
    text('还没有已完成的回放',LW/2,y+73,FS.h2,B.light,true,'center');
    text('真实模式保留最近一场本地练习赛。',LW/2,y+106,FS.sub,B.dim,false,'center');
    button('前往练习赛',20,y+179,LW-40,BTN.lg,()=>go('race'),'primary'); return;
  }
  const r=C.race(s);
  rect(20,y,LW-40,146,18,'#fdf4e6',B.line);
  draw(LW-68,y+42,62,s.animal,undefined,s.color);
  text(`${s.animal} · ${palette(s.animal,s.color).label}`,36,y+31,20,B.pink,true);
  // 六项能力：3 列 × 2 行小网格（标签 11px 灰 + 数值 13px 粗），数值取自快照 attributes
  if(s.attributes) C.ATTRIBUTES.forEach((label,i)=>{
    const cx=36+(i%3)*((LW-72)/3), ry=y+84+Math.floor(i/3)*22;
    const value=s.attributes[i];
    text(label,cx,ry,FS.cap,B.dim);
    text(value===undefined?'—':num(value),cx+34,ry,FS.body,B.light,true);
  });
  else text(`训练 ${C.TRAIN[s.train]}`,36,y+84,FS.sub,B.dim);
  text(`出招 ${C.PHASES[s.timing]} / ${r.runners.length} 个参赛生肖`,36,y+128,FS.sub,B.dim);
  button('复看整场比赛',20,y+157,LW-40,BTN.lg,()=>ctx.startRace(s,true),'primary');
  standings(ctx,r,y+234);
}
module.exports = { raceSetup, raceView, grassRace, podium, standings, report, runnerInk, clamp };
