const C = require('./core');
const { W, B, R, FS, BTN, fmtClock, num } = require('./ui-kit');
const { ellipse } = require('./art');
const { drawSportIcon } = require('./sports-art');

function sports(ctx) {
  const { H, g, text, rect, wrap, button, clip, show, hits, modalScroll, exerciseDraft, exerciseSport, LW } = ctx;
  const top=104, end=Math.max(top,H-80), cardH=192, gap=14, x0=24, cardW=(LW-48-gap)/2, colStep=cardW+gap, rowStep=cardH+gap;
  const tips=['团队对抗，练习协调与投篮','挥拍击球，锻炼反应与步伐','传球跑动，培养配合与耐力','小球对打，练手眼协调','水中运动，活动全身肌群','循序渐进，锻炼心肺耐力','保持舒适步速，适合日常活动','骑行锻炼腿部，注意交通安全','节奏跳跃，锻炼协调与耐力','配合呼吸，练习柔韧与平衡','跟随节奏，活动全身','量力负重，注意动作规范','选择适合路线，注意防滑','挥拍跑动，锻炼协调与反应','传垫配合，锻炼反应与弹跳','跟随音乐，练习节奏与协调','佩戴护具，注意平衡与安全','根据体力选择路线并备水'];
  rect(0,0,LW,H,0,B.bg);
  g.save();g.globalAlpha=.5;ellipse(g,LW-42,4,72,72,B.blush);g.restore();
  text('选择运动项目',24,58,27,B.light,true);
  text('选好项目后设置时长，打卡可领点心与属性',24,86,FS.sub,B.dim);
  button('返回',LW-102,22,78,BTN.md,()=>show('exercise'),'subtle');
  g.save();clip(top,end-top);g.translate(0,-modalScroll);
  ctx.hitOffset=modalScroll;ctx.hitLimit=end;
  C.SPORTS.forEach((sport,i)=>{
    const x=x0+(i%2)*colStep, yy=top+Math.floor(i/2)*rowStep;
    const sel=exerciseDraft===sport;
    rect(x,yy,cardW,cardH,R.lg,sel?'#fffdf6':B.panel,sel?B.pink:B.line);
    if(sel) rect(x+2,yy+2,cardW-4,cardH-4,R.lg-2,'#fffdf6',B.blush);
    text(sport,x+14,yy+30,FS.h3,sel?B.pink:B.light,true);
    wrap(tips[i],x+14,yy+52,cardW-28,16,B.dim,FS.cap);
    drawSportIcon(g,sport,x+cardW/2-22,yy+80,44);
    rect(x+14,yy+cardH-38,60,26,13,sel?B.pink:'#f5ecdc');
    text(sel?'已选':'选择',x+44,yy+cardH-25,FS.cap,sel?'#fff':B.dim,true,'center');
    const first=Math.max(top,yy-modalScroll), last=Math.min(end,yy+cardH-modalScroll);
    if(first<last) hits.push({x,y:first,w:cardW,h:last-first,click:()=>{ctx.exerciseDraft=sport;}});
  });
  g.restore();ctx.hitOffset=0;ctx.hitLimit=H;
  rect(0,end,LW,H-end,0,B.bg);
  button('选定',24,end+14,LW-48,BTN.lg,exerciseDraft?()=>{ctx.exerciseSport=exerciseDraft;ctx.exerciseMessage='';show('exercise');}:null,exerciseDraft?'primary':'disabled');
}
function exercise(ctx, y, h) {
  const { state, simulationHome, active, g, text, wrap, button, rect, hit, show, persist, exerciseSport, exerciseMinutes, exerciseMessage, choosingPhoto, editMinutes, photoExercise, wisdomFrom, LW } = ctx;
  const progress=state[state.mode], exercise=progress.exercise, plan=exercise.plan;
  const current=active(), day=C.validDay(current.today)?C.dayPlus(current.season.start,current.today):null;
  const done=day?(exercise.counts||{})[day]||0:0, left=Math.max(0,C.EXERCISE_LIMIT-done);
  text('运动定制计划',36,y+32,FS.sheet,B.light,true);
  wrap(simulationHome?'开发模拟：照片仅用于本次打卡，不上传、不保存。':'自报运动未核验；照片仅用于本次打卡，不上传、不保存。补充步数不写入微信运动。',36,y+68,LW-72,19,B.dim,FS.sub);
  text(plan?`已锁定：${plan.sport} · ${plan.minutes} 分钟`:'运动项目',36,y+132,FS.body,B.light,true);
  text(`今日 ${done}/${C.EXERCISE_LIMIT} 次`,LW-36,y+132,FS.sub,left>0?B.pink:B.dim,true,'right');
  button(plan?plan.sport:exerciseSport||'选择运动项目',36,y+152,LW-72,BTN.md,!plan?()=>{ctx.exerciseDraft=exerciseSport;show('sports');}:null,plan?'disabled':'outline');
  text('运动时长（1–1440 分钟）',36,y+224,FS.body,B.light,true);
  button(plan?`${plan.minutes} 分钟`:`${exerciseMinutes} 分钟 · 点击输入`,36,y+244,LW-72,BTN.md,plan?null:editMinutes,plan?'disabled':'outline');
  text('30 分钟 = 500 步，按时长线性折算并向下取整。',36,y+308,FS.cap,B.dim);
  button(plan?'计划已锁定':'锁定计划',36,y+328,LW-72,BTN.md,!plan&&day&&left>0?()=>{
    const minutes=Number(exerciseMinutes);
    if(!C.SPORTS.includes(exerciseSport) || !/^\d+$/.test(exerciseMinutes) || !Number.isInteger(minutes) || minutes<1 || minutes>1440) {ctx.exerciseMessage='请选择项目并输入有效时长。';return;}
    if(ctx.keyboardOpen && typeof ctx.wx.hideKeyboard==='function') ctx.wx.hideKeyboard();
    exercise.plan={sport:exerciseSport,minutes,date:day,start:Date.now(),end:null};persist();ctx.exerciseMessage='计划已锁定，倒计时结束后可打卡；如需提前结束请点下方按钮。';
  }:null,plan?'disabled':'primary');
  // 智慧说明并入锁定按钮紧下方，作为辅助说明行
  const hint='完美完成计划可得智慧 +4 / +6 / +8';
  g.font=FS.cap+'px '+ctx.fontFamily;
  const hintW=g.measureText(hint).width, groupLeft=(LW-(hintW+8+26))/2, circleX=groupLeft+hintW+8+13;
  text(hint,groupLeft,y+392,FS.cap,B.dim);
  g.beginPath();g.arc(circleX,y+392,13,0,Math.PI*2);g.strokeStyle=B.dim;g.lineWidth=1.5;g.stroke();
  text('?',circleX,y+392,FS.sub,B.dim,true,'center');
  hit(circleX-24,y+378,52,40,()=>{ctx.wisdomFrom='exercise';show('wisdomHelp');});
  const running=!!plan&&Number.isFinite(plan.start)&&!Number.isFinite(plan.end)&&plan.start+plan.minutes*60000>Date.now();
  const ready=!!plan&&!running;
  if(plan&&Number.isFinite(plan.start)) {
    const remain=Math.max(0,plan.start+plan.minutes*60000-Date.now());
    const end=plan.end;
    text(end?`已结束 · 00:00:00`:fmtClock(remain),LW/2,h-232,40,'#d63b3b',true,'center');
  } else {
    // 未锁定计划时，用一行状态摘要填充中部留白
    const summaryY=(392+(h-126))/2;
    rect(36,summaryY-22,LW-72,44,R.md,'#f7f1e5');
    text(`今日已打卡 ${done} / ${C.EXERCISE_LIMIT} 次 · 计划未锁定`,LW/2,summaryY,FS.sub,B.dim,false,'center');
  }
  // 打卡按钮固定到底部说明上方（间距 12）
  button(choosingPhoto?'正在选择照片…':left===0?'今日打卡次数已用完':running?'倒计时中…':'选择照片并打卡',36,h-126,LW-72,BTN.md,ready&&!choosingPhoto&&day&&left>0?photoExercise:null,ready&&left>0?'subtle':'disabled');
  if(running) button('提前结束运动',36,h-180,LW-72,BTN.md,()=>show('exerciseStop'),'outline');
  wrap(exerciseMessage||(simulationHome?(day?(left>0?`模拟打卡每日最多 ${C.EXERCISE_LIMIT} 次，可重复选择同一项目；补充步数计入模拟任务。`:'今日模拟打卡次数已用完。'):'模拟赛季未开始或不在赛季内，请先在开发模拟设置中开始模拟赛季。'):!current.season.id?'赛季未配置，请先配置并同步微信运动后再打卡。':!day?'当前不在赛季内，无法打卡。':left>0?`每日最多 ${C.EXERCISE_LIMIT} 次，可重复选择同一项目；未结束的计时跨日仍保持锁定。`:'今日打卡次数已用完。'),36,h-62,LW-72,18,B.pink,FS.sub);
}
function exerciseStop(ctx, y) {
  const { state, text, wrap, button, show, persist, LW } = ctx;
  const p=state[state.mode].exercise.plan;
  text('提前结束运动',36,y+34,FS.sheet,B.light,true);
  wrap('未到计划时长就结束，补充步数将按已运动时间比例折算，确认结束本次运动吗？',36,y+82,LW-72,20,B.dim,FS.body);
  const bw=(LW-72-18)/2;
  button('继续运动',36,y+158,bw,BTN.md,()=>show('exercise'),'outline');
  button('确认结束',36+bw+18,y+158,bw,BTN.md,()=>{
    const plan=state[state.mode].exercise.plan;
    if(plan && Number.isFinite(plan.start)) plan.end=Date.now();
    persist();ctx.exerciseMessage='已提前结束运动，点击打卡完成结算。';show('exercise');
  },p?'primary':'disabled');
}
module.exports = { sports, exercise, exerciseStop };
