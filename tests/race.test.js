'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core');
const M=require('../src/race-motion');
const K=require('../src/race-camera');
const {paintCourse}=require('../src/race-track');
const data={animal:'鼠',mode:'demo',color:'mist',total:300,train:1,timing:1};
const setup=(overrides={})=>C.race({...C.snapshot({...data,...overrides,field:12}),course:M.COURSE});
const scores=r=>r.ranks.map(q=>[q.id,q.ms,q.splits]);
test('Opening uses nearly the full width and paints every runner number',()=>{
  const result=setup(), shot=frame(result,-1000), labels=[];
  assert.ok(Math.abs(shot.bounds.left-390*.02)<1e-8);
  assert.ok(Math.abs(shot.bounds.right-390*.98)<1e-8);
  const gradient={addColorStop(){}};
  const g={createLinearGradient:()=>gradient,fillRect(){},save(){},restore(){},beginPath(){},ellipse(){},stroke(){}};
  const noop=()=>{};
  paintCourse({g,rect:noop,text:(value)=>labels.push(value),rule:noop,draw:noop,ellipse:noop,polygon:noop,runnerInk:()=> '#123456'},shot,{w:390,h:844},-1000,12);
  for(let number=1;number<=12;number++)assert.ok(labels.includes(number));
});
test('Legacy allocations migrate without changing old temperament race snapshots',()=>{
  const old={version:1,seed:20261209,animal:'鼠',mode:'demo',total:0,train:0,timing:0,attributes:[1,2,3,4,5],field:12,sprint:1,course:M.COURSE,noQi:true};
  const saved={version:1,demo:{training:{attributes:[1,2,3,4,5],points:2}},real:{id:'s',start:'2026-12-09',account:'a',training:{attributes:[2,3,4,5,6,7],points:1}},replay:{demo:old}};
  const state=C.normalizeState(saved);
  assert.deepEqual(C.totalAttributes('鼠',state.demo.training.attributes),[67,145,167,4,11,12]);
  assert.deepEqual(C.totalAttributes('猪',state.real.training.attributes),[68,146,168,5,12,19]);
  assert.deepEqual(C.normalizeState(JSON.parse(JSON.stringify(state))),state);
  assert.deepEqual(scores(C.race(state.replay.demo)),scores(C.race(old)));
  const noTemper={...old,attributes:[1,2,3,4,0]};
  assert.notDeepEqual(C.race(old).runners[0].splits,C.race(noTemper).runners[0].splits);
});
function frame(result,elapsed,w=390,h=844) {
  return K.raceFrame(result,K.cameraPlan(result),C.liveStandings(result,Math.max(elapsed,0)),elapsed,w,h);
}

test('New races ignore legacy totals and persisted snapshots replay unchanged',()=>{
  const make=total=>C.standardSnapshot({...data,total,attributes:[1,2,3,4,5]});
  const a=make(0), b=make(500);
  assert.equal(a.noQi,true);
  assert.deepEqual(scores(C.race(a)),scores(C.race(b)));
  assert.deepEqual(scores(C.race(b)),scores(C.race(JSON.parse(JSON.stringify(b)))));
  const old={...b};delete old.noQi;
  assert.notDeepEqual(scores(C.race(old)),scores(C.race(b)));
  assert.deepEqual(scores(C.race(old)),scores(C.race(C.normalizeState({version:1,replay:{demo:old}}).replay.demo)));
});

test('Standard race stages 12 originals on 12 fixed lanes with the same start and finish',()=>{
  for(const animal of C.ZODIAC) {
    const r=setup({animal});
    assert.deepEqual(new Set(r.runners.map(q=>q.animal)),new Set(C.ZODIAC));
    assert.equal(r.runners[0].animal,animal);
    for(const [w,h] of [[360,780],[390,844]]) {
      for(const t of [-2900,-1000,0]) {
        const f=frame(r,t,w,h);
        assert.deepEqual(new Set(f.runners.map(q=>q.number)),new Set(Array.from({length:12},(_,i)=>i+1)));
        assert.ok(f.runners.every(q=>q.distance===0&&q.speed===0&&q.progress===0));
        for(const q of f.runners) {
          assert.deepEqual([q.x,q.y],f.point(0,q.lane));
          assert.ok(q.x-q.size*.54>0 && q.x+q.size*.54<w && q.y-q.size>h*.26 && q.y<h-82);
        }
        assert.ok(f.runners.every(q=>q.size===f.runners[0].size));
      }
    }
    for(const t of [749,1687,3013,5130,8100,r.duration+301]) {
      for(const q of frame(r,t).runners) {
        assert.equal(r.runners.find(x=>x.lane===q.number).id,q.runner.id);
        assert.equal(q.lane,(q.number-.5)/12);
      }
    }
    for(const runner of r.runners) {
      assert.equal(C.position(runner,runner.splits[0]).progress,1/3);
      assert.equal(C.position(runner,runner.splits[0]+runner.splits[1]).progress,2/3);
      assert.equal(M.worldPosition(runner,C.position(runner,runner.ms)).distance,1);
    }
  }
});

