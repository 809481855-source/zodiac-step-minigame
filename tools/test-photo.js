// 测试照片工具：给 JPEG 写入/刷新 EXIF 拍摄时间与定位，让打卡校验可以反复测试。
// 用法：node tools/test-photo.js <照片.jpg> [分钟偏移] [纬度] [经度]
// 例：  node tools/test-photo.js tools/test-photo-badminton.jpg -5 31.2304 121.4737
// 只改 EXIF，不重新编码图片，所以画质与内容保持不变。
const fs = require('node:fs');
const P = require('../src/photo-meta');

// 组装一个最小的 EXIF APP1：IFD0 指向 Exif IFD（拍摄时间）与 GPS IFD（经纬度）。
function exifSegment(ms, lat, lng) {
  const date = new Date(ms + 8 * 3600 * 1000), pad = n => String(n).padStart(2, '0');
  const stamp = `${date.getUTCFullYear()}:${pad(date.getUTCMonth() + 1)}:${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
  const tiff = [];
  const u16 = v => tiff.push(v & 255, (v >> 8) & 255);
  const u32 = v => tiff.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255);
  const entry = (tag, type, count, value) => { u16(tag); u16(type); u32(count); u32(value); };
  const hasGps = Number.isFinite(lat) && Number.isFinite(lng);
  const ifd0 = 1 + (hasGps ? 1 : 0), ifd0Size = 2 + 12 * ifd0 + 4;
  const exifIfd = 8 + ifd0Size, exifSize = 2 + 12 + 4;
  const gpsIfd = exifIfd + exifSize, gpsSize = hasGps ? 2 + 12 * 4 + 4 : 0;
  const data = gpsIfd + gpsSize;
  u16(0x4949); u16(42); u32(8);
  u16(ifd0);
  entry(0x8769, 4, 1, exifIfd);
  if (hasGps) entry(0x8825, 4, 1, gpsIfd);
  u32(0);
  u16(1); entry(0x9003, 2, 20, data); u32(0);
  if (hasGps) {
    u16(4);
    entry(0x0001, 2, 2, lat < 0 ? 0x53 : 0x4e);
    entry(0x0002, 5, 3, data + 20);
    entry(0x0003, 2, 2, lng < 0 ? 0x57 : 0x45);
    entry(0x0004, 5, 3, data + 44);
    u32(0);
  }
  for (let i = 0; i < 20; i++) tiff.push(i < stamp.length ? stamp.charCodeAt(i) : 0);
  if (hasGps) {
    for (const value of [lat, lng]) {
      const abs = Math.abs(value), deg = Math.floor(abs), min = Math.floor((abs - deg) * 60);
      const sec = Math.round((((abs - deg) * 60) - min) * 60 * 10000);
      for (const [n, d] of [[deg, 1], [min, 1], [sec, 10000]]) { u32(n); u32(d); }
    }
  }
  const payload = Buffer.from(tiff);
  const head = Buffer.from('Exif\0\0', 'latin1');
  const size = head.length + payload.length + 2;
  const segment = Buffer.alloc(4 + size - 2);
  segment.writeUInt16BE(0xffe1, 0);
  segment.writeUInt16BE(size, 2);
  head.copy(segment, 4);
  payload.copy(segment, 4 + head.length);
  return segment;
}

// 去掉旧的 APP1/Exif，避免多段 EXIF 让解析器读到旧时间。
function withoutExif(bytes) {
  const parts = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) break;
    const marker = bytes[at + 1];
    if (marker === 0xda) { parts.push(bytes.subarray(at)); break; }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { parts.push(bytes.subarray(at, at + 2)); at += 2; continue; }
    const length = bytes.readUInt16BE(at + 2);
    if (length < 2 || at + 2 + length > bytes.length) { parts.push(bytes.subarray(at)); break; }
    const isExif = marker === 0xe1 && bytes.subarray(at + 4, at + 10).toString('latin1') === 'Exif\0\0';
    if (!isExif) parts.push(bytes.subarray(at, at + 2 + length));
    at += 2 + length;
  }
  return Buffer.concat(parts);
}

// 每次写入都带一个唯一的 JPEG 注释段：同一张照片重复测试时指纹不同，不会被判成"重复用图"。
function commentSegment(text) {
  const body = Buffer.from(text, 'latin1');
  const segment = Buffer.alloc(4 + body.length);
  segment.writeUInt16BE(0xfffe, 0);
  segment.writeUInt16BE(body.length + 2, 2);
  body.copy(segment, 4);
  return segment;
}

const [file, offset = '0', latText = '31.2304', lngText = '121.4737'] = process.argv.slice(2);
if (!file) {
  console.error('用法：node tools/test-photo.js <照片.jpg> [分钟偏移] [纬度] [经度]');
  process.exit(1);
}
const original = fs.readFileSync(file);
if (original[0] !== 0xff || original[1] !== 0xd8) {
  console.error('只支持 JPEG 照片：' + file);
  process.exit(1);
}
const minutes = Number(offset);
const lat = Number(latText), lng = Number(lngText);
const ms = Date.now() + (Number.isFinite(minutes) ? minutes : 0) * 60000;
const app1 = exifSegment(ms, lat, lng);
const mark = commentSegment('zodiac test photo ' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
const base = withoutExif(original);
const output = Buffer.concat([base.subarray(0, 2), app1, mark, base.subarray(2)]);
fs.writeFileSync(file, output);
const meta = P.parseExif(output);
console.log(`已写入：${file}`);
console.log(`拍摄时间：${P.formatStamp(meta.time)}（北京时间）`);
console.log(`定位：${Number.isFinite(meta.lat) ? `${meta.lat.toFixed(4)}, ${meta.lng.toFixed(4)}` : '无'}`);
console.log(`照片指纹：${P.hashBytes(output)}（每次运行都会变化，可反复测试打卡）`);
console.log('提示：未配置审核服务时只校验照片带有拍摄时间；配置审核服务后需落在计划时段前后 10 分钟内。');
