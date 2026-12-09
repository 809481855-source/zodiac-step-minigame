const motion = require('./race-motion');
const { firstYear, dates } = require('./new-years');
const ZODIAC = ['鼠','牛','虎','兔','龙','蛇','马','羊','猴','鸡','狗','猪'];
const SKILL_NAMES = [['灵巧起步','穿隙疾行','机敏冲刺'],['稳健起步','蛮力登坡','坚韧冲线'],['猛虎启程','山林突进','王者飞跃'],['轻盈起跳','跃岭穿云','月影冲刺'],['腾云启程','龙鳞破坡','飞龙冲线'],['蜿蜒起步','灵蛇绕障','疾鳞突袭'],['踏风启程','骏蹄攀坡','追风冲线'],['柔韧起步','踏青越岭','绵力冲刺'],['灵猴起跑','攀枝越障','摘星冲刺'],['晨鸣启程','振羽登坡','金羽冲刺'],['忠勇起步','疾犬越岭','奋力追逐'],['福气启程','憨力攀坡','福星冲刺']];
const EXTRA_SKILLS = ['疾风诀窍','登山诀窍','冲线诀窍'];
const SKILL_CATALOG = ZODIAC.flatMap((animal,i)=>SKILL_NAMES[i].map((name,phase)=>({name,animal,phase,bonus:120})))
  .concat(EXTRA_SKILLS.map((name,phase)=>({name,animal:null,phase,bonus:100})));
