const { test } = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/core');
const P = require('../src/photo-meta');
const { parseVerdict, reviewPhoto } = require('../src/photo-review');
const { loadConfig, createServer } = require('../server/photo-review');

// 与 tests/game.test.js 相同的 EXIF 构造器：DateTimeOriginal 按北京时间写入。
const exifJpeg = (ms, gps) => {
  const date = new Date(ms + 8 * 3600 * 1000), pad = n => String(n).padStart(2, '0');
  const stamp = `${date.getUTCFullYear()}:${pad(date.getUTCMonth() + 1)}:${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
  const tiff = [];
  const le16 = v => tiff.push(v & 255, (v >> 8) & 255);
  const le32 = v => tiff.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255);
  const entry = (tag, type, count, value) => { le16(tag); le16(type); le32(count); le32(value); };
  const ifd0 = 1 + (gps ? 1 : 0), ifd0Size = 2 + 12 * ifd0 + 4, exifIfd = 8 + ifd0Size, exifSize = 2 + 12 + 4;
  const gpsIfd = exifIfd + exifSize, gpsSize = gps ? 2 + 12 * 4 + 4 : 0, data = gpsIfd + gpsSize;
  le16(0x4949); le16(42); le32(8);
  le16(ifd0);
  entry(0x8769, 4, 1, exifIfd);
  if (gps) entry(0x8825, 4, 1, gpsIfd);
  le32(0);
  le16(1); entry(0x9003, 2, 20, data); le32(0);
  if (gps) {
    le16(4);
    entry(0x0001, 2, 2, gps.lat < 0 ? 0x53 : 0x4e);
    entry(0x0002, 5, 3, data + 20);
    entry(0x0003, 2, 2, gps.lng < 0 ? 0x57 : 0x45);
    entry(0x0004, 5, 3, data + 44);
    le32(0);
  }
  for (let i = 0; i < 20; i++) tiff.push(i < stamp.length ? stamp.charCodeAt(i) : 0);
  if (gps) {
    [[gps.lat, data + 20], [gps.lng, data + 44]].forEach(([value, offset]) => {
      assert.equal(tiff.length, offset);
      const abs = Math.abs(value), deg = Math.floor(abs), min = Math.floor((abs - deg) * 60), sec = Math.round(((abs - deg) * 60 - min) * 60 * 10000);
      for (const [n, d] of [[deg, 1], [min, 1], [sec, 10000]]) { le32(n); le32(d); }
    });
  }
  const length = 2 + 6 + tiff.length;
  return Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, (length >> 8) & 255, length & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xd9]);
};

test('EXIF 解析出拍摄时间与 GPS，截图类图片没有拍摄时间', () => {
  const at = Date.parse('2026-12-09T10:30:00Z');
  const meta = P.parseExif(exifJpeg(at, { lat: 31.2304, lng: 121.4737 }));
  assert.equal(meta.time, at);
  assert.ok(Math.abs(meta.lat - 31.2304) < 1e-4);
  assert.ok(Math.abs(meta.lng - 121.4737) < 1e-4);
  assert.deepEqual(P.parseExif(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), { time: null, lat: null, lng: null });
  assert.deepEqual(P.parseExif(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])), { time: null, lat: null, lng: null });
  assert.deepEqual(P.parseExif(null), { time: null, lat: null, lng: null });
  // 时间按北京时间解释：直接写字面量时偏移固定 +8 小时
  assert.equal(P.parseTime('2026:12:09 18:30:00'), Date.parse('2026-12-09T10:30:00Z'));
  assert.equal(P.parseTime('乱码'), null);
  assert.equal(P.formatStamp(at), '2026-12-09 18:30');
});

test('照片指纹稳定、区分内容且不依赖 Node 内置模块', () => {
  const a = P.hashBytes(Uint8Array.from([1, 2, 3, 4]));
  assert.match(a, /^[a-f0-9]{16}$/);
  assert.equal(a, P.hashBytes(Uint8Array.from([1, 2, 3, 4]).buffer));
  assert.equal(a, P.hashBytes(Uint8Array.from([0, 1, 2, 3, 4]).buffer.slice(1)));
  assert.notEqual(a, P.hashBytes(Uint8Array.from([1, 2, 3, 5])));
  assert.notEqual(a, P.hashBytes(Uint8Array.from([1, 2, 3])));
  assert.equal(P.hashBytes(null), null);
});

test('照片时间必须落在计划时段，定位缺失只提示，重复用图被拒绝', () => {
  const start = Date.parse('2026-12-09T10:00:00Z');
  const plan = { sport: '跑步', minutes: 30, date: '2026-12-09', start };
  const inside = P.checkPhoto(plan, { time: start + 25 * 60000, lat: null, lng: null }, [], 'aaaaaaaaaaaaaaaa');
  assert.equal(inside.ok, true);
  assert.equal(inside.stamp, '2026-12-09 18:25');
  assert.ok(inside.note.includes('拍摄地点'));
  const located = P.checkPhoto(plan, { time: start + 60000, lat: 31.2304, lng: 121.4737 }, [], 'bbbbbbbbbbbbbbbb');
  assert.ok(located.stamp.includes('31.2304, 121.4737'));
  assert.equal(located.note, '');
  const missing = P.checkPhoto(plan, { time: null, lat: null, lng: null }, [], 'cccccccccccccccc');
  assert.equal(missing.ok, false);
  assert.ok(missing.message.includes('拍摄时间'));
  const early = P.checkPhoto(plan, { time: start - 11 * 60000, lat: null, lng: null }, [], 'dddddddddddddddd');
  assert.equal(early.ok, false);
  assert.ok(early.message.includes('不在本次运动时段'));
  assert.equal(P.checkPhoto(plan, { time: start - 9 * 60000, lat: null, lng: null }, [], 'e').ok, true);
  assert.equal(P.checkPhoto(plan, { time: start + 40 * 60000, lat: null, lng: null }, [], 'f').ok, true);
  assert.equal(P.checkPhoto(plan, { time: start + 41 * 60000, lat: null, lng: null }, [], 'g').ok, false);
  const repeated = P.checkPhoto(plan, { time: start + 25 * 60000, lat: 1, lng: 1 }, ['aaaaaaaaaaaaaaaa'], 'aaaaaaaaaaaaaaaa');
  assert.equal(repeated.ok, false);
  assert.ok(repeated.message.includes('之前的打卡'));
  // 提前结束的计划按实际结束时间收口
  assert.equal(P.checkPhoto({ ...plan, end: start + 10 * 60000 }, { time: start + 19 * 60000, lat: null, lng: null }, [], 'h').ok, true);
  assert.equal(P.checkPhoto({ ...plan, end: start + 10 * 60000 }, { time: start + 21 * 60000, lat: null, lng: null }, [], 'h').ok, false);
});

test('未配置审核服务时只要求照片带拍摄时间，不校验运动时段', () => {
  const start = Date.parse('2026-12-09T10:00:00Z');
  const plan = { sport: '羽毛球', minutes: 30, date: '2026-12-09', start };
  const old = { time: start - 24 * 3600000, lat: null, lng: null };
  assert.equal(P.checkPhoto(plan, old, [], 'a1a1a1a1a1a1a1a1', { loose: true }).ok, true);
  assert.equal(P.checkPhoto(plan, old, [], 'a1a1a1a1a1a1a1a1').ok, false);
  const future = P.checkPhoto(plan, { time: Date.now() + 60 * 60000, lat: null, lng: null }, [], 'b2b2b2b2b2b2b2b2', { loose: true });
  assert.equal(future.ok, false);
  assert.ok(future.message.includes('晚于当前时间'));
  assert.equal(P.checkPhoto(plan, { time: null }, [], 'c3c3c3c3c3c3c3c3', { loose: true }).ok, false);
  assert.equal(P.checkPhoto(plan, old, ['a1a1a1a1a1a1a1a1'], 'a1a1a1a1a1a1a1a1', { loose: true }).ok, false);
});

test('照片结算只依赖墙钟，退出游戏后仍按计划补齐时长', () => {
  const plan = (value = {}) => ({ exercise: { days: {}, counts: {}, photos: [], plan: { sport: '跑步', minutes: 30, date: '2026-12-09', start: 1000, ...value } } });
  const fresh = plan();
  assert.equal(C.settleExercise(fresh, 1000 + 29 * 60000), fresh);
  assert.equal(fresh.exercise.plan.end, undefined);
  const settled = C.settleExercise(fresh, 1000 + 30 * 60000);
  assert.equal(settled.exercise.plan.end, 1000 + 30 * 60000);
  assert.equal(fresh.exercise.plan.end, undefined);
  assert.equal(C.settleExercise(settled, 1000 + 240 * 60000), settled);
  // 旧存档没有开始时间时，以首次结算时间为起点
  const legacy = plan({ start: undefined });
  assert.equal(C.settleExercise(legacy, 5000).exercise.plan.start, 5000);
  assert.equal(C.settleExercise({ exercise: { plan: null } }, 5000).exercise.plan, null);
});

test('打卡照片哈希写进存档并去重、限长', () => {
  let state = C.normalizeState({ version: 1, demo: { exercise: { plan: { sport: '跑步', minutes: 30, date: '2000-01-01' } } } });
  state = C.completeExercise(state, 'demo', '2000-01-01', () => 0, 'a'.repeat(16).replace(/a/g, '1'));
  assert.deepEqual(state.demo.exercise.photos, ['1'.repeat(16)]);
  state = C.normalizeState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(state.demo.exercise.photos, ['1'.repeat(16)]);
  state.demo.exercise.plan = { sport: '跑步', minutes: 30, date: '2000-01-01' };
  state = C.completeExercise(state, 'demo', '2000-01-01', () => 0, '1'.repeat(16));
  assert.deepEqual(state.demo.exercise.photos, ['1'.repeat(16)]);
  const dirty = C.normalizeState({ version: 1, demo: { exercise: { photos: ['x', 42, 'a'.repeat(16), 'a'.repeat(16)] } } });
  assert.deepEqual(dirty.demo.exercise.photos, ['a'.repeat(16)]);
});

test('审核结论解析兼容纯 JSON、代码块与字段式结论', () => {
  assert.deepEqual(parseVerdict('{"ok":true,"reason":"合格"}'), { ok: true, reason: '合格' });
  assert.deepEqual(parseVerdict('```json\n{"person":true,"sport":true,"screenshot":false,"reason":"球场跑步"}\n```'), { ok: true, reason: '球场跑步' });
  assert.deepEqual(parseVerdict({ person: true, sport: false, screenshot: false, reason: '未见运动元素' }), { ok: false, reason: '未见运动元素' });
  assert.equal(parseVerdict({ person: true, sport: true, screenshot: true }).ok, false);
  assert.equal(parseVerdict('看不清'), null);
  assert.equal(parseVerdict(null), null);
  // 提前结束的打卡收益低，只要求与运动相关：没有人也算通过，截图仍然拒绝
  assert.deepEqual(parseVerdict({ person: false, sport: true, screenshot: false, reason: '球拍特写' }, { requirePerson: false }), { ok: true, reason: '球拍特写' });
  assert.equal(parseVerdict({ person: false, sport: false, screenshot: false }, { requirePerson: false }).ok, false);
  assert.equal(parseVerdict({ person: false, sport: true, screenshot: true }, { requirePerson: false }).ok, false);
  assert.equal(parseVerdict({ person: false, sport: true, screenshot: false }).ok, false);
});

test('上传审核失败与异常返回都不会放行打卡', () => {
  const run = (wx, url) => {
    let result;
    reviewPhoto(wx, url, 'local', {}, value => { result = value; });
    return result;
  };
  assert.equal(run({}, '').ok, false);
  assert.ok(run({}, 'https://game.example/photo/review').message.includes('无法上传'));
  const noService = run({
    uploadFile: options => options.fail()
  }, 'https://game.example/photo/review');
  assert.equal(noService.ok, false);
  const broken = run({ uploadFile: options => options.success({ statusCode: 200, data: 'ok' }) }, 'https://game.example/photo/review');
  assert.equal(broken.ok, false);
  const rejected = run({ uploadFile: options => options.success({ statusCode: 200, data: '{"person":true,"sport":false,"reason":"未见运动元素"}' }) }, 'https://game.example/photo/review');
  assert.equal(rejected.ok, false);
  assert.ok(rejected.message.includes('未见运动元素'));
  const passed = run({ uploadFile: options => options.success({ statusCode: 200, data: '{"person":true,"sport":true,"screenshot":false}' }) }, 'https://game.example/photo/review');
  assert.equal(passed.ok, true);
  // 提前结束：只要运动相关即可
  let relaxed;
  reviewPhoto({ uploadFile: options => options.success({ statusCode: 200, data: '{"person":false,"sport":true,"screenshot":false,"reason":"球场"}' }) },
    'https://game.example/photo/review', 'local', {}, value => { relaxed = value; }, { requirePerson: false });
  assert.equal(relaxed.ok, true);
  let sent;
  run({ uploadFile: options => { sent = options; options.success({ statusCode: 200, data: '{"ok":true}' }); } }, 'https://game.example/photo/review');
  assert.equal(sent.name, 'photo');
  assert.equal(sent.filePath, 'local');
});

test('审核服务配置缺失或不安全时直接拒绝启动', () => {
  assert.throws(() => loadConfig({}), /PHOTO_AI_ENDPOINT/);
  assert.throws(() => loadConfig({ PHOTO_AI_ENDPOINT: 'http://ai.example/v1', PHOTO_AI_KEY: 'k', PHOTO_AI_MODEL: 'm' }), /PHOTO_AI_ENDPOINT/);
  assert.deepEqual(loadConfig({ PHOTO_AI_ENDPOINT: 'https://ai.example/v1/chat/completions', PHOTO_AI_KEY: 'k', PHOTO_AI_MODEL: 'vision-mini' }), { url: 'https://ai.example/v1/chat/completions', key: 'k', model: 'vision-mini' });
});

const withServer = async (config, fake, run) => {
  const server = createServer(config, fake);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try { return await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
};
const post = (base, bytes, fields = {}) => {
  const form = new FormData();
  form.append('photo', new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg');
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  return fetch(base + '/photo/review', { method: 'POST', body: form });
};
const config = { url: 'https://ai.example/v1/chat/completions', key: 'secret', model: 'vision-mini' };

test('审核服务把照片交给视觉模型，只回结论', async () => {
  const calls = [];
  const fake = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"person":true,"sport":true,"screenshot":false,"reason":"球场跑步"}' } }] }) };
  };
  await withServer(config, fake, async base => {
    const response = await post(base, exifJpeg(Date.parse('2026-12-09T10:00:00Z')), { sport: '跑步', minutes: '30' });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, reason: '球场跑步' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, config.url);
    assert.equal(calls[0].options.headers.Authorization, 'Bearer secret');
    const sent = JSON.parse(calls[0].options.body);
    assert.equal(sent.model, 'vision-mini');
    assert.ok(sent.messages[0].content[1].image_url.url.startsWith('data:image/jpeg;base64,'));
    assert.ok(sent.messages[0].content[0].text.includes('跑步'));
  });
});

test('提前结束的打卡只要求照片与运动相关，服务端按放宽规则判定', async () => {
  const prompts = [];
  const fake = async (url, options) => {
    prompts.push(JSON.parse(options.body).messages[0].content[0].text);
    return { ok: true, json: async () => ({ choices: [{ message: { content: '{"person":false,"sport":true,"screenshot":false,"reason":"球拍特写"}' } }] }) };
  };
  await withServer(config, fake, async base => {
    const early = await post(base, exifJpeg(Date.now()), { sport: '羽毛球', minutes: '30', early: '1' });
    assert.equal(early.status, 200);
    assert.deepEqual(await early.json(), { ok: true, reason: '球拍特写' });
    assert.ok(prompts[0].includes('提前结束'));
    const normal = await post(base, exifJpeg(Date.now()), { sport: '羽毛球', minutes: '30', early: '0' });
    assert.deepEqual(await normal.json(), { ok: false, reason: '球拍特写' });
    assert.ok(prompts[1].includes('person'));
  });
});

test('审核服务拒绝非照片、非法字段并处理模型异常', async () => {
  const noSport = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '{"person":true,"sport":false,"screenshot":false,"reason":"未见运动元素"}' } }] }) });
  await withServer(config, noSport, async base => {
    const response = await post(base, exifJpeg(Date.now()));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: false, reason: '未见运动元素' });
  });
  const broken = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '看不清' } }] }) });
  await withServer(config, broken, async base => {
    assert.equal((await post(base, exifJpeg(Date.now()))).status, 502);
  });
  const down = async () => ({ ok: false });
  await withServer(config, down, async base => {
    assert.equal((await post(base, exifJpeg(Date.now()))).status, 503);
  });
  await withServer(config, broken, async base => {
    const form = new FormData();
    form.append('photo', new Blob([Uint8Array.from([1, 2, 3])], { type: 'image/png' }), 'a.png');
    assert.equal((await fetch(base + '/photo/review', { method: 'POST', body: form })).status, 415);
    assert.equal((await post(base, exifJpeg(Date.now()), { sport: '不存在的项目' })).status, 400);
    assert.equal((await fetch(base + '/photo/review', { method: 'POST', body: 'x' })).status, 415);
    assert.equal((await fetch(base + '/other', { method: 'POST', body: 'x' })).status, 404);
  });
});
