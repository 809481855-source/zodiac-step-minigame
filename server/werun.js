const http = require('node:http');
const { createDecipheriv, createHash } = require('node:crypto');
const { bjDay, dateMs, seasonDay, SEASON_DAYS } = require('../src/core');
const WX_EXCHANGE = 'https://api.weixin.qq.com/sns/jscode2session';
const BODY_LIMIT = 32 * 1024;
function fail(status, reason) { throw Object.assign(new Error(reason), { status, reason }); }
function loadConfig(env) {
  const { WECHAT_APPID: appid, WECHAT_APPSECRET: secret, SEASON_ID: id, SEASON_START_BJ: start } = env;
  if (!/^wx[a-z0-9]{16}$/i.test(appid || '') || !secret || !/^[A-Za-z0-9_-]{1,64}$/.test(id || '') || !Number.isFinite(dateMs(start))) {
    throw Error('Set WECHAT_APPID, WECHAT_APPSECRET, SEASON_ID, SEASON_START_BJ (YYYY-MM-DD) on the server.');
  }
  return { appid, secret, id, start };
}
function base64(x, size) {
  if (typeof x !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(x)) fail(400, 'PAYLOAD');
  const buf = Buffer.from(x, 'base64');
  if (!buf.length || buf.toString('base64') !== x || (size && buf.length !== size)) fail(400, 'PAYLOAD');
  return buf;
}
async function exchange(config, code) {
  const query = new URLSearchParams({ appid: config.appid, secret: config.secret, js_code: code, grant_type: 'authorization_code' });
  const response = await fetch(WX_EXCHANGE + '?' + query, { signal: AbortSignal.timeout(7000), redirect: 'error' });
  if (!response.ok) fail(503, 'UNAVAILABLE');
  const data = await response.json();
  if ([40029, 40163].includes(data.errcode)) fail(401, 'LOGIN');
  if (data.errcode || !data.session_key || !data.openid) fail(503, 'UNAVAILABLE');
  return data;
}
function decrypt(data, encryptedData, iv) {
  try {
    const decipher = createDecipheriv('aes-128-cbc', base64(data.session_key, 16), base64(iv, 16));
    const decrypted = Buffer.concat([decipher.update(base64(encryptedData)), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
  } catch (_) { fail(400, 'PAYLOAD'); }
}
async function sync(config, input, now = Date.now(), exchangeCode = exchange) {
  const date = bjDay(now);
  const leg = seasonDay(date, config.start);
  if (leg < 0) fail(409, 'EARLY');
  if (leg >= SEASON_DAYS) fail(409, 'CLOSED');
  if (!input || typeof input.code !== 'string' || !/^[A-Za-z0-9_-]{1,256}$/.test(input.code)) fail(400, 'LOGIN');
  const { encryptedData, iv } = input;
  if (typeof encryptedData !== 'string' || encryptedData.length > 28000) fail(400, 'PAYLOAD');
  base64(encryptedData); base64(iv, 16);
  const wechat = await exchangeCode(config, input.code);
  const data = decrypt(wechat, encryptedData, iv);
  const mark = data && data.watermark;
  if (!mark || mark.appid !== config.appid || !Number.isSafeInteger(mark.timestamp) ||
      Math.abs(mark.timestamp * 1000 - now) > 10 * 60000 || !Array.isArray(data.stepInfoList)) fail(400, 'PAYLOAD');
  const daily = data.stepInfoList.filter(row => row && Number.isSafeInteger(row.timestamp) &&
    row.timestamp >= 0 && row.timestamp * 1000 <= now + 2 * 60000 && bjDay(row.timestamp * 1000) === date &&
    Number.isSafeInteger(row.step) && row.step >= 0);
  if (!daily.length) fail(409, 'NO_TODAY');
  const account = createHash('sha256').update(config.appid + ':' + wechat.openid).digest('hex');
  return { source: 'wechat', account, seasonId: config.id, start: config.start, date, steps: Math.max(...daily.map(r => r.step)) };
}
function createServer(config, exchangeCode = exchange) {
  return http.createServer(async (req, res) => {
    const respond = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      if (req.method !== 'POST' || req.url !== '/werun/sync') return respond(404, { error: 'NOT_FOUND' });
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return respond(415, { error: 'PAYLOAD' });
      const now = Date.now();
      const buffers = [];
      let bytes = 0;
      // Keep the buffered request bounded. Oversize input does not reach decryption.
      const body = await new Promise((resolve, reject) => {
        req.on('error', reject);
        req.on('aborted', () => reject(Error('aborted')));
        req.on('data', chunk => {
          bytes += chunk.length;
          if (bytes <= BODY_LIMIT) buffers.push(chunk);
          else reject(Object.assign(Error('PAYLOAD'), { status: 413, reason: 'PAYLOAD' }));
        });
        req.on('end', () => resolve(Buffer.concat(buffers).toString('utf8')));
      });
      let input;
      try { input = JSON.parse(body); } catch (_) { fail(400, 'PAYLOAD'); }
      return respond(200, await sync(config, input, now, exchangeCode));
    } catch (err) {
      // Never log codes, session keys, payload, request query strings or secrets.
      return respond(err.status || 503, { error: err.reason || 'UNAVAILABLE' });
    }
  });
}
if (require.main === module) {
  const port = Number(process.env.PORT || 8787);
  const server = createServer(loadConfig(process.env));
  server.requestTimeout = 15000;
  server.listen(port, '127.0.0.1', () => console.log('WeRun service listening on loopback port ' + port));
}
module.exports = { loadConfig, sync, createServer };
