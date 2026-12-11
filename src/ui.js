const C = require('./core');
const {FINISH_HOLD,canSettle}=require('./race-motion');
const {cameraPlan}=require('./race-camera');
const {dialoguePlan}=require('./race-dialogue');
const { syncWeRun } = require('./werun');
const { createCompetition } = require('./competition');
const { createRaceAudio } = require('./race-audio');
const { createAudioEngine } = require('./audio');
const S = require('./simulation');
const { createTelemetry } = require('./telemetry');
const P = require('./photo-meta');
const { reviewPhoto } = require('./photo-review');
const { sprite, ellipse, diamond, polygon } = require('./art');
const { W, KEY, NAV, B, R, FS, BTN, num, trackPreview } = require('./ui-kit');
const home = require('./ui-home');
const exerciseSheet = require('./ui-exercise');
const onboarding = require('./ui-onboarding');
const event = require('./ui-event');
const race = require('./ui-race');
const overlays = require('./ui-overlays');
/* ===== 开发者模式（上线前删除） =====
   临时开关：每次进入游戏都默认开启开发者模式（开发模拟），方便测试。
   正式上线前删除：
   1) 本段说明与 DEV_MODE_DEFAULT；
   2) mount 参数里的 devMode 及其默认值；
   3) “默认开发者模式”初始化代码块（搜索 开发者模式）；
   4) header 里的“开发者模式”标识与菜单里的开发模拟开关（搜索 simulationHome）。
   全部标记均以“开发者模式”注释开头，可直接搜索定位。 */
