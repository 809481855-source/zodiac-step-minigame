const C = require('./core');
const { W, B, R, FS, BTN } = require('./ui-kit');
const { ellipse, diamond, palette } = require('./art');

function introView(ctx, now) {
  const { rect, H, introStart, LW } = ctx;
  const progress=Math.min(1,Math.max(0,(now-introStart)/2000));
  const y=H-56, x=(LW-240)/2, w=240, h=8;
  rect(x,y,w,h,4,'#333');
  if(progress>0) rect(x,y,Math.max(h,w*progress),h,4,'#fff');
}
function loginView(ctx, now) {
  const { g, H, text, draw, button, go, state, introAnimals, fontFamily, LW } = ctx;
  const titleY=Math.max(72,Math.min(150,H*0.17));
  const titleParts=[['你',42],['运动',34],['了',42],['吗？',34]];
  const titleWidths=titleParts.map(([t,s])=>{g.font='bold '+s+'px '+fontFamily;return g.measureText(t).width;});
  let titleX=LW/2-titleWidths.reduce((a,b)=>a+b,0)/2;
  const titleBase=titleY+17;
  g.fillStyle=B.light; g.textBaseline='bottom'; g.textAlign='left';
  titleParts.forEach(([t,s],i)=>{ g.font='bold '+s+'px '+fontFamily; g.fillText(t,titleX,titleBase); titleX+=titleWidths[i]; });
  g.textBaseline='middle';
  const buttonY=Math.min(H-84,Math.max(H*0.72,titleY+230));
  const size=Math.max(42,Math.min(68,LW*0.175));
  const bandTop=titleY+55, bandBottom=buttonY-40, half=Math.max(size*.5+40,(bandBottom-bandTop)/2);
  const radius=Math.max(52,Math.min(112,LW*0.29,half-size*.5)), cy=(bandTop+bandBottom)/2;
  introAnimals.map((animal,i) => {
    const angle=-now/900+i*Math.PI*2/5;
    const hop=Math.abs(Math.sin(now/130+i*2.1));
    return { animal, x:LW/2+Math.cos(angle)*radius, y:cy+Math.sin(angle)*radius-hop*10, size:size-hop*4 };
  }).sort((a,b)=>a.y-b.y).forEach(item => {
    ellipse(g,item.x,item.y+item.size*.42,item.size*.2,item.size*.06,'#5c45280f');
    draw(item.x,item.y,item.size,item.animal,now,'original');
  });
  // 按钮与下方提示文字等宽，视觉上成一条整体
  const tip='快点行动起来，运动使人快乐！';
  g.font='bold '+FS.sub+'px '+fontFamily;
  const tipWidth=Math.ceil(g.measureText(tip).width);
  const buttonWidth=Math.max(170,Math.min(LW-48,tipWidth));
  button('开始运动',(LW-buttonWidth)/2,buttonY,buttonWidth,BTN.lg,()=>go(state.adopted?'home':'welcome'),'primary',21);
  text(tip,LW/2,Math.min(H-16,buttonY+BTN.lg+20),FS.sub,B.dim,true,'center');
}
function welcome(ctx, now) {
  const { g, H, text, draw, button, startDraft, LW } = ctx;
  const y=Math.max(40,Math.min(102,H*.12)), cx=LW/2;
  text('十二生肖 · 十五日竞速',cx,y+20,FS.h1,B.light,true,'center');
  text('星 岭 赛 季  /  01',cx,y+63,FS.cap,B.pink,true,'center');
  const cy=y+218;
  ellipse(g,cx,cy+108,69,8,'#5c45280f');
  const aura=g.createRadialGradient(cx,cy,15,cx,cy,135);
  aura.addColorStop(0,'#fbeed8');aura.addColorStop(1,'#fbf6ef00');
  ellipse(g,cx,cy,135,131,aura);
  [[-96,-32,6],[98,5,5],[-85,52,4],[80,-54,4]].forEach(([x,yy,r],i)=>diamond(g,cx+x,cy+yy,r,i%2?B.sky:B.rose));
  draw(cx,cy,222,'龙',now);
  text('选一位生肖伙伴，一起迈出第一步。',cx,y+383,FS.h3,B.light,true,'center');
  text('记录每日步数，踏上十五日星岭赛道。',cx,y+414,FS.body,B.dim,false,'center');
  button('开始',20,y+462,LW-40,BTN.lg,()=>startDraft('birth'),'primary');
  button('直接手选生肖',20,y+529,LW-40,BTN.md,()=>startDraft('animals'));
  text('无需登录即可体验 · 出生信息不保存',cx,y+608,FS.sub,B.dim,false,'center');
}
function colorPreview(ctx) {
  const { g, rect, H, button, text, draft, draw, card, rule, hit, show, state, cancelPreview, LW } = ctx;
  const y=Math.max(15, Math.min(65,H*.077)), cy=y+253, cx=LW/2;
  button('返回',20,y,59,BTN.md,cancelPreview);
  text('选择伙伴的配色',cx,y+70,FS.h1,B.light,true,'center');
  text('左右切换，或点下方色点即刻预览',cx,y+105,FS.body,B.dim,false,'center');
  const coat=palette(draft.animal,draft.color);
  const aura=g.createRadialGradient(cx,cy,12,cx,cy,126);
  aura.addColorStop(0,coat.pair[0]+'59');aura.addColorStop(1,'#fbf6ef00');
  ellipse(g,cx,cy,125,127,aura);
  ellipse(g,cx,cy+103,64,7,'#5c45280f');
  diamond(g,cx-70,cy-79,6,B.rose);diamond(g,cx+71,cy+52,6,B.sky);
  draw(cx,cy,226,draft.animal,null,draft.color);
  const cycle = step => { const i=C.COLOR_IDS.indexOf(draft.color);draft.color=C.COLOR_IDS[(i+step+C.COLOR_IDS.length)%C.COLOR_IDS.length]; };
  for (const [x,step] of [[18,-1],[LW-71,1]]) {
    card(x,cy-34,53,68,R.md);
    rule(x+26+step*5,cy,x+26-step*4,cy-8,B.pink,2.4);
    rule(x+26+step*5,cy,x+26-step*4,cy+8,B.pink,2.4);
    hit(x,cy-34,53,68,()=>cycle(step));
  }
  text(`${draft.via==='birth'?'本命生肖':'生肖'} · ${draft.animal}`,cx,y+398,FS.sheet,B.light,true,'center');
  text(`${coat.label}  /  ${C.COLOR_IDS.indexOf(draft.color)+1} · ${C.COLOR_IDS.length}`,cx,y+435,FS.body,B.pink,true,'center');
  C.COLOR_IDS.forEach((id,i)=>{
    const x=cx-128+i*64,on=draft.color===id, option=palette(draft.animal,id);
    if(on) rect(x-28,y+463,56,64,R.md,'#fdf2e0',B.rose);
    ellipse(g,x,y+484,13,13,option.pair[0]);
    ellipse(g,x+4,y+487,5,5,option.pair[1]);
    text(option.label,x,y+512,FS.cap,on?B.pink:B.dim,on,'center');
    hit(x-30,y+461,60,68,()=>{draft.color=id;});
  });
  text('配色只改变外观，不影响步数与比赛成绩。',cx,y+562,FS.sub,B.dim,false,'center');
  button(state.adopted?'使用此配色':'选定这位伙伴',20,y+604,LW-40,BTN.lg,()=>show('confirm'),'primary');
}
function birthView(ctx, y, h) {
  const { text, wrap, rect, rule, hit, button, preview, clearBirth, draft, show, wheelZones, birthYear, birthMon, birthSide, hitOffset, hitLimit, LW } = ctx;
  const today=C.bjDay(Date.now()), yearMax=Math.min(C.lastYear,Number(today.slice(0,4)));
  const choice=C.birthMonth(birthYear,birthMon,today,birthSide);
  const cutoff=C.birthMonth(birthYear,birthMon,today);
  const x0=40, span=LW-80, colW=(span-6)/2, mid=LW/2;
  text('出生年月',mid,y+45,FS.h1,B.light,true,'center');
  wrap('请选择出生年月，以春节为界计算本命生肖。出生信息仅在本机使用，不保存、不上传。',36,y+98,LW-72,22,B.dim,FS.body);
  text('出生年份',x0+colW/2,y+199,FS.body,B.light,true,'center');
  text('出生月份',x0+colW+6+colW/2,y+199,FS.body,B.light,true,'center');
  const cy=y+275;
  rect(x0,cy-22,span,44,22,B.blush);
  rule(mid,cy-94+28,mid,cy+70,B.line);
  function wheel(x,w,value,base,min,max,label,set) {
    const c=value==null?Math.min(max,base):value;
    function choose(v) { if(v>=min && v<=max) { set(v);ctx.birthSide=null; } }
    [-1,0,1].forEach(d=>{
      const v=c+d, yy=cy+d*44;
      if(v<min||v>max)return;
      text(d===0 && value==null?'请选择':v+label,x+w/2,yy,d===0?22:17,d===0?B.light:B.faint,d===0,'center');
      hit(x,yy-22,w,44,()=>choose(v));
    });
    wheelZones.push({ x,w,y:Math.max(0,cy-66-hitOffset),end:Math.min(hitLimit,cy+66-hitOffset), step:delta=>choose(Math.max(min,Math.min(max,(value??c)+delta))), min,max,base:c,choose, isYear:label==='年' });
  }
  wheel(x0,colW,birthYear,2000,C.firstYear,yearMax,'年',v=>{ctx.birthYear=v;});
  wheel(x0+colW+6,colW,birthMon,6,1,12,'月',v=>{ctx.birthMon=v;});
  if(cutoff.status==='boundary') {
    text(`本月 ${cutoff.day} 日是春节，你出生在：`,mid,y+371,FS.body,B.light,true,'center');
    const bw=(LW-72-16)/2;
    button('春节前',36,y+392,bw,BTN.md,()=>{ctx.birthSide='before';},birthSide==='before'?'primary':'outline');
    button('春节当天及之后',36+bw+16,y+392,LW-72-16-bw,BTN.md,()=>{ctx.birthSide='after';},birthSide==='after'?'primary':'outline');
  } else {
    const label={ pending:'点击数字或滑动滚轮选择。', future:'不能选择未来的出生年月。', unsupported:'历表不支持该年月，请手选。', ok:`你的本命生肖 · ${choice.animal}` }[choice.status];
    text(label,mid,y+373,FS.body,choice.status==='future'?B.pink:B.dim,choice.status==='ok','center');
  }
  const next=choice.status==='ok'?()=>preview(choice.animal):null;
  button('下一步',36,y+h-151,LW-72,BTN.lg,next,next?'primary':'disabled');
  button('跳过 · 手选生肖',36,y+h-91,LW-72,BTN.md,()=>{clearBirth();draft.via='animals';show('animals');});
  text(`支持 ${C.firstYear}–${C.lastYear} 年 · 其他年份可手选生肖`,mid,y+h-28,FS.cap,B.dim,false,'center');
}
module.exports = { introView, loginView, welcome, colorPreview, birthView };
