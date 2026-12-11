const C = require('./core');
const { B, R, FS, BTN, num, snackIcons, feedDuration } = require('./ui-kit');

function training(ctx, y) {
  const { state, simulationHome, simulation, currentTraining, currentAttributes, text, rect, hit, show, button, persist, LW } = ctx;
  text('训练能力',36,y+32,FS.sheet,B.light,true);
  text(`${state.animal} · 可分配 ${currentTraining().points} 点 · 每次加 1 点`,36,y+67,FS.sub,B.dim);
  const attributeScale=C.ATTRIBUTE_CAPS[0];
  const btnX=LW-86, valueRight=btnX-8, barW=Math.max(60,valueRight-176);
  C.ATTRIBUTES.forEach((label,i)=>{
    const yy=y+92+i*56, value=currentAttributes()[i];
    text(label,36,yy+20,FS.body,B.light,true);
    rect(124,yy+14,barW,12,6,'#f4eee2');
    if(value>0) rect(124,yy+14,Math.max(3,barW*Math.min(value/attributeScale,1)),12,6,['#edb9c5','#aad9cb','#ecc999','#bcb6df','#a9cfe0','#e0be65'][i]);
    if(i!==C.WISDOM && currentTraining().points && currentTraining().attributes[i]<C.ATTRIBUTE_CAPS[i]) button('+1',btnX,yy,50,BTN.sm,()=>{if(simulationHome) {simulation.training=C.allocate(simulation.training,i);ctx.saveSimulation();} else {ctx.state[state.mode].training=C.allocate(currentTraining(),i);persist();}},'primary');
    // 智慧行：占位「+1」用禁用样式（不可点），副标题「运动获得」移到标签下方，六行右侧结构一致
    if(i===C.WISDOM) {
      rect(btnX,yy,50,BTN.sm,R.sm-2,'#f1ece1');
      text('+1',btnX+25,yy+BTN.sm/2,FS.body,'#b4a89a',true,'center');
      text('运动获得',36,yy+36,FS.cap,B.dim);
      hit(24,yy-6,LW-118,46,()=>{ctx.wisdomFrom='training';show('wisdomHelp');});
    }
    text(num(value),valueRight,yy+20,FS.h3,B.light,true,'right');
  });
  text(`基础属性 + 已分配点；满格代表 ${attributeScale}。`,36,y+445,FS.cap,B.dim);
  text(simulationHome?'模拟训练点独立保存，不影响真实奖励。':'每日达标得 2 点；智慧只能由运动计划完美完成获得。',36,y+466,FS.cap,B.dim);
}
// 有库存的点心排在前面，其余按原顺序补位，避免每次喂养后位置乱跳
function snackOrder(state) {
  const list=C.SNACKS.map((name,index)=>({name,index,count:state.snacks[name]||0}));
  return [...list.filter(item=>item.count>0),...list.filter(item=>!item.count)];
}
function snacks(ctx, y) {
  const { state, text, rect, hit, g, show, persist, feeding, button, LW } = ctx;
  text('点心',LW/2,y+32,FS.sheet,B.light,true,'center');
  // 「?」加一个 34×34 的 app 内圆角浅底块，命中区与色块一致
  rect(LW-82,y+15,34,34,10,B.honey,B.line);
  text('?',LW-65,y+32,FS.sheet,B.dim,true,'center');
  hit(LW-82,y+15,34,34,()=>show('snackHelp'));
  text(`${state.animal} · 已喂养 ${state.fed[state.animal]} 次`,LW/2,y+66,FS.sub,B.dim,true,'center');
  text('点选点心喂养 · 运动打卡可获得',LW/2,y+91,FS.cap,B.dim,false,'center');
  const gap=8, cols=LW>=470?3:2, cardW=(LW-72-(cols-1)*gap)/cols;
  snackOrder(state).forEach(({name,index,count},i)=>{
    const x=36+i%cols*(cardW+gap), yy=y+110+Math.floor(i/cols)*61;
    rect(x,yy,cardW,54,R.md,'#fdf6e9');
    // 数量角标与名称同一基线，右对齐到格子内边距 12
    text(name,x+46,yy+18,FS.sub,B.light,true);
    text(`×${count}`,x+cardW-12,yy+18,FS.cap,B.dim,true,'right');
    g.save();g.globalAlpha=count?1:.4;
    text(snackIcons[index],x+23,yy+27,24,B.light,false,'center');
    g.restore();
    if(count) hit(x,yy,cardW,54,()=>{
      if(feeding && Date.now()-feeding.start<feedDuration) return;
      const next=C.feedSnack(state,name);
      if(next===state) return;
      ctx.state=next;ctx.feeding={start:Date.now(),animal:next.animal,icon:snackIcons[index]};persist();show('');
    });
    // 数量为 0：整格压一层黑色半透明遮罩，一眼区分可喂养与不可喂养
    else rect(x,yy,cardW,54,R.md,'rgba(14,10,8,0.28)');
  });
  button('×',36,y+550,LW-72,BTN.lg,()=>show(''),'subtle',24);
}
function snackHelp(ctx, y) {
  const { simulationHome, text, wrap, button, show, LW } = ctx;
  text('点心说明',LW/2,y+38,FS.sheet,B.light,true,'center');
  text('如何获得',36,y+87,FS.h3,B.light,true);
  wrap(simulationHome?'模拟广告与运动计划打卡可获得点心，奖励仅限模拟模式。':'运动计划打卡和完整观看已配置的广告可获得点心。',36,y+113,LW-72,21,B.dim,FS.body);
  text('点心有什么用',36,y+180,FS.h3,B.light,true);
  wrap('点击已拥有的点心可喂养当前生肖并记录喂养次数，目前不影响属性或比赛。',36,y+206,LW-72,21,B.dim,FS.body);
  button('返回点心',36,y+255,LW-72,BTN.md,()=>show('snacks'),'subtle');
}
function wisdomHelp(ctx, y) {
  const { text, wrap, button, show, wisdomFrom, LW } = ctx;
  text('智慧说明',LW/2,y+34,FS.sheet,B.light,true,'center');
  text('如何获得（唯一途径：运动定制计划）',36,y+76,FS.h3,B.light,true);
  wrap('① 进入「运动定制计划」，选择运动项目与时长后点击「锁定计划」。',36,y+102,LW-72,20,B.dim,FS.body);
  wrap('② 倒计时完整走完，再选择照片完成打卡，才算完美完成计划。',36,y+146,LW-72,20,B.dim,FS.body);
  wrap('③ 提前结束、倒计时未到、未选择照片或跨日失效，都不发放智慧。',36,y+190,LW-72,20,B.dim,FS.body);
  text('可得档位',36,y+238,FS.h3,B.light,true);
  wrap('满 30 分钟 +4 · 满 60 分钟 +6 · 满 90 分钟 +8；单次最多 8 点，不足 30 分钟不发放。',36,y+264,LW-72,20,B.dim,FS.body);
  wrap('获得后自动加点，不占用可分配训练点；上限 999，与其他属性一致。',36,y+312,LW-72,20,B.dim,FS.body);
  text('智慧有什么用',36,y+356,FS.h3,B.light,true);
  wrap('智慧决定技能释放间隔：max(0.9 秒, 4.2 秒 − 智慧 × 0.06 秒)。间隔越短，同一路段内释放次数越多，已习得技能的减免按释放次数放大，单路段最高减免 6 秒。',36,y+382,LW-72,20,B.dim,FS.body);
  wrap('智慧同时降低跨越障碍的耗时，最多减免 60%；日常步数达标只给训练点，不产生智慧。',36,y+466,LW-72,20,B.pink,FS.sub);
  button('返回',36,y+516,LW-72,BTN.lg,()=>show(wisdomFrom),'subtle');
}
function adResultPage(ctx, y) {
  const { adResult, status, state, text, wrap, button, show, LW } = ctx;
  text(adResult?'恭喜获得奖励':'广告奖励',36,y+34,FS.sheet,B.light,true);
  if(adResult) {
    text(`奖励进度 ${num(C.AD_STEPS)} 步`,36,y+88,FS.h2,B.light,true);
    text(`随机点心：${adResult.snack} ×1`,36,y+128,FS.h3,B.light,true);
    wrap(adResult.animal?`生肖奖励：${adResult.quality} ${adResult.animal}（当前品质：${state.qualities[adResult.animal]}）`:'生肖奖励：本次未中奖',36,y+169,LW-72,20,B.dim,FS.body);
    text(`技能：${adResult.skill} · 可重复获得并叠加，技能越多越强`,36,y+218,FS.sub,B.dim);
    text(adResult.skin?`皮肤：${C.SKIN_BY_ID.get(adResult.skin).name}`:'皮肤：本次未中奖',36,y+246,FS.cap,adResult.skin?B.pink:B.dim,!!adResult.skin);
  } else wrap(status||'本日次数已用完或赛季外不可领取。',36,y+95,LW-72,20,B.dim,FS.body);
}
module.exports = { training, snacks, snackHelp, wisdomHelp, adResultPage };
