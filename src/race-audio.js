function createRaceAudio(createContext, muted=false, output) {
  let context, lastStage=null, lastTarget, sprint=false, lastSound=-Infinity, nodes=[];
  function stop() {
    for(const node of nodes) { try { node.stop(); } catch (_) {} }
    nodes=[];
  }
  function unlock() {
    try {
      if(!context && createContext) context=createContext();
      if(context && context.state==='suspended' && typeof context.resume==='function') {
        const resumed=context.resume();
        if(resumed && typeof resumed.catch==='function') resumed.catch(()=>{});
      }
    } catch (_) {}
  }
  function play(kind, now) {
    if(muted || !context || (kind!=='sprint' && now-lastSound<700) || context.state==='suspended') return;
    try {
      const oscillator=context.createOscillator(), gain=context.createGain(), t=context.currentTime;
      oscillator.type=kind==='sprint'?'sawtooth':'sine';
      oscillator.frequency.setValueAtTime(kind==='sprint'?330:520,t);
      oscillator.frequency.exponentialRampToValueAtTime(kind==='sprint'?720:260,t+.18);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.exponentialRampToValueAtTime(kind==='sprint'?.075:.045,t+.025);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.22);
      // 传入 output 时接入统一的音效通道，跟随设置里的音效音量
      const destination=typeof output==='function'?output():null;
      oscillator.connect(gain);gain.connect(destination||context.destination);
      nodes.push(oscillator);
      oscillator.onended=()=>{nodes=nodes.filter(node=>node!==oscillator);try { oscillator.disconnect();gain.disconnect(); } catch (_) {}};
      oscillator.start(t);oscillator.stop(t+.23);lastSound=now;
    } catch (_) {}
  }
  return {
    unlock,
    reset() { stop();lastStage=null;lastTarget=undefined;sprint=false;lastSound=-Infinity; },
    stop,
    setMuted(value) { muted=!!value;if(muted)stop(); },
    isMuted() { return muted; },
    update(stage, now, target) {
      if(lastStage===null) { lastStage=stage;lastTarget=target;return; }
      if(stage===lastStage && target===lastTarget)return;
      lastStage=stage;lastTarget=target;
      if(stage==='sprint' && !sprint) { sprint=true;play('sprint',now); }
      else play('camera',now);
    }
  };
}
module.exports={createRaceAudio};
