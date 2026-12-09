const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../src/simulation');

test('模拟计步暂停、恢复、跨日和重新进入不补步',()=>{
  const start=Date.parse('2026-12-09T15:59:58Z');
  const s=S.createSimulation(null,start);
  S.startSeason(s,start);
  S.setRunning(s,true,start);
  assert.equal(S.advance(s,start+999),false);
  assert.equal(S.advance(s,start+1000),true);
  assert.equal(S.advance(s,start+1000),false);
  assert.equal(S.advance(s,start+2000),true);
  assert.deepEqual(s.days,{'2026-12-09':1,'2026-12-10':1});
  S.setRunning(s,false,start+2000);
  assert.equal(S.advance(s,start+100000),false);
  const reopened=S.createSimulation(JSON.parse(JSON.stringify(s)),start+100000);
  assert.equal(reopened.running,false);
  S.setRunning(reopened,true,start+100000);
  assert.equal(S.advance(reopened,start+105000),true);
  assert.equal(reopened.days['2026-12-10'],6);
});

test('卡顿累计完整秒数并保留余量，暂停时结算前台时间',()=>{
  const start=Date.parse('2026-12-09T00:00:00Z');
  const s=S.createSimulation(null,start);
  S.startSeason(s,start);
  S.setRunning(s,true,start);
  assert.equal(S.advance(s,start+3500),true);
  assert.equal(s.days['2026-12-09'],3);
  assert.equal(S.advance(s,start+3999),false);
  S.setRunning(s,false,start+4100);
  assert.equal(s.days['2026-12-09'],4);
  S.setRunning(s,true,start+10000);
  assert.equal(S.advance(s,start+10899),false);
  assert.equal(S.advance(s,start+10900),true);
  assert.equal(s.days['2026-12-09'],5);
});

test('卡顿跨北京时间午夜按完整秒的结束时刻拆分',()=>{
  const start=Date.parse('2026-12-09T15:59:57.500Z');
  const s=S.createSimulation(null,start);
  S.startSeason(s,start);
  S.setRunning(s,true,start);
  S.advance(s,start+5000);
  assert.deepEqual(s.days,{'2026-12-09':2,'2026-12-10':3});
  const midnight=Date.parse('2026-12-09T15:59:59Z');
  const exact=S.createSimulation(null,midnight);
  S.startSeason(exact,midnight);
  S.setRunning(exact,true,midnight);
  S.advance(exact,midnight+1000);
  assert.deepEqual(exact.days,{'2026-12-10':1});
});

test('跨赛季边界只记录有效日期并结算各日奖励',()=>{
  const start=Date.parse('2026-12-23T15:59:58Z');
  const s=S.createSimulation({start:'2026-12-09',days:{'2026-12-23':14999}},start);
  S.setRunning(s,true,start);
  S.advance(s,start+5000);
  assert.deepEqual(s.days,{'2026-12-23':15000});
  assert.equal(s.training.points,2);
  assert.equal(S.advance(s,start+6000),false);
});

test('系统时间回拨后重设起点且保留已累计余量',()=>{
  const start=Date.parse('2026-12-09T00:00:00Z');
  const s=S.createSimulation(null,start);
  S.startSeason(s,start);
  S.setRunning(s,true,start);
  S.advance(s,start+500);
  assert.equal(S.advance(s,start-1000),false);
  assert.equal(S.advance(s,start-500),true);
  assert.equal(s.days['2026-12-09'],1);
});

test('模拟达标奖励独立且只领取一次',()=>{
  const now=Date.parse('2026-12-09T00:00:00Z');
  const s=S.createSimulation({start:'2026-12-09',days:{'2026-12-09':7999}},now);
  S.setRunning(s,true,now);
  S.advance(s,now+1000);
  assert.equal(s.training.points,2);
  S.advance(s,now+2000);
  assert.equal(S.createSimulation(s,now+2000).training.points,2);
});

test('无存档不自动开赛，主动开赛按北京时间并可重开',()=>{
  const now=Date.parse('2026-12-09T16:00:00Z');
  const s=S.createSimulation(null,now);
  assert.equal(s.start,'');
  S.setRunning(s,true,now);
  assert.equal(s.running,false);
  S.startSeason(s,now);
  assert.equal(s.start,'2026-12-10');
  s.days['2026-12-10']=8000;
  S.startSeason(s,now+86400000);
  assert.equal(s.start,'2026-12-11');
  assert.deepEqual(s.days,{});
  assert.equal(s.training.points,0);
});

test('旧存档保留，赛季截止后不可再计步且不影响真实数据',()=>{
  const C=require('../src/core');
  const now=Date.parse('2026-12-23T15:59:59Z');
  const real={id:'real',start:'2026-12-09',days:{'2026-12-23':42}};
  const before=JSON.stringify(real);
  const s=S.createSimulation({start:'2026-12-09',days:{'2026-12-23':14999}},now);
  assert.equal(s.days['2026-12-23'],14999);
  S.setRunning(s,true,now);
  S.advance(s,now+1000);
  assert.equal(s.running,false);
  assert.equal(C.seasonDay(C.bjDay(now+1000),s.start),15);
  assert.deepEqual(s.days,{'2026-12-23':14999});
  S.setRunning(s,true,now+1000);
  assert.equal(s.running,false);
  assert.equal(JSON.stringify(real),before);
});
