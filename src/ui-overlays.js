const C = require('./core');
const S = require('./simulation');
const { W, B, R, FS, BTN, num } = require('./ui-kit');
const { palette } = require('./art');
const exercise = require('./ui-exercise');
const skin = require('./ui-skin');
const growth = require('./ui-growth');
const onboarding = require('./ui-onboarding');

function overlay(ctx) {
  const { H, g, modal, rect, card, clip, text, wrap, button, closeButton, show, hit, LW } = ctx;
  ctx.hits=[];
  if(modal==='sports') { exercise.sports(ctx); return; }
  if(modal!=='exercise') rect(0,0,LW,H,0,'#3b31263d');
  const h=modal==='exercise'?Math.max(H,760):ctx.modalHeight(), y=modal==='exercise'?0:Math.max(12,(H-h)/2);
  g.save();clip(0,H);g.translate(0,-ctx.modalScroll);
  ctx.hitOffset=ctx.modalScroll;ctx.hitLimit=H;
  if(modal==='exercise') rect(0,0,LW,h,0,B.bg);
  else if(modal==='checkin') {
    // 签到弹窗按参考图还原：亮黄外框 + 暖白内底 + 内侧淡黄描边
    rect(18,y+2,LW-36,h,R.xl,'#5b45280f');
    rect(18,y,LW-36,h,R.xl,'#ffc93c');
    rect(21,y+3,LW-42,h-6,R.xl-3,'#fffdf5','#ffe08a');
  } else card(18,y,LW-36,h,R.xl);
  const closeModal=()=>{if(!ctx.doing){ctx.ad=null;if(ctx.keyboardOpen && typeof ctx.wx.hideKeyboard==='function') ctx.wx.hideKeyboard();ctx.clearBirth();show('');}};
  if(modal!=='confirm' && modal!=='snacks' && modal!=='snackHelp' && modal!=='checkin') closeButton(LW-84,y+8,48,48,closeModal);
  if(modal==='exercise') exercise.exercise(ctx,y,h);
  else if(modal==='exerciseStop') exercise.exerciseStop(ctx,y);
  else if(modal==='photoRules') exercise.photoRules(ctx,y);
  else if(modal==='checkinResult') exercise.checkinResult(ctx,y,h);
  else if(modal==='diary') exercise.diary(ctx,y,h);
  else if(modal==='diaryPhoto') exercise.diaryPhoto(ctx,y,h);
  else if(modal==='adResult') growth.adResultPage(ctx,y);
  else if(modal==='snacks') growth.snacks(ctx,y);
  else if(modal==='snackHelp') growth.snackHelp(ctx,y);
  else if(modal==='wisdomHelp') growth.wisdomHelp(ctx,y);
  else if(modal==='training') growth.training(ctx,y);
  else if(modal==='skinDetail') skin.skinDetail(ctx,y);
  else if(modal==='checkin') skin.checkin(ctx,y,h,closeModal);
  else if(modal==='skins') skin.skins(ctx,y);
  else if(modal==='menu') {
    const { state, simulationHome, startDraft, telemetry } = ctx;
    text('营地菜单',36,y+32,FS.sheet,B.light,true);
    text('复制诊断',LW-101,y+32,FS.cap,B.pink,true,'right');
    hit(LW-158,y+18,60,28,()=>{
      const log=telemetry.text()||'暂无错误记录。';
      if(typeof ctx.wx.setClipboardData==='function') ctx.wx.setClipboardData({data:log,success:()=>{ctx.status='诊断信息已复制，可直接粘贴反馈。';},fail:()=>{ctx.status='复制失败，请重试。';}});
      else ctx.status='当前环境无法复制诊断信息。';
    });
    wrap('十二生肖 · 十五日竞速',36,y+70,LW-72,17,B.dim,FS.body);
    // 三组：外观 / 记录 / 设置，组标题 11px 浅色，组间 22px
    let gy=y+96;
    const group=(title,items)=>{
      text(title,36,gy,FS.cap,B.faint,true);
      gy+=18;
      items.forEach(([label,click,kind])=>{button(label,36,gy,LW-72,BTN.md,click,kind||'subtle');gy+=BTN.md+10;});
      gy+=12;
    };
    group('外观',[
      ['手选生肖',()=>startDraft('animals'),'primary'],
      ['按出生年月选本命',()=>startDraft('birth')],
      ['更换配色',()=>startDraft('colors')],
      ['生肖皮肤',()=>{ctx.skinMessage='';show('skins');}]
    ]);
    group('记录',[['查看十五日记录',()=>{show('');ctx.go('records');}]]);
    group('设置',[
      ['音量设置',()=>show('settings')],
      ['修改名字',()=>{ctx.nameDraft=state.name;ctx.nameError='';show('rename');}],
      [simulationHome?'开发模拟设置':'微信运动设置',()=>show(simulationHome?'simulation':'source')]
    ]);
    text('旧存档保留，不计入真实数据。',36,gy+14,FS.cap,B.dim);
  } else if(modal==='settings') {
    const { sound, saveAudio, slider } = ctx;
    text('音量设置',36,y+32,FS.sheet,B.light,true);
    wrap('游戏音乐与操作音效分别调节，左右滑动滑块，设置会自动保存。',36,y+72,LW-72,20,B.dim,FS.body);
    const value=v=>`${Math.round(v*100)}%`;
    text('游戏音乐',36,y+142,FS.h3,B.light,true);
    text(value(sound.musicVolume()),LW-36,y+142,FS.h3,B.pink,true,'right');
    slider(36,y+166,LW-72,sound.musicVolume(),v=>{sound.setMusicVolume(v);sound.play('tick');});
    text('操作音效',36,y+222,FS.h3,B.light,true);
    text(value(sound.sfxVolume()),LW-36,y+222,FS.h3,B.pink,true,'right');
    slider(36,y+246,LW-72,sound.sfxVolume(),v=>{sound.setSfxVolume(v);sound.play('tick');});
    const halfW=(LW-72-12)/2;
    button('试音',36,y+296,halfW,BTN.md,()=>sound.play('confirm'));
    button('恢复默认',36+halfW+12,y+296,halfW,BTN.md,()=>{
      sound.setMusicVolume(.4);sound.setSfxVolume(.7);saveAudio();sound.play('confirm');
    },'blue');
  } else if(modal==='simulation') {
    const { simulation, simulationHome, simulationStatus, doing, eventBusy } = ctx;
    const date=C.bjDay(Date.now()), day=C.seasonDay(date,simulation.start), valid=C.validDay(day);
    text('模拟赛季 · 独立任务',36,y+32,FS.sheet,B.light,true);
    wrap('仅供试玩，不读取、不修改微信运动；前台每秒模拟一步，退出或切后台自动暂停。',36,y+75,LW-72,20,B.dim,FS.body);
    text(!simulation.start?'尚未开始模拟赛季':day<0?'模拟赛季尚未开始':valid?`进行中 · 第 ${day+1} / 15 日`:'模拟赛季已结束',36,y+145,FS.h3,B.light,true);
    text(simulation.start?`${simulation.start} 至 ${C.dayPlus(simulation.start,14)}（北京时间）`:'点击开始，以今日北京时间为第一日。',36,y+175,FS.sub,B.dim);
    text(valid?`今日 ${date} · ${num(simulation.days[date]||0)} / ${num(C.dailyGoal(day))} 步`:`今日 ${date}`,36,y+205,FS.sub,B.light,true);
    text(`模拟训练点 ${simulation.training.points} · 与真实奖励独立`,36,y+235,FS.sub,B.leaf,true);
    button(simulation.start?'重新开始赛季':'开始模拟赛季',36,y+260,LW-72,BTN.md,()=>{if(simulation.start) show('simulationConfirm');else {S.startSeason(simulation,Date.now());ctx.saveSimulation();}},'primary');
    button(simulation.running?'暂停计步':'开始计步',36,y+312,LW-72,BTN.md,valid?()=>{S.setRunning(simulation,!simulation.running,Date.now());ctx.saveSimulation();}:null,valid?'blue':'disabled');
    button(simulationHome?'切回正式模式':'启用开发模拟模式',36,y+362,LW-72,BTN.md,simulationHome?()=>{ctx.pauseSimulation();ctx.simulationState=ctx.state;ctx.simulationHome=false;ctx.state=ctx.formalState;show('');ctx.go(ctx.state.adopted?'home':'welcome');}:simulation.start&&!doing&&!eventBusy&&!ctx.choosingPhoto?()=>{ctx.formalState=ctx.state;ctx.simulationHome=true;ctx.state=ctx.simulationState;if(!ctx.state.adopted){ctx.state.adopted=true;ctx.persist();}show('');ctx.go('home');}:null,simulationHome?'blue':simulation.start?'primary':'disabled');
    text(simulationStatus||'模拟模式完全独立；运动计划打卡也计入模拟，重启后恢复正式模式。',36,y+420,FS.cap,simulationStatus?B.pink:B.dim);
  } else if(modal==='simulationConfirm') {
    const { simulation } = ctx;
    text('确认重新开始模拟赛季？',LW/2,y+47,FS.sheet,B.light,true,'center');
    wrap('当前模拟赛季的步数和训练点将被覆盖，真实微信赛季不受影响。',36,y+85,LW-72,20,B.dim,FS.body);
    button('确认重开',36,y+158,LW-72,BTN.md,()=>{S.startSeason(simulation,Date.now());ctx.simulationState.real.bonus={};ctx.simulationState.real.adCounts={};ctx.simulationState.real.exercise={days:{},counts:{},plan:null,photos:[]};ctx.saveSimulation();show('simulation');},'primary');
    button('取消',36,y+216,LW-72,BTN.md,()=>show('simulation'));
  } else if(modal==='rename') {
    const { editName } = ctx;
    text('修改名字',36,y+32,FS.sheet,B.light,true);
    text('点击输入名字，最多 12 个字符。',36,y+76,FS.body,B.dim);
    rect(36,y+97,LW-72,48,R.md,'#f5ecdc',B.line);
    text(ctx.nameDraft||'点击输入名字',50,y+121,FS.h2,ctx.nameDraft?B.light:B.faint);
    hit(36,y+97,LW-72,48,editName);
    text(ctx.nameError,36,y+168,FS.sub,B.pink);
    button('保存名字',36,y+195,LW-72,BTN.lg,()=>{
      const name=C.playerName(ctx.nameDraft);
      if(!name) { ctx.nameError='请输入 1–12 个字符，不能包含控制字符。';return; }
      if(ctx.keyboardOpen && typeof ctx.wx.hideKeyboard==='function') ctx.wx.hideKeyboard();
      ctx.state.name=name;ctx.persist();show('');
    },'primary');
  } else if(modal==='lineageDetail') {
    const { state } = ctx;
    const animal=state.lineage[ctx.lineageIndex];
    text(`第 ${ctx.lineageIndex+1} 代 · ${animal}`,36,y+36,FS.sheet,B.light,true);
    text('领养记录 · 生肖',36,y+75,FS.body,B.dim);
    text('生肖固定技能',36,y+116,FS.h2,B.light,true);
    C.fixedSkills(animal).forEach((skill,i)=>text(`${skill.name} · ${C.PHASES[i]}减少 0.12 秒`,36,y+149+i*30,FS.body,B.dim));
    wrap('历史记录只保存生肖；当时的配色、品质和其他详情未记录，无法还原。',36,y+255,LW-72,19,B.dim,FS.sub);
  } else if(modal==='animals') {
    const { startDraft } = ctx;
    text('选择你的生肖',36,y+32,FS.sheet,B.light,true);
    text('外观自由选择，不影响基础战力。',36,y+62,FS.sub,B.dim);
    ctx.animalTiles(36,y+80);
    button('按出生年月选本命',36,y+328,LW-72,BTN.md,()=>startDraft('birth'),'primary');
    text('只保存选中的生肖与配色，不保存出生信息。',36,y+388,FS.cap,B.dim);
  } else if(modal==='birth') onboarding.birthView(ctx,y,h);
  else if(modal==='confirm') {
    const { draft } = ctx;
    text(ctx.state.adopted?'确认更换外观？':'确认领养这位伙伴？',LW/2,y+47,R.xl-2,B.light,true,'center');
    text(`${draft.animal} · ${palette(draft.animal,draft.color).label}`,LW/2,y+91,FS.h2,B.pink,true,'center');
    text('之后仍可在血缘或菜单中更换。',LW/2,y+123,FS.body,B.dim,false,'center');
    button(ctx.state.adopted?'确认使用':'确认领养',36,y+156,LW-72,BTN.lg,ctx.adopt,'primary');
    button('返回调整',36,y+220,LW-72,BTN.md,()=>show(''));
  } else {
    const { stepEndpoint, doing, sync } = ctx;
    text('微信运动连接',36,y+32,FS.sheet,B.light,true);
    wrap(stepEndpoint?'授权后只读取今日北京日累计步数，由受信 HTTPS 服务解包；失败不会覆盖记录。':'这个副本尚未配置 AppID 对应的 HTTPS 运动服务；当前不会读取或宣称获得真实步数。',36,y+75,LW-72,20,B.dim,FS.body);
    if(stepEndpoint) {
      button(doing?'正在同步…':'授权并同步',36,y+145,LW-72,BTN.md,doing?null:sync,'primary');
      button('授权设置',36,y+197,LW-72,BTN.md,doing?null:()=>{
        if(typeof ctx.wx.openSetting==='function') ctx.wx.openSetting({fail:()=>{ctx.status='无法打开授权设置，请从微信客户端设置中调整。';}});
        else ctx.status='当前环境不能打开授权设置。';
      });
    } else text('详见 README 的真机配置章节。',36,y+164,FS.sub,B.pink);
    wrap(ctx.status||'未同步时不会显示真实步数；已有本地记录保留。',36,y+252,LW-72,17,B.dim,FS.sub);
    button('模拟步数 · 独立任务',36,y+320,LW-72,BTN.md,()=>show('simulation'),'subtle');
  }
  g.restore();
}
module.exports = { overlay };
