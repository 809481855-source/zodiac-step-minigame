// 打卡照片的本地校验：读 EXIF 拍摄时间与定位、算指纹、按计划时段判定。
// 纯 JS 实现，不依赖 wx、Node 内置模块或网络，微信小游戏与浏览器离线包共用。
const BEIJING = 8 * 3600 * 1000;
const WINDOW = 10 * 60000;
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function toBytes(input) {
  if (!input) return null;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  if (Array.isArray(input)) return Uint8Array.from(input);
  return null;
}

// 双通道 FNV-1a：长度与内容都参与，输出 16 位十六进制，足够挡住同一张照片重复打卡。
function hashBytes(input) {
  const bytes = toBytes(input);
  if (!bytes || !bytes.length) return null;
  let a = 0x811c9dc5, b = (0x9e3779b9 ^ bytes.length) >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul((a ^ bytes[i]) >>> 0, 0x01000193) >>> 0;
    b = (b + bytes[i]) >>> 0;
    b = Math.imul(b ^ (b >>> 13), 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

function formatStamp(ms) {
  const t = new Date(Number(ms) + BEIJING);
  const p = n => String(n).padStart(2, '0');
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}

// EXIF 的时间不带时区，按手机所在地（本项目统一北京时间）解释。
function parseTime(value) {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(value || '').trim());
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  return Date.UTC(year, month - 1, day, hour, minute, second) - BEIJING;
}

function ifdEntries(view, tiff, offset, little) {
  if (!Number.isInteger(offset) || offset < 8 || tiff + offset + 2 > view.byteLength) return null;
  const count = view.getUint16(tiff + offset, little);
  if (!count || count > 256) return null;
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    const at = tiff + offset + 2 + i * 12;
    if (at + 12 > view.byteLength) break;
    const tag = view.getUint16(at, little);
    const type = view.getUint16(at + 2, little);
    const size = (TYPE_SIZE[type] || 1) * view.getUint32(at + 4, little);
    let valueAt = at + 8;
    if (size > 4) {
      valueAt = tiff + view.getUint32(at + 8, little);
      if (valueAt + size > view.byteLength) continue;
    }
    entries.set(tag, { type, at: valueAt, size });
  }
  return entries.size ? entries : null;
}

function ascii(view, entry) {
  if (!entry || entry.type !== 2) return '';
  let text = '';
  for (let i = 0; i < entry.size; i++) {
    const code = view.getUint8(entry.at + i);
    if (!code) break;
    text += String.fromCharCode(code);
  }
  return text;
}

function rational(view, at, little) {
  if (at + 8 > view.byteLength) return NaN;
  const value = view.getUint32(at, little), scale = view.getUint32(at + 4, little);
  return scale ? value / scale : NaN;
}

function degrees(view, entry, little) {
  if (!entry || entry.type !== 5 || entry.size < 24) return NaN;
  const d = rational(view, entry.at, little), m = rational(view, entry.at + 8, little), s = rational(view, entry.at + 16, little);
  if (!Number.isFinite(d) || !Number.isFinite(m) || !Number.isFinite(s)) return NaN;
  return d + m / 60 + s / 3600;
}