test('All legal growth/training choices naturally spread in under 2 seconds; motion is monotone and joins each split without speed jumps',()=>{
  for(const total of [0,100,300]) for(const train of [0,1,2]) for(const timing of [0,1,2]) {
    const r=setup({total,train,timing});
    const a=C.liveStandings(r,1650), b=C.liveStandings(r,1850);
    assert.ok(a[0].progress-a.at(-1).progress>.02);
    assert.equal(new Set(b.map(q=>q.progress)).size,12);
    for(const runner of r.runners) {
      let prev=0;
      for(let t=17;t<runner.ms;t+=59) {
        const p=C.position(runner,t);
        assert.ok(p.progress>prev&&p.progress<1&&p.speed>0);
        prev=p.progress;
      }
      for(const knot of [1650,runner.splits[0],runner.splits[0]+runner.splits[1],runner.ms])
        assert.ok(Math.abs(C.position(runner,knot-.001).speed-C.position(runner,knot+.001).speed)<1e-8);
    }
  }
  const you=(total,train,timing)=>setup({total,train,timing}).runners[0];
  assert.ok(C.position(you(300,0,0),1000).progress>C.position(you(0,0,0),1000).progress);
  assert.ok(C.position(you(300,0,0),1000).progress>C.position(you(300,1,1),1000).progress);
});

test('Camera leads, follows player, sprints and locks before the winner; lock holds every lane while runners continue',()=>{
  const r=setup(), plan=K.cameraPlan(r), first=r.ranks[0].ms;
  assert.equal(frame(r,-1).camera.stage,'grid');
  assert.equal(frame(r,1000).camera.stage,'launch');
  assert.equal(frame(r,5800).camera.stage,'leaders');
  const follow=frame(r,18700);
  assert.equal(follow.camera.stage,'player');
  assert.ok(Math.abs(follow.runners.find(q=>q.runner.id==='you').x-390*.33)<1e-6);
  assert.ok(follow.camera.zoom>2);
  assert.ok(frame(r,2400).point(0,.5)[1]!==frame(r,-1).point(0,.5)[1]);
  assert.equal(frame(r,plan.sprint+655).camera.stage,'sprint');
  assert.ok(frame(r,plan.sprint+1700).camera.zoom>follow.camera.zoom);
  const limit=frame(r,plan.lockedAt);
  assert.equal(limit.camera.locked,true);assert.ok(plan.lockedAt<first);
  for(const q of limit.runners)assert.ok(q.x-q.size*.54>0&&q.x+q.size*.54<390);
  assert.equal(limit.camera.zoom,1);
  for(const t of [first-1,first,first+260,r.duration-1,r.duration,r.duration+400]) {
    const f=frame(r,t);
    assert.deepEqual(f.camera,limit.camera);
    for(const q of f.runners)assert.deepEqual(f.point(1,q.lane),limit.point(1,q.lane));
  }
  for(const runner of r.runners) {
    const q=t=>frame(r,t).runners.find(q=>q.runner.id===runner.id);
    assert.equal(q(runner.ms).distance,1);
    assert.equal(q(runner.ms+200).progress,1);
    assert.equal(q(runner.ms+200).distance,1+200*C.position(runner,runner.ms).speed);
    assert.ok(q(runner.ms+200).y<q(runner.ms).y);
    assert.ok(q(runner.ms+200).y>236);
  }
  assert.equal(frame(r,r.duration-1).finishers,11);
  assert.equal(frame(r,r.duration).finishers,12);
  assert.equal(M.canSettle(r,r.duration-1),false);
  assert.equal(M.canSettle(r,r.duration+M.FINISH_HOLD-1),false);
  assert.equal(M.canSettle(r,r.duration+M.FINISH_HOLD),true);
  const resized=frame(r,5270,360,780), same=frame(r,5270,390,844);
  assert.deepEqual(resized.runners.map(q=>[q.number,q.lane,q.distance]).sort(),same.runners.map(q=>[q.number,q.lane,q.distance]).sort());
});

