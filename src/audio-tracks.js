'use strict';

// 曲谱数据与音频小工具：只放常量与旋律图案，不含任何 WebAudio 调用。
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

module.exports = { DEFAULT_MUSIC, DEFAULT_SFX, clamp, hz, TRACKS };
