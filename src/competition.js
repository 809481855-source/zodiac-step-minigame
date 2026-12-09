const errors={PROVINCE:'省份不匹配或格式不正确。',PROVINCE_LOCKED:'省份首次登记后不能修改。',JOINED:'已经报名。',FULL:'赛事人数已满。',CLOSED:'赛事已停止报名。',INVITE:'邀请无效、已使用或已过期。',INVITE_REQUIRED:'好友赛需要邀请。',EARLY:'赛季尚未开始。',CLOSED_SEASON:'赛季已结束。',LOGIN:'微信登录失败，请重新同步。'};
const call=(wx,key,args)=>new Promise((resolve,reject)=>wx[key]({...args,success:resolve,fail:reject}));
function createCompetition(wx,endpoint) {
  let token='';
  async function request(path,body) {
    if(!/^https:\/\/[^/]+/i.test(endpoint||'')) throw Error('赛事服务未配置 HTTPS 地址。');
    if(typeof wx.request!=='function') throw Error('当前环境不支持线上赛事。');
    let response;
    try { response=await call(wx,'request',{url:endpoint.replace(/\/+$/,'')+path,method:body===undefined?'GET':'POST',timeout:12000,header:{'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{data:body})}); }
    catch (_) { throw Error('赛事服务连接失败，请检查网络及合法域名。'); }
    if(response.statusCode!==200) {
      if(response.statusCode===401) token='';
      throw Error(response.statusCode===401?'登录已失效，请重新同步微信运动。':errors[response.data?.error]||'赛事服务请求失败，请稍后重试。');
    }
    return response.data||{};
  }
  return {
    get authenticated(){return !!token;},
    async login(province) {
      if(!/^[\u4e00-\u9fa5A-Za-z0-9_-]{1,32}$/.test(province)) throw Error('请输入有效省份，首次登记后不可修改。');
      if(!/^https:\/\//i.test(endpoint||'')) throw Error('赛事服务未配置 HTTPS 地址。');
      if(['login','getSetting','authorize','getWeRunData','request'].some(k=>typeof wx[k]!=='function')) throw Error('当前环境不支持微信运动赛事。');
      let setting,login,steps;
      try { setting=await call(wx,'getSetting',{});if(!setting.authSetting?.['scope.werun']) await call(wx,'authorize',{scope:'scope.werun'});login=await call(wx,'login',{});steps=await call(wx,'getWeRunData',{}); }
      catch (_) { throw Error('微信登录或运动授权失败，请在真机重试。'); }
      if(!login.code||!steps.encryptedData||!steps.iv) throw Error('未取得微信运动凭证，请在真机重试。');
      const data=await request('/auth/wechat',{code:login.code,encryptedData:steps.encryptedData,iv:steps.iv,province});
      if(typeof data.token!=='string'||!data.token) throw Error('赛事服务未返回有效会话。');
      token=data.token;return data;
    },
    events:()=>request('/events'),
    ranking:id=>request('/events/'+encodeURIComponent(id)+'/ranking'),
    join:id=>request('/events/'+encodeURIComponent(id)+'/join',{}),
    invite:id=>request('/events/'+encodeURIComponent(id)+'/invite',{}),
    accept:code=>request('/invites/accept',{code})
  };
}
module.exports={createCompetition};