test('Exact overtake cues use the same curves as the live rank',()=>{
  const result=setup(), player=result.runners[0];
  assert.ok(C.overtakeCues(result).length>0);
  for(const cue of C.overtakeCues(result)) {
    const rival=result.runners.find(q=>q.id===cue.rival);
    assert.ok(C.position(player,cue.at-2).progress<C.position(rival,cue.at-2).progress);
    assert.ok(C.position(player,cue.at+2).progress>C.position(rival,cue.at+2).progress);
  }
});

test('Replays/colors preserve splits and frozen final rank; old 4/8/12 snapshots retain their cast and motion',()=>{
  const r=setup(), serialized=JSON.parse(JSON.stringify(r.snapshot));
  const old={version:1,seed:20261209,animal:'鼠',mode:'demo',total:300,train:1,timing:1};
  const legacy=C.race(old);
  assert.deepEqual(scores(legacy),[
    ['you',9732,[3059,3268,3405]],['moon',9751,[3198,3746,2807]],
    ['wind',10401,[2840,3862,3699]],['ridge',10624,[3640,3532,3452]]
  ]);
  assert.equal(C.position(legacy.runners[0],1000).progress,(1000/3059)/3);
  assert.equal(frame(legacy,-1).runners.length,4);
  assert.equal(frame(C.race({...old,field:8,sprint:1}),-1).runners.length,8);
  const v2=C.race({...old,field:12,sprint:1,course:M.PANORAMA});
  assert.equal(v2.runners.length,12);assert.equal(v2.duration,11112);assert.equal(frame(v2,4890).obstacles.length,0);
  assert.deepEqual(scores(v2),scores(C.race({...old,field:12,sprint:1})));
  assert.equal(C.position(v2.runners[0],1000).progress,.06038282297377079);
  assert.equal(C.normalizeState({version:1,replay:{demo:old}}).replay.demo.course,undefined);
  assert.equal(C.normalizeState({version:1,replay:{demo:serialized}}).replay.demo.course,M.COURSE);
  assert.deepEqual(scores(C.race(serialized)),scores(r));
  assert.deepEqual(scores(setup({color:'sakura'})),scores(r));
  assert.deepEqual(C.liveStandings(r,r.duration+400).map(q=>q.runner.id),r.ranks.map(q=>q.id));
});

test('60-second course has equivalent single, low and double obstacles on every lane with speed-timed jumps',()=>{
  const r=setup({train:0,timing:0,total:0});
  assert.ok(r.duration>=58000 && r.duration<=62000);
  assert.equal(r.duration,59981);
  assert.equal(r.ranks[0].ms,52740);
  const uniqueStarts=new Set();
  for(const runner of r.runners) {
    const events=M.jumpEvents(runner);
    assert.equal(events.length,4);
    const number=runner.lane, lane=K.center(number,12);
    for(const [i,e] of events.entries()) {
      const hazard=M.HAZARDS[i], sample=t=>frame(r,t).runners.find(q=>q.number===number);
      uniqueStarts.add(e.takeoff.toFixed(2));
      assert.equal(e.hazard,hazard.id);
      assert.ok(e.takeoff<e.crossing&&e.crossing<e.landing);
      assert.equal(sample(e.takeoff-1).jump,null);
      const up=sample((e.takeoff+e.crossing)/2),over=sample(e.crossing),down=sample((e.crossing+e.landing)/2);
      assert.equal(up.jump.state,'takeoff');assert.equal(over.jump.state,'clearance');assert.equal(down.jump.state,'landing');
      assert.ok(up.jump.height>0 && down.jump.height>0 && over.jump.height>up.jump.height && over.jump.height>down.jump.height);
      assert.ok(Math.abs(over.jump.height-hazard.lift)<1e-12 && Math.abs(over.distance-hazard.at)<1e-10);
      assert.equal(up.lane,lane);assert.equal(over.lane,lane);assert.equal(down.lane,lane);
      assert.equal(sample(e.landing+1).jump,null);
      if(i>0)assert.ok(e.takeoff-events[i-1].landing>1500);
    }
  }
  assert.equal(uniqueStarts.size,48);
});

