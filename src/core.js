// 核心门面：对外暴露统一的 C.* 接口，内部分为数据、日期、奖励、赛跑、存档五个模块。
// 保持 `require('./core')` 的导出形状不变，调用方无需感知拆分。
const data = require('./core-data');
const time = require('./core-time');
const progress = require('./core-progress');
const race = require('./core-race');
const state = require('./core-state');

module.exports = {
  // 静态数据与派生
  ZODIAC: data.ZODIAC, EXTRA_SKILLS: data.EXTRA_SKILLS, SKILL_CATALOG: data.SKILL_CATALOG, SKILL_LIMIT: data.SKILL_LIMIT, SKILL_CAP: data.SKILL_CAP,
  learnableSkills: data.learnableSkills, fixedSkills: data.fixedSkills, skillBonus: data.skillBonus, skillInterval: data.skillInterval, recordAdoption: data.recordAdoption,
  SNACKS: data.SNACKS, feedSnack: data.feedSnack, QUALITIES: data.QUALITIES,
  COLOR_IDS: data.COLOR_IDS, normalizeColor: data.normalizeColor, playerName: data.playerName,
  PHASES: data.PHASES, TRAIN: data.TRAIN, ATTRIBUTES: data.ATTRIBUTES, WISDOM: data.WISDOM, ATTRIBUTE_CAPS: data.ATTRIBUTE_CAPS,
  BASE_ATTRIBUTES: data.BASE_ATTRIBUTES, totalAttributes: data.totalAttributes,
  // 皮肤与签到
  SKINS: data.SKINS, SKIN_COUNT: data.SKIN_COUNT, SKIN_BY_ID: data.SKIN_BY_ID, SKIN_AD_CHANCE: data.SKIN_AD_CHANCE,
  skinsOf: data.skinsOf, cleanSkins: data.cleanSkins, wornSkin: data.wornSkin, unownedSkins: data.unownedSkins, grantSkin: data.grantSkin, wearSkin: data.wearSkin,
  skinBonus: data.skinBonus, wornBonus: data.wornBonus, totalWithSkin: data.totalWithSkin, trainWithSkin: data.trainWithSkin,
  CHECKIN_DAYS: data.CHECKIN_DAYS, CHECKIN_SNACKS: data.CHECKIN_SNACKS, claimCheckin: data.claimCheckin,
  // 日期与赛季
  firstYear: time.firstYear, lastYear: time.lastYear, DAY: time.DAY, BEIJING: time.BEIJING, SEASON_DAYS: time.SEASON_DAYS, DEMO: time.DEMO,
  dateMs: time.dateMs, bjDay: time.bjDay, dayPlus: time.dayPlus, seasonDay: time.seasonDay, validDay: time.validDay,
  zodiacByBirth: time.zodiacByBirth, birthMonth: time.birthMonth, qi: time.qi, stage: time.stage,
  // 训练、奖励与运动
  SPORTS: progress.SPORTS, AD_LIMIT: progress.AD_LIMIT, AD_STEPS: progress.AD_STEPS, EXERCISE_LIMIT: progress.EXERCISE_LIMIT,
  DIARY_LIMIT: progress.DIARY_LIMIT, DIARY_NOTE: progress.DIARY_NOTE, addDiary: progress.addDiary, cleanDiaries: progress.cleanDiaries,
  exerciseWisdom: progress.exerciseWisdom, settleExercise: progress.settleExercise, qualityProbabilities: progress.qualityProbabilities, completeExercise: progress.completeExercise, adReward: progress.adReward,
  rewardDays: progress.rewardDays, dailyGoal: progress.dailyGoal, training: progress.training, allocate: progress.allocate,
  // 赛跑
  FIELDS: race.FIELDS, START_WINDOW: race.START_WINDOW, fieldSize: race.fieldSize, sprintPace: race.sprintPace,
  snapshot: race.snapshot, standardSnapshot: race.standardSnapshot, race: race.race, position: race.position,
  liveStandings: race.liveStandings, overtakeCues: race.overtakeCues,
  // 存档
  mergeSync: state.mergeSync, totals: state.totals, normalizeState: state.normalizeState, applyRealSync: state.applyRealSync
};
