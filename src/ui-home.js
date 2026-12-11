const C = require('./core');
const { W, B, R, FS, BTN, num, feedDuration, feedBubbleStart } = require('./ui-kit');
const { ellipse, diamond, polygon, palette } = require('./art');

const stepRule='每日目标从 8,000 步起递增 500，达标获得 2 点。';
function seasonLabel(season,today,demo,now) {
  if(!season.id) return '赛季未配置';
  if(today<0) return '赛季未开始';
  if(!C.validDay(today)) return '赛季已结束';
  if(demo) return `模拟第 ${today+1} 日 · 剩余 ${C.SEASON_DAYS-1-today} 日`;
  const seconds=Math.max(0,Math.ceil((C.dateMs(C.dayPlus(season.start,C.SEASON_DAYS))-C.BEIJING-now)/1000));
  const d=Math.floor(seconds/86400), h=Math.floor(seconds%86400/3600), m=Math.floor(seconds%3600/60), s=seconds%60;
  return `第 ${today+1} 日 · 剩余 ${d}天${h}时${m}分${s}秒`;
}
const homeNote = ctx => [ctx.status || stepRule,ctx.storageNotice()].filter(Boolean).join('\n');
const noteExtra = ctx => (ctx.linesOf(homeNote(ctx),ctx.LW-72,11).length-1)*14;
function camp(ctx, now) {
  const { state, simulation, simulationHome, active, currentTraining, currentAttributes, draw, card, icon, text, hit, show, button, g, heart, pill, bar, wrap, adButton, grow, rect, rule, cardHead, feeding, fontFamily, rewardedAdUnitId, LW } = ctx;
  const current=simulationHome?{season:{id:simulation.start?'simulation':'',start:simulation.start},days:C.rewardDays(simulation.days,state.real.exercise.days),today:C.seasonDay(C.bjDay(now),simulation.start)}:active();
    const {season,days,today}=current;
    const demo=simulationHome || state.mode==='demo', live=C.validDay(today), day=live?C.dayPlus(season.start,today):null;
    const bonus=day ? state[state.mode].bonus[day]||0 : 0;
    const steps=day ? C.rewardDays(days,state[state.mode].bonus)[day] : undefined;
    const goal=live?C.dailyGoal(today):null;
    card(13,13,52,52,R.md); icon('menu',39,31,B.light); text('菜单',39,52,FS.cap,B.light,true,'center');
    hit(13,13,52,52,()=>show('menu'));
    text(`星期${'日一二三四五六'[new Date(C.dateMs(C.bjDay(now))).getUTCDay()]}`,LW-13,24,FS.sub,B.dim,false,'right');
    const countdown=seasonLabel(season,today,demo,now);
    text(countdown,LW-13,47,FS.body,B.light,true,'right');
    button(simulationHome?'开发者模式':'微信运动',LW-95,63,82,BTN.sm,()=>show(simulationHome?'simulation':'source'),'subtle');
    const canCheckin=state.checkin.last!==C.bjDay(Date.now());
    ellipse(g,LW-40,145,27,27,'#fdf7ea');
    g.beginPath();g.arc(LW-40,145,27,0,Math.PI*2);g.strokeStyle=canCheckin?B.rose:B.line;g.lineWidth=1.4;g.stroke();
    text('签到',LW-40,139,FS.sub,B.light,true,'center');
    text(`第${state.checkin.index+1}天`,LW-40,154,FS.cap,canCheckin?B.pink:B.faint,false,'center');
    if(canCheckin) ellipse(g,LW-18,127,4,4,B.pink);
    hit(LW-67,118,54,54,()=>{ctx.checkinMessage='';show('checkin');});

    const cx=LW/2, cy=169+grow*.56;
    const aura=g.createRadialGradient(cx,cy,8,cx,cy,108);
    const worn=C.wornSkin(state);
    aura.addColorStop(0,worn?worn.tint+'6b':'#fbeed6');aura.addColorStop(1,'#fbf6ef00');
    ellipse(g,cx,cy,112,110,aura);
    ellipse(g,cx,cy+89,74,8,'#5c452838');
    [[-97,-30,5],[87,7,6],[-88,39,3],[69,-55,3],[97,51,4]].forEach(([x,y,s],i)=>diamond(g,cx+x,cy+y,s,i%2?'#e3cfa4':'#efd0dc'));
    for(const [x,y,r,c] of [[-39,-77,10,'#e5a2b9'],[-11,-90,13,'#e9aec2'],[21,-80,11,'#e4a3ba'],[42,-58,6,'#edc0ce']]) {
      heart(cx+x,cy+y+Math.sin(now/650+cx+x)*2,r,c);
    }
    const elapsed=feeding && feeding.animal===state.animal ? Math.max(0,now-feeding.start) : feedDuration;
    const chewing=elapsed>=750 && elapsed<1800;
    const bounce=chewing?Math.abs(Math.sin((elapsed-750)/110))*5:elapsed>=1800 && elapsed<feedDuration?Math.sin((elapsed-1800)/150)*3:0;
    draw(cx,cy-bounce,190,state.animal,now,state.color,chewing?Math.sin((elapsed-750)/110)*.035:0,elapsed>=feedDuration);
    if(elapsed<750) {
      const p=Math.min(1,elapsed/750), eased=p*p*(3-2*p);
      text(feeding.icon,cx+110-105*eased,cy+55-45*eased-Math.sin(p*Math.PI)*25,26*(1-.4*eased),B.light,false,'center');
    }
    card(13,cy+18,62,62,R.md);
    text('🥕',34,cy+38,22,B.light,false,'center');
    text(`×${Object.values(state.snacks).reduce((a,b)=>a+b,0)}`,65,cy+36,FS.cap,B.dim,true,'right');
    text('点心',44,cy+67,FS.cap,B.light,true,'center');
    hit(13,cy+18,62,62,()=>{if(!feeding || Date.now()-feeding.start>=feedDuration) show('snacks');});
    const nameY=286+grow;
    const quality=state.qualities[state.animal]||'普通';
    const qualityStyle={普通:['#fbe3a3','#785a28'],稀有:['#dceefa','#37658a'],神奇:['#e9ddf7','#704d90'],极品:['#ffe0c5','#a2512a']}[quality];
    if(elapsed<feedBubbleStart || elapsed>=feedDuration) {
      const nameSize=Math.min(23,Math.floor(150/Array.from(state.name).length));
      g.font='bold '+nameSize+'px '+fontFamily;
      const nameW=g.measureText(state.name).width, left=Math.round((LW-(nameW+12+70))/2);
      text(state.name,left,nameY,nameSize,B.light,true);
      pill(quality,left+nameW+12,nameY-12,70,qualityStyle[0],qualityStyle[1]);
      pill('分享',left+nameW+90,nameY-12,70,'#000000','#ffffff');
      hit(left+nameW+90,nameY-22,70,44,()=>ctx.shareGame());
    }

    const sy=318+grow;
    card(13,sy,LW-26,163+noteExtra(ctx));
    text(simulationHome?'今天 · 模拟步数':'今天',29,sy+17,FS.sub,simulationHome?B.pink:B.dim,true);
    const stepText=steps===undefined?(demo?'0':'—'):num(steps);
    text(stepText,28,sy+53,stepText.length>10?Math.max(16,Math.floor(400/stepText.length)):39,B.light,true);
    const tw=g.measureText(stepText).width;
    text(goal?`/ ${num(goal)} 步`:season.id?'/ 赛季外':'/ 未同步',Math.min(LW-117,36+tw),sy+63,FS.h3,B.light,true);
    bar(29,sy+84,LW-58,8,goal?(steps||0)/goal:0,B.mint);
    rule(29,sy+103,LW-29,sy+103,B.line);
    const suggestions=['散步','慢跑','爬楼梯','舒展身体','轻快步行','骑行','原地踏步'];
    const suggestion=suggestions[Math.floor(C.dateMs(C.bjDay(now))/C.DAY)%suggestions.length];
    text(`今日运动建议：${suggestion}（非运动记录）`,29,sy+118,FS.sub,B.light,true);
    text(simulationHome?`模拟任务 · 运动补充 ${num(day?state.real.exercise.days[day]||0:0)} · 不计入微信运动`:`自报估算 ${num(day?state[state.mode].exercise.days[day]||0:0)} · 旧奖励 ${num(bonus)}`,29,sy+134,FS.cap,B.leaf,true);
    const note=homeNote(ctx);
    // Notes live outside the primary number/progress line, so sync errors can wrap.
    wrap(note,29,sy+151,LW-58,14,B.dim,FS.cap);
    const ay=sy+173+noteExtra(ctx);
    card(13,ay,LW-26,200);
    cardHead('训练能力',ay+20,`可分配 ${currentTraining().points} 点  ›`,()=>show('training'));
    const attributes=currentAttributes();
    C.ATTRIBUTES.forEach((label,i)=>{
      const ry=ay+50+i*22;
      text(label,29,ry,FS.cap,B.dim,true);
      const value=attributes[i];
      bar(119,ry-4,LW-224,8,value/C.ATTRIBUTE_CAPS[i],['#db8fa5','#80bda9','#d6ac70','#a494c6','#83b4cf','#e0be65'][i]);
      if(currentTraining().points>0) {
        // 22 的圆点让点击目标接近 iOS 的 44 视觉重量，同时不挤动排版。
        rect(LW-94,ry-11,22,22,11,B.blush);
        text('+',LW-83,ry,FS.body,B.pink,true,'center');
        hit(LW-98,ry-14,30,30,()=>show('training'));
      }
      text(num(value),LW-29,ry,FS.sub,B.light,true,'right');
    });
    text('每日达标获得 2 点 · 点击训练能力分配',29,ay+182,FS.cap,B.dim);

    const by=ay+210, btnH=54, gap=12;
    const leftW=Math.round((LW-26-gap)*.54), rightX=13+leftW+gap, rightW=LW-26-gap-leftW;
    adButton(13,by,leftW,btnH);
    button('运动定制计划',rightX,by,rightW,btnH,()=>{ctx.exerciseMessage='';show('exercise');},'blue');
    // 说明文字放在按钮下方，避免和按钮内的次数挤在同一行高里。
    text(simulationHome?'模拟广告 · 奖励仅限模拟':rewardedAdUnitId?'完整观看后领取奖励':'广告未配置，不发放奖励',13+leftW/2,by+btnH+12,FS.cap,B.dim,false,'center');
    if(elapsed>=feedBubbleStart && elapsed<feedDuration) {
      const pop=Math.min(1,(elapsed-feedBubbleStart)/200);
      g.save();g.globalAlpha=pop*Math.min(1,(feedDuration-elapsed)/300);
      rect(LW/2-126,cy+97,252,52,16,'#fff9f5',B.rose);
      polygon(g,[[LW/2-10,cy+97],[LW/2+2,cy+88],[LW/2+10,cy+97]],'#fff9f5');
      text('这个点心真好吃，',LW/2,cy+113,13,B.pink,true,'center');
      text('我的身体更加健康了！',LW/2,cy+133,13,B.pink,true,'center');
      heart(LW-75,cy+91,5,'#e5a2b9');
      g.restore();
    }
}
function records(ctx) {
  const { state, active, header, card, text, rect, pill, rule, wrap, button, go, LW } = ctx;
  const {season,days:baseDays,today}=active(), demo=ctx.simulationHome||state.mode==='demo', days=C.rewardDays(baseDays,state[state.mode].bonus);
  header('十五日记录',seasonLabel(season,today,demo,Date.now()));
  if(!season.id) { card(20,95,LW-40,90);text('赛季未配置 · 微信运动未同步',36,140,FS.body,B.dim,true);return; }
  card(20,95,LW-40,102);
  text('达标进度（含自报估算与旧奖励）',36,118,FS.sub,B.dim,true);
  text(num(Object.values(days).reduce((sum,steps)=>sum+steps,0)),36,154,34,B.light,true);
  pill('十五日累计',LW-126,140,88,B.blush,B.pink);
  card(20,210,LW-40,61+C.SEASON_DAYS*52);
  text('日期',36,233,FS.sub,B.dim,true);text('达标进度 / 目标',LW-36,233,FS.sub,B.dim,true,'right');
  for(let i=0;i<C.SEASON_DAYS;i++) {
    const d=C.dayPlus(season.start,i), y=251+i*52, on=today===i;
    if(on) rect(30,y,LW-60,47,R.sm,'#fdf3de');
    else rule(36,y+47,LW-36,y+47,B.line);
    text(demo?`模拟第 ${i+1} 日`:d,40,y+24,FS.body,on?B.pink:B.light,true);
    if(on) text(demo?'模拟':'今日',demo?140:143,y+24,FS.cap,B.pink,true);
    // 数值列与目标列都按右边界对齐，宽屏时列位置跟着 LW 走，不随数字长度跳动
    text(days[d]===undefined?'—':num(days[d]),LW-92,y+24,FS.body,days[d]===undefined?B.dim:B.light,false,'right');
    text('/ '+num(C.dailyGoal(i)),LW-36,y+24,FS.sub,B.dim,false,'right');
  }
  const end=294+C.SEASON_DAYS*52;
  wrap(stepRule,36,end,LW-72,18,B.dim,FS.sub);
  button('返回生肖营地',20,end+24,LW-40,BTN.lg,()=>go('home'),'primary');
}
function learnedSkills(state) {
  const counts=new Map();
  state.skills.forEach(name=>counts.set(name,(counts.get(name)||0)+1));
  return [...counts].reduce((list,[name,count])=>{
    const skill=C.SKILL_CATALOG.find(item=>item.name===name);
    if(skill) list.push({...skill,count});
    return list;
  },[]).sort((a,b)=>a.phase-b.phase||b.count-a.count||(a.name<b.name?-1:a.name>b.name?1:0));
}
const learnedHeight = state => { const n=learnedSkills(state).length; return n ? 66+n*30+34 : 96; };
function codex(ctx) {
  const { state, header, card, text, draw, currentTraining, currentAttributes, button, show, startDraft, wrap, LW } = ctx;
  header('生肖血缘','当前伙伴 / 技能 / 历代');
    card(20,94,LW-40,110);
    text(`当前生肖 · ${state.animal}`,36,122,20,B.light,true);
    text(`品质 ${state.qualities[state.animal]||'普通'} · ${palette(state.animal,state.color).label}`,36,151,FS.body,B.dim);
    const training=currentTraining(), points=training.points+training.attributes.reduce((sum,value)=>sum+value,0);
    text(`伙伴名字 · ${state.name}`,36,178,FS.body,B.pink,true);
    draw(LW-80,150,72,state.animal,undefined,state.color);
    card(20,218,LW-40,180);
    text('生肖专属技能',36,244,FS.h2,B.light,true);
    text(`智慧 ${currentAttributes()[C.WISDOM]} · 每 ${(C.skillInterval(currentAttributes()[C.WISDOM])/1000).toFixed(1)} 秒释放`,LW-36,244,FS.cap,B.dim,false,'right');
    C.fixedSkills(state.animal).forEach((skill,i)=>text(`${skill.name} · ${C.PHASES[i]}减少 0.12 秒`,36,275+i*35,FS.body,B.dim));
    const learned=learnedSkills(state), top=412, height=learnedHeight(state);
    card(20,top,LW-40,height);
    text('习得技能',36,top+26,FS.h2,B.light,true);
    text(`共 ${state.skills.length} 个`,LW-36,top+26,FS.sub,B.dim,false,'right');
    if(!learned.length) text('尚未习得，完成步数任务或看广告可获得',36,top+62,FS.body,B.dim);
    learned.forEach((skill,i)=>text(`${skill.name} ×${skill.count} · ${C.PHASES[skill.phase]}减少 ${(skill.count*skill.bonus/1000).toFixed(2)} 秒`,36,top+56+i*30,FS.body,B.leaf));
    text('技能可重复获得并无限叠加，越多越强。',36,top+height+14,FS.cap,B.dim);
    const historyTop=top+height+38, historyHeight=Math.max(110,64+state.lineage.length*54);
    card(20,historyTop,LW-40,historyHeight);
    text('历代伙伴 · 领养记录',36,historyTop+26,FS.h2,B.light,true);
    if(!state.lineage.length) text('暂无领养记录',36,historyTop+54,FS.sub,B.dim);
    state.lineage.forEach((animal,i)=>{
      const y=historyTop+56+i*54;
      draw(58,y,40,animal,undefined,'original');
      text(`第 ${i+1} 代 · ${animal}${i===state.lineage.length-1&&animal===state.animal?' · 当前':''}`,91,y-8,FS.body,B.light,true);
      text('生肖领养记录',91,y+12,FS.cap,B.dim);
      button('查看详情',LW-120,y-20,84,BTN.sm,()=>{ctx.lineageIndex=i;show('lineageDetail');},'subtle');
    });
    const end=historyTop+historyHeight;
    card(20,end+14,LW-40,120);
    text('训练师等级',36,end+40,FS.h2,B.light,true);
    text(`${state.name} · Lv.${1+Math.floor(points/10)}`,36,end+72,FS.h2,B.leaf,true);
    text(`本模式本赛季已获得 ${points} 点 · 每 10 点升一级`,36,end+102,FS.sub,B.dim);
    text('旧存档无法还原更早历史。',36,end+158,FS.cap,B.dim);
    const halfW=(LW-40-12)/2;
    button('选择生肖',20,end+180,halfW,BTN.lg,()=>startDraft('animals'),'primary');
    button('更换配色',20+halfW+12,end+180,halfW,BTN.lg,()=>startDraft('colors'),'blue');
    wrap('每日步数达标的运动打卡与完整观看广告，都会随机获得任意非本命技能；技能自动生效于本地练习赛。',36,end+256,LW-72,19,B.dim,FS.sub);
}
module.exports = { stepRule, seasonLabel, homeNote, noteExtra, camp, records, codex, learnedSkills, learnedHeight };