test('A vertical fixed opening gives way to smooth panning and zoom without fitting both ends into the race frame',()=>{
  const r=setup(), plan=K.cameraPlan(r);
  for(const [w,h] of [[360,780],[390,844]]) {
    const opening=frame(r,-2900,w,h), start=opening.point(0,.5), closing=frame(r,plan.lockedAt,w,h);
    assert.equal(opening.camera.zoom,1);
    assert.deepEqual(opening.camera,frame(r,-200,w,h).camera);
    assert.deepEqual(start,frame(r,0,w,h).point(0,.5));
    assert.equal(opening.point(1,0)[0],opening.point(0,0)[0]);
    assert.equal(opening.point(0,0)[1],opening.point(0,1)[1]);
    assert.ok(opening.point(1,.5)[1]<opening.bounds.top);
    assert.ok(closing.point(0,.5)[1]>closing.bounds.bottom);
    for(const q of opening.runners)assert.ok(q.x-q.size*.55>0&&q.x+q.size*.55<w&&q.y-q.size*.78>opening.bounds.top&&q.y+2<opening.bounds.bottom);
    for(const t of [0,plan.leaders,plan.player,plan.sprint,plan.returnAt,plan.lockedAt]) {
      const prev=frame(r,t-.1,w,h),next=frame(r,t+.1,w,h);
      assert.ok(Math.abs(prev.camera.zoom-next.camera.zoom)<.005);
      assert.ok(Math.abs(prev.camera.focus-next.camera.focus)<.002);
      assert.ok(Math.abs(prev.camera.lane-next.camera.lane)<.003);
    }
    for(const t of [plan.leaders+2000,plan.player+2300,plan.sprint+2000,plan.lockedAt,r.duration]) {
      const f=frame(r,t,w,h),inside=y=>y>=f.bounds.top&&y<=f.bounds.bottom;
      assert.ok(!(inside(f.point(0,.5)[1])&&inside(f.point(1,.5)[1])));
      assert.equal(f.runners.length,12);
      for(const q of f.runners)for(const hazard of f.obstacles)assert.equal(f.point(hazard.at,q.lane)[0],q.x);
    }
    const jump=M.jumpEvents(r.runners[0])[1], crossing=frame(r,jump.crossing,w,h), own=crossing.runners.find(q=>q.runner.id==='you');
    assert.ok(own.jump.height>.72);
    assert.ok(own.size>opening.runners[0].size*2);
    assert.ok(own.x-own.size*.55>0&&own.x+own.size*.55<w&&own.y-own.size*1.4>crossing.bounds.top&&own.y+5<crossing.bounds.bottom);
  }
});

test('The previous 60-second obstacle format keeps exactly its ranked IDs, splits, jump events and standings',()=>{
  const {createHash}=require('node:crypto');
  const baseline=setup({total:0,train:0,timing:0});
  const samples=[0,1000,6880,18270,39500,53780,59980,59981];
  const oldStandings=t=>baseline.runners.map((runner,i)=>({runner:stripRef(runner),number:i+1,...M.position(runner,t,true)})).sort((a,b)=>b.progress-a.progress || (a.phase===3&&b.phase===3?a.runner.ms-b.runner.ms:0) || (a.runner.id<b.runner.id?-1:1));
  const strip=r=>{const {lane,...rest}=r;return rest;};
  const stripRef=r=>({...strip(r)});
  const fingerprint=createHash('sha256').update(JSON.stringify([{...baseline,runners:baseline.runners.map(strip),ranks:baseline.ranks.map(strip)},baseline.runners.map(q=>[q.id,M.jumpEvents(q)]),samples.map(oldStandings)])).digest('hex');
  assert.equal(fingerprint,'ac9cf8da45020a986c2551edf2e9022b22c988a138bdb30dc30cf4516ac9c89f');
  for(const t of samples) {
    const live=C.liveStandings(baseline,t), shot=frame(baseline,t);
    assert.deepEqual(shot.runners.slice().sort((a,b)=>a.number-b.number).map(q=>[q.progress,q.runner.id]),live.slice().sort((a,b)=>a.number-b.number).map(q=>[q.progress,q.runner.id]));
  }
});

