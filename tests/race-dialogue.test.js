'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core');
const K=require('../src/race-camera');
const D=require('../src/race-dialogue');

const snapshot=C.standardSnapshot({animal:'鼠',mode:'demo',total:0,train:0,timing:0,skills:[]});
const scores=r=>r.ranks.map(q=>[q.id,q.ms,q.splits]);

test('对白由比赛快照确定，不改变比赛成绩，技能只来自实际生效的加成',()=>{
  const result=C.race(snapshot),before=structuredClone(result),plan=K.cameraPlan(result);
  const events=D.dialoguePlan(result,plan),replay=C.race(JSON.parse(JSON.stringify(snapshot)));
  assert.deepEqual(events,D.dialoguePlan(replay,K.cameraPlan(replay)));
  assert.deepEqual(result,before);
  assert.deepEqual(scores(result),scores(replay));
  assert.equal(events.filter(e=>e.kind==='taunt').length,1);
  assert.equal(events.filter(e=>e.kind==='reply').length,2);
  assert.equal(events.filter(e=>e.kind==='skill').length,3);
  assert.ok(events.some(e=>e.kind==='complaint'));
  const noSkill=C.race({...snapshot,skillBonus:[0,0,0]});
  assert.equal(D.dialoguePlan(noSkill,K.cameraPlan(noSkill)).filter(e=>e.kind==='skill').length,0);
  const old=C.race({...snapshot,version:1});
  assert.equal(D.dialoguePlan(old,K.cameraPlan(old)).filter(e=>e.kind==='skill').length,0);
});

test('每次实际攻击由攻击者在触发时喊话，无攻击时不产生攻击对白',()=>{
  let result;
  for(let seed=1;seed<100;seed++) {
    const candidate=C.race({...snapshot,seed});
    if(candidate.attacks.length>=2){result=candidate;break;}
  }
  assert.ok(result);
  const attacks=D.dialoguePlan(result,K.cameraPlan(result)).filter(e=>e.kind==='attack');
  assert.deepEqual(attacks.map(e=>[e.at,e.id]),result.attacks.map(e=>[e.at,e.attacker]));
  assert.ok(attacks.every(e=>e.text&&e.end>e.at));
  const noAttacks={...result,attacks:[]};
  assert.equal(D.dialoguePlan(noAttacks,K.cameraPlan(noAttacks)).filter(e=>e.kind==='attack').length,0);
});

test('空间不足时不将对白移到远离角色的位置',()=>{
  const scene={runners:[{runner:{id:'you'},x:195,y:350,size:20}]};
  const event={at:0,end:2000,id:'you',text:'看招！',kind:'attack'};
  const [bubble]=D.layoutDialogue([event],scene,0,390,100,500);
  assert.ok(bubble);
  assert.ok(Math.abs(bubble.x+bubble.w/2-195)<=20);
  assert.ok(350-20*2.25-22-(bubble.y+bubble.h)<=20);
  assert.equal(D.layoutDialogue([event],scene,0,390,300,500).length,0);
});

test('气泡在画面内，避开所有选手和编号并保持间距',()=>{
  const result=C.race(snapshot),plan=K.cameraPlan(result),events=D.dialoguePlan(result,plan);
  const overlap=(a,b,g=0)=>a.x<b.x+b.w+g&&a.x+a.w+g>b.x&&a.y<b.y+b.h+g&&a.y+a.h+g>b.y;
  let count=0;
  for(let t=0;t<result.duration;t+=100) {
    const scene=K.raceFrame(result,plan,C.liveStandings(result,t),t,390,844,{top:138,bottom:781});
    const bubbles=D.layoutDialogue(events,scene,t,390,180,778);
    count+=bubbles.length;
    for(const [i,b] of bubbles.entries()) {
      assert.ok(b.x>=5&&b.x+b.w<=385&&b.y>=180&&b.y+b.h<=778);
      const speaker=scene.runners.find(q=>q.runner.id===b.id);
      assert.ok(b.anchorY-(b.y+b.h)>=3&&b.anchorY-(b.y+b.h)<=17);
      assert.ok(Math.abs(b.anchorX-speaker.x)<1);
      for(const q of scene.runners) {
        const moving=t>0&&q.speed>1e-6,sway=moving?Math.sin(q.distance*1050):0;
        const lift=q.jump?q.jump.height*Math.min(40,(scene.bounds.right-scene.bounds.left)/scene.runners.length*.55):moving?Math.abs(sway)*q.size*.055:0;
        const badge=Math.max(13,Math.min(20,q.size*.44));
        const head=q.y-lift-q.size*.88-badge-2-((q.runner.id==='you'||q.leading)?(scene.camera.zoom>1.47?17:13):0);
        assert.ok(!overlap(b,{x:q.x-q.size*.55-4,y:head,w:q.size*1.1+8,h:q.y+q.size*.1-head},3));
      }
      for(const other of bubbles.slice(i+1))assert.ok(!overlap(b,other,12));
    }
  }
  assert.ok(count>0);
});
