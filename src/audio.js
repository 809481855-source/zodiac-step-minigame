'use strict';

// 程序化音频引擎：不依赖任何外部音频文件，直接用 WebAudio 合成背景音乐、
// 比赛音乐与交互音效。浏览器与微信小游戏共用；缺少 WebAudio 时全静默降级。
const DEFAULT_MUSIC = .4, DEFAULT_SFX = .7;
const clamp = value => Math.max(0, Math.min(1, Number.isFinite(+value) ? +value : 0));
const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
// 把一小节（16 个十六分音符）的图案复制成整段循环
const rep = (bar, times = 4) => [].concat(...Array.from({ length: times }, () => bar));
const zeros = count => new Array(count).fill(0);

// 比赛用欧陆节拍（Eurobeat）动机：每拍底鼓、反拍贝斯、反拍和弦扫弦、十六分音符琶音。
// 全部为原创旋律，只借用这一类曲风的编曲语言（4/4 强拍、反拍推进、连续琶音）。
const EB_KICK = rep([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
const EB_SNARE = rep([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]);
const EB_HAT = rep([0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]);
const EB_HAT_DOUBLE = rep([0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
const EB_STAB = rep([0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0]);
const EB_BASS = root => rep([0, 0, root, 0, 0, 0, root, 0, 0, 0, root, 0, 0, 0, root, 0]);
const EB_BASS_LINE = [45, 41, 48, 43].reduce((all, root) => all.concat(EB_BASS(root)), []);
const EB_CRASH = [1].concat(zeros(63));
const EB_CHORDS = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]];
const EB_LEAD = [
  69, 72, 76, 81, 76, 72, 76, 81, 84, 81, 76, 72, 76, 81, 84, 81,
  65, 69, 72, 77, 72, 69, 72, 77, 81, 77, 72, 69, 72, 77, 81, 77,
  67, 72, 76, 79, 76, 72, 76, 79, 84, 79, 76, 72, 76, 79, 84, 79,
  67, 71, 74, 79, 74, 71, 74, 79, 83, 79, 74, 71, 74, 79, 83, 79
];

// 四段循环音乐：menu 轻松欢快；raceIntro 起跑铺垫；race 比赛主段；raceCharge 冲锋（冲刺）高潮段。
// lead / bass / hat / snare / kick / crash / stab 每个元素对应一个十六分音符步。
const TRACKS = {
  menu: {
    bpm: 104, division: 2, barSteps: 8, leadDur: .34, leadVol: .13,
    bassDur: .34, bassVol: .2, bassType: 'sine',
    hatVol: .06, snareVol: 0, kickVol: 0, padVol: .05, padDur: 1.7,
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
    hat: [
      0, 1, 0, 1, 0, 1, 0, 1,
      0, 1, 0, 1, 0, 1, 0, 1,
      0, 1, 0, 1, 0, 1, 0, 1,
      0, 1, 0, 1, 0, 1, 0, 1
    ],
    snare: [], kick: [], crash: [], stab: [], chords: [], stabVol: 0, stabDur: 0,
    pad: [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]]
  },
  raceIntro: {
    bpm: 158, division: 4, barSteps: 16, shift: 0,
    leadDur: .09, leadVol: 0, bassDur: .11, bassVol: .13, bassType: 'triangle',
    hatVol: .05, snareVol: .1, kickVol: .4, stabVol: .018, stabDur: .12,
    padVol: 0, padDur: 0, octave: false,
    lead: zeros(64), bass: EB_BASS_LINE, kick: EB_KICK, snare: EB_SNARE, hat: EB_HAT,
    crash: zeros(64), stab: EB_STAB, chords: EB_CHORDS, pad: null
  },
  race: {
    bpm: 158, division: 4, barSteps: 16, shift: 0,
    leadDur: .09, leadVol: .055, bassDur: .11, bassVol: .17, bassType: 'triangle',
    hatVol: .055, snareVol: .13, kickVol: .42, stabVol: .045, stabDur: .12,
    padVol: 0, padDur: 0, octave: false,
    lead: EB_LEAD, bass: EB_BASS_LINE, kick: EB_KICK, snare: EB_SNARE, hat: EB_HAT, crash: EB_CRASH, stab: EB_STAB, chords: EB_CHORDS, pad: null
  },
  raceCharge: {
    bpm: 176, division: 4, barSteps: 16, shift: 2,
    leadDur: .085, leadVol: .07, bassDur: .1, bassVol: .19, bassType: 'triangle',
    hatVol: .06, snareVol: .15, kickVol: .46, stabVol: .06, stabDur: .1,
    padVol: 0, padDur: 0, octave: true,
    lead: EB_LEAD, bass: EB_BASS_LINE, kick: EB_KICK, snare: EB_SNARE, hat: EB_HAT_DOUBLE,
    crash: EB_CRASH, stab: EB_STAB, chords: EB_CHORDS, pad: null
  }
};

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
      case 'riser':
        riser(t, 2.8);
        break;
      case 'crash':
        noise(t, 1.3, .34, 5200, 'highpass', sfxBus);
        tone(t, 1046, .5, 'triangle', .16, sfxBus);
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
