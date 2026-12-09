'use strict';
const {COURSE_BOUNDS,TRACK_SCALE}=require('./race-camera');

const THEMES=[
  {name:'晨露草原',
   sky:['#c3dddc','#d8e6b1','#a9c27f','#8ca970'],verge:['#a6bb7d','#7f9f65','#789b65','#a2b880'],track:['#acc588','#9fb980','#b2c88d'],plant:['#587e5695','#6c965d','#dbe0a3'],bands:['#8dc351','#72ac38'],
   fence:{rail:'#e2d3a1',post:'#638453',mark:'#fff0c8',width:2.2,postWidth:4.65,postGap:1},
   hurdle:{tint:'#ba7758',stripe:'#fff0c8',leg:'#566345'},
   log:'log',hoop:['#e0655a','#e8b64f','#5aa6c8'],hoopStand:'#b98d63',
   platform:{face:'#93b96e',top:'#bcd695',edge:'#eaf2c8',post:'#8b7a5a'}},
  {name:'苔石小径',
   sky:['#cbdcd2','#d6e2bd','#a2b789','#8a9c74'],verge:['#a4b18b','#7d8f6c','#748768','#9fae8a'],track:['#a8b98c','#9aab80','#b0c192'],plant:['#5a6f5895','#86a07a','#cfd8bb'],bands:['#93bd5c','#7aa844'],
   fence:{rail:'#cfd6c6',post:'#8c978a',mark:'#eef1e6',width:5.2,postWidth:5.2,postGap:1},
   hurdle:{tint:'#9aa79a',stripe:'#e7ede0',leg:'#6f7d70'},
   log:'moss',hoop:['#6f8f5e','#7f9d69','#8fae74'],hoopStand:'#8d8f82',
   platform:{face:'#8d9b84',top:'#b2bea4',edge:'#e4e9d8',post:'#7c8778'}},
  {name:'竹林赛道',
   sky:['#cbe4cf','#d9e9ae','#a6c47c','#8fae69'],verge:['#a6c184','#7fa562','#779f5d','#a4be84'],track:['#b0ca86','#a2bd7a','#bad090'],plant:['#4f7b4c95','#79a55f','#dce9ad'],bands:['#8fc64d','#74ae33'],
   fence:{rail:'#d9cd93',post:'#89a35c',mark:'#f2ead0',width:2.4,postWidth:4.2,postGap:2},
   hurdle:{tint:'#c8bd86',stripe:'#f0e8c6',leg:'#7d9a58'},
   log:'bamboo',hoop:['#8aa85c','#9db86b','#7d9a54'],hoopStand:'#a89263',
   platform:{face:'#8ba35f',top:'#b9ce8b',edge:'#e8f0c6',post:'#a3906a'}},
  {name:'溪谷青青',
   sky:['#c9e6d8','#dcf0c2','#a9d193','#8fbf7c'],verge:['#a7c996','#82b072','#7aa96c','#a7c796'],track:['#b7d292','#a9c986','#c0d99c'],plant:['#4f7f6495','#7cb473','#e3f0bf'],bands:['#95c855','#7aae3a'],
   fence:{rail:'#f0e4c8',post:'#8a6f4f',mark:'#dcc7a4',width:2.1,postWidth:4.4,postGap:3},
   hurdle:{tint:'#a8895f',stripe:'#f4ead2',leg:'#6f8a5c'},
   log:'pool',hoop:['#5f9f6a','#74b07a','#8cc287'],hoopStand:'#9a8a6b',
   platform:{face:'#94b26b',top:'#bfd794',edge:'#eef6cc',post:'#8d7a58'}},
  {name:'果岭草坪',
   sky:['#c8dedd','#dceaea','#b6cf9f','#95b47f'],verge:['#a8bd88','#86a06c','#7d9a63','#a3b98a'],track:['#b6cc8c','#a9c180','#bfd495'],plant:['#587e5695','#6c965d','#e8f0c2'],bands:['#8cc24a','#71a932'],
   fence:{rail:'#fbfaf0',post:'#e6e3d4',mark:'#cfd2c4',width:4.6,postWidth:5.2,postGap:2},
   hurdle:{tint:'#f2efe2',stripe:'#d9614e',leg:'#c9c6b6'},
   log:'hay',hoop:['#e0655a','#e8b64f','#5aa6c8'],hoopStand:'#cfcbbc',
   platform:{face:'#93b96e',top:'#c3daa0',edge:'#f4f8e2',post:'#dcd9c8'}}
];
const themeFor=track=>THEMES[Number.isInteger(track)&&track>=0&&track<THEMES.length?track:0];

