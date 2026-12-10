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
    const finish=file=>{
      if(finished)return;
      finished=true;input.remove();
      if(file && file.type.startsWith('image/')) options.success({tempFilePaths:['selected']});
      else options.fail();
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
const app=mount({canvas,wx,roster,...size(),stepEndpoint:'',
  // 开发者模式：默认开启，正式上线前删除本行 devMode 参数
  devMode:window.__zodiacDevMode!==false,
  createAudioContext:()=>{const AudioContext=window.AudioContext||window.webkitAudioContext;return AudioContext?new AudioContext():null;},
  storageNotice:()=>storage?'':'本次进度不会写入磁盘，关闭后将丢失。',raf:fn=>requestAnimationFrame(fn)});
document.addEventListener('visibilitychange',()=>{if(document.hidden && wx.hideCallback) wx.hideCallback();});
window.addEventListener('resize',()=>app.resize(size()));
let pointerId;
function point(ev) {
  const rect = canvas.getBoundingClientRect();
  return [ev.clientX - rect.left, ev.clientY - rect.top];
}
canvas.addEventListener('pointerdown', ev => {
  if (pointerId != null || ev.button !== 0) return;
  pointerId = ev.pointerId;
  // 个别环境（含自动化合成事件）不支持指针捕获，失败不能阻断后续点击
  try { canvas.setPointerCapture(pointerId); } catch (_) {}
  app.touchStart(...point(ev));
});
canvas.addEventListener('pointermove', ev => { if (ev.pointerId === pointerId) app.touchMove(...point(ev)); });
canvas.addEventListener('pointerup', ev => {
  if (ev.pointerId !== pointerId) return;
  pointerId = undefined;
  app.touchEnd(...point(ev));
});
canvas.addEventListener('pointercancel', ev => {
  if (ev.pointerId !== pointerId) return;
  pointerId = undefined;
  app.touchCancel();
});
canvas.addEventListener('wheel', ev => {
  ev.preventDefault();
  app.scrollBy(ev.deltaY * (ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? canvas.clientHeight : 1), ...point(ev));
}, { passive: false });
