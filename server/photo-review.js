// 打卡照片审核服务：接收小游戏上传的照片，调用视觉模型判断「本人 + 运动元素」，只回结论。
// 部署：PHOTO_AI_ENDPOINT（OpenAI 兼容的 https 地址）、PHOTO_AI_KEY、PHOTO_AI_MODEL。
// 密钥只存在服务端环境变量里，绝不下发到客户端。
const http = require('node:http');
const { SPORTS } = require('../src/core');
const { parseVerdict } = require('../src/photo-review');

const PHOTO_LIMIT = 6 * 1024 * 1024;
const BODY_LIMIT = PHOTO_LIMIT + 256 * 1024;
const PROMPT = [
  '你是运动打卡照片的审核员。只判断这张照片，不要展开解释。',
  '1) person：画面里是否有真实的人（真人照片，不是卡通、海报、证件、纯风景、截图）。',
  '2) sport：画面里是否同时出现运动或锻炼的相关元素（球场、跑道、器械、瑜伽垫、泳池、运动装备、出汗或运动中的动作等）。',
  '3) screenshot：是否是手机屏幕截图、翻拍屏幕或带明显 UI 水印的图片。',
  '只输出 JSON，不要输出其他文字：{"person":true或false,"sport":true或false,"screenshot":true或false,"reason":"不超过 20 字的中文原因"}'
].join('\n');
// 提前结束的打卡收益按实际时长折算，内容审核放宽：不要求出现本人，只要与运动相关即可。
const EARLY_PROMPT = [
  '你是运动打卡照片的审核员，本次是玩家提前结束运动，收益已按实际时长折算。只判断这张照片，不要展开解释。',
  '1) sport：画面是否与运动或锻炼相关（球场、跑道、泳池、器械、瑜伽垫、运动装备、运动服、出汗、运动记录等）。',
  '2) screenshot：是否是手机屏幕截图、翻拍屏幕或带明显 UI 水印的图片。',
  '出现真人更好，但不要求必须有人。只输出 JSON，不要输出其他文字：{"person":true或false,"sport":true或false,"screenshot":true或false,"reason":"不超过 20 字的中文原因"}'
].join('\n');

function fail(status, reason) { throw Object.assign(Error(reason), { status, reason }); }

function loadConfig(env) {
  const url = String(env.PHOTO_AI_ENDPOINT || '').trim();
  const key = String(env.PHOTO_AI_KEY || '').trim();
  const model = String(env.PHOTO_AI_MODEL || '').trim();
  if (!/^https:\/\/\S+$/.test(url) || !key || !/^[A-Za-z0-9._:-]{1,80}$/.test(model)) {
    throw Error('Set PHOTO_AI_ENDPOINT (https), PHOTO_AI_KEY and PHOTO_AI_MODEL on the server.');
  }
  return { url, key, model };
}

// 只解析一个文件字段加少量文本字段的 multipart，够用且不引入第三方依赖。
function boundaryOf(contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  return match ? (match[1] || match[2]).trim() : '';
}

function parseMultipart(body, boundary) {
  const parts = [];
  const buffer = Buffer.concat([Buffer.from('\r\n'), body]);
  const delimiter = Buffer.from('\r\n--' + boundary);
  let at = buffer.indexOf(delimiter);
  while (at >= 0) {
    const start = at + delimiter.length;
    const next = buffer.indexOf(delimiter, start);
    if (next < 0) break;
    const chunk = buffer.subarray(start + 2, next);
    const headEnd = chunk.indexOf('\r\n\r\n');
    if (headEnd > 0) {
      const head = chunk.subarray(0, headEnd).toString('utf8');
      const name = /name="([^"]*)"/i.exec(head);
      const type = /content-type:\s*([^\r\n;]+)/i.exec(head);
      if (name) parts.push({
        name: name[1], type: type ? type[1].trim().toLowerCase() : '',
        file: /filename="[^"]*"/i.test(head), data: chunk.subarray(headEnd + 4)
      });
    }
    at = next;
  }
  return parts;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('error', reject);
    req.on('aborted', () => reject(fail(400, 'PAYLOAD')));
    req.on('data', chunk => {
      size += chunk.length;
      if (size > BODY_LIMIT) return reject(fail(413, 'PAYLOAD'));
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

function context(fields) {
  const rows = [];
  if (fields.sport) rows.push('运动项目：' + fields.sport);
  if (fields.minutes) rows.push('计划时长：' + fields.minutes + ' 分钟');
  return rows.length ? '\n打卡上下文：' + rows.join('，') : '';
}

function earlyOf(fields) {
  return fields && (fields.early === '1' || fields.early === 'true');
}

function createReviewer(config, fetchImpl = fetch) {
  if (!config || !config.url || !config.key || !config.model) throw Error('Photo reviewer is not configured.');
  return async function review(input) {
    const early = earlyOf(input.fields);
    const payload = {
      model: config.model, temperature: 0, max_tokens: 160, messages: [{
        role: 'user',
        content: [
          { type: 'text', text: (early ? EARLY_PROMPT : PROMPT) + context(input.fields || {}) },
          { type: 'image_url', image_url: { url: `data:${input.type};base64,${input.bytes.toString('base64')}` } }
        ]
      }]
    };
    let response;
    try {
      response = await fetchImpl(config.url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.key },
        body: JSON.stringify(payload)
      });
    } catch (_) { fail(503, 'UNAVAILABLE'); }
    if (!response.ok) fail(503, 'UNAVAILABLE');
    let data;
    try { data = await response.json(); } catch (_) { fail(502, 'VERDICT'); }
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const verdict = parseVerdict(text, { requirePerson: !early });
    if (!verdict) fail(502, 'VERDICT');
    return { ok: verdict.ok, reason: verdict.reason };
  };
}

function createServer(config, fetchImpl = fetch) {
  const review = createReviewer(config, fetchImpl);
  return http.createServer(async (req, res) => {
    const respond = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      if (req.method !== 'POST' || req.url !== '/photo/review') return respond(404, { error: 'NOT_FOUND' });
      const boundary = boundaryOf(req.headers['content-type']);
      if (!/^multipart\/form-data\b/i.test(req.headers['content-type'] || '') || !boundary) return respond(415, { error: 'PAYLOAD' });
      const parts = parseMultipart(await readBody(req), boundary);
      const photo = parts.find(part => part.name === 'photo' && part.file && part.data.length);
      if (!photo) return respond(400, { error: 'PHOTO' });
      if (photo.data.length > PHOTO_LIMIT) return respond(413, { error: 'PHOTO' });
      if (photo.data[0] !== 0xff || photo.data[1] !== 0xd8) return respond(415, { error: 'PHOTO' });
      const fields = Object.fromEntries(parts.filter(part => !part.file).map(part => [part.name, part.data.toString('utf8').slice(0, 64)]));
      if (fields.sport && !SPORTS.includes(fields.sport)) return respond(400, { error: 'FIELDS' });
      const verdict = await review({ bytes: photo.data, type: photo.type || 'image/jpeg', fields });
      return respond(200, verdict);
    } catch (err) {
      // 不记录照片、密钥或请求体，只回错误码。
      return respond(err.status || 503, { error: err.reason || 'UNAVAILABLE' });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8788);
  const server = createServer(loadConfig(process.env));
  server.requestTimeout = 25000;
  server.listen(port, '127.0.0.1', () => console.log('Photo review service listening on loopback port ' + port));
}

module.exports = { loadConfig, createReviewer, createServer, parseMultipart, PHOTO_LIMIT };
