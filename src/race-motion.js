'use strict';

// A race has three equal-length legs; the knots carry the recorded split times.
// Monotone Hermite interpolation preserves every split and joins velocities smoothly.
// Movement is in track lengths per millisecond, independently of lanes and camera.
const PANORAMA=2, COURSE=3;
const HAZARDS=Object.freeze([
  {id:'rail', at:.205, span:.019, lift:1, label:'单栏'},
  {id:'log', at:.415, span:.015, lift:.75, label:'低障碍'},
  {id:'double-a', at:.642, span:.018, lift:.92, label:'双栏 I'},
  {id:'double-b', at:.724, span:.018, lift:1, label:'双栏 II'}
].map(Object.freeze));
const modern=version=>version===COURSE||version===PANORAMA;
const obstacleSplits=splits=>splits.map((v,i)=>Math.round(v*5.32)+[230,405,230][i]);
const FINISH_HOLD = 680;
const SPRINT_TIME = [0, .24, .58, .82, 1];
const SPRINT_DIST = [0, .185, .475, .735, 1];
const profiles = new WeakMap();
const originalProfiles = new WeakMap();
const baseRunners = new WeakMap();

function profile(runner, original=false) {
  const cache=original?originalProfiles:profiles;
  if (cache.has(runner)) return cache.get(runner);
  const [launch, hill, sprint] = runner.splits;
  const start = launch + hill;
  const times = [0, launch, start, ...SPRINT_TIME.slice(1).map(x => start + x*sprint)];
  const distances = [0, 1/3, ...SPRINT_DIST.map(x => (2+x)/3)];
  if(runner.course===COURSE) {
    // A split-derived launch impulse opens visible gaps before the distance leg settles.
    // All lanes accelerate from rest and still hit the same one-third time/distance knot.
    times.splice(1,0,1650);
    distances.splice(1,0,.036*(18000/launch)**2);
  }
  const slopes = times.slice(1).map((t,i) => (distances[i+1]-distances[i])/(t-times[i]));
  // Zero velocity at the gun; weighted harmonic tangents prevent overshooting knots.
  const rates = [0];
  for(let i=1;i<slopes.length;i++) {
    const prev=times[i]-times[i-1], next=times[i+1]-times[i];
    const a=2*next+prev, b=next+2*prev;
    rates.push((a+b)/(a/slopes[i-1]+b/slopes[i]));
  }
  rates.push(1.055*slopes[slopes.length-1]);
  if(runner.course===COURSE && !original) {
    const i=times.length-2, span=times[i+1]-times[i], distance=distances[i+1]-distances[i];
    rates[i+1]=2*distance/span-rates[i];
  }
  const model = {times, distances, rates};
  cache.set(runner,model);
  return model;
}

function position(runner, elapsed, original=false) {
  if(runner.baseSplits) {
    if(!baseRunners.has(runner))baseRunners.set(runner,{course:runner.course,sprint:runner.sprint,splits:runner.baseSplits});
    let delay=0, rate=1;
    for(const hit of runner.hits) {
      const used=Math.max(0,Math.min(1200,elapsed-hit.at));
      delay+=hit.delay*used/1200;
      if(used>0 && used<1200)rate-=hit.delay/1200;
    }
    const p=position(baseRunners.get(runner),elapsed-delay,original);
    return {...p,speed:p.speed*rate};
  }
  const t=Math.max(0,elapsed), {times, distances, rates}=profile(runner,original);
  const [launch,hill,sprint]=runner.splits;
  const last=times.length-1;
  if (t>=times[last]) return {phase:3,progress:1,used:t-times[last],speed:rates[last]};
  let i=0;
  while (t>=times[i+1]) i++;
  const span=times[i+1]-times[i], u=(t-times[i])/span;
  const a=distances[i], b=distances[i+1], m=rates[i]*span, n=rates[i+1]*span;
  const c=3*(b-a)-2*m-n, d=2*(a-b)+m+n;
  const progress=a+u*(m+u*(c+u*d)), speed=(m+u*(2*c+3*u*d))/span;
  const phase=t<launch?0:t<launch+hill?1:2;
  const used=t-(phase===2?launch+hill:phase===1?launch:0);
  return {phase,progress,used,speed,...(phase===2?{pace:{leg:i-(runner.course===COURSE?3:2),rate:speed*sprint*3}}:{})};
}

