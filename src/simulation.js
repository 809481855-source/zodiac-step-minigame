const C = require('./core');

function createSimulation(saved, now) {
  const start=saved && Number.isFinite(C.dateMs(saved.start)) ? saved.start : '';
  const days={};
  for(const date of Object.keys(saved && saved.days || {})) {
    const value=saved.days[date];
    if(C.validDay(C.seasonDay(date,start)) && Number.isSafeInteger(value) && value>=0) days[date]=value;
  }
  return {start,days,training:C.training(saved && saved.training,days,{start}),running:false,last:null,remainder:0};
}

function startSeason(sim, now) {
  Object.assign(sim,createSimulation({start:C.bjDay(now)},now));
}

function setRunning(sim, running, now) {
  if(running && (!sim.start || !C.validDay(C.seasonDay(C.bjDay(now),sim.start)))) return;
  if(sim.running && !running) advance(sim,now);
  if(sim.running===running) return;
  sim.running=running;
  sim.last=running?now:null;
}

function advance(sim, now) {
  if(!sim.running || sim.last===null) return false;
  if(now<sim.last) { sim.last=now;return false; }
  const first=sim.last+1000-sim.remainder;
  const count=Math.floor((now-sim.last+sim.remainder)/1000);
  sim.remainder=(now-sim.last+sim.remainder)%1000;
  sim.last=now;
  if(!count) return false;
  const seasonStart=Date.parse(sim.start+'T00:00:00+08:00');
  let changed=false;
  for(let day=0;day<15;day++) {
    const dayStart=seasonStart+day*86400000;
    const from=Math.max(0,Math.ceil((dayStart-first)/1000));
    const to=Math.min(count,Math.ceil((dayStart+86400000-first)/1000));
    if(to<=from) continue;
    const date=C.dayPlus(sim.start,day);
    sim.days[date]=(sim.days[date]||0)+to-from;
    changed=true;
  }
  if(now>=seasonStart+C.SEASON_DAYS*86400000) { sim.running=false;sim.last=null;sim.remainder=0; }
  if(!changed) return false;
  sim.training=C.training(sim.training,sim.days,{start:sim.start});
  return true;
}

module.exports={createSimulation,startSeason,setRunning,advance};
