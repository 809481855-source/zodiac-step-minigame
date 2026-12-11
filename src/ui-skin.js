const C = require('./core');
const { B, R, FS, BTN } = require('./ui-kit');

function skins(ctx, y) {
  const { state, text, rect, draw, hit, show, adButton, wrap, skinMessage, LW } = ctx;
  const animal=state.animal, list=C.skinsOf(animal), owned=new Set(state.skins||[]), wornId=(state.worn||{})[animal];
  text('生肖皮肤',36,y+32,FS.sheet,B.light,true);
  text(`${animal} · 已获得 ${list.filter(skin=>owned.has(skin.id)).length} / ${list.length}`,36,y+66,FS.sub,B.dim);
  const gap=7, cols=Math.min(6,Math.max(4,Math.round((LW-72+gap)/(74+gap)))), tw=(LW-72-(cols-1)*gap)/cols;
  list.forEach((skin,i)=>{
    const x=36+i%cols*(tw+gap), yy=y+84+Math.floor(i/cols)*96;
    const has=owned.has(skin.id), on=wornId===skin.id;
    rect(x,yy,tw,88,R.md,on?B.blush:B.panel,on?B.pink:B.line);
    draw(x+tw/2,yy+40,46,animal,Date.now(),'original');
    text(skin.name.slice(animal.length+1),x+tw/2,yy+64,FS.cap,B.light,true,'center');
    text(on?'使用中':has?'已获得':'未获得',x+tw/2,yy+79,10,on?B.pink:has?B.leaf:B.faint,false,'center');
    hit(x,yy,tw,88,()=>{ctx.skinMessage='';ctx.skinDetailId=skin.id;show('skinDetail');});
  });
  adButton(20,y+384,LW-40,BTN.lg);
  wrap(skinMessage||`看广告有 ${Math.round(C.SKIN_AD_CHANCE*100)}% 概率获得${animal}的稀有皮肤；每款加成不同，签到第 7 天必得一款。`,36,y+446,LW-72,18,B.pink,FS.cap);
}
function skinDetail(ctx, y) {
  const { state, text, draw, pill, wrap, rect, hit, button, show, persist, skinText, skinDetailId, LW } = ctx;
  const skin=C.SKIN_BY_ID.get(skinDetailId)||C.skinsOf(state.animal)[0];
  const animal=skin.animal, has=(state.skins||[]).includes(skin.id), on=(state.worn||{})[animal]===skin.id;
  text(skin.name,36,y+32,FS.sheet,B.light,true);
  draw(74,y+108,74,animal,Date.now(),'original');
  pill('稀有',122,y+72,58,'#dceefa','#37658a');
  text(on?'使用中':has?'已获得':'未获得',122,y+112,FS.body,on?B.pink:has?B.leaf:B.faint,true);
  wrap('独立设计外观（预览以原皮肤待机形象代替）。穿戴后加成直接计入六项属性，并影响练习赛配对。',36,y+164,LW-72,18,B.dim,FS.cap);
  text('属性加成',36,y+214,FS.h3,B.light,true);
  const barW=LW-184;
  C.ATTRIBUTES.forEach((label,i)=>{
    const ry=y+246+i*33, value=skin.bonus[i];
    text(label,36,ry,FS.body,B.light,true);
    rect(108,ry-6,barW,12,6,'#f4eee2');
    if(value>0) rect(108,ry-6,Math.max(3,barW*Math.min(1,value/C.ATTRIBUTE_CAPS[i])),12,6,['#edb9c5','#aad9cb','#ecc999','#bcb6df','#a9cfe0','#e0be65'][i]);
    text(value?`+${value}`:'—',LW-36,ry,FS.body,value?B.pink:B.faint,true,'right');
  });
  if(has) button(on?'使用中':'穿上这套皮肤',36,y+452,LW-72,BTN.lg,on?null:()=>{
    ctx.state=C.wearSkin(state,skin.id);persist();ctx.skinMessage=`已换上 ${skin.name} · ${skinText(skin)}`;show('skins');
  },on?'disabled':'primary');
  else {
    wrap('获取途径：看广告有 20% 概率获得，或签到第 7 天必得一款未拥有的皮肤。',36,y+436,LW-72,18,B.pink,FS.cap);
    button('返回皮肤列表',36,y+480,LW-72,BTN.sm,()=>show('skins'),'subtle');
  }
}
function checkin(ctx, y, h, closeModal) {
  const { state, g, text, rect, hit, wrap, persist, sound, skinText, checkinMessage, LW } = ctx;
  const today=C.bjDay(Date.now()), can=state.checkin.last!==today, day=state.checkin.index+1;
  const K={ink:'#4a3410',band:'#ffc93c',deep:'#f0a91b',hot:'#ff9f1c',orange:'#ff8a00',cream:'#fff6d6',edge:'#ffe08a',red:'#ff5a3c',note:'#a08a60',faint:'#c2b49a'};
  rect(30,y+14,LW-60,78,R.lg,K.band);
  text('每日签到',48,y+46,FS.sheet,'#fff',true);
  text(`第 ${day} / 7 天 · `,48,y+70,FS.sub,'#fff3c8');
  g.font=FS.sub+'px '+ctx.fontFamily;
  text(can?'今日可签到':'今日已签到',48+g.measureText(`第 ${day} / 7 天 · `).width,y+70,FS.sub,'#fff',true);
  text(`连续 ${state.checkin.index} 天`,LW-96,y+70,FS.sub,'#fff3c8',true,'right');
  rect(LW-92,y+21,44,36,18,'#fffdf5');text('关闭',LW-70,y+39,FS.cap,'#8a6a12',true,'center');
  hit(LW-92,y+21,44,36,closeModal);
  const gap=7, tw=(LW-72-3*gap)/4;
  for(let i=0;i<C.CHECKIN_DAYS;i++){
    const x=36+i%4*(tw+gap), yy=y+104+Math.floor(i/4)*100, cx=x+tw/2;
    const done=i<state.checkin.index, now=can&&i===state.checkin.index;
    rect(x,yy,tw,92,R.md,now?'#fff':K.cream,now?K.hot:K.edge);
    if(now) rect(x+3,yy+3,tw-6,86,R.md-2,'#fff',K.edge);
    if(i===6) {
      rect(cx-24,yy+7,48,18,9,K.red);text('全勤奖',cx,yy+16,FS.cap,'#fff',true,'center');
      text('🎁',cx,yy+48,20,K.ink,false,'center');
      text('稀有皮肤',cx,yy+70,FS.cap,now?K.orange:done?K.note:K.faint,true,'center');
    } else {
      text(`第${i+1}天`,cx,yy+16,FS.sub,now?K.orange:done?K.note:K.ink,true,'center');
      text(['🥕','🍎','🍌','🎃','🍐','🍊'][i],cx,yy+48,20,K.ink,false,'center');
      text(`点心 ×${[1,2,2,3,3,5][i]}`,cx,yy+70,FS.cap,now?K.ink:done?K.note:K.faint,true,'center');
    }
    text(done?'✓ 已领取':now?'今日可领':'',cx,yy+85,FS.cap,now?K.orange:K.note,true,'center');
  }
  const claim=()=>{
    const result=C.claimCheckin(state,today);
    if(!result.claimed) {ctx.checkinMessage='今天已签到，明天再来。';return;}
    ctx.state=result.state;persist();sound.play('coin');
    ctx.checkinMessage=result.skin?`第 7 天大奖：${C.SKIN_BY_ID.get(result.skin).name}（${skinText(C.SKIN_BY_ID.get(result.skin))}）`:result.full?`皮肤已集齐，改发 ${result.snack} ×5`:`第 ${result.day} 天签到成功：${result.snack} ×1`;
  };
  rect(36,y+316,LW-72,BTN.lg,16,can?K.band:'#f4ecdb',can?K.deep:'#e7dcc6');
  text(can?'签到领取奖励':'今日已签到',LW/2,y+316+BTN.lg/2,FS.h2,can?K.ink:'#b4a68c',true,'center');
  if(can) hit(36,y+316,LW-72,BTN.lg,claim);
  wrap(checkinMessage||'每 7 天一轮，每日一次；第 7 天必得当前生肖一款未拥有的稀有皮肤。',36,y+380,LW-72,18,checkinMessage?'#e0662a':K.note,FS.cap);
}
module.exports = { skins, skinDetail, checkin };
