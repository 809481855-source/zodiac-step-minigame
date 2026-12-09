// 生肖皮肤与七日签到：独立于核心玩法数据，由 core 注入基础能力，避免循环依赖。
module.exports = function createSkins({ ZODIAC, ATTRIBUTE_CAPS, totalAttributes, cleanAttributes, SNACKS }) {
  // 生肖皮肤：每个生肖 12 款稀有外观。现阶段以配色代图，后续替换为独立设计立绘。
  // bonus 按 [耐力,速度,力量,智慧,气性,运气] 加成，智慧仍只由运动计划产出，皮肤不加智慧。
  const SKIN_THEMES = [
    { name:'赤焰', tint:'#e2704f', bonus:[0,0,30,0,12,0] },
    { name:'玄冰', tint:'#8fc3da', bonus:[30,6,0,0,0,6] },
    { name:'青雷', tint:'#7f9fd8', bonus:[0,30,6,0,6,0] },
    { name:'竹影', tint:'#8cb98a', bonus:[18,18,0,0,0,6] },
    { name:'月华', tint:'#c3b4dd', bonus:[0,18,0,0,0,24] },
    { name:'流沙', tint:'#d9bd86', bonus:[18,0,18,0,6,0] },
    { name:'锦鲤', tint:'#e39aae', bonus:[0,12,0,0,0,30] },
    { name:'星轨', tint:'#8f8fc7', bonus:[0,12,0,0,24,6] },
    { name:'森语', tint:'#6f9f8d', bonus:[24,0,18,0,0,0] },
    { name:'赤金', tint:'#dda94f', bonus:[0,18,18,0,0,6] },
    { name:'霜羽', tint:'#b9cbd6', bonus:[18,24,0,0,0,0] },
    { name:'墨玉', tint:'#6f7b84', bonus:[0,0,12,0,30,0] }
  ];
  const SKIN_COUNT = SKIN_THEMES.length;
  const SKINS = ZODIAC.flatMap(animal=>SKIN_THEMES.map((theme,index)=>({ id:`${animal}-${index+1}`, animal, index, name:`${animal}·${theme.name}`, tint:theme.tint, bonus:theme.bonus.slice(), rarity:'稀有' })));
  const SKIN_BY_ID = new Map(SKINS.map(skin=>[skin.id,skin]));
  const SKIN_AD_CHANCE = 0.2;
  const skinsOf = animal => ZODIAC.includes(animal)?SKINS.filter(skin=>skin.animal===animal):[];
  const cleanSkins = value => Array.isArray(value)?[...new Set(value.filter(id=>SKIN_BY_ID.has(id)))].slice(0,SKINS.length):[];
  const wornSkins = (value, owned) => Object.keys(value||{}).reduce((result,animal)=>{
    const id=value[animal], skin=SKIN_BY_ID.get(id);
    if(skin && skin.animal===animal && owned.includes(id)) result[animal]=id;
    return result;
  },{});
  const wornSkin = state => SKIN_BY_ID.get((state.worn||{})[state.animal]) || null;
  const unownedSkins = (state,animal) => skinsOf(animal).filter(skin=>!(state.skins||[]).includes(skin.id)).map(skin=>skin.id);
  function grantSkin(state,id) {
    if(!SKIN_BY_ID.has(id) || (state.skins||[]).includes(id)) return state;
    return {...state,skins:[...(state.skins||[]),id]};
  }
  function wearSkin(state,id) {
    const skin=SKIN_BY_ID.get(id);
    if(!skin || skin.animal!==state.animal || !(state.skins||[]).includes(id)) return state;
    return {...state,worn:{...(state.worn||{}),[state.animal]:id}};
  }
  const skinBonus = skin => skin && Array.isArray(skin.bonus) ? skin.bonus.slice() : [0,0,0,0,0,0];
  const wornBonus = state => skinBonus(wornSkin(state));
  const withSkin = (values,bonus) => values.map((value,i)=>Math.min(ATTRIBUTE_CAPS[i],Math.max(0,value+bonus[i])));
  const totalWithSkin = (state,training) => withSkin(totalAttributes(state.animal,training),wornBonus(state));
  const trainWithSkin = (state,attributes) => withSkin(cleanAttributes(attributes),wornBonus(state));
  const CHECKIN_DAYS = 7;
  const CHECKIN_SNACKS = [0,1,1,2,2,3];
  const cleanCheckin = value => ({
    index: value && Number.isSafeInteger(value.index) ? Math.max(0,Math.min(CHECKIN_DAYS-1,value.index)) : 0,
    last: value && typeof value.last==='string' ? value.last.slice(0,10) : ''
  });
  const addSnack = (snacks,name,count=1) => ({...snacks,[name]:Math.min(1000000,(snacks[name]||0)+count)});
  // 七日签到：第 1–6 天给点心，第 7 天必得当前生肖一款未拥有的稀有皮肤。
  function claimCheckin(state,date,rand=Math.random) {
    const checkin=cleanCheckin(state.checkin);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'') || checkin.last===date) return {state,day:checkin.index+1,claimed:false};
    const day=checkin.index+1, index=(checkin.index+1)%CHECKIN_DAYS, next={...state,checkin:{index,last:date}};
    if(day<CHECKIN_DAYS) {
      const snack=SNACKS[CHECKIN_SNACKS[day-1]];
      return {state:{...next,snacks:addSnack(next.snacks,snack)},day,claimed:true,snack};
    }
    const pool=unownedSkins(next,next.animal);
    if(!pool.length) return {state:{...next,snacks:addSnack(next.snacks,SNACKS[0],5)},day,claimed:true,snack:SNACKS[0],full:true};
    const roll=Number(rand());
    const skin=pool[Number.isFinite(roll)?Math.min(pool.length-1,Math.floor(roll*pool.length)):0];
    return {state:grantSkin(next,skin),day,claimed:true,skin};
  }
  return { SKIN_THEMES, SKINS, SKIN_COUNT, SKIN_BY_ID, SKIN_AD_CHANCE, skinsOf, cleanSkins, wornSkins, wornSkin, unownedSkins, grantSkin, wearSkin, skinBonus, wornBonus, totalWithSkin, trainWithSkin, CHECKIN_DAYS, CHECKIN_SNACKS, cleanCheckin, addSnack, claimCheckin };
};