function worldPosition(runner, timing) {
  const last=runner.splits[2];
  const speed=timing.speed ?? (timing.phase<3 ? (timing.pace?.rate ?? 1)/(3*runner.splits[timing.phase])
    : (runner.sprint===1 ? (1-SPRINT_DIST[3])/(1-SPRINT_TIME[3]) : 1)/(3*last));
  if(timing.phase<3) return {distance:timing.progress,speed};
  // Coast at the crossing speed before smoothly decelerating inside the safety apron.
  // Each athlete remains visible in the portrait view, without changing their score.
  const straight=.024, buffer=.108, travel=speed*timing.used;
  const tail=Math.exp(-Math.max(0,travel-straight)/(buffer-straight));
  return {distance:1+(travel<=straight?travel:straight+(buffer-straight)*(1-tail)),speed:speed*tail};
}
function jumpAt(runner,distance) {
  if(runner.course!==COURSE) return null;
  const hazard=HAZARDS.find(h=>distance>h.at-h.span && distance<h.at+h.span);
  if(!hazard)return null;
  const u=(distance-hazard.at)/hazard.span;
  return {hazard,height:hazard.lift*Math.cos(u*Math.PI/2)**2,state:u<-.1?'takeoff':u>.1?'landing':'clearance'};
}
function timeAt(runner,distance) {
  let lo=0,hi=runner.ms;
  for(let n=0;n<40;n++){const t=(lo+hi)/2;if(position(runner,t).progress<distance)lo=t;else hi=t;}
  return (lo+hi)/2;
}
function jumpEvents(runner) {
  if(runner.course!==COURSE)return [];
  return HAZARDS.map(h=>({hazard:h.id,takeoff:timeAt(runner,h.at-h.span),crossing:timeAt(runner,h.at),landing:timeAt(runner,h.at+h.span)}));
}

function canSettle(result, elapsed) { return elapsed>=result.duration+FINISH_HOLD; }

// On the union of both profiles' knots, a distance gap is cubic. Its stationary
// points bracket every possible crossing, including multiple passes in one leg.
function passes(player,rival,end) {
  const knots=[...new Set([0,end,...profile(player).times,...profile(rival).times].filter(t=>t<=end))].sort((a,b)=>a-b);
  const gap=t=>position(player,t).progress-position(rival,t).progress;
  const slope=t=>position(player,t).speed-position(rival,t).speed;
  const events=[];
  let behind=false;
  for(let i=1;i<knots.length;i++) {
    const left=knots[i-1],right=knots[i],span=right-left,g0=gap(left),g1=gap(right);
    const m=slope(left)*span,n=slope(right)*span,d=2*(g0-g1)+m+n,c=3*(g1-g0)-2*m-n;
    const a=3*d,b=2*c,disc=b*b-4*a*m;
    const roots=Math.abs(a)<1e-12?(Math.abs(b)<1e-12?[]:[-m/b]):disc>=0?[(-b-Math.sqrt(disc))/(2*a),(-b+Math.sqrt(disc))/(2*a)]:[];
    const bounds=[left,...roots.filter(x=>x>0&&x<1).sort((a,b)=>a-b).map(x=>left+x*span),right];
    for(let j=1;j<bounds.length;j++) {
      let lo=bounds[j-1],hi=bounds[j];
      if(gap(lo)<-1e-10)behind=true;
      if(behind && gap(hi)>1e-10) {
        if(gap(lo)<=0)for(let k=0;k<32;k++) {const mid=(lo+hi)/2;if(gap(mid)<=0)lo=mid;else hi=mid;}
        events.push(lo);behind=false;
      }
    }
  }
  return events;
}

module.exports={ COURSE, PANORAMA, HAZARDS, FINISH_HOLD, modern, obstacleSplits, position, worldPosition, jumpAt, jumpEvents, canSettle, passes };