function paintCourse(api, scene, view, time, field, trackId) {
  const {g,rect,text,rule,draw,ellipse,polygon,runnerInk}=api;
  const {point:p,distanceAt,acrossAt,runners,obstacles,bounds,camera}=scene,{w,h}=view;
  const {left,right,high,low,top,bottom}=bounds;
  const span=right-left, unit=span/field, mid=(left+right)/2;
  const theme=themeFor(trackId);
  const sky=g.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,theme.sky[0]);sky.addColorStop(.27,theme.sky[1]);sky.addColorStop(.64,theme.sky[2]);sky.addColorStop(1,theme.sky[3]);
  rect(0,0,w,h,0,sky);
  if(bottom<=top+24)return;
  const screenMin=top-44, screenMax=bottom+28;
  const zNear=Math.max(COURSE_BOUNDS.before,distanceAt(screenMax)), zFar=Math.min(COURSE_BOUNDS.after,distanceAt(screenMin));
  const inY=(y,margin=0)=>y>=screenMin-margin&&y<=screenMax+margin;
  // World-anchored strips on the grass and mowing patterns flow with the lens.
  // The edges only round at the actual ends of the course, never at the window boundary.
  for(let i=Math.floor(zNear/(.043/TRACK_SCALE));i*.043/TRACK_SCALE<=zFar;i++) {
    const y=p(i*.043/TRACK_SCALE,0)[1], yy=p((i*.043+.019)/TRACK_SCALE,0)[1];
    g.fillStyle=i%2===0?'#f8f4c51d':'#55764612';g.fillRect(0,yy,w,y-yy);
  }
  const verge=g.createLinearGradient(0,high,0,low);
  verge.addColorStop(0,theme.verge[0]);verge.addColorStop(.18,theme.verge[1]);verge.addColorStop(.78,theme.verge[2]);verge.addColorStop(1,theme.verge[3]);
  rect(left-13,high-5,span+26,low-high+10,28*camera.zoom,verge);
  if(inY(high,28))ellipse(g,mid,high+9,span*.43,17,'#b6c89175');
  if(inY(low,28))ellipse(g,mid,low-5,span*.45,15,'#b6c8916b');
  const course=p(COURSE_BOUNDS.railAfter,0)[1], approach=p(COURSE_BOUNDS.railBefore,0)[1];
  rect(left,course,span,approach-course,13*camera.zoom,theme.bands[0]);
  for(let l=1;l<field;l+=2)rect(left+l*unit,course,unit,approach-course,0,theme.bands[1]);
  for(let l=1;l<field;l++)rule(left+l*unit,course+13,left+l*unit,approach-12,'#dce8b033',Math.min(1.55,camera.zoom*.85));
  const tagSize=Math.max(7,Math.min(unit*.55,12));
  const laneTag=z=>{for(let l=0;l<field;l++) {
    const [x,y]=p(z,(l+.5)/field);
    if(x<left+unit*.2||x>right-unit*.2||!inY(y,16))continue;
    text(l+1,x,y+tagSize*.34,tagSize,'rgba(255,255,255,.28)',true,'center');
  }};
  laneTag(.042);
  const grassMin=Math.max(-.074,zNear),grassMax=Math.min(1.085,zFar);
  for(let i=Math.ceil(grassMin/(.027/TRACK_SCALE));i*.027/TRACK_SCALE<=grassMax;i++) {
    const z=i*.027/TRACK_SCALE, y=p(z,0)[1];
    if(i%2===0){g.fillStyle='#f0efb719';g.fillRect(left,p(z+.013/TRACK_SCALE,0)[1],span,y-p(z+.013/TRACK_SCALE,0)[1]);}
    for(let j=0;j<26;j++) {
      const lane=.014+(((i+5)*31+j*47)%333)/342, [x,yy]=p(z+j*.00064/TRACK_SCALE,lane);
      if(x<3||x>w-3)continue;
      const d=((i+2)*19+j*13)%9;
      if(d===3||d===8)rule(x,yy,x+.9,yy-1.4,'#eaf2ca85',camera.zoom*.76);
      else if(d===4)rule(x,yy,x+.6,yy-1.5,'#708e5d72',camera.zoom*.76);
    }
  }
  for(let k=Math.ceil(zNear/(.030/TRACK_SCALE));k*.030/TRACK_SCALE<zFar;k++)for(const side of [-1,1]) {
    const z=k*.030/TRACK_SCALE,[x,y]=p(z,.5+side*(.52+Math.sin((k+5)*.77)*.014));
    if(x< -18||x>w+18)continue;
    const s=(1+Math.abs(k%3)*.21)*camera.zoom;
    ellipse(g,x+side*.8,y+1,s*3.5,s*2.2,theme.plant[0]);
    ellipse(g,x-side*1.1,y-1,s*2.3,s*2.2,theme.plant[1]);
    if(k%3===1)ellipse(g,x+side*2.1,y-.7,s*1.25,s*1.3,theme.plant[2]);
  }
  for(const [l,side] of [[0,-1],[1,1]]) {
    const x=p(0,l)[0]+side*4.25*camera.zoom,y1=course+13,y2=approach-12;
    if(x< -10||x>w+10)continue;
    const f=theme.fence;
    rule(x+side*1.2,y1,x+side*1.2,y2,f.post,f.postWidth*camera.zoom);
    rule(x,y1,x,y2,f.rail,f.width*camera.zoom);
    const count=Math.max(6,Math.round(52*TRACK_SCALE/f.postGap));
    for(let i=0;i<=count;i++) {
      const y=y1+(y2-y1)*i/count;
      if(inY(y,10))rect(x-1.65*camera.zoom,y-2.2*camera.zoom,3.3*camera.zoom,4.4*camera.zoom,1.1,f.mark);
    }
  }
  for(let k=1;k<10;k++) {
    const [,y]=p(k*.1,0);
    if(!inY(y))continue;
    rule(left+1,y,right-1,y,'#f6eece79',1);
    const vx=left>22?left-13:right<w-22?right+13:null;
    if(vx!=null&&k%2===0)text(k*10,vx,y,8.8,'#39583e',true,'center');
  }
  const [,start]=p(0,0),[,finish]=p(1,0);
  const labelAt=clamp(mid,63,w-63);
  if(inY(start,34)) {
    rect(left,start-.65,span,2.7*camera.zoom,1.2,'#fff2cf');
    if(start>top-14&&start<bottom-1) {
      rect(labelAt-53,start+18,106,15,7,'#48694e');text('START  /  起跑线',labelAt,start+25.5,9,'#fff5d8',true,'center');
    }
  }
  if(inY(finish,33)) {
    for(let j=0;j<field*2;j++)for(let k=0;k<2;k++)
      rect(left+j*unit/2,finish-4*camera.zoom+k*2*camera.zoom,unit/2+.04,2*camera.zoom,0,(j+k)%2?'#355443':'#fff2ce');
    if(finish>top+15&&finish<bottom+10) {
      rect(labelAt-57,finish-24,114,15,7,'#345444');text('FINISH  /  终点',labelAt,finish-16.5,9,'#fff5d8',true,'center');
    }
  }
  const obstacle=(hazard,qx,y)=>{
    const z=camera.zoom, d=Math.min(8.6*z,unit*.316);
    if(hazard.id==='log') {
      if(theme.log==='moss') {
        ellipse(g,qx,y+2,d+1.4*z,2.4*z,'#45604665');
        ellipse(g,qx,y-1.6*z,d*.72,d*.62,'#7b8a6a');
        ellipse(g,qx-d*.16,y-2.6*z,d*.58,d*.44,'#95a878');
        for(let k=-1;k<=1;k++)ellipse(g,qx+k*d*.34,y-2.2*z,d*.16,d*.13,'#c3cf9e');
        return;
      }
      if(theme.log==='bamboo') {
        ellipse(g,qx,y+2,d+1.4*z,2.3*z,'#45604665');
        for(let k=-1;k<=1;k++) {
          const oy=y-k*1.9*z*1.15;
          rule(qx-d,oy,qx+d,oy,'#cbb87e',3.2*z);
          rule(qx-d,oy-1.1*z,qx+d,oy-1.1*z,'#e7d7a4',1.1*z);
          for(const s of [-.55,.1,.62])rule(qx+d*s,oy-1.5*z,qx+d*s,oy+.4*z,'#a89163',1.1*z);
        }
        return;
      }
      if(theme.log==='pool') {
        ellipse(g,qx,y+1,d*1.08,3.2*z,'#7d9a6e');
        ellipse(g,qx,y,d,2.6*z,'#9ed3dd');
        ellipse(g,qx-d*.2,y-.6*z,d*.62,1.5*z,'#bfe6ec');
        for(let k=-1;k<=1;k++)ellipse(g,qx+k*d*.42,y+1.4*z,d*.14,d*.11,'#b6bcae');
        return;
      }
      if(theme.log==='hay') {
        ellipse(g,qx,y+2,d*.92,2.5*z,'#45604665');
        rect(qx-d*.92,y-5.2*z,d*1.84,5.4*z,2.2*z,'#dfc078');
        rect(qx-d*.92,y-5.2*z,d*1.84,1.6*z,2.2*z,'#efd79b');
        for(const s of [-.42,.42])rule(qx+d*s,y-5.2*z,qx+d*s,y+.2*z,'#c2a15c',1.2*z);
        return;
      }
      ellipse(g,qx,y+2,d+1.6*z,2.3*z,'#45604665');
      rule(qx-d,y,qx+d,y,'#795b3c',4.3*z);rule(qx-d,y-z,qx+d,y-z,'#c09962',1.25*z);
      ellipse(g,qx+d,y,z,z*1.25,'#e1c38b');return;
    }
    if(hazard.id==='double-a') {
      const r=Math.min(7.6*z,unit*.30);
      ellipse(g,qx,y+1.6,r*1.02,1.9*z,'#45604655');
      for(const s of [-1,1])rule(qx+s*r*.66,y+1,qx+s*r*.66,y-r*.62,theme.hoopStand,1.5*z);
      g.save();
      g.lineWidth=3.4*z;g.strokeStyle=theme.hoop[0];
      g.beginPath();g.ellipse(qx,y-r*1.12,r,r*1.12,0,0,Math.PI*2);g.stroke();
      g.lineWidth=1.1*z;g.strokeStyle=theme.hoop[1];
      g.beginPath();g.ellipse(qx-r*.24,y-r*1.30,r*.52,r*.52,-.4,-.4+Math.PI*1.05,-.4+Math.PI*1.6);g.stroke();
      g.restore();
      return;
    }
    if(hazard.id==='double-b') {
      const w=Math.min(9*z,unit*.34), u=5.4*z, p=theme.platform;
      ellipse(g,qx,y+2,w*1.04,2.3*z,'#45604655');
      rect(qx-w,y-u,w*2,u,1.6,p.face);
      rect(qx-w,y-u-1.8*z,w*2,2.9*z,1.6,p.top);
      rule(qx-w,y-u-1.8*z,qx+w,y-u-1.8*z,p.edge,1.1*z);
      for(const s of [-1,1])rule(qx+s*w,y-u-1.8*z,qx+s*w,y-u-4.6*z,p.post,1.5*z);
      return;
    }
    const h=theme.hurdle, tint=h.tint, rise=(hazard.id==='rail'?4.6:3.8)*z;
    rule(qx-d,y+2,qx+d,y+2,'#45604657',2.4*z);
    for(const x of [qx-d,qx+d])rule(x,y+2,x,y-rise,h.leg,1.5*z);
    rule(qx-d-z,y-rise,qx+d+z,y-rise,tint,2.35*z);
    for(let k=-1;k<=1;k++)rule(qx+k*d*.59-1.13*z,y-rise,qx+k*d*.59+1.13*z,y-rise,h.stripe,1.2*z);
  };
  for(const hazard of obstacles) {
    const [,y]=p(hazard.at,0);
    if(!inY(y,23))continue;
    laneTag(hazard.at-.036);
    for(let l=0;l<field;l++) {
      const x=left+(l+.5)*unit;
      if(x>=-unit&&x<=w+unit)obstacle(hazard,x,y);
    }
    const sign=hazard.id==='log'?'#7e613f':hazard.id==='rail'?'#94624e':hazard.id==='double-a'?'#7f8f5e':'#8a7c5a';
    const leftward=right>w-25, x=leftward?left-23:right+4;
    if(x>=0&&x+19<=w){rect(x,y-5,19,10,4,sign);text(hazard.id==='log'?'障':hazard.id==='rail'?'栏':hazard.id==='double-a'?'圈':'台',x+9.5,y,7.4,'#fff1d4',true,'center');}
  }
  // Speed marks originate in world coordinates and run opposite forward travel.
  for(const q of runners) {
    const {x,y,size,runner:r}=q;
    if(x+size<0||x-size>w||y+size<top-12||y-size*1.6>bottom+18)continue;
    const player=r.id==='you',highlighted=q.leading&&time>0&&camera.stage!=='launch';
    const moving=time>0&&q.speed>1e-6, sway=moving?Math.sin(q.distance*1050):0;
    const lift=q.jump ? q.jump.height*Math.min(40,unit*.55) : moving?Math.abs(sway)*size*.055:0;
    if(moving&&q.phase<3&&(camera.zoom>1.35||q.phase===2)) {
      const pace=clamp(q.speed/(q.runner.ms>16000?.000043:.00022),.21,1);
      g.save();g.globalAlpha=pace*(camera.stage==='sprint'?.84:.61);
      for(let j=0;j<3;j++) {
        const phase=(q.distance*94+j*.347)%1, dx=(j-1)*size*.214;
        const oy=y+size*(.19+phase*.80), len=size*(.21+pace*.18)*(1-phase);
        rule(x+dx,oy,x+dx+.65,oy+len,'#fcf5d0',Math.max(1,size*.027));
      }
      g.restore();
    }
    if(moving&&q.phase===2) {
      const pace=clamp(q.speed/(r.ms>16000?.000043:.00022),.3,1);
      g.save();g.globalAlpha=.35+pace*.5;
      for(let j=0;j<6;j++) {
        const phase=(q.distance*220+j*.173)%1, side=j%2?1:-1;
        const dx=side*size*(.30+(j%3)*.12), oy=y-size*.35+phase*size*1.25;
        rule(x+dx,oy,x+dx+side*size*.08,oy+size*(.35+pace*.45)*(1-phase*.5),'#e9ffff',Math.max(1,size*.035));
      }
      g.restore();
    }
    ellipse(g,x,y+1,size*.41,size*.105,q.jump?'#435c4a58':'#435e486f');
    if(player||highlighted) {
      g.beginPath();g.ellipse(x,y+1,size*.43,size*.16,0,0,Math.PI*2);
      g.strokeStyle=player?'#fff0ad':'#fbf2df';g.lineWidth=1.5+(camera.zoom-1)*.55;g.stroke();
    }
    if(q.jump&&lift>2.5)for(let j=0;j<2;j++)rule(x+(2*j-1)*size*.2,y-lift*.16,x+(2*j-1)*size*.28,y-lift*.38,'#fff4d3ce',1.25*camera.zoom);
    draw(x,y-size*.46-lift,size,r.animal,time,r.coat,sway*.052);
    const badge=Math.max(13,Math.min(20,size*.44)), badgeY=y-lift-size*.88-badge/2-2;
    rect(x-badge/2,badgeY-badge/2,badge,badge,4,runnerInk(r));
    text(q.number,x,badgeY,Math.max(9,badge*.68),'#ffffff',true,'center');
    if(player||highlighted) {
      const close=camera.zoom>1.47,label=player?(close?'你 · '+r.animal:'你'):'领';
      const bw=player?(close?57:23):21,bh=close?15:11,by=badgeY-badge/2-bh-2;
      rect(x-bw/2,by,bw,bh,6,player?'#854467':runnerInk(r));
      text(label,x,by+bh/2,close?10:8,'#fff8e4',true,'center');
    }
  }
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
module.exports={paintCourse,THEMES,themeFor};
