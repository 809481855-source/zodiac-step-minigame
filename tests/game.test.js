const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core');
const { mount } = require('../src/ui');
const { syncWeRun } = require('../src/werun');
const { sync, createServer } = require('../server/werun');
const { createCipheriv } = require('node:crypto');
const season = { id: 'winter', start: '2026-12-09' };
const put = (days, date, steps, seasonId=season.id) => C.mergeSync(days,season,{seasonId,date,steps});
const realSave = (steps=0, extra={}) => C.applyRealSync(C.normalizeState({version:1,...extra}),{source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps});
test('Unconfigured season remains empty and local practice replay survives real sync', () => {
  assert.equal(C.totals({},null),null);
  assert.deepEqual(C.mergeSync({},null,{seasonId:'x',date:'2026-12-09',steps:1}),{});
  const s=session({raw:{version:1},now:Date.parse('2026-12-09T10:00:00Z')});
  assert.ok(s.has('赛季未配置'));
  s.click('运动定制计划');
  assert.ok(s.labels.some(x=>x.text.includes('赛季未配置')));
  s.click('×');s.click('赛事');s.click('开始');s.click('锁定快照 · 开始比赛');s.click('跳过 ›');
  const saved=s.saved(), snap=saved.replay.real;
  assert.equal(saved.real,null);assert.ok(snap);
  const reopened=session({raw:JSON.parse(JSON.stringify(saved))});
  reopened.click('战报');assert.ok(reopened.has('复看整场比赛'));
  const synced=C.applyRealSync(C.normalizeState(saved),{source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps:0});
  assert.deepEqual(synced.replay.real,snap);
});
test('Race names hang above each runner head, own name in orange', () => {
  const s=session({raw:{version:1,animal:'龙',name:'星河'}});
  s.click('赛事');s.click('开始');s.click('锁定快照 · 开始比赛');s.advance(400);
  const own=s.labels.find(l=>l.text==='星河'&&l.color==='#f08a2e');
  assert.ok(own);
  const badge=s.labels.find(l=>Math.abs(l.x-own.x)<1&&/^\d+$/.test(l.text)&&l.color==='#ffffff');
  assert.ok(badge&&badge.y>own.y);
  assert.ok(s.labels.filter(l=>l.color==='#ffffff'&&Array.from(l.text).length===2).length>=3);
});
test('比赛补位对手使用互不相同的昵称', () => {
  for (const animal of ['龙','鸡','鼠']) {
    const snap = C.standardSnapshot({ animal, mode:'demo', total:200000, train:0, timing:1, attributes:[2,2,2,2,2,2] });
    for (const field of [4,8,12]) {
      const names = C.race({ ...snap, field }).runners.map(r => r.name);
      assert.equal(new Set(names).size, names.length, `${animal}/${field} 存在重名：${names.join('、')}`);
      names.slice(1).forEach(n => assert.ok(!n.includes('生肖'), `${animal}/${field} 仍有模板名：${n}`));
    }
  }
});
test('Daily goals, legacy claims and new thresholds remain consistent', () => {
  assert.deepEqual(Array.from({length:5},(_,i)=>C.dailyGoal(i)),[8000,8500,9000,9500,10000]);
  assert.equal(C.dailyGoal(24),20000);assert.equal(C.dailyGoal(100),20000);assert.equal(C.dailyGoal(-1),null);
  for(let i=0;i<15;i++) {
    const date=C.dayPlus(C.DEMO.start,i), goal=C.dailyGoal(i);
    let state=C.normalizeState({version:1,demo:{days:{[date]:goal-1}}});
    assert.equal(state.demo.training.points,0);
    state.demo.training=C.training(state.demo.training,{[date]:goal},C.DEMO);
    assert.equal(state.demo.training.points,2);
    assert.equal(C.training(state.demo.training,{[date]:goal},C.DEMO).points,2);
  }
  const old={version:1,demo:{days:{'2000-01-01':3000,'2000-01-02':3000},training:{claimed:['2000-01-01'],points:1,attributes:[1,0,0,0,0]}}};
  let migrated=C.normalizeState(old);
  assert.deepEqual(migrated.demo.training,{claimed:['2000-01-01'],points:1,attributes:[1,0,0,0,0,0]});
  migrated.demo.days['2000-01-01']=8000;
  migrated=C.normalizeState(migrated);
  assert.equal(migrated.demo.training.points,1);
  assert.deepEqual(migrated.demo.training.claimed,['2000-01-01']);
  assert.equal(C.training({claimed:[],points:0},{'2000-01-16':20000},C.DEMO).points,0);
});
test('Training rewards are idempotent, allocated one at a time, isolated and replayable', () => {
  let state=C.normalizeState({version:1,demo:{days:{'2000-01-01':2999}}});
  assert.equal(state.demo.training.points,0);
  state.demo.days=putDemo(state.demo.days,'2000-01-01',8000);
  state.demo.training=C.training(state.demo.training,state.demo.days,C.DEMO);
  assert.equal(state.demo.training.points,2);
  state.demo.training=C.allocate(state.demo.training,4);
  assert.deepEqual(state.demo.training.attributes,[0,0,0,0,1,0]);
  state=C.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(state.demo.training.points,1);
  assert.equal(C.training(state.demo.training,state.demo.days,C.DEMO).points,1);
  state.demo.days=putDemo(state.demo.days,'2000-01-02',8500);
  state.demo.training=C.training(state.demo.training,state.demo.days,C.DEMO);
  assert.equal(state.demo.training.points,3);
  const p={source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps:8000};
  const real=C.applyRealSync(state,p);
  assert.equal(real.real.training.points,2);
  assert.equal(C.applyRealSync(real,p).real.training.points,2);
  assert.equal(real.demo.training.points,3);
  assert.equal(C.applyRealSync(real,{...p,account:'b'.repeat(64)}).real.training.points,2);
  const snap=C.standardSnapshot({animal:'龙',mode:'demo',total:0,train:0,timing:1,attributes:state.demo.training.attributes});
  const frozen=C.race(snap);
  state.demo.training=C.allocate(state.demo.training,0);
  assert.deepEqual(C.race(JSON.parse(JSON.stringify(snap))),frozen);
  for(let i=0;i<5;i++) {
    const attrs=[0,0,0,0,0];attrs[i]=1;
    assert.notDeepEqual(C.race({...snap,attributes:attrs}).runners[0].splits,C.race({...snap,attributes:[0,0,0,0,0]}).runners[0].splits);
  }
});
const putDemo=(days,date,steps)=>C.mergeSync(days,C.DEMO,{seasonId:C.DEMO.id,date,steps});
test('Six attributes preserve legacy temperament and persist allocated luck', () => {
  let state=C.normalizeState({version:1,demo:{training:{attributes:[1,2,3,4,5],points:1}}});
  assert.deepEqual(state.demo.training.attributes,[1,2,3,4,5,0]);
  state.demo.training=C.allocate(state.demo.training,5);
  state=C.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(state.demo.training.attributes,[1,2,3,4,5,1]);
  assert.equal(state.demo.training.points,0);
  assert.deepEqual(C.totalAttributes('龙',state.demo.training.attributes),[67,145,167,4,11,13]);
});
test('Luck probabilities interpolate between anchors and clamp outside them', () => {
  const close=(actual,expected)=>actual.forEach((value,i)=>assert.ok(Math.abs(value-expected[i]/100)<1e-12));
  close(C.qualityProbabilities(10),[79,18,2.8,0.2]);
  close(C.qualityProbabilities(30),[70,24,5.5,0.5]);
  close(C.qualityProbabilities(60),[55,32,11,2]);
  close(C.qualityProbabilities(20),[74.5,21,4.15,0.35]);
  close(C.qualityProbabilities(45),[62.5,28,8.25,1.25]);
  assert.deepEqual(C.qualityProbabilities(0),C.qualityProbabilities(10));
  assert.deepEqual(C.qualityProbabilities(100),C.qualityProbabilities(60));
});
test('Exercise grants one persistent pool reward and cannot reroll', () => {
  let state=C.normalizeState({version:1,demo:{exercise:{plan:{sport:'跑步',minutes:30,date:'2000-01-01'}}}});
  const rolls=[0,0.999,0];
  state=C.completeExercise(state,'demo','2000-01-01',()=>rolls.shift());
  assert.equal(state.snacks['胡萝卜'],1);
  assert.equal(state.qualities['鼠'],'极品');
  state=C.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(state.snacks['胡萝卜'],1);
  assert.equal(state.qualities['鼠'],'极品');
  for(let i=1;i<C.EXERCISE_LIMIT;i++) {
    state.demo.exercise.plan={sport:'跑步',minutes:30,date:'2000-01-01'};
    state=C.completeExercise(state,'demo','2000-01-01');
  }
  assert.equal(state.demo.exercise.counts['2000-01-01'],C.EXERCISE_LIMIT);
  assert.equal(state.demo.exercise.days['2000-01-01'],500*C.EXERCISE_LIMIT);
  state.demo.exercise.plan={sport:'跑步',minutes:30,date:'2000-01-01'};
  assert.strictEqual(C.completeExercise(state,'demo','2000-01-01',()=>{throw Error('limit roll');}),state);
});
test('Exercise remains separate from synced steps, survives reload and awards once', () => {
  let state=C.normalizeState({version:1,demo:{days:{'2000-01-01':7500}}});
  state.demo.exercise.plan={sport:'游泳',minutes:30,date:'2000-01-01'};
  state=C.normalizeState(JSON.parse(JSON.stringify(state)));
  state=C.completeExercise(state,'demo','2000-01-01');
  assert.equal(state.demo.exercise.days['2000-01-01'],500);
  assert.equal(state.demo.days['2000-01-01'],7500);
  assert.equal(state.demo.training.points,2);
  state.demo.exercise.plan={sport:'游泳',minutes:30,date:'2000-01-01'};
  state=C.completeExercise(state,'demo','2000-01-01');
  assert.equal(state.demo.exercise.days['2000-01-01'],1000);
  assert.equal(state.demo.exercise.counts['2000-01-01'],2);
  state.demo.exercise.plan={sport:'篮球',minutes:60,date:'2000-01-01'};
  state=C.completeExercise(state,'demo','2000-01-02');
  assert.equal(state.demo.exercise.days['2000-01-02'],1000);
  state=C.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(state.demo.training.points,2);
  assert.equal(state.real,null);
});
test('Exercise selection scrolls to new sports and preserves locked plans across reloads', () => {
  assert.ok(C.SPORTS.length>=15);
  let choose;
  const s=session({height:675,raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}}});
  s.click('运动定制计划');s.click('选择运动项目');s.click('选定');
  assert.ok(s.has('选择运动项目'));
  s.app.touchStart(180,500);s.app.touchMove(180,100);s.app.touchEnd(180,100);s.refresh();
  s.app.scrollBy(1000,180,400);s.refresh();s.click('徒步');s.click('选定');
  s.click('锁定计划');assert.equal(s.saved().real.exercise.plan.sport,'徒步');
  const reopened=session({raw:JSON.parse(JSON.stringify(s.saved())),keyboard:{chooseImage:options=>{choose=options;}}});
  reopened.click('运动定制计划');assert.ok(reopened.has('已锁定：徒步 · 30 分钟'));
  reopened.advance(30*60000);reopened.click('选择照片并打卡');reopened.click('我承诺真实运动 · 选择照片');reopened.atTime(()=>choose.success({tempFilePaths:['local']}));reopened.refresh();
  assert.equal(reopened.saved().real.exercise.days[season.start],500);
  assert.equal(reopened.saved().real.exercise.plan,null);
  for(const sport of ['篮球','羽毛球','足球','乒乓球','游泳']) {
    const old=C.normalizeState({version:1,demo:{exercise:{plan:{sport,minutes:30,date:'2000-01-01'}}}});
    assert.equal(old.demo.exercise.plan.sport,sport);
  }
});
test('Exercise UI keeps locked plan after photo cancellation and completes only on selection', () => {
  let choose;
  const s=session({raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}}});
  s.click('运动定制计划');assert.ok(s.labels.some(x=>x.text.includes('可重复选择同一项目')));
  s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');
  assert.equal(s.saved().real.exercise.plan.sport,'篮球');
  s.refresh();assert.ok(s.has('倒计时中…'));s.advance(30*60000);
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.fail());s.refresh();
  assert.ok(s.has('打卡失败'));assert.ok(s.labels.some(x=>x.text.includes('照片选择取消或失败')));
  assert.ok(s.saved().real.exercise.plan);assert.deepEqual(s.saved().real.exercise.days,{});
  s.click('重新选择照片');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.ok(s.has('打卡成功'));assert.ok(s.labels.some(x=>x.text.includes('拍摄时间：')));
  assert.equal(s.saved().real.exercise.days[season.start],500);
  assert.equal(s.saved().real.exercise.plan,null);
  s.click('返回打卡页');assert.ok(s.has('今日 1/10 次'));
});
test('Exercise countdown gates check-in and early stop settles by elapsed ratio', () => {
  let choose;
  const s=session({raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}}});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');
  assert.ok(s.has('00:30:00'));assert.ok(s.has('倒计时中…'));assert.ok(s.has('提前结束运动'));
  s.advance(10*60000);s.refresh();
  assert.ok(s.has('00:20:00'));
  s.click('提前结束运动');assert.ok(s.has('确认结束'));assert.ok(s.has('继续运动'));
  s.click('确认结束');
  assert.ok(s.labels.some(x=>x.text.includes('已提前结束运动')));
  assert.ok(s.has('已结束 · 00:00:00'));
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.equal(s.saved().real.exercise.days[season.start],166);
  assert.equal(s.saved().real.exercise.counts[season.start],1);
  assert.ok(s.labels.some(x=>x.text.includes('补充步数 +166')));
});
test('Exercise allows ten same-sport check-ins a day and blocks the eleventh', () => {
  let choose;
  const s=session({raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}}});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');
  for(let i=0;i<C.EXERCISE_LIMIT;i++) {
    s.click('锁定计划');s.advance(30*60000);s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');
    s.atTime(()=>choose.success({tempFilePaths:['local']}));
    s.refresh();s.click('×');
    if(i<C.EXERCISE_LIMIT-1) s.click('运动定制计划');
  }
  assert.equal(s.saved().real.exercise.counts[season.start],C.EXERCISE_LIMIT);
  assert.equal(s.saved().real.exercise.days[season.start],500*C.EXERCISE_LIMIT);
  s.click('运动定制计划');
  assert.ok(s.has('今日 10/10 次'));assert.ok(s.has('今日打卡次数已用完'));
  assert.equal(s.saved().real.exercise.counts[season.start],C.EXERCISE_LIMIT);
});
test('Exercise and legacy bonus combine without enabling unconfigured ads', () => {
  let choose;
  const raw=realSave(7000);raw.real.bonus[season.start]=500;
  const s=session({raw,keyboard:{chooseImage:options=>{choose=options;}}});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');s.advance(30*60000);s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');
  s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();s.click('×');
  assert.ok(s.has('8,000'));assert.ok(s.has('自报估算 500 · 旧奖励 500'));
  assert.equal(s.saved().real.training.points,2);assert.deepEqual(s.saved().real.training.claimed,[season.start]);
  const reopened=session({raw:JSON.parse(JSON.stringify(s.saved()))});
  assert.ok(reopened.has('8,000'));assert.equal(reopened.saved().real.training.points,2);
  reopened.click('菜单');reopened.click('查看十五日记录');assert.ok(reopened.has('8,000'));
  assert.equal(C.normalizeState(reopened.saved()).real.training.points,2);
});
test('Exercise finished after midnight settles into the new day only', () => {
  let choose;
  const p={source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps:7500};
  const raw=C.applyRealSync(C.normalizeState({version:1}),p);
  const s=session({raw,now:Date.parse('2026-12-09T15:59:55Z'),keyboard:{chooseImage:options=>{choose=options;}}});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');
  s.advance(30*60000);s.refresh();
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.deepEqual(Object.keys(s.saved().real.exercise.days),['2026-12-10']);
  assert.equal(s.saved().real.exercise.days['2026-12-10'],500);
  assert.equal(s.saved().real.exercise.plan,null);
});
test('打卡前必须确认照片规则，缺少拍摄时间不会发奖', () => {
  let choose;
  const s=session({raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}},photo:()=>Uint8Array.from([0xff,0xd8,0xff,0xd9])});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');s.advance(30*60000);s.refresh();
  s.click('选择照片并打卡');
  assert.ok(s.has('打卡照片要求'));assert.ok(s.has('我承诺真实运动 · 选择照片'));
  s.click('返回');assert.equal(s.has('打卡照片要求'),false);
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');
  s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.ok(s.has('打卡失败'));
  assert.ok(s.labels.some(x=>x.text.includes('照片缺少拍摄时间')));
  assert.ok(s.labels.some(x=>x.text.includes('本次没有扣除打卡次数')));
  // 结果弹窗按内容收缩：说明与操作按钮间距固定，按钮贴在卡片底部而不是悬在中间。
  const detail=s.labels.find(x=>x.text.includes('本次没有扣除打卡次数'));
  const action=s.labels.find(x=>x.text==='重新选择照片');
  assert.ok(detail&&action);
  assert.ok(action.y-detail.y>=16&&action.y-detail.y<=80,`说明与按钮间距异常：${action.y-detail.y}`);
  assert.deepEqual(s.saved().real.exercise.days,{});
  assert.deepEqual(s.saved().real.exercise.photos,[]);
});
test('未配置审核服务时，本地测试照片即使早于计划时段也能打卡', () => {
  let choose;
  const start=Date.parse('2026-12-09T10:00Z');
  const s=session({raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}},photo:()=>exifJpeg(start-6*3600000)});
  s.click('运动定制计划');s.click('选择运动项目');s.click('羽毛球');s.click('选定');s.click('锁定计划');s.advance(30*60000);s.refresh();
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.ok(s.has('打卡成功'));
  assert.equal(s.saved().real.exercise.days[season.start],500);
});
test('提前结束运动时，只有运动元素的照片也能通过审核', () => {
  let choose, sent;
  const s=session({raw:realSave(),photoReviewEndpoint:'https://game.example/photo/review',keyboard:{
    chooseImage:options=>{choose=options;},
    uploadFile:options=>{sent=options.formData;options.success({statusCode:200,data:'{"person":false,"sport":true,"screenshot":false,"reason":"球拍特写"}'});}
  }});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');s.advance(10*60000);s.refresh();
  s.click('提前结束运动');s.click('确认结束');s.refresh();
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.equal(sent.early,'1');
  assert.ok(s.has('打卡成功'));
  assert.equal(s.saved().real.exercise.days[season.start],166);
});

