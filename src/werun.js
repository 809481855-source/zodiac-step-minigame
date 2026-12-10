function wxCall(wx, key, args) {
  return new Promise((resolve, reject) => wx[key](Object.assign({}, args, { success: resolve, fail: reject })));
}
const ERROR = {
  EARLY: '赛季尚未开始（北京时间）。', CLOSED: '赛季已结束，历史记录不会被改写。',
  NO_TODAY: '微信运动没有返回今天的累计记录，请稍后重试。', PAYLOAD: '微信运动数据校验失败，请稍后重试。',
  LOGIN: '微信登录凭证无效，请重新同步。', UNAVAILABLE: '微信运动服务暂不可用。'
};
// 微信运动属于隐私接口：2023 年后需先让用户同意《用户隐私保护指引》，
// 否则 getWeRunData 在真机会直接失败。旧基础库没有该能力时跳过。
async function ensurePrivacy(wx) {
  if (typeof wx.getPrivacySetting !== 'function') return;
  let setting;
  try { setting = await wxCall(wx, 'getPrivacySetting', {}); } catch (_) { return; }
  if (!setting || !setting.needAuthorization) return;
  if (typeof wx.requirePrivacyAuthorize !== 'function') throw Error('未同意隐私保护指引，无法读取微信运动。');
  try { await wxCall(wx, 'requirePrivacyAuthorize', {}); }
  catch (_) { throw Error('未同意隐私保护指引，无法读取微信运动。'); }
}
async function syncWeRun(wx, endpoint) {
  if (!/^https:\/\//i.test(endpoint || '')) throw Error('尚未配置 HTTPS 运动服务。');
  const required = ['login', 'getSetting', 'authorize', 'getWeRunData', 'request'];
  if (required.some(key => typeof wx[key] !== 'function')) throw Error('当前环境不支持微信运动，尚未同步。');
  await ensurePrivacy(wx);
  let scope;
  try {
    scope = (await wxCall(wx, 'getSetting', {})).authSetting || {};
    if (!scope['scope.werun']) await wxCall(wx, 'authorize', { scope: 'scope.werun' });
  } catch (_) { throw Error('未授权微信运动；可到「授权设置」重试。'); }
  let code, steps;
  try {
    ({ code } = await wxCall(wx, 'login', {}));
    if (!code) throw Error();
  } catch (_) { throw Error('微信登录失败，请稍后重试。'); }
  try { steps = await wxCall(wx, 'getWeRunData', {}); }
  catch (_) { throw Error('无法读取微信运动；请在真机开通运动后重试。'); }
  if (!steps.encryptedData || !steps.iv) throw Error('未取得加密运动数据；请在微信真机重试。');
  let response;
  try {
    response = await wxCall(wx, 'request', {
      url: endpoint, method: 'POST', timeout: 12000, header: { 'content-type': 'application/json' },
      data: { code, encryptedData: steps.encryptedData, iv: steps.iv }
    });
  } catch (_) { throw Error('HTTPS 请求失败；请检查服务和 request 合法域名。'); }
  const data = response.data || {};
  if (response.statusCode !== 200 || data.source !== 'wechat') throw Error(ERROR[data.error] || '同步服务未返回有效记录。');
  return data;
}
module.exports = { syncWeRun };
