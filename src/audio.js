'use strict';

// 程序化音频引擎：不依赖任何外部音频文件，直接用 WebAudio 合成背景音乐、
// 比赛音乐与交互音效。浏览器与微信小游戏共用；缺少 WebAudio 时全静默降级。
const DEFAULT_MUSIC = .4, DEFAULT_SFX = .7;
const clamp = value => Math.max(0, Math.min(1, Number.isFinite(+value) ? +value : 0));
const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);

// 两段循环音乐：menu 轻松欢快，race 明快有推进感。
// lead / bass / perc 每个元素对应一个节拍步，0 表示休止；perc 中 1=沙锤、2=军鼓。
const TRACKS = {
  menu: {
    bpm: 104, division: 2, barSteps: 8, leadDur: .34, leadVol: .13,
    bassDur: .34, bassVol: .2, hatVol: .06, snareVol: 0, padVol: .05, padDur: 1.7,
    lead: [
      72, 0, 76, 0, 79, 0, 76, 0,
      72, 0, 76, 0, 81, 0, 79, 0,
      77, 0, 76, 0, 74, 0, 72, 0,
      74, 0, 76, 0, 79, 0, 0, 0
    ],
    bass: [
      60, 0, 0, 0, 72, 0, 0, 0,
      57, 0, 0, 0, 69, 0, 0, 0,
      53, 0, 0, 0, 65, 0, 0, 0,
      55, 0, 0, 0, 67, 0, 0, 0
    ],
    perc: [
      0, 1, 0, 1, 0, 1, 0, 1,
      0, 1, 0, 1, 0, 1, 0, 1,
      0, 1, 0, 1, 0, 1, 0, 1,
      0, 1, 0, 1, 0, 1, 0, 1
    ],
    pad: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]]
  },
  race: {
    bpm: 150, division: 4, barSteps: 16, leadDur: .13, leadVol: .1,
    bassDur: .1, bassVol: .19, hatVol: .1, snareVol: .2, padVol: 0, padDur: 0,
    lead: [
      72, 0, 0, 76, 0, 0, 79, 0, 76, 0, 72, 0, 79, 0, 76, 0,
      69, 0, 0, 72, 0, 0, 76, 0, 72, 0, 69, 0, 76, 0, 72, 0,
      65, 0, 0, 69, 0, 0, 72, 0, 69, 0, 65, 0, 72, 0, 69, 0,
      67, 0, 0, 71, 0, 0, 74, 0, 71, 0, 67, 0, 74, 0, 71, 0
    ],
    bass: [
      48, 0, 48, 0, 48, 0, 55, 0, 48, 0, 48, 0, 55, 0, 48, 0,
      45, 0, 45, 0, 45, 0, 52, 0, 45, 0, 45, 0, 52, 0, 45, 0,
      41, 0, 41, 0, 41, 0, 48, 0, 41, 0, 41, 0, 48, 0, 41, 0,
      43, 0, 43, 0, 43, 0, 50, 0, 43, 0, 43, 0, 50, 0, 43, 0
    ],
    perc: [
      2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0,
      2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0,
      2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0,
      2, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0
    ],
    pad: null
  }
};

