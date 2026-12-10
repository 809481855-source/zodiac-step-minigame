// 静态数据与派生计算：生肖、技能、属性、点心、皮肤目录。
// 只依赖自身，不做存档读写，被 core 其余模块复用。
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

module.exports = { ZODIAC, SKILL_NAMES, EXTRA_SKILLS, SKILL_CATALOG, SKILL_LIMIT, SKILL_CAP, fixedSkills, learnableSkills, cleanSkills, skillBonus, skillInterval, recordAdoption,
  COLOR_IDS, normalizeColor, playerName, QUALITIES, SNACKS, SNACK_WEIGHTS, SNACK_WEIGHT_TOTAL, snackCount, feedSnack,
  PHASES, TRAIN, ATTRIBUTES, WISDOM, ATTRIBUTE_CAPS, BASE_ATTRIBUTES, cleanAttributes, totalAttributes,
  SKINS, SKIN_COUNT, SKIN_BY_ID, SKIN_AD_CHANCE, skinsOf, cleanSkins, wornSkins, wornSkin, unownedSkins, grantSkin, wearSkin, skinBonus, wornBonus, totalWithSkin, trainWithSkin, CHECKIN_DAYS, CHECKIN_SNACKS, cleanCheckin, claimCheckin };
