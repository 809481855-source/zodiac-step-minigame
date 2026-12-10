// 本地错误留存：不联网、不收集用户数据，只保留最近若干条，供用户手动复制反馈。
const ERROR_LOG_KEY = 'zodiac-error-log-v1';
const MAX_ENTRIES = 20;
const textOf = value => String(value == null ? '' : value).replace(/\s+$/, '').slice(0, 1200);
function createTelemetry(wx, { now = () => Date.now(), max = MAX_ENTRIES } = {}) {
  let entries = [];
  try {
    const raw = wx.getStorageSync(ERROR_LOG_KEY);
    if (Array.isArray(raw)) entries = raw.slice(-max);
  } catch (_) {}
  const save = () => { try { wx.setStorageSync(ERROR_LOG_KEY, entries); } catch (_) {} };
  const report = (kind, error) => {
    const message = textOf(error && error.message || error || '未知错误').slice(0, 300);
    const entry = { at: now(), kind, message };
    if (error && error.stack) entry.stack = textOf(error.stack);
    entries = entries.concat(entry).slice(-max);
    save();
    return entry;
  };
  return {
    report,
    entries: () => entries.slice(),
    text: () => entries.map(e => `${e.at} [${e.kind}] ${e.message}${e.stack ? '\n' + e.stack : ''}`).join('\n'),
    install(target) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener('error', event => report('error', event && (event.error || event.message)));
      target.addEventListener('unhandledrejection', event => report('promise', event && event.reason));
    }
  };
}
module.exports = { createTelemetry, ERROR_LOG_KEY };
