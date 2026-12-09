'use strict';
const C=require('./core');

const taunts=['追得上我吗？','先走一步啦！','冠军我先预订！'];
const replies=['别得意！','我可不会输！','等着瞧！'];
const complaints=['怎么这么远！','我的腿呢？','还没到终点吗？','再给我一点力气！'];
const hash=(seed,n)=>{let x=(seed^Math.imul(n+1,0x9e3779b1))>>>0;x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;return x>>>0;};

function dialoguePlan(result,plan) {
  const events=[],seed=result.snapshot.seed>>>0;
  const at=Math.round(plan.leaders+(plan.long?2100:350));
  if(at<plan.player && !plan.shots.some(s=>at>=s.at&&at<s.end)) {
    const order=C.liveStandings(result,at), leader=order[0];
    events.push({at,end:at+2200,id:leader.runner.id,text:taunts[hash(seed,1)%taunts.length],kind:'taunt'});
    order.slice(1).sort((a,b)=>Math.abs(a.progress-leader.progress)-Math.abs(b.progress-leader.progress)||a.number-b.number).slice(0,2).forEach((q,i)=>events.push({at:at+400+i*350,end:at+2200,id:q.runner.id,text:replies[(hash(seed,2)+i)%replies.length],kind:'reply'}));
  }
  const player=result.runners.find(r=>r.id==='you'), bonus=result.snapshot.skillBonus;
  if(result.snapshot.version===2 && Array.isArray(bonus) && player.baseSplits) {
    for(let phase=0;phase<3;phase++) {
      if(!(bonus[phase]>0) || player.baseSplits[phase]<=4000)continue;
      let lo=0,hi=player.ms;
      while(lo<hi){const mid=Math.floor((lo+hi)/2);if(C.position(player,mid).phase>=phase)hi=mid;else lo=mid+1;}
      const time=phase===0?800:lo;
      const skill=C.fixedSkills(player.animal)[phase];
      if(skill && bonus[phase]>=skill.bonus)events.push({at:time,end:time+2000,id:player.id,text:skill.name+'！',kind:'skill'});
    }
  }
  for(const attack of result.attacks||[])events.push({at:attack.at,end:attack.at+2000,id:attack.attacker,text:'看招！',kind:'attack'});
  for(let time=plan.long?12000:3500;time<plan.lockedAt;time+=plan.long?11000:4000) {
    if(events.some(e=>Math.abs(e.at-time)<3000))continue;
    const order=C.liveStandings(result,time), back=order.slice(Math.floor(order.length*2/3)).filter(q=>q.phase<3);
    if(!back.length)continue;
    const n=hash(seed,time),q=back[n%back.length];
    events.push({at:time,end:time+1900,id:q.runner.id,text:complaints[(n>>>8)%complaints.length],kind:'complaint'});
  }
  return events.sort((a,b)=>a.at-b.at);
}

function layoutDialogue(events,scene,time,width,top,bottom) {
  const visible=scene.runners.filter(q=>q.x+q.size>0&&q.x-q.size<width&&q.y+q.size>top&&q.y-q.size*2<bottom);
  const head=q=>{
    const moving=time>0&&q.speed>1e-6, sway=moving?Math.sin(q.distance*1050):0;
    const unit=scene.bounds?(scene.bounds.right-scene.bounds.left)/scene.runners.length:q.size;
    const lift=q.jump?q.jump.height*Math.min(40,unit*.55):moving?Math.abs(sway)*q.size*.055:0;
    const badge=Math.max(13,Math.min(20,q.size*.44));
    return q.y-lift-q.size*.88-badge-2-((q.runner.id==='you'||q.leading)?(scene.camera?.zoom>1.47?17:13):0);
  };
  const obstacles=visible.map(q=>({x:q.x-q.size*.55-4,y:head(q),w:q.size*1.1+8,h:q.y+q.size*.1-head(q)}));
  const placed=[];
  const overlap=(a,b,gap=0)=>a.x<b.x+b.w+gap&&a.x+a.w+gap>b.x&&a.y<b.y+b.h+gap&&a.y+a.h+gap>b.y;
  for(const event of events.filter(e=>time>=e.at&&time<e.end)) {
    const runner=visible.find(q=>q.runner.id===event.id);
    if(!runner)continue;
    const w=Math.max(64,Array.from(event.text).length*12+20),h=26;
    let best=null;
    for(const dy of [0,6,12])for(const dx of [0,-8,8,-16,16]) {
      if(best)break;
      const box={x:Math.round(runner.x-w/2+dx),y:Math.floor(head(runner)-4-h-dy),w,h};
      if(box.x<5||box.x+w>width-5||box.y<top||box.y+h>bottom)continue;
      if(obstacles.some(o=>overlap(box,o,3))||placed.some(o=>overlap(box,o,12)))continue;
      best={...box,...event,anchorX:runner.x,anchorY:head(runner)};
    }
    if(best)placed.push(best);
  }
  return placed;
}
module.exports={dialoguePlan,layoutDialogue};