test('配置审核服务时，AI 拒绝会给出失败原因且不发奖', () => {
  let choose, uploads=0, verdict='{"person":true,"sport":false,"reason":"未见运动元素"}';
  const s=session({raw:realSave(),photoReviewEndpoint:'https://game.example/photo/review',keyboard:{
    chooseImage:options=>{choose=options;},
    uploadFile:options=>{uploads++;options.success({statusCode:200,data:verdict});}
  }});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');s.advance(30*60000);s.refresh();
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.equal(uploads,1);
  assert.ok(s.has('打卡失败'));
  assert.ok(s.labels.some(x=>x.text.includes('照片未通过审核：未见运动元素')));
  assert.deepEqual(s.saved().real.exercise.days,{});
  // 审核通过才发奖，并在结果里写明审核方式
  verdict='{"person":true,"sport":true,"screenshot":false}';
  s.click('重新选择照片');s.click('我承诺真实运动 · 选择照片');
  s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.equal(uploads,2);
  assert.ok(s.has('打卡成功'));
  assert.ok(s.labels.some(x=>x.text.includes('审核：AI 审核通过')));
  assert.equal(s.saved().real.exercise.days[season.start],500);
});
test('同一张照片不能重复打卡，成功时记录拍摄时间与指纹', () => {
  let choose;
  const start=Date.parse('2026-12-09T10:00Z');
  const s=session({raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}},photo:()=>exifJpeg(start+30*60000)});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');s.advance(30*60000);s.refresh();
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.equal(s.saved().real.exercise.counts[season.start],1);
  assert.equal(s.saved().real.exercise.photos.length,1);
  assert.ok(s.has('打卡成功'));
  assert.ok(s.labels.some(x=>x.text.includes('拍摄时间：2026-12-09 18:30')));
  assert.ok(s.labels.some(x=>x.text.includes('补充步数 +500')));
  s.click('×');s.click('运动定制计划');s.click('锁定计划');s.advance(30*60000);s.refresh();
  s.click('选择照片并打卡');s.click('我承诺真实运动 · 选择照片');s.atTime(()=>choose.success({tempFilePaths:['local']}));s.refresh();
  assert.ok(s.labels.some(x=>x.text.includes('之前的打卡')));
  assert.equal(s.saved().real.exercise.counts[season.start],1);
});
test('退出游戏后重新进入，倒计时按墙钟结算且奖励不缩水', () => {
  let choose;
  const start=Date.parse('2026-12-09T10:00Z');
  const s=session({raw:realSave(),keyboard:{chooseImage:options=>{choose=options;}},now:start});
  s.click('运动定制计划');s.click('选择运动项目');s.click('篮球');s.click('选定');s.click('锁定计划');
  s.refresh();assert.ok(s.has('计时按手机时间计算，退出游戏也会继续计时'));
  const saved=JSON.parse(JSON.stringify(s.saved()));
  assert.equal(saved.real.exercise.plan.start,start);
  assert.equal(saved.real.exercise.plan.end,null);
  // 两小时后再进入：中间没有任何一帧推进计时
  const reopened=session({raw:saved,now:start+2*3600000,keyboard:{chooseImage:options=>{choose=options;}},photo:()=>exifJpeg(start+15*60000)});
  reopened.click('运动定制计划');
  assert.equal(reopened.saved().real.exercise.plan.end,start+30*60000);
  assert.ok(reopened.has('已结束 · 00:00:00'));
  reopened.click('选择照片并打卡');reopened.click('我承诺真实运动 · 选择照片');reopened.atTime(()=>choose.success({tempFilePaths:['local']}));reopened.refresh();
  assert.equal(reopened.saved().real.exercise.days[season.start],500);
  assert.equal(reopened.saved().real.training.attributes[C.WISDOM],4);
});
test('Ad snack weighted intervals include every boundary without changing other rewards', () => {
  const state=C.normalizeState({version:1});
  const weights=[4,4,4,4,4,4,4,4,4,1,1,1,1,4];
  const pick=roll=>{
    const values=[roll,0.5,0];
    const reward=C.adReward(state,'demo','2000-01-01',()=>values.shift());
    assert.equal(values.length,0);assert.equal(reward.quality,'普通');assert.equal(reward.animal,'鼠');
    assert.equal(reward.state.demo.bonus['2000-01-01'],500);
    assert.equal(reward.state.snacks[reward.snack],1);
    return reward.snack;
  };
  let cumulative=0;
  assert.equal(pick(0),C.SNACKS[0]);
  for(let i=0;i<weights.length;i++) {
    const start=cumulative;cumulative+=weights[i];
    assert.equal(pick((start+weights[i]/2)/44),C.SNACKS[i]);
    assert.equal(pick(cumulative/44-1e-10),C.SNACKS[i]);
    if(i<weights.length-1) assert.equal(pick(cumulative/44+1e-10),C.SNACKS[i+1]);
  }
  assert.equal(cumulative,44);assert.equal(pick(1-Number.EPSILON),C.SNACKS[C.SNACKS.length-1]);
});
test('Ad reward is isolated, persisted, idempotent and respects probability boundaries', () => {
  let state=C.normalizeState({version:1,demo:{days:{'2000-01-01':7500}},qualities:{鼠:'极品'}});
  const values=[0,0.995,0];
  const reward=C.adReward(state,'demo','2000-01-01',()=>values.shift());
  state=reward.state;
  assert.equal(reward.quality,'神奇');assert.equal(reward.animal,'鼠');assert.equal(state.qualities.鼠,'极品');
  assert.equal(state.demo.training.points,2);assert.equal(state.demo.days['2000-01-01'],7500);
  state=C.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(state.demo.adCounts['2000-01-01'],1);
  for(const [roll,quality] of [[0,'普通'],[0.79,'稀有'],[0.979,'神奇'],[0.999,'极品']]) {
    const seq=[0,roll,0];assert.equal(C.adReward(state,'demo','2000-01-02',()=>seq.shift()).quality,quality);
  }
  const p={source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps:7500};
  let real=C.applyRealSync(state,p);
  real=C.adReward(real,'real',season.start,()=>0.5).state;
  assert.equal(real.real.training.points,2);assert.equal(real.real.days[season.start],7500);
  real=C.applyRealSync(C.normalizeState(real),{...p,steps:7800});
  assert.equal(real.real.days[season.start],7800);assert.equal(real.real.training.points,2);
  assert.equal(C.applyRealSync(real,{...p,account:'b'.repeat(64)}).real.training.points,0);
});
test('Unconfigured ads never grant rewards', () => {
  const raw=realSave(7500), s=session({raw});
  assert.ok(s.has('广告未配置'));assert.ok(s.has('广告未配置，不发放奖励'));
  s.click('广告未配置');s.advance(10000);
  assert.deepEqual(s.saved(),raw);assert.deepEqual(s.saved().real.bonus,{});
});
test('Ad counts migrate legacy rewards and enforce twenty per day across reloads', () => {
  const date='2000-01-01';
  let state=C.normalizeState({version:1,demo:{days:{[date]:7000},bonus:{[date]:1000},training:{claimed:[date],points:2}}});
  assert.equal(state.demo.adCounts[date],1);assert.equal(state.demo.bonus[date],1000);
  for(let i=1;i<20;i++) {
    state=C.adReward(state,'demo',date,()=>0.5).state;
    state=C.normalizeState(JSON.parse(JSON.stringify(state)));
    assert.equal(state.demo.adCounts[date],i+1);
    assert.equal(state.demo.training.points,2);
  }
  assert.equal(state.demo.bonus[date],10500);
  assert.strictEqual(C.adReward(state,'demo',date).state,state);
  state=C.adReward(state,'demo','2000-01-02',()=>0.5).state;
  assert.equal(state.demo.adCounts['2000-01-02'],1);
  const fresh=C.normalizeState({version:1});
  let next=fresh;
  for(let i=0;i<20;i++) next=C.adReward(next,'demo',date,()=>0.5).state;
  assert.equal(next.demo.bonus[date],10000);
  assert.strictEqual(C.adReward(next,'demo',date).state,next);
  const s=session({raw:next});
  assert.ok(s.has('广告未配置'));assert.equal(s.has('看广告 · 演示奖励'),false);
});
test('Unconfigured ads remain unavailable across Beijing midnight', () => {
  const p={source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps:0};
  const raw=C.applyRealSync(C.normalizeState({version:1}),p);raw.mode='real';
  const s=session({raw,now:Date.parse('2026-12-09T15:59:55Z')});
  s.click('广告未配置');s.advance(10000);s.click('广告未配置');
  assert.deepEqual(s.saved().real.bonus,{});assert.ok(s.has('广告未配置，不发放奖励'));
});
test('Beijing rollover; duplicate/lower sync preserves maximum', () => {
  const a=C.bjDay(Date.parse('2026-12-09T15:59:59Z'));
  const b=C.bjDay(Date.parse('2026-12-09T16:00:00Z'));
  assert.equal(a,'2026-12-09');assert.equal(b,'2026-12-10');
  const first=put({},a,930);assert.strictEqual(put(first,a,930),first);
  assert.strictEqual(put(first,a,120),first);assert.strictEqual(put(first,a,NaN),first);
  const next=put(put(first,a,990),b,3000);
  assert.deepEqual(next,{'2026-12-09':990,'2026-12-10':3000});
  assert.deepEqual(C.totals(next,season),{daily:[33,100,...Array(13).fill(0)],total:133,stage:1});
});
test('Rejects pre-season, end-exclusive, wrong season and impossible dates', () => {
  const days={};
  for (const d of ['2026-12-08','2026-12-24','2026-12-99','2026-02-30']) assert.strictEqual(put(days,d,3000),days);
  assert.strictEqual(put(days,'2026-12-09',3000,'previous'),days);
  assert.equal(put(days,'2026-12-23',3000)['2026-12-23'],3000);
});
test('Floors by 30, daily cap, then evolves exactly at 100 and 300', () => {
  assert.deepEqual([0,29,30,2999,3000,3001,99999].map(C.qi),[0,0,1,99,100,100,100]);
  assert.deepEqual([0,99,100,299,300,500].map(C.stage),[0,0,1,1,2,2]);
  let days={};
  for(let i=0;i<15;i++) days=put(days,C.dayPlus(season.start,i),99999);
  assert.equal(C.totals(days,season).total,1500);
});
test('Isolates demo, failed sync, real season and account', () => {
  const state=C.normalizeState();
  state.demo.days={'2000-01-01':3000};
  const p={source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps:600};
  const active=C.applyRealSync(state,p);
  assert.equal(C.totals(active.real.days,season).total,20);
  assert.strictEqual(active.demo,state.demo);
  assert.strictEqual(C.applyRealSync(active,{...p,steps:'3000'}),active);
  assert.deepEqual(C.applyRealSync(active,{...p,steps:0}).real.days,active.real.days);
  const next=C.applyRealSync(active,{...p,account:'b'.repeat(64),date:'2026-12-10'});
  assert.deepEqual(next.real.days,{'2026-12-10':600});
});
test('Lunar New Year boundary, leap-day and unsupported dates', () => {
  assert.equal(C.zodiacByBirth('2024-02-09'),'兔');assert.equal(C.zodiacByBirth('2024-02-10'),'龙');
  assert.equal(C.zodiacByBirth('2000-02-29'),'龙');assert.equal(C.zodiacByBirth('1939-02-20'),null);
  assert.equal(C.zodiacByBirth('2023-02-29'),null);assert.equal(C.zodiacByBirth('2027-02-10'),null);
});
test('Serialized snapshot has identical splits and rank; species is cosmetic', () => {
  const s=C.snapshot({animal:'龙',mode:'demo',total:300,train:1,timing:2});
  const a=C.race(s);
  assert.deepEqual(a,C.race(JSON.parse(JSON.stringify(s))));
  const b=C.race({...s,animal:'猪'});
  assert.deepEqual(a.ranks.map(r=>[r.id,r.ms]),b.ranks.map(r=>[r.id,r.ms]));
  assert.notDeepEqual(a.runners[0].splits,C.race({...s,timing:0}).runners[0].splits);
  assert.notDeepEqual(a.runners[0].splits,C.race({...s,train:2}).runners[0].splits);
  assert.notEqual(a.ranks[0].id,C.race({...s,timing:1}).ranks[0].id);
  assert.equal(C.position(a.runners[0],a.runners[0].splits[0]).phase,1);
  assert.deepEqual(C.position(a.runners[0],a.runners[0].ms),{phase:3,progress:1,used:0});
});
const config={appid:'wx1234567890123456',id:season.id,start:season.start};
const now=Date.parse('2026-12-09T16:00:30Z');
const key=Buffer.alloc(16,33), iv=Buffer.alloc(16,17);
const localExchange = async () => ({session_key:key.toString('base64'),openid:'fixture'});
function input(payload, time=now) {
  const cipher=createCipheriv('aes-128-cbc',key,iv);
  const raw=JSON.stringify({watermark:{appid:config.appid,timestamp:Math.floor(time/1000)},stepInfoList:[],...payload});
  return {code:'fixture-code',iv:iv.toString('base64'),encryptedData:Buffer.concat([cipher.update(raw),cipher.final()]).toString('base64')};
}
test('Trusted endpoint decrypts fixture and accepts only current Beijing day', async () => {
  const candidate={...input({stepInfoList:[
    {timestamp:Date.parse('2026-12-09T03:00Z')/1000,step:9000},
    {timestamp:Date.parse('2026-12-09T16:00Z')/1000,step:30},
    {timestamp:Date.parse('2026-12-09T16:00Z')/1000,step:60}
  ]}),steps:99999,date:'2026-12-14'};
  const synced=await sync(config,candidate,now,localExchange);
  assert.equal(synced.date,'2026-12-10');assert.equal(synced.steps,60);assert.equal(synced.account.length,64);
  await assert.rejects(sync(config,input({}),now,localExchange),{reason:'NO_TODAY'});
  await assert.rejects(sync(config,input({watermark:{appid:'other',timestamp:now/1000}}),now,localExchange),{reason:'PAYLOAD'});
  await assert.rejects(sync(config,input({},now-11*60000),now,localExchange),{reason:'PAYLOAD'});
  await assert.rejects(sync(config,{code:'fixture',steps:99999},now,localExchange),{reason:'PAYLOAD'});
});
test('Server season boundary uses Beijing midnight before exchanging code', async () => {
  const probe=()=>assert.fail('must not exchange before or after season');
  await assert.rejects(sync(config,input(),Date.parse('2026-12-08T15:59:59Z'),probe),{reason:'EARLY'});
  await assert.rejects(sync(config,input(),Date.parse('2026-12-23T16:00:00Z'),probe),{reason:'CLOSED'});
  await assert.rejects(sync(config,input({},Date.parse('2026-12-23T15:59:59Z')),Date.parse('2026-12-23T15:59:59Z'),localExchange),{reason:'NO_TODAY'});
  await assert.rejects(sync(config,input({},Date.parse('2026-12-08T16:00:00Z')),Date.parse('2026-12-08T16:00:00Z'),localExchange),{reason:'NO_TODAY'});
});
test('Loopback HTTP handler returns processed crypto fixture', async () => {
  const t=Date.now();
  const server=createServer({...config,start:C.bjDay(t)},localExchange);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const url=`http://127.0.0.1:${server.address().port}/werun/sync`;
    const res=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input({stepInfoList:[{timestamp:Math.floor(t/1000),step:930}]},t))});
    assert.equal(res.status,200);
    const data=await res.json();assert.equal(data.steps,930);assert.equal(data.source,'wechat');assert.equal(res.headers.get('cache-control'),'no-store');
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
test('Client awaits login before getWeRunData and will not sync denied authorization', async () => {
  const calls=[];
  const wx={};
  for(const [k,ret] of Object.entries({getSetting:{authSetting:{}},authorize:{},login:{code:'fixture'},getWeRunData:{encryptedData:'bits',iv:'iv'},request:{statusCode:200,data:{source:'wechat'}}})) {
    wx[k]=args=>{calls.push(k);if(k==='request')assert.deepEqual(args.data,{code:'fixture',encryptedData:'bits',iv:'iv'});args.success(ret);};
  }
  await syncWeRun(wx,'https://game.example/werun/sync');
  assert.deepEqual(calls,['getSetting','authorize','login','getWeRunData','request']);
  calls.length=0;wx.authorize=args=>args.fail();
  await assert.rejects(syncWeRun(wx,'https://game.example/werun/sync'),/未授权/);assert.deepEqual(calls,['getSetting']);
});
test('Client asks for privacy agreement before reading WeRun when needed', async () => {
  const calls=[];
  const wx={};
  const rets={getPrivacySetting:{needAuthorization:true},requirePrivacyAuthorize:{},getSetting:{authSetting:{}},authorize:{},login:{code:'fixture'},getWeRunData:{encryptedData:'bits',iv:'iv'},request:{statusCode:200,data:{source:'wechat'}}};
  for(const [k,ret] of Object.entries(rets)) wx[k]=args=>{calls.push(k);args.success(ret);};
  await syncWeRun(wx,'https://game.example/werun/sync');
  assert.deepEqual(calls,['getPrivacySetting','requirePrivacyAuthorize','getSetting','authorize','login','getWeRunData','request']);
  calls.length=0;wx.getPrivacySetting=args=>{calls.push('getPrivacySetting');args.success({needAuthorization:false});};
  await syncWeRun(wx,'https://game.example/werun/sync');
  assert.ok(!calls.includes('requirePrivacyAuthorize'));
  wx.getPrivacySetting=args=>{calls.push('getPrivacySetting');args.success({needAuthorization:true});};
  wx.requirePrivacyAuthorize=args=>{calls.push('requirePrivacyAuthorize');args.fail();};
  await assert.rejects(syncWeRun(wx,'https://game.example/werun/sync'),/隐私保护指引/);
});
const mockCanvas = () => {
  const labels=[], pictures=[], fills=[], stack=[];
  let tx=0,ty=0,s=1,clipY=[0,Infinity],area;
  const g=new Proxy({ font:'12px sans-serif',textAlign:'left',
    setTransform() {tx=ty=0;s=1;clipY=[0,Infinity];labels.length=pictures.length=fills.length=0;},
    translate(x,y) {tx+=x*s;ty+=y*s;},scale(n) {s*=n;},
    save() {stack.push([tx,ty,s,clipY,this.font,this.textAlign]);},
    restore() {[tx,ty,s,clipY,this.font,this.textAlign]=stack.pop();},
    beginPath(){area=null;},
    rect(_x,y,_w,h) {area=[y*s+ty,(y+h)*s+ty];},
    clip() {if(area)clipY=[Math.max(clipY[0],area[0]),Math.min(clipY[1],area[1])];},
    measureText(t) { return {width:Array.from(String(t)).reduce((n,ch)=>n+(/[^\x00-\x7f]/.test(ch)?1:.55),0)*Number(this.font.match(/\d+(?=px)/)[0])}; },
    fillText(text,x,y) {
      const xx=x*s+tx,yy=y*s+ty,w=this.measureText(text).width*s;
      if(yy>=clipY[0] && yy<clipY[1]) labels.push({text,x:xx,y:yy,w,color:this.fillStyle,fillIndex:fills.length,left:xx-(this.textAlign==='right'?w:this.textAlign==='center'?w/2:0)});
    },
    drawImage(img) {pictures.push(img);},
    fill() {fills.push(this.fillStyle);}
  }, {get:(o,k)=>k in o?o[k]:(()=>({addColorStop(){}}))});
  const api={getContext:()=>g};
  const has=t=>labels.some(l=>l.text===t);
  const label=(t,last=false)=>{
    const matches=labels.filter(l=>l.text===t), found=last?matches.at(-1):matches[0];
    assert.ok(found,`Missing ${t}: ${labels.map(x=>x.text).join(', ')}`);return found;
  };
  return {api,labels,pictures,fills,has,label};
};
// 构造带 EXIF 的最小 JPEG：DateTimeOriginal 按北京时间写入，用来模拟手机相机原图。
const exifJpeg = (ms, gps) => {
  const date = new Date(ms + 8 * 3600 * 1000), pad = n => String(n).padStart(2, '0');
  const stamp = `${date.getUTCFullYear()}:${pad(date.getUTCMonth() + 1)}:${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
  const tiff = [];
  const le16 = v => tiff.push(v & 255, (v >> 8) & 255);
  const le32 = v => tiff.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255);
  const entry = (tag, type, count, value) => { le16(tag); le16(type); le32(count); le32(value); };
  const ifd0 = 1 + (gps ? 1 : 0), ifd0Size = 2 + 12 * ifd0 + 4, exifIfd = 8 + ifd0Size, exifSize = 2 + 12 + 4;
  const gpsIfd = exifIfd + exifSize, gpsSize = gps ? 2 + 12 * 4 + 4 : 0, data = gpsIfd + gpsSize;
  le16(0x4949); le16(42); le32(8);
  le16(ifd0);
  entry(0x8769, 4, 1, exifIfd);
  if (gps) entry(0x8825, 4, 1, gpsIfd);
  le32(0);
  le16(1); entry(0x9003, 2, 20, data); le32(0);
  if (gps) {
    le16(4);
    entry(0x0001, 2, 2, gps.lat < 0 ? 0x53 : 0x4e);
    entry(0x0002, 5, 3, data + 20);
    entry(0x0003, 2, 2, gps.lng < 0 ? 0x57 : 0x45);
    entry(0x0004, 5, 3, data + 44);
    le32(0);
  }
  for (let i = 0; i < 20; i++) tiff.push(i < stamp.length ? stamp.charCodeAt(i) : 0);
  if (gps) {
    [[gps.lat, data + 20], [gps.lng, data + 44]].forEach(([value, offset]) => {
      assert.equal(tiff.length, offset);
      const abs = Math.abs(value), deg = Math.floor(abs), min = Math.floor((abs - deg) * 60), sec = Math.round(((abs - deg) * 60 - min) * 60 * 10000);
      for (const [n, d] of [[deg, 1], [min, 1], [sec, 10000]]) { le32(n); le32(d); }
    });
  }
  const length = 2 + 6 + tiff.length;
  const jpeg = [0xff, 0xd8, 0xff, 0xe1, (length >> 8) & 255, length & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xd9];
  return Uint8Array.from(jpeg);
};
function session({ width=390,height=844,top=0,bottom=0,raw,keyboard={},photo,photoReviewEndpoint,rewardedAdUnitId,now=Date.parse('2026-12-09T10:00Z') }={}) {
  const surface=mockCanvas();let frame,save=raw;
  const roster={image:(animal,id)=>({state:'ready',image:{ animal,id: id||'original',width:330,height:250 }})};
  // 测试固定关闭开发者模式，避免默认开发模拟影响正式数据断言
  const app=mount({canvas:surface.api,wx:{...keyboard,getStorageSync:()=>raw,setStorageSync:(_,s)=>{save=JSON.parse(JSON.stringify(s));},getFileSystemManager:()=>({readFileSync:()=>photo?photo(now):exifJpeg(now)})},width,height,top,bottom,density:1,intro:false,roster,rewardedAdUnitId,photoReviewEndpoint,devMode:false,raf:fn=>{frame=fn;}});
  const refresh=()=>{ const real=Date.now;Date.now=()=>now;try{frame();}finally{Date.now=real;} };
  const tap=(x,y)=>{const real=Date.now;Date.now=()=>now;try{app.tap(x,y);}finally{Date.now=real;}refresh();};
  const click=(label,last=false)=>{const {x,y}=surface.label(label,last);tap(x,y);};
  refresh();
  return {...surface, app,tap,click,saved:()=>save,refresh,advance:(ms)=>{now+=ms;refresh();},atTime:fn=>{const real=Date.now;Date.now=()=>now;try{return fn();}finally{Date.now=real;}}};
}
test('登录页点击开始运动可进入欢迎页（intro 开启路径）', () => {
  const surface=mockCanvas(); let frame; let now=Date.parse('2026-12-10T10:00:00Z');
  const app=mount({
    canvas:surface.api,
    wx:{getStorageSync:()=>null,setStorageSync(){}},
    width:390,height:844,density:1,
    roster:{image:(animal,id)=>({state:'ready',image:{animal,id:id||'original',width:330,height:250}})},
    raf:fn=>{frame=fn;}
  });
  const run=()=>{const real=Date.now;Date.now=()=>now;try{frame();}catch(e){throw e;}finally{Date.now=real;}};
  run();
  now+=2100;run();
  assert.ok(surface.has('开始运动'),'登录页应显示开始运动');
  const {x,y}=surface.label('开始运动');
  const real=Date.now;Date.now=()=>now;
  try{ app.touchStart(x,y); app.touchEnd(x,y); } finally { Date.now=real; }
  run();
  assert.ok(surface.has('十二生肖 · 十五日竞速')||surface.has('菜单'),`点击后应进入下一页；按钮位置 ${x},${y}；当前标签 ${surface.labels.map(l=>l.text).slice(0,12).join('|')}`);
});
test('血缘详情只展示已保存的生肖与固定技能，训练师等级独立显示',()=>{
  for(const [width,height] of [[360,780],[390,844]]) {
    const raw=realSave(8000,{animal:'兔',lineage:['虎','兔']});
    const s=session({width,height,raw});
    s.click('血缘');s.app.scrollBy(400,180,400);s.refresh();
    assert.ok(s.has('历代伙伴 · 领养记录'));
    s.click('查看详情');
    assert.ok(s.has('第 1 代 · 虎'));assert.ok(s.has('猛虎启程 · 起跑减少 0.12 秒'));
    assert.ok(s.labels.some(label=>label.text.includes('历史记录只保存生肖')));
    assert.equal(s.labels.some(label=>label.text.includes('退役')),false);
    s.click('×');s.click('查看详情',true);assert.ok(s.has('第 2 代 · 兔'));s.click('×');
    s.app.scrollBy(1000,180,400);s.refresh();
    assert.ok(s.has('训练师等级'));assert.ok(s.has('兔 · Lv.1'));
    assert.ok(s.has('本模式本赛季已获得 2 点 · 每 10 点升一级'));
    assert.deepEqual(s.saved().lineage,['虎','兔']);
  }
  const empty=session({raw:{version:1,animal:'兔',lineage:[]}});
  empty.click('血缘');empty.app.scrollBy(500,180,400);empty.refresh();
  assert.ok(empty.has('暂无领养记录'));assert.equal(empty.has('查看详情'),false);
});
test('血缘页展示不限数量、可叠加的习得技能',()=>{
  const s=session({raw:realSave(8000,{animal:'兔',skills:['灵巧起步','灵巧起步','登山诀窍']})});
  s.click('血缘');
  assert.ok(s.has('共 3 个'));
  assert.ok(s.has('灵巧起步 ×2 · 起跑减少 0.24 秒'));
  assert.ok(s.has('登山诀窍 ×1 · 坡道减少 0.10 秒'));
  assert.ok(s.has('技能可重复获得并无限叠加，越多越强。'));
});
test('真实广告仅完整关闭时发奖，重复回调不重复发放',()=>{
  let onClose,onError;
  const video={onClose:fn=>{onClose=fn;},onError:fn=>{onError=fn;},offClose:()=>{},offError:()=>{},show:()=>Promise.resolve(),load:()=>Promise.resolve()};
  const s=session({raw:realSave(),rewardedAdUnitId:'test-ad',keyboard:{createRewardedVideoAd:()=>video}});
  s.click('观看广告 0/20');
  s.atTime(()=>onClose({isEnded:false}));s.refresh();
  assert.equal(s.saved().real.adCounts['2026-12-09'],undefined);
  s.click('×');s.click('观看广告 0/20');
  const close=onClose;
  s.atTime(()=>close({isEnded:true}));s.atTime(()=>close({isEnded:true}));s.refresh();
  assert.equal(s.saved().real.adCounts['2026-12-09'],1);
  assert.equal(s.saved().skills.length,1);
  assert.equal(C.normalizeState(s.saved()).skills.length,1);
  assert.ok(onError);
});
test('模拟交互只更新独立存档，重开清空模拟进度而不改变真实赛季', () => {
  const real=realSave(1234), initial=JSON.stringify(real), storage={'zodiac-five-days-v1':real};
  let frame,now=Date.parse('2026-12-09T10:00:00Z');
  const surface=mockCanvas();
  const app=mount({canvas:surface.api,wx:{getStorageSync:key=>storage[key],setStorageSync:(key,value)=>{storage[key]=JSON.parse(JSON.stringify(value));}},width:390,height:844,density:1,intro:false,devMode:false,raf:fn=>{frame=fn;}});
  const at=fn=>{const old=Date.now;Date.now=()=>now;try{return fn();}finally{Date.now=old;}};
  const refresh=()=>at(()=>frame());
  const click=label=>{const {x,y}=surface.label(label);at(()=>app.tap(x,y));refresh();};
  refresh();click('菜单');click('微信运动设置');click('模拟步数 · 独立任务');click('开始模拟赛季');click('开始计步');
  now+=3000;refresh();
  assert.ok(surface.has('今日 2026-12-09 · 3 / 8,000 步'));
  assert.equal(storage['zodiac-simulation-v1'].days['2026-12-09'],3);
  click('重新开始赛季');click('确认重开');
  assert.ok(surface.has('今日 2026-12-09 · 0 / 8,000 步'));
  assert.deepEqual(storage['zodiac-simulation-v1'].days,{});
  assert.equal(JSON.stringify(storage['zodiac-five-days-v1']),initial);
  click('启用开发模拟模式');
  assert.ok(surface.has('今天 · 模拟步数'));assert.ok(surface.has('0'));
  click('菜单');click('开发模拟设置');click('切回正式模式');
  assert.ok(surface.has('1,234'));
});
test('模拟存档写入失败时在模拟界面提示，恢复后清除提示', () => {
  let frame,fail=true;
  const surface=mockCanvas();
  const app=mount({canvas:surface.api,wx:{getStorageSync:key=>key==='zodiac-five-days-v1'?realSave():null,setStorageSync:key=>{if(key==='zodiac-simulation-v1'&&fail) throw Error('storage');}},width:390,height:844,density:1,intro:false,devMode:false,raf:fn=>{frame=fn;}});
  const click=label=>{const {x,y}=surface.label(label);app.tap(x,y);frame();};
  frame();click('菜单');click('微信运动设置');click('模拟步数 · 独立任务');
  assert.ok(surface.has('模拟模式完全独立；运动计划打卡也计入模拟，重启后恢复正式模式。'));
  click('开始模拟赛季');
  assert.ok(surface.has('模拟存档不可用，进度只保留在本次会话。'));
  fail=false;click('开始计步');
  assert.ok(surface.has('模拟模式完全独立；运动计划打卡也计入模拟，重启后恢复正式模式。'));
});
test('模拟首页实时奖励与分配独立保存，切换和重启恢复真实数据',()=>{
  const real=realSave(1234), initial=JSON.stringify(real), storage={'zodiac-five-days-v1':real,'zodiac-simulation-v1':{start:'2026-12-09',days:{'2026-12-09':7999}}};
  let now=Date.parse('2026-12-09T10:00:00Z'),frame;
  const surface=mockCanvas();
  const create=()=>mount({canvas:surface.api,wx:{getStorageSync:key=>storage[key],setStorageSync:(key,value)=>{storage[key]=JSON.parse(JSON.stringify(value));}},width:390,height:844,density:1,intro:false,devMode:false,raf:fn=>{frame=fn;}});
  const at=fn=>{const old=Date.now;Date.now=()=>now;try{return fn();}finally{Date.now=old;}};
  let app=at(create);
  const refresh=()=>at(()=>frame());
  const click=label=>{const {x,y}=surface.label(label);at(()=>app.tap(x,y));refresh();};
  refresh();click('菜单');click('微信运动设置');click('模拟步数 · 独立任务');click('开始计步');click('启用开发模拟模式');
  assert.ok(surface.has('7,999'));now+=1000;refresh();assert.ok(surface.has('8,000'));
  assert.equal(storage['zodiac-simulation-v1'].training.points,2);
  click('可分配 2 点  ›');click('+1');assert.equal(storage['zodiac-simulation-v1'].training.points,1);
  click('×');click('菜单');click('开发模拟设置');click('切回正式模式');
  assert.ok(surface.has('1,234'));assert.equal(JSON.stringify(storage['zodiac-five-days-v1']),initial);
  now+=5000;refresh();assert.equal(storage['zodiac-simulation-v1'].days['2026-12-09'],8000);
  app=at(create);refresh();assert.ok(surface.has('1,234'));
  click('菜单');click('微信运动设置');click('模拟步数 · 独立任务');click('启用开发模拟模式');
  assert.ok(surface.has('8,000'));assert.ok(surface.has('可分配 1 点  ›'));
  assert.equal(JSON.stringify(storage['zodiac-five-days-v1']),initial);
});
test('开发模拟广告、记录和赛事隔离正式存档与网络',()=>{
  const real=realSave(1234), initial=JSON.stringify(real), storage={'zodiac-five-days-v1':real,'zodiac-simulation-v1':{start:'2026-12-09',days:{}}};
  let now=Date.parse('2026-12-09T10:00:00Z'),frame,requests=0;
  const surface=mockCanvas();
  const at=fn=>{const old=Date.now;Date.now=()=>now;try{return fn();}finally{Date.now=old;}};
  const app=at(()=>mount({canvas:surface.api,wx:{getStorageSync:key=>storage[key],setStorageSync:(key,value)=>{storage[key]=JSON.parse(JSON.stringify(value));},request:()=>{requests++;}},stepEndpoint:'https://example.com',competitionEndpoint:'https://example.com',width:390,height:844,density:1,intro:false,devMode:false,raf:fn=>{frame=fn;}}));
  const refresh=()=>at(()=>frame());
  const click=label=>{const {x,y}=surface.label(label);at(()=>app.tap(x,y));refresh();};
  refresh();click('菜单');click('微信运动设置');click('模拟步数 · 独立任务');click('启用开发模拟模式');
  click('模拟广告 0/20');now+=10000;refresh();click('×');
  assert.equal(storage['zodiac-simulation-v1'].profile.real.bonus['2026-12-09'],500);
  click('×');
  click('记录');assert.ok(surface.has('模拟第 1 日'));click('赛事');assert.ok(surface.has('本地模拟赛事'));
  assert.equal(requests,0);assert.equal(JSON.stringify(storage['zodiac-five-days-v1']),initial);
});
test('开发模拟模式开放运动计划，打卡计入模拟任务且不写正式存档',()=>{
  const real=realSave(1234), initial=JSON.stringify(real);
  const storage={'zodiac-five-days-v1':real,'zodiac-simulation-v1':{start:'2026-12-09',days:{'2026-12-09':7600}}};
  let now=Date.parse('2026-12-09T10:00:00Z'),frame,choose;
  const surface=mockCanvas();
  const at=fn=>{const old=Date.now;Date.now=()=>now;try{return fn();}finally{Date.now=old;}};
  const app=at(()=>mount({canvas:surface.api,wx:{getStorageSync:key=>storage[key],setStorageSync:(key,value)=>{storage[key]=JSON.parse(JSON.stringify(value));},chooseImage:options=>{choose=options;},getFileSystemManager:()=>({readFileSync:()=>exifJpeg(now)})},width:390,height:844,density:1,intro:false,devMode:false,raf:fn=>{frame=fn;}}));
  const refresh=()=>at(()=>frame());
  const click=label=>{const {x,y}=surface.label(label);at(()=>app.tap(x,y));refresh();};
  refresh();click('菜单');click('微信运动设置');click('模拟步数 · 独立任务');click('启用开发模拟模式');
  click('运动定制计划');click('选择运动项目');click('篮球');click('选定');click('锁定计划');
  assert.equal(storage['zodiac-simulation-v1'].profile.real.exercise.plan.sport,'篮球');
  now+=30*60000;refresh();click('选择照片并打卡');click('我承诺真实运动 · 选择照片');at(()=>choose.success({tempFilePaths:['local']}));refresh();
  assert.equal(storage['zodiac-simulation-v1'].profile.real.exercise.days['2026-12-09'],500);
  click('×');
  assert.ok(surface.has('8,100'));assert.ok(surface.has('模拟任务 · 运动补充 500 · 不计入微信运动'));
  assert.equal(storage['zodiac-simulation-v1'].training.points,2);
  assert.equal(JSON.stringify(storage['zodiac-five-days-v1']),initial);
  click('菜单');click('开发模拟设置');click('重新开始赛季');click('确认重开');
  assert.deepEqual(storage['zodiac-simulation-v1'].profile.real.exercise,{days:{},counts:{},plan:null,photos:[]});
  assert.equal(storage['zodiac-simulation-v1'].training.points,0);
});
test('Snacks feed only from inventory and persist independently for each zodiac', () => {
  const s=session({raw:{version:1,animal:'羊',snacks:{胡萝卜:2,苹果:-1}}});
  const attributes=C.totalAttributes('羊',C.normalizeState(s.saved()).demo.training.attributes);
  s.click('点心');assert.ok(s.has('胡萝卜'));assert.ok(s.has('羊 · 已喂养 0 次'));
  // 数量角标与名称同一基线、右对齐到格子内侧，空库存显示 ×0
  const badgeOf=name=>{const at=s.label(name);return s.labels.filter(l=>l.text.startsWith('×')&&l.y===at.y&&l.x>at.x).sort((a,b)=>a.x-b.x)[0];};
  const zeroBadges=()=>C.SNACKS.filter(name=>badgeOf(name)&&badgeOf(name).text==='×0').length;
  assert.equal(zeroBadges(),C.SNACKS.length-1);
  assert.equal(badgeOf('胡萝卜').text,'×2');
  s.click('苹果');assert.equal(s.saved().snacks.胡萝卜,2);
  const snack=s.label('胡萝卜');
  s.click('胡萝卜');assert.equal(s.saved().snacks.胡萝卜,1);assert.equal(s.saved().fed.羊,1);
  const next=C.normalizeState(s.saved());assert.equal(next.snacks.胡萝卜,1);assert.equal(next.fed.羊,1);assert.equal(next.fed.狗,0);
  assert.deepEqual(C.totalAttributes('羊',next.demo.training.attributes),attributes);
  assert.ok(s.pictures.some(p=>p.animal==='羊'));assert.ok(s.labels.some(l=>l.text==='🥕' && l.x>250));
  s.tap(snack.x,snack.y);s.click('点心');assert.equal(s.saved().snacks.胡萝卜,1);assert.equal(s.has('胡萝卜'),false);
  s.advance(400);assert.ok(s.labels.some(l=>l.text==='🥕' && l.x>200 && l.x<250));
  s.advance(400);assert.ok(s.has('这个点心真好吃，'));assert.ok(s.has('我的身体更加健康了！'));
  assert.ok(s.pictures.some(p=>p.animal==='羊'));assert.equal(s.saved().fed.羊,1);
  const reopened=session({raw:JSON.parse(JSON.stringify(s.saved()))});assert.equal(reopened.saved().snacks.胡萝卜,1);
  s.advance(2000);assert.ok(s.has('这个点心真好吃，'));
  assert.ok(s.label('这个点心真好吃，').fillIndex>s.fills.lastIndexOf('#fff9f5'));
  assert.ok(s.label('这个点心真好吃，').fillIndex>s.label('今天').fillIndex);
  s.advance(1700);assert.equal(s.has('这个点心真好吃，'),false);
  s.click('点心');s.click('胡萝卜');assert.equal(s.saved().snacks.胡萝卜,0);assert.equal(s.saved().fed.羊,2);
  s.advance(4500);s.click('点心');
  assert.equal(zeroBadges(),C.SNACKS.length);
  s.click('×',true);assert.ok(s.has('羊'));
});
test('Snack inventory lists owned snacks first and dims empty slots', () => {
  const s=session({raw:{version:1,animal:'羊',snacks:{胡萝卜:2,草莓:1}}});
  s.click('点心');
  const order=C.SNACKS.map(name=>({name,at:s.label(name)})).filter(item=>item.at).sort((a,b)=>a.at.y-b.at.y||a.at.x-b.at.x).map(item=>item.name);
  assert.deepEqual(order.slice(0,2),['胡萝卜','草莓']);
  assert.deepEqual(order.slice(2),['苹果','香蕉','南瓜','梨子','橘子','地瓜','方糖','胡萝卜蛋糕','燕麦粥','水果拼盘','点心球','新鲜牧草']);
  assert.equal(s.fills.filter(color=>color==='rgba(14,10,8,0.28)').length,12);
  s.click('苹果');assert.equal(s.saved().snacks.胡萝卜,2);assert.ok(s.has('点心'));
});
test('Snack help explains availability and returns to the inventory', () => {
  const s=session({raw:{version:1,animal:'羊'}});
  s.click('点心');assert.equal(s.labels.filter(x=>x.text==='关闭').length,0);assert.equal(s.labels.filter(x=>x.text==='×').length,1);
  s.click('?');assert.ok(s.has('点心说明'));assert.ok(s.labels.map(x=>x.text).join('').includes('运动计划打卡和完整观看已配置的广告可获得点心'));
  s.click('返回点心');assert.ok(s.has('胡萝卜'));s.click('×');assert.ok(s.has('点心'));
});
test('Player names validate and persist through the menu and keyboard callbacks', () => {
  assert.equal(C.normalizeState({version:1}).name,'龙');
  assert.equal(C.normalizeState({version:1,animal:'羊'}).name,'羊');
  assert.equal(C.normalizeState({version:1,animal:'羊',name:'玩家'}).name,'玩家');
  assert.equal(C.normalizeState({version:1,animal:'羊',name:'  '}).name,'羊');
  assert.equal(C.playerName('  星河  '),'星河');
  for(const name of ['', '  ', 'abcdefghijklmn', 'a\nb', 'a\u202eb']) assert.equal(C.playerName(name),null);
  assert.equal(C.playerName('🐉'.repeat(12)),'🐉'.repeat(12));
  let input,confirm,complete;
  const keyboard={onKeyboardInput:fn=>input=fn,onKeyboardConfirm:fn=>confirm=fn,onKeyboardComplete:fn=>complete=fn,
    offKeyboardInput:()=>input=null,offKeyboardConfirm:()=>confirm=null,offKeyboardComplete:()=>complete=null,showKeyboard:()=>{},hideKeyboard:()=>complete?.({})};
  const s=session({raw:{version:1},keyboard});
  s.click('菜单');s.click('修改名字');s.click('龙',true);input({value:'   '});confirm({value:'   '});s.refresh();s.click('保存名字');
  assert.ok(s.has('请输入 1–12 个字符，不能包含控制字符。'));
  s.click('   ');input({value:' 星河 '});confirm({value:' 星河 '});s.refresh();s.click('保存名字');
  assert.equal(s.saved().name,'星河');assert.ok(s.has('星河'));assert.equal(s.labels.filter(l=>l.text==='星河').length,1);assert.equal(s.has('生肖 · 龙'),false);
  assert.equal(s.label('星河').y,session({raw:{version:1,animal:'龙'}}).label('龙').y);
  assert.equal(C.normalizeState(JSON.parse(JSON.stringify(s.saved()))).name,'星河');
  assert.ok(session({raw:s.saved()}).has('星河'));
  s.click('菜单');s.click('手选生肖');s.click('羊');s.app.scrollBy(300,180,400);s.refresh();s.click('使用此配色');s.click('确认使用');
  assert.equal(s.saved().name,'星河');assert.equal(s.saved().animal,'羊');assert.ok(s.has('星河'));
  const long=session({raw:{version:1,animal:'羊',name:'十二生肖伙伴名字很长很长'}});
  assert.ok(long.label('十二生肖伙伴名字很长很长').left>=18);
});
test('Home displays zodiac quality independently from its cosmetic color', () => {
  for(const quality of ['普通','稀有','神奇','极品']) {
    const s=session({raw:{version:1,animal:'羊',color:'sakura',qualities:{羊:quality}}});
    assert.ok(s.has('羊'));assert.ok(s.has(quality));assert.equal(s.has('樱粉'),false);
  }
  assert.deepEqual(C.normalizeState({version:1,qualities:{羊:'无效',狗:'极品',不存在:'神奇'}}).qualities,{狗:'极品'});
  assert.ok(session({raw:{version:1,animal:'羊'}}).has('普通'));
});
test('Year/month derives zodiac without a day outside the actual spring-festival boundary', () => {
  const d='2026-12-09';
  assert.deepEqual(C.birthMonth(2024,1,d),{status:'ok',animal:'兔'});
  assert.deepEqual(C.birthMonth(2024,2,d),{status:'boundary',day:10});
  assert.deepEqual(C.birthMonth(2024,2,d,'before'),{status:'ok',animal:'兔'});
  assert.deepEqual(C.birthMonth(2024,2,d,'after'),{status:'ok',animal:'龙'});
  assert.deepEqual(C.birthMonth(2024,3,d),{status:'ok',animal:'龙'});
  assert.deepEqual(C.birthMonth(2026,2,'2026-02-08'),{status:'ok',animal:'蛇'});
  assert.equal(C.birthMonth(2026,2,'2026-02-08','after').status,'future');
  assert.equal(C.birthMonth(2026,12,'2026-11-30').status,'future');
  assert.equal(C.birthMonth(1939,12,d).status,'unsupported');
  assert.equal(C.birthMonth(2027,1,'2027-02-01').status,'unsupported');
  assert.equal(C.birthMonth(2025,null,d).status,'pending');
});
test('First visit: incomplete wheels cannot advance; choose spring-festival side, live tint, consent and reopen', () => {
  const s=session();s.click('开始');s.click('下一步');assert.ok(s.has('出生年月'));
  const {x,y}=s.label('2001年');s.app.scrollBy(24*35,x,y);s.refresh();assert.ok(s.has('2024年'));
  const m=s.label('5月');s.app.touchStart(m.x,m.y+44);s.app.touchMove(m.x,m.y+44+176);s.app.touchEnd(m.x,m.y+44+176);s.refresh();
  assert.ok(s.has('2月'));assert.ok(s.has('本月 10 日是春节，你出生在：'));
  s.click('下一步');assert.ok(s.has('出生年月'));
  s.click('春节前');s.click('下一步');assert.ok(s.has('本命生肖 · 兔'));
  const last=()=>s.pictures.find(im=>im.animal==='兔');assert.equal(last().id,'original');
  s.click('雾蓝');assert.equal(last().id,'mist');assert.equal(s.saved(),undefined);
  s.click('选定这位伙伴');s.click('返回调整');assert.equal(last().id,'mist');
  s.click('选定这位伙伴');s.click('确认领养');
  assert.equal(s.saved().animal,'兔');assert.equal(s.saved().color,'mist');
  assert.doesNotMatch(JSON.stringify(s.saved()),/2024|"birth"|"birthday"|"age"/);
  const reopened=session({raw:s.saved()});assert.ok(reopened.has('兔'));assert.equal(reopened.pictures[0].id,'mist');
});
test('Skip birth rolls into genuine manual selection; later change color without changing legacy steps/snapshot', () => {
  const s=session({width:360,height:780});s.click('开始');s.click('跳过 · 手选生肖');s.click('狗');s.click('星芋');
  s.click('选定这位伙伴');s.click('确认领养');assert.equal(s.saved().animal,'狗');assert.equal(s.saved().color,'taro');
  const old={version:1,animal:'鸡',demo:{today:2,days:{'2000-01-01':3000,'2000-01-02':930}},replay:{demo:{version:1,seed:20261209,animal:'虎',mode:'demo',total:100,train:0,timing:0}}};
  const t=session({raw:old});assert.ok(t.has('鸡'));assert.equal(t.pictures[0].id,'original');
  t.click('血缘');t.app.scrollBy(1000,180,400);t.refresh();t.click('更换配色');t.click('樱粉');t.click('使用此配色');t.click('确认使用');
  assert.deepEqual(t.saved().demo.days,old.demo.days);assert.equal(t.saved().demo.training.points,0);assert.deepEqual(t.saved().replay.demo,{...old.replay.demo,color:'original'});
  assert.equal(t.saved().color,'sakura');
});
test('Home hides the change shortcut while the menu allows choosing a favorite zodiac', () => {
  const s=session({width:360,height:675,top:32,bottom:23,raw:{version:1,animal:'羊'}});
  assert.equal(s.has('换生肖'),false);
  s.click('菜单');s.click('手选生肖');s.click('狗');s.app.scrollBy(300,180,400);s.refresh();s.click('使用此配色');s.click('确认使用');
  assert.equal(s.saved().animal,'狗');assert.equal(s.saved().name,'狗');assert.ok(s.has('狗'));assert.equal(s.has('换生肖'),false);
});
test('Home attribute plus buttons open training only while points remain', () => {
  const raw=realSave(8000,{animal:'狗'});
  for(let i=0;i<6;i++) {
    const s=session({raw});
    const plus=s.labels.filter(l=>l.text==='+');assert.equal(plus.length,6);
    s.tap(plus[i].x,plus[i].y);assert.ok(s.has('狗 · 可分配 2 点 · 每次加 1 点'));
  }
  const empty=session({raw:{version:1,animal:'狗'}});
  assert.equal(empty.labels.filter(l=>l.text==='+').length,0);
});
test('Training displays six values and hides upgrade controls after points are spent', () => {
  const s=session({raw:realSave(8000,{animal:'狗'})});
  s.click('赛事');s.click('开始');s.click('分配训练点 · 剩余 2');
  for(const label of C.ATTRIBUTES) assert.ok(s.has(label));
  for(const value of C.BASE_ATTRIBUTES) assert.ok(s.has(String(value)));
  assert.equal(s.labels.filter(l=>l.text==='+1').length,6);
  assert.equal(s.labels.filter(l=>l.text==='+1'&&l.color==='#b4a89a').length,1);
  assert.ok(s.has('运动获得'));
  s.click('+1');assert.deepEqual(s.saved().real.training.attributes,[1,0,0,0,0,0]);
  assert.ok(s.has('67'));
  s.click('+1');assert.equal(s.saved().real.training.points,0);
  assert.equal(s.labels.filter(l=>l.text==='+1').length,1);
  assert.equal(s.labels.filter(l=>l.text==='+1'&&l.color!=='#b4a89a').length,0);
  assert.ok(s.has('68'));s.tap(268,s.label('耐力').y);
  assert.deepEqual(s.saved().real.training.attributes,[2,0,0,0,0,0]);
});
test('菜单里的生肖皮肤只列出当前生肖的 12 款，可穿戴已获得款', () => {
  const s=session({raw:realSave(8000,{animal:'狗',skins:['狗-2'],worn:{狗:'狗-2'}})});
  s.click('菜单');s.click('生肖皮肤');
  assert.ok(s.has('生肖皮肤'));
  assert.ok(s.has('狗 · 已获得 1 / 12'));
  assert.equal(s.labels.filter(l=>['未获得','使用中','已获得'].includes(l.text)).length,12);
  assert.equal(s.has('鼠'),false);
  assert.ok(s.has('使用中'));
  assert.ok(s.has('玄冰'));
  assert.ok(s.labels.some(l=>l.text.includes('看广告有 20%')));
  s.click('未获得');
  assert.ok(s.has('属性加成'));
  assert.ok(s.labels.some(l=>l.text.includes('获取途径')));
  assert.ok(s.has('+30'));
  s.click('返回皮肤列表');
  assert.ok(s.has('狗 · 已获得 1 / 12'));
  assert.equal(s.saved().worn['狗'],'狗-2');

  const t=session({raw:realSave(8000,{animal:'狗',skins:['狗-2']})});
  t.click('菜单');t.click('生肖皮肤');t.click('已获得');
  assert.ok(t.has('穿上这套皮肤'));
  assert.ok(t.has('+30'));
  t.click('穿上这套皮肤');
  assert.equal(t.saved().worn['狗'],'狗-2');
  assert.ok(t.labels.some(l=>l.text.includes('已换上 狗·玄冰')));
  assert.ok(t.has('使用中'));
});

test('皮肤与签到弹框内容不越界，区块间距一致', () => {
  const bottomOf=h=>Math.max(12,(844-h)/2)+h;
  const lastOf=(labels,key)=>Math.max(...labels.filter(l=>l.text.includes(key)).map(l=>l.y));
  const s=session({raw:realSave(8000,{animal:'狗',skins:['狗-2']})});
  s.click('菜单');s.click('生肖皮肤');
  assert.ok(lastOf(s.labels,'签到第 7 天必得一款')+18<=bottomOf(510),'皮肤列表说明越界');
  s.click('未获得');
  assert.ok(lastOf(s.labels,'返回皮肤列表')+20<=bottomOf(520),'皮肤详情按钮越界');
  const ys=t=>s.labels.filter(l=>l.text===t).map(l=>l.y);
  const bonus=Math.max(...ys('属性加成'));
  const intro=s.labels.filter(l=>l.text.includes('独立设计外观')).map(l=>l.y);
  assert.ok(intro.length&&bonus-Math.max(...intro)>=14,'说明与属性标题过近');
  const gain=s.labels.filter(l=>l.text.includes('获取途径')).map(l=>l.y);
  assert.ok(gain.length&&Math.min(...gain)-bonus>=180,'属性区高度与获取途径间距异常');
  assert.ok(Math.max(...ys('返回皮肤列表'))-Math.max(...gain)>=10,'获取途径与按钮过近');
  const c=session({raw:realSave(8000,{animal:'狗'})});
  c.click('签到');
  assert.ok(lastOf(c.labels,'每 7 天一轮')+18<=bottomOf(436),'签到说明越界');
});

test('营地签到按钮打开七日签到，第七天发放稀有皮肤', () => {
  const s=session({raw:realSave(8000,{animal:'狗',checkin:{index:6,last:'2000-01-01'}})});
  s.click('签到');
  assert.ok(s.has('每日签到'));
  assert.ok(s.has('第 7 / 7 天 · ')&&s.has('今日可签到'));
  s.click('签到领取奖励');
  assert.ok(s.labels.some(l=>l.text.includes('第 7 天大奖：狗·')));
  assert.equal(s.saved().skins.length,1);
  assert.equal(s.saved().checkin.index,0);
  assert.ok(s.has('今日已签到'));
});
test('签到第一天发点心，且当天不能重复签', () => {
  const s=session({raw:realSave(8000,{animal:'狗'})});
  s.click('签到');s.click('签到领取奖励');
  assert.ok(s.labels.some(l=>l.text.includes('第 1 天签到成功')));
  assert.equal(s.saved().snacks[C.SNACKS[0]],1);
  assert.ok(s.has('今日已签到'));
});
test('穿戴皮肤后训练面板显示加成后的属性', () => {
  const s=session({raw:realSave(8000,{animal:'狗',skins:['狗-2'],worn:{狗:'狗-2'}})});
  s.click('赛事');s.click('开始');s.click('分配训练点 · 剩余 2');
  assert.ok(s.has('96'));assert.ok(s.has('149'));assert.ok(s.has('18'));
});
test('菜单音量设置分别调节游戏音乐与操作音效，重新进入仍读取上次数值', () => {
  const storage={'zodiac-five-days-v1':realSave(8000,{animal:'狗'})};
  const surface=mockCanvas();let frame;
  const roster={image:(animal,id)=>({state:'ready',image:{animal,id:id||'original',width:330,height:250}})};
  const boot=()=>{
    frame=null;
    const app=mount({canvas:surface.api,wx:{getStorageSync:key=>storage[key],setStorageSync:(key,value)=>{storage[key]=JSON.parse(JSON.stringify(value));}},width:390,height:844,density:1,intro:false,roster,devMode:false,raf:fn=>{frame=fn;}});
    frame();
    return app;
  };
  let app=boot();
  const click=label=>{const {x,y}=surface.label(label);app.tap(x,y);frame();};
  click('菜单');
  assert.ok(surface.label('音量设置'),'营地菜单需要音量设置入口');
  click('音量设置');
  assert.ok(surface.has('游戏音乐'));assert.ok(surface.has('操作音效'));
  assert.ok(surface.has('40%'));assert.ok(surface.has('70%'),'默认背景音乐 40%、交互音效 70%');
  assert.ok(surface.has('试音'));assert.ok(surface.has('恢复默认'));
  // 390×844 下设置弹框垂直居中：两条滑轨位于设计坐标 y=395 / y=475
  app.touchStart(354,395);app.touchEnd(354,395);frame();
  assert.ok(surface.has('100%'),'拖动滑块后音量即时生效');
  app.touchStart(36,475);app.touchEnd(36,475);frame();
  assert.ok(surface.has('0%'));
  assert.equal(storage['zodiac-audio-music'],1);
  assert.equal(storage['zodiac-audio-sfx'],0);
  click('恢复默认');
  assert.ok(surface.has('40%'));assert.ok(surface.has('70%'));
  assert.equal(storage['zodiac-audio-music'],.4);
  click('×');
  assert.equal(surface.has('游戏音乐'),false);
  app=boot();
  const reopen=label=>{const {x,y}=surface.label(label);app.tap(x,y);frame();};
  reopen('菜单');reopen('音量设置');
  assert.ok(surface.has('40%'));assert.ok(surface.has('70%'));
});
test('营地名牌与品质标签作为一组始终水平居中', () => {
  for(const name of ['龙','复古风格','一二三四五六七八九十十一']) {
    const s=session({raw:realSave(8000,{animal:'龙',name})});
    const label=s.labels.find(l=>l.text===name);
    assert.ok(label,`Missing name ${name}`);
    // 流体宽度下画布设计宽度是 LW，名牌与品质标签这一组应居中于 LW/2（取整误差允许 2.5px）
    const center=s.app.LW/2;
    assert.ok(Math.abs(label.left+(label.w+82)/2-center)<=2.5,`Off-center ${name}：组中心 ${label.left+(label.w+82)/2}，画布中心 ${center}`);
  }
});
test('训练面板可打开智慧说明，写清获取条件与作用', () => {
  const s=session({raw:realSave(8000,{animal:'狗'})});
  s.click('赛事');s.click('开始');s.click('分配训练点 · 剩余 2');
  const row=s.labels.filter(l=>l.text==='智慧').at(-1);
  s.tap(150,row.y);
  assert.ok(s.has('智慧说明'));
  assert.ok(s.has('如何获得（唯一途径：运动定制计划）'));
  assert.ok(s.labels.some(l=>l.text.includes('锁定计划')));
  assert.ok(s.labels.some(l=>l.text.includes('提前结束')));
  assert.ok(s.labels.some(l=>l.text.includes('满 30 分钟 +4')));
  assert.ok(s.labels.some(l=>l.text.includes('999')));
  assert.ok(s.labels.some(l=>l.text.includes('4.2')));
  s.click('返回');
  assert.ok(s.has('训练能力'));
});
test('Base attributes and saved allocations remain separate across zodiac and replay', () => {
  for(const animal of C.ZODIAC) assert.deepEqual(C.totalAttributes(animal,[2,0,1,0,0]),[68,143,165,0,6,12]);
  const state=C.normalizeState({version:1,animal:'鼠',demo:{training:{attributes:[2,0,1,0,0],points:0,claimed:[]}}});
  assert.deepEqual(state.demo.training.attributes,[2,0,1,0,0,0]);
  const snap=C.standardSnapshot({animal:state.animal,mode:'demo',total:0,train:0,timing:0,attributes:state.demo.training.attributes});
  const before=C.race(snap);
  state.animal='猪';
  assert.deepEqual(C.totalAttributes(state.animal,state.demo.training.attributes),[68,143,165,0,6,12]);
  assert.deepEqual(C.race(JSON.parse(JSON.stringify(snap))),before);
});
test('Home weekday follows Beijing time without displaying simulated steps', () => {
  const s=session({raw:{version:1,animal:'狗'},now:Date.parse('2026-12-09T15:59:59Z')});
  assert.ok(s.has('星期三'));assert.ok(s.has('今天'));assert.ok(s.has('自报估算 0 · 旧奖励 0'));
  assert.equal(s.has('演示第 1 / 5 日'),false);
  assert.ok(s.has('广告未配置'));assert.equal(s.has('同步 3,000 模拟步'),false);
  s.click('菜单');assert.equal(s.has('推进到下一演示日'),false);s.click('×');
  s.advance(1000);assert.ok(s.has('星期四'));
  const sunday=session({raw:{version:1,animal:'狗'},now:Date.parse('2026-12-12T16:00:00Z')});
  assert.ok(sunday.has('星期日'));
});
test('Fifteen-day real season updates at Beijing midnight and expires without changing its save', () => {
  const p={source:'wechat',seasonId:season.id,start:season.start,date:season.start,account:'a'.repeat(64),steps:8000};
  const raw=C.applyRealSync(C.normalizeState({version:1}),p);
  const s=session({raw,now:Date.parse('2026-12-09T15:59:59Z')});
  assert.ok(s.has('第 1 日 · 剩余 14天0时0分1秒'));
  s.advance(1000);assert.ok(s.has('第 2 日 · 剩余 13天23时59分59秒') || s.has('第 2 日 · 剩余 14天0时0分0秒'));
  s.click('记录');assert.ok(s.labels.some(x=>x.text.includes('第 2 日 · 剩余')));
  s.app.scrollBy(2000,180,400);s.refresh();assert.ok(s.has('2026-12-23'));assert.ok(s.has('—'));assert.ok(s.has('/ 15,000'));
  s.advance(Date.parse('2026-12-23T16:00:00Z')-Date.parse('2026-12-09T16:00:00Z'));
  s.app.scrollBy(-2000,180,400);s.refresh();
  assert.ok(s.has('赛季已结束'));s.click('生肖');assert.ok(s.has('赛季已结束'));
  assert.equal(raw.real.start,season.start);assert.equal(raw.real.days[season.start],8000);
});
test('Legacy saves and replays survive while simulated progress remains hidden', () => {
  const snap={version:1,seed:20261209,animal:'虎',mode:'demo',total:100,train:0,timing:0};
  const raw={version:1,demo:{today:4,days:{'2000-01-05':10000}},replay:{demo:snap}};
  const s=session({raw});assert.ok(s.has('赛季未配置'));
  s.click('菜单');assert.equal(s.has('推进到下一演示日'),false);s.click('×');
  s.click('血缘');s.app.scrollBy(1000,180,400);s.refresh();s.click('更换配色');s.click('樱粉');s.click('使用此配色');s.click('确认使用');
  assert.deepEqual(s.saved().demo.days,raw.demo.days);
  assert.deepEqual(C.race(C.normalizeState(s.saved()).replay.demo),C.race({...snap,color:'original'}));
  s.click('记录');assert.ok(s.has('赛季未配置 · 微信运动未同步'));
});
test('Real progress and legacy bonus match on home and records', () => {
  const raw=realSave(7500,{animal:'狗'});raw.real.bonus[season.start]=500;
  const s=session({raw});
  assert.ok(s.has('8,000'));assert.ok(s.has('自报估算 0 · 旧奖励 500'));
  assert.equal(C.normalizeState(raw).real.training.points,2);
  s.click('记录');assert.ok(s.has('8,000'));assert.ok(s.has('/ 8,000'));
  s.click('生肖');assert.ok(s.has('广告未配置'));
});
test('White Canvas UI runs at both phone sizes; all five slots, genuine records, unchanged rhythm and deterministic race replay', () => {
  for(const [width,height] of [[360,780],[390,844]]) {
    const s=session({width,height,raw:realSave(8000,{animal:'狗',color:'mint'})}), k=width/390;
    for(const name of ['生肖','记录','赛事','血缘','战报']) assert.ok(s.label(name,true).y>height-68*k);
    assert.ok(s.label('广告未配置').y<height-68*k);
    s.click('菜单');s.click('微信运动设置');assert.ok(s.has('微信运动连接'));
    s.click('×');assert.ok(s.has('可分配 2 点  ›'));
    s.click('记录');assert.ok(s.has('十五日记录'));assert.ok(s.has('8,000'));assert.ok(s.has('/ 8,000'));assert.ok(s.has('/ 9,500'));assert.ok(s.has('—'));
    s.click('赛事');s.click('开始');s.click('分配训练点 · 剩余 2');s.click('+1');s.click('×');s.click('坡道');s.click('锁定快照 · 开始比赛');
    assert.ok(s.has('出发编号'));assert.ok(s.has('0.00s'));assert.equal(s.has('血缘'),false);
    assert.equal(s.pictures.length,12);assert.ok(s.pictures.every(im=>C.ZODIAC.includes(im.animal)));
    assert.ok(s.pictures.some(im=>im.animal==='狗'&&im.id==='mint'));
    s.advance(C.START_WINDOW+45000);assert.ok(s.has('第 3 段 / 冲刺'));
    s.click('跳过 ›');assert.equal(s.saved().replay.real.noQi,true);assert.equal(s.saved().replay.real.color,'mint');s.click('查看完整排名');
    const lines=()=>s.labels.filter(({text})=>/^(0[1-9]|1[0-2])$|\d\.\d+s/.test(text)).map(l=>l.text);
    const results=lines();assert.equal(results.length,36);
    s.click('查看赛后战报');assert.deepEqual(lines(),results);
    s.click('复看整场比赛');s.advance(65000);s.click('查看完整排名');assert.deepEqual(lines(),results);
  }
});
test('Home fits without scrolling and retains working controls across safe viewports', () => {
  for(const [width,height,top,bottom] of [[360,675,32,23],[320,568,20,0],[390,844,0,0],[844,390,0,0]]) {
    const s=session({width,height,top,bottom,raw:{version:1}});
    const button=s.label('广告未配置'), nav=s.label('血缘',true);
    assert.ok(button.y<nav.y);
    s.app.touchStart(width/2,height/2);s.app.touchMove(width/2,height/2-100);s.app.touchEnd(width/2,height/2-100);s.refresh();
    assert.equal(s.label('广告未配置').y,button.y);
    assert.equal(s.label('血缘',true).y,nav.y);
    s.click('广告未配置');assert.ok(s.has('广告未配置，不发放奖励'));assert.equal(s.has('同步 3,000 模拟步'),false);
  }
});
test('Tints keep transparency, eyes, outline and performance; live standings converge to frozen results', () => {
  const {tintPixels}=require('../src/art');
  const colors=new Uint8ClampedArray([0,0,0,0,12,12,12,255,254,254,254,255,238,102,40,204]);
  const next=tintPixels(colors.slice(),4,1,'龙','mist');
  assert.deepEqual(next.slice(0,12),colors.slice(0,12));assert.notDeepEqual(next.slice(12,15),colors.slice(12,15));assert.equal(next[15],204);
  const r=C.race(C.snapshot({animal:'龙',color:'mist',mode:'demo',total:300,train:0,timing:2}));
  const same=C.race({...r.snapshot,color:'sakura'});
  assert.deepEqual(r.ranks.map(x=>[x.id,x.splits]),same.ranks.map(x=>[x.id,x.splits]));
  assert.notDeepEqual(C.liveStandings(r,400).map(x=>x.number),C.liveStandings(r,6800).map(x=>x.number));
  assert.deepEqual(C.liveStandings(r,r.duration).map(x=>x.runner.id),r.ranks.map(x=>x.id));
});
test('All 12 runtime PNGs are RGBA assets; web bundle embeds exact copies; native paths map to the 12 IDs', () => {
  const fs=require('node:fs'),path=require('node:path');
  const { IDS,makeRoster }=require('../src/art'), {build,output}=require('../tools/build-offline');
  const text=fs.readFileSync(output,'utf8');assert.equal(text,build());
  assert.doesNotMatch(text,/<(script|link|img)\b[^>]*(src|href)\s*=/i);
  const same=JSON.parse(/^const PNGS = (.+);$/m.exec(text)[1]);
  assert.equal(new Set(IDS).size,12);assert.equal(IDS.length,C.ZODIAC.length);
  const images=[];const roster=makeRoster({makeImage:()=>{const img={};images.push(img);return img;}});
  IDS.forEach((id,i)=>{
    const png=fs.readFileSync(path.join(__dirname,'..','assets','zodiac',id+'.png'));
    assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(png[25],6);
    assert.ok(png.readUInt32BE(16)>250);assert.ok(png.readUInt32BE(20)>230);
    assert.deepEqual(Buffer.from(same[id].split(',')[1],'base64'),png);
    assert.equal(images[i].src,`assets/zodiac/${id}.png`);images[i].onload();
    assert.equal(roster.image(C.ZODIAC[i],'original').image,images[i]);
  });
});
test('Offline HTML plays via browser pointer bindings even when getting or writing storage is denied', () => {
  const fs=require('node:fs'), vm=require('node:vm'), { output }=require('../tools/build-offline');
  const inline=fs.readFileSync(output,'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  for(const kind of ['get','set']) {
    const s=mockCanvas(), notice={textContent:''}, events={};let frame,resize, now=Date.parse('2026-12-09T10:00Z');
    Object.assign(s.api,{getBoundingClientRect:()=>({left:0,top:0,width:390,height:844}),addEventListener:(name,fn)=>{events[name]=fn;},setPointerCapture(){}});
    const window={devicePixelRatio:1,__zodiacDevMode:false,PointerEvent:function(){},addEventListener:(name,fn)=>{events['win:'+name]=fn;if(name==='resize')resize=fn;},get localStorage(){
      if(kind==='get')throw Error('get denied');return {getItem:()=>null,setItem:()=>{throw Error('set denied');}};
    }};
    vm.runInNewContext(inline,{
      document:{querySelector:selector=>selector==='canvas'?s.api:notice,addEventListener(){}},location:{protocol:'file:'},window,
      Image:class{set src(value){assert.match(value,/^data:image\/png;base64,/);this.width=388;this.height=305;this.onload();}},
      requestAnimationFrame:fn=>{frame=fn;},Date:class extends Date{static now(){return now;}},console:{error:e=>{throw e;}}
    });
    const click=(label,last=false)=>{const {x,y}=s.label(label,last);const e={clientX:x,clientY:y,pointerId:1,button:0};events.pointerdown(e);events.pointerup(e);frame();};
    frame();now+=3000;frame();click('开始运动');click('直接手选生肖');click('龙');click('选定这位伙伴');click('确认领养');
    assert.match(notice.textContent,/仍可完整试玩/);
    click('广告未配置');assert.equal(s.has('同步 3,000 模拟步'),false);now+=10000;frame();
    assert.ok(s.has('广告未配置，不发放奖励'));
    resize();frame();assert.ok(s.has('广告未配置'));
    click('赛事');click('开始');click('锁定快照 · 开始比赛');now+=65000;frame();click('查看完整排名');assert.ok(s.has('终点排名 / 分段耗时'));
    click('战报');click('复看整场比赛');now+=65000;frame();click('查看完整排名');assert.ok(s.has('终点排名 / 分段耗时'));
  }
});

test('Developer mode launches by default on every entry and is labelled', () => {
  const surface=mockCanvas(), storage={};let frame;
  mount({canvas:surface.api,wx:{getStorageSync:key=>storage[key],setStorageSync:(key,value)=>{storage[key]=JSON.parse(JSON.stringify(value));}},width:390,height:844,density:1,intro:false,raf:fn=>{frame=fn;}});
  frame();
  assert.ok(surface.has('开发者模式'), surface.labels.map(l=>l.text).join('|'));
  assert.ok(surface.has('训练能力'));
  assert.equal(surface.has('直接手选生肖'),false);
});
test('Refresh shows two-second loading, then login with five hopping zodiacs and start button', () => {
  let now=Date.parse('2026-12-09T10:00Z'),frame;
  const surface=mockCanvas();
  const roster={image:(animal,id)=>({state:'ready',image:{animal,id:id||'original',width:330,height:250}})};
  const app=mount({canvas:surface.api,wx:{getStorageSync:()=>null,setStorageSync(){}},width:390,height:844,density:1,roster,devMode:false,raf:fn=>{frame=fn;}});
  const at=fn=>{const old=Date.now;Date.now=()=>now;try{return fn();}finally{Date.now=old;}};
  const refresh=()=>at(()=>frame());
  const click=label=>{const {x,y}=surface.label(label);at(()=>app.tap(x,y));refresh();};
  refresh();
  assert.ok(surface.fills.includes('#333'));
  assert.equal(surface.fills.includes('#fff'),false);
  assert.equal(surface.has('吗？'),false);
  now+=1000;refresh();
  assert.ok(surface.fills.includes('#fff'));assert.equal(surface.has('吗？'),false);
  now+=999;refresh();assert.equal(surface.has('吗？'),false);
  now+=1;refresh();
  ['你','运动','了','吗？'].forEach(part=>assert.ok(surface.has(part),'Missing '+part));
  assert.ok(surface.has('开始运动'));
  assert.equal(surface.pictures.length,5);
  now+=600;refresh();
  const moved=surface.pictures.length;assert.equal(moved,5);
  click('开始运动');
  assert.ok(surface.has('直接手选生肖'));
});

test('Each of the 12 originals has two pupil masks, blinks, looks around, and draws to the same height without distortion', () => {
  const { sprite, eyePose }=require('../src/art');
  const geometry=require('../src/eyes');
  const dimensions=[[330,242],[332,278],[322,239],[313,292],[388,305],[295,254],[351,266],[326,266],[335,259],[328,303],[335,284],[332,254]];
  assert.equal(geometry.length,12);
  for(const [i,animal] of C.ZODIAC.entries()) {
    const [width,height]=dimensions[i];
    assert.equal(geometry[i].length,2);
    for(const [l,t,r,b,px,py,radius,path] of geometry[i]) {
      assert.ok(l<px && px<r && t<py && py<b && r<width && b<height && radius>0);
      assert.ok(path.length>30);
    }
    const time=(3400+(i%5)*310)*2-i*417-890;
    assert.ok(eyePose(animal,time+90).blink>.95);
    assert.equal(eyePose(animal,time+500).blink,0);
    assert.notEqual(eyePose(animal,0).x,eyePose(animal,760).x);
    const frames=[];
    const ctx=new Proxy({drawImage:(_img,...coords)=>frames.push(coords),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})});
    sprite(ctx,195,169,86,animal,time+90,'original',{image:()=>({image:{width,height}})});
    assert.equal(frames.length,1);assert.equal(frames[0][3],76);assert.ok(Math.abs(frames[0][2]/76-width/height)<1e-9);
  }
});

test('Four, eight and twelve runners are unique, deterministic; old four-runner cast and split times stay unchanged', () => {
  const data={animal:'马',color:'mint',mode:'demo',total:300,train:1,timing:1};
  const legacy=C.race(C.snapshot(data));
  assert.deepEqual(legacy.runners.map(r=>r.animal),['马','马','虎','兔']);
  assert.deepEqual(legacy.runners[0].splits,[3059,3268,3405]);
  for(const field of C.FIELDS) {
    const snap=C.snapshot({...data,field});
    const r=C.race(snap);assert.equal(r.runners.length,field);
    assert.equal(new Set(r.runners.map(r=>r.id)).size,field);assert.equal(r.runners[0].animal,'马');
    assert.ok(r.runners.every(q=>C.ZODIAC.includes(q.animal)));
    assert.deepEqual(r,C.race(JSON.parse(JSON.stringify(snap))));
    assert.deepEqual(C.liveStandings(r,r.duration).map(q=>q.runner.id),r.ranks.map(q=>q.id));
  }
  const full=C.race(C.snapshot({...data,field:12}));
  assert.equal(full.runners.length,12);
  const casts=Array.from({length:30},(_,i)=>{const x=C.race(C.snapshot({...data,field:12,laneSeed:1000+i*7919}));return {size:x.runners.length,distinct:new Set(x.runners.map(r=>r.animal)).size,ids:new Set(x.runners.map(r=>r.id)).size};});
  assert.ok(casts.every(c=>c.size===12&&c.ids===12));
  assert.ok(casts.filter(c=>c.distinct<12).length>=27,'多数比赛应出现重复生肖');
  assert.ok(new Set(casts.map(c=>c.distinct)).size>1,'不同场次阵容应有变化');
  const coats=C.race(C.snapshot({...data,field:12,laneSeed:777})).runners.slice(1).map(r=>r.coat);
  assert.ok(coats.every(c=>['original','sakura','mint','mist','taro'].includes(c)));
  assert.ok(new Set(coats).size>=3,'对手应出现多种配色');
  assert.ok(coats.filter(c=>c!=='original').length>=coats.length-3,'对手不应全是原皮肤');
  assert.equal(C.race(C.snapshot({...data,field:99})).runners.length,4);
});
test('An overtake cue requires a real behind-to-ahead crossing; no cue is invented while always leading', () => {
  const base={animal:'鼠',mode:'demo',total:300,field:12,timing:1};
  const r=C.race(C.snapshot({...base,train:1})), cues=C.overtakeCues(r);
  assert.ok(cues.length>=1);assert.ok(C.ZODIAC.includes(cues[0].animal));
  const e=cues[0], player=r.runners[0], rival=r.runners.find(w=>w.id===e.rival);
  assert.ok(C.position(player,e.at-40).progress<C.position(rival,e.at-40).progress);
  assert.ok(C.position(player,e.at).progress>C.position(rival,e.at).progress);
  assert.deepEqual(C.overtakeCues({runners:[{id:'you',splits:[900,900,900],ms:2700},{id:'other',splits:[1000,1000,1000],ms:3000}]}),[]);
});
test('Twelve-runner Canvas: countdown, actual jump, and skip/podium/replay agree with frozen rankings', () => {
  for(const [width,height] of [[360,780],[390,844]]) {
    const s=session({width,height,raw:{version:1,animal:'鼠',train:1,timing:1,demo:{today:2,days:{'2000-01-01':3000,'2000-01-02':3000,'2000-01-03':3000}}}});
    s.click('赛事');s.click('开始');assert.ok(s.has('本地练习 · 虚拟对手 / 12 道'));s.click('锁定快照 · 开始比赛');
    assert.ok(s.has('起跑线就位'));assert.ok(s.has('0.00s'));assert.equal(s.pictures.length,12);
    assert.equal(s.pictures.length,12);assert.ok(s.pictures.every(im=>C.ZODIAC.includes(im.animal)));
    s.advance(C.START_WINDOW+170);assert.ok(s.has('开跑！'));assert.ok(s.has('0.17s'));
    const runner=C.race(C.standardSnapshot({animal:'鼠',mode:'real',total:0,train:1,timing:1,attributes:[0,0,0,0,0]})).runners[0];
    const jump=require('../src/race-motion').jumpEvents(runner)[1];
    s.advance((jump.takeoff+jump.crossing)/2-170);assert.ok(s.has('你的生肖 · 跟踪'));assert.ok(s.has('低障碍'));assert.ok(s.has('起跳')||s.has('跨越'));
    s.click('跳过 ›');s.advance(1750);
    const rank=C.race(s.saved().replay.real).ranks;
    assert.equal(s.saved().replay.real.field,12);assert.ok(s.has('前三名颁奖'));
    for(const label of ['冠军','亚军','季军'])assert.ok(s.has(label));
    assert.deepEqual(s.pictures.map(im=>im.animal),[rank[0].animal,rank[1].animal,rank[2].animal]);
    s.click('查看完整排名');assert.ok(s.has('12'));assert.ok(s.has('终点排名 / 分段耗时'));
    const results=s.labels.filter(l=>/^\d{2}$|\d\.\d+s/.test(l.text)).map(l=>l.text);
    s.click('查看赛后战报');s.click('复看整场比赛');s.advance(C.START_WINDOW+62000);assert.ok(s.has('前三名颁奖'));
    s.click('查看完整排名');assert.deepEqual(s.labels.filter(l=>/^\d{2}$|\d\.\d+s/.test(l.text)).map(l=>l.text),results);
  }
});

test('Short safe-area race and podium keep controls separated and hit their visible positions after resize', () => {
  for(const [width,height,top,bottom] of [[390,500,24,20],[360,520,30,24],[430,460,12,18]]) {
    const s=session({width,height,top,bottom,raw:{version:1,animal:'鼠'}});
    s.click('赛事');s.click('开始');s.app.scrollBy(800,width/2,height/2);s.refresh();s.click('锁定快照 · 开始比赛');
    const skip=s.label('跳过 ›'), cue=s.label('起跑线就位'), caption=s.label('起跑全宽');
    assert.ok(skip.y<caption.y-40);assert.ok(cue.y<caption.y-40);
    s.tap(skip.x,skip.y);s.advance(1750);
    const title=s.label('前三名颁奖'), subtitle=s.labels.find(l=>l.text.includes('个生肖完赛'));
    const ranking=s.label('查看完整排名');
    assert.equal(s.labels.some(l=>l.text.includes('唉，这次有点遗憾')),false);
    assert.ok(title.y<subtitle.y);assert.ok(subtitle.y<s.label('冠军').y);
    assert.ok(s.label('季军').y<ranking.y-15);
    assert.ok(s.label('重播本场').y<height-bottom);assert.ok(s.label('查看赛后战报').y<height-bottom);
    s.click('重播本场');assert.ok(s.has('跳过 ›'));
    s.app.resize({width:360,height:480,top:20,bottom:20});s.refresh();s.click('跳过 ›');s.advance(1750);
    s.click('查看完整排名');assert.ok(s.has('终点排名 / 分段耗时'));
  }
});

test('颁奖展示统一庆祝气泡，重播与跳过保留成绩',()=>{
  const s=session({raw:{version:1,animal:'鼠'}});
  s.click('赛事');s.click('开始');s.app.scrollBy(800,195,422);s.refresh();s.click('锁定快照 · 开始比赛');
  s.click('跳过 ›');
  const saved=structuredClone(s.saved().replay.real),ranks=C.race(saved).ranks;
  for(const time of [1000,1800,1800,1800]) {
    s.advance(time);
    const bubble=s.label('一起庆祝！');
    assert.equal(s.labels.filter(l=>l.text==='一起庆祝！').length,1);
    assert.equal(bubble.color,'#000000');assert.equal(s.fills[bubble.fillIndex-1],'#ffffff');
    assert.deepEqual(s.pictures.map(im=>im.animal),ranks.slice(0,3).map(r=>r.animal));
    for(const words of ['太棒啦，冠军！','好开心，第二名！','耶，站上领奖台！'])assert.equal(s.has(words),false);
  }
  assert.equal(s.labels.some(l=>l.text.includes('唉，这次有点遗憾')),false);
  s.click('重播本场');s.click('跳过 ›');
  assert.deepEqual(s.saved().replay.real,saved);
  s.click('查看完整排名');assert.ok(s.has('终点排名 / 分段耗时'));
});

test('Sprint pace accelerates from 0.77× to 1.47× without changing splits, finish order, or old replay motion', () => {
  const snap=C.snapshot({animal:'鼠',mode:'demo',total:300,field:12,train:1,timing:1});
  const r=C.race(snap), oldSnap={...snap};delete oldSnap.sprint;
  const old=C.race(oldSnap), player=r.runners[0], start=player.splits[0]+player.splits[1], len=player.splits[2];
  assert.equal(snap.sprint,1);
  const t=u=>C.position(player,start+u*len);
  assert.equal(t(0).progress,2/3);
  assert.equal(t(1).progress,1);
  assert.equal(t(1).phase,3);
  assert.deepEqual([.08,.4,.7,.91].map(x=>t(x).pace.rate.toFixed(2)),['0.77','0.85','1.08','1.47']);
  assert.ok(t(.73).progress-t(.71).progress>t(.27).progress-t(.25).progress);
  for(const boundary of [.24,.58,.82])assert.ok(t(boundary+.000001).progress-t(boundary-.000001).progress<.000002);
  assert.equal(C.position(old.runners[0],start+.5*len).progress,2.5/3);
  assert.equal(r.duration,old.duration);
  assert.deepEqual(r.ranks.map(x=>[x.id,x.ms,x.splits]),old.ranks.map(x=>[x.id,x.ms,x.splits]));
  for(const c of C.overtakeCues(r)) {
    const rival=r.runners.find(x=>x.id===c.rival);
    assert.ok(C.position(player,c.at-2).progress<C.position(rival,c.at-2).progress);
    assert.ok(C.position(player,c.at+2).progress>C.position(rival,c.at+2).progress);
  }
});
test('Standard broadcast at both portrait sizes survives resize and waits for the last finisher', () => {
  const {cameraPlan}=require('../src/race-camera'), {FINISH_HOLD}=require('../src/race-motion');
  for(const [width,height] of [[360,780],[390,844]]) {
    const s=session({width,height,raw:{version:1,animal:'鼠',train:1,timing:1,field:4,demo:{today:2,days:{'2000-01-01':3000,'2000-01-02':3000,'2000-01-03':3000}}}});
    s.click('赛事');s.click('开始');s.click('锁定快照 · 开始比赛');
    const r=C.race(C.standardSnapshot({animal:'鼠',mode:'real',total:0,train:1,timing:1,attributes:[0,0,0,0,0],skills:[]})), plan=cameraPlan(r);
    let now=0;
    const seek=t=>{const to=C.START_WINDOW+t;s.advance(to-now);now=to;};
    seek(1380);assert.ok(s.has('起跑跟随'));assert.ok(s.has('1.38s'));
    seek(5160);assert.ok(s.has('领先组跟拍'));assert.ok(s.has('5.16s'));
    s.app.resize({width:width===390?360:390,height:height===844?780:844});s.refresh();
    assert.ok(s.has('领先组跟拍'));assert.ok(s.has('5.16s'));
    seek(20680);assert.ok(s.has('你的生肖 · 跟踪'));assert.ok(s.has('你 · 鼠'));
    seek(plan.sprint+680);assert.ok(s.has('冲刺跟拍'));
    seek(r.ranks[0].ms-1);assert.ok(s.has('终点广角 · 锁定'));assert.ok(s.has('已冲线 0 / 12'));
    seek(r.ranks[0].ms+160);if(r.ranks[0].id==='you')assert.ok(s.has(`你用时 ${(r.runners[0].ms/1000).toFixed(2)}s`));
    seek(r.duration-1);assert.ok(s.has('已冲线 11 / 12'));assert.equal(s.saved().replay,undefined);
    seek(r.duration);assert.ok(s.has('已冲线 12 / 12'));assert.ok(s.has('全员完赛，即将结算。'));
    seek(r.duration+FINISH_HOLD+1700);assert.ok(s.has('前三名颁奖'));const saved=s.saved().replay.real;assert.ok(Number.isInteger(saved.track)&&saved.track>=0&&saved.track<5);assert.ok(Number.isInteger(saved.laneSeed));assert.deepEqual({...saved,track:undefined,laneSeed:undefined},{...r.snapshot,track:undefined,laneSeed:undefined});
    s.click('查看完整排名');
    const lines=()=>s.labels.filter(({text})=>/^(0[1-9]|1[0-2])$|\d\.\d+s/.test(text)).map(l=>l.text);
    const normal=lines();assert.equal(normal.length,36);
    s.click('重播同一快照');s.click('跳过 ›');s.click('查看完整排名');assert.deepEqual(lines(),normal);
  }
});
