// Runs inside the generated HTML, for both file:// and the optional HTTP preview.
const canvas = document.querySelector('canvas');
const status = document.querySelector('#state');
const prefix = location.protocol === 'file:' ? 'offline-preview-' : 'preview-';
const memory = new Map();
let storage;
function useMemory() {
  storage = null;
  status.textContent = '浏览器不允许保存到磁盘；仍可完整试玩，刷新或关闭后，本次进度与战报不会保留。';
}
try { storage = window.localStorage; } catch (_) { useMemory(); }
const wx = {
  onHide(fn) { this.hideCallback=fn; },
  chooseImage(options) {
    const input=document.createElement('input');
    input.type='file';input.accept='image/*';
    input.style.display='none';document.body.appendChild(input);
    let finished=false;
    // 浏览器里同样要拿到原始字节，才能读 EXIF 拍摄时间；读不到就按失败处理。
    const finish=file=>{
      if(finished)return;
      if(!file || !file.type.startsWith('image/')) {finished=true;input.remove();options.fail();return;}
      const reader=new FileReader();
      reader.onload=()=>{
        if(finished)return;
        finished=true;input.remove();
        this.__pickedBytes=reader.result;
        options.success({tempFilePaths:['selected']});
      };
      reader.onerror=()=>{if(finished)return;finished=true;input.remove();options.fail();};
      reader.readAsArrayBuffer(file);
    };
    input.addEventListener('change',()=>finish(input.files && input.files[0]));
    input.addEventListener('cancel',()=>finish());
    input.click();
  },
  onKeyboardInput(fn) { this.keyboardInput=fn; },
  offKeyboardInput() { this.keyboardInput=null; },
  onKeyboardConfirm(fn) { this.keyboardConfirm=fn; },
  offKeyboardConfirm() { this.keyboardConfirm=null; },
  onKeyboardComplete(fn) { this.keyboardComplete=fn; },
  offKeyboardComplete() { this.keyboardComplete=null; },
  showKeyboard(options) {
    const input=document.createElement('input');
    const bounds=canvas.getBoundingClientRect(), r=options.inputRect;
    input.type='text';input.value=options.defaultValue;input.maxLength=options.maxLength;
    input.setAttribute('aria-label','输入内容');input.autocomplete='off';
    Object.assign(input.style,{position:'fixed',left:(bounds.left+r.x)+'px',top:(bounds.top+r.y)+'px',width:r.width+'px',height:r.height+'px',zIndex:'1000',border:'1px solid #dcbecb',borderRadius:'12px',background:'#faf6f7',color:'#30272c',font:'16px sans-serif',padding:'0 14px',outline:'2px solid #ecc2d1'});
    this.keyboardElement=input;
    input.addEventListener('input',()=>{if(this.keyboardInput)this.keyboardInput({value:input.value});});
    input.addEventListener('keydown',e=>{if(e.key==='Enter' && !e.isComposing){e.preventDefault();this.hideKeyboard();}});
    input.addEventListener('blur',()=>this.hideKeyboard());
    document.body.appendChild(input);input.focus();input.select();
  },
  hideKeyboard() {
    const input=this.keyboardElement;
    if(!input)return;
    this.keyboardElement=null;
    const value=input.value;input.remove();
    if(this.keyboardComplete)this.keyboardComplete({value});
  },
  getStorageSync(key) {
    key = prefix + key;
    if (!memory.has(key) && storage) {
      try { memory.set(key, storage.getItem(key)); } catch (_) { useMemory(); }
    }
    try { return JSON.parse(memory.get(key) || 'null'); } catch (_) { return null; }
  },
  setStorageSync(key, value) {
    key = prefix + key;
    const json = JSON.stringify(value);
    memory.set(key, json);
    if (storage) {
      try { storage.setItem(key, json); } catch (_) { useMemory(); }
    }
  }
};
const ui = load('./ui');
ui.setFontFamily('GenKiGothic');
if (document.fonts && document.fonts.load) document.fonts.load('16px "GenKiGothic"').catch(()=>{});
const { mount } = ui;
const { installSportsArt } = load('./sports-art');
installSportsArt(canvas, () => new Image(), SPORTS_PNGS);
const { makeRoster } = load('./art');
const roster = makeRoster({
  makeImage: () => new Image(),
  makeBuffer: () => document.createElement('canvas'),
  embedded: PNGS
});
function size() {
  const { width, height } = canvas.getBoundingClientRect();
  return {width,height,density:window.devicePixelRatio};
}
const shareGame=()=>{
  const url=location.protocol==='http:'||location.protocol==='https:' ? location.origin+location.pathname : '';
  if(!url) { window.alert('离线试玩文件没有可分享的网络链接，请先打开已发布的游戏网页。');return; }
  const copy=()=>{
    const manual=()=>window.prompt('请复制游戏链接分享给朋友：',url);
    if(navigator.clipboard && typeof navigator.clipboard.writeText==='function') {
      try { Promise.resolve(navigator.clipboard.writeText(url)).then(()=>window.alert('游戏链接已复制，可以粘贴分享给朋友。'),manual); } catch (_) { manual(); }
    } else manual();
  };
  if(/MicroMessenger/i.test(navigator.userAgent)) { window.alert('在微信中请点击右上角「···」，选择发送给朋友或分享到朋友圈。');return; }
  if(typeof navigator.share==='function') {
    try { Promise.resolve(navigator.share({title:'十二生肖 · 十五日竞速',text:'快来一起运动吧！',url})).catch(error=>{if(!error || error.name!=='AbortError')copy();}); } catch (_) { copy(); }
  } else copy();
};
const app=mount({canvas,wx,roster,...size(),stepEndpoint:'',photoReviewEndpoint:'',shareGame,
  // 开发者模式：默认开启，正式上线前删除本行 devMode 参数
  devMode:window.__zodiacDevMode!==false,
  createAudioContext:()=>{const AudioContext=window.AudioContext||window.webkitAudioContext;return AudioContext?new AudioContext():null;},
  storageNotice:()=>storage?'':'本次进度不会写入磁盘，关闭后将丢失。',raf:fn=>requestAnimationFrame(fn)});
