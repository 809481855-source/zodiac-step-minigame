const http = require('node:http');
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');
const { sync, loadConfig } = require('./werun');
const { bjDay, dateMs, dayPlus, seasonDay, SEASON_DAYS } = require('../src/core');

const STAGES = [128, 68, 38, 12, 6, 2];
const hash = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
function fail(status, reason) { throw Object.assign(Error(reason), { status, reason }); }
function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  return timingSafeEqual(Buffer.from(hash(a), 'hex'), Buffer.from(hash(b), 'hex'));
}
function createStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, province TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS steps (user_id TEXT NOT NULL REFERENCES users(id), season TEXT NOT NULL, day TEXT NOT NULL, value INTEGER NOT NULL, PRIMARY KEY(user_id,season,day));
    CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, kind TEXT NOT NULL, season TEXT NOT NULL, province TEXT, day TEXT, status TEXT NOT NULL, stage INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS entries (event_id TEXT NOT NULL REFERENCES events(id), user_id TEXT NOT NULL REFERENCES users(id), joined INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, PRIMARY KEY(event_id,user_id));
    CREATE TABLE IF NOT EXISTS results (event_id TEXT NOT NULL REFERENCES events(id), stage INTEGER NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), score INTEGER NOT NULL, rank INTEGER NOT NULL, PRIMARY KEY(event_id,stage,user_id));
    CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES events(id), owner TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL, used_by TEXT REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS scheduled_events (event_id TEXT PRIMARY KEY REFERENCES events(id), season TEXT NOT NULL, kind TEXT NOT NULL, start_day TEXT NOT NULL, next_day TEXT NOT NULL, UNIQUE(season,kind,start_day));`);
  return db;
}
function createService(config, options = {}) {
  const db = createStore(options.database || config.database);
  const now = options.now || Date.now;
  const syncSteps = options.sync || sync;
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function auth(req) {
    const match = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization || '');
    const row = match && get('SELECT user_id FROM sessions WHERE token=? AND expires>?', hash(match[1]), now());
    if (!row) fail(401, 'AUTH');
    return row.user_id;
  }
  function admin(req) {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (!match || !equal(match[1], config.adminKey)) fail(401, 'AUTH');
  }
  function event(id) {
    const row = get('SELECT * FROM events WHERE id=?', id);
    if (!row) fail(404, 'EVENT');
    return row;
  }
  function join(id, user) {
    const e = event(id);
    const u = get('SELECT province FROM users WHERE id=?', user);
    if (e.status !== 'open' || (e.kind === 'daily' && e.day !== bjDay(now()))) fail(409, 'CLOSED');
    if (e.kind === 'province' && e.province !== u.province) fail(403, 'PROVINCE');
    if (get('SELECT 1 FROM entries WHERE event_id=? AND user_id=?', id, user)) fail(409, 'JOINED');
    if (e.kind === 'national' && get('SELECT COUNT(*) AS n FROM entries WHERE event_id=?', id).n >= 128) fail(409, 'FULL');
    run('INSERT INTO entries(event_id,user_id,joined) VALUES(?,?,?)', id, user, now());
  }
  function settle(e, cutoff = null, automatic = false) {
    if (e.status === 'finished' || e.status === 'cancelled') fail(409, 'FINISHED');
    if (e.kind === 'daily' && e.day >= bjDay(now())) fail(409, 'EARLY');
    const rows = all(`SELECT en.user_id, COALESCE(SUM(s.value),0) AS score, en.joined FROM entries en
      LEFT JOIN steps s ON s.user_id=en.user_id AND s.season=? AND (? IS NULL OR s.day=?) AND (? IS NULL OR s.day<?)
      WHERE en.event_id=? AND en.active=1 GROUP BY en.user_id ORDER BY score DESC, en.joined ASC, en.user_id ASC`, e.season, e.day, e.day, cutoff, cutoff, e.id);
    if (rows.length < 2 || (e.kind === 'national' && e.stage === 0 && rows.length !== 128)) {
      if (!automatic) fail(409, rows.length < 2 ? 'INSUFFICIENT_PLAYERS' : 'NEED_128');
      run('UPDATE events SET status=? WHERE id=?', 'cancelled', e.id);
      run('UPDATE entries SET active=0 WHERE event_id=?', e.id);
      return { stage: e.stage, participants: rows.length, advanced: 0, status: 'cancelled' };
    }
    const next = e.kind === 'national' ? STAGES[e.stage + 1] : 0;
    rows.forEach((row, i) => {
      run('INSERT INTO results VALUES(?,?,?,?,?)', e.id, e.stage, row.user_id, row.score, i + 1);
      if (!next || i >= next) run('UPDATE entries SET active=0 WHERE event_id=? AND user_id=?', e.id, row.user_id);
    });
    run('UPDATE events SET stage=stage+1,status=? WHERE id=?', next ? 'running' : 'finished', e.id);
    return { stage: e.stage, participants: rows.length, advanced: next || 0, status: next ? 'running' : 'finished' };
  }
  function schedule() {
    if (!Number.isFinite(dateMs(config.start))) return;
    const today = bjDay(now());
    transaction(() => {
      const last = Math.min(SEASON_DAYS - 1, seasonDay(today, config.start));
      for (let i = 0; i <= last; i++) {
        const day = dayPlus(config.start, i);
        for (const kind of i % 3 === 0 ? ['daily', 'national'] : ['daily']) {
          if (get('SELECT 1 FROM scheduled_events WHERE season=? AND kind=? AND start_day=?', config.id, kind, day)) continue;
          const id = token();
          run('INSERT INTO events(id,kind,season,day,status,created) VALUES(?,?,?,?,?,?)', id, kind, config.id, kind === 'daily' ? day : null, 'open', dateMs(day) - 8 * 3600000);
          run('INSERT INTO scheduled_events VALUES(?,?,?,?,?)', id, config.id, kind, day, dayPlus(day, kind === 'daily' ? 1 : 3));
        }
      }
      const due = all(`SELECT s.event_id,s.next_day FROM scheduled_events s JOIN events e ON e.id=s.event_id WHERE s.season=? AND s.next_day<=? AND e.status IN ('open','running') ORDER BY s.next_day`, config.id, today);
      for (const item of due) {
        let nextDay = item.next_day;
        let e = event(item.event_id);
        while (nextDay <= today && (e.status === 'open' || e.status === 'running')) {
          settle(e, nextDay, true);
          nextDay = dayPlus(nextDay, e.kind === 'daily' ? 1 : 3);
          run('UPDATE scheduled_events SET next_day=? WHERE event_id=?', nextDay, e.id);
          e = event(e.id);
        }
      }
    });
  }
  async function handle(req, path, input) {
    schedule();
    if (req.method === 'POST' && path === '/auth/wechat') {
      if (!input || typeof input.province !== 'string' || !/^[\u4e00-\u9fa5A-Za-z0-9_-]{1,32}$/.test(input.province)) fail(400, 'PROVINCE');
      const result = await syncSteps(config, input, now());
      const access = token();
      transaction(() => {
        const old = get('SELECT province FROM users WHERE id=?', result.account);
        if (old && old.province !== input.province) fail(409, 'PROVINCE_LOCKED');
        run('INSERT OR IGNORE INTO users(id,province) VALUES(?,?)', result.account, input.province);
        run('INSERT INTO steps(user_id,season,day,value) VALUES(?,?,?,?) ON CONFLICT(user_id,season,day) DO UPDATE SET value=MAX(value,excluded.value)', result.account, result.seasonId, result.date, result.steps);
        run('DELETE FROM sessions WHERE expires<=?', now());
        run('INSERT INTO sessions VALUES(?,?,?)', hash(access), result.account, now() + 7 * 86400000);
      });
      return { token: access, expiresIn: 604800, date: result.date, steps: result.steps };
    }
    if (path.startsWith('/admin/')) {
      admin(req);
      if (req.method === 'POST' && path === '/admin/events') {
        if (!input || !['national', 'province', 'daily', 'friend'].includes(input.kind)) fail(400, 'KIND');
        if (input.kind === 'province' && (typeof input.province !== 'string' || !/^[\u4e00-\u9fa5A-Za-z0-9_-]{1,32}$/.test(input.province))) fail(400, 'PROVINCE');
        const id = token();
        run('INSERT INTO events(id,kind,season,province,day,status,created) VALUES(?,?,?,?,?,?,?)', id, input.kind, config.id, input.kind === 'province' ? input.province : null, input.kind === 'daily' ? bjDay(now()) : null, 'open', now());
        return { id };
      }
      const match = /^\/admin\/events\/([A-Za-z0-9_-]+)\/settle$/.exec(path);
      if (req.method === 'POST' && match) return transaction(() => {
        const e = event(match[1]);
        if (get('SELECT 1 FROM scheduled_events WHERE event_id=?', e.id)) fail(409, 'SCHEDULED');
        return settle(e);
      });
      fail(404, 'NOT_FOUND');
    }
    const user = auth(req);
    if (req.method === 'POST' && path === '/events') return transaction(() => {
      if (!input || input.kind !== 'friend') fail(400, 'KIND');
      const id = token();
      run('INSERT INTO events(id,kind,season,status,created) VALUES(?,?,?,?,?)', id, 'friend', config.id, 'open', now());
      join(id, user);
      return { id };
    });
    if (req.method === 'GET' && path === '/events') return { events: all('SELECT * FROM events ORDER BY created DESC LIMIT 100') };
    let match = /^\/events\/([A-Za-z0-9_-]+)\/(join|ranking|invite)$/.exec(path);
    if (match) {
      const [, id, action] = match;
      const e = event(id);
      if (req.method === 'POST' && action === 'join') {
        if (e.kind === 'friend') fail(403, 'INVITE_REQUIRED');
        transaction(() => join(id, user));
        return { joined: true };
      }
      if (req.method === 'GET' && action === 'ranking') {
        return { event: e, results: all('SELECT stage,user_id,score,rank FROM results WHERE event_id=? ORDER BY stage,rank', id) };
      }
      if (req.method === 'POST' && action === 'invite') {
        if (e.kind !== 'friend' || e.status !== 'open') fail(409, 'CLOSED');
        const code = token();
        transaction(() => {
          if (!get('SELECT 1 FROM entries WHERE event_id=? AND user_id=?', id, user)) join(id, user);
          run('INSERT INTO invites(code,event_id,owner,expires) VALUES(?,?,?,?)', hash(code), id, user, now() + 86400000);
        });
        return { code, expiresIn: 86400 };
      }
    }
    if (req.method === 'POST' && path === '/invites/accept') {
      if (!input || typeof input.code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(input.code)) fail(400, 'INVITE');
      return transaction(() => {
        const invite = get('SELECT * FROM invites WHERE code=?', hash(input.code));
        if (!invite || invite.used_by || invite.expires <= now() || invite.owner === user) fail(409, 'INVITE');
        join(invite.event_id, user);
        run('UPDATE invites SET used_by=? WHERE code=?', user, hash(input.code));
        return { eventId: invite.event_id };
      });
    }
    fail(404, 'NOT_FOUND');
  }
  const server = http.createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      let input = {};
      if (req.method === 'POST') {
        if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) fail(415, 'PAYLOAD');
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32768) fail(413, 'PAYLOAD');
          chunks.push(chunk);
        }
        try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch (_) { fail(400, 'PAYLOAD'); }
      }
      const result = await handle(req, path, input);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(result));
    } catch (err) {
      if (!res.headersSent) res.writeHead(err.status || 503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: err.reason || 'UNAVAILABLE' }));
    }
  });
  server.requestTimeout = 15000;
  schedule();
  const timer = setInterval(() => { try { schedule(); } catch (_) { console.error('Competition scheduler failed'); } }, 60000);
  timer.unref();
  server.on('close', () => { clearInterval(timer); db.close(); });
  return server;
}
if (require.main === module) {
  const config = { ...loadConfig(process.env), database: process.env.COMPETITION_DB, adminKey: process.env.COMPETITION_ADMIN_KEY };
  if (!config.database || !config.adminKey || config.adminKey.length < 32) throw Error('Set COMPETITION_DB and COMPETITION_ADMIN_KEY (at least 32 characters).');
  const port = Number(process.env.PORT || 8788);
  createService(config).listen(port, '127.0.0.1', () => console.log('Competition service listening on loopback port ' + port));
}
module.exports = { createService, STAGES };
