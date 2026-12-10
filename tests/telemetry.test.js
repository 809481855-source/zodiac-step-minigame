const test = require('node:test');
const assert = require('node:assert');
const { createTelemetry, ERROR_LOG_KEY } = require('../src/telemetry');

const memoryWx = (initial = {}) => {
  const store = { ...initial };
  return {
    store,
    getStorageSync: key => store[key],
    setStorageSync: (key, value) => { store[key] = JSON.parse(JSON.stringify(value)); }
  };
};
test('错误写入本地日志并可复制为文本', () => {
  const wx = memoryWx();
  let clock = 1000;
  const telemetry = createTelemetry(wx, { now: () => clock++ });
  telemetry.report('error', new Error('boom'));
  assert.equal(telemetry.entries().length, 1);
  assert.equal(telemetry.entries()[0].at, 1000);
  assert.match(telemetry.text(), /\[error\] boom/);
  assert.equal(wx.store[ERROR_LOG_KEY].length, 1);
  assert.equal(JSON.parse(JSON.stringify(wx.store[ERROR_LOG_KEY]))[0].message, 'boom');
});
test('只保留最近 20 条，旧记录先丢弃', () => {
  const wx = memoryWx();
  let clock = 1;
  const telemetry = createTelemetry(wx, { now: () => clock++ });
  for (let i = 0; i < 25; i++) telemetry.report('promise', `fail ${i}`);
  const entries = telemetry.entries();
  assert.equal(entries.length, 20);
  assert.equal(entries[0].message, 'fail 5');
  assert.equal(entries.at(-1).message, 'fail 24');
  assert.equal(wx.store[ERROR_LOG_KEY].length, 20);
});
test('存档损坏或存储抛出时静默降级', () => {
  const broken = { getStorageSync: () => 'not-an-array', setStorageSync: () => { throw Error('denied'); } };
  const telemetry = createTelemetry(broken);
  assert.deepEqual(telemetry.entries(), []);
  assert.doesNotThrow(() => telemetry.report('error', 'plain string'));
  assert.equal(telemetry.entries()[0].message, 'plain string');
});
test('install 捕获全局错误与未处理 Promise', () => {
  const wx = memoryWx();
  const handlers = {};
  const telemetry = createTelemetry(wx);
  telemetry.install({ addEventListener: (name, fn) => { handlers[name] = fn; } });
  handlers.error({ error: new Error('uncaught') });
  handlers.unhandledrejection({ reason: Error('rejected') });
  assert.deepEqual(telemetry.entries().map(e => e.kind), ['error', 'promise']);
  assert.deepEqual(telemetry.entries().map(e => e.message), ['uncaught', 'rejected']);
  assert.doesNotThrow(() => telemetry.install(null));
});
