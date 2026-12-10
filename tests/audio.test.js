const { test }=require('node:test');
const assert=require('node:assert/strict');
const { createAudioEngine }=require('../src/audio');

function param(initial=0) {
  return {value:initial,setValueAtTime(value){this.value=value;},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}};
}
function fixture() {
  const made={osc:[],gain:[],noise:[]};
  const ctx={
    state:'suspended',sampleRate:48000,currentTime:0,destination:{},
    resume(){this.state='running';return Promise.resolve();},
    suspend(){this.state='suspended';return Promise.resolve();},
    createGain(){const node={gain:param(),connect(){},disconnect(){}};made.gain.push(node);return node;},
    createOscillator(){const node={type:'sine',frequency:param(),connect(){},disconnect(){},start(){node.started=true;},stop(){node.stopped=true;}};made.osc.push(node);return node;},
    createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length)};},
    createBufferSource(){const node={buffer:null,connect(){},disconnect(){},start(){},stop(){this.stopped=true;}};made.noise.push(node);return node;},
    createBiquadFilter(){return {type:'',frequency:param(),Q:param(),connect(){},disconnect(){}};}
  };
  return {ctx,made};
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('音量默认值与滑块范围都会限制在 0 到 1 之间',()=>{
  const engine=createAudioEngine(()=>null);
  assert.equal(engine.musicVolume(),.4);
  assert.equal(engine.sfxVolume(),.7);
  assert.equal(engine.setMusicVolume(2),1);
  assert.equal(engine.setSfxVolume(-3),0);
  assert.equal(engine.setMusicVolume('0.25'),.25);
  assert.equal(engine.setSfxVolume(null),0,'传入空值只读取当前音量');
});

test('解锁前保持静默，解锁后按音量开始排程背景音乐，停止后不再创建节点',async()=>{
  const {ctx,made}=fixture();
  const engine=createAudioEngine(()=>ctx);
  engine.setMusicVolume(.2);
  engine.setSfxVolume(.6);
  engine.music('menu');
  assert.equal(made.osc.length,0,'没有用户手势时不能播放');
  engine.unlock();
  assert.equal(ctx.state,'running');
  assert.deepEqual(made.gain.slice(0,3).map(node=>node.gain.value),[.85,.2,.6],'主通道与两条总线使用各自音量');
  await wait(220);
  assert.ok(made.osc.length>0,'解锁后应排程音乐音符');
  const played=made.osc.length;
  engine.music(null);
  await wait(180);
  assert.equal(made.osc.length,played,'停止音乐后不应继续排程');
  assert.ok(made.osc.some(node=>node.stopped),'停止音乐需要关掉已排程的节点');
});

test('比赛音乐与菜单音乐是两段不同的循环',async()=>{
  const {ctx,made}=fixture();
  const engine=createAudioEngine(()=>ctx);
  engine.unlock();
  engine.music('race');
  ctx.currentTime=1.2;
  await wait(150);
  const raceNotes=made.osc.length;
  assert.ok(raceNotes>0);
  engine.music('menu');
  ctx.currentTime=1.4;
  await wait(150);
  assert.ok(made.osc.length>raceNotes,'切换曲目后继续排程新的音乐');
  engine.pause();
  assert.equal(ctx.state,'suspended','切后台时挂起音频');
});

test('冲锋阶段切到高潮段：曲目更快更密，并有镲片过门与起跑上扬音',async()=>{
  const {ctx,made}=fixture();
  const engine=createAudioEngine(()=>ctx);
  engine.unlock();
  engine.music('race');
  ctx.currentTime=1.2;
  await wait(150);
  const before=made.osc.length;
  engine.music('raceCharge');
  ctx.currentTime=1.4;
  await wait(150);
  assert.ok(made.osc.length>before,'高潮段继续排程音符');
  // 高潮段每步都带八分音符踩镲，会把噪声通道也排满
  assert.ok(made.noise.length>0,'高潮段应有鼓组噪声');
  const noiseBefore=made.noise.length;
  engine.play('crash');
  assert.ok(made.noise.length>noiseBefore,'进入冲锋要有镲片过门');
  engine.play('riser');
  assert.ok(made.noise.length>noiseBefore+1,'起跑前需要有上扬音');
  engine.pause();
});

test('交互音效、枪声与结算音效都会实际发声',()=>{
  const {ctx,made}=fixture();
  const engine=createAudioEngine(()=>ctx);
  engine.unlock();
  const before=made.osc.length;
  engine.play('click');
  assert.ok(made.osc.length>before,'点击音效应创建振荡器');
  const clicks=made.osc.length;
  engine.play('click');
  assert.equal(made.osc.length,clicks,'连续点击做节流，避免爆音');
  const noiseBefore=made.noise.length;
  engine.play('gun');
  assert.ok(made.noise.length>noiseBefore,'枪声需要噪声爆破');
  const notes=made.osc.length;
  engine.play('victory');
  assert.ok(made.osc.length>=notes+8,'结算音效为完整的庆祝旋律');
});

test('没有音频能力或构造失败时保持静默且不中断',()=>{
  for(const factory of [undefined,()=>null,()=>{throw Error('unsupported');},()=>({})]) {
    const engine=createAudioEngine(factory);
    assert.doesNotThrow(()=>{
      engine.unlock();
      engine.music('menu');
      engine.play('gun');
      engine.play('victory');
      engine.setMusicVolume(.5);
      engine.setSfxVolume(.5);
      engine.pause();
    });
  }
});
