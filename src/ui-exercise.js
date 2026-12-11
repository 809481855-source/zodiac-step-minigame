const C = require('./core');
const P = require('./photo-meta');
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
  ctx.backButton(LW-84,10,44,44,()=>show('exercise'));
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
  const { state, simulationHome, active, g, text, wrap, button, rect, hit, show, persist, exerciseSport, exerciseMinutes, exerciseMessage, choosingPhoto, editMinutes, wisdomFrom, LW } = ctx;
  const progress=state[state.mode], exercise=progress.exercise, plan=exercise.plan;
  const current=active(), day=C.validDay(current.today)?C.dayPlus(current.season.start,current.today):null;
  const done=day?(exercise.counts||{})[day]||0:0, left=Math.max(0,C.EXERCISE_LIMIT-done);
  text('运动定制计划',36,y+32,FS.sheet,B.light,true);
  wrap(simulationHome?'开发模拟：照片只做本地校验（拍摄时间+去重），不上传原图；打卡记录里会留一张小尺寸缩略图。':ctx.photoReviewEndpoint?'照片要同时出现本人与运动元素，AI 审核通过才发奖；原图仅用于本次审核，打卡记录里只留小尺寸缩略图。':'照片要同时出现本人与运动元素；未配置审核服务时只检查照片是否带拍摄时间并防止重复用图，打卡记录里只留小尺寸缩略图。',36,y+68,LW-72,19,B.dim,FS.sub);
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
    text(end?`已结束 · 00:00:00`:fmtClock(remain),LW/2,h-308,40,'#d63b3b',true,'center');
    text(running?'计时按手机时间计算，退出游戏也会继续计时':end&&end-plan.start<plan.minutes*60000?'已提前结束，按实际运动时长折算':'倒计时已完成，可以打卡',LW/2,h-276,FS.cap,B.dim,false,'center');
  } else {
    // 未锁定计划时，用一行状态摘要填充中部留白
    const summaryY=(392+(h-198))/2;
    rect(36,summaryY-22,LW-72,44,R.md,'#f7f1e5');
    text(`今日已打卡 ${done} / ${C.EXERCISE_LIMIT} 次 · 计划未锁定`,LW/2,summaryY,FS.sub,B.dim,false,'center');
  }
  // 底部自上而下：打卡按钮 → 说明文案 → 「打卡记录」白色长按钮（贴底 20）
  button(choosingPhoto?'正在选择照片…':left===0?'今日打卡次数已用完':running?'倒计时中…':'选择照片并打卡',36,h-198,LW-72,BTN.md,ready&&!choosingPhoto&&day&&left>0?()=>show('photoRules'):null,ready&&left>0?'subtle':'disabled');
  if(running) button('提前结束运动',36,h-258,LW-72,BTN.md,()=>show('exerciseStop'),'outline');
  wrap(exerciseMessage||(simulationHome?(day?(left>0?`模拟打卡每日最多 ${C.EXERCISE_LIMIT} 次，可重复选择同一项目；补充步数计入模拟任务。`:'今日模拟打卡次数已用完。'):'模拟赛季未开始或不在赛季内，请先在开发模拟设置中开始模拟赛季。'):!current.season.id?'赛季未配置，请先配置并同步微信运动后再打卡。':!day?'当前不在赛季内，无法打卡。':left>0?`每日最多 ${C.EXERCISE_LIMIT} 次，可重复选择同一项目；未结束的计时跨日仍保持锁定。`:'今日打卡次数已用完。'),36,h-128,LW-72,18,B.pink,FS.sub);
  button('打卡记录',36,h-68,LW-72,BTN.md,()=>{ctx.diaryPhotoId='';show('diary');},'outline');
}
function exerciseStop(ctx, y) {
  const { state, text, wrap, button, show, persist, LW } = ctx;
  const p=state[state.mode].exercise.plan;
  text('提前结束运动',36,y+34,FS.sheet,B.light,true);
  wrap('未到计划时长就结束，补充步数将按已运动时间比例折算，收益较低；照片审核会放宽为「与运动相关即可」，确认结束本次运动吗？',36,y+82,LW-72,20,B.dim,FS.body);
  const bw=(LW-72-18)/2;
  button('继续运动',36,y+158,bw,BTN.md,()=>show('exercise'),'outline');
  button('确认结束',36+bw+18,y+158,bw,BTN.md,()=>{
    const plan=state[state.mode].exercise.plan;
    if(plan && Number.isFinite(plan.start)) plan.end=Date.now();
    persist();ctx.exerciseMessage='已提前结束运动，点击打卡完成结算。';show('exercise');
  },p?'primary':'disabled');
}
// 每次打卡都先弹这份说明：玩家确认规则后才会打开相机/相册。
function photoRules(ctx, y) {
  const { state, text, wrap, button, rect, show, LW, photoReviewEndpoint } = ctx;
  const plan=state[state.mode].exercise.plan;
  const start=plan&&Number.isFinite(plan.start)?plan.start:null;
  const end=plan&&Number.isFinite(plan.end)?plan.end:start&&plan?start+plan.minutes*60000:null;
  const early=!!(plan&&Number.isFinite(plan.start)&&Number.isFinite(plan.end)&&plan.end-plan.start<plan.minutes*60000);
  text('打卡照片要求',36,y+34,FS.sheet,B.light,true);
  wrap(early?'本次为提前结束：收益按实际时长折算，审核只要求照片与运动相关。':'打卡奖励只发给真实运动。提交前请确认以下四条：',36,y+70,LW-72,20,B.dim,FS.body);
  const rules=[
    [early?'运动相关':'本人 + 运动元素',early?'照片里要有运动场景或装备：球场、跑道、器械、瑜伽垫、运动服、汗水等。':'照片里要能看到你本人，并同时出现球场、跑道、器械、瑜伽垫、运动装备等运动场景。'],
    ['现场拍摄原图','用手机相机直接拍摄并保留原始信息；截图、翻拍、网图、修图都会被判为不合格。'],
    ['拍摄时间要对','照片必须带拍摄时间，且落在本次运动时段内；地点信息缺失只提示，不阻断打卡。'],
    ['一张只能一次','同一张照片不能重复打卡；原图不公开、不上传，打卡记录里只保留小尺寸缩略图。']
  ];
  let ry=y+100;
  rules.forEach(([title,tip],i)=>{
    rect(36,ry-16,LW-72,62,R.md,'#f7f1e5');
    text(`${i+1}. ${title}`,52,ry+2,FS.body,B.light,true);
    wrap(tip,52,ry+26,LW-128,17,B.dim,FS.cap);
    ry+=70;
  });
  text(plan?`本次计划：${plan.sport} · ${plan.minutes} 分钟`:'本次计划：未锁定',36,y+398,FS.cap,B.light,true);
  text(start&&end?`拍摄时间需在 ${P.formatStamp(start)} – ${P.formatStamp(end)} 前后 10 分钟内`:'锁定计划后才知道有效拍摄时间',36,y+418,FS.cap,B.dim);
  text(photoReviewEndpoint?'提交后会由 AI 审核照片内容，通过才发奖。':'当前未配置 AI 审核服务，试玩模式只检查照片是否带拍摄时间。',36,y+438,FS.cap,photoReviewEndpoint?B.dim:B.pink);
  button('我承诺真实运动 · 选择照片',36,y+456,LW-72,BTN.lg,()=>ctx.photoExercise(),'primary');
  button('返回',36,y+516,LW-72,BTN.md,()=>show('exercise'));
}
// 打卡结果弹窗：成功列清奖励，失败写清原因和是否扣次数，避免玩家不知道发生了什么。
function checkinResult(ctx, y, h) {
  const { checkinResult:result, text, wrap, linesOf, button, rect, show, LW } = ctx;
  const ok=!!(result && result.ok), message=result?result.message:'打卡未完成。';
  text(ok?'打卡成功':'打卡失败',36,y+34,FS.sheet,ok?B.leaf:B.pink,true);
  rect(36,y+56,LW-72,2,1,ok?B.mint:B.rose);
  const lines=Math.max(1,linesOf(message,LW-72,FS.body).length);
  wrap(message,36,y+84,LW-72,22,B.light,FS.body);
  let cursor=y+84+lines*22+10;
  if(result && result.detail) {
    const detail=linesOf(result.detail,LW-72,FS.cap).length;
    rect(36,cursor-8,LW-72,detail*18+16,R.md,'#f7f1e5');
    wrap(result.detail,48,cursor+4,LW-96,18,B.dim,FS.cap);
  }
  if(ok) button('返回打卡页',36,y+h-78,LW-72,BTN.lg,()=>show('exercise'),'primary');
  else {
    const bw=(LW-72-12)/2;
    button('重新选择照片',36,y+h-78,bw,BTN.md,()=>{ctx.exerciseMessage='';show('photoRules');},'primary');
    button('返回打卡页',36+bw+12,y+h-78,bw,BTN.md,()=>show('exercise'));
  }
}
// 打卡记录：每条打卡一行卡片，含运动、时间、地点、缩略图与可编辑的运动心得。
const DIARY_HINT = '点击写下这次运动的心得体会…';
function noteHeight(linesOf, note, max) {
  const lines=linesOf(note||DIARY_HINT,max,FS.cap).length;
  return Math.max(48,lines*18+24);
}
// 弹窗高度跟着记录条数走：记录多时卡片变高并整体滚动，不留被裁掉的半条。
function diaryHeight(ctx) {
  const list=ctx.state[ctx.state.mode].diaries||[];
  const inner=ctx.LW-72-56;
  let total=92+16;
  list.forEach(item=>{ total+=96+noteHeight(ctx.linesOf,item.note,inner)+16+12; });
  return Math.min(3000,Math.max(228,total));
}
function diary(ctx, y, h) {
  const { state, text, rect, wrap, hit, show, linesOf, drawPhoto, LW } = ctx;
  const list=(state[state.mode].diaries||[]).slice().reverse();
  text('打卡记录',36,y+34,FS.sheet,B.light,true);
  text(list.length?`共 ${list.length} 条 · 点照片看大图，点心得栏可书写`:'还没有打卡记录',36,y+66,FS.cap,B.dim);
  const x=36, w=LW-72, top=y+92;
  if(!list.length) {
    rect(x,top,w,120,R.lg,'#f7f1e5');
    wrap('完成一次运动打卡后，这里会自动生成一条运动日记：运动、时间、地点、照片和你的心得体会。',x+18,top+44,w-36,20,B.dim,FS.sub);
    return;
  }
  let cy=top;
  list.forEach(item=>{
    const noteH=noteHeight(linesOf,item.note,w-56), cardH=96+noteH+16;
    rect(x,cy,w,cardH,R.lg,B.panel,B.line);
    text(`${item.sport} · ${item.minutes} 分钟`,x+16,cy+28,FS.h3,B.light,true);
    text(P.formatStamp(item.at),x+16,cy+50,FS.cap,B.dim);
    text(`地点 · ${(item.place||'未记录').slice(0,22)}`,x+16,cy+72,FS.cap,B.dim);
    const px=x+w-16-76, py=cy+16;
    if(item.photo) {
      if(!drawPhoto(item.photo,px,py,76,76,R.md)) {
        rect(px,py,76,76,R.md,'#efe2cd');
        text('加载中',px+38,py+38,FS.cap,B.dim,false,'center');
      }
      hit(px,py,76,76,()=>{ctx.diaryPhotoId=item.id;show('diaryPhoto');});
    } else {
      rect(px,py,76,76,R.md,'#f7f1e5');
      text('无照片',px+38,py+38,FS.cap,B.faint,false,'center');
    }
    rect(x+16,cy+96,w-32,noteH,R.md,B.honey,'#efe2cd');
    wrap(item.note||DIARY_HINT,x+28,cy+96+22,w-56,18,item.note?B.light:B.faint,FS.cap);
    hit(x+16,cy+96,w-32,noteH,()=>ctx.editDiaryNote(item.id,cy+96));
    cy+=cardH+12;
  });
}
// 点击缩略图看大图：等比完整显示，点图片区域返回记录列表。
function diaryPhoto(ctx, y, h) {
  const { state, text, rect, wrap, hit, show, drawPhoto, LW } = ctx;
  const item=(state[state.mode].diaries||[]).find(entry=>entry.id===ctx.diaryPhotoId);
  text('打卡照片',36,y+34,FS.sheet,B.light,true);
  if(!item || !item.photo) { wrap('这条记录没有保存照片。',36,y+84,LW-72,20,B.dim,FS.body); return; }
  text(`${P.formatStamp(item.at)} · ${item.sport} ${item.minutes} 分钟`,36,y+66,FS.cap,B.dim);
  const bw=LW-72, bh=h-150;
  rect(36,y+84,bw,bh,R.lg,'#efe2cd');
  if(!drawPhoto(item.photo,36,y+84,bw,bh))
    text('照片加载中…',LW/2,y+84+bh/2,FS.sub,B.dim,false,'center');
  text(`地点 · ${(item.place||'未记录').slice(0,22)}`,36,y+h-50,FS.cap,B.dim);
  hit(36,y+84,bw,bh,()=>show('diary'));
}
module.exports = { sports, exercise, exerciseStop, photoRules, checkinResult, diary, diaryPhoto, diaryHeight };