test('Final sprint accelerates continuously in world distance without changing split times or results',()=>{
  for(const animal of C.ZODIAC) for(const train of [0,1,2]) {
    const result=setup({animal,train});
    for(const runner of result.runners) {
      const [launch,hill,sprint]=runner.splits, start=launch+hill, final=start+.82*sprint;
      assert.equal(C.position(runner,launch).progress,1/3);
      assert.equal(C.position(runner,start).progress,2/3);
      assert.equal(C.position(runner,runner.ms).progress,1);
      let previous=C.position(runner,final).speed;
      for(let i=1;i<=100;i++) {
        const t=final+(runner.ms-final)*i/100, p=C.position(runner,t);
        assert.ok(p.speed>=previous-1e-15 && p.speed>0);
        if(i<100)assert.ok(p.progress<1);
        previous=p.speed;
      }
      assert.ok(C.position(runner,runner.ms).speed>M.position(runner,runner.ms,true).speed);
      assert.ok(Math.abs(C.position(runner,final-.001).speed-C.position(runner,final+.001).speed)<1e-8);
      assert.ok(Math.abs(C.position(runner,runner.ms-.001).speed-C.position(runner,runner.ms+.001).speed)<1e-8);
    }
    assert.deepEqual(scores(result),scores(C.race(JSON.parse(JSON.stringify(result.snapshot)))));
  }
});

test('Track projection doubles physical scale without changing the race or replay',()=>{
  const r=setup(), replay=C.race(JSON.parse(JSON.stringify(r.snapshot)));
  assert.deepEqual(replay,r);
  for(const [w,h] of [[360,780],[390,844]]) {
    const f=frame(r,12000,w,h), height=f.bounds.bottom-f.bounds.top;
    assert.equal(K.TRACK_SCALE,2);
    assert.ok(Math.abs((f.point(0,.5)[1]-f.point(1,.5)[1])/(height/.49*f.camera.zoom)-2)<1e-12);
    assert.deepEqual(frame(replay,12000,w,h).runners,f.runners);
  }
  const plan=K.cameraPlan(r), player=frame(r,plan.player+2000), sprint=frame(r,plan.sprint+2000);
  assert.ok(sprint.camera.zoom>player.camera.zoom);
});

test('Airflow is drawn for moving sprint runners but not before or after racing',()=>{
  const r=setup(), gradient={addColorStop(){}}, noop=()=>{};
  const g={createLinearGradient:()=>gradient,fillRect:noop,save:noop,restore:noop,beginPath:noop,ellipse:noop,stroke:noop};
  const lines=[];
  const api={g,rect:noop,text:noop,rule:(...args)=>lines.push(args),draw:noop,ellipse:noop,polygon:noop,runnerInk:()=> '#123456'};
  const base=frame(r,20000), runner=base.runners.find(q=>q.runner.id==='you');
  const sample=(phase,speed)=>{
    lines.length=0;
    paintCourse(api,{...base,runners:[{...runner,x:195,y:500,phase,speed}]},{w:390,h:844},20000,12);
    return lines.filter(q=>q[4]==='#e9ffff').length;
  };
  assert.equal(sample(2,runner.speed),6);
  assert.equal(sample(1,runner.speed),0);
  assert.equal(sample(3,runner.speed),0);
  assert.equal(sample(2,0),0);
});

test('Version two attacks are deterministic, target the closest eligible opponent and respect protection',()=>{
  const snap=C.standardSnapshot({...data,attributes:[0,0,0,0,60,0]});
  const result=C.race(snap), cooldown=new Map();
  assert.equal(snap.version,2);
  assert.ok(result.attacks.length>0);
  assert.deepEqual(C.race(JSON.parse(JSON.stringify(snap))),result);
  assert.deepEqual(C.normalizeState({version:1,replay:{demo:snap}}).replay.demo,snap);
  for(const event of result.attacks) {
    assert.equal(event.at%8000,0);
    assert.ok(event.at>=(cooldown.get(event.attacker)||0));
    assert.ok(event.at>=(cooldown.get(event.target)||0));
    const attacker=result.runners.find(r=>r.id===event.attacker);
    const gap=r=>Math.abs(M.position(r,event.at,true).progress-M.position(attacker,event.at,true).progress);
    const eligible=result.runners.filter(r=>r.id!==attacker.id && event.at>=(cooldown.get(r.id)||0) && C.position(r,event.at+1200).phase!==3);
    assert.ok(eligible.every(r=>gap(r)>=gap(result.runners.find(q=>q.id===event.target))-1e-12));
    cooldown.set(event.attacker,event.at+16000);cooldown.set(event.target,event.at+16000);
  }
  for(const runner of result.runners) {
    assert.equal(runner.ms,runner.baseSplits.reduce((a,b)=>a+b,0)+runner.hits.length*600);
    assert.equal(C.position(runner,runner.ms).progress,1);
    let previous=0;
    for(let t=1;t<runner.ms;t+=37) {const p=C.position(runner,t);assert.ok(p.progress>=previous&&p.speed>=0);previous=p.progress;}
  }
});

