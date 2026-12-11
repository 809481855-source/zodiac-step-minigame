// 训练、赛事奖励与运动打卡：把“步数怎么变成奖励”的规则集中在这里。
const D = require('./core-data');
const T = require('./core-time');
const { SNACKS, SNACK_WEIGHTS, SNACK_WEIGHT_TOTAL, QUALITIES, ZODIAC, ATTRIBUTES, ATTRIBUTE_CAPS, WISDOM, totalAttributes, cleanAttributes, cleanSkills, learnableSkills, unownedSkins, grantSkin, SKIN_AD_CHANCE } = D;
const { DEMO, validDay, seasonDay } = T;
const AD_LIMIT = 20;
const AD_STEPS = 500;
const EXERCISE_LIMIT = 10;
const PHOTO_LIMIT = 60;
const SPORTS = ['篮球','羽毛球','足球','乒乓球','游泳','跑步','快走','骑行','跳绳','瑜伽','健身操','力量训练','爬山','网球','排球','舞蹈','滑冰','徒步'];
// 运动日记：每条打卡记录保留运动、时间、地点、一张缩略图与玩家写的心得。
// 缩略图存 dataURL 会占本地存储，所以条数、单图与总量都有硬上限，超限先丢最旧的图、保留文字。
const DIARY_LIMIT = 30;
const DIARY_NOTE = 200;
const DIARY_PLACE = 40;
const DIARY_PHOTO = 120000;
const DIARY_BUDGET = 900000;
function cleanDiaries(value) {
  if(!Array.isArray(value)) return [];
  const list=value.filter(item=>item && typeof item==='object' &&
    typeof item.id==='string' && /^[a-f0-9]{16}$/.test(item.id) &&
    Number.isFinite(item.at) && typeof item.date==='string' &&
    SPORTS.includes(item.sport) && Number.isInteger(item.minutes) && item.minutes>=1 && item.minutes<=1440
  ).map(item=>({
    id:item.id, at:item.at, date:item.date, sport:item.sport, minutes:item.minutes,
    place:typeof item.place==='string'?item.place.slice(0,DIARY_PLACE):'',
    photo:typeof item.photo==='string' && item.photo.length<=DIARY_PHOTO && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(item.photo)?item.photo:'',
    note:typeof item.note==='string'?item.note.slice(0,DIARY_NOTE):''
  })).slice(-DIARY_LIMIT);
  let total=list.reduce((sum,item)=>sum+(item.photo?item.photo.length:0),0);
  for(let i=0;i<list.length && total>DIARY_BUDGET;i++) if(list[i].photo) {total-=list[i].photo.length;list[i]={...list[i],photo:''};}
  return list;
}
function addDiary(state, mode, entry) {
  const progress=state && state[mode];
  if(!progress || !entry) return state;
  return {...state,[mode]:{...progress,diaries:cleanDiaries([...(progress.diaries||[]),entry])}};
}
// 照片指纹只保留最近 60 条，用来挡住同一张照片反复打卡。
function cleanPhotos(value) {
  if(!Array.isArray(value)) return [];
  const hashes=value.filter(hash=>typeof hash==='string' && /^[a-f0-9]{16}$/.test(hash));
  return [...new Set(hashes)].slice(-PHOTO_LIMIT);
}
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
  return {days,counts,plan,photos:cleanPhotos(v.photos)};
}
// 结算只依赖手机墙钟：到点就把 end 补成 start+分钟数，因此退出游戏、切后台都不会少算。
function settleExercise(progress, now) {
  const plan=progress && progress.exercise && progress.exercise.plan;
  if(!plan || !Number.isInteger(plan.minutes)) return progress;
  const time=Number.isFinite(now)?now:Date.now();
  const start=Number.isFinite(plan.start)?plan.start:time;
  const due=start+plan.minutes*60000;
  const end=Number.isFinite(plan.end)?plan.end:time>=due?due:plan.end;
  if(start===plan.start && end===plan.end) return progress;
  return {...progress,exercise:{...progress.exercise,plan:{...plan,start,end}}};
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
function completeExercise(state, mode, date, rand=Math.random, photoHash) {
  const progress=state[mode], season=mode==='demo'?DEMO:progress, exercise=progress && progress.exercise;
  if(!exercise || !exercise.plan) return state;
  const count=(exercise.counts||{})[date]||0;
  if(count>=EXERCISE_LIMIT || !validDay(seasonDay(date,season.start))) return state;
  const steps=exerciseSteps(exercise.plan);
  if(steps===null) return state;
  const days={...exercise.days};
  if(steps>0) days[date]=(days[date]||0)+steps;
  const counts={...exercise.counts,[date]:count+1};
  const photos=cleanPhotos([...(exercise.photos||[]),...(typeof photoHash==='string'?[photoHash]:[])]);
  const next={...progress,exercise:{days,counts,plan:null,photos}};
  next.training=training(progress.training,rewardDays(rewardDays(progress.days,days),progress.bonus),season);
  const wisdom=exerciseWisdom(exercise.plan);
  if(wisdom) next.training={...next.training,attributes:next.training.attributes.map((value,i)=>i===WISDOM?Math.min(ATTRIBUTE_CAPS[WISDOM],value+wisdom):value)};
  return grantPool({...state,[mode]:next},mode,rand).state;
}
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

module.exports = { SPORTS, AD_LIMIT, AD_STEPS, EXERCISE_LIMIT, DIARY_LIMIT, DIARY_NOTE, exerciseData, cleanDiaries, addDiary, exerciseSteps, exerciseWisdom, settleExercise, completeExercise,
  qualityProbabilities, grantPool, adReward, rewardDays, cleanBonus, cleanAdCounts, dailyGoal, training, allocate };
