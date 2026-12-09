const { test }=require('node:test');
const assert=require('node:assert/strict');
const { createRaceAudio }=require('../src/race-audio');

function fixture() {
  const sounds=[];
  const param={setValueAtTime(){},exponentialRampToValueAtTime(){}};
  const context={state:'suspended',currentTime:0,destination:{},resume(){this.state='running';return Promise.resolve();},
    createGain(){return {gain:param,connect(){},disconnect(){}};},
    createOscillator(){const sound={frequency:param,connect(){},disconnect(){},start(){sounds.push(this);},stop(){this.stops=(this.stops||0)+1;}};return sound;}};
  return {sounds,context,audio:createRaceAudio(()=>context)};
}

test('unlock, transitions, throttle, sprint and replay',()=>{
  const {audio,sounds,context}=fixture();
  audio.update('grid',0);audio.update('launch',100);
  assert.equal(sounds.length,0);
  audio.unlock();assert.equal(context.state,'running');
  audio.update('leaders',1000);audio.update('leaders',1100);audio.update('player',1200);
  assert.equal(sounds.length,1);
  audio.update('sprint',2000);assert.equal(sounds.length,2);assert.equal(sounds[1].type,'sawtooth');
  audio.update('attack',2800);audio.update('sprint',3600);assert.equal(sounds[3].type,'sine');
  audio.reset();audio.update('grid',0);audio.update('sprint',10);assert.equal(sounds[4].type,'sawtooth');
});

test('mute, stop and unsupported or rejected audio never interrupt play',async()=>{
  const {audio,sounds}=fixture();audio.unlock();audio.update('grid',0);audio.update('launch',1000);
  audio.setMuted(true);assert.equal(sounds[0].stops,2);
  audio.update('sprint',2000);assert.equal(sounds.length,1);
  audio.setMuted(false);audio.update('finish',3000);assert.equal(sounds.length,2);
  audio.stop();assert.equal(sounds[1].stops,2);
  const unavailable=createRaceAudio(()=>{throw Error('unsupported');});
  assert.doesNotThrow(()=>{unavailable.unlock();unavailable.update('grid',0);unavailable.update('launch',1000);});
  const rejected=createRaceAudio(()=>({state:'suspended',resume:()=>Promise.reject(Error('blocked'))}));
  rejected.unlock();await new Promise(resolve=>setImmediate(resolve));
});

test('sprint bypasses camera throttle and still throttles following camera sounds',()=>{
  const {audio,sounds}=fixture();audio.unlock();
  audio.update('grid',0);audio.update('attack',1000,'rat');audio.update('sprint',1100);
  assert.deepEqual(sounds.map(sound=>sound.type),['sine','sawtooth']);
  audio.update('finish',1200);assert.equal(sounds.length,2);
  audio.update('sprint',2000);assert.equal(sounds[2].type,'sine');
});

test('camera target changes trigger transitions without repeating unchanged shots',()=>{
  const {audio,sounds}=fixture();audio.unlock();
  audio.update('attack',0,'rat');audio.update('attack',1000,'ox');
  audio.update('attack',2000,'ox');assert.equal(sounds.length,1);
  audio.update('attack',2100,'tiger');assert.equal(sounds.length,2);
  audio.update('attack',2200,'rabbit');assert.equal(sounds.length,2);
  audio.update('attack',3000,'rabbit');assert.equal(sounds.length,2);
  audio.reset();audio.update('attack',4000,'rat');assert.equal(sounds.length,2);
  audio.update('attack',5000,'ox');assert.equal(sounds.length,3);
});
