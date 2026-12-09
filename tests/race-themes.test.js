'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core');
const K=require('../src/race-camera');
const {paintCourse,THEMES,themeFor}=require('../src/race-track');

const snap=C.standardSnapshot({animal:'鼠',mode:'demo',total:0,train:0,timing:0,color:'mist'});
const render=(snapshot,elapsed=18000)=>{
  const result=C.race(snapshot);
  const shot=K.raceFrame(result,K.cameraPlan(result),C.liveStandings(result,elapsed),elapsed,390,844);
  const calls=[],record=name=>(...args)=>calls.push([name,...args.slice(name==='ellipse'||name==='polygon'?1:0)]);
  const g={createLinearGradient:()=>({addColorStop:record('stop')}),fillRect:record('fill'),save(){},restore(){},beginPath(){},ellipse(){},stroke(){}};
  paintCourse({g,rect:record('rect'),text:record('text'),rule:record('rule'),draw:record('draw'),ellipse:record('ellipse'),polygon:record('polygon'),runnerInk:()=> '#123'},shot,{w:390,h:844},elapsed,12,snapshot.track);
  return JSON.parse(JSON.stringify(calls));
};

test('五套赛道均为绿色系且编号回退安全',()=>{
  assert.equal(THEMES.length,5);
  assert.equal(themeFor(undefined),THEMES[0]);
  assert.equal(themeFor(99),THEMES[0]);
  const green=hex=>{const n=parseInt(hex.slice(1,7),16);return ((n>>16)&255)+((n>>8)&255);};
  for(const theme of THEMES)for(const hex of theme.bands)assert.ok(green(hex)>0,`${theme.name} 跑道色 ${hex} 偏绿`);
  const names=THEMES.map(t=>t.name);
  assert.equal(new Set(names).size,5);
});

test('各赛道画面互不相同、可复现，且不影响比赛成绩',()=>{
  const baseline=C.race(snap), pictures=[];
  for(let track=0;track<5;track++) {
    const saved=JSON.parse(JSON.stringify({...snap,track}));
    const restored=C.normalizeState({version:1,replay:{demo:saved}}).replay.demo;
    assert.equal(restored.track,track);
    const result=C.race(restored);
    assert.deepEqual(result.runners,baseline.runners);
    assert.deepEqual(result.ranks,baseline.ranks);
    assert.deepEqual(result.attacks,baseline.attacks);
    assert.deepEqual(render(restored),render(saved));
    pictures.push(JSON.stringify(render(saved)));
  }
  assert.equal(new Set(pictures).size,5);
});
