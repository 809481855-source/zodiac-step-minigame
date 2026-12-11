// 赛跑模拟：由快照确定性地生成名次、分段与超越提示，不读写存档。
const motion = require('./race-motion');
const { ZODIAC, PHASES, WISDOM, SKILL_CAP, normalizeColor, cleanAttributes, totalAttributes, skillBonus, skillInterval } = require('./core-data');
const { stage } = require('./core-time');
const SEED = 20261209;
const FIELDS = [4,8,12];
// 补位对手的昵称：每个生肖一个固定且互不相同的名字，避免出现「生肖 · 鸡」这种模板感
const RIVAL_NAMES = {
  鼠:'豆豆', 牛:'铁角', 虎:'山大王', 兔:'月见', 龙:'云中客', 蛇:'青竹',
  马:'踏云', 羊:'棉花糖', 猴:'桃枝', 鸡:'金羽', 狗:'阿旺', 猪:'滚滚'
};
const START_WINDOW = 2900;
// Fractions of sprint time and distance at each pace change; end points lock the original result.
const SPRINT_TIME = [0,.24,.58,.82,1];
const SPRINT_DIST = [0,.185,.475,.735,1];
function sprintPace(t) {
  const clock=Math.max(0,Math.min(1,t));
  let leg=0;
  while(leg<SPRINT_TIME.length-2 && clock>=SPRINT_TIME[leg+1])leg++;
  const rate=(SPRINT_DIST[leg+1]-SPRINT_DIST[leg])/(SPRINT_TIME[leg+1]-SPRINT_TIME[leg]);
  return { leg, rate, distance:SPRINT_DIST[leg]+(clock-SPRINT_TIME[leg])*rate };
}
const fieldSize = size => FIELDS.includes(size) ? size : 4;
function snapshot({ animal, mode, total, train, timing, color, field, attributes, laneSeed }) {
  const snap={ version: 1, seed: SEED, animal, mode, total, train, timing, color: normalizeColor(color) };
  if(attributes!==undefined) snap.attributes=cleanAttributes(attributes);
  // A missing field denotes the original fixed cast, including existing replays.
  if (field!==undefined) { snap.field=fieldSize(field);snap.sprint=1; }
  if(laneSeed!==undefined && Number.isFinite(Number(laneSeed))) snap.laneSeed=Number(laneSeed)>>>0;
  return snap;
}
function standardSnapshot(data) {
  const snap={...snapshot({...data,field:12}),version:2,course:motion.COURSE,noQi:true};
  if(data.skills!==undefined) snap.skillBonus=skillBonus(data.animal,data.skills);
  return snap;
}
function random(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}
function race(snap) {
  const rand = random(snap.seed);
  const evolution = snap.noQi === true ? 0 : stage(snap.total);
  const legacy = [
    { id: 'you', name: '你 · ' + snap.animal, animal: snap.animal, stage: evolution, coat: normalizeColor(snap.color), color: '#ffda91' },
    { id: 'wind', name: '追风', animal: '马', stage: 0, color: '#91e4d3' },
    { id: 'ridge', name: '逐岭', animal: '虎', stage: 0, color: '#ff8175' },
    { id: 'moon', name: '绕月', animal: '兔', stage: 0, color: '#bcacff' }
  ];
  let runners;
  if(snap.field===undefined) runners=legacy;
  else {
    const pick=random((snap.laneSeed!==undefined?snap.laneSeed>>>0:(snap.seed^0x9e3779b9))>>>0);
    const coats=random(((snap.laneSeed!==undefined?snap.laneSeed>>>0:(snap.seed^0x85ebca6b))^0x85ebca6b)>>>0);
    const palette=['sakura','mint','mist','taro'];
    for(let i=palette.length-1;i>0;i--){const j=Math.floor(coats()*(i+1));const swap=palette[i];palette[i]=palette[j];palette[j]=swap;}
    const seen={}, rivals=[];
    for(let i=0;i<fieldSize(snap.field)-1;i++) {
      const animal=ZODIAC[Math.floor(pick()*ZODIAC.length)];
      seen[animal]=(seen[animal]||0)+1;
      const base=RIVAL_NAMES[animal]||('选手'+animal);
      rivals.push({id:'rival-'+i,name:seen[animal]===1?base:base+seen[animal],animal,stage:0,coat:i%5===4?'original':palette[i%palette.length]});
    }
    runners=[legacy[0],...rivals];
  }
  runners.forEach((r, i) => {
    if (snap.sprint===1) r.sprint=1;
    if (motion.modern(snap.course)) r.course=snap.course;
    r.splits = PHASES.map((_, leg) => {
      const base = [3050, 3800, 3240][leg] + Math.floor(rand() * 770);
      if (i) return base - ((i-1)%3 === leg ? 370 : 0) - 70;
      const modernTraining=Array.isArray(snap.attributes);
      const prepared = !modernTraining && snap.train === leg;
      const unleashed = snap.timing === leg;
      const training = prepared ? [275, 330, 235][leg] : 0;
      const move = unleashed ? [270, 300, 340][leg] + evolution * 100 : 0;
      const combination = prepared && unleashed ? 160 : 0;
      const a=modernTraining?cleanAttributes(snap.attributes):[0,0,0,0,0];
      const attributeBonus=snap.version===2?0:modernTraining?Math.min(900,Math.round(a[0]*[8,18,12][leg]+a[1]*[12,12,22][leg]+a[2]*[18,18,8][leg]+a[3]*[10,14,10][leg]+a[4]*12)):0;
      return base - training - move - combination - evolution * 55 - attributeBonus;
    });
    if (r.course===motion.COURSE) r.splits=motion.obstacleSplits(r.splits);
    r.ms = r.splits.reduce((a, b) => a + b, 0);
  });
  let attacks;
  if(snap.version===2) {
    const rolls=random((snap.seed ^ 0x9e3779b9)>>>0);
    runners.forEach((runner,i)=>{
      const a=totalAttributes(runner.animal,i===0?snap.attributes:[]);
      const dodge=Math.min(.6,a[3]*.009);
      runner.splits=runner.splits.map((value,leg)=>{
        const stride=a[1]*2.4+a[2]*1.9;
        const stamina=a[0]*[.6,2.2,3.8][leg];
        const temper=a[4];
        const obstacle=Math.round([230,405,230][leg]*dodge);
        const cut=Math.round(Math.min(3500,stride+stamina+temper))+obstacle;
        const raw=i===0 && Array.isArray(snap.skillBonus) && Number.isFinite(snap.skillBonus[leg])?Math.max(0,snap.skillBonus[leg]):0;
        const releases=1+Math.floor(value/skillInterval(a[WISDOM])), baseReleases=1+Math.floor(value/skillInterval(0));
        const skill=raw>0?Math.min(SKILL_CAP,Math.round(raw*releases/baseReleases)):0;
        return Math.max(4000,value-cut-skill);
      });
      runner.baseSplits=runner.splits.slice();
      runner.hits=[];
      runner.ms=runner.splits.reduce((sum,n)=>sum+n,0);
    });
    attacks=[];
    const cooldown=new Map();
    for(let at=8000;at<Math.max(...runners.map(r=>r.ms));at+=8000) {
      for(const attacker of runners) {
        const temper=totalAttributes(attacker.animal,attacker.id==='you'?snap.attributes:[])[4];
        const roll=rolls();
        if(position(attacker,at,true).phase===3 || at<(cooldown.get(attacker.id)||0) || roll>=Math.min(.35,.05+temper*.005))continue;
        const here=position(attacker,at,true).progress;
        const targets=runners.filter(r=>r!==attacker && r.ms-at>1200 && at>=(cooldown.get(r.id)||0))
          .map(r=>({runner:r,gap:Math.abs(position(r,at,true).progress-here)}))
          .sort((a,b)=>a.gap-b.gap || (a.runner.id<b.runner.id?-1:1));
        if(!targets.length)continue;
        const target=targets[0].runner, delay=600;
        const leg=position(target,at,true).phase;
        target.hits.push({at,delay});target.splits[leg]+=delay;target.ms+=delay;
        cooldown.set(attacker.id,at+16000);cooldown.set(target.id,at+16000);
        attacks.push({at,attacker:attacker.id,target:target.id,delay});
      }
    }
  }
  if(snap.field!==undefined) {
    const laneOrder=Array.from({length:runners.length},(_,i)=>i+1);
    const pick=random((snap.laneSeed!==undefined?snap.laneSeed>>>0:(snap.seed^0x5bf03635))>>>0);
    for(let i=laneOrder.length-1;i>0;i--){const j=Math.floor(pick()*(i+1));const t=laneOrder[i];laneOrder[i]=laneOrder[j];laneOrder[j]=t;}
    runners.forEach((r,i)=>{r.lane=laneOrder[i];});
  }
  const ranks = runners.slice().sort((a, b) => a.ms - b.ms || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { version: snap.version===2?2:1, snapshot: snap, runners, ranks, duration: ranks[ranks.length - 1].ms, ...(attacks?{attacks}:{}) };
}
function position(runner, elapsed, original=false) {
  if (motion.modern(runner.course)) return motion.position(runner,elapsed,original);
  let left = Math.max(0, elapsed);
  for (let p = 0; p < PHASES.length; p++) {
    if (left < runner.splits[p]) {
      const fraction=left/runner.splits[p];
      if(p===2 && runner.sprint===1) {
        const pace=sprintPace(fraction);
        return {phase:p,progress:(p+pace.distance)/3,used:left,pace};
      }
      return {phase:p,progress:(p+fraction)/3,used:left};
    }
    left -= runner.splits[p];
  }
  return { phase: 3, progress: 1, used: left };
}
function liveStandings(result,elapsed) {
  const order=result.runners.map((runner,i)=>({runner,number:runner.lane??i+1,...position(runner,elapsed)}));
  order.sort((a,b)=>b.progress-a.progress ||
    (a.phase===3&&b.phase===3?a.runner.ms-b.runner.ms:0) || (a.runner.id<b.runner.id?-1:1));
  return order;
}
// Compute only genuine behind -> ahead crossings, from the same deterministic motion used by live rankings.
// Precomputing at start makes a replay/cinematic cue independent of frame rate or skipped frames.
function overtakeCues(result) {
  if(result.version===2)return [];
  const [player,...opponents]=result.runners, races=[];
  for (const rival of opponents) {
    const end=Math.min(player.ms,rival.ms), gap=t=>position(player,t).progress-position(rival,t).progress;
    const checkpoints=r=>{
      const start=r.splits[0]+r.splits[1];
      return [r.splits[0],start,...(r.sprint===1?SPRINT_TIME.slice(1,-1).map(t=>start+t*r.splits[2]):[])];
    };
    if (motion.modern(player.course)) {
      for(const t of motion.passes(player,rival,end))races.push({at:Math.floor(t)+1,rival:rival.id,animal:rival.animal});
      continue;
    }
    // Legacy distance is piecewise-linear. Its crossings must fall between these split boundaries.
    const knots=[0,...new Set(checkpoints(player).concat(checkpoints(rival)).filter(t=>t>0&&t<end).sort((a,b)=>a-b)),end];
    let behind=false;
    for(let i=1;i<knots.length;i++) {
      const a=knots[i-1],b=knots[i], before=gap(a), after=gap(b);
      if(before< -1e-9)behind=true;
      if(behind && after>1e-9) {
        const cross=before<0?a+(b-a)*(-before)/(after-before):a;
        races.push({at:Math.floor(cross)+1,rival:rival.id,animal:rival.animal});behind=false;
      }
    }
  }
  const cues=[];
  for(const e of races.sort((a,b)=>a.at-b.at)) {
    if(e.at<520 || e.at>player.ms-480)continue; // Reserve launch and finish for their own camera.
    const prev=cues[cues.length-1];
    if(!prev || e.at-prev.at>=1450)cues.push({...e,count:1});
    else if(e.at-prev.at<=225)prev.count++;
  }
  return cues;
}

module.exports = { FIELDS, START_WINDOW, fieldSize, sprintPace, snapshot, standardSnapshot, race, position, liveStandings, overtakeCues };