document.addEventListener('visibilitychange',()=>{if(document.hidden && wx.hideCallback) wx.hideCallback();});
window.addEventListener('resize',()=>app.resize(size()));
let pointerId, pointerAt = 0, pointerEnded = false;
function point(ev) {
  const rect = canvas.getBoundingClientRect();
  return [ev.clientX - rect.left, ev.clientY - rect.top];
}
function release() { pointerId = undefined; pointerAt = 0; }
function cancelGesture() { if (!pointerEnded) { pointerEnded = true; app.touchCancel(); } }
// Pointer Events 缺失的环境（部分微信/安卓 WebView）退回 touch 事件，否则整屏无法点击
if (window.PointerEvent) {
  canvas.addEventListener('pointerdown', ev => {
    if (ev.button !== 0) return;
    // 上一次的 pointerup 丢失时（手指移出画布、系统手势打断）必须能重新开始，否则整屏卡死
    if (pointerId != null && Date.now() - pointerAt > 350) { release(); cancelGesture(); }
    if (pointerId != null) return;
    pointerId = ev.pointerId; pointerAt = Date.now(); pointerEnded = false;
    // 个别环境（含自动化合成事件）不支持指针捕获，失败不能阻断后续点击
    try { canvas.setPointerCapture(pointerId); } catch (_) {}
    app.touchStart(...point(ev));
  });
  canvas.addEventListener('pointermove', ev => { if (ev.pointerId === pointerId) app.touchMove(...point(ev)); });
  canvas.addEventListener('pointerup', ev => {
    if (ev.pointerId !== pointerId) return;
    release(); pointerEnded = true;
    app.touchEnd(...point(ev));
  });
  canvas.addEventListener('pointercancel', ev => {
    if (ev.pointerId !== pointerId) return;
    release(); cancelGesture();
  });
  // 兜底：pointerup/cancel 没有落回画布时，在 window 上收尾，避免指针状态悬空
  const rescue = ev => {
    if (pointerId == null || ev.pointerId !== pointerId) return;
    release();
    if (ev.type === 'pointerup') { pointerEnded = true; app.touchEnd(...point(ev)); }
    else cancelGesture();
  };
  window.addEventListener('pointerup', rescue);
  window.addEventListener('pointercancel', rescue);
  window.addEventListener('blur', () => { if (pointerId != null) { release(); cancelGesture(); } });
} else {
  const touchPoint = ev => {
    const rect = canvas.getBoundingClientRect();
    const t = ev.changedTouches && ev.changedTouches[0];
    return t ? [t.clientX - rect.left, t.clientY - rect.top] : [0, 0];
  };
  canvas.addEventListener('touchstart', ev => {
    if (pointerId != null) return;
    pointerId = ev.changedTouches[0] ? ev.changedTouches[0].identifier : 'touch';
    pointerAt = Date.now(); pointerEnded = false;
    app.touchStart(...touchPoint(ev));
    ev.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', ev => { if (pointerId != null) app.touchMove(...touchPoint(ev)); }, { passive: true });
  canvas.addEventListener('touchend', ev => {
    if (pointerId == null) return;
    release(); pointerEnded = true;
    app.touchEnd(...touchPoint(ev));
    ev.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchcancel', () => { if (pointerId != null) { release(); cancelGesture(); } });
}
canvas.addEventListener('wheel', ev => {
  ev.preventDefault();
  app.scrollBy(ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? canvas.clientHeight : 1), ...point(ev));
}, { passive: false });
