// 打卡照片审核：客户端只把照片与运动上下文发给受信 HTTPS 服务，AI 结论由服务端给出。
// 未配置审核端点时，游戏退回本地校验并明确提示，不会假装已经通过 AI 审核。
const FIELD = 'photo';

// 兼容服务端直接回 JSON、包一层代码块或带说明文字的情况。
function parseVerdict(value) {
  let data = value;
  if (typeof value === 'string') {
    const text = value.trim();
    const start = text.indexOf('{'), end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try { data = JSON.parse(text.slice(start, end + 1)); } catch (_) { return null; }
  }
  if (!data || typeof data !== 'object') return null;
  const hasShape = typeof data.person === 'boolean' || typeof data.sport === 'boolean';
  if (!hasShape) return typeof data.ok === 'boolean' ? { ok: data.ok, reason: reasonOf(data) } : null;
  const screenshot = data.screenshot === true;
  return { ok: data.person === true && data.sport === true && !screenshot, reason: reasonOf(data) };
}
function reasonOf(data) {
  return typeof data.reason === 'string' ? data.reason.trim().slice(0, 60) : '';
}

// wx.uploadFile 的 multipart 封装：成功回调统一成 {ok, message, verdict}。
function reviewPhoto(wx, url, filePath, formData, done) {
  let settled = false;
  const finish = result => { if (!settled) { settled = true; done(result); } };
  if (!url) return finish({ ok: false, message: '未配置照片审核服务。' });
  if (!wx || typeof wx.uploadFile !== 'function') return finish({ ok: false, message: '当前环境无法上传照片审核。' });
  try {
    wx.uploadFile({
      url, filePath, name: FIELD, formData: formData || {}, timeout: 20000,
      success: res => {
        const status = res && typeof res.statusCode === 'number' ? res.statusCode : 0;
        if (status < 200 || status >= 300) return finish({ ok: false, message: '照片审核服务返回异常，请稍后重试。' });
        const verdict = parseVerdict(res && res.data);
        if (!verdict) return finish({ ok: false, message: '照片审核服务返回内容无法识别，打卡未完成。' });
        if (!verdict.ok) return finish({ ok: false, message: verdict.reason || '照片未包含本人与运动元素。', verdict });
        finish({ ok: true, message: verdict.reason || '', verdict });
      },
      fail: () => finish({ ok: false, message: '照片审核上传失败，请检查网络后重试。' })
    });
  } catch (_) { finish({ ok: false, message: '照片审核上传失败，请稍后重试。' }); }
}

module.exports = { parseVerdict, reviewPhoto };