const SKILL_BY_NAME = new Map(SKILL_CATALOG.map(skill=>[skill.name,skill]));
const SKILL_LIMIT = 999;
const SKILL_CAP = 6000;
const fixedSkills = animal => (SKILL_NAMES[ZODIAC.indexOf(animal)]||[]).map((name,phase)=>({name,phase,bonus:120}));
const learnableSkills = animal => SKILL_CATALOG.filter(skill=>skill.animal!==animal).map(skill=>skill.name);
const cleanSkills = value => Array.isArray(value)?value.filter(name=>SKILL_BY_NAME.has(name)).slice(0,SKILL_LIMIT):[];
function skillBonus(animal, extras) {
  const values=fixedSkills(animal).map(skill=>skill.bonus);
  for(const name of cleanSkills(extras)) { const skill=SKILL_BY_NAME.get(name); values[skill.phase]+=skill.bonus; }
  return values;
}
function skillInterval(wisdom) {
  const w=Number.isFinite(wisdom)?Math.max(0,Math.min(ATTRIBUTE_CAPS[WISDOM],wisdom)):0;
  return Math.max(900,4200-Math.round(w*60));
}
function recordAdoption(state, animal) {
  if(!ZODIAC.includes(animal) || (state.adopted && state.animal===animal)) return state;
  const own=fixedSkills(animal).map(skill=>skill.name);
  return {...state,lineage:[...(state.lineage||[]),animal].slice(-100),skills:(state.skills||[]).filter(name=>!own.includes(name))};
}
const COLOR_IDS = ['original','sakura','mint','mist','taro'];
const normalizeColor = id => COLOR_IDS.includes(id) ? id : 'original';
function playerName(value) {
  if(typeof value!=='string') return null;
  const name=value.trim().normalize('NFC');
  return name && Array.from(name).length<=12 && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name) ? name : null;
}
const QUALITIES = ['普通','稀有','神奇','极品'];
const SNACKS = ['胡萝卜','苹果','香蕉','南瓜','梨子','橘子','草莓','地瓜','方糖','胡萝卜蛋糕','燕麦粥','水果拼盘','点心球','新鲜牧草'];
const SNACK_WEIGHTS = [4,4,4,4,4,4,4,4,4,1,1,1,1,4];
const SNACK_WEIGHT_TOTAL = SNACK_WEIGHTS.reduce((sum,weight)=>sum+weight,0);
const snackCount = n => Number.isSafeInteger(n) && n>0 ? Math.min(n,1000000) : 0;
function feedSnack(state, snack) {
  if(!SNACKS.includes(snack) || !state.snacks[snack]) return state;
  return {...state,snacks:{...state.snacks,[snack]:state.snacks[snack]-1},fed:{...state.fed,[state.animal]:Math.min(1000000,(state.fed[state.animal]||0)+1)}};
}
const lastYear=firstYear+dates.length-1;
const DAY = 86400000;
const BEIJING = 8 * 3600000;
const SEASON_DAYS = 15;
const DEMO = { id: 'demo-v1', start: '2000-01-01' };
const AD_LIMIT = 20;
const AD_STEPS = 500;
const EXERCISE_LIMIT = 10;
const SPORTS = ['篮球','羽毛球','足球','乒乓球','游泳','跑步','快走','骑行','跳绳','瑜伽','健身操','力量训练','爬山','网球','排球','舞蹈','滑冰','徒步'];
function exerciseData(value, season) {
  const v=value && typeof value==='object'?value:{};
  const days=Object.keys(v.days||{}).reduce((out,date)=>{
    const n=v.days[date];
    if(validDay(seasonDay(date,season.start)) && Number.isSafeInteger(n) && n>0 && n<=240000) out[date]=n;
    return out;
  },{});
  const counts=Object.keys(v.counts||{}).reduce((out,date)=>{
    const n=v.counts[date];
    if(validDay(seasonDay(date,season.start)) && Number.isSafeInteger(n) && n>0 && n<=EXERCISE_LIMIT) out[date]=n;
    return out;
  },{});
  const p=v.plan;
  const timed=p && (p.start==null||Number.isFinite(p.start)) && (p.end==null||Number.isFinite(p.end));
  const plan=p && timed && SPORTS.includes(p.sport) && validDay(seasonDay(p.date,season.start)) && Number.isInteger(p.minutes) && p.minutes>=1 && p.minutes<=1440 ? {sport:p.sport,date:p.date,minutes:p.minutes} : null;
  if(plan && Number.isFinite(p.start)) plan.start=p.start;
  if(plan && Number.isFinite(p.end)) plan.end=p.end;
  return {days,counts,plan};
}
function exerciseSteps(plan) {
  const base=Math.floor(plan.minutes*50/3);
  if(!Number.isFinite(plan.start)) return base;
  if(!Number.isFinite(plan.end)) return null;
  const total=plan.minutes*60000, elapsed=Math.min(total,Math.max(0,plan.end-plan.start));
  return Math.floor(base*elapsed/total);
}
function exerciseWisdom(plan) {
  if(!plan || !Number.isFinite(plan.minutes)) return 0;
  const timed=Number.isFinite(plan.start) && Number.isFinite(plan.end);
  if(timed && plan.end-plan.start<plan.minutes*60000) return 0;
  return plan.minutes>=90?8:plan.minutes>=60?6:plan.minutes>=30?4:0;
}
function completeExercise(state, mode, date, rand=Math.random) {
  const progress=state[mode], season=mode==='demo'?DEMO:progress, exercise=progress && progress.exercise;
  if(!exercise || !exercise.plan) return state;
  const count=(exercise.counts||{})[date]||0;
  if(count>=EXERCISE_LIMIT || !validDay(seasonDay(date,season.start))) return state;
  const steps=exerciseSteps(exercise.plan);
  if(steps===null) return state;
  const days={...exercise.days};
  if(steps>0) days[date]=(days[date]||0)+steps;
  const counts={...exercise.counts,[date]:count+1};
  const next={...progress,exercise:{days,counts,plan:null}};
  next.training=training(progress.training,rewardDays(rewardDays(progress.days,days),progress.bonus),season);
  const wisdom=exerciseWisdom(exercise.plan);
  if(wisdom) next.training={...next.training,attributes:next.training.attributes.map((value,i)=>i===WISDOM?Math.min(ATTRIBUTE_CAPS[WISDOM],value+wisdom):value)};
  return grantPool({...state,[mode]:next},mode,rand).state;
}
const PHASES = ['起跑', '坡道', '冲刺'];
const TRAIN = ['爆发', '耐力', '速度'];
const ATTRIBUTES = ['耐力', '速度', '力量', '智慧', '气性', '运气'];
const WISDOM = 3;
const ATTRIBUTE_CAPS = [999,999,999,999,999,999];
const cleanAttributes = values => ATTRIBUTES.map((_,i)=>Number.isSafeInteger(values && values[i]) && values[i]>=0 ? Math.min(values[i],ATTRIBUTE_CAPS[i]) : 0);
const BASE_ATTRIBUTES = Object.freeze([66,143,164,0,6,12]);
const totalAttributes = (animal, values) => BASE_ATTRIBUTES.map((base,i)=>base+cleanAttributes(values)[i]);
// 皮肤与签到规则拆到独立模块，注入基础能力，保持核心文件只负责赛跑与存档主干。
const { SKINS, SKIN_COUNT, SKIN_BY_ID, SKIN_AD_CHANCE, skinsOf, cleanSkins, wornSkins, wornSkin, unownedSkins, grantSkin, wearSkin, skinBonus, wornBonus, totalWithSkin, trainWithSkin, CHECKIN_DAYS, CHECKIN_SNACKS, cleanCheckin, claimCheckin } =
  require('./skins')({ ZODIAC, ATTRIBUTE_CAPS, totalAttributes, cleanAttributes, SNACKS });
