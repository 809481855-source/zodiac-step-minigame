const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core');

test('十二生肖各有三个不同的固定技能',()=>{
  const names=C.ZODIAC.flatMap(animal=>C.fixedSkills(animal).map(skill=>skill.name));
  assert.equal(names.length,36);
  assert.equal(new Set(names).size,36);
});

test('旧存档迁移及领养记录',()=>{
  let state=C.normalizeState({version:1,animal:'虎',adopted:true});
  assert.deepEqual(state.lineage,['虎']);
  assert.deepEqual(state.skills,[]);
  state=C.recordAdoption(state,'兔');
  assert.deepEqual(state.lineage,['虎','兔']);
  assert.deepEqual(C.normalizeState(state).lineage,['虎','兔']);
});

test('任务奖励可习得任意非本命技能并允许重复叠加',()=>{
  let state=C.normalizeState({version:1,animal:'虎'});
  state.demo.exercise.plan={sport:'跑步',minutes:30,date:'2000-01-01'};
  state=C.completeExercise(state,'demo','2000-01-01',()=>0);
  assert.deepEqual(state.skills,['灵巧起步']);
  assert.deepEqual(C.normalizeState(state).skills,['灵巧起步']);
  state={...state,skills:[...state.skills,'灵巧起步','灵巧起步']};
  assert.deepEqual(C.normalizeState(state).skills,['灵巧起步','灵巧起步','灵巧起步']);
  assert.deepEqual(C.skillBonus('虎',state.skills),[120+3*120,120,120]);
});

test('更换生肖后新本命技能不会与本命固定技能重复叠加',()=>{
  const state=C.normalizeState({version:1,animal:'虎',skills:['灵巧起步','山林突进']});
  const next=C.recordAdoption(state,'鼠');
  assert.deepEqual(next.skills,['山林突进']);
  assert.deepEqual(C.skillBonus('鼠',next.skills),[120,240,120]);
});

test('奖励池排除本命技能，习得技能按所属路段累加',()=>{
  const own=C.fixedSkills('虎').map(skill=>skill.name);
  const pool=C.learnableSkills('虎');
  assert.equal(pool.length,C.SKILL_CATALOG.length-3);
  own.forEach(name=>assert.equal(pool.includes(name),false));
  assert.deepEqual(C.skillBonus('兔',['山林突进','王者飞跃','登山诀窍']),[120,120+120+100,120+120]);
  assert.deepEqual(C.skillBonus('兔',['登山诀窍','王者飞跃','山林突进']),[120,120+120+100,120+120]);
});

test('智慧只能由运动计划完美完成获得并自动加点',()=>{
  const run=(minutes,start,end)=>{
    let state=C.normalizeState({version:1,animal:'虎'});
    state.demo.exercise.plan={sport:'跑步',minutes,date:'2000-01-01',start,end};
    return C.completeExercise(state,'demo','2000-01-01',()=>0).demo.training.attributes;
  };
  assert.equal(run(30,0,1800000)[3],4);
  assert.equal(run(59,0,3540000)[3],4);
  assert.equal(run(60,0,3600000)[3],6);
  assert.equal(run(90,0,5400000)[3],8);
  assert.equal(run(120,0,7200000)[3],8);
  assert.equal(run(30,0,1799999)[3],0);
  assert.equal(run(30,0,900000)[3],0);
  assert.equal(run(20,0,1200000)[3],0);
});

test('属性上限统一 999、不能手动分配智慧，重复获得不越界',()=>{
  const state=C.normalizeState({version:1,demo:{training:{attributes:[0,0,0,999,0,0],points:3}}});
  assert.equal(state.demo.training.attributes[3],999);
  assert.strictEqual(C.allocate(state.demo.training,C.WISDOM),state.demo.training);
  assert.equal(C.allocate(state.demo.training,0).points,2);
  assert.equal(C.normalizeState({version:1,demo:{training:{attributes:[0,0,0,300000,0,0]}}}).demo.training.attributes[3],999);
  let capped=state;
  for(let i=0;i<3;i++) {
    capped.demo.exercise.plan={sport:'跑步',minutes:90,date:'2000-01-01',start:0,end:5400000};
    capped=C.completeExercise(capped,'demo','2000-01-01',()=>0);
  }
  assert.equal(capped.demo.training.attributes[3],999);
});

test('智慧越高技能释放间隔越短、比赛更快',()=>{
  const data={animal:'虎',mode:'demo',total:0,train:0,timing:0,skills:[]};
  const run=wisdom=>{const attributes=[0,0,0,0,0,0];attributes[3]=wisdom;return C.race(C.standardSnapshot({...data,attributes})).runners[0];};
  const times=[0,20,60].map(wisdom=>run(wisdom).ms);
  assert.ok(times[1]<times[0] && times[2]<times[1]);
  assert.ok(C.skillInterval(0)>C.skillInterval(20) && C.skillInterval(20)>C.skillInterval(60));
  const noSkill=C.race(C.standardSnapshot({...data,skills:undefined,attributes:[0,0,0,60,0,0]})).runners[0];
  assert.ok(run(60).ms<noSkill.ms);
});


test('习得技能越多比赛用时越短，且上限内可无限叠加',()=>{
  const data={animal:'虎',mode:'demo',total:0,train:0,timing:0,attributes:[0,0,0,0,0]};
  const times=Array.from({length:4},(_,i)=>C.race(C.standardSnapshot({...data,skills:Array(i*10).fill('灵巧起步')})).runners[0].ms);
  for(let i=1;i<times.length;i++) assert.ok(times[i]<times[i-1]);
  const capped=C.race(C.standardSnapshot({...data,skills:Array(C.SKILL_LIMIT).fill('灵巧起步')})).runners[0];
  assert.deepEqual(capped.splits.slice(1),C.race(C.standardSnapshot({...data,skills:Array(60).fill('灵巧起步')})).runners[0].splits.slice(1));
  assert.ok(capped.ms>0);
});

test('技能锁定在新比赛快照，旧回放结果不变',()=>{
  const data={animal:'虎',mode:'demo',total:0,train:0,timing:0,attributes:[]};
  const old=C.standardSnapshot(data);
  const original=C.race(old);
  const fresh=C.standardSnapshot({...data,skills:['疾风诀窍']});
  const result=C.race(fresh);
  assert.deepEqual(fresh.skillBonus,[220,120,120]);
  assert.ok(result.runners[0].ms<original.runners[0].ms);
  assert.deepEqual(C.race(JSON.parse(JSON.stringify(old))),original);
  assert.deepEqual(C.race(JSON.parse(JSON.stringify(fresh))),result);
});
