const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createCompetition}=require('../src/competition');

test('赛事客户端只使用微信凭证和服务端结果',async()=>{
  const requests=[];
  const wx={
    getSetting:o=>o.success({authSetting:{'scope.werun':true}}),
    authorize:o=>o.success({}),
    login:o=>o.success({code:'login-code'}),
    getWeRunData:o=>o.success({encryptedData:'encrypted',iv:'iv'}),
    request:o=>{requests.push(o);const path=new URL(o.url).pathname;const data=path==='/auth/wechat'?{token:'session',date:'2026-12-09',steps:100}:path==='/events'?{events:[{id:'event',kind:'daily'}]}:path.endsWith('/ranking')?{results:[{stage:0,user_id:'account',score:100,rank:1}]}:{joined:true};o.success({statusCode:200,data});}
  };
  const client=createCompetition(wx,'https://example.test');
  await client.login('北京');
  assert.deepEqual(requests[0].data,{code:'login-code',encryptedData:'encrypted',iv:'iv',province:'北京'});
  assert.equal((await client.events()).events[0].kind,'daily');
  assert.equal((await client.ranking('event')).results[0].score,100);
  await client.join('event');await client.invite('event');await client.accept('invitation');
  assert.equal(requests[1].header.Authorization,'Bearer session');
  assert.deepEqual(requests[3].data,{});
  assert.deepEqual(requests[5].data,{code:'invitation'});
});

test('离线、失败和会话过期不伪造赛事',async()=>{
  const offline=createCompetition({},'');
  await assert.rejects(offline.events(),/未配置/);
  const wx={getSetting:o=>o.success({authSetting:{'scope.werun':true}}),authorize:o=>o.success(),login:o=>o.success({code:'x'}),getWeRunData:o=>o.success({encryptedData:'x',iv:'x'}),request:o=>o.success(o.url.endsWith('/auth/wechat')?{statusCode:200,data:{token:'x'}}:{statusCode:401,data:{error:'AUTH'}})};
  const client=createCompetition(wx,'https://example.test');
  await client.login('北京');
  await assert.rejects(client.events(),/登录已失效/);
  assert.equal(client.authenticated,false);
});