function dailyGoal(index) {
  return Number.isSafeInteger(index) && index>=0 ? Math.min(20000,8000+index*500) : null;
}
function training(value, days, season) {
  const v=value && typeof value==='object'?value:{};
  const claimed=Array.isArray(v.claimed)?v.claimed.filter(date=>validDay(seasonDay(date,season.start))):[];
  const unique=[...new Set(claimed)];
  const attributes=cleanAttributes(v.attributes);
  let points=Number.isSafeInteger(v.points) && v.points>=0?Math.min(v.points,100000):0;
  for(const date of Object.keys(days)) if(validDay(seasonDay(date,season.start)) && days[date]>=dailyGoal(seasonDay(date,season.start)) && !unique.includes(date)) { unique.push(date);points+=2; }
  return { attributes, points, claimed:unique };
}
function allocate(value, index) {
  if(!value || !Number.isInteger(index) || index<0 || index>=ATTRIBUTES.length || index===WISDOM || value.points<1 || value.attributes[index]>=ATTRIBUTE_CAPS[index]) return value;
  const attributes=value.attributes.slice();attributes[index]++;
  return {...value,attributes,points:value.points-1};
}
function rewardDays(days, bonus) {
  const result={...days};
  for(const date of Object.keys(bonus||{})) result[date]=Math.min(Number.MAX_SAFE_INTEGER,(days[date]||0)+bonus[date]);
  return result;
}
function cleanBonus(value, season) {
  return Object.keys(value||{}).reduce((result,date)=>{
    if(Number.isSafeInteger(value[date]) && value[date]>0 && value[date]<=10500 && value[date]%AD_STEPS===0 && validDay(seasonDay(date,season.start))) result[date]=value[date];
    return result;
  },{});
}
function cleanAdCounts(value, bonus, season) {
  return Object.keys(bonus).reduce((result,date)=>{
    const count=value && value[date];
    const minimum=bonus[date]===1000 && !value ? 1 : Math.max(1,Math.ceil((bonus[date]-500)/AD_STEPS));
    result[date]=Number.isSafeInteger(count) && count>=minimum && count<=AD_LIMIT ? count : Math.min(AD_LIMIT,minimum);
    return result;
  },{});
}
function qualityProbabilities(luck) {
  const n=Number.isFinite(luck)?Math.max(10,Math.min(60,luck)):10;
  const low=n<=30?[79,18,2.8,0.2]:[70,24,5.5,0.5];
  const high=n<=30?[70,24,5.5,0.5]:[55,32,11,2];
  const t=n<=30?(n-10)/20:(n-30)/30;
  return low.map((value,i)=>(value+(high[i]-value)*t)/100);
}
function grantPool(state, mode, rand) {
  let snackRoll=rand()*SNACK_WEIGHT_TOTAL, snackIndex=0;
  while(snackIndex<SNACKS.length-1 && snackRoll>=SNACK_WEIGHTS[snackIndex]) snackRoll-=SNACK_WEIGHTS[snackIndex++];
  const snack=SNACKS[snackIndex], probabilities=qualityProbabilities(totalAttributes(state.animal,state[mode].training.attributes)[5]);
  const roll=rand();
  let qualityIndex=0, threshold=probabilities[0];
  while(qualityIndex<QUALITIES.length-1 && roll>=threshold) threshold+=probabilities[++qualityIndex];
  const quality=QUALITIES[qualityIndex], animal=ZODIAC[Math.floor(rand()*ZODIAC.length)];
  const qualities={...state.qualities};
  if(QUALITIES.indexOf(quality)>QUALITIES.indexOf(qualities[animal]||'普通')) qualities[animal]=quality;
  const pool=learnableSkills(state.animal);
  const skill=pool[Math.min(pool.length-1,Math.floor(rand()*pool.length))];
  const skills=cleanSkills([...(state.skills||[]),skill]);
  return {state:{...state,qualities,skills,snacks:{...state.snacks,[snack]:Math.min(1000000,state.snacks[snack]+1)}},snack,quality,animal,skill};
}
function adReward(state, mode, date, rand=Math.random) {
  const progress=state[mode], season=mode==='demo'?DEMO:progress;
  if(!['demo','real'].includes(mode) || !progress || !validDay(seasonDay(date,season.start)) || (progress.adCounts[date]||0)>=AD_LIMIT) return {state};
  const bonus={...progress.bonus,[date]:(progress.bonus[date]||0)+AD_STEPS};
  const adCounts={...progress.adCounts,[date]:(progress.adCounts[date]||0)+1};
  const next={...state,[mode]:{...progress,bonus,adCounts,training:training(progress.training,rewardDays(rewardDays(progress.days,progress.exercise.days),bonus),season)}};
  const result=grantPool(next,mode,rand);
  const pool=unownedSkins(result.state,result.state.animal);
  const roll=pool.length?Number(rand()):1;
  if(!pool.length || !Number.isFinite(roll) || roll>=SKIN_AD_CHANCE) return result;
  const skin=pool[Math.min(pool.length-1,Math.floor(roll*pool.length))];
  return {...result,state:grantSkin(result.state,skin),skin};
}
const SEED = 20261209;
const FIELDS = [4,8,12];
const START_WINDOW = 2900;
// Fractions of sprint time and distance at each pace change; end points lock the original result.
const SPRINT_TIME = [0,.24,.58,.82,1];
const SPRINT_DIST = [0,.185,.475,.735,1];
function sprintPace(t) {
  const clock=Math.max(0,Math.min(1,t));
  let leg=0;
  while(leg<SPRINT_TIME.length-2 && clock>=SPRINT_TIME[leg+1])leg++;
  const rate=(SPRINT_DIST[leg+1]-SPRINT_DIST[leg])/(SPRINT_TIME[leg+1]-SPRINT_TIME[leg]);
  return { leg, rate, distance:SPRINT_DIST[leg]+(clock-SPRINT_TIME[leg])*rate };
}
const fieldSize = size => FIELDS.includes(size) ? size : 4;

