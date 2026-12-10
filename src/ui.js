const C = require('./core');
const {COURSE,FINISH_HOLD,canSettle}=require('./race-motion');
const {cameraPlan,raceFrame,stages:raceStages}=require('./race-camera');
const {paintCourse}=require('./race-track');
const {dialoguePlan,layoutDialogue}=require('./race-dialogue');
const { syncWeRun } = require('./werun');
const { createCompetition } = require('./competition');
const { createRaceAudio } = require('./race-audio');
const { createAudioEngine } = require('./audio');
const E = require('./week-event');
const BOTS = require('./week-bots');
const S = require('./simulation');
const { sprite, ellipse, diamond, polygon, palette } = require('./art');
const W = 390, KEY = 'zodiac-five-days-v1', NAV = 68;
const B = {
  bg:'#fbf6ef', panel:'#fff', line:'#ece1d2', light:'#3b3125', dim:'#6b5c48', faint:'#7c6d5a',
  pink:'#8a6412', blush:'#f9e3b2', rose:'#e9c87d', mint:'#a9d8bd', leaf:'#3f6b52',
  sky:'#a9c1d8', blue:'#6a5738', lavender:'#cdbd8f', gold:'#7a5a12', honey:'#fdf5e2', track:'#f3ead9'
};
// 设计语言：四档圆角、六级字号、三档按钮高度、固定间距，全站只用这些值。
const R = { sm:10, md:14, lg:18, xl:22 };
const FS = { h1:24, sheet:20, h2:16, h3:15, body:13, sub:12, cap:11 };
const BTN = { sm:40, md:44, lg:50 };
const PAD = { page:20, card:16 };
const ticks = n => (n / 1000).toFixed(2) + 's';
const fmtClock = ms => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
  return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
};
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const snackIcons=['🥕','🍎','🍌','🎃','🍐','🍊','🍓','🍠','🧊','🍰','🥣','🍱','🍪','🌿'];
const sportIcons={篮球:'🏀',羽毛球:'🏸',足球:'⚽',乒乓球:'🏓',游泳:'🏊',跑步:'🏃',快走:'🚶',骑行:'🚴',跳绳:'🪢',瑜伽:'🧘',健身操:'🤸',力量训练:'🏋️',爬山:'⛰️',网球:'🎾',排球:'🏐',舞蹈:'💃',滑冰:'⛸️',徒步:'🥾'};
const feedDuration=4500, feedBubbleStart=750;
const trackPreview=(()=>{try{const m=/[?&]track=(\d+)/.exec((globalThis.location&&globalThis.location.search)||'');return m?Math.min(4,Math.max(0,Number(m[1]))):null;}catch(_){return null;}})();
/* ===== 开发者模式（上线前删除） =====
   临时开关：每次进入游戏都默认开启开发者模式（开发模拟），方便测试。
   正式上线前删除：
   1) 本段说明与 DEV_MODE_DEFAULT；
   2) mount 参数里的 devMode 及其默认值；
   3) “默认开发者模式”初始化代码块（搜索 开发者模式）；
   4) header 里的“开发者模式”标识与菜单里的开发模拟开关（搜索 simulationHome）。
   全部标记均以“开发者模式”注释开头，可直接搜索定位。 */