// 只认 JPEG 的 EXIF：截图、聊天转发图、压缩后的 PNG 都没有拍摄时间，会被判为不合格。
function parseExif(input) {
  const empty = { time: null, lat: null, lng: null };
  const bytes = toBytes(input);
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return empty;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2, tiff = null;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) break;
    const marker = bytes[at + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { at += 2; continue; }
    if (marker === 0xda) break;
    const length = view.getUint16(at + 2, false);
    if (length < 2 || at + 2 + length > bytes.length) break;
    const p = at + 4;
    if (marker === 0xe1 && bytes[p] === 0x45 && bytes[p + 1] === 0x78 && bytes[p + 2] === 0x69 &&
        bytes[p + 3] === 0x66 && bytes[p + 4] === 0x00 && bytes[p + 5] === 0x00) { tiff = p + 6; break; }
    at += 2 + length;
  }
  if (tiff === null || tiff + 8 > bytes.length) return empty;
  const order = String.fromCharCode(bytes[tiff], bytes[tiff + 1]);
  if (order !== 'II' && order !== 'MM') return empty;
  const little = order === 'II';
  if (view.getUint16(tiff + 2, little) !== 42) return empty;
  const head = ifdEntries(view, tiff, view.getUint32(tiff + 4, little), little);
  if (!head) return empty;
  let time = null, lat = null, lng = null;
  const exif = head.get(0x8769);
  if (exif) {
    const entries = ifdEntries(view, tiff, view.getUint32(exif.at, little), little);
    if (entries) time = parseTime(ascii(view, entries.get(0x9003))) ?? parseTime(ascii(view, entries.get(0x9004)));
  }
  const gps = head.get(0x8825);
  if (gps) {
    const entries = ifdEntries(view, tiff, view.getUint32(gps.at, little), little);
    if (entries) {
      const la = degrees(view, entries.get(0x0002), little), ln = degrees(view, entries.get(0x0004), little);
      if (Number.isFinite(la)) lat = ascii(view, entries.get(0x0001)).toUpperCase() === 'S' ? -la : la;
      if (Number.isFinite(ln)) lng = ascii(view, entries.get(0x0003)).toUpperCase() === 'W' ? -ln : ln;
    }
  }
  return { time, lat, lng };
}

// 时间严格（必须落在计划时段前后 10 分钟内），定位宽松（缺失只提示，不阻断）。
// options.loose 用于未配置审核服务的试玩/本地测试：只要求照片带拍摄时间且不是未来时间，
// 这样固定测试照片可以在本地反复走通打卡；一旦接入审核服务就恢复严格时段校验。
function checkPhoto(plan, meta, photos, hash, options) {
  const loose = !!(options && options.loose);
  if (!plan || !Number.isInteger(plan.minutes) || plan.minutes < 1) return { ok: false, message: '计划数据异常，请重新锁定运动计划。' };
  if (!meta || !Number.isFinite(meta.time)) {
    return { ok: false, message: '照片缺少拍摄时间。请用手机相机直接拍摄原图，不要使用截图、转发的图片或二次保存的相册图。' };
  }
  const start = Number.isFinite(plan.start) ? plan.start
    : Number.isFinite(plan.end) ? plan.end - plan.minutes * 60000 : NaN;
  if (!Number.isFinite(start)) return { ok: false, message: '计划缺少开始时间，请重新锁定运动计划。' };
  const end = Number.isFinite(plan.end) ? plan.end : start + plan.minutes * 60000;
  if (loose ? meta.time > Date.now() + WINDOW : (meta.time < start - WINDOW || meta.time > end + WINDOW)) {
    return { ok: false, message: loose
      ? `照片拍摄于 ${formatStamp(meta.time)}，晚于当前时间，请检查手机时间后重试。`
      : `照片拍摄于 ${formatStamp(meta.time)}，不在本次运动时段（${formatStamp(start)} – ${formatStamp(end)}）前后 10 分钟内。` };
  }
  if (hash && Array.isArray(photos) && photos.includes(hash)) {
    return { ok: false, message: '这张照片已经用于之前的打卡，请重新拍摄真实的运动照片。' };
  }
  const located = Number.isFinite(meta.lat) && Number.isFinite(meta.lng);
  return {
    ok: true,
    located,
    stamp: located ? `${formatStamp(meta.time)} · ${meta.lat.toFixed(4)}, ${meta.lng.toFixed(4)}` : formatStamp(meta.time),
    note: located ? '' : '照片未包含拍摄地点，本次只校验拍摄时间。'
  };
}

module.exports = { BEIJING, WINDOW, toBytes, hashBytes, formatStamp, parseTime, parseExif, checkPhoto };
