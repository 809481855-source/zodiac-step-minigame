const W = 390, KEY = 'zodiac-five-days-v1', NAV = 78;
const B = {
  bg:'#fbf6ef', panel:'#fff', line:'#ece1d2', light:'#3b3125', dim:'#6b5c48', faint:'#7c6d5a',
  pink:'#8a6412', blush:'#f9e3b2', rose:'#e9c87d', mint:'#a9d8bd', leaf:'#3f6b52',
  sky:'#a9c1d8', blue:'#6a5738', lavender:'#cdbd8f', gold:'#7a5a12', honey:'#fdf5e2', track:'#f3ead9'
};
// 设计语言：四档圆角、六级字号、三档按钮高度、固定间距，全站只用这些值。
const R = { sm:10, md:14, lg:18, xl:22 };
const FS = { h1:24, sheet:20, h2:16, h3:15, body:13, sub:12, cap:11 };
const BTN = { sm:40, md:44, lg:50 };
const PAD = { page:20, card:16 };
const ticks = n => (n / 1000).toFixed(2) + 's';
const fmtClock = ms => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
  return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
};
const num = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const snackIcons=['🥕','🍎','🍌','🎃','🍐','🍊','🍓','🍠','🧊','🍰','🥣','🍱','🍪','🌿'];
const feedDuration=4500, feedBubbleStart=750;
const trackPreview=(()=>{try{const m=/[?&]track=(\d+)/.exec((globalThis.location&&globalThis.location.search)||'');return m?Math.min(4,Math.max(0,Number(m[1]))):null;}catch(_){return null;}})();
module.exports = { W, KEY, NAV, B, R, FS, BTN, PAD, ticks, fmtClock, num, snackIcons, feedDuration, feedBubbleStart, trackPreview };
