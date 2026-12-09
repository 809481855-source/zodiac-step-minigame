'use strict';
const {COURSE,HAZARDS,jumpAt,worldPosition}=require('./race-motion');
const stages={grid:'起跑全宽',launch:'起跑跟随',leaders:'领先组跟拍',player:'你的生肖 · 跟踪',fast:'极速选手 · 跟拍',wide:'赛况全景',attack:'气性攻击 · 特写',sprint:'冲刺跟拍',finish:'终点广角 · 锁定'};
const center=(number,count)=>(number-.5)/count;
const COURSE_BOUNDS=Object.freeze({before:-.116,after:1.126,railBefore:-.079,railAfter:1.086});
const TRACK_SCALE=2;
const grid={focus:.077/TRACK_SCALE,lane:.5,screenX:.5,screenY:.53,zoom:1};
const finish={...grid,focus:1-.032/TRACK_SCALE,screenY:.50,zoom:1};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b));
function smooth(x) {const t=clamp(x);return t*t*(3-2*t);}
function blend(a,b,t) {
  return {focus:a.focus+(b.focus-a.focus)*t,lane:a.lane+(b.lane-a.lane)*t,
    screenX:a.screenX+(b.screenX-a.screenX)*t,screenY:a.screenY+(b.screenY-a.screenY)*t,zoom:a.zoom+(b.zoom-a.zoom)*t};
}
function cameraPlan(result) {
  const first=result.ranks[0].ms, long=result.snapshot.course===COURSE;
  const lastLeg=result.runners.map(r=>r.splits[0]+r.splits[1]).sort((a,b)=>a-b)[Math.floor(result.runners.length/3)];
  const plan={leaders:long?3850:1500,player:long?15700:3990,
    sprint:Math.min(lastLeg,first-(long?6700:2700)),returnAt:first-(long?4650:1460),lockedAt:first-(long?2170:585),long};
  const shots=[], duration=long?3000:1000, edge=long?700:250;
  const add=(at,stage,target)=>{
    if(at<plan.leaders+edge || at+duration>plan.returnAt || (at<plan.sprint+1500 && at+duration>plan.sprint) || shots.some(s=>at<s.end+edge && at+duration+edge>s.at))return;
    shots.push({at,end:at+duration,stage,target});
  };
  for(const event of result.attacks||[])add(event.at,'attack',event.attacker);
  if(long)for(let at=9000;at+duration<plan.returnAt;at+=10000) {
    const order=require('./core').liveStandings(result,at);
    const fastest=order.filter(q=>q.phase<3).sort((a,b)=>worldPosition(b.runner,b).speed-worldPosition(a.runner,a).speed || a.number-b.number)[0];
    if(fastest)add(at,'fast',fastest.runner.id);
    add(at+5000,'wide');
  }
  plan.shots=shots.sort((a,b)=>a.at-b.at);
  return plan;
}
function shotAt(plan,order,t) {
  if(t<0)return {...grid,stage:'grid',locked:false};
  if(t>=plan.lockedAt)return {...finish,stage:'finish',locked:true};
  const count=order.length, front=order[0].progress;
  const you=order.find(q=>q.runner.id==='you')??order[0];
  const mean=order.reduce((a,q)=>a+q.progress,0)/count;
  let sum=0,lane=0,distance=0;
  for(const q of order) {
    const w=Math.exp((q.progress-front)*64);
    sum+=w;lane+=w*center(q.number,count);distance+=w*q.progress;
  }
  const opening={...grid,focus:mean+.081/TRACK_SCALE};
  const followWeight=smooth((t-(plan.long?580:300))/(plan.long?1450:650));
  const launch=blend(grid,opening,followWeight);
  const leaders={focus:distance/sum+.035/TRACK_SCALE,lane:lane/sum,screenX:.5,screenY:.53,zoom:count>6?1.94:1.55};
  const player={focus:you.progress+.036/TRACK_SCALE,lane:center(you.number,count),screenX:.33,screenY:.54,zoom:count>6?2.45:1.74};
  const sprint={...player,focus:you.progress+(.050+.07*Math.max(0,front-you.progress))/TRACK_SCALE,zoom:count>6?3.05:2.16};
  const blendFor=plan.long?1650:710;
  if(t<plan.leaders)return {...launch,stage:'launch',locked:false};
  if(t<plan.player)return {...blend(launch,leaders,smooth((t-plan.leaders)/blendFor)),stage:'leaders',locked:false};
  if(t<plan.sprint)return {...blend(leaders,player,smooth((t-plan.player)/blendFor)),stage:'player',locked:false};
  const racing=blend(player,sprint,smooth((t-plan.sprint)/(plan.long?1650:530)));
  return {...blend(racing,finish,smooth((t-plan.returnAt)/(plan.lockedAt-plan.returnAt))),stage:'sprint',locked:false};
}
function projection(width,height,field,view={top:Math.min(233,height*.29),bottom:height-85},camera=grid) {
  const {top,bottom}=view, sceneHeight=Math.max(1,bottom-top);
  const laneSpan=width*.96*camera.zoom;
  const density=sceneHeight/.49*camera.zoom*TRACK_SCALE;
  const cx=width*camera.screenX-camera.lane*laneSpan, cy=top+sceneHeight*camera.screenY+camera.focus*density;
  const point=(distance,lane)=>[cx+lane*laneSpan,cy-distance*density];
  const distanceAt=y=>(cy-y)/density, acrossAt=x=>(x-cx)/laneSpan;
  return {point,distanceAt,acrossAt,size:Math.min(46,width*.864/field*.89)*camera.zoom,
    bounds:{left:cx,right:cx+laneSpan,high:point(COURSE_BOUNDS.after,0)[1],low:point(COURSE_BOUNDS.before,0)[1],top,bottom}};
}
function raceFrame(result,plan,order,time,width,height,view) {
  const field=order.length,base=shotAt(plan,order,time);
  let camera=base;
  const shot=plan.shots?.find(s=>time>=s.at && time<s.end);
  if(shot && !base.locked) {
    const subject=order.find(q=>q.runner.id===shot.target);
    const target=shot.stage==='wide'?{focus:order.reduce((sum,q)=>sum+q.progress,0)/field+.035/TRACK_SCALE,lane:.5,screenX:.5,screenY:.53,zoom:1.18}
      :subject?{focus:subject.progress+.036/TRACK_SCALE,lane:center(subject.number,field),screenX:.5,screenY:.54,zoom:field>6?2.2:1.65}:base;
    const edge=plan.long?700:250,weight=smooth(Math.min((time-shot.at)/edge,(shot.end-time)/edge));
    camera={...blend(base,target,weight),stage:weight>0?shot.stage:base.stage,locked:false,...(subject?{target:subject.runner.id}:{})};
  }
  const {point,distanceAt,acrossAt,size,bounds}=projection(width,height,field,view,camera);
  const active=order.find(q=>q.phase<3),leader=active?.runner.id??order[0].runner.id;
  const runners=order.map(timing=>{
    const {distance,speed}=worldPosition(timing.runner,timing),lane=center(timing.number,field);
    const [x,y]=point(distance,lane),jump=jumpAt(timing.runner,distance);
    return {...timing,lane,distance,speed,x,y,size,jump,leading:timing.runner.id===leader};
  }).sort((a,b)=>a.y-b.y);
  const obstacles=result.snapshot.course===COURSE?HAZARDS:[];
  return {camera,point,distanceAt,acrossAt,bounds,runners,obstacles,finishers:order.filter(q=>q.phase===3).length};
}
module.exports={stages,center,cameraPlan,projection,raceFrame,COURSE_BOUNDS,TRACK_SCALE};