test('Race attributes improve race speed while luck leaves race timing unchanged',()=>{
  const run=attributes=>C.race(C.standardSnapshot({...data,attributes}));
  const baseline=run([0,0,0,0,0,0]);
  for(const i of [0,1,2,3,4]) {
    const attrs=[0,0,0,0,0,0];attrs[i]=20;
    assert.ok(run(attrs).runners[0].baseSplits.reduce((a,b)=>a+b,0)<baseline.runners[0].baseSplits.reduce((a,b)=>a+b,0));
  }
  const attrs=[0,0,0,0,100,0];
  assert.notDeepEqual(run(attrs).attacks,baseline.attacks);
  assert.deepEqual(run([0,0,0,0,0,20]).runners[0].baseSplits,baseline.runners[0].baseSplits);
});

test('Additional camera shots follow real attacks and sampled fastest runners deterministically',()=>{
  const result=C.race(C.standardSnapshot({...data,attributes:[0,0,0,0,60,0]}));
  const before=JSON.stringify(result), plan=K.cameraPlan(result), replay=C.race(JSON.parse(JSON.stringify(result.snapshot)));
  assert.deepEqual(K.cameraPlan(replay),plan);
  assert.ok(plan.shots.some(s=>s.stage==='attack'));
  assert.ok(plan.shots.some(s=>s.stage==='fast'));
  assert.ok(plan.shots.some(s=>s.stage==='wide'));
  for(const shot of plan.shots) {
    if(shot.stage==='attack')assert.ok(result.attacks.some(e=>e.at===shot.at&&e.attacker===shot.target));
    if(shot.stage==='fast') {
      const order=C.liveStandings(result,shot.at), subject=order.find(q=>q.runner.id===shot.target);
      assert.ok(order.filter(q=>q.phase<3).every(q=>M.worldPosition(q.runner,q).speed<=M.worldPosition(subject.runner,subject).speed));
    }
    const middle=frame(result,(shot.at+shot.end)/2);
    assert.equal(middle.camera.stage,shot.stage);
    if(shot.target)assert.equal(middle.camera.target,shot.target);
    for(const t of [shot.at,shot.end]) {
      const a=frame(result,t-.01).camera,b=frame(result,t+.01).camera;
      for(const key of ['focus','lane','zoom','screenX','screenY'])assert.ok(Math.abs(a[key]-b[key])<.001);
    }
    assert.deepEqual(frame(result,shot.at+1000).camera,frame(replay,shot.at+1000).camera);
    assert.deepEqual(frame(result,shot.at+1000).runners,frame(replay,shot.at+1000).runners);
  }
  assert.equal(JSON.stringify(result),before);
});

test('Every race shuffles lanes from its own seed without changing steps, splits or results',()=>{
  const base=C.standardSnapshot({animal:'鼠',mode:'demo',total:0,train:0,timing:0});
  const a=C.race({...base,laneSeed:1}), b=C.race({...base,laneSeed:777});
  const lanes=result=>result.runners.map(q=>q.lane).sort((x,y)=>x-y);
  const expected=Array.from({length:12},(_,i)=>i+1);
  assert.deepEqual(lanes(a),expected);assert.deepEqual(lanes(b),expected);
  const steps=result=>result.runners.slice().sort((x,y)=>x.id<y.id?-1:1).map(q=>q.splits);
  assert.deepEqual(steps(a),steps(b));
  const durations=result=>result.runners.slice().sort((x,y)=>x.id<y.id?-1:1).map(q=>q.ms);
  assert.deepEqual(durations(a),durations(b));
  assert.deepEqual(C.liveStandings(a,0).map(q=>q.number).sort((x,y)=>x-y),expected);
  const playerLanes=[];
  for(let seed=1;seed<=24;seed++)playerLanes.push(C.race({...base,laneSeed:seed}).runners.find(q=>q.id==='you').lane);
  assert.ok(new Set(playerLanes).size>3,`玩家道次应随比赛变化：${playerLanes.join(',')}`);
  assert.notDeepEqual(a.runners.map(q=>q.lane),b.runners.map(q=>q.lane));
});
