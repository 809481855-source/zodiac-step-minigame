'use strict';

// 程序化音频引擎：不依赖任何外部音频文件，直接用 WebAudio 合成背景音乐、
// 比赛音乐与交互音效。浏览器与微信小游戏共用；缺少 WebAudio 时全静默降级。
// 曲谱数据见 audio-tracks.js，音效表见 audio-sfx.js。
const { DEFAULT_MUSIC, DEFAULT_SFX, clamp, hz, TRACKS } = require('./audio-tracks');
const { playSfx } = require('./audio-sfx');

function createAudioEngine(createContext) {
  let ctx = null, master = null, musicBus = null, sfxBus = null, synthBus = null;
  let noiseBuffer = null, failed = false;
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
      master = ctx.createGain(); musicBus = ctx.createGain(); sfxBus = ctx.createGain(); synthBus = ctx.createGain();
      master.gain.value = .85;
      musicBus.gain.value = volumes.music;
      sfxBus.gain.value = volumes.sfx;
      synthBus.gain.value = .8;
      // 合成器（和弦扫弦、琶音）统一过一个低通，避免手机外放刺耳
      let out = synthBus;
      if (typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 4200;
        synthBus.connect(filter); out = filter;
      }
      musicBus.connect(master); out.connect(musicBus); sfxBus.connect(master);
      master.connect(ctx.destination);
    } catch (_) { ctx = null; master = musicBus = sfxBus = synthBus = null; failed = true; }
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

  function tone(t, freq, dur, type, vol, bus, glide, track, detune) {
    if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine';
    try {
      osc.frequency.setValueAtTime(freq, t);
      if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, glide), t + dur);
      if (detune) osc.detune.value = detune;
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(.001, vol), t + .014);
      gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
      osc.connect(gain); gain.connect(bus || sfxBus);
      osc.start(t); osc.stop(t + dur + .02);
      if (track) nodes.push(osc);
    } catch (_) {}
  }
  function ensureNoise() {
    if (noiseBuffer || !ctx) return noiseBuffer;
    try {
      const rate = ctx.sampleRate || 44100, length = Math.floor(rate * .5);
      const buffer = ctx.createBuffer(1, length, rate), data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      noiseBuffer = buffer;
    } catch (_) { noiseBuffer = null; }
    return noiseBuffer;
  }
  function noise(t, dur, vol, freq, type, bus) {
    if (!ctx || !ensureNoise()) return;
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
  // 底鼓：低频快速下滑，撑起每拍
  function kick(t, vol) {
    if (!ctx || !vol) return;
    try {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + .12);
      gain.gain.setValueAtTime(Math.max(.001, vol), t);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .22);
      osc.connect(gain); gain.connect(musicBus);
      osc.start(t); osc.stop(t + .24);
      nodes.push(osc);
    } catch (_) {}
  }
  // 反拍和弦扫弦：两组微失谐锯齿波堆叠，模拟经典 Eurobeat 的合成器墙
  function stab(t, chord, vol, dur, shift) {
    if (!ctx || !vol) return;
    for (const midi of chord) {
      tone(t, hz(midi + shift), dur, 'sawtooth', vol / 2, synthBus, 0, true, -7);
      tone(t, hz(midi + shift), dur, 'sawtooth', vol / 2, synthBus, 0, true, 7);
    }
  }

  function scheduleStep(track, i, t) {
    const shift = track.shift || 0;
    if (track.kick[i]) kick(t, track.kickVol);
    if (track.snare[i] && track.snareVol) noise(t, .1, track.snareVol, 1900, 'bandpass', musicBus);
    if (track.hat[i] && track.hatVol) noise(t, .045, track.hatVol, 7200, 'highpass', musicBus);
    if (track.crash && track.crash[i]) noise(t, 1.1, .3, 5600, 'highpass', musicBus);
    const note = track.lead[i];
    if (note) {
      tone(t, hz(note + shift), track.leadDur, 'sawtooth', track.leadVol, synthBus, 0, true);
      if (track.octave) tone(t, hz(note + shift + 12), track.leadDur, 'square', track.leadVol * .45, synthBus, 0, true);
    }
    const low = track.bass[i];
    if (low) tone(t, hz(low + shift), track.bassDur, track.bassType || 'sine', track.bassVol, musicBus, 0, true);
    if (track.stab && track.stab[i] && track.stabVol) {
      const chord = track.chords[Math.floor(i / track.barSteps) % track.chords.length];
      stab(t, chord, track.stabVol, track.stabDur, shift);
    }
    if (track.pad && i % track.barSteps === 0) {
      const chord = track.pad[Math.floor(i / track.barSteps) % track.pad.length];
      for (const pitch of chord) tone(t, hz(pitch), track.padDur, 'sine', track.padVol, musicBus, 0, true);
    }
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
    while (next < horizon && guard++ < 40) {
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

  // 起跑前 2.8 秒的上升音：噪声扫频 + 上扬音，收尾接发令枪
  function riser(t, dur) {
    if (!ctx || !ensureNoise()) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer; source.loop = true;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(.0001, t);
      gain.gain.exponentialRampToValueAtTime(.32, t + dur * .92);
      gain.gain.exponentialRampToValueAtTime(.0001, t + dur);
      let tail = gain;
      if (typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(280, t);
        filter.frequency.exponentialRampToValueAtTime(6200, t + dur);
        gain.connect(filter); tail = filter;
      }
      source.connect(gain); tail.connect(sfxBus);
      source.start(t); source.stop(t + dur + .05);
      tone(t, 220, dur, 'sawtooth', .05, sfxBus, 1500);
    } catch (_) {}
  }

  function sfx(name, t) {
    playSfx(String(name), t, { tone, noise, riser, gap, sfxBus });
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
