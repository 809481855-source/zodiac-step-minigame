const { makeRoster } = require('./src/art');
const { mount, setFontFamily } = require('./src/ui');
const { stepEndpoint, competitionEndpoint, photoReviewEndpoint, rewardedAdUnitId } = require('./src/config');
const { installSportsArt } = require('./src/sports-art');
// The first Canvas created in the main context is the on-screen Canvas.
const canvas = wx.createCanvas();
try {
  if(typeof wx.loadFont==='function') {
    const family=wx.loadFont('assets/fonts/GenKiGothic-Subset.ttf');
    if(family) setFontFamily(family);
  }
} catch (_) {}
installSportsArt(canvas, () => typeof wx.createImage==='function' ? wx.createImage() : canvas.createImage());
function windowMetrics(resized) {
  const info=typeof wx.getWindowInfo==='function'?wx.getWindowInfo():wx.getSystemInfoSync();
  const safe=info.safeArea||{},width=resized?.windowWidth??info.windowWidth,height=resized?.windowHeight??info.windowHeight;
  let top=safe.top||0;
  if(typeof wx.getMenuButtonBoundingClientRect==='function') {
    const menu=wx.getMenuButtonBoundingClientRect();
    if(menu&&menu.height>0&&menu.bottom<height/5)top=Math.max(top,menu.bottom+3);
  }
  const bottom=typeof safe.bottom==='number'?Math.max(0,height-safe.bottom):0;
  return {width,height,density:info.pixelRatio,top,bottom};
}
const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb) => setTimeout(cb, 32);
const roster = makeRoster({
  makeImage: () => typeof wx.createImage==='function' ? wx.createImage() : canvas.createImage(),
  makeBuffer: (width,height) => typeof wx.createOffscreenCanvas==='function'
    ? wx.createOffscreenCanvas({type:'2d',width,height}) : wx.createCanvas()
});
// 开发者模式：ui.mount 默认开启（DEV_MODE_DEFAULT），上线前删除 ui.js 中标注的开发模式代码
const shareGame=()=>{
  if(typeof wx.shareAppMessage==='function') {
    try { wx.shareAppMessage({title:'十二生肖 · 十五日竞速，快来一起运动吧！'}); return; } catch (_) {}
  }
  if(typeof wx.showModal==='function') wx.showModal({title:'分享游戏',content:'请点击右上角菜单，选择分享给朋友或分享到朋友圈（以微信提供的选项为准）。',showCancel:false});
};
const app=mount({canvas,wx,roster,...windowMetrics(),raf,stepEndpoint,competitionEndpoint,photoReviewEndpoint,rewardedAdUnitId,shareGame});
if(typeof wx.onWindowResize==='function')wx.onWindowResize(event=>app.resize(windowMetrics(event?.size??event)));
let tracking = false, finger;
const touches = event => Array.from(event.changedTouches || []);
const point = t => [t.clientX == null ? t.x : t.clientX, t.clientY == null ? t.y : t.clientY];
wx.onTouchStart(event => {
  const t = touches(event)[0];
  if (!tracking && t) { tracking=true; finger=t.identifier; app.touchStart(...point(t)); }
});
wx.onTouchMove(event => {
  const t = touches(event).find(t => t.identifier === finger);
  if (tracking && t) app.touchMove(...point(t));
});
wx.onTouchEnd(event => {
  const t = touches(event).find(t => t.identifier === finger);
  if (tracking && t) { tracking=false; app.touchEnd(...point(t)); }
});
if (typeof wx.onTouchCancel === 'function') wx.onTouchCancel(() => {tracking=false; app.touchCancel();});