function dateMs(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN;
  const ms = Date.parse(date + 'T00:00:00.000Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? ms : NaN;
}
function bjDay(ms) { return new Date(ms + BEIJING).toISOString().slice(0, 10); }
function dayPlus(date, n) { return new Date(dateMs(date) + n * DAY).toISOString().slice(0, 10); }
function seasonDay(date, start) { return (dateMs(date) - dateMs(start)) / DAY; }
function validDay(i) { return Number.isInteger(i) && i >= 0 && i < SEASON_DAYS; }
function zodiacByBirth(birth) {
  if (!Number.isFinite(dateMs(birth))) return null;
  const year = Number(birth.slice(0, 4));
  const cutoff = dates[year - firstYear];
  if (!cutoff) return null;
  const mmdd = Number(birth.slice(5, 7)) * 100 + Number(birth.slice(8, 10));
  return ZODIAC[((year - Number(mmdd < cutoff) - 4) % 12 + 12) % 12];
}
// A month only needs clarification if there are possible past dates on both sides of Lunar New Year.
function birthMonth(year, month, today, side) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month<1 || month>12) return { status: 'pending' };
  const ym=`${year}-${String(month).padStart(2,'0')}`;
  if (ym>today.slice(0,7)) return { status: 'future' };
  if (year<firstYear || year>lastYear) return { status: 'unsupported' };
  const cutoff=dates[year-firstYear], cutoffMonth=Math.floor(cutoff/100);
  const first=ym+'-01', boundary=ym+'-'+String(cutoff%100).padStart(2,'0');
  if (month!==cutoffMonth || cutoff%100===1) return { status:'ok', animal:zodiacByBirth(first) };
  if (boundary>today) return side==='after'?{ status:'future' }:{ status:'ok', animal:zodiacByBirth(first) };
  if (side!=='before' && side!=='after') return { status:'boundary', day:cutoff%100 };
  return { status:'ok', animal:zodiacByBirth(side==='before'?first:boundary) };
}
function qi(steps) { return Math.floor(Math.min(3000, steps) / 30); }
function stage(total) { return total >= 300 ? 2 : total >= 100 ? 1 : 0; }
function mergeSync(days, season, sync) {
  if (!season || !sync || sync.seasonId !== season.id || !validDay(seasonDay(sync.date, season.start)) || !Number.isSafeInteger(sync.steps) || sync.steps < 0) return days;
  const previous = days[sync.date];
  if (previous !== undefined && previous >= sync.steps) return days;
  return Object.assign({}, days, { [sync.date]: sync.steps });
}
function totals(days, season) {
  if (!season || !Number.isFinite(dateMs(season.start))) return null;
  const daily = Array.from({ length: SEASON_DAYS }, (_, i) => qi(days[dayPlus(season.start, i)] || 0));
  const total = daily.reduce((a, b) => a + b, 0);
  return { daily, total, stage: stage(total) };
}
function normalizeState(value) {
  const s = value && value.version === 1 ? value : {};
  const cleanDays = (days, season) => Object.keys(days || {}).reduce((acc, date) => mergeSync(acc, season, { seasonId: season.id, date, steps: days[date] }), {});
  const real = s.real && typeof s.real.id === 'string' && Number.isFinite(dateMs(s.real.start)) && typeof s.real.account === 'string'
    ? { id: s.real.id, start: s.real.start, account: s.real.account, days: cleanDays(s.real.days, s.real) } : null;
  if(real) { real.bonus=cleanBonus(s.real.bonus,real);real.adCounts=cleanAdCounts(s.real.adCounts,real.bonus,real);real.exercise=exerciseData(s.real.exercise,real);real.training=training(s.real.training,rewardDays(rewardDays(real.days,real.exercise.days),real.bonus),real); }
  const d = s.demo || {};
  const demoDays=cleanDays(d.days, DEMO);
  const demoBonus=cleanBonus(d.bonus,DEMO);
  const demoExercise=exerciseData(d.exercise,DEMO);
  const cleanChoice = x => [0, 1, 2].includes(x) ? x : 0;
  const replay = x => x && (x.version === 1 || x.version === 2) ? Object.assign({}, x, { color: normalizeColor(x.color) }) : null;
  const qualities=ZODIAC.reduce((result,animal)=>{
    if(QUALITIES.includes(s.qualities && s.qualities[animal])) result[animal]=s.qualities[animal];
    return result;
  },{});
  const snacks=Object.fromEntries(SNACKS.map(name=>[name,snackCount(s.snacks && s.snacks[name])]));
  const fed=Object.fromEntries(ZODIAC.map(animal=>[animal,snackCount(s.fed && s.fed[animal])]));
  const animal=ZODIAC.includes(s.animal) ? s.animal : '龙';
  const lineage=Array.isArray(s.lineage)?s.lineage.filter(a=>ZODIAC.includes(a)).slice(-100):s.version===1 && s.adopted!==false?[animal]:[];
  const skins=cleanSkins(s.skins), worn=wornSkins(s.worn,skins);
  return { version: 1, name: playerName(s.name)||animal, animal, color: normalizeColor(s.color), qualities, snacks, fed, lineage, skills:cleanSkills(s.skills), skins, worn, checkin:cleanCheckin(s.checkin), adopted: s.version===1 && s.adopted!==false,
    demo: { today: validDay(d.today) ? d.today : 0, days: demoDays, bonus:demoBonus, adCounts:cleanAdCounts(d.adCounts,demoBonus,DEMO), exercise:demoExercise, training:training(d.training,rewardDays(rewardDays(demoDays,demoExercise.days),demoBonus),DEMO) }, real,
    mode: real && s.mode === 'real' ? 'real' : 'demo',
    replay: { demo: replay(s.replay && s.replay.demo), real: replay(s.replay && s.replay.real) },
    train: cleanChoice(s.train), timing: cleanChoice(s.timing), field: fieldSize(s.field) };
}
function applyRealSync(state, payload) {
  if (!payload || payload.source !== 'wechat' || !/^[A-Za-z0-9_-]{1,64}$/.test(payload.seasonId || '') ||
      !/^[a-f0-9]{64}$/.test(payload.account || '') || !validDay(seasonDay(payload.date, payload.start)) ||
      !Number.isSafeInteger(payload.steps) || payload.steps < 0) return state;
  const same = state.real && state.real.id === payload.seasonId && state.real.start === payload.start && state.real.account === payload.account;
  const next = same ? state.real : { id: payload.seasonId, start: payload.start, account: payload.account, days: {}, bonus:{}, adCounts:{} };
  const days = mergeSync(next.days, next, payload);
  return Object.assign({}, state, {
    mode: 'real', real: Object.assign({}, next, { days, exercise:next.exercise||exerciseData(null,next), training:training(next.training,rewardDays(rewardDays(days,(next.exercise||{}).days),next.bonus),next) }),
    replay: state.replay
  });
}
function snapshot({ animal, mode, total, train, timing, color, field, attributes, laneSeed }) {
  const snap={ version: 1, seed: SEED, animal, mode, total, train, timing, color: normalizeColor(color) };
  if(attributes!==undefined) snap.attributes=cleanAttributes(attributes);
  // A missing field denotes the original fixed cast, including existing replays.
  if (field!==undefined) { snap.field=fieldSize(field);snap.sprint=1; }
  if(laneSeed!==undefined && Number.isFinite(Number(laneSeed))) snap.laneSeed=Number(laneSeed)>>>0;
  return snap;
}
function standardSnapshot(data) {
  const snap={...snapshot({...data,field:12}),version:2,course:motion.COURSE,noQi:true};
  if(data.skills!==undefined) snap.skillBonus=skillBonus(data.animal,data.skills);
  return snap;
}
function random(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}
function race(snap) {
  const rand = random(snap.seed);
  const evolution = snap.noQi === true ? 0 : stage(snap.total);
  const legacy = [
    { id: 'you', name: '你 · ' + snap.animal, animal: snap.animal, stage: evolution, coat: normalizeColor(snap.color), color: '#ffda91' },
    { id: 'wind', name: '追风', animal: '马', stage: 0, color: '#91e4d3' },
    { id: 'ridge', name: '逐岭', animal: '虎', stage: 0, color: '#ff8175' },
    { id: 'moon', name: '绕月', animal: '兔', stage: 0, color: '#bcacff' }
  ];
  const preferred=legacy.slice(1).filter(r=>r.animal!==snap.animal);
  const fill=ZODIAC.filter(a=>a!==snap.animal && !preferred.some(o=>o.animal===a)).map(a=>({id:'zodiac-'+ZODIAC.indexOf(a),name:'生肖 · '+a,animal:a,stage:0}));
  const runners=snap.field===undefined?legacy:[legacy[0],...preferred.concat(fill).slice(0,fieldSize(snap.field)-1)];
  runners.forEach((r, i) => {
    if (snap.sprint===1) r.sprint=1;
    if (motion.modern(snap.course)) r.course=snap.course;
    r.splits = PHASES.map((_, leg) => {
      const base = [3050, 3800, 3240][leg] + Math.floor(rand() * 770);
      if (i) return base - ((i-1)%3 === leg ? 370 : 0) - 70;
      const modernTraining=Array.isArray(snap.attributes);
      const prepared = !modernTraining && snap.train === leg;
      const unleashed = snap.timing === leg;
      const training = prepared ? [275, 330, 235][leg] : 0;
      const move = unleashed ? [270, 300, 340][leg] + evolution * 100 : 0;
      const combination = prepared && unleashed ? 160 : 0;
      const a=modernTraining?cleanAttributes(snap.attributes):[0,0,0,0,0];
      const attributeBonus=snap.version===2?0:modernTraining?Math.min(900,Math.round(a[0]*[8,18,12][leg]+a[1]*[12,12,22][leg]+a[2]*[18,18,8][leg]+a[3]*[10,14,10][leg]+a[4]*12)):0;
      return base - training - move - combination - evolution * 55 - attributeBonus;
    });
    if (r.course===motion.COURSE) r.splits=motion.obstacleSplits(r.splits);
    r.ms = r.splits.reduce((a, b) => a + b, 0);
  });
  let attacks;
  if(snap.version===2) {
    const rolls=random((snap.seed ^ 0x9e3779b9)>>>0);
    runners.forEach((runner,i)=>{
      const a=totalAttributes(runner.animal,i===0?snap.attributes:[]);
      const dodge=Math.min(.6,a[3]*.009);
      runner.splits=runner.splits.map((value,leg)=>{
        const stride=a[1]*2.4+a[2]*1.9;
        const stamina=a[0]*[.6,2.2,3.8][leg];
        const temper=a[4];
        const obstacle=Math.round([230,405,230][leg]*dodge);
        const cut=Math.round(Math.min(3500,stride+stamina+temper))+obstacle;
        const raw=i===0 && Array.isArray(snap.skillBonus) && Number.isFinite(snap.skillBonus[leg])?Math.max(0,snap.skillBonus[leg]):0;
        const releases=1+Math.floor(value/skillInterval(a[WISDOM])), baseReleases=1+Math.floor(value/skillInterval(0));
        const skill=raw>0?Math.min(SKILL_CAP,Math.round(raw*releases/baseReleases)):0;
        return Math.max(4000,value-cut-skill);
      });
      runner.baseSplits=runner.splits.slice();
      runner.hits=[];
      runner.ms=runner.splits.reduce((sum,n)=>sum+n,0);
    });
    attacks=[];
    const cooldown=new Map();
    for(let at=8000;at<Math.max(...runners.map(r=>r.ms));at+=8000) {
      for(const attacker of runners) {
        const temper=totalAttributes(attacker.animal,attacker.id==='you'?snap.attributes:[])[4];
        const roll=rolls();
        if(position(attacker,at,true).phase===3 || at<(cooldown.get(attacker.id)||0) || roll>=Math.min(.35,.05+temper*.005))continue;
        const here=position(attacker,at,true).progress;
        const targets=runners.filter(r=>r!==attacker && r.ms-at>1200 && at>=(cooldown.get(r.id)||0))
          .map(r=>({runner:r,gap:Math.abs(position(r,at,true).progress-here)}))
          .sort((a,b)=>a.gap-b.gap || (a.runner.id<b.runner.id?-1:1));
        if(!targets.length)continue;
        const target=targets[0].runner, delay=600;
        const leg=position(target,at,true).phase;
        target.hits.push({at,delay});target.splits[leg]+=delay;target.ms+=delay;
        cooldown.set(attacker.id,at+16000);cooldown.set(target.id,at+16000);
        attacks.push({at,attacker:attacker.id,target:target.id,delay});
      }
    }
  }
  if(snap.field!==undefined) {
    const laneOrder=Array.from({length:runners.length},(_,i)=>i+1);
    const pick=random((snap.laneSeed!==undefined?snap.laneSeed>>>0:(snap.seed^0x5bf03635))>>>0);
    for(let i=laneOrder.length-1;i>0;i--){const j=Math.floor(pick()*(i+1));const t=laneOrder[i];laneOrder[i]=laneOrder[j];laneOrder[j]=t;}
    runners.forEach((r,i)=>{r.lane=laneOrder[i];});
  }
  const ranks = runners.slice().sort((a, b) => a.ms - b.ms || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { version: snap.version===2?2:1, snapshot: snap, runners, ranks, duration: ranks[ranks.length - 1].ms, ...(attacks?{attacks}:{}) };
}
function position(runner, elapsed, original=false) {
  if (motion.modern(runner.course)) return motion.position(runner,elapsed,original);
  let left = Math.max(0, elapsed);
  for (let p = 0; p < PHASES.length; p++) {
    if (left < runner.splits[p]) {
      const fraction=left/runner.splits[p];
      if(p===2 && runner.sprint===1) {
        const pace=sprintPace(fraction);
        return {phase:p,progress:(p+pace.distance)/3,used:left,pace};
      }
      return {phase:p,progress:(p+fraction)/3,used:left};
    }
    left -= runner.splits[p];
  }
  return { phase: 3, progress: 1, used: left };
}
function liveStandings(result,elapsed) {
  const order=result.runners.map((runner,i)=>({runner,number:runner.lane??i+1,...position(runner,elapsed)}));
  order.sort((a,b)=>b.progress-a.progress ||
    (a.phase===3&&b.phase===3?a.runner.ms-b.runner.ms:0) || (a.runner.id<b.runner.id?-1:1));
  return order;
}
// Compute only genuine behind -> ahead crossings, from the same deterministic motion used by live rankings.
// Precomputing at start makes a replay/cinematic cue independent of frame rate or skipped frames.
function overtakeCues(result) {
  if(result.version===2)return [];
  const [player,...opponents]=result.runners, races=[];
  for (const rival of opponents) {
    const end=Math.min(player.ms,rival.ms), gap=t=>position(player,t).progress-position(rival,t).progress;
    const checkpoints=r=>{
      const start=r.splits[0]+r.splits[1];
      return [r.splits[0],start,...(r.sprint===1?SPRINT_TIME.slice(1,-1).map(t=>start+t*r.splits[2]):[])];
    };
    if (motion.modern(player.course)) {
      for(const t of motion.passes(player,rival,end))races.push({at:Math.floor(t)+1,rival:rival.id,animal:rival.animal});
      continue;
    }
    // Legacy distance is piecewise-linear. Its crossings must fall between these split boundaries.
    const knots=[0,...new Set(checkpoints(player).concat(checkpoints(rival)).filter(t=>t>0&&t<end).sort((a,b)=>a-b)),end];
    let behind=false;
    for(let i=1;i<knots.length;i++) {
      const a=knots[i-1],b=knots[i], before=gap(a), after=gap(b);
      if(before< -1e-9)behind=true;
      if(behind && after>1e-9) {
        const cross=before<0?a+(b-a)*(-before)/(after-before):a;
        races.push({at:Math.floor(cross)+1,rival:rival.id,animal:rival.animal});behind=false;
      }
    }
  }
  const cues=[];
  for(const e of races.sort((a,b)=>a.at-b.at)) {
    if(e.at<520 || e.at>player.ms-480)continue; // Reserve launch and finish for their own camera.
    const prev=cues[cues.length-1];
    if(!prev || e.at-prev.at>=1450)cues.push({...e,count:1});
    else if(e.at-prev.at<=225)prev.count++;
  }
  return cues;
}
module.exports = { ZODIAC, EXTRA_SKILLS, SKILL_CATALOG, SKILL_LIMIT, SKILL_CAP, learnableSkills, fixedSkills, skillBonus, skillInterval, exerciseWisdom, WISDOM, ATTRIBUTE_CAPS, recordAdoption, SNACKS, SPORTS, AD_LIMIT, AD_STEPS, EXERCISE_LIMIT, qualityProbabilities, completeExercise, feedSnack, adReward, SKINS, SKIN_COUNT, SKIN_BY_ID, SKIN_AD_CHANCE, skinsOf, cleanSkins, wornSkin, unownedSkins, grantSkin, wearSkin, skinBonus, wornBonus, totalWithSkin, trainWithSkin, CHECKIN_DAYS, CHECKIN_SNACKS, claimCheckin, rewardDays, dailyGoal, FIELDS, START_WINDOW, fieldSize, COLOR_IDS, normalizeColor, playerName, firstYear, lastYear, birthMonth, DAY, BEIJING, SEASON_DAYS, DEMO, PHASES, TRAIN, ATTRIBUTES, BASE_ATTRIBUTES, totalAttributes, training, allocate, dateMs, bjDay, dayPlus, seasonDay, validDay, zodiacByBirth, qi, stage, mergeSync, totals, normalizeState, applyRealSync, snapshot, standardSnapshot, race, position, sprintPace, liveStandings, overtakeCues };
