'use strict';

// 交互音效表：只描述“什么时候发什么声”，底层合成由音频引擎注入。
const hz = require('./audio-tracks').hz;

function playSfx(name, t, kit) {
  const { tone, noise, riser, gap } = kit;
  switch (name) {
    case 'click':
      if (gap('click', 40)) {
        tone(t, 760, .09, 'triangle', .5, kit.sfxBus, 900);
        tone(t + .01, 1180, .05, 'sine', .12, kit.sfxBus);
      }
      break;
    case 'tick':
      if (gap('tick', 70)) tone(t, 1320, .04, 'sine', .22, kit.sfxBus);
      break;
    case 'back':
      if (gap('click', 40)) tone(t, 540, .12, 'triangle', .45, kit.sfxBus, 320);
      break;
    case 'confirm':
      tone(t, 784, .11, 'triangle', .42, kit.sfxBus);
      tone(t + .08, 1046, .18, 'triangle', .36, kit.sfxBus);
      break;
    case 'coin':
      tone(t, 1046, .12, 'triangle', .4, kit.sfxBus);
      tone(t + .07, 1318, .14, 'triangle', .36, kit.sfxBus);
      tone(t + .14, 1568, .24, 'sine', .4, kit.sfxBus);
      break;
    case 'countdown':
      tone(t, 660, .14, 'square', .2, kit.sfxBus);
      break;
    case 'riser':
      riser(t, 2.8);
      break;
    case 'crash':
      noise(t, 1.3, .34, 5200, 'highpass', kit.sfxBus);
      tone(t, 1046, .5, 'triangle', .16, kit.sfxBus);
      break;
    case 'gun':
      tone(t, 180, .22, 'sine', .7, kit.sfxBus, 44);
      noise(t, .26, .55, 1500, 'lowpass', kit.sfxBus);
      break;
    case 'victory': {
      const notes = [72, 76, 79, 84];
      notes.forEach((pitch, i) => tone(t + i * .12, hz(pitch), .42, 'triangle', .4, kit.sfxBus));
      for (const pitch of [72, 76, 79, 84]) tone(t + .52, hz(pitch), 1.25, 'sine', .3, kit.sfxBus);
      tone(t + .7, hz(96), .5, 'sine', .12, kit.sfxBus);
      break;
    }
    default:
      break;
  }
}

module.exports = { playSfx };