function createAudioEngine(createContext) {
  let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuffer = null, failed = false;
  let wanted = null, current = null, timer = null, step = 0, next = 0, startAt = 0;
  const volumes = { music: DEFAULT_MUSIC, sfx: DEFAULT_SFX };
  const nodes = [];
  const lastPlay = {};

  function build() {
    if (ctx) return ctx;
    if (failed || typeof createContext !== 'function') return null;
    try { ctx = createContext(); } catch (_) { ctx = null; }
    if (!ctx) { failed = true; return null; }
    try {
      master = ctx.createGain(); musicBus = ctx.createGain(); sfxBus = ctx.createGain();
      master.gain.value = .85;
      musicBus.gain.value = volumes.music;
      sfxBus.gain.value = volumes.sfx;
      musicBus.connect(master); sfxBus.connect(master); master.connect(ctx.destination);
    } catch (_) { ctx = null; master = musicBus = sfxBus = null; failed = true; }
    return ctx;
  }
  function busVolume(bus, value) {
    if (!bus || !ctx) return;
    try { bus.gain.value = value; } catch (_) {}
  }
  function setMusicVolume(value) {
    if (value == null) return volumes.music;
    volumes.music = clamp(value);
    busVolume(musicBus, volumes.music);
    return volumes.music;
  }
  function setSfxVolume(value) {
    if (value == null) return volumes.sfx;
    volumes.sfx = clamp(value);
    busVolume(sfxBus, volumes.sfx);
    return volumes.sfx;
  }

  function tone(t, freq, dur, type, vol, bus, glide, track) {
    if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine';
    try {
      osc.frequency.setValueAtTime(freq, t);
      if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glide), t + dur);
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(.001, vol), t + .014);
      gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
      osc.connect(gain); gain.connect(bus || sfxBus);
      osc.start(t); osc.stop(t + dur + .02);
      if (track) nodes.push(osc);
    } catch (_) {}
  }
  function noise(t, dur, vol, freq, type, bus) {
    if (!ctx) return;
    if (!noiseBuffer) {
      try {
        const rate = ctx.sampleRate || 44100, length = Math.floor(rate * .5);
        const buffer = ctx.createBuffer(1, length, rate), data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        noiseBuffer = buffer;
      } catch (_) { return; }
    }
    try {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
      let tail = gain;
      if (typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = type || 'bandpass';
        filter.frequency.value = freq || 2400;
        filter.Q.value = .9;
        gain.connect(filter); tail = filter;
      }
      source.connect(gain); tail.connect(bus || sfxBus);
      source.start(t); source.stop(t + dur + .02);
      if (bus === musicBus) nodes.push(source);
    } catch (_) {}
  }

  function scheduleStep(track, i, t) {
    const note = track.lead[i];
    if (note) tone(t, hz(note), track.leadDur, 'triangle', track.leadVol, musicBus, 0, true);
    const low = track.bass[i];
    if (low) tone(t, hz(low), track.bassDur, 'sine', track.bassVol, musicBus, 0, true);
    if (track.pad && i % track.barSteps === 0) {
      const chord = track.pad[Math.floor(i / track.barSteps) % track.pad.length];
      for (const pitch of chord) tone(t, hz(pitch), track.padDur, 'sine', track.padVol, musicBus, 0, true);
    }
    const beat = track.perc[i];
    if (beat === 1 && track.hatVol) noise(t, .05, track.hatVol, 5200, 'highpass', musicBus);
    else if (beat === 2 && track.snareVol) noise(t, .1, track.snareVol, 1900, 'bandpass', musicBus);
  }
  function stopMusic() {
    for (const node of nodes) { try { node.stop(); } catch (_) {} }
    nodes.length = 0;
  }
  function clearTimer() {
    if (timer) { clearInterval(timer); timer = null; }
  }
  function tick() {
    if (!ctx || !current) { clearTimer(); return; }
    const track = TRACKS[current];
    if (!track) return;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime, horizon = now + .4, span = 60 / track.bpm / track.division;
    let guard = 0;
    while (next < horizon && guard++ < 32) {
      const i = step % track.lead.length, at = next;
      step = (step + 1) % track.lead.length;
      next += span;
      if (at < startAt - .001) continue;
      scheduleStep(track, i, Math.max(at, now + .02));
    }
  }
  function ensureTimer() {
    if (timer || !ctx || typeof setInterval !== 'function') return;
    timer = setInterval(tick, 90);
  }
  function music(kind, delay = 0) {
    wanted = kind || null;
    if (!ctx) return;
    if (!wanted) { current = null; stopMusic(); clearTimer(); return; }
    if (wanted === current && timer) return;
    current = wanted;
    stopMusic();
    step = 0;
    startAt = (ctx.currentTime || 0) + Math.max(0, Number(delay) || 0) / 1000;
    next = startAt;
    ensureTimer();
  }

  function sfx(name, t) {
    switch (name) {
      case 'click':
        if (gap('click', 40)) {
          tone(t, 760, .09, 'triangle', .5, sfxBus, 900);
          tone(t + .01, 1180, .05, 'sine', .12, sfxBus);
        }
        break;
      case 'tick':
        if (gap('tick', 70)) tone(t, 1320, .04, 'sine', .22, sfxBus);
        break;
      case 'back':
        if (gap('click', 40)) tone(t, 540, .12, 'triangle', .45, sfxBus, 320);
        break;
      case 'confirm':
        tone(t, 784, .11, 'triangle', .42, sfxBus);
        tone(t + .08, 1046, .18, 'triangle', .36, sfxBus);
        break;
      case 'coin':
        tone(t, 1046, .12, 'triangle', .4, sfxBus);
        tone(t + .07, 1318, .14, 'triangle', .36, sfxBus);
        tone(t + .14, 1568, .24, 'sine', .4, sfxBus);
        break;
      case 'countdown':
        tone(t, 660, .14, 'square', .2, sfxBus);
        break;
      case 'gun':
        tone(t, 180, .22, 'sine', .7, sfxBus, 44);
        noise(t, .26, .55, 1500, 'lowpass', sfxBus);
        break;
      case 'victory': {
        const notes = [72, 76, 79, 84];
        notes.forEach((pitch, i) => tone(t + i * .12, hz(pitch), .42, 'triangle', .4, sfxBus));
        for (const pitch of [72, 76, 79, 84]) tone(t + .52, hz(pitch), 1.25, 'sine', .3, sfxBus);
        tone(t + .7, hz(96), .5, 'sine', .12, sfxBus);
        break;
      }
      default:
        break;
    }
  }
  function gap(name, ms) {
    const now = Date.now();
    if (now - (lastPlay[name] == null ? -Infinity : lastPlay[name]) < ms) return false;
    lastPlay[name] = now;
    return true;
  }

  return {
    // 首次用户手势时调用，创建并恢复音频上下文
    unlock() {
      if (!build()) return null;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          const resumed = ctx.resume();
          if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {});
        }
      } catch (_) {}
      if (wanted && !timer) music(wanted, 0);
      return ctx;
    },
    // 供比赛镜头音效等外部节点复用同一个上下文与音效通道
    context() { return build(); },
    sfxOut() { return sfxBus; },
    play(name) {
      if (!build()) return;
      if (!ctx || ctx.state === 'closed') return;
      try { sfx(String(name), (ctx.currentTime || 0) + .01); } catch (_) {}
    },
    music,
    setMusicVolume,
    setSfxVolume,
    musicVolume() { return volumes.music; },
    sfxVolume() { return volumes.sfx; },
    // 切后台时静音并挂起，回到前台由 unlock 恢复
    pause() {
      clearTimer();
      stopMusic();
      if (!ctx) return;
      try { if (ctx.state === 'running' && typeof ctx.suspend === 'function') ctx.suspend(); } catch (_) {}
    }
  };
}

module.exports = { createAudioEngine };