const DEV_MODE_DEFAULT = true;
function mount({ canvas, wx, width, height, density, top = 0, bottom = 0, raf, stepEndpoint, competitionEndpoint, rewardedAdUnitId, roster, intro, devMode = DEV_MODE_DEFAULT, storageNotice = () => '', onFrame, createAudioContext }) {
  let muted=false;
  try { muted=wx.getStorageSync('zodiac-audio-muted')===true; } catch (_) {}
  const sound=createAudioEngine(createAudioContext || (typeof wx.createWebAudioContext==='function'?()=>wx.createWebAudioContext():null));
  try {
    sound.setMusicVolume(wx.getStorageSync('zodiac-audio-music'));
    sound.setSfxVolume(wx.getStorageSync('zodiac-audio-sfx'));
  } catch (_) {}
  const saveAudio=()=>{try {wx.setStorageSync('zodiac-audio-music',sound.musicVolume());wx.setStorageSync('zodiac-audio-sfx',sound.sfxVolume());} catch (_) {}};
  sound.music('menu');
  const audio=createRaceAudio(()=>sound.context(),muted,()=>sound.sfxOut());
  let dpr, scale, dx, dy, H, grow;
  function resize(view) {
    width=view.width;height=view.height;density=view.density ?? density;top=view.top ?? top;bottom=view.bottom ?? bottom;
    dpr=Math.min(3,density||1);scale=Math.min(Math.max(1,width)/W,1.9);
    dx=(width-W*scale)/2;dy=top;H=Math.max(0,(height-top-bottom)/scale);
    grow=Math.max(0,Math.min(54,(H-844)*.7));
    const pixelsW=Math.round(width*dpr),pixelsH=Math.round(height*dpr);
    if(canvas.width!==pixelsW)canvas.width=pixelsW;
    if(canvas.height!==pixelsH)canvas.height=pixelsH;
  }
  resize({width,height});
  const g = canvas.getContext('2d');
  const draw = (x,y,size,animal,t=Date.now(),coat,lean,idle=false) => sprite(g,x,y,size,animal,t,coat,roster,lean,idle);
  let raw;
  try { raw = wx.getStorageSync(KEY); } catch (_) {}
  let state = C.normalizeState(raw);
  let simulationRaw;
  try { simulationRaw=wx.getStorageSync('zodiac-simulation-v1'); } catch (_) {}
  const simulation=S.createSimulation(simulationRaw,Date.now());
  let simulationHome=false;
  let simulationStatus='';
  const simulationProfile=simulationRaw && simulationRaw.profile || {};
  let formalState=state, simulationState=C.normalizeState({...simulationProfile,real:{...simulationProfile.real,id:'simulation',start:simulation.start,account:'',days:simulation.days,training:simulation.training}});
  simulationState.real=simulationState.real||{id:'',start:'',account:'',days:{},bonus:{},adCounts:{},exercise:{days:{},counts:{},plan:null},training:simulation.training};
  simulationState.mode='real';
  const saveSimulation=()=>{try {wx.setStorageSync('zodiac-simulation-v1',{start:simulation.start,days:simulation.days,training:simulation.training,profile:simulationState});simulationStatus='';} catch (_) {simulationStatus='模拟存档不可用，进度只保留在本次会话。';}};
  const updateSimulationTraining=()=>{simulation.training=C.training(simulation.training,C.rewardDays(C.rewardDays(simulation.days,simulationState.real.exercise.days),simulationState.real.bonus),{start:simulation.start});};
  const pauseSimulation=()=>{if(simulation.start) {S.setRunning(simulation,false,Date.now());updateSimulationTraining();saveSimulation();}};
  if(typeof wx.onHide==='function') wx.onHide(()=>{pauseSimulation();ad=null;audio.stop();sound.pause();});
  if(!state.real) state.real={id:'',start:'',account:'',days:{},bonus:{},adCounts:{},exercise:{days:{},counts:{},plan:null},training:{points:0,attributes:[0,0,0,0,0],claimed:[]}};
  state.mode='real';
  // 开发者模式：默认进入开发模拟数据，上线前删除本段
  if(devMode) {
    formalState=state;
    simulationHome=true;
    state=simulationState;
    state.adopted=true;
  }
  let page = intro===false?(state.adopted?'home':'welcome'):'loading', modal = '', result = null, started = 0, isReplay = false, awardsAt = 0, cues = [], plan, dialogue=[];
  let stagingCount = 0, gunFired = false, chargeStarted = false;
  // 赛事：raceMode 区分本地练习赛、每周赛事与好友房；raceSeek 用于拖动进度条回看。
  let raceMode = 'practice', raceSeek = null, seekZone = null, lastYouRank = 0, rankGlow = 0;
  let weekCache = { key: '', data: null }, weekNote = '';
  let introStart = null;
  const introAnimals = (() => {
    const pool = C.ZODIAC.slice(), picked = [];
    while(picked.length<5) picked.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
    return picked;
  })();
  let draft, birthYear, birthMon, birthSide, wheelZones=[], lineageIndex=-1, wisdomFrom='', skinMessage='', checkinMessage='', skinDetailId='';
  let status = '', doing = false, nameDraft = '', nameError = '', keyboardOpen = false;
  let ad = null;
  let adResult = null;
  let realAdBusy = false;
  let feeding = null;
  let exerciseSport='', exerciseDraft='', exerciseMinutes='30', exerciseMessage='', choosingPhoto=false;
  const competition=createCompetition(wx,competitionEndpoint);
  const kinds=[['national','全国赛'],['province','省赛'],['daily','日赛'],['friend','好友赛']];
  let eventKind='national', events=[], ranking=null, eventMessage='', eventBusy=false, province='', inviteCode='';
  function eventAction(action) {
    if(simulationHome)return;
    if(eventBusy)return;
    eventBusy=true;eventMessage='正在连接赛事服务…';
    Promise.resolve().then(action).catch(e=>{events=[];ranking=null;eventMessage=e.message||'赛事请求失败。';}).finally(()=>{eventBusy=false;});
  }
  async function loadEvents() {
    const data=await competition.events();
    if(!Array.isArray(data.events))throw Error('赛事列表格式无效。');
    events=data.events;eventMessage='赛事列表已更新。';
  }
  function eventInput(which) {
    if(keyboardOpen||typeof wx.showKeyboard!=='function') {eventMessage='当前环境无法输入。';return;}
    keyboardOpen=true;
    const input=e=>{if(e&&typeof e.value==='string') {if(which==='province')province=e.value.trim();else inviteCode=e.value.trim();}};
    const done=e=>{input(e);keyboardOpen=false;wx.offKeyboardInput?.(input);wx.offKeyboardConfirm?.(done);wx.offKeyboardComplete?.(done);};
    wx.onKeyboardInput?.(input);wx.onKeyboardConfirm?.(done);wx.onKeyboardComplete?.(done);
    wx.showKeyboard({defaultValue:which==='province'?province:inviteCode,maxLength:which==='province'?32:64,multiple:false,confirmType:'done',inputRect:{x:dx+30*scale,y:dy+150*scale,width:330*scale,height:44*scale},fail:()=>{done();eventMessage='无法打开输入。';}});
  }
  let hits = [], sliderZones = [], scroll = 0, modalScroll = 0, hitOffset = 0, hitLimit = H, gesture, hitScale = 1, hitX = 0;
  const persist = () => { if(simulationHome) {simulationState=state;saveSimulation();return;} try { wx.setStorageSync(KEY,state.real.id?state:{...state,real:null}); } catch (_) { status = '本地存储不可用，进度只保留在本次会话。'; } };
  const currentTraining = () => simulationHome ? simulation.training : state[state.mode].training;
  const currentAttributes = () => C.totalWithSkin(state,currentTraining().attributes);
  const skinText = skin => skin.bonus.map((value,i)=>value?`${C.ATTRIBUTES[i]}+${value}`:'').filter(Boolean).join(' ');
  const active = () => simulationHome ? {season:{id:simulation.start?'simulation':'',start:simulation.start},days:C.rewardDays(simulation.days,state.real.exercise.days),today:C.seasonDay(C.bjDay(Date.now()),simulation.start)} : state.mode === 'demo' ? { season: C.DEMO, days: C.rewardDays(state.demo.days,state.demo.exercise.days), today: state.demo.today } :
    { season: state.real, days: C.rewardDays(state.real.days,state.real.exercise.days), today: state.real.id?C.seasonDay(C.bjDay(Date.now()),state.real.start):NaN };
  function editMinutes() {
    if(keyboardOpen || typeof wx.showKeyboard!=='function') { exerciseMessage='当前环境无法输入时长。';return; }
    keyboardOpen=true;
    const input=e=>{if(modal==='exercise' && e && typeof e.value==='string') exerciseMinutes=e.value;};
    const done=e=>{input(e);keyboardOpen=false;wx.offKeyboardInput?.(input);wx.offKeyboardConfirm?.(done);wx.offKeyboardComplete?.(done);};
    wx.onKeyboardInput?.(input);wx.onKeyboardConfirm?.(done);wx.onKeyboardComplete?.(done);
    const y=244-modalScroll;
    wx.showKeyboard({defaultValue:exerciseMinutes,maxLength:4,multiple:false,confirmType:'done',inputRect:{x:dx+36*scale,y:dy+y*scale,width:318*scale,height:44*scale},fail:()=>{done();exerciseMessage='无法打开输入。';}});
  }
  function photoExercise() {
    if(choosingPhoto || typeof wx.chooseImage!=='function') { exerciseMessage='当前环境无法选择照片。';return; }
    const mode=state.mode, wasSimulation=simulationHome, current=active(), currentSeason=current.season, date=C.validDay(current.today)?C.dayPlus(current.season.start,current.today):null;
    if(!date || ((state[mode].exercise.counts||{})[date]||0)>=C.EXERCISE_LIMIT) { exerciseMessage='今日打卡次数已用完或不在赛季内。';return; }
    choosingPhoto=true;
    wx.chooseImage({count:1,sourceType:['album','camera'],success:res=>{
      choosingPhoto=false;
      const current=active(), now=C.validDay(current.today)?C.dayPlus(current.season.start,current.today):null;
      if(!res || !Array.isArray(res.tempFilePaths) || !res.tempFilePaths[0]) {exerciseMessage='未选择照片，打卡未完成。';return;}
      if(simulationHome!==wasSimulation || state.mode!==mode || now!==date || current.season.id!==currentSeason.id || current.season.start!==currentSeason.start || current.season.account!==currentSeason.account) {exerciseMessage='日期、模式或账户已变化，请重新打卡。';return;}
      if(simulationHome) state.real={...state.real,id:'simulation',start:simulation.start,days:simulation.days,training:simulation.training};
      const next=C.completeExercise(state,mode,date);
      if(next===state) {exerciseMessage='打卡未完成，请重试。';return;}
      const added=(next[mode].exercise.days[date]||0)-((state[mode].exercise.days||{})[date]||0);
      const wisdom=(next[mode].training.attributes[C.WISDOM]||0)-((state[mode].training.attributes||[])[C.WISDOM]||0);
      const snack=C.SNACKS.find(name=>next.snacks[name]>state.snacks[name]);
      const learned=next.skills.length>state.skills.length?next.skills[next.skills.length-1]:null;
      const upgraded=C.ZODIAC.find(animal=>next.qualities[animal]!==state.qualities[animal]);
      state=next;if(simulationHome) simulation.training=state.real.training;persist();exerciseMessage=`打卡完成，补充步数 +${num(added)} 已计入${wisdom>0?'，智慧 +'+wisdom:''}${snack?'；获得'+snack+' ×1':''}${learned?'，习得'+learned:''}${upgraded?'，'+upgraded+'提升至'+state.qualities[upgraded]:''}。`;
    },fail:()=>{choosingPhoto=false;exerciseMessage='照片选择取消或失败，打卡未完成。';}});
  }
  const go = (p) => { if(p!==page) { if(page==='race') {started=0;awardsAt=0;audio.stop();} if(p==='race') result=null; page=p; scroll=0; if(p!=='race') sound.music('menu'); } };
  const finishExercise = (now) => {
    const plan=state[state.mode].exercise.plan;
    if(!plan) return;
    let changed=false;
    if(!Number.isFinite(plan.start)) {plan.start=now;changed=true;}
    if(!Number.isFinite(plan.end) && now>=plan.start+plan.minutes*60000) {plan.end=plan.start+plan.minutes*60000;changed=true;}
    if(changed) persist();
  };
  const show = (m) => { modal=m;modalScroll=0; };
  function editName() {
    if(keyboardOpen || typeof wx.showKeyboard!=='function') { if(!keyboardOpen) nameError='当前环境不支持输入，请更换环境。'; return; }
    keyboardOpen=true;
    const input=e=>{ if(modal==='rename') { nameDraft=e.value;nameError=''; } };
    const done=e=>{ if(e && typeof e.value==='string') input(e); cleanup(); };
    function cleanup() {
      keyboardOpen=false;
      if(typeof wx.offKeyboardInput==='function') wx.offKeyboardInput(input);
      if(typeof wx.offKeyboardConfirm==='function') wx.offKeyboardConfirm(done);
      if(typeof wx.offKeyboardComplete==='function') wx.offKeyboardComplete(done);
    }
    if(typeof wx.onKeyboardInput==='function') wx.onKeyboardInput(input);
    if(typeof wx.onKeyboardConfirm==='function') wx.onKeyboardConfirm(done);
    if(typeof wx.onKeyboardComplete==='function') wx.onKeyboardComplete(done);
    const y=Math.max(12,(H-modalHeight())/2)+97-modalScroll;
    wx.showKeyboard({defaultValue:nameDraft,maxLength:24,multiple:false,confirmHold:false,confirmType:'done',inputRect:{x:dx+36*scale,y:dy+y*scale,width:318*scale,height:48*scale},fail:()=>{cleanup();nameError='无法打开输入，请重试。';}});
  }
  const clearBirth = () => { birthYear=null; birthMon=null; birthSide=null; };
  const startDraft = (via) => {
    draft={ origin:page, via, animal:state.animal, color:state.color };
    if(via==='colors') { show('');go('preview'); }
    else if(via==='birth') { clearBirth();show('birth'); }
    else show('animals');
  };
  const preview = (animal) => { draft.animal=animal;clearBirth();show('');go('preview'); };
  const cancelPreview = () => {
    go(draft.origin);
    if(draft.via==='birth') { clearBirth();show('birth'); }
    if(draft.via==='animals') show('animals');
  };
  const adopt = () => {
    state=C.recordAdoption(state,draft.animal);
    if(!state.adopted || state.name===state.animal) state.name=draft.animal;
    state.animal=draft.animal;state.color=draft.color;state.adopted=true;
    draft=null;clearBirth();show('');go('home');persist();sound.play('confirm');
  };
  function rect(x,y,w,h,r,fill,stroke,lw=1) {
    r = Math.min(r,w/2,h/2);
    g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r);
    g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath();
    if(fill){g.fillStyle=fill;g.fill();} if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke();}
  }
  function card(x,y,w,h,r=R.lg,fill=B.panel) {
    rect(x,y+2,w,h,r,'#5b45280f');
    rect(x,y,w,h,r,fill,B.line);
  }
  function text(t,x,y,s=14,c=B.light,bold=false,align='left') {
    g.fillStyle=c; g.font=(bold?'bold ':'')+s+'px '+fontFamily;
    g.textBaseline='middle'; g.textAlign=align; g.fillText(String(t),x,y);
  }
  function rule(x,y,x2,y2,c,w=1) {
    g.beginPath(); g.moveTo(x,y); g.lineTo(x2,y2); g.strokeStyle=c; g.lineWidth=w; g.lineCap='round'; g.stroke();
  }
  function hit(x,y,w,h,click) {
    x=hitX+x*hitScale;y*=hitScale;w*=hitScale;h*=hitScale;
    const first=Math.max(0,y-hitOffset), last=Math.min(hitLimit,y-hitOffset+h);
    if(click && first<last) hits.push({ x,y:first,w,h:last-first,click });
  }
  function button(label,x,y,w,h,click,kind='outline',font=0) {
    const main = kind==='primary', subtle = kind==='subtle', off=kind==='disabled';
    const fill=off?B.track:main?B.blush:subtle?'#f5ecdc':kind==='blue'?'#f3e7cf':kind==='gold'?'#ffdf82':B.panel;
    rect(x,y,w,h,h>=BTN.lg?16:h>=BTN.md?R.md:R.sm-2,fill,main?'#e5bd68':kind==='blue'?'#e4d4b8':kind==='gold'?'#efd184':B.line);
    text(label,x+w/2,y+h/2,font||(h>=BTN.md?FS.h3:FS.body),off?'#8a7c66':main?B.pink:kind==='blue'?B.blue:kind==='gold'?'#70420d':B.light,true,'center');
    hit(x,y,w,h,click);
  }
  // 音量滑块：拖动即时生效，松开后保存；点击轨道也会直接跳转
  function slider(x,y,w,value,onChange) {
    const cy=y, v=Math.max(0,Math.min(1,Number(value)||0)), knob=x+w*v;
    rect(x,cy-5,w,10,5,'#eadfce');
    if(v>0) rect(x,cy-5,Math.max(10,w*v),10,5,B.pink);
    ellipse(g,knob,cy,11,11,'#fffaf3');
    g.beginPath();g.arc(knob,cy,11,0,Math.PI*2);g.strokeStyle=B.rose;g.lineWidth=1.4;g.stroke();
    sliderZones.push({x,y:cy-20,w,h:40,at:vx=>Math.max(0,Math.min(1,(vx-x)/w)),set:onChange});
  }
  function adButton(x,y,w,h) {
    const day=C.bjDay(Date.now()),current=active(),valid=!!current.season.id && C.validDay(current.today),count=state.real.adCounts[day]||0;
    const available=simulationHome || !!rewardedAdUnitId && typeof wx.createRewardedVideoAd==='function';
    button(simulationHome?`模拟广告 ${count}/20`:available?`观看广告 ${count}/20`:'广告未配置',x,y,w,h,valid&&available&&!realAdBusy&&count<C.AD_LIMIT?()=>{
      if(simulationHome) {ad={start:Date.now(),day,seasonId:simulation.start};return;}
      const season={...current.season}, mode=state.mode;
      let video, settled=false;
      const cleanup=()=>{if(video && typeof video.offClose==='function')video.offClose(close);if(video && typeof video.offError==='function')video.offError(fail);realAdBusy=false;};
      const fail=()=>{if(settled)return;settled=true;cleanup();status='广告加载或播放失败，未发放奖励。';adResult=null;show('adResult');};
      const close=res=>{
        if(settled)return;settled=true;cleanup();
        const now=active();
        if(!res || res.isEnded!==true) {status='广告未完整观看，未发放奖励。';adResult=null;}
        else if(simulationHome || state.mode!==mode || C.bjDay(Date.now())!==day || now.season.id!==season.id || now.season.start!==season.start || now.season.account!==season.account) {status='日期、模式或账户已变化，未发放奖励。';adResult=null;}
        else {const reward=C.adReward(state,mode,day);state=reward.state;adResult=reward.snack?reward:null;status=reward.snack?'':'本日广告次数已用完。';if(reward.snack)persist();}
        show('adResult');
      };
      try {
        video=wx.createRewardedVideoAd({adUnitId:rewardedAdUnitId});realAdBusy=true;
        video.onClose(close);video.onError(fail);
        Promise.resolve(video.show()).catch(()=>Promise.resolve(video.load()).then(()=>video.show())).catch(fail);
      } catch (_) {fail();}
    }:null,valid&&available&&!realAdBusy&&count<C.AD_LIMIT?'primary':'disabled');
  }
  function linesOf(t,max,size) {
    g.font=size+'px '+fontFamily;
    const lines=[];
    for (const part of t.split('\n')) {
      let line='';
      for(const ch of part) {
        if(line && g.measureText(line+ch).width>max) { lines.push(line);line=''; }
        line+=ch;
      }
      lines.push(line);
    }
    return lines;
  }
  function wrap(t,x,y,max,spacing,color=B.dim,size=11) {
    linesOf(t,max,size).forEach((line,i)=>text(line,x,y+i*spacing,size,color));
  }
  function clip(y,h) { g.beginPath();g.rect(0,y,W,h);g.clip(); }
  function pill(label,x,y,w,fill,ink) { rect(x,y,w,24,12,fill);text(label,x+w/2,y+12,11,ink,true,'center'); }
  function icon(kind,x,y,c) {
    const ln=(a,b,d,e)=>rule(x+a,y+b,x+d,y+e,c,1.75);
    const box=(a,b,w,h,r=1)=>rect(x+a,y+b,w,h,r,null,c);
    if(kind==='menu') { for (const yy of [-6,0,6]) ln(-8,yy,8,yy); }
    if(kind==='home') {
      // A small dragon head, not an imported glyph or asset.
      polygon(g,[[x-11,y+4],[x-11,y-1],[x-6,y-4],[x-5,y-9],[x-1,y-6],[x+5,y-6],[x+8,y-11],[x+9,y-3],[x+11,y+3],[x+8,y+9],[x-6,y+9]],c);
      ellipse(g,x-3,y-1,1.5,1.5,'#fff');
    }
    if(kind==='records') {
      ln(-10,9,10,9);
      [-7,0,7].forEach((xx,i)=>rect(x+xx-2,y+6-(i+1)*5,4,(i+1)*5,1,c));
    }
    if(kind==='race') {
      ln(-8,-9,-8,10);box(-8,-9,17,12,0);
      [[-7,-8],[1,-8],[-3,-3],[5,-3],[-7,1],[1,1]].forEach(([a,b])=>rect(x+a,y+b,4,3,0,c));
    }
    if(kind==='codex') {
      box(-9,-8,18,16,3);ln(0,-8,0,8);
      for(const yy of [-3,2]) { ln(-6,yy,-3,yy);ln(3,yy,6,yy); }
    }
    if(kind==='report') {
      box(-8,-9,16,18,3);[4,4,1].forEach((a,i)=>ln(-4,i*5-5,a,i*5-5));
    }
  }
  function nav() {
    const y=Math.max(0,H-(fullPage()?0:NAV));
    rect(0,y,W,NAV,0,B.panel); rule(0,y,W,y,B.line);
    [['home','生肖'],['records','记录'],['event','赛事'],['codex','血缘'],['report','战报']].forEach(([p,name],i) => {
      const x=4+i*77,cx=x+37,on=page===p;
      if(on) rect(cx-30,y+8,60,33,17,B.blush);
      icon(p==='event'?'race':p,cx,y+24,on?B.pink:B.faint);
      text(name,cx,y+54,12,on?B.pink:B.dim,on,'center');
      hit(x,y,75,NAV,()=>go(p));
    });
  }
  function header(title, kicker) {
    diamond(g,26,23,4.5,B.pink); text(kicker,39,23,FS.cap,B.dim,true);
    text(title,20,54,FS.h1,B.light,true);
    pill(simulationHome?'开发者模式':'真实数据 / 本地',258,42,112,B.honey,B.dim);
    rule(20,77,370,77,B.line);
  }
  // 卡片标题行：16px 粗体标题 + 右侧 12px 主色动作 + 细分隔线，卡片内边距统一 16。
  function cardHead(title,y,action,actionClick) {
    text(title,36,y,FS.h2,B.light,true);
    if(action) text(action,354,y,FS.sub,B.pink,true,'right');
    rule(36,y+17,354,y+17,B.line);
    if(actionClick) hit(20,y-18,350,36,actionClick);
  }
  function heart(x,y,r,fill) {
    g.beginPath();g.moveTo(x,y+r*.8);
    g.bezierCurveTo(x-r*1.9,y-r*.45,x-r*.5,y-r*1.5,x,y-r*.62);
    g.bezierCurveTo(x+r*.5,y-r*1.5,x+r*1.9,y-r*.45,x,y+r*.8);
    g.fillStyle=fill;g.fill();
    ellipse(g,x-r*.39,y-r*.5,r*.15,r*.23,'#ffffffcf',.4);
  }
  function bar(x,y,w,h,value,color) {
    const n=Math.max(0,Math.min(1,value));
    rect(x,y,w,h,h/2,B.track);
    if(n>0) rect(x,y,Math.max(3,w*n),h,h/2,color);
  }
  function animalTiles(x,y) {
    C.ZODIAC.forEach((animal,i)=>{
      const xx=x+i%4*81, yy=y+Math.floor(i/4)*79, on=animal===state.animal;
      rect(xx,yy,74,73,R.md,on?B.blush:B.panel,on?B.pink:B.line,on?2:1);
      if(on) rect(xx+3,yy+3,68,67,R.md-3,null,B.blush);
      draw(xx+37,yy+29,42,animal,undefined,state.color);text(animal,xx+37,yy+58,FS.body,on?B.pink:B.light,true,'center');
      hit(xx,yy,74,73,()=>{if(!modal) draft={origin:page,via:'colors',animal,color:state.color};preview(animal);});
    });
  }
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
  const homeNote = () => [status || stepRule,storageNotice()].filter(Boolean).join('\n');
  const noteExtra = () => (linesOf(homeNote(),318,11).length-1)*14;
  function camp(now) {
    const current=simulationHome?{season:{id:simulation.start?'simulation':'',start:simulation.start},days:C.rewardDays(simulation.days,state.real.exercise.days),today:C.seasonDay(C.bjDay(now),simulation.start)}:active();
    const {season,days,today}=current;
    const demo=simulationHome || state.mode==='demo', live=C.validDay(today), day=live?C.dayPlus(season.start,today):null;
    const bonus=day ? state[state.mode].bonus[day]||0 : 0;
    const steps=day ? C.rewardDays(days,state[state.mode].bonus)[day] : undefined;
    const goal=live?C.dailyGoal(today):null;
    card(20,20,52,52,R.md); icon('menu',46,38,B.light); text('菜单',46,59,FS.cap,B.light,true,'center');
    hit(20,20,52,52,()=>show('menu'));
    text(`星期${'日一二三四五六'[new Date(C.dateMs(C.bjDay(now))).getUTCDay()]}`,370,30,FS.sub,B.dim,false,'right');
    const countdown=seasonLabel(season,today,demo,now);
    text(countdown,370,53,FS.body,B.light,true,'right');
    button(simulationHome?'开发者模式':'微信运动',288,69,82,BTN.sm,()=>show(simulationHome?'simulation':'source'),'subtle');
    const canCheckin=state.checkin.last!==C.bjDay(Date.now());
    ellipse(g,343,151,27,27,'#fdf7ea');
    g.beginPath();g.arc(343,151,27,0,Math.PI*2);g.strokeStyle=canCheckin?B.rose:B.line;g.lineWidth=1.4;g.stroke();
    text('签到',343,145,FS.sub,B.light,true,'center');
    text(`第${state.checkin.index+1}天`,343,160,FS.cap,canCheckin?B.pink:B.faint,false,'center');
    if(canCheckin) ellipse(g,365,133,4,4,B.pink);
    hit(316,124,54,54,()=>{checkinMessage='';show('checkin');});

    const cx=195, cy=169+grow*.56;
    const aura=g.createRadialGradient(cx,cy,8,cx,cy,108);
    const worn=C.wornSkin(state);
    aura.addColorStop(0,worn?worn.tint+'6b':'#fbeed6');aura.addColorStop(1,'#fbf6ef00');
    ellipse(g,cx,cy,112,110,aura);
    ellipse(g,cx,cy+89,74,8,'#5c452838');
    [[98,-30,5],[282,7,6],[107,39,3],[264,-55,3],[292,51,4]].forEach(([x,y,s],i)=>diamond(g,x,cy+y,s,i%2?'#e3cfa4':'#efd0dc'));
    for(const [x,y,r,c] of [[156,-77,10,'#e5a2b9'],[184,-90,13,'#e9aec2'],[216,-80,11,'#e4a3ba'],[237,-58,6,'#edc0ce']]) {
      heart(x,cy+y+Math.sin(now/650+x)*2,r,c);
    }
    const elapsed=feeding && feeding.animal===state.animal ? Math.max(0,now-feeding.start) : feedDuration;
    const chewing=elapsed>=750 && elapsed<1800;
    const bounce=chewing?Math.abs(Math.sin((elapsed-750)/110))*5:elapsed>=1800 && elapsed<feedDuration?Math.sin((elapsed-1800)/150)*3:0;
    draw(cx,cy-bounce,190,state.animal,now,state.color,chewing?Math.sin((elapsed-750)/110)*.035:0,elapsed>=feedDuration);
    if(elapsed<750) {
      const p=Math.min(1,elapsed/750), eased=p*p*(3-2*p);
      text(feeding.icon,305-105*eased,cy+55-45*eased-Math.sin(p*Math.PI)*25,26*(1-.4*eased),B.light,false,'center');
    }
    card(20,cy+18,62,62,R.md);
    text('🥕',41,cy+38,22,B.light,false,'center');
    text(`×${Object.values(state.snacks).reduce((a,b)=>a+b,0)}`,72,cy+36,FS.cap,B.dim,true,'right');
    text('点心',51,cy+67,FS.cap,B.light,true,'center');
    hit(20,cy+18,62,62,()=>{if(!feeding || Date.now()-feeding.start>=feedDuration) show('snacks');});
    const nameY=296+grow;
    const quality=state.qualities[state.animal]||'普通';
    const qualityStyle={普通:['#fbe3a3','#785a28'],稀有:['#dceefa','#37658a'],神奇:['#e9ddf7','#704d90'],极品:['#ffe0c5','#a2512a']}[quality];
    if(elapsed<feedBubbleStart || elapsed>=feedDuration) {
      const nameSize=Math.min(23,Math.floor(150/Array.from(state.name).length));
      g.font='bold '+nameSize+'px '+fontFamily;
      const nameW=g.measureText(state.name).width, left=Math.round((W-(nameW+12+70))/2);
      text(state.name,left,nameY,nameSize,B.light,true);
      pill(quality,left+nameW+12,nameY-12,70,qualityStyle[0],qualityStyle[1]);
    }

    const sy=333+grow;
    card(20,sy,350,163+noteExtra());
    text(simulationHome?'今天 · 模拟步数':'今天',36,sy+17,FS.sub,simulationHome?B.pink:B.dim,true);
    const stepText=steps===undefined?(demo?'0':'—'):num(steps);
    text(stepText,35,sy+53,stepText.length>10?Math.max(16,Math.floor(400/stepText.length)):39,B.light,true);
    const tw=g.measureText(stepText).width;
    text(goal?`/ ${num(goal)} 步`:season.id?'/ 赛季外':'/ 未同步',Math.min(266,43+tw),sy+63,FS.h3,B.light,true);
    bar(36,sy+84,318,8,goal?(steps||0)/goal:0,B.mint);
    rule(36,sy+103,354,sy+103,B.line);
    const suggestions=['散步','慢跑','爬楼梯','舒展身体','轻快步行','骑行','原地踏步'];
    const suggestion=suggestions[Math.floor(C.dateMs(C.bjDay(now))/C.DAY)%suggestions.length];
    text(`今日运动建议：${suggestion}（非运动记录）`,36,sy+118,FS.sub,B.light,true);
    text(simulationHome?`模拟任务 · 运动补充 ${num(day?state.real.exercise.days[day]||0:0)} · 不计入微信运动`:`自报估算 ${num(day?state[state.mode].exercise.days[day]||0:0)} · 旧奖励 ${num(bonus)}`,36,sy+134,FS.cap,B.leaf,true);
    const note=homeNote();
    // Notes live outside the primary number/progress line, so sync errors can wrap.
    wrap(note,36,sy+151,318,14,B.dim,FS.cap);
    const ay=sy+173+noteExtra();
    card(20,ay,350,170);
    cardHead('训练能力',ay+20,`可分配 ${currentTraining().points} 点  ›`,()=>show('training'));
    const attributes=currentAttributes();
    C.ATTRIBUTES.forEach((label,i)=>{
      const ry=ay+49+i*16;
      text(label,36,ry,FS.cap,B.dim,true);
      const value=attributes[i];
      bar(126,ry-4,160,8,value/C.ATTRIBUTE_CAPS[i],['#db8fa5','#80bda9','#d6ac70','#a494c6','#83b4cf','#e0be65'][i]);
      if(currentTraining().points>0) {
        rect(293,ry-7,14,14,7,B.blush);
        text('+',300,ry,FS.body,B.pink,true,'center');
        hit(289,ry-8,22,16,()=>show('training'));
      }
      text(num(value),354,ry,FS.sub,B.light,true,'right');
    });
    text('每日达标获得 2 点 · 点击训练能力分配',36,ay+154,FS.cap,B.dim);

    const by=ay+181;
    adButton(20,by,184,BTN.lg);
    button('运动定制计划',216,by,154,BTN.lg,()=>{exerciseMessage='';show('exercise');},'blue');
    text(simulationHome?'模拟广告 · 奖励仅限模拟':rewardedAdUnitId?'完整观看后领取奖励':'广告未配置，不发放奖励',112,by+43,FS.cap,B.dim,false,'center');
    if(elapsed>=feedBubbleStart && elapsed<feedDuration) {
      const pop=Math.min(1,(elapsed-feedBubbleStart)/200);
      g.save();g.globalAlpha=pop*Math.min(1,(feedDuration-elapsed)/300);
      rect(69,cy+97,252,52,16,'#fff9f5',B.rose);
      polygon(g,[[185,cy+97],[197,cy+88],[205,cy+97]],'#fff9f5');
      text('这个点心真好吃，',195,cy+113,13,B.pink,true,'center');
      text('我的身体更加健康了！',195,cy+133,13,B.pink,true,'center');
      heart(315,cy+91,5,'#e5a2b9');
      g.restore();
    }
  }
  function records() {
    const {season,days:baseDays,today}=active(), demo=simulationHome||state.mode==='demo', days=C.rewardDays(baseDays,state[state.mode].bonus);
    header('十五日记录',seasonLabel(season,today,demo,Date.now()));
    if(!season.id) { card(20,95,350,90);text('赛季未配置 · 微信运动未同步',36,140,FS.body,B.dim,true);return; }
    card(20,95,350,90);
    text('达标进度（含自报估算与旧奖励）',36,116,FS.sub,B.dim,true);
    text(num(Object.values(days).reduce((sum,steps)=>sum+steps,0)),36,151,26,B.light,true);
    pill('十五日累计',264,135,88,B.blush,B.pink);
    card(20,198,350,61+C.SEASON_DAYS*52);
    text('日期',36,221,FS.sub,B.dim,true);text('达标进度 / 目标',354,221,FS.sub,B.dim,true,'right');
    for(let i=0;i<C.SEASON_DAYS;i++) {
      const d=C.dayPlus(season.start,i), y=239+i*52, on=today===i;
      if(on) rect(30,y,330,47,R.sm,'#fdf3de');
      else rule(36,y+47,354,y+47,B.line);
      text(demo?`模拟第 ${i+1} 日`:d,40,y+24,FS.body,on?B.pink:B.light,true);
      if(on) text(demo?'模拟':'今日',demo?140:143,y+24,FS.cap,B.pink,true);
      // 固定宽度的数值列：数字右对齐到 296，斜杠与目标从 306 起，位置不随长度跳动
      text(days[d]===undefined?'—':num(days[d]),296,y+24,FS.body,days[d]===undefined?B.dim:B.light,false,'right');
      text('/ '+num(C.dailyGoal(i)),306,y+24,FS.sub,B.dim);
    }
    const end=282+C.SEASON_DAYS*52;
    wrap(stepRule,36,end,318,18,B.dim,FS.sub);
    button('返回生肖营地',20,end+24,350,BTN.lg,()=>go('home'),'primary');
  }
  function learnedSkills() {
    const counts=new Map();
    state.skills.forEach(name=>counts.set(name,(counts.get(name)||0)+1));
    return [...counts].reduce((list,[name,count])=>{
      const skill=C.SKILL_CATALOG.find(item=>item.name===name);
      if(skill) list.push({...skill,count});
      return list;
    },[]).sort((a,b)=>a.phase-b.phase||b.count-a.count||(a.name<b.name?-1:a.name>b.name?1:0));
  }
  const learnedHeight = () => { const n=learnedSkills().length; return n ? 66+n*30+34 : 96; };
  function codex() {
    header('生肖血缘','当前伙伴 / 技能 / 历代');
    card(20,94,350,110);
    text(`当前生肖 · ${state.animal}`,36,122,20,B.light,true);
    text(`品质 ${state.qualities[state.animal]||'普通'} · ${palette(state.animal,state.color).label}`,36,151,FS.body,B.dim);
    const training=currentTraining(), points=training.points+training.attributes.reduce((sum,value)=>sum+value,0);
    text(`伙伴名字 · ${state.name}`,36,178,FS.body,B.pink,true);
    draw(310,150,72,state.animal,undefined,state.color);
    card(20,218,350,180);
    text('生肖专属技能',36,244,FS.h2,B.light,true);
    text(`智慧 ${currentAttributes()[C.WISDOM]} · 每 ${(C.skillInterval(currentAttributes()[C.WISDOM])/1000).toFixed(1)} 秒释放`,353,244,FS.cap,B.dim,false,'right');
    C.fixedSkills(state.animal).forEach((skill,i)=>text(`${skill.name} · ${C.PHASES[i]}减少 0.12 秒`,36,275+i*35,FS.body,B.dim));
    const learned=learnedSkills(), top=412, height=learnedHeight();
    card(20,top,350,height);
    text('习得技能',36,top+26,FS.h2,B.light,true);
    text(`共 ${state.skills.length} 个`,354,top+26,FS.sub,B.dim,false,'right');
    if(!learned.length) text('尚未习得，完成步数任务或看广告可获得',36,top+62,FS.body,B.dim);
    learned.forEach((skill,i)=>text(`${skill.name} ×${skill.count} · ${C.PHASES[skill.phase]}减少 ${(skill.count*skill.bonus/1000).toFixed(2)} 秒`,36,top+56+i*30,FS.body,B.leaf));
    text('技能可重复获得并无限叠加，越多越强。',36,top+height+14,FS.cap,B.dim);
    const historyTop=top+height+38, historyHeight=Math.max(110,64+state.lineage.length*54);
    card(20,historyTop,350,historyHeight);
    text('历代伙伴 · 领养记录',36,historyTop+26,FS.h2,B.light,true);
    if(!state.lineage.length) text('暂无领养记录',36,historyTop+54,FS.sub,B.dim);
    state.lineage.forEach((animal,i)=>{
      const y=historyTop+56+i*54;
      draw(58,y,40,animal,undefined,'original');
      text(`第 ${i+1} 代 · ${animal}${i===state.lineage.length-1&&animal===state.animal?' · 当前':''}`,91,y-8,FS.body,B.light,true);
      text('生肖领养记录',91,y+12,FS.cap,B.dim);
      button('查看详情',270,y-20,84,BTN.sm,()=>{lineageIndex=i;show('lineageDetail');},'subtle');
    });
    const end=historyTop+historyHeight;
    card(20,end+14,350,120);
    text('训练师等级',36,end+40,FS.h2,B.light,true);
    text(`${state.name} · Lv.${1+Math.floor(points/10)}`,36,end+72,FS.h2,B.leaf,true);
    text(`本模式本赛季已获得 ${points} 点 · 每 10 点升一级`,36,end+102,FS.sub,B.dim);
    text('旧存档无法还原更早历史。',36,end+158,FS.cap,B.dim);
    button('选择生肖',20,end+180,169,BTN.lg,()=>startDraft('animals'),'primary');
    button('更换配色',201,end+180,169,BTN.lg,()=>startDraft('colors'),'blue');
    wrap('每日步数达标的运动打卡与完整观看广告，都会随机获得任意非本命技能；技能自动生效于本地练习赛。',36,end+256,318,19,B.dim,FS.sub);
  }
  function introView(now) {
    const progress=Math.min(1,Math.max(0,(now-introStart)/2000));
    const y=H-56, x=75, w=240, h=8;
    rect(x,y,w,h,4,'#333');
    if(progress>0) rect(x,y,Math.max(h,w*progress),h,4,'#fff');
  }
  function loginView(now) {
    const titleY=Math.max(72,Math.min(150,H*0.17));
    const titleParts=[['你',42],['运动',34],['了',42],['吗？',34]];
    const titleWidths=titleParts.map(([t,s])=>{g.font='bold '+s+'px '+fontFamily;return g.measureText(t).width;});
    let titleX=195-titleWidths.reduce((a,b)=>a+b,0)/2;
    const titleBase=titleY+17;
    g.fillStyle=B.light; g.textBaseline='bottom'; g.textAlign='left';
    titleParts.forEach(([t,s],i)=>{ g.font='bold '+s+'px '+fontFamily; g.fillText(t,titleX,titleBase); titleX+=titleWidths[i]; });
    g.textBaseline='middle';
    const buttonY=Math.min(H-84,Math.max(H*0.72,titleY+230));
    const size=Math.max(42,Math.min(68,W*0.175));
    const bandTop=titleY+55, bandBottom=buttonY-40, half=Math.max(size*.5+40,(bandBottom-bandTop)/2);
    const radius=Math.max(52,Math.min(112,W*0.29,half-size*.5)), cy=(bandTop+bandBottom)/2;
    introAnimals.map((animal,i) => {
      const angle=-now/900+i*Math.PI*2/5;
      const hop=Math.abs(Math.sin(now/130+i*2.1));
      return { animal, x:195+Math.cos(angle)*radius, y:cy+Math.sin(angle)*radius-hop*10, size:size-hop*4 };
    }).sort((a,b)=>a.y-b.y).forEach(item => {
      ellipse(g,item.x,item.y+item.size*.42,item.size*.2,item.size*.06,'#5c45280f');
      draw(item.x,item.y,item.size,item.animal,now,'original');
    });
    button('开始运动',110,buttonY,170,BTN.lg,()=>go(state.adopted?'home':'welcome'),'primary',21);
    text('快点行动起来，运动使人快乐！',195,Math.min(H-16,buttonY+BTN.lg+20),FS.sub,B.dim,true,'center');
  }
  function welcome(now) {
    const y=Math.max(40,Math.min(102,H*.12));
    text('十二生肖 · 十五日竞速',195,y+20,FS.h1,B.light,true,'center');
    text('星 岭 赛 季  /  01',195,y+63,FS.cap,B.pink,true,'center');
    const cy=y+218;
    ellipse(g,195,cy+108,69,8,'#5c45280f');
    const aura=g.createRadialGradient(195,cy,15,195,cy,135);
    aura.addColorStop(0,'#fbeed8');aura.addColorStop(1,'#fbf6ef00');
    ellipse(g,195,cy,135,131,aura);
    [[99,-32,6],[293,5,5],[110,52,4],[275,-54,4]].forEach(([x,yy,r],i)=>diamond(g,x,cy+yy,r,i%2?B.sky:B.rose));
    draw(195,cy,222,'龙',now);
    text('选一位生肖伙伴，一起迈出第一步。',195,y+383,FS.h3,B.light,true,'center');
    text('记录每日步数，踏上十五日星岭赛道。',195,y+414,FS.body,B.dim,false,'center');
    button('开始',20,y+462,350,BTN.lg,()=>startDraft('birth'),'primary');
    button('直接手选生肖',20,y+529,350,BTN.md,()=>startDraft('animals'));
    text('无需登录即可体验 · 出生信息不保存',195,y+608,FS.sub,B.dim,false,'center');
  }
  function colorPreview() {
    const y=Math.max(15, Math.min(65,H*.077)), cy=y+253;
    button('返回',20,y,59,BTN.md,cancelPreview);
    text('选择伙伴的配色',195,y+70,FS.h1,B.light,true,'center');
    text('左右切换，或点下方色点即刻预览',195,y+105,FS.body,B.dim,false,'center');
    const coat=palette(draft.animal,draft.color);
    const aura=g.createRadialGradient(195,cy,12,195,cy,126);
    aura.addColorStop(0,coat.pair[0]+'59');aura.addColorStop(1,'#fbf6ef00');
    ellipse(g,195,cy,125,127,aura);
    ellipse(g,195,cy+103,64,7,'#5c45280f');
    diamond(g,125,cy-79,6,B.rose);diamond(g,266,cy+52,6,B.sky);
    draw(195,cy,226,draft.animal,null,draft.color);
    const cycle = step => { const i=C.COLOR_IDS.indexOf(draft.color);draft.color=C.COLOR_IDS[(i+step+C.COLOR_IDS.length)%C.COLOR_IDS.length]; };
    for (const [x,step] of [[18,-1],[319,1]]) {
      card(x,cy-34,53,68,R.md);
      rule(x+26+step*5,cy,x+26-step*4,cy-8,B.pink,2.4);
      rule(x+26+step*5,cy,x+26-step*4,cy+8,B.pink,2.4);
      hit(x,cy-34,53,68,()=>cycle(step));
    }
    text(`${draft.via==='birth'?'本命生肖':'生肖'} · ${draft.animal}`,195,y+398,FS.sheet,B.light,true,'center');
    text(`${coat.label}  /  ${C.COLOR_IDS.indexOf(draft.color)+1} · ${C.COLOR_IDS.length}`,195,y+435,FS.body,B.pink,true,'center');
    C.COLOR_IDS.forEach((id,i)=>{
      const x=67+i*64,on=draft.color===id, option=palette(draft.animal,id);
      if(on) rect(x-28,y+463,56,64,R.md,'#fdf2e0',B.rose);
      ellipse(g,x,y+484,13,13,option.pair[0]);
      ellipse(g,x+4,y+487,5,5,option.pair[1]);
      text(option.label,x,y+512,FS.cap,on?B.pink:B.dim,on,'center');
      hit(x-30,y+461,60,68,()=>{draft.color=id;});
    });
    text('配色只改变外观，不影响步数与比赛成绩。',195,y+562,FS.sub,B.dim,false,'center');
    button(state.adopted?'使用此配色':'选定这位伙伴',20,y+604,350,BTN.lg,()=>show('confirm'),'primary');
  }
  async function sync() {
    if(simulationHome)return;
    if(doing) return;
    if(!stepEndpoint) { status='尚未配置微信运动服务。'; return; }
    doing=true; status='正在读取微信运动…';
    try {
      const payload=await syncWeRun(wx,stepEndpoint);
      const next=C.applyRealSync(state,payload);
      if(next===state) throw Error('同步服务返回的赛季记录不合法。');
      state=next; modal=''; status=`${payload.date} 已记入 ${next.real.days[payload.date]} 步（只取累计最大值）。`; persist();
    } catch (e) { status=e.message||'同步失败，原记录已保留。'; }
    finally {doing=false;}
  }
  function choose(title, items, x,y, current, set) {
    text(title,x,y,FS.body,B.light,true);
    items.forEach((s,i) => {
      const xx=x+i*118, on=current===i;
      rect(xx,y+17,112,44,R.md,on?B.blush:B.panel,on?B.rose:B.line);
      text(s,xx+56,y+39,FS.body,on?B.pink:B.dim,on,'center');hit(xx,y+17,112,44,()=>set(i));
    });
  }
  // ===== 每周赛事（本地成绩，不上传） =====
  const weekStoreKey = () => 'zodiac-week-event-v1:' + (simulationHome ? 'sim' : 'formal') + ':' + state.mode;
  const validWeekStore = value => !!value && typeof value === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(value.week || '');
  function loadWeekStore(info) {
    const key = weekStoreKey();
    if (weekCache.key !== key) {
      let raw = null;
      try { raw = wx.getStorageSync(key); } catch (_) {}
      weekCache = { key, data: validWeekStore(raw) ? raw : { week: info ? info.key : '', ready: null, result: null, friend: null } };
    }
    if (info && weekCache.data.week !== info.key) weekCache.data = { week: info.key, ready: null, result: null, friend: null };
    return weekCache.data;
  }
  function saveWeekStore() {
    try { wx.setStorageSync(weekCache.key, weekCache.data); weekNote = ''; }
    catch (_) { weekNote = '本机存储不可用，赛事准备只保留在本次会话。'; }
  }
  function eventInfo(now = Date.now()) {
    const info = E.weekInfo(C.bjDay(now));
    if (!info) return null;
    const store = loadWeekStore(info);
    if (store.ready && store.ready.week !== info.key) store.ready = null;
    if (store.result && store.result.week !== info.key) store.result = null;
    if (store.friend && store.friend.week !== info.key) store.friend = null;
    const steps = E.weeklySteps(active().days || {}, info.key);
    return { info, store, steps, group: E.groupFor(steps), track: E.trackIndex(info.key), field: E.fieldState(info.key), status: simulationHome ? 'sim' : E.statusAt(now, info.raceAt) };
  }
  const snapshotFor = track => ({ ...C.standardSnapshot({ animal: state.animal, mode: state.mode, total: 0, noQi: true, train: state.train, timing: state.timing, color: state.color, attributes: C.trainWithSkin(state, currentTraining().attributes), skills: state.skills, laneSeed: Math.floor(Math.random() * 4294967296) }), track: Number.isInteger(track) ? track : (trackPreview ?? 0) });
  function openEventPrep() { raceMode = 'event'; result = null; scroll = 0; go('race'); }
  function startEventRace() {
    const ev = eventInfo();
    if (!ev) return;
    if (!ev.store.ready) { openEventPrep(); return; }
    startRace(ev.store.ready.snapshot, false, 'event');
  }
  function lockEventEntry() {
    const ev = eventInfo();
    if (!ev || ev.status === 'closed') return;
    weekCache.data.ready = { week: ev.info.key, track: ev.track, at: Date.now(), snapshot: snapshotFor(ev.track) };
    saveWeekStore();
    sound.play('confirm');
    go('event');
  }
  function startFriendRace() {
    const ev = eventInfo();
    if (!ev || !ev.store.friend) return;
    weekNote = '';
    startRace(snapshotFor(ev.track), false, 'friend');
  }
  function createFriendRoom() {
    const ev = eventInfo();
    if (!ev) return;
    const seats = [{ name: '你', animal: state.animal }, ...BOTS.mates(ev.info.key, E.GROUPS.indexOf(ev.group), 11)];
    weekCache.data.friend = { week: ev.info.key, code: E.roomCode(Date.now()), at: Date.now() + 10 * 60000, seats, result: null };
    saveWeekStore();
    sound.play('confirm');
  }
  function recordEventResult() {
    const info = E.weekInfo(C.bjDay(Date.now()));
    if (!info) return;
    const store = loadWeekStore(info);
    const review = E.reviewOf(result, cues);
    if (!review) return;
    const first = !(store.result && store.result.week === info.key);
    const best = first ? review.rank : Math.min(store.result.best || 99, review.rank);
    const ev = eventInfo();
    const board = ev ? BOTS.roster(ev.info.key, E.GROUPS.indexOf(ev.group), review.ms) : null;
    store.result = { ...review, week: info.key, at: Date.now(), track: result.snapshot.track, best, groupRank: board ? board.myRank : review.rank, groupSize: board ? board.size : 0 };
    saveWeekStore();
    if (first) grantEventReward();
  }
  // 完赛奖励：每周首场发放 1 训练点与 1 份随机点心，模拟模式只写模拟存档。
  function grantEventReward() {
    if (simulationHome) {
      simulation.training = { ...simulation.training, points: Math.min(100000, (simulation.training.points || 0) + 1) };
    } else {
      const bucket = state[state.mode];
      bucket.training = { ...bucket.training, points: Math.min(100000, (bucket.training.points || 0) + 1) };
    }
    const snack = C.SNACKS[Math.floor(Math.random() * C.SNACKS.length)];
    state.snacks = { ...state.snacks, [snack]: Math.min(1000000, (state.snacks[snack] || 0) + 1) };
    persist();
    weekNote = `完赛奖励已发放：训练点 +1 · ${snack} ×1`;
  }
  function recordFriendResult() {
    const info = E.weekInfo(C.bjDay(Date.now()));
    if (!info) return;
    const store = loadWeekStore(info);
    const review = E.reviewOf(result, cues);
    if (!review || !store.friend) return;
    store.friend.result = { rank: review.rank, ms: review.ms, at: Date.now() };
    saveWeekStore();
  }
  function eventPrimary(ev) {
    const ready = !!ev.store.ready, done = !!ev.store.result;
    if (ev.status === 'closed') return done ? { label: '查看本周复盘', action: () => go('review'), kind: 'primary' } : { label: '本周赛事已结束', action: null, kind: 'disabled' };
    if (ev.status === 'upcoming') return ready ? { label: '已就绪 · 修改准备', action: openEventPrep, kind: 'primary' } : { label: '报名并准备', action: openEventPrep, kind: 'primary' };
    if (done) return { label: simulationHome ? '再跑一场' : '查看本周复盘', action: simulationHome ? startEventRace : () => go('review'), kind: 'primary' };
    if (ready) return { label: '进入本周比赛', action: startEventRace, kind: 'primary' };
    return { label: '报名并准备', action: openEventPrep, kind: 'primary' };
  }
  function eventPage(now) {
    header('赛事大厅', '每 周 一 赛   /   WEEKLY CUP');
    const ev = eventInfo(now);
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
    const main = eventPrimary(ev);
    button(main.label, 34, y + 140, 322, 44, main.action, main.kind);
    button('本地练习赛 · 虚拟对手，不计入赛事', 20, 289, 350, BTN.md, () => { raceMode = 'practice'; result = null; go('race'); });
    const fy = 341;
    card(20, fy, 350, 132, R.lg);
    text(simulationHome ? '好友房 · 本地模拟' : '好友赛 · 线上', 36, fy + 22, FS.h2, B.light, true);
    if (simulationHome) {
      const room = store.friend;
      if (!room) {
        text('6 位房间码 · 最多 12 人 · 成绩不上传', 36, fy + 46, 11, B.dim);
        button('创建好友房', 36, fy + 64, 318, 40, createFriendRoom, 'primary');
      } else {
        text(`房间码 ${room.code}`, 36, fy + 46, 15, B.pink, true);
        const left = room.at - now;
        text(left > 0 ? '距开赛 ' + E.countdown(left) : '已到开赛时间', 354, fy + 46, 11, B.dim, true, 'right');
        const mate = room.seats[1] ? room.seats[1].name.slice(0, 6) : '';
        text(`${room.seats.length} / 12 已就绪${mate ? ` · ${mate} 等` : ''}${room.result ? ` · 上局第 ${room.result.rank} 名` : ''}`, 36, fy + 66, 11, B.dim);
        button(left > 0 ? '立即开赛' : '进入好友赛', 36, fy + 84, 150, 40, startFriendRace, 'primary');
        button('解散房间', 196, fy + 84, 158, 40, () => { weekCache.data.friend = null; saveWeekStore(); }, 'outline');
      }
    } else {
      text('通过邀请码参加，名次由服务端结算', 36, fy + 46, 11, B.dim);
      button('好友赛 · 线上邀请码', 36, fy + 68, 318, 40, () => { eventKind = 'friend'; go('lobby'); }, 'primary');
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
      wrap(weekNote || '每周日 20:00 自动开赛；开赛前锁定训练、技能与出招快照。', 20, 593, 350, 18, B.dim, FS.cap);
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
  function eventPrep() {
    const ev = eventInfo();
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
    polygon(g, pts.concat([[354, y + 148], [36, y + 148]]), '#e9dfc9');
    for (let i = 1; i < pts.length; i++) rule(...pts[i - 1], ...pts[i], '#a08a60', 1.7);
    C.PHASES.forEach((phase, i) => text(phase, 36 + i * 110, y + 142, FS.cap, B.dim));
    text('01 / 训练能力（比赛时锁定）', 20, 262, FS.body, B.light, true);
    button(`分配训练点 · 剩余 ${currentTraining().points}`, 20, 279, 350, BTN.md, () => show('training'));
    choose('02 / 出招时机（指定路段自动释放）', C.PHASES, 20, 341, state.timing, i => { state.timing = i; persist(); });
    text('03 / 技能加成（按路段自动生效）', 20, 424, FS.body, B.light, true);
    const bonus = C.skillBonus(state.animal, state.skills) || [0, 0, 0];
    C.PHASES.forEach((phase, i) => {
      const x = 20 + i * 118;
      rect(x, 442, 112, 44, R.md, B.panel, B.line);
      text(phase, x + 56, 455, FS.cap, B.dim, false, 'center');
      text(`-${(bonus[i] / 1000).toFixed(2)} 秒`, x + 56, 474, FS.body, B.leaf, true, 'center');
    });
    button('锁定并报名', 20, 504, 350, BTN.lg, lockEventEntry, 'primary');
    button('返回赛事大厅', 20, 566, 350, BTN.md, () => go('event'));
    wrap('锁定后使用当前训练、技能与出招快照参赛；成绩只保存在本机，不上传。', 20, 622, 350, 18, B.dim, FS.cap);
  }
  function reviewPage() {
    const ev = eventInfo();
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
    button('回看本场', 20, 618, 169, BTN.md, () => { if (ev.store.ready) startRace(ev.store.ready.snapshot, true, 'event'); }, ev.store.ready ? 'primary' : 'disabled');
    button('返回赛事大厅', 201, 618, 169, BTN.md, () => go('event'));
    button('重跑本周赛事', 20, 674, 350, BTN.md, openEventPrep);
  }
  function lobby() {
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
    text(eventMessage||'仅统计服务端验证的微信运动步数',36,139,FS.cap,B.dim);
    button(province?'省份：'+province:'填写省份（首次登记后锁定）',20,175,350,BTN.md,()=>eventInput('province'));
    button(competition.authenticated?'同步今日微信运动':'授权并登录赛事',20,229,350,BTN.lg,()=>eventAction(async()=>{const data=await competition.login(province);eventMessage=`${data.date} 已同步 ${data.steps} 步。`;await loadEvents();}),'primary');
    button('本地练习赛 · 虚拟对手，不计入赛事',20,289,350,BTN.md,()=>go('race'),'blue');
    kinds.forEach(([key,label],i)=>button(label,20+i*89,343,83,BTN.sm,()=>{eventKind=key;ranking=null;scroll=0;},eventKind===key?'primary':'outline'));
    if(ranking) {
      text('已结算排行榜',20,400,FS.h2,B.light,true);
      button('返回列表',250,382,120,BTN.sm,()=>{ranking=null;scroll=0;});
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
    button('刷新赛事',250,388,120,BTN.sm,()=>eventAction(loadEvents));
    text(kinds.find(k=>k[0]===eventKind)[1]+' / 最近赛事',20,408,FS.h2,B.light,true);
    let y=440;
    if(eventKind==='friend') {
      button(inviteCode?'已输入邀请码':'输入好友邀请码',20,y,170,BTN.sm,()=>eventInput('invite'));
      button('接受邀请',200,y,170,BTN.sm,()=>eventAction(async()=>{await competition.accept(inviteCode);inviteCode='';eventMessage='接受邀请成功，已报名。';}));
      y+=50;
    }
    const list=events.filter(e=>e.kind===eventKind);
    if(!list.length) {wrap(competition.authenticated?'暂无此类赛事，请稍后刷新。':'登录并同步后获取真实赛事；离线不会生成赛事。',20,y+15,350,18,B.dim,FS.sub);y+=50;}
    list.forEach(e=>{
      rect(20,y,350,107,R.lg,B.panel,B.line);
      text(`${kinds.find(k=>k[0]===e.kind)[1]}${e.province?' · '+e.province:''}${e.day?' · '+e.day:''}`,36,y+20,FS.h3,B.light,true);
      text(`状态：${({open:'报名中',running:'进行中',finished:'已结束'})[e.status]||'未知'} · 已结算 ${e.stage} 阶段`,36,y+42,FS.cap,B.dim);
      button('排行榜',36,y+57,98,BTN.sm,()=>eventAction(async()=>{const data=await competition.ranking(e.id);if(!Array.isArray(data.results))throw Error('排行榜格式无效。');ranking=data;scroll=0;eventMessage='';}));
      if(e.status==='open') button(e.kind==='friend'?'生成邀请':'报名',144,y+57,98,BTN.sm,()=>eventAction(async()=>{
        if(e.kind==='friend') {const data=await competition.invite(e.id);if(!data.code)throw Error('未取得邀请码。');if(typeof wx.setClipboardData==='function')wx.setClipboardData({data:data.code,success:()=>{eventMessage='邀请码已复制，有效期 24 小时。';},fail:()=>{eventMessage='复制失败，请重试。';}});else eventMessage='当前环境无法复制邀请码。';}
        else {await competition.join(e.id);eventMessage='报名成功。';}
      }));
      y+=117;
    });
    wrap(eventMessage||'赛事由服务端创建和结算；省份自报，不验证地理位置。',20,y+12,350,18,B.dim,FS.cap);
  }
  const practiceSnapshot = () => snapshotFor(null);
  function startRace(snap, replay = false, mode = 'practice') {
    raceMode = mode; raceSeek = null; lastYouRank = 0; rankGlow = 0;
    go('race'); audio.reset(); sound.music('raceIntro'); sound.play('riser'); stagingCount = 0; gunFired = false; chargeStarted = false; result = C.race(snap); cues = C.overtakeCues(result); plan = cameraPlan(result); dialogue = dialoguePlan(result, plan); started = Date.now(); awardsAt = 0; scroll = 0; isReplay = replay;
  }
  function finishRace(now = Date.now()) {
    if (!started) return;
    started = 0; awardsAt = now; scroll = 0; raceSeek = null; audio.stop(); sound.music(null); sound.play('victory'); sound.music('menu', 1600);
    if (!isReplay) {
      state.replay[result.snapshot.mode] = result.snapshot; persist();
      if (raceMode === 'event') recordEventResult();
      else if (raceMode === 'friend') recordFriendResult();
    }
  }
  function raceSetup() {
    if (raceMode === 'event') { eventPrep(); return; }
    const y = 95;
    header('星岭练习赛','离 线 赛 道   /   PRACTICE');
    rect(20,y,350,152,R.lg,'#f6f0e3',B.line);
    text('五景随机 / 本地固定种子',36,y+26,FS.h2,B.light,true);
    text(`${state.animal} · ${palette(state.animal,state.color).label}`,36,y+52,FS.sub,B.leaf);
    const points=[[36,y+111],[89,y+101],[140,y+106],[189,y+74],[229,y+84],[273,y+103],[349,y+93]];
    polygon(g,points.concat([[349,y+133],[36,y+133]]),'#e9dfc9');
    for(let j=1;j<points.length;j++) rule(...points[j-1],...points[j],'#a08a60',1.7);
    [36,140,249].forEach((x,i)=>text(C.PHASES[i],x+5,y+126,FS.cap,B.dim));
    text('01 / 训练能力（比赛时锁定）',20,y+181,FS.body,B.light,true);
    button(`分配训练点 · 剩余 ${currentTraining().points}`,20,y+198,350,BTN.md,()=>show('training'));
    choose('02 / 出招时机（指定路段自动释放）',C.PHASES,20,y+265,state.timing,i=>{state.timing=i;persist();});
    rect(20,y+352,350,52,R.md,'#f0f2e3');
    text('本地练习 · 虚拟对手 / 12 道',36,y+369,FS.body,B.leaf,true);
    text('约 60 秒 · 单栏 / 木障 / 连续双栏',36,y+387,FS.cap,B.dim);
    button('锁定快照 · 开始比赛',20,y+423,350,BTN.lg,()=>startRace(practiceSnapshot()),'primary');
    wrap('六项能力影响比赛：气性每 8 秒有机会攻击最近对手，双方进入保护冷却；同一快照结果相同。',20,y+492,350,18,B.dim,FS.sub);
  }
  const laneInk={you:B.pink,wind:B.leaf,ridge:'#9c4845',moon:'#6f5596'};
  const inkPool=['#445e81','#885a36','#65558d','#5f6730','#805126','#426b77','#3f6d50','#875a86','#3a647b','#755378','#7f684d','#905259'];
  const runnerInk = r => laneInk[r.id] || inkPool[C.ZODIAC.indexOf(r.animal)] || B.dim;
  const rankNum = n => String(n).padStart(2,'0');
  const clamp = (n,a=0,b=1) => Math.max(a,Math.min(b,n));
  const ease = t => { const u=clamp(t);return u*u*(3-2*u); };
  const startCount = t => Math.ceil(-t/970);
  function standings(r,y) {
    text('终点排名 / 分段耗时',20,y,FS.h3,B.light,true);
    r.ranks.forEach((runner,i)=>{
      const top=y+14+i*27;
      rect(20,top,350,24,R.sm,runner.id==='you'?'#f9e8ef':'#f8f3e8');
      text(rankNum(i+1),36,top+12,FS.cap,runnerInk(runner),true);
      const name=runner.id==='you'?`${state.name} · ${runner.animal}`:runner.name;
      g.font='bold '+FS.sub+'px '+fontFamily;
      let shortened=name;
      while(shortened && g.measureText(shortened+(shortened===name?'':'…')).width>84) shortened=Array.from(shortened).slice(0,-1).join('');
      text(shortened+(shortened===name?'':'…'),60,top+12,FS.sub,B.light,true);
      text(runner.splits.map(ticks).join(' / '),148,top+12,10,B.dim);
      text(ticks(runner.ms),354,top+12,FS.sub,runnerInk(runner),true,'right');
    });
  }
  function grassRace(raceTime) {
    const raceH=Math.max(620,H), fit=H/raceH, left=(W-W*fit)/2;
    g.save();g.translate(left,0);g.scale(fit,fit);hitScale=fit;hitX=left;
    const elapsed=Math.max(0,raceTime), staging=raceTime<0;
    const order=C.liveStandings(result,elapsed), you=order.find(n=>n.runner.id==='you');
    const field=result.runners.length, many=field>6;
    const display=elapsed===0?order.slice().sort((a,b)=>a.number-b.number):order;
    const panelH=many?86:67, progressY=panelH-7, captionY=raceH-58;
    const shot=raceFrame(result,plan,order,raceTime,W,raceH,{top:panelH+52,bottom:captionY-5});
    audio.update(shot.camera.stage,Date.now(),shot.camera.target);
    // 起跑发令：倒数三声提示后接枪声，进入比赛音乐
    if(raceTime<0) { const count=startCount(raceTime);if(count!==stagingCount) {stagingCount=count;sound.play('countdown');} }
    else if(!gunFired) {gunFired=true;sound.play('gun');sound.music('race');}
    // 进入冲刺（冲锋）阶段：镲片过门 + 切到高潮段音乐
    if(!chargeStarted && raceTime>=0 && shot.camera.stage==='sprint') {chargeStarted=true;sound.play('crash');sound.music('raceCharge');}
    paintCourse({g,rect,text,rule,draw,ellipse,polygon,runnerInk},shot,{w:W,h:raceH},raceTime,field,result.snapshot.track);
    for(const bubble of layoutDialogue(dialogue,shot,raceTime,W,panelH+94,captionY-8)) {
      rect(bubble.x,bubble.y,bubble.w,bubble.h,8,'#ffffff','#292929');
      text(bubble.text,bubble.x+bubble.w/2,bubble.y+bubble.h/2,12,'#111111',true,'center');
      polygon(g,[[bubble.anchorX-4,bubble.y+bubble.h-1],[bubble.anchorX+4,bubble.y+bubble.h-1],[bubble.anchorX,bubble.anchorY]],'#ffffff');
    }
    rect(10,10,370,panelH,16,'#fffffff4');
    const event=isReplay?`${raceMode==='event'?'本周赛事':raceMode==='friend'?'好友房':'本地练习赛'} · 回放`:raceMode==='event'?'本周赛事 · 虚拟对手':raceMode==='friend'?'好友房 · 本地模拟':'本地练习赛 · 虚拟对手';
    text(event,19,20,11,B.light,true);
    const segment=staging?'即将发令 / 计时未开始':you.phase===3?'你已冲线':`第 ${you.phase+1} 段 / ${C.PHASES[you.phase]}`;
    text(segment,294,20,11,B.dim,true,'right');
    text(ticks(Math.min(elapsed,result.duration)),371,20,15,B.light,true,'right');
    const youRank=order.findIndex(q=>q.runner.id==='you')+1;
    if(lastYouRank && youRank<lastYouRank && elapsed>0) rankGlow=Date.now();
    lastYouRank=youRank;
    const glow=Date.now()-rankGlow<700;
    display.forEach((q,i)=>{
      const x=18+(i%6)*60, y=29+Math.floor(i/6)*19, w=55, h=16;
      if(q.runner.id==='you'){
        if(glow)rect(x-5,y-5,w+10,h+10,16,'#f2cd74cc');
        rect(x-2,y-2,w+4,h+4,14,'#e5abc4');
      }
      rect(x,y,w,h,14,runnerInk(q.runner));
      text(`${q.number}  ${q.runner.animal}`,x+w/2,y+h/2,11,'#fff',true,'center');
    });
    text(elapsed===0?'出发编号':'实时名次',19,progressY,11,'#46624c',true);
    bar(90,progressY-3,200,6,you.progress,'#6e9c72');
    for(const u of [1/3,2/3]) ellipse(g,90+200*u,progressY,2,2,'#ffffffcc');
    ellipse(g,90+200*you.progress,progressY,4,4,'#466a55');
    text(Math.floor(you.progress*100)+'%',371,progressY,11,'#46624c',true,'right');
    // 进度条可拖动回看：拖动时冻结画面，松手后从该位置继续。
    const seekBase=hitX+90*hitScale, seekSpan=200*hitScale;
    seekZone={x:seekBase-10*hitScale,y:(progressY-14)*hitScale,w:seekSpan+20*hitScale,h:32*hitScale,at:vx=>clamp((vx-seekBase)/seekSpan)};
    const y=panelH+13;
    button('跳过 ›',300,y,80,37,()=>finishRace(),'outline',FS.h3);
    button(audio.isMuted()?'音效关':'音效开',300,y+45,80,37,()=>{audio.setMuted(!audio.isMuted());try {wx.setStorageSync('zodiac-audio-muted',audio.isMuted());} catch (_) {}},'outline',FS.h3);
    const count=startCount(raceTime), stage=shot.camera.stage;
    const cue=stage==='player'&&cues.find(e=>elapsed>=e.at&&elapsed<e.at+1150);
    const activeAttacks=result.attacks?result.attacks.filter(e=>elapsed>=e.at&&elapsed<e.at+2200):[];
    const attack=activeAttacks.length?activeAttacks[Math.floor((elapsed-activeAttacks[0].at)/500)%activeAttacks.length]:null;
    const ownJump=shot.runners.find(q=>q.runner.id==='you').jump;
    if(staging||raceTime<480) {
      rect(11,y,239,44,13,staging?'#29463a':'#f9ecd0');
      text(staging?count:'开跑！',26,y+22,22,staging?'#fff6d5':'#654924',true);
      text(staging?'起跑线就位':'计时已开始',234,y+22,12,staging?'#ebf3d4':'#654924',true,'right');
    } else if(shot.camera.locked) {
      rect(11,y,239,44,13,'#29463a');
      text(`已冲线 ${shot.finishers} / ${field}`,24,y+22,13,'#fff5d1',true);
      if(you.phase===3)text(`你用时 ${ticks(you.runner.ms)}`,237,y+22,12,'#fff5d1',true,'right');
    } else if(attack) {
      const attacker=result.runners.find(r=>r.id===attack.attacker), target=result.runners.find(r=>r.id===attack.target);
      rect(11,y,239,44,13,'#713e45');
      text('气性攻击',24,y+13,10,'#ffe4b9',true);
      text(`${attacker.animal} → ${target.animal} · 延误 0.6 秒`,24,y+31,12,'#fff',true);
    } else if(ownJump) {
      rect(11,y,239,44,13,'#29463a');
      text(ownJump.hazard.label,24,y+22,15,'#fff3c9',true);
      text(ownJump.state==='takeoff'?'起跳':ownJump.state==='clearance'?'跨越':'落地',235,y+22,12,'#fff3c9',true,'right');
    } else if(cue) {
      rect(11,y,239,44,13,'#29463a');
      text('超越特写',24,y+13,10,'#ffecb9',true);
      text(cue.count>1?`你的生肖超越 ${cue.count} 位选手`:`你的生肖超越了「${cue.animal}」`,24,y+31,12,'#fff',true);
    } else if(stage==='sprint') {
      rect(11,y,239,44,13,'#29463a');
      text('进入冲刺',24,y+22,15,'#fff3c9',true);
      text(`剩余 ${Math.max(0,Math.ceil((1-you.progress)*100))}%`,235,y+22,12,'#fff3c9',true,'right');
    }
    rect(10,captionY,370,48,14,'#233f35ee');
    const rank=order.findIndex(q=>q.runner.id==='you')+1;
    text(raceStages[stage],23,captionY+13,10,'#fff2bd',true);
    text(elapsed===0?'同线起跑':`你当前第 ${rank} 名`,371,captionY+13,12,'#e2eed3',true,'right');
    const caption=stage==='grid'?'所有选手就位，倒数后统一发令。':stage==='launch'?'镜头随起跑队列前进，选手逐渐拉开。':stage==='leaders'?'镜头推近领跑群，完整名次见上方号码牌。':stage==='player'?'镜头锁定你的生肖，接近障碍会自动起跳。':stage==='fast'?`跟拍极速选手「${result.runners.find(r=>r.id===shot.camera.target).animal}」。`:stage==='wide'?'拉远镜头，观察赛场整体走势。':stage==='attack'?'跟拍实际触发攻击的选手。':stage==='sprint'?'最后一段直道，全力冲过终点！':shot.finishers===field?'全员完赛，即将结算。':'冲线后继续跑，等最后一位选手过线。';
    const attackCaption=attack&&shot.camera.locked?`气性攻击：${result.runners.find(r=>r.id===attack.attacker).animal} → ${result.runners.find(r=>r.id===attack.target).animal} · 延误 0.6 秒`:caption;
    text(attackCaption,23,captionY+33,12,'#fff',true);
    hitScale=1;hitX=0;g.restore();
  }
  function podium(now) {
    const view=Math.max(650,H), fit=Math.max(0,H)/view, left=(W-W*fit)/2;
    g.save();g.translate(left,0);g.scale(fit,fit);hitScale=fit;hitX=left;
    const t=Math.max(0,now-awardsAt);
    const bg=g.createLinearGradient(0,0,0,view);
    bg.addColorStop(0,'#faf5eb');bg.addColorStop(.52,'#fffdfb');bg.addColorStop(1,'#f1e8e8');
    rect(0,0,W,view,0,bg);
    const center=Math.max(270,view*.63), top=Math.min(112,view*.14), total=result.runners.length;
    const playerRank=result.ranks.findIndex(r=>r.id==='you')+1;
    const glow=g.createRadialGradient(195,center-105,10,195,center-105,193);
    glow.addColorStop(0,'#f5d89b9a');glow.addColorStop(1,'#f5d89b00');ellipse(g,195,center-105,193,181,glow);
    text('星 岭 草 地 · 终 点 礼',195,top-40,11,B.gold,true,'center');
    text('前三名颁奖',195,top,28,B.light,true,'center');
    text(`${total} 个生肖完赛  ·  你的名次 第 ${playerRank} 名`,195,top+36,13,B.dim,false,'center');
    const origin=Math.min(view*.70,center+36), positions=[{x:195,rank:1,label:'冠军',rise:110,color:'#f2d38b',ink:'#755021',medal:'#d19737'},{x:77,rank:2,label:'亚军',rise:78,color:'#dbe4ec',ink:'#456177',medal:'#8499ad'},{x:313,rank:3,label:'季军',rise:53,color:'#efcdbd',ink:'#844d3d',medal:'#b87357'}];
    for(let i=0;i<31;i++) {
      const life=clamp((t+45*i)/2600), fade=(1-ease((t-880)/1800))*.79;
      if(fade<.01)break;
      const x=(i*67+20)%W+Math.sin(life*4+i)*9, y=top+38+life*(origin-top-50);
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
      rect(105,top+56,180,28,8,'#ffffff','#000000');
      text('一起庆祝！',195,top+70,13,'#000000',true,'center');
    }
    button('查看完整排名',20,view-118,350,49,()=>{awardsAt=0;scroll=0;},'primary');
    button('重播本场',20,view-58,168,44,()=>startRace(result.snapshot,true,raceMode));
    button(raceMode==='event'?'本周复盘':'查看赛后战报',202,view-58,168,44,()=>raceMode==='event'?go('review'):go('report'));
    hitScale=1;hitX=0;g.restore();
  }
  const pHex = n => Math.round(n*255).toString(16).padStart(2,'0');
  function raceView(now) {
    if(!result){raceSetup();return;}
    if(started){grassRace(raceSeek!==null?raceSeek:now-started-C.START_WINDOW);return;}
    if(awardsAt){podium(now);return;}
    const y=95, isEvent=raceMode==='event';
    header(isEvent?'本周赛事':raceMode==='friend'?'好友房':'星岭练习赛',isReplay?'回放结算 / 同一快照':isEvent?'赛事 / 完赛':raceMode==='friend'?'好友房 / 完赛':'练习赛 / 完赛');
    card(20,y,350,126,R.lg,'#fdf4e6');
    const snap=result.snapshot;
    draw(304,y+58,100,snap.animal,undefined,snap.color);
    text(`${snap.animal} · ${palette(snap.animal,snap.color).label}`,36,y+28,20,B.pink,true);
    text(`快照 · ${snap.attributes?(snap.version===2?'六项能力':'五项能力'):C.TRAIN[snap.train]} / ${C.PHASES[snap.timing]}出招`,36,y+61,FS.body,B.light,true);
    let fieldLine = `${result.runners.length} 个参赛生肖`;
    if (isEvent) {
      const ev = eventInfo();
      if (ev) {
        const saved = ev.store.result;
        const size = saved && saved.groupSize ? saved.groupSize : BOTS.roster(ev.info.key, E.GROUPS.indexOf(ev.group), null).size;
        fieldLine = saved && saved.groupRank ? `12 道 · 同组第 ${saved.groupRank} 名 / ${num(size)} 人` : `12 道 · 同组 ${num(size)} 人参赛`;
      }
    }
    text(fieldLine,36,y+88,FS.sub,B.dim);
    button('重播同一快照',20,y+137,169,BTN.md,()=>startRace(snap,true,raceMode),'primary');
    button(isEvent?'修改准备':'调整训练',201,y+137,169,BTN.md,()=>{result=null;scroll=0;});
    button('再看颁奖',20,y+191,169,BTN.md,()=>{awardsAt=Date.now();scroll=0;});
    button('查看赛后战报',201,y+191,169,BTN.md,()=>go('report'));
    if(isEvent) {
      button('查看本周复盘',20,y+245,350,BTN.md,()=>go('review'),'primary');
      button('返回赛事大厅',20,y+299,350,BTN.md,()=>go('event'));
      standings(result,y+360);
    } else standings(result,y+260);
  }
  function report() {
    const s=state.replay[state.mode], y=95;
    header('本地比赛战报','星 岭 档 案   /   REPORT');
    if(!s) {
      rect(20,y,350,161,R.lg,B.panel,B.line);diamond(g,195,y+35,12,B.pink);
      text('还没有已完成的回放',195,y+73,FS.h2,B.light,true,'center');
      text('真实模式保留最近一场本地练习赛。',195,y+106,FS.sub,B.dim,false,'center');
      button('前往练习赛',20,y+179,350,BTN.lg,()=>go('race'),'primary'); return;
    }
    const r=C.race(s);
    rect(20,y,350,146,R.lg,'#fdf4e6',B.line);
    draw(322,y+42,62,s.animal,undefined,s.color);
    text(`${s.animal} · ${palette(s.animal,s.color).label}`,36,y+31,20,B.pink,true);
    // 六项能力：3 列 × 2 行小网格（标签 11px 灰 + 数值 13px 粗），数值取自快照 attributes
    if(s.attributes) C.ATTRIBUTES.forEach((label,i)=>{
      const cx=36+(i%3)*106, ry=y+84+Math.floor(i/3)*22;
      const value=s.attributes[i];
      text(label,cx,ry,FS.cap,B.dim);
      text(value===undefined?'—':num(value),cx+34,ry,FS.body,B.light,true);
    });
    else text(`训练 ${C.TRAIN[s.train]}`,36,y+84,FS.sub,B.dim);
    text(`出招 ${C.PHASES[s.timing]} / ${r.runners.length} 个参赛生肖`,36,y+128,FS.sub,B.dim);
    button('复看整场比赛',20,y+157,350,BTN.lg,()=>startRace(s,true),'primary');
    standings(r,y+234);
  }
  const fullPage = () => page==='loading'||page==='login'||page==='welcome'||page==='preview'||(page==='race'&&!!(started||awardsAt));
  const modalHeight = () => ({birth:Math.min(660,Math.max(598,H-130)),animals:425,source:470,simulation:480,simulationConfirm:300,menu:660,settings:386,rename:285,confirm:298,training:484,snacks:618,snackHelp:310,wisdomHelp:580,adResult:292,exercise:660,exerciseStop:300,lineageDetail:340,skins:510,skinDetail:540,checkin:436})[modal] || 0;
  function birthView(y,h) {
    const today=C.bjDay(Date.now()), yearMax=Math.min(C.lastYear,Number(today.slice(0,4)));
    const choice=C.birthMonth(birthYear,birthMon,today,birthSide);
    const cutoff=C.birthMonth(birthYear,birthMon,today);
    text('出生年月',195,y+45,FS.h1,B.light,true,'center');
    wrap('请选择出生年月，以春节为界计算本命生肖。出生信息仅在本机使用，不保存、不上传。',36,y+98,318,22,B.dim,FS.body);
    text('出生年份',116,y+199,FS.body,B.light,true,'center');
    text('出生月份',274,y+199,FS.body,B.light,true,'center');
    const cy=y+275;
    rect(40,cy-22,310,44,22,B.blush);
    rule(195,cy-94+28,195,cy+70,B.line);
    function wheel(x,w,value,base,min,max,label,set) {
      const c=value==null?Math.min(max,base):value;
      function choose(v) { if(v>=min && v<=max) { set(v);birthSide=null; } }
      [-1,0,1].forEach(d=>{
        const v=c+d, yy=cy+d*44;
        if(v<min||v>max)return;
        text(d===0 && value==null?'请选择':v+label,x+w/2,yy,d===0?22:17,d===0?B.light:B.faint,d===0,'center');
        hit(x,yy-22,w,44,()=>choose(v));
      });
      wheelZones.push({ x,w,y:Math.max(0,cy-66-hitOffset),end:Math.min(hitLimit,cy+66-hitOffset), step:delta=>choose(Math.max(min,Math.min(max,(value??c)+delta))), min,max,base:c,choose, isYear:label==='年' });
    }
    wheel(40,152,birthYear,2000,C.firstYear,yearMax,'年',v=>{birthYear=v;});
    wheel(198,152,birthMon,6,1,12,'月',v=>{birthMon=v;});
    if(cutoff.status==='boundary') {
      text(`本月 ${cutoff.day} 日是春节，你出生在：`,195,y+371,FS.body,B.light,true,'center');
      button('春节前',36,y+392,148,BTN.md,()=>{birthSide='before';},birthSide==='before'?'primary':'outline');
      button('春节当天及之后',200,y+392,170,BTN.md,()=>{birthSide='after';},birthSide==='after'?'primary':'outline');
    } else {
      const label={ pending:'点击数字或滑动滚轮选择。', future:'不能选择未来的出生年月。', unsupported:'历表不支持该年月，请手选。', ok:`你的本命生肖 · ${choice.animal}` }[choice.status];
      text(label,195,y+373,FS.body,choice.status==='future'?B.pink:B.dim,choice.status==='ok','center');
    }
    const next=choice.status==='ok'?()=>preview(choice.animal):null;
    button('下一步',36,y+h-151,318,BTN.lg,next,next?'primary':'disabled');
    button('跳过 · 手选生肖',36,y+h-91,318,BTN.md,()=>{clearBirth();draft.via='animals';show('animals');});
    text(`支持 ${C.firstYear}–${C.lastYear} 年 · 其他年份可手选生肖`,195,y+h-28,FS.cap,B.dim,false,'center');
  }
  function overlay() {
    hits=[];
    if(modal==='sports') {
      const top=104, end=Math.max(top,H-80), cardW=164, cardH=192, gap=14, x0=24, colStep=cardW+gap, rowStep=cardH+gap;
      const tips=['团队对抗，练习协调与投篮','挥拍击球，锻炼反应与步伐','传球跑动，培养配合与耐力','小球对打，练手眼协调','水中运动，活动全身肌群','循序渐进，锻炼心肺耐力','保持舒适步速，适合日常活动','骑行锻炼腿部，注意交通安全','节奏跳跃，锻炼协调与耐力','配合呼吸，练习柔韧与平衡','跟随节奏，活动全身','量力负重，注意动作规范','选择适合路线，注意防滑','挥拍跑动，锻炼协调与反应','传垫配合，锻炼反应与弹跳','跟随音乐，练习节奏与协调','佩戴护具，注意平衡与安全','根据体力选择路线并备水'];
      rect(0,0,W,H,0,B.bg);
      g.save();g.globalAlpha=.5;ellipse(g,348,4,72,72,B.blush);g.restore();
      text('选择运动项目',24,58,27,B.light,true);
      text('选好项目后设置时长，打卡可领点心与属性',24,86,FS.sub,B.dim);
      button('返回',288,22,78,BTN.md,()=>show('exercise'),'subtle');
      g.save();clip(top,end-top);g.translate(0,-modalScroll);
      hitOffset=modalScroll;hitLimit=end;
      C.SPORTS.forEach((sport,i)=>{
        const x=x0+(i%2)*colStep, yy=top+Math.floor(i/2)*rowStep;
        const sel=exerciseDraft===sport;
        rect(x,yy,cardW,cardH,R.lg,sel?'#fffdf6':B.panel,sel?B.pink:B.line);
        if(sel) rect(x+2,yy+2,cardW-4,cardH-4,R.lg-2,'#fffdf6',B.blush);
        text(sport,x+14,yy+30,FS.h3,sel?B.pink:B.light,true);
        wrap(tips[i],x+14,yy+52,cardW-28,16,B.dim,FS.cap);
        text(sportIcons[sport]||'🏅',x+cardW/2,yy+118,44,B.light,false,'center');
        rect(x+14,yy+cardH-38,60,26,13,sel?B.pink:'#f5ecdc');
        text(sel?'已选':'选择',x+44,yy+cardH-25,FS.cap,sel?'#fff':B.dim,true,'center');
        const first=Math.max(top,yy-modalScroll), last=Math.min(end,yy+cardH-modalScroll);
        if(first<last) hits.push({x,y:first,w:cardW,h:last-first,click:()=>{exerciseDraft=sport;}});
      });
      g.restore();hitOffset=0;hitLimit=H;
      rect(0,end,W,H-end,0,B.bg);
      button('选定',24,end+14,342,BTN.lg,exerciseDraft?()=>{exerciseSport=exerciseDraft;exerciseMessage='';show('exercise');}:null,exerciseDraft?'primary':'disabled');
      return;
    }
    if(modal!=='exercise') rect(0,0,W,H,0,'#3b31263d');
    const h=modal==='exercise'?Math.max(H,660):modalHeight(), y=modal==='exercise'?0:Math.max(12,(H-h)/2);
    g.save();clip(0,H);g.translate(0,-modalScroll);
    hitOffset=modalScroll;hitLimit=H;
    if(modal==='exercise') rect(0,0,W,h,0,B.bg);
    else if(modal==='checkin') {
      // 签到弹窗按参考图还原：亮黄外框 + 暖白内底 + 内侧淡黄描边
      rect(18,y+2,354,h,R.xl,'#5b45280f');
      rect(18,y,354,h,R.xl,'#ffc93c');
      rect(21,y+3,348,h-6,R.xl-3,'#fffdf5','#ffe08a');
    } else card(18,y,354,h,R.xl);
    const closeModal=()=>{if(!doing){ad=null;if(keyboardOpen && typeof wx.hideKeyboard==='function') wx.hideKeyboard();clearBirth();show('');}};
    if(modal!=='confirm' && modal!=='snacks' && modal!=='snackHelp' && modal!=='checkin') button('关闭',297,y+12,57,BTN.md,closeModal,'subtle');
    if(modal==='exercise') {
      const progress=state[state.mode], exercise=progress.exercise, plan=exercise.plan;
      const current=active(), day=C.validDay(current.today)?C.dayPlus(current.season.start,current.today):null;
      const done=day?(exercise.counts||{})[day]||0:0, left=Math.max(0,C.EXERCISE_LIMIT-done);
      text('运动定制计划',36,y+32,FS.sheet,B.light,true);
      wrap(simulationHome?'开发模拟：照片仅用于本次打卡，不上传、不保存。':'自报运动未核验；照片仅用于本次打卡，不上传、不保存。补充步数不写入微信运动。',36,y+68,316,19,B.dim,FS.sub);
      text(plan?`已锁定：${plan.sport} · ${plan.minutes} 分钟`:'运动项目',36,y+132,FS.body,B.light,true);
      text(`今日 ${done}/${C.EXERCISE_LIMIT} 次`,354,y+132,FS.sub,left>0?B.pink:B.dim,true,'right');
      button(plan?plan.sport:exerciseSport||'选择运动项目',36,y+152,318,BTN.md,!plan?()=>{exerciseDraft=exerciseSport;show('sports');}:null,plan?'disabled':'outline');
      text('运动时长（1–1440 分钟）',36,y+224,FS.body,B.light,true);
      button(plan?`${plan.minutes} 分钟`:`${exerciseMinutes} 分钟 · 点击输入`,36,y+244,318,BTN.md,plan?null:editMinutes,plan?'disabled':'outline');
      text('30 分钟 = 500 步，按时长线性折算并向下取整。',36,y+308,FS.cap,B.dim);
      button(plan?'计划已锁定':'锁定计划',36,y+328,318,BTN.md,!plan&&day&&left>0?()=>{
        const minutes=Number(exerciseMinutes);
        if(!C.SPORTS.includes(exerciseSport) || !/^\d+$/.test(exerciseMinutes) || !Number.isInteger(minutes) || minutes<1 || minutes>1440) {exerciseMessage='请选择项目并输入有效时长。';return;}
        if(keyboardOpen && typeof wx.hideKeyboard==='function') wx.hideKeyboard();
        exercise.plan={sport:exerciseSport,minutes,date:day,start:Date.now(),end:null};persist();exerciseMessage='计划已锁定，倒计时结束后可打卡；如需提前结束请点下方按钮。';
      }:null,plan?'disabled':'primary');
      // 智慧说明并入锁定按钮紧下方，作为辅助说明行
      const hint='完美完成计划可得智慧 +4 / +6 / +8';
      g.font=FS.cap+'px '+fontFamily;
      const hintW=g.measureText(hint).width, groupLeft=(W-(hintW+8+26))/2, circleX=groupLeft+hintW+8+13;
      text(hint,groupLeft,y+392,FS.cap,B.dim);
      g.beginPath();g.arc(circleX,y+392,13,0,Math.PI*2);g.strokeStyle=B.dim;g.lineWidth=1.5;g.stroke();
      text('?',circleX,y+392,FS.sub,B.dim,true,'center');
      hit(circleX-24,y+378,52,40,()=>{wisdomFrom='exercise';show('wisdomHelp');});
      const running=!!plan&&Number.isFinite(plan.start)&&!Number.isFinite(plan.end)&&plan.start+plan.minutes*60000>Date.now();
      const ready=!!plan&&!running;
      if(plan&&Number.isFinite(plan.start)) {
        const remain=Math.max(0,plan.start+plan.minutes*60000-Date.now());
        const end=plan.end;
        text(end?`已结束 · 00:00:00`:fmtClock(remain),195,h-232,40,'#d63b3b',true,'center');
      } else {
        // 未锁定计划时，用一行状态摘要填充中部留白
        const summaryY=(392+(h-126))/2;
        rect(36,summaryY-22,318,44,R.md,'#f7f1e5');
        text(`今日已打卡 ${done} / ${C.EXERCISE_LIMIT} 次 · 计划未锁定`,195,summaryY,FS.sub,B.dim,false,'center');
      }
      // 打卡按钮固定到底部说明上方（间距 12）
      button(choosingPhoto?'正在选择照片…':left===0?'今日打卡次数已用完':running?'倒计时中…':'选择照片并打卡',36,h-126,318,BTN.md,ready&&!choosingPhoto&&day&&left>0?photoExercise:null,ready&&left>0?'subtle':'disabled');
      if(running) button('提前结束运动',36,h-180,318,BTN.md,()=>show('exerciseStop'),'outline');
      wrap(exerciseMessage||(simulationHome?(day?(left>0?`模拟打卡每日最多 ${C.EXERCISE_LIMIT} 次，可重复选择同一项目；补充步数计入模拟任务。`:'今日模拟打卡次数已用完。'):'模拟赛季未开始或不在赛季内，请先在开发模拟设置中开始模拟赛季。'):!current.season.id?'赛季未配置，请先配置并同步微信运动后再打卡。':!day?'当前不在赛季内，无法打卡。':left>0?`每日最多 ${C.EXERCISE_LIMIT} 次，可重复选择同一项目；未结束的计时跨日仍保持锁定。`:'今日打卡次数已用完。'),36,h-62,316,18,B.pink,FS.sub);
    } else if(modal==='exerciseStop') {
      const p=state[state.mode].exercise.plan;
      text('提前结束运动',36,y+34,FS.sheet,B.light,true);
      wrap('未到计划时长就结束，补充步数将按已运动时间比例折算，确认结束本次运动吗？',36,y+82,316,20,B.dim,FS.body);
      button('继续运动',36,y+158,150,BTN.md,()=>show('exercise'),'outline');
      button('确认结束',204,y+158,150,BTN.md,()=>{
        const plan=state[state.mode].exercise.plan;
        if(plan && Number.isFinite(plan.start)) plan.end=Date.now();
        persist();exerciseMessage='已提前结束运动，点击打卡完成结算。';show('exercise');
      },p?'primary':'disabled');
    } else if(modal==='adResult') {
      text(adResult?'恭喜获得奖励':'广告奖励',36,y+34,FS.sheet,B.light,true);
      if(adResult) {
        text(`奖励进度 ${num(C.AD_STEPS)} 步`,36,y+88,FS.h2,B.light,true);
        text(`随机点心：${adResult.snack} ×1`,36,y+128,FS.h3,B.light,true);
        wrap(adResult.animal?`生肖奖励：${adResult.quality} ${adResult.animal}（当前品质：${state.qualities[adResult.animal]}）`:'生肖奖励：本次未中奖',36,y+169,316,20,B.dim,FS.body);
        text(`技能：${adResult.skill} · 可重复获得并叠加，技能越多越强`,36,y+218,FS.sub,B.dim);
        text(adResult.skin?`皮肤：${C.SKIN_BY_ID.get(adResult.skin).name}`:'皮肤：本次未中奖',36,y+246,FS.cap,adResult.skin?B.pink:B.dim,!!adResult.skin);
      } else wrap(status||'本日次数已用完或赛季外不可领取。',36,y+95,316,20,B.dim,FS.body);
    } else if(modal==='snacks') {
      text('点心',195,y+32,FS.sheet,B.light,true,'center');
      // 「?」加一个 34×34 的 app 内圆角浅底块，命中区与色块一致
      rect(308,y+15,34,34,10,B.honey,B.line);
      text('?',325,y+32,FS.sheet,B.dim,true,'center');
      hit(308,y+15,34,34,()=>show('snackHelp'));
      text(`${state.animal} · 已喂养 ${state.fed[state.animal]} 次`,195,y+66,FS.sub,B.dim,true,'center');
      text('点选点心喂养 · 运动打卡可获得',195,y+91,FS.cap,B.dim,false,'center');
      C.SNACKS.forEach((name,i)=>{
        const x=33+i%2*163, yy=y+110+Math.floor(i/2)*61, count=state.snacks[name];
        rect(x,yy,155,54,R.md,'#fdf6e9');
        // 数量角标与名称同一基线，右对齐到格子内边距 12
        text(name,x+46,yy+18,FS.sub,B.light,true);
        text(`×${count}`,x+143,yy+18,FS.cap,B.dim,true,'right');
        g.save();g.globalAlpha=count?1:.4;
        text(snackIcons[i],x+23,yy+27,24,B.light,false,'center');
        g.restore();
        if(count) hit(x,yy,155,54,()=>{
          if(feeding && Date.now()-feeding.start<feedDuration) return;
          const next=C.feedSnack(state,name);
          if(next===state) return;
          state=next;feeding={start:Date.now(),animal:state.animal,icon:snackIcons[i]};persist();show('');
        });
      });
      button('关闭',36,y+550,318,BTN.lg,()=>show(''),'subtle');
    } else if(modal==='snackHelp') {
      text('点心说明',195,y+38,FS.sheet,B.light,true,'center');
      text('如何获得',36,y+87,FS.h3,B.light,true);
      wrap(simulationHome?'模拟广告与运动计划打卡可获得点心，奖励仅限模拟模式。':'运动计划打卡和完整观看已配置的广告可获得点心。',36,y+113,316,21,B.dim,FS.body);
      text('点心有什么用',36,y+180,FS.h3,B.light,true);
      wrap('点击已拥有的点心可喂养当前生肖并记录喂养次数，目前不影响属性或比赛。',36,y+206,316,21,B.dim,FS.body);
      button('返回点心',36,y+255,318,BTN.md,()=>show('snacks'),'subtle');
    } else if(modal==='wisdomHelp') {
      text('智慧说明',195,y+34,FS.sheet,B.light,true,'center');
      text('如何获得（唯一途径：运动定制计划）',36,y+76,FS.h3,B.light,true);
      wrap('① 进入「运动定制计划」，选择运动项目与时长后点击「锁定计划」。',36,y+102,316,20,B.dim,FS.body);
      wrap('② 倒计时完整走完，再选择照片完成打卡，才算完美完成计划。',36,y+146,316,20,B.dim,FS.body);
      wrap('③ 提前结束、倒计时未到、未选择照片或跨日失效，都不发放智慧。',36,y+190,316,20,B.dim,FS.body);
      text('可得档位',36,y+238,FS.h3,B.light,true);
      wrap('满 30 分钟 +4 · 满 60 分钟 +6 · 满 90 分钟 +8；单次最多 8 点，不足 30 分钟不发放。',36,y+264,316,20,B.dim,FS.body);
      wrap('获得后自动加点，不占用可分配训练点；上限 999，与其他属性一致。',36,y+312,316,20,B.dim,FS.body);
      text('智慧有什么用',36,y+356,FS.h3,B.light,true);
      wrap('智慧决定技能释放间隔：max(0.9 秒, 4.2 秒 − 智慧 × 0.06 秒)。间隔越短，同一路段内释放次数越多，已习得技能的减免按释放次数放大，单路段最高减免 6 秒。',36,y+382,316,20,B.dim,FS.body);
      wrap('智慧同时降低跨越障碍的耗时，最多减免 60%；日常步数达标只给训练点，不产生智慧。',36,y+466,316,20,B.pink,FS.sub);
      button('返回',36,y+516,318,BTN.lg,()=>show(wisdomFrom),'subtle');
    } else if(modal==='training') {
      text('训练能力',36,y+32,FS.sheet,B.light,true);
      text(`${state.animal} · 可分配 ${currentTraining().points} 点 · 每次加 1 点`,36,y+67,FS.sub,B.dim);
      const attributeScale=C.ATTRIBUTE_CAPS[0];
      C.ATTRIBUTES.forEach((label,i)=>{
        const yy=y+90+i*54, value=currentAttributes()[i], bar=122;
        text(label,36,yy+20,FS.body,B.light,true);
        rect(124,yy+14,bar,12,6,'#f4eee2');
        if(value>0) rect(124,yy+14,Math.max(3,bar*Math.min(value/attributeScale,1)),12,6,['#edb9c5','#aad9cb','#ecc999','#bcb6df','#a9cfe0','#e0be65'][i]);
        if(i!==C.WISDOM && currentTraining().points && currentTraining().attributes[i]<C.ATTRIBUTE_CAPS[i]) button('+1',304,yy,50,BTN.sm,()=>{if(simulationHome) {simulation.training=C.allocate(simulation.training,i);saveSimulation();} else {state[state.mode].training=C.allocate(currentTraining(),i);persist();}},'primary');
        // 智慧行：占位「+1」用禁用样式（不可点），副标题「运动获得」移到标签下方，六行右侧结构一致
        if(i===C.WISDOM) {
          rect(304,yy,50,BTN.sm,R.sm-2,'#f1ece1');
          text('+1',329,yy+BTN.sm/2,FS.body,'#b4a89a',true,'center');
          text('运动获得',36,yy+36,FS.cap,B.dim);
          hit(24,yy-6,272,46,()=>{wisdomFrom='training';show('wisdomHelp');});
        }
        text(num(value),296,yy+20,FS.h3,B.light,true,'right');
      });
      text(`基础属性 + 已分配点；满格代表 ${attributeScale}。`,36,y+433,FS.cap,B.dim);
      text(simulationHome?'模拟训练点独立保存，不影响真实奖励。':'每日达标得 2 点；智慧只能由运动计划完美完成获得。',36,y+454,FS.cap,B.dim);
    } else if(modal==='skinDetail') {
      const skin=C.SKIN_BY_ID.get(skinDetailId)||C.skinsOf(state.animal)[0];
      const animal=skin.animal, has=(state.skins||[]).includes(skin.id), on=(state.worn||{})[animal]===skin.id;
      text(skin.name,36,y+32,FS.sheet,B.light,true);
      draw(74,y+108,74,animal,Date.now(),'original');
      pill('稀有',122,y+72,58,'#dceefa','#37658a');
      text(on?'使用中':has?'已获得':'未获得',122,y+112,FS.body,on?B.pink:has?B.leaf:B.faint,true);
      wrap('独立设计外观（预览以原皮肤待机形象代替）。穿戴后加成直接计入六项属性，并影响练习赛配对。',36,y+164,316,18,B.dim,FS.cap);
      text('属性加成',36,y+214,FS.h3,B.light,true);
      C.ATTRIBUTES.forEach((label,i)=>{
        const ry=y+246+i*33, value=skin.bonus[i];
        text(label,36,ry,FS.body,B.light,true);
        rect(108,ry-6,206,12,6,'#f4eee2');
        if(value>0) rect(108,ry-6,Math.max(3,206*Math.min(1,value/C.ATTRIBUTE_CAPS[i])),12,6,['#edb9c5','#aad9cb','#ecc999','#bcb6df','#a9cfe0','#e0be65'][i]);
        text(value?`+${value}`:'—',354,ry,FS.body,value?B.pink:B.faint,true,'right');
      });
      if(has) button(on?'使用中':'穿上这套皮肤',36,y+452,318,BTN.lg,on?null:()=>{
        state=C.wearSkin(state,skin.id);persist();skinMessage=`已换上 ${skin.name} · ${skinText(skin)}`;show('skins');
      },on?'disabled':'primary');
      else {
        wrap('获取途径：看广告有 20% 概率获得，或签到第 7 天必得一款未拥有的皮肤。',36,y+436,316,18,B.pink,FS.cap);
        button('返回皮肤列表',36,y+480,318,BTN.sm,()=>show('skins'),'subtle');
      }
    } else if(modal==='checkin') {
      const today=C.bjDay(Date.now()), can=state.checkin.last!==today, day=state.checkin.index+1;
      const K={ink:'#4a3410',band:'#ffc93c',deep:'#f0a91b',hot:'#ff9f1c',orange:'#ff8a00',cream:'#fff6d6',edge:'#ffe08a',red:'#ff5a3c',note:'#a08a60',faint:'#c2b49a'};
      rect(30,y+14,330,78,R.lg,K.band);
      text('每日签到',48,y+46,FS.sheet,'#fff',true);
      text(`第 ${day} / 7 天 · `,48,y+70,FS.sub,'#fff3c8');
      g.font=FS.sub+'px '+fontFamily;
      text(can?'今日可签到':'今日已签到',48+g.measureText(`第 ${day} / 7 天 · `).width,y+70,FS.sub,'#fff',true);
      text(`连续 ${state.checkin.index} 天`,294,y+70,FS.sub,'#fff3c8',true,'right');
      rect(298,y+21,44,36,18,'#fffdf5');text('关闭',320,y+39,FS.cap,'#8a6a12',true,'center');
      hit(298,y+21,44,36,closeModal);
      for(let i=0;i<C.CHECKIN_DAYS;i++){
        const x=36+i%4*81, yy=y+104+Math.floor(i/4)*100;
        const done=i<state.checkin.index, now=can&&i===state.checkin.index;
        rect(x,yy,74,92,R.md,now?'#fff':K.cream,now?K.hot:K.edge);
        if(now) rect(x+3,yy+3,68,86,R.md-2,'#fff',K.edge);
        if(i===6) {
          rect(x+13,yy+7,48,18,9,K.red);text('全勤奖',x+37,yy+16,FS.cap,'#fff',true,'center');
          text('🎁',x+37,yy+48,20,K.ink,false,'center');
          text('稀有皮肤',x+37,yy+70,FS.cap,now?K.orange:done?K.note:K.faint,true,'center');
        } else {
          text(`第${i+1}天`,x+37,yy+16,FS.sub,now?K.orange:done?K.note:K.ink,true,'center');
          text(['🥕','🍎','🍌','🎃','🍐','🍊'][i],x+37,yy+48,20,K.ink,false,'center');
          text(`点心 ×${[1,2,2,3,3,5][i]}`,x+37,yy+70,FS.cap,now?K.ink:done?K.note:K.faint,true,'center');
        }
        text(done?'✓ 已领取':now?'今日可领':'',x+37,yy+85,FS.cap,now?K.orange:K.note,true,'center');
      }
      const claim=()=>{
        const result=C.claimCheckin(state,today);
        if(!result.claimed) {checkinMessage='今天已签到，明天再来。';return;}
        state=result.state;persist();sound.play('coin');
        checkinMessage=result.skin?`第 7 天大奖：${C.SKIN_BY_ID.get(result.skin).name}（${skinText(C.SKIN_BY_ID.get(result.skin))}）`:result.full?`皮肤已集齐，改发 ${result.snack} ×5`:`第 ${result.day} 天签到成功：${result.snack} ×1`;
      };
      rect(36,y+316,318,BTN.lg,16,can?K.band:'#f4ecdb',can?K.deep:'#e7dcc6');
      text(can?'签到领取奖励':'今日已签到',195,y+316+BTN.lg/2,18,can?K.ink:'#b4a68c',true,'center');
      if(can) hit(36,y+316,318,BTN.lg,claim);
      wrap(checkinMessage||'每 7 天一轮，每日一次；第 7 天必得当前生肖一款未拥有的稀有皮肤。',36,y+380,316,18,checkinMessage?'#e0662a':K.note,FS.cap);
    } else if(modal==='skins') {
      const animal=state.animal, list=C.skinsOf(animal), owned=new Set(state.skins||[]), wornId=(state.worn||{})[animal];
      text('生肖皮肤',36,y+32,FS.sheet,B.light,true);
      text(`${animal} · 已获得 ${list.filter(skin=>owned.has(skin.id)).length} / ${list.length}`,36,y+66,FS.sub,B.dim);
      list.forEach((skin,i)=>{
        const x=36+i%4*81, yy=y+84+Math.floor(i/4)*96;
        const has=owned.has(skin.id), on=wornId===skin.id;
        rect(x,yy,74,88,R.md,on?B.blush:B.panel,on?B.pink:B.line);
        draw(x+37,yy+40,46,animal,Date.now(),'original');
        text(skin.name.slice(animal.length+1),x+37,yy+64,FS.cap,B.light,true,'center');
        text(on?'使用中':has?'已获得':'未获得',x+37,yy+79,10,on?B.pink:has?B.leaf:B.faint,false,'center');
        hit(x,yy,74,88,()=>{skinMessage='';skinDetailId=skin.id;show('skinDetail');});
      });
      adButton(20,y+384,350,BTN.lg);
      wrap(skinMessage||`看广告有 ${Math.round(C.SKIN_AD_CHANCE*100)}% 概率获得${animal}的稀有皮肤；每款加成不同，签到第 7 天必得一款。`,36,y+446,316,18,B.pink,FS.cap);
    } else if(modal==='menu') {
      text('营地菜单',36,y+32,FS.sheet,B.light,true);
      wrap('十二生肖 · 十五日竞速',36,y+70,316,17,B.dim,FS.body);
      // 三组：外观 / 记录 / 设置，组标题 11px 浅色，组间 22px
      let gy=y+96;
      const group=(title,items)=>{
        text(title,36,gy,FS.cap,B.faint,true);
        gy+=18;
        items.forEach(([label,click,kind])=>{button(label,36,gy,318,BTN.md,click,kind||'subtle');gy+=BTN.md+10;});
        gy+=12;
      };
      group('外观',[
        ['手选生肖',()=>startDraft('animals'),'primary'],
        ['按出生年月选本命',()=>startDraft('birth')],
        ['更换配色',()=>startDraft('colors')],
        ['生肖皮肤',()=>{skinMessage='';show('skins');}]
      ]);
      group('记录',[['查看十五日记录',()=>{show('');go('records');}]]);
      group('设置',[
        ['音量设置',()=>show('settings')],
        ['修改名字',()=>{nameDraft=state.name;nameError='';show('rename');}],
        [simulationHome?'开发模拟设置':'微信运动设置',()=>show(simulationHome?'simulation':'source')]
      ]);
      text('旧存档保留，不计入真实数据。',36,gy+14,FS.cap,B.dim);
    } else if(modal==='settings') {
      text('音量设置',36,y+32,FS.sheet,B.light,true);
      wrap('游戏音乐与操作音效分别调节，左右滑动滑块，设置会自动保存。',36,y+72,318,20,B.dim,FS.body);
      const value=v=>`${Math.round(v*100)}%`;
      text('游戏音乐',36,y+142,FS.h3,B.light,true);
      text(value(sound.musicVolume()),354,y+142,FS.h3,B.pink,true,'right');
      slider(36,y+166,318,sound.musicVolume(),v=>{sound.setMusicVolume(v);sound.play('tick');});
      text('操作音效',36,y+222,FS.h3,B.light,true);
      text(value(sound.sfxVolume()),354,y+222,FS.h3,B.pink,true,'right');
      slider(36,y+246,318,sound.sfxVolume(),v=>{sound.setSfxVolume(v);sound.play('tick');});
      button('试音',36,y+296,153,BTN.md,()=>sound.play('confirm'));
      button('恢复默认',201,y+296,153,BTN.md,()=>{
        sound.setMusicVolume(.4);sound.setSfxVolume(.7);saveAudio();sound.play('confirm');
      },'blue');
    } else if(modal==='simulation') {
      const date=C.bjDay(Date.now()), day=C.seasonDay(date,simulation.start), valid=C.validDay(day);
      text('模拟赛季 · 独立任务',36,y+32,FS.sheet,B.light,true);
      wrap('仅供试玩，不读取、不修改微信运动；前台每秒模拟一步，退出或切后台自动暂停。',36,y+75,316,20,B.dim,FS.body);
      text(!simulation.start?'尚未开始模拟赛季':day<0?'模拟赛季尚未开始':valid?`进行中 · 第 ${day+1} / 15 日`:'模拟赛季已结束',36,y+145,FS.h3,B.light,true);
      text(simulation.start?`${simulation.start} 至 ${C.dayPlus(simulation.start,14)}（北京时间）`:'点击开始，以今日北京时间为第一日。',36,y+175,FS.sub,B.dim);
      text(valid?`今日 ${date} · ${num(simulation.days[date]||0)} / ${num(C.dailyGoal(day))} 步`:`今日 ${date}`,36,y+205,FS.sub,B.light,true);
      text(`模拟训练点 ${simulation.training.points} · 与真实奖励独立`,36,y+235,FS.sub,B.leaf,true);
      button(simulation.start?'重新开始赛季':'开始模拟赛季',36,y+260,318,BTN.md,()=>{if(simulation.start) show('simulationConfirm');else {S.startSeason(simulation,Date.now());saveSimulation();}},'primary');
      button(simulation.running?'暂停计步':'开始计步',36,y+312,318,BTN.md,valid?()=>{S.setRunning(simulation,!simulation.running,Date.now());saveSimulation();}:null,valid?'blue':'disabled');
      button(simulationHome?'切回正式模式':'启用开发模拟模式',36,y+362,318,BTN.md,simulationHome?()=>{pauseSimulation();simulationState=state;simulationHome=false;state=formalState;show('');go(state.adopted?'home':'welcome');}:simulation.start&&!doing&&!eventBusy&&!choosingPhoto?()=>{formalState=state;simulationHome=true;state=simulationState;if(!state.adopted){state.adopted=true;persist();}show('');go('home');}:null,simulationHome?'blue':simulation.start?'primary':'disabled');
      text(simulationStatus||'模拟模式完全独立；运动计划打卡也计入模拟，重启后恢复正式模式。',36,y+420,FS.cap,simulationStatus?B.pink:B.dim);
    } else if(modal==='simulationConfirm') {
      text('确认重新开始模拟赛季？',195,y+47,FS.sheet,B.light,true,'center');
      wrap('当前模拟赛季的步数和训练点将被覆盖，真实微信赛季不受影响。',36,y+85,316,20,B.dim,FS.body);
      button('确认重开',36,y+158,318,BTN.md,()=>{S.startSeason(simulation,Date.now());simulationState.real.bonus={};simulationState.real.adCounts={};simulationState.real.exercise={days:{},counts:{},plan:null};saveSimulation();show('simulation');},'primary');
      button('取消',36,y+216,318,BTN.md,()=>show('simulation'));
    } else if(modal==='rename') {
      text('修改名字',36,y+32,FS.sheet,B.light,true);
      text('点击输入名字，最多 12 个字符。',36,y+76,FS.body,B.dim);
      rect(36,y+97,318,48,R.md,'#f5ecdc',B.line);
      text(nameDraft||'点击输入名字',50,y+121,FS.h2,nameDraft?B.light:B.faint);
      hit(36,y+97,318,48,editName);
      text(nameError,36,y+168,FS.sub,B.pink);
      button('保存名字',36,y+195,318,BTN.lg,()=>{
        const name=C.playerName(nameDraft);
        if(!name) { nameError='请输入 1–12 个字符，不能包含控制字符。';return; }
        if(keyboardOpen && typeof wx.hideKeyboard==='function') wx.hideKeyboard();
        state.name=name;persist();show('');
      },'primary');
    } else if(modal==='lineageDetail') {
      const animal=state.lineage[lineageIndex];
      text(`第 ${lineageIndex+1} 代 · ${animal}`,36,y+36,FS.sheet,B.light,true);
      text('领养记录 · 生肖',36,y+75,FS.body,B.dim);
      text('生肖固定技能',36,y+116,FS.h2,B.light,true);
      C.fixedSkills(animal).forEach((skill,i)=>text(`${skill.name} · ${C.PHASES[i]}减少 0.12 秒`,36,y+149+i*30,FS.body,B.dim));
      wrap('历史记录只保存生肖；当时的配色、品质和其他详情未记录，无法还原。',36,y+255,316,19,B.dim,FS.sub);
    } else if(modal==='animals') {
      text('选择你的生肖',36,y+32,FS.sheet,B.light,true);
      text('外观自由选择，不影响基础战力。',36,y+62,FS.sub,B.dim);
      animalTiles(36,y+80);
      button('按出生年月选本命',36,y+328,318,BTN.md,()=>startDraft('birth'),'primary');
      text('只保存选中的生肖与配色，不保存出生信息。',36,y+388,FS.cap,B.dim);
    } else if(modal==='birth') birthView(y,h);
    else if(modal==='confirm') {
      text(state.adopted?'确认更换外观？':'确认领养这位伙伴？',195,y+47,R.xl-2,B.light,true,'center');
      text(`${draft.animal} · ${palette(draft.animal,draft.color).label}`,195,y+91,FS.h2,B.pink,true,'center');
      text('之后仍可在血缘或菜单中更换。',195,y+123,FS.body,B.dim,false,'center');
      button(state.adopted?'确认使用':'确认领养',36,y+156,318,BTN.lg,adopt,'primary');
      button('返回调整',36,y+220,318,BTN.md,()=>show(''));
    } else {
      text('微信运动连接',36,y+32,FS.sheet,B.light,true);
      wrap(stepEndpoint?'授权后只读取今日北京日累计步数，由受信 HTTPS 服务解包；失败不会覆盖记录。':'这个副本尚未配置 AppID 对应的 HTTPS 运动服务；当前不会读取或宣称获得真实步数。',36,y+75,316,20,B.dim,FS.body);
      if(stepEndpoint) {
        button(doing?'正在同步…':'授权并同步',36,y+145,318,BTN.md,doing?null:sync,'primary');
        button('授权设置',36,y+197,318,BTN.md,doing?null:()=>{
          if(typeof wx.openSetting==='function') wx.openSetting({fail:()=>{status='无法打开授权设置，请从微信客户端设置中调整。';}});
          else status='当前环境不能打开授权设置。';
        });
      } else text('详见 README 的真机配置章节。',36,y+164,FS.sub,B.pink);
      wrap(status||'未同步时不会显示真实步数；已有本地记录保留。',36,y+252,316,17,B.dim,FS.sub);
      button('模拟步数 · 独立任务',36,y+320,318,BTN.md,()=>show('simulation'),'subtle');
    }
    g.restore();
  }
  function contentHeight() {
    if(page==='welcome') return Math.max(40,Math.min(102,H*.12))+630;
    if(page==='preview') return Math.max(15,Math.min(65,H*.077))+679;
    if(page==='home') return Math.min(787+grow+noteExtra(),Math.max(0,H-NAV));
    if(page==='loading'||page==='login') return H;
    if(page==='records') return 377+C.SEASON_DAYS*52;
    if(page==='codex') return 412+learnedHeight()+38+Math.max(110,64+state.lineage.length*54)+312;
    if(page==='lobby') return simulationHome?620:(ranking?Math.max(520,487+ranking.results.length*42):Math.max(550,500+(eventKind==='friend'?50:0)+events.filter(e=>e.kind===eventKind).length*117));
    if(page==='event') return 1140;
    if(page==='review') return 752;
    if(page==='race') {
      if(!result) return raceMode==='event'?700:624;
      if(started||awardsAt) return H;
      return raceMode==='event'?95+360+result.runners.length*27+24:95+285+result.runners.length*27;
    }
    return state.replay[state.mode]?95+276+C.fieldSize(state.replay[state.mode].field)*27:332;
  }
  function setScroll(next) {
    if(modal==='sports') modalScroll=Math.max(0,Math.min(next,Math.max(0,Math.ceil(C.SPORTS.length/2)*206-14-Math.max(0,(H-80)-104))));
    else if(modal) modalScroll=Math.max(0,Math.min(next,Math.max(0,modalHeight()+24-H)));
    else scroll=Math.max(0,Math.min(next,Math.max(0,contentHeight()-Math.max(0,H-(fullPage()?0:NAV)))));
  }
  function frame() {
    if(trackPreview!==null&&page!=='race')startRace(practiceSnapshot());
    const now=Date.now();
    finishExercise(now);
    if(S.advance(simulation,now)) {updateSimulationTraining();saveSimulation();}
    if(started&&raceSeek===null&&canSettle(result,now-started-C.START_WINDOW))finishRace(started+C.START_WINDOW+result.duration+FINISH_HOLD);
    const view=Math.max(0,H-(fullPage()?0:NAV));
    if(page==='loading' && introStart===null) introStart=now;
    if(page==='loading' && now-introStart>=2000) go('login');
    hits=[];wheelZones=[];sliderZones=[];seekZone=null;g.setTransform(dpr,0,0,dpr,0,0);
    g.fillStyle=page==='loading'?'#000':B.bg;
    g.fillRect(0,0,width,height);
    g.save();g.translate(dx,dy);g.scale(scale,scale);
    setScroll(modal?modalScroll:scroll);
    g.save();clip(0,view);g.translate(0,-scroll);
    hitOffset=scroll;hitLimit=view;
    if(page==='loading') introView(now);
    else if(page==='login') loginView(now);
    else if(page==='welcome') welcome(now);
    else if(page==='preview') colorPreview();
    else if(page==='home') {
      const fit=Math.min(1,view/(787+grow+noteExtra()));
      const left=(W-W*fit)/2;
      g.save();g.translate(left,0);g.scale(fit,fit);
      hitScale=fit;hitX=left;camp(now);hitScale=1;hitX=0;
      g.restore();
    }
    else if(page==='records') records();
    else if(page==='lobby') lobby();
    else if(page==='event') eventPage(now);
    else if(page==='review') reviewPage();
    else if(page==='race') raceView(now);
    else if(page==='codex') codex();
    else report();
    g.restore();
    if(contentHeight()>view+.5 && view>0) {
      const track=Math.max(0,view-12), thumb=Math.min(track,Math.max(18,track*view/contentHeight()));
      rect(384,6+(track-thumb)*scroll/(contentHeight()-view),3,thumb,1.5,'#c9b18ab0');
    }
    hitOffset=0;hitLimit=H;if(!fullPage())nav();if(modal)overlay();
    if(ad) {
      hits=[];
      g.fillStyle='#000';g.fillRect(-dx/scale,-dy/scale,width/scale,height/scale);
      text('模拟广告视频',195,H/2,16,'#888',false,'center');
      const remaining=Math.max(0,Math.ceil((10000-(now-ad.start))/1000));
      if(remaining) text(`${remaining} 秒`,W-22,26,14,'#fff',true,'right');
      else button('关闭',W-82,8,64,40,()=>{
        if(!ad || Date.now()-ad.start<10000) return;
        const current=active(), day=C.validDay(current.today)?C.dayPlus(current.season.start,current.today):null;
        if(simulationHome && day===ad.day && simulation.start===ad.seasonId) {
          state.real={...state.real,id:'simulation',start:simulation.start,days:simulation.days,training:simulation.training};
          const reward=C.adReward(state,'real',ad.day);
          adResult=reward.snack?reward:null;state=reward.state;
          simulation.training=state.real.training;
          status=reward.snack?'':'本日广告次数已用完。';
          if(reward.snack) persist();
        } else {adResult=null;status='日期、模式或账户已变化，模拟广告已取消。';}
        ad=null;show('adResult');
      },'subtle');
    }
    g.restore();
    if(onFrame)onFrame();
    raf(frame);
  }
  function findWheel(x,y) {
    const vx=(x-dx)/scale, vy=(y-dy)/scale;
    return wheelZones.find(w=>vx>=w.x&&vx<=w.x+w.w&&vy>=w.y&&vy<=w.end);
  }
  function tap(x,y) {
    const vx=(x-dx)/scale, vy=(y-dy)/scale;
    const target=hits.slice().reverse().find(h=>vx>=h.x&&vx<=h.x+h.w&&vy>=h.y&&vy<=h.y+h.h);
    if(target) { hits=[];sound.play('click');target.click(); }
  }
  raf(frame);
  return {
    resize, tap,
    scrollBy(delta,x,y) {
      const wheel=findWheel(x,y);
      if(wheel && delta) wheel.step(Math.sign(delta)*Math.max(1,Math.round(Math.abs(delta)/(wheel.isYear?35:90))));
      else setScroll((modal?modalScroll:scroll)+delta/scale);
    },
    touchStart(x,y) {
      audio.unlock();sound.unlock();
      const vx=(x-dx)/scale, vy=(y-dy)/scale;
      const slider=sliderZones.find(s=>vx>=s.x&&vx<=s.x+s.w&&vy>=s.y&&vy<=s.y+s.h);
      const seek=!slider&&started&&seekZone&&vx>=seekZone.x&&vx<=seekZone.x+seekZone.w&&vy>=seekZone.y&&vy<=seekZone.y+seekZone.h?seekZone:null;
      gesture={x,y,origin:modal?modalScroll:scroll,canScroll:!!modal||fullPage()||(y-dy)/scale<H-NAV,moved:false,wheel:findWheel(x,y),slider,seek};
      if(slider) slider.set(slider.at(vx));
      else if(seek&&result) raceSeek=clamp(seek.at(vx))*result.duration;
    },
    touchMove(x,y) {
      if(!gesture) return;
      if(Math.hypot(x-gesture.x,y-gesture.y)>7) gesture.moved=true;
      if(gesture.slider) { gesture.slider.set(gesture.slider.at((x-dx)/scale));return; }
      if(gesture.seek) { if(result) raceSeek=clamp(gesture.seek.at((x-dx)/scale))*result.duration; return; }
      if(gesture.moved && gesture.wheel) {
        const w=gesture.wheel, delta=Math.round((gesture.y-y)/scale/(w.isYear?24:44));
        if(delta || gesture.wheelApplied) { gesture.wheelApplied=true;w.choose(Math.max(w.min,Math.min(w.max,w.base+delta))); }
      } else if(gesture.moved && gesture.canScroll) setScroll(gesture.origin+(gesture.y-y)/scale);
    },
    touchEnd(x,y) {
      if(!gesture) return;
      if(gesture.slider) { saveAudio();gesture=null;return; }
      if(gesture.seek) {
        if(result&&raceSeek!==null) started=Date.now()-C.START_WINDOW-Math.max(0,Math.min(result.duration,raceSeek));
        raceSeek=null;gesture=null;return;
      }
      if(!gesture.moved && Math.hypot(x-gesture.x,y-gesture.y)<=7) tap(x,y);
      gesture=null;
    },
    touchCancel() { raceSeek=null;gesture=null; }
  };
}
let fontFamily='"PingFang SC", "Microsoft YaHei", sans-serif';
function setFontFamily(family) {
  if(family) fontFamily=`"${String(family).replace(/"/g,'')}", "PingFang SC", "Microsoft YaHei", sans-serif`;
}
module.exports = { mount, setFontFamily };
