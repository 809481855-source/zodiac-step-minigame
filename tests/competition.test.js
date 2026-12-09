const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createService } = require('../server/competition');

test('赛事持久化、认证、邀请、日赛与全国赛阶段', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'competition-'));
  const config = { database: join(dir, 'data.sqlite'), id: 'season', adminKey: 'a'.repeat(32) };
  let time = Date.parse('2026-12-09T04:00:00Z');
  const options = { now: () => time, sync: async (_, input) => ({ account: input.code, seasonId: 'season', date: new Date(time + 8 * 3600000).toISOString().slice(0, 10), steps: input.steps }) };
  let server;
  async function start() {
    server = createService(config, options);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  }
  async function request(path, body, credential) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(credential ? { authorization: `Bearer ${credential}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    return { status: response.status, data: await response.json() };
  }
  try {
    await start();
    assert.equal((await request('/events')).status, 401);
    const users = [];
    for (let i = 0; i < 128; i++) {
      const login = await request('/auth/wechat', { code: 'user' + i, steps: i, province: i === 0 ? '上海' : '北京' });
      assert.equal(login.status, 200);
      users.push(login.data.token);
    }
    const create = async kind => (await request('/admin/events', { kind, province: '北京' }, config.adminKey)).data.id;
    const national = await create('national');
    for (const user of users) assert.equal((await request(`/events/${national}/join`, {}, user)).status, 200);
    assert.equal((await request(`/events/${national}/join`, {}, users[0])).status, 409);
    for (const count of [128, 68, 38, 12, 6, 2]) {
      const settled = await request(`/admin/events/${national}/settle`, {}, config.adminKey);
      assert.equal(settled.status, 200);
      assert.equal(settled.data.participants, count);
    }
    const ranks = await request(`/events/${national}/ranking`, undefined, users[0]);
    assert.equal(ranks.data.results.length, 254);
    assert.equal(ranks.data.results[0].user_id, 'user127');
    assert.equal((await request(`/admin/events/${national}/settle`, {}, config.adminKey)).status, 409);
    const province = await create('province');
    assert.equal((await request(`/events/${province}/join`, {}, users[0])).status, 403);
    const friend = await create('friend');
    assert.equal((await request(`/events/${friend}/join`, {}, users[1])).status, 403);
    const invitation = await request(`/events/${friend}/invite`, {}, users[0]);
    assert.equal((await request('/invites/accept', { code: invitation.data.code }, users[0])).status, 409);
    assert.equal((await request('/invites/accept', { code: invitation.data.code }, users[1])).status, 200);
    assert.equal((await request('/invites/accept', { code: invitation.data.code }, users[2])).status, 409);
    const daily = await create('daily');
    await request(`/events/${daily}/join`, {}, users[0]);
    await request(`/events/${daily}/join`, {}, users[1]);
    assert.equal((await request(`/admin/events/${daily}/settle`, {}, config.adminKey)).status, 409);
    time += 86400000;
    assert.equal((await request(`/admin/events/${daily}/settle`, {}, config.adminKey)).status, 200);
    await new Promise(resolve => server.close(resolve));
    await start();
    assert.equal((await request(`/events/${national}/ranking`, undefined, users[0])).data.results.length, 254);
  } finally {
    if (server && server.listening) await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('北京时间自动赛程、人数不足取消、重启补偿与玩家创建好友赛', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'competition-schedule-'));
  const config = { database: join(dir, 'data.sqlite'), id: 'season', start: '2026-12-09', adminKey: 'a'.repeat(32) };
  let time = Date.parse('2026-12-09T15:59:00Z');
  const options = { now: () => time, sync: async (_, input) => ({ account: input.code, seasonId: 'season', date: new Date(time + 8 * 3600000).toISOString().slice(0, 10), steps: input.steps }) };
  let server;
  async function start() { server = createService(config, options); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); }
  async function request(path, body, credential) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(credential ? { authorization: `Bearer ${credential}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json() };
  }
  try {
    await start();
    const a = (await request('/auth/wechat', { code: 'a', steps: 10, province: '北京' })).data.token;
    const b = (await request('/auth/wechat', { code: 'b', steps: 20, province: '北京' })).data.token;
    let events = (await request('/events', undefined, a)).data.events;
    const daily = events.find(e => e.kind === 'daily');
    const national = events.find(e => e.kind === 'national');
    assert.equal(events.length, 2);
    assert.equal((await request(`/events/${daily.id}/join`, {}, a)).status, 200);
    assert.equal((await request(`/events/${daily.id}/join`, {}, b)).status, 200);
    assert.equal((await request(`/events/${national.id}/join`, {}, a)).status, 200);
    assert.equal((await request(`/admin/events/${national.id}/settle`, {}, config.adminKey)).data.error, 'SCHEDULED');
    const friend = await request('/events', { kind: 'friend' }, a);
    assert.equal(friend.status, 200);
    const invite = await request(`/events/${friend.data.id}/invite`, {}, a);
    assert.equal((await request('/invites/accept', { code: invite.data.code }, b)).status, 200);
    assert.equal((await request('/events', { kind: 'national' }, a)).status, 400);
    time += 60000;
    const ranking = await request(`/events/${daily.id}/ranking`, undefined, a);
    assert.equal(ranking.data.event.status, 'finished');
    assert.deepEqual(ranking.data.results.map(r => r.score), [20, 10]);
    await new Promise(resolve => server.close(resolve));
    time += 3 * 86400000;
    await start();
    events = (await request('/events', undefined, a)).data.events;
    assert.equal(events.find(e => e.id === national.id).status, 'cancelled');
    assert.equal(events.filter(e => e.kind === 'daily').length, 5);
    assert.equal(events.filter(e => e.kind === 'national').length, 2);
    assert.ok(events.filter(e => e.kind === 'daily' && e.day < '2026-12-13' && e.id !== daily.id).every(e => e.status === 'cancelled'));
    assert.equal((await request(`/events/${national.id}/join`, {}, b)).data.error, 'CLOSED');
  } finally {
    if (server && server.listening) await new Promise(resolve => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});

test('自动全国赛按三天推进并完成全部轮次', async () => {
  const config = { database: ':memory:', id: 'season', start: '2026-12-09', adminKey: 'a'.repeat(32) };
  let time = Date.parse('2026-12-09T00:00:00Z');
  const server = createService(config, { now: () => time, sync: async (_, input) => ({ account: input.code, seasonId: 'season', date: new Date(time + 8 * 3600000).toISOString().slice(0, 10), steps: input.steps }) });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  async function request(path, body, credential) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(credential ? { authorization: `Bearer ${credential}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return response.json();
  }
  try {
    let first, national;
    for (let i = 0; i < 128; i++) {
      const login = await request('/auth/wechat', { code: 'u' + i, steps: i, province: '北京' });
      if (!i) {
        first = login.token;
        national = (await request('/events', undefined, first)).events.find(e => e.kind === 'national').id;
      }
      assert.equal((await request(`/events/${national}/join`, {}, login.token)).joined, true);
    }
    for (const [stage, count] of [128, 68, 38, 12, 6, 2].entries()) {
      time += 3 * 86400000;
      first = (await request('/auth/wechat', { code: 'u0', steps: 0, province: '北京' })).token;
      const ranking = await request(`/events/${national}/ranking`, undefined, first);
      assert.equal(ranking.results.filter(r => r.stage === stage).length, count);
      assert.equal(ranking.event.status, stage === 5 ? 'finished' : 'running');
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
});