const DEV_MODE_DEFAULT = true;
const clamp = (n,a=0,b=1) => Math.max(a,Math.min(b,n));
function mount({ canvas, wx, width, height, density, top = 0, bottom = 0, raf, stepEndpoint, competitionEndpoint, photoReviewEndpoint, rewardedAdUnitId, roster, intro, devMode = DEV_MODE_DEFAULT, storageNotice = () => '', onFrame, createAudioContext, shareGame = () => {} }) {
  // 错误上报只写本地日志：崩溃排查靠用户手动复制，不上传任何数据。
  const telemetry=createTelemetry(wx);
  try { telemetry.install(typeof globalThis==='object'?globalThis:null); } catch (_) {}
  try { if(typeof wx.onError==='function') wx.onError(res=>telemetry.report('error',res)); } catch (_) {}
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
  // LW 是流体设计宽度：竖向着得下优先（scale 由宽度与高度共同决定），窄屏保底 390、宽屏最多 560，
  // 所有页面按 LW 派生水平坐标，宽屏时左右也就没有整条空白。
  let dpr, scale, dx, dy, H, grow, LW = W;
  function resize(view) {
    width=view.width;height=view.height;density=view.density ?? density;top=view.top ?? top;bottom=view.bottom ?? bottom;
    dpr=Math.min(3,density||1);
    scale=Math.max(Math.min(width/W,height/844),.72);
    LW=Math.min(560,Math.max(W,width/scale));
    dx=Math.max(0,(width-LW*scale)/2);dy=top;H=Math.max(0,(height-top-bottom)/scale);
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
  simulationState.real=simulationState.real||{id:'',start:'',account:'',days:{},bonus:{},adCounts:{},exercise:{days:{},counts:{},plan:null,photos:[]},training:simulation.training};
  simulationState.mode='real';
  const saveSimulation=()=>{try {wx.setStorageSync('zodiac-simulation-v1',{start:simulation.start,days:simulation.days,training:simulation.training,profile:simulationState});simulationStatus='';} catch (_) {simulationStatus='模拟存档不可用，进度只保留在本次会话。';}};
  const updateSimulationTraining=()=>{simulation.training=C.training(simulation.training,C.rewardDays(C.rewardDays(simulation.days,simulationState.real.exercise.days),simulationState.real.bonus),{start:simulation.start});};
  const pauseSimulation=()=>{if(simulation.start) {S.setRunning(simulation,false,Date.now());updateSimulationTraining();saveSimulation();}};
  if(typeof wx.onHide==='function') wx.onHide(()=>{pauseSimulation();ad=null;audio.stop();sound.pause();});
  if(!state.real) state.real={id:'',start:'',account:'',days:{},bonus:{},adCounts:{},exercise:{days:{},counts:{},plan:null,photos:[]},training:{points:0,attributes:[0,0,0,0,0],claimed:[]}};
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
  let exerciseSport='', exerciseDraft='', exerciseMinutes='30', exerciseMessage='', choosingPhoto=false, checkinResult=null, diaryPhotoId='';
  const competition=createCompetition(wx,competitionEndpoint);
  const kinds=event.kinds;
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
    wx.showKeyboard({defaultValue:which==='province'?province:inviteCode,maxLength:which==='province'?32:64,multiple:false,confirmType:'done',inputRect:{x:dx+30*scale,y:dy+150*scale,width:(LW-60)*scale,height:44*scale},fail:()=>{done();eventMessage='无法打开输入。';}});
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
    wx.showKeyboard({defaultValue:exerciseMinutes,maxLength:4,multiple:false,confirmType:'done',inputRect:{x:dx+36*scale,y:dy+y*scale,width:(LW-72)*scale,height:44*scale},fail:()=>{done();exerciseMessage='无法打开输入。';}});
  }
  // 运动日记：点开某条记录的心得栏就地输入，确认后写回存档。
  function editDiaryNote(id, fieldTop) {
    if(keyboardOpen || typeof wx.showKeyboard!=='function') return;
    const entry=(state[state.mode].diaries||[]).find(item=>item.id===id);
    if(!entry) return;
    keyboardOpen=true;
    const input=e=>{ if(modal==='diary' && e && typeof e.value==='string') entry.note=e.value.slice(0,C.DIARY_NOTE); };
    const done=e=>{
      input(e);keyboardOpen=false;
      wx.offKeyboardInput?.(input);wx.offKeyboardConfirm?.(done);wx.offKeyboardComplete?.(done);
      persist();
    };
    wx.onKeyboardInput?.(input);wx.onKeyboardConfirm?.(done);wx.onKeyboardComplete?.(done);
    const y=Math.max(12,(H-modalHeight())/2)+fieldTop-modalScroll;
    wx.showKeyboard({defaultValue:entry.note||'',maxLength:C.DIARY_NOTE,multiple:false,confirmType:'done',
      inputRect:{x:dx+52*scale,y:dy+y*scale,width:(LW-104)*scale,height:48*scale},
      fail:()=>{done();}});
  }

  // 优先用浏览器入口读好的字节；微信真机从临时文件同步读取原始 JPEG，才能拿到 EXIF。
  function photoBytes(path) {
    try { if(wx.__pickedBytes) {const bytes=wx.__pickedBytes;wx.__pickedBytes=null;return bytes;} } catch (_) {}
    try { if(typeof wx.getFileSystemManager==='function') return wx.getFileSystemManager().readFileSync(path); } catch (_) {}
    return null;
  }
  // 打卡缩略图：小尺寸 dataURL 存在本地，用于打卡记录与查看大图；解码结果按 URL 缓存。
  const photoCache=new Map();
  function imageFor(url) {
    if(!url) return null;
    const cached=photoCache.get(url);
    if(cached) return cached.ready?cached.img:null;
    let img=null;
    try { img=typeof wx.createImage==='function'?wx.createImage():(typeof Image==='function'?new Image():null); } catch (_) { img=null; }
    if(!img) { photoCache.set(url,{img:null,ready:false}); return null; }
    const record={img,ready:false};
    photoCache.set(url,record);
    img.onload=()=>{record.ready=true;};
    img.onerror=()=>{photoCache.delete(url);};
    try { img.src=url; } catch (_) { photoCache.delete(url); }
    return null;
  }
  // 等比裁剪填满圆角框；图片未解码完成时只画底色，下一帧自动补上。
  function drawPhoto(url,x,y,w,h,r=R.lg) {
    const img=imageFor(url);
    g.save();roundPath(x,y,w,h,r);g.clip();
    g.fillStyle='#efe2cd';g.fillRect(x,y,w,h);
    if(img) {
      const iw=img.width||w, ih=img.height||h, cover=Math.max(w/iw,h/ih);
      g.drawImage(img,x+(w-iw*cover)/2,y+(h-ih*cover)/2,iw*cover,ih*cover);
    }
    g.restore();
    return !!img;
  }
  // 缩略图最多 12 万字符（约 90KB），超限宁可不存图，也不让存档撑爆本地存储。
  function saveDiaryPhoto(mode,id,path,bytes) {
    const done=url=>{
      const progress=state[mode];
      const entry=progress && Array.isArray(progress.diaries)?progress.diaries.find(d=>d.id===id):null;
      if(!entry || entry.photo || !url) return;
      entry.photo=url;persist();
    };
    const viaBrowser=()=>{
      if(typeof Blob!=='function' || typeof Image!=='function' || typeof document==='undefined') {done('');return;}
      let url='';
      try {
        url=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));
        const img=new Image();
        img.onload=()=>{
          try {
            const fit=Math.min(1,480/Math.max(img.width,img.height));
            const cw=Math.max(1,Math.round(img.width*fit)), ch=Math.max(1,Math.round(img.height*fit));
            const buffer=document.createElement('canvas');
            buffer.width=cw;buffer.height=ch;
            buffer.getContext('2d').drawImage(img,0,0,cw,ch);
            const data=buffer.toDataURL('image/jpeg',.6);
            done(data.length<=120000?data:'');
          } catch (_) { done(''); }
          URL.revokeObjectURL(url);
        };
        img.onerror=()=>{URL.revokeObjectURL(url);done('');};
        img.src=url;
      } catch (_) { if(url) URL.revokeObjectURL(url);done(''); }
    };
    if(wx && typeof wx.compressImage==='function') {
      try {
        wx.compressImage({src:path,quality:25,compressedWidth:480,success:res=>{
          let base64='';
          try { base64=wx.getFileSystemManager().readFileSync((res&&res.tempFilePath)||path,'base64'); } catch (_) {}
          if(typeof base64!=='string' || !base64) {viaBrowser();return;}
          const url='data:image/jpeg;base64,'+base64;
          done(url.length<=120000?url:'');
        },fail:viaBrowser});
      } catch (_) { viaBrowser(); }
    } else viaBrowser();
  }

  // 每次打卡都给出明确结果弹窗：成功列奖励，失败写清原因，绝不静默。
  function checkinFeedback(ok, message, detail='') {
    choosingPhoto=false;
    exerciseMessage=message;
    checkinResult={ok,message,detail};
    show('checkinResult');
  }
  function photoExercise() {
    if(choosingPhoto) return;
    if(typeof wx.chooseImage!=='function') { checkinFeedback(false,'当前环境无法选择照片。','请更新微信或在支持拍照的客户端中打卡。');return; }
    const mode=state.mode, wasSimulation=simulationHome, current=active(), currentSeason=current.season, date=C.validDay(current.today)?C.dayPlus(current.season.start,current.today):null;
    if(!date || ((state[mode].exercise.counts||{})[date]||0)>=C.EXERCISE_LIMIT) { checkinFeedback(false,'今日打卡次数已用完或不在赛季内。');return; }
    finishExercise(Date.now());
    choosingPhoto=true;
    wx.chooseImage({count:1,sizeType:['original'],sourceType:['album','camera'],success:res=>{
      const path=res && Array.isArray(res.tempFilePaths) && res.tempFilePaths[0];
      if(!path) {checkinFeedback(false,'照片选择取消或失败，打卡未完成。','未选择照片不会扣除打卡次数，可重新选择一张原图。');return;}
      const picked=active(), pickedDay=C.validDay(picked.today)?C.dayPlus(picked.season.start,picked.today):null;
      if(simulationHome!==wasSimulation || state.mode!==mode || pickedDay!==date || picked.season.id!==currentSeason.id || picked.season.start!==currentSeason.start || picked.season.account!==currentSeason.account) {checkinFeedback(false,'日期、模式或账户已变化，请重新打卡。');return;}
      const plan=state[mode].exercise.plan;
      const bytes=photoBytes(path);
      if(!bytes) {checkinFeedback(false,'无法读取照片文件，打卡未完成。','请选择手机相册里的原图（不要用截图、转发或二次保存的图片）。');return;}
      const hash=P.hashBytes(bytes), meta=P.parseExif(bytes);
      const check=P.checkPhoto(plan,meta,state[mode].exercise.photos,hash,{loose:!photoReviewEndpoint});
      if(!hash || !check.ok) {checkinFeedback(false,check.ok?'无法识别照片，请重新拍摄。':check.message,'本次没有扣除打卡次数，可重新拍摄后再试。');return;}
      const complete=review=>{
        const now=active(), nowDay=C.validDay(now.today)?C.dayPlus(now.season.start,now.today):null;
        if(simulationHome!==wasSimulation || state.mode!==mode || nowDay!==date || now.season.id!==currentSeason.id || now.season.start!==currentSeason.start || now.season.account!==currentSeason.account) {checkinFeedback(false,'日期、模式或账户已变化，请重新打卡。');return;}
        if(simulationHome) state.real={...state.real,id:'simulation',start:simulation.start,days:simulation.days,training:simulation.training};
        const next=C.completeExercise(state,mode,date,Math.random,hash);
        if(next===state) {checkinFeedback(false,'打卡未完成，请重试。','打卡次数或赛季状态刚刚发生变化，请返回打卡页刷新后再试。');return;}
        const added=(next[mode].exercise.days[date]||0)-((state[mode].exercise.days||{})[date]||0);
        const wisdom=(next[mode].training.attributes[C.WISDOM]||0)-((state[mode].training.attributes||[])[C.WISDOM]||0);
        const snack=C.SNACKS.find(name=>next.snacks[name]>state.snacks[name]);
        const learned=next.skills.length>state.skills.length?next.skills[next.skills.length-1]:null;
        const upgraded=C.ZODIAC.find(animal=>next.qualities[animal]!==state.qualities[animal]);
        // 打卡成功即写入一条运动日记：照片缩略图异步补上，心得由玩家之后编辑。
        const entry={id:hash,at:Number.isFinite(meta.time)?meta.time:Date.now(),date,sport:plan.sport,minutes:plan.minutes,
          place:Number.isFinite(meta.lat)&&Number.isFinite(meta.lng)?`${meta.lat.toFixed(4)}, ${meta.lng.toFixed(4)}`:'',photo:'',note:''};
        state=C.addDiary(next,mode,entry);if(simulationHome) simulation.training=state.real.training;persist();
        saveDiaryPhoto(mode,hash,path,bytes);
        const rewards=[];
        if(wisdom>0) rewards.push(`智慧 +${wisdom}`);
        if(snack) rewards.push(`${snack} ×1`);
        if(learned) rewards.push(`习得${learned}`);
        if(upgraded) rewards.push(`${upgraded} 提升至 ${state.qualities[upgraded]}`);
        const detail=[`拍摄时间：${check.stamp}`,rewards.length?`奖励：${rewards.join('、')}`:'',`审核：${review}`,check.note,'记录：已写入打卡记录，可补充心得。'].filter(Boolean).join('\n');
        checkinFeedback(true,`打卡完成，补充步数 +${num(added)} 已计入`,detail);
      };
      const early=Number.isFinite(plan.start) && Number.isFinite(plan.end) && plan.end-plan.start<plan.minutes*60000;
      if(photoReviewEndpoint) reviewPhoto(wx,photoReviewEndpoint,path,{sport:plan.sport,minutes:String(plan.minutes),date,hash,early:early?'1':'0'},res=>{
        if(!res.ok) {checkinFeedback(false,`照片未通过审核：${res.message}`,early?'本次没有扣除打卡次数；提前结束的打卡只要求照片与运动相关，可换一张再试。':'本次没有扣除打卡次数，可换一张包含本人和运动元素的照片重试。');return;}
        complete(early?'AI 审核通过（提前结束，按运动照片放行）':'AI 审核通过');
      },{requirePerson:!early});
      else complete('未配置 AI 审核服务，试玩模式只做本地校验');
    },fail:()=>{checkinFeedback(false,'照片选择取消或失败，打卡未完成。','未选择照片不会扣除打卡次数，可重新选择一张原图。');}});
  }
  const go = (p) => { if(p!==page) { if(page==='race') {started=0;awardsAt=0;audio.stop();} if(p==='race') result=null; page=p; scroll=0; if(p!=='race') sound.music('menu'); } };
  const finishExercise = (now) => {
    // 计划时间只认手机墙钟：即使中途退出游戏，重新进入时也会立刻按到期时间补齐。
    const next=C.settleExercise(state[state.mode],now);
    if(next===state[state.mode]) return;
    state={...state,[state.mode]:next};
    persist();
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
    wx.showKeyboard({defaultValue:nameDraft,maxLength:24,multiple:false,confirmHold:false,confirmType:'done',inputRect:{x:dx+36*scale,y:dy+y*scale,width:(LW-72)*scale,height:48*scale},fail:()=>{cleanup();nameError='无法打开输入，请重试。';}});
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
  function roundPath(x,y,w,h,r) {
    r = Math.min(r,w/2,h/2);
    g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r);
    g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath();
  }
  function rect(x,y,w,h,r,fill,stroke,lw=1) {
    roundPath(x,y,w,h,r);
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
  // 全站统一关闭图标：只画一个深色 ×，不带圆底、不写文字
  function closeButton(x,y,w,h,click,ink=B.light) {
    text('×',x+w/2,y+h/2+1,Math.round(Math.min(w,h)*.58),ink,true,'center');
    hit(x,y,w,h,click);
  }
  // 返回图标：与 × 同色的裸箭头，不带圆底
  function backButton(x,y,w,h,click,ink=B.light) {
    const cx=x+w/2, cy=y+h/2+1, s=Math.min(w,h)*.26;
    g.save();g.strokeStyle=ink;g.lineWidth=Math.max(2,Math.round(Math.min(w,h)*.075));g.lineCap='round';g.lineJoin='round';
    g.beginPath();
    g.moveTo(cx+s,cy);g.lineTo(cx-s,cy);
    g.moveTo(cx-s+s*.72,cy-s*.72);g.lineTo(cx-s,cy);g.lineTo(cx-s+s*.72,cy+s*.72);
    g.stroke();g.restore();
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
  // 看广告是唯一变现入口：保持主按钮原样式，只叠加周期扫光
  function sweepButton(label,x,y,w,h,click) {
    const now=Date.now(), sweep=Math.min(1,(now%2600)/900), r=h>=BTN.lg?16:h>=BTN.md?R.md:R.sm-2;
    roundPath(x,y,w,h,r);
    g.fillStyle='#ffcf52';g.fill();
    g.strokeStyle='#e09a12';g.lineWidth=1;g.stroke();
    const band=Math.max(38,w*0.42), travel=x-band*1.2+(w+band*2.4)*sweep;
    g.save();
    roundPath(x,y,w,h,r);g.clip();
    g.translate(travel,y+h/2);g.rotate(-0.42);
    const sheen=g.createLinearGradient(-band/2,0,band/2,0);
    sheen.addColorStop(0,'rgba(255,255,255,0)');sheen.addColorStop(0.45,'rgba(255,252,240,0.6)');sheen.addColorStop(0.5,'rgba(255,255,255,0.95)');sheen.addColorStop(0.55,'rgba(255,252,240,0.6)');sheen.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=sheen;g.fillRect(-band/2,-h,band,h*2);
    g.restore();
    text(label,x+w/2,y+h/2,FS.h3,'#55300a',true,'center');
    hit(x,y,w,h,click);
  }
  function adButton(x,y,w,h) {
    const day=C.bjDay(Date.now()),current=active(),valid=!!current.season.id && C.validDay(current.today),count=state.real.adCounts[day]||0;
    const available=simulationHome || !!rewardedAdUnitId && typeof wx.createRewardedVideoAd==='function';
    const enabled=valid&&available&&!realAdBusy&&count<C.AD_LIMIT;
    const label=simulationHome?`模拟广告 ${count}/20`:available?`观看广告 ${count}/20`:'广告未配置';
    const click=()=>{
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
    };
    if(enabled) sweepButton(label,x,y,w,h,click);
    else button(label,x,y,w,h,null,'disabled');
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
  function clip(y,h) { g.beginPath();g.rect(0,y,LW,h);g.clip(); }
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
    const y=Math.max(0,H-(fullPage()?0:NAV)), cw=LW/5;
    rect(0,y,LW,NAV,0,B.panel); rule(0,y,LW,y,B.line);
    [['home','生肖'],['records','记录'],['event','赛事'],['codex','血缘'],['report','战报']].forEach(([p,name],i) => {
      const x=i*cw,cx=x+cw/2,on=page===p;
      if(on) rect(cx-30,y+10,60,34,17,B.blush);
      icon(p==='event'?'race':p,cx,y+27,on?B.pink:B.faint);
      text(name,cx,y+59,12,on?B.pink:B.dim,on,'center');
      hit(x,y,cw,NAV,()=>go(p));
    });
  }
  function header(title, kicker) {
    diamond(g,26,23,4.5,B.pink); text(kicker,39,23,FS.cap,B.dim,true);
    text(title,20,54,FS.h1,B.light,true);
    pill(simulationHome?'开发者模式':'真实数据 / 本地',LW-132,42,112,B.honey,B.dim);
    rule(20,77,LW-20,77,B.line);
  }
  // 卡片标题行：16px 粗体标题 + 右侧 12px 主色动作 + 细分隔线，卡片内边距统一 16。
  function cardHead(title,y,action,actionClick) {
    text(title,36,y,FS.h2,B.light,true);
    if(action) text(action,LW-36,y,FS.sub,B.pink,true,'right');
    rule(36,y+17,LW-36,y+17,B.line);
    if(actionClick) hit(20,y-18,LW-40,36,actionClick);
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
  // 生肖网格：列数随 LW 扩容（4→6 列），格子按可用宽度等分，不留半列空白。
  function animalTiles(x,y) {
    const gap=7, cols=Math.min(6,Math.max(4,Math.round((LW-72+gap)/(74+gap))));
    const tw=(LW-72-(cols-1)*gap)/cols, th=tw*73/74, stride=th+6;
    C.ZODIAC.forEach((animal,i)=>{
      const xx=x+i%cols*(tw+gap), yy=y+Math.floor(i/cols)*stride, on=animal===state.animal;
      rect(xx,yy,tw,th,R.md,on?B.blush:B.panel,on?B.pink:B.line,on?2:1);
      if(on) rect(xx+3,yy+3,tw-6,th-6,R.md-3,null,B.blush);
      draw(xx+tw/2,yy+th*.4,tw*.56,animal,undefined,state.color);text(animal,xx+tw/2,yy+th*.79,FS.body,on?B.pink:B.light,true,'center');
      hit(xx,yy,tw,th,()=>{if(!modal) draft={origin:page,via:'colors',animal,color:state.color};preview(animal);});
    });
  }
  function choose(title, items, x,y, current, set) {
    text(title,x,y,FS.body,B.light,true);
    const gap=6, w=(LW-40-(items.length-1)*gap)/items.length;
    items.forEach((s,i) => {
      const xx=x+i*(w+gap), on=current===i;
      rect(xx,y+17,w,44,R.md,on?B.blush:B.panel,on?B.rose:B.line);
      text(s,xx+w/2,y+39,FS.body,on?B.pink:B.dim,on,'center');hit(xx,y+17,w,44,()=>set(i));
    });
  }
  const practiceSnapshot = () => event.snapshotFor(ctx, null);
  function startRace(snap, replay = false, mode = 'practice') {
    raceMode = mode; raceSeek = null; lastYouRank = 0; rankGlow = 0;
    go('race'); audio.reset(); sound.music('raceIntro'); sound.play('riser'); stagingCount = 0; gunFired = false; chargeStarted = false; result = C.race(snap); cues = C.overtakeCues(result); plan = cameraPlan(result); dialogue = dialoguePlan(result, plan); started = Date.now(); awardsAt = 0; scroll = 0; isReplay = replay;
  }
  function finishRace(now = Date.now()) {
    if (!started) return;
    started = 0; awardsAt = now; scroll = 0; raceSeek = null; audio.stop(); sound.music(null); sound.play('victory'); sound.music('menu', 1600);
    if (!isReplay) {
      state.replay[result.snapshot.mode] = result.snapshot; persist();
      if (raceMode === 'event') event.recordEventResult(ctx);
      else if (raceMode === 'friend') event.recordFriendResult(ctx);
    }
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
  const fullPage = () => page==='loading'||page==='login'||page==='welcome'||page==='preview'||(page==='race'&&!!(started||awardsAt));
  const modalHeight = () => {
    // 打卡结果按正文与附加信息实际行数收缩，避免固定高度留下大片空白。
    if(modal==='checkinResult') {
      const message=(checkinResult&&checkinResult.message)||'打卡未完成。';
      const lines=Math.max(1,linesOf(message,LW-72,FS.body).length);
      const detail=checkinResult&&checkinResult.detail?linesOf(checkinResult.detail,LW-72,FS.cap).length:0;
      return Math.min(Math.max(250,H-24),200+22*lines+18*detail);
    }
    if(modal==='diary') return exerciseSheet.diaryHeight(ctx);
    return ({birth:Math.min(660,Math.max(598,H-130)),animals:425,source:470,simulation:480,simulationConfirm:300,menu:660,settings:386,rename:285,confirm:298,training:496,snacks:618,snackHelp:310,wisdomHelp:580,adResult:292,exercise:760,exerciseStop:300,photoRules:570,diaryPhoto:Math.min(560,Math.max(360,H-160)),lineageDetail:340,skins:510,skinDetail:540,checkin:436})[modal] || 0;
  };
  function contentHeight() {
    if(page==='welcome') return Math.max(40,Math.min(102,H*.12))+630;
    if(page==='preview') return Math.max(15,Math.min(65,H*.077))+679;
    if(page==='home') return Math.min(765+grow+home.noteExtra(ctx),Math.max(0,H-NAV));
    if(page==='loading'||page==='login') return H;
    if(page==='records') return 389+C.SEASON_DAYS*52;
    if(page==='codex') return 412+home.learnedHeight(state)+38+Math.max(110,64+state.lineage.length*54)+312;
    if(page==='lobby') return simulationHome?620:(ranking?Math.max(520,487+ranking.results.length*42):Math.max(550,500+(eventKind==='friend'?50:0)+events.filter(e=>e.kind===eventKind).length*117));
    if(page==='event') return ctx.eventContentHeight || 1242;
    if(page==='review') return 752;
    if(page==='race') {
      if(!result) return raceMode==='event'?700:624;
      if(started||awardsAt) return H;
      return raceMode==='event'?95+360+result.runners.length*34+24:95+285+result.runners.length*34;
    }
    return state.replay[state.mode]?95+276+C.fieldSize(state.replay[state.mode].field)*34:332;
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
    if(page==='loading') onboarding.introView(ctx,now);
    else if(page==='login') onboarding.loginView(ctx,now);
    else if(page==='welcome') onboarding.welcome(ctx,now);
    else if(page==='preview') onboarding.colorPreview(ctx);
    else if(page==='home') {
      const fit=Math.min(1,view/(787+grow+home.noteExtra(ctx)));
      const left=Math.max(0,(LW-LW*fit)/2);
      g.save();g.translate(left,0);g.scale(fit,fit);
      hitScale=fit;hitX=left;home.camp(ctx,now);hitScale=1;hitX=0;
      g.restore();
    }
    else if(page==='records') home.records(ctx);
    else if(page==='lobby') event.lobby(ctx);
    else if(page==='event') event.eventPage(ctx,now);
    else if(page==='review') event.reviewPage(ctx);
    else if(page==='race') race.raceView(ctx,now);
    else if(page==='codex') home.codex(ctx);
    else race.report(ctx);
    g.restore();
    if(contentHeight()>view+.5 && view>0) {
      const track=Math.max(0,view-12), thumb=Math.min(track,Math.max(18,track*view/contentHeight()));
      rect(LW-6,6+(track-thumb)*scroll/(contentHeight()-view),3,thumb,1.5,'#c9b18ab0');
    }
    hitOffset=0;hitLimit=H;if(!fullPage())nav();if(modal)overlays.overlay(ctx);
    if(ad) {
      hits=[];
      g.fillStyle='#000';g.fillRect(-dx/scale,-dy/scale,width/scale,height/scale);
      text('模拟广告视频',LW/2,H/2,16,'#888',false,'center');
      const remaining=Math.max(0,Math.ceil((10000-(now-ad.start))/1000));
      if(remaining) text(`${remaining} 秒`,LW-22,26,14,'#fff',true,'right');
      else closeButton(LW-84,10,40,40,()=>{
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
      },'#ffffff');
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
  // 页面模块通过 ctx 读写编排器状态，避免把全部页面塞进同一个函数。
  const ctx = {
    wx, g, sound, audio, competition, simulation, introAnimals, rewardedAdUnitId, storageNotice, stepEndpoint, photoReviewEndpoint, kinds, telemetry, shareGame,
    rect, card, text, rule, hit, button, closeButton, backButton, slider, adButton, linesOf, wrap, clip, pill, icon, nav, header, cardHead, heart, bar, animalTiles, draw, choose,
    show, go, persist, active, currentTraining, currentAttributes, skinText, startDraft, preview, cancelPreview, adopt, clearBirth,
    startRace, finishRace, practiceSnapshot, sync, editMinutes, photoExercise, editName, editDiaryNote, drawPhoto, modalHeight, saveAudio, saveSimulation, pauseSimulation,
    eventAction, loadEvents, eventInput,
    get fontFamily() { return fontFamily; },
    get LW() { return LW; },
    get H() { return H; }, get grow() { return grow; },
    get page() { return page; }, set page(v) { page = v; },
    get state() { return state; }, set state(v) { state = v; },
    get simulationHome() { return simulationHome; }, set simulationHome(v) { simulationHome = v; },
    get simulationState() { return simulationState; }, set simulationState(v) { simulationState = v; },
    get formalState() { return formalState; }, set formalState(v) { formalState = v; },
    get simulationStatus() { return simulationStatus; }, set simulationStatus(v) { simulationStatus = v; },
    get modal() { return modal; }, set modal(v) { modal = v; },
    get scroll() { return scroll; }, set scroll(v) { scroll = v; },
    get modalScroll() { return modalScroll; }, set modalScroll(v) { modalScroll = v; },
    get hits() { return hits; }, set hits(v) { hits = v; },
    get hitOffset() { return hitOffset; }, set hitOffset(v) { hitOffset = v; },
    get hitLimit() { return hitLimit; }, set hitLimit(v) { hitLimit = v; },
    get hitScale() { return hitScale; }, set hitScale(v) { hitScale = v; },
    get hitX() { return hitX; }, set hitX(v) { hitX = v; },
    get result() { return result; }, set result(v) { result = v; },
    get started() { return started; }, set started(v) { started = v; },
    get awardsAt() { return awardsAt; }, set awardsAt(v) { awardsAt = v; },
    get isReplay() { return isReplay; }, set isReplay(v) { isReplay = v; },
    get cues() { return cues; }, set cues(v) { cues = v; },
    get plan() { return plan; }, set plan(v) { plan = v; },
    get dialogue() { return dialogue; }, set dialogue(v) { dialogue = v; },
    get raceMode() { return raceMode; }, set raceMode(v) { raceMode = v; },
    get raceSeek() { return raceSeek; }, set raceSeek(v) { raceSeek = v; },
    get seekZone() { return seekZone; }, set seekZone(v) { seekZone = v; },
    get lastYouRank() { return lastYouRank; }, set lastYouRank(v) { lastYouRank = v; },
    get rankGlow() { return rankGlow; }, set rankGlow(v) { rankGlow = v; },
    get stagingCount() { return stagingCount; }, set stagingCount(v) { stagingCount = v; },
    get gunFired() { return gunFired; }, set gunFired(v) { gunFired = v; },
    get chargeStarted() { return chargeStarted; }, set chargeStarted(v) { chargeStarted = v; },
    get weekCache() { return weekCache; }, set weekCache(v) { weekCache = v; },
    get weekNote() { return weekNote; }, set weekNote(v) { weekNote = v; },
    get introStart() { return introStart; }, set introStart(v) { introStart = v; },
    get draft() { return draft; }, set draft(v) { draft = v; },
    get birthYear() { return birthYear; }, set birthYear(v) { birthYear = v; },
    get birthMon() { return birthMon; }, set birthMon(v) { birthMon = v; },
    get birthSide() { return birthSide; }, set birthSide(v) { birthSide = v; },
    get wheelZones() { return wheelZones; }, set wheelZones(v) { wheelZones = v; },
    get lineageIndex() { return lineageIndex; }, set lineageIndex(v) { lineageIndex = v; },
    get wisdomFrom() { return wisdomFrom; }, set wisdomFrom(v) { wisdomFrom = v; },
    get skinMessage() { return skinMessage; }, set skinMessage(v) { skinMessage = v; },
    get checkinMessage() { return checkinMessage; }, set checkinMessage(v) { checkinMessage = v; },
    get skinDetailId() { return skinDetailId; }, set skinDetailId(v) { skinDetailId = v; },
    get status() { return status; }, set status(v) { status = v; },
    get doing() { return doing; }, set doing(v) { doing = v; },
    get nameDraft() { return nameDraft; }, set nameDraft(v) { nameDraft = v; },
    get nameError() { return nameError; }, set nameError(v) { nameError = v; },
    get keyboardOpen() { return keyboardOpen; }, set keyboardOpen(v) { keyboardOpen = v; },
    get ad() { return ad; }, set ad(v) { ad = v; },
    get adResult() { return adResult; }, set adResult(v) { adResult = v; },
    get feeding() { return feeding; }, set feeding(v) { feeding = v; },
    get exerciseSport() { return exerciseSport; }, set exerciseSport(v) { exerciseSport = v; },
    get exerciseDraft() { return exerciseDraft; }, set exerciseDraft(v) { exerciseDraft = v; },
    get exerciseMinutes() { return exerciseMinutes; }, set exerciseMinutes(v) { exerciseMinutes = v; },
    get exerciseMessage() { return exerciseMessage; }, set exerciseMessage(v) { exerciseMessage = v; },
    get choosingPhoto() { return choosingPhoto; }, set choosingPhoto(v) { choosingPhoto = v; },
    get checkinResult() { return checkinResult; }, set checkinResult(v) { checkinResult = v; },
    get diaryPhotoId() { return diaryPhotoId; }, set diaryPhotoId(v) { diaryPhotoId = v; },
    get eventKind() { return eventKind; }, set eventKind(v) { eventKind = v; },
    get events() { return events; }, set events(v) { events = v; },
    get ranking() { return ranking; }, set ranking(v) { ranking = v; },
    get eventMessage() { return eventMessage; }, set eventMessage(v) { eventMessage = v; },
    get eventBusy() { return eventBusy; }, set eventBusy(v) { eventBusy = v; },
    get province() { return province; }, set province(v) { province = v; },
    get inviteCode() { return inviteCode; }, set inviteCode(v) { inviteCode = v; }
  };
  raf(frame);
  return {
    resize, tap,
    get LW() { return LW; },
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
