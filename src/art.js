const eyes = require('./eyes');
const { palette, tintPixels, eyelids } = require('./coats');
const { ZODIAC, normalizeColor } = require('./core');
const { idleFeet, idleLift, idlePeriod, footPath, fillIdleBand } = require('./art-feet');
const IDS = ['rat','ox','tiger','rabbit','dragon','snake','horse','goat','monkey','rooster','dog','pig'];
function polygon(ctx, points, color) {
  ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function ellipse(ctx,x,y,w,h,color,angle=0) {
  ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
}
function diamond(ctx,x,y,size,col) { polygon(ctx, [[x,y-size],[x+.65*size,y],[x,y+size],[x-.65*size,y]],col); }
const smooth=(a,b,x)=>{const p=Math.max(0,Math.min(1,(x-a)/(b-a)));return p*p*(3-2*p);};
function makeRoster({ makeImage, makeBuffer, embedded }) {
  const entries=IDS.map(id=>{
    const node={id,state:'loading'};
    try {
      const img=makeImage();node.img=img;
      img.onload=()=>{node.state='ready';};img.onerror=()=>{node.state='failed';};
      img.src=embedded?embedded[id]:`assets/zodiac/${id}.png`;
    } catch (_) { node.state='failed'; }
    return node;
  });
  // Hold a full non-original codex page plus four preview variants without thrashing.
  // The longest-lived offscreen storage is bounded independently of the 60 options.
  const cache=new Map(), limit=IDS.length+4;
  function coated(node,animal,id) {
    if(id==='original') return node.img;
    const key=node.id+':'+id;
    if(cache.has(key)) {const bmp=cache.get(key);cache.delete(key);cache.set(key,bmp);return bmp;}
    let buffer;
    try {
      const width=node.img.width,height=node.img.height;
      buffer=makeBuffer(width,height);buffer.width=width;buffer.height=height;
      const ctx=buffer.getContext('2d');ctx.drawImage(node.img,0,0);
      const pixels=ctx.getImageData(0,0,width,height);
      tintPixels(pixels.data,width,height,animal,id);
      ctx.putImageData(pixels,0,0);
    } catch (_) { buffer=null; }
    if(cache.size>=limit) cache.delete(cache.keys().next().value);
    cache.set(key,buffer);return buffer;
  }
  const layerCache=new Map(), layerLimit=8;
  const inset=p=>{
    const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);
    const l=Math.min(...xs)+1,r=Math.max(...xs)-1,t=Math.min(...ys)+1,b=Math.max(...ys)-1;
    return [[l,t],[r,t],[r,b],[l,b]];
  };
  function bakeIdle(image,feet) {
    const w=image.width,h=image.height;
    const body=makeBuffer(),foot=makeBuffer();
    body.width=w;body.height=h;foot.width=w;foot.height=h;
    const bc=body.getContext('2d'),fc=foot.getContext('2d');
    bc.save();bc.beginPath();bc.rect(0,0,w,h);feet.forEach(p=>footPath(bc,inset(p),true));bc.clip();bc.drawImage(image,0,0);bc.restore();
    fc.save();fc.beginPath();feet.forEach(p=>footPath(fc,p));fc.clip();fc.drawImage(image,0,0);fc.restore();
    const data=bc.getImageData(0,0,w,h);
    fillIdleBand(data.data,w,h,feet);
    bc.putImageData(data,0,0);
    return {body,foot};
  }
  function idleLayers(animal,id) {
    const node=entries[ZODIAC.indexOf(animal)],spec=idleFeet.get(animal);
    if(!node||node.state!=='ready'||!spec||!makeBuffer)return null;
    const image=coated(node,animal,normalizeColor(id));
    if(!image||image.width!==spec.size[0]||image.height!==spec.size[1])return null;
    const key=node.id+':'+normalizeColor(id);
    if(layerCache.has(key)) {const hit=layerCache.get(key);layerCache.delete(key);layerCache.set(key,hit);return hit;}
    let layers=null;
    try { layers=bakeIdle(image,spec.feet); } catch (_) { layers=null; }
    if(!layers)return null;
    if(layerCache.size>=layerLimit)layerCache.delete(layerCache.keys().next().value);
    layerCache.set(key,layers);return layers;
  }
  return {
    image(animal,id) {
      const node=entries[ZODIAC.indexOf(animal)];
      if(!node || node.state==='failed')return {state:'failed'};
      if(node.state!=='ready')return {state:'loading'};
      const image=coated(node,animal,normalizeColor(id));
      return image?{state:'ready',image}:{state:'tint-failed'};
    },
    idle(animal,id) { return idleLayers(animal,id); }
  };
}
function eyePose(animal,ms) {
  const i=Math.max(0,ZODIAC.indexOf(animal)), period=3400+(i%5)*310;
  const time=((ms+i*417+890)%period+period)%period;
  const blink=smooth(0,69,time)*(1-smooth(124,235,time));
  const gaze=ms/1440+i*.61;
  return {blink,x:Math.sin(gaze),y:Math.sin(gaze*.88+.7)};
}
function animateEyes(ctx, index, animal, coat, t, x, y, ratio) {
  const openings=eyes[index];
  if(!openings) return;
  const pose=eyePose(animal,t), lids=pose.blink>.015?eyelids(animal,coat):null;
  ctx.save();ctx.translate(x,y);ctx.scale(ratio,ratio);
  for (const [i,[l,top,r,bottom,px,py,pr,path]] of openings.entries()) {
    const w=r-l,h=bottom-top;
    ctx.save();ctx.beginPath();ctx.moveTo(path[0],path[1]);
    for(let k=2;k<path.length;k+=2)ctx.lineTo(path[k],path[k+1]);
    ctx.closePath();ctx.clip();
    // Replace only the original pupil; retain the painted eye rims and white shading.
    ellipse(ctx,px,py,pr+1.45,pr+1.45,'#faf9fa');
    const cx=px+w*.19*pose.x, cy=py+h*.16*pose.y;
    ellipse(ctx,cx,cy,pr,pr,'#17141c');
    if(lids) {
      const [light,shadow]=lids[i];
      const lid=ctx.createLinearGradient(l,top,l,bottom);
      lid.addColorStop(0,light);lid.addColorStop(1,shadow);
      const close=top+h*Math.min(1.04,pose.blink*1.1);
      ctx.beginPath();ctx.moveTo(l-2,top-2);ctx.lineTo(r+2,top-2);ctx.lineTo(r+2,close);
      ctx.quadraticCurveTo((l+r)/2,close+3,l-2,close);ctx.closePath();ctx.fillStyle=lid;ctx.fill();
      ctx.beginPath();ctx.strokeStyle='#261d22';ctx.lineWidth=2.8;ctx.lineCap='round';
      if(pose.blink>.90) {
        const mid=top+h*.57;ctx.moveTo(l+4,mid);ctx.quadraticCurveTo((l+r)/2,mid+6,r-4,mid);
      } else {ctx.moveTo(l-1,close);ctx.quadraticCurveTo((l+r)/2,close+3,r+1,close);}
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}
function drawIdleLayers(ctx,layers,animal,coat,t,x,y,ratio) {
  const lift=idleLift*(1-Math.cos(t*Math.PI*2/idlePeriod))/2;
  ctx.save();ctx.translate(x,y);ctx.scale(ratio,ratio);
  ctx.save();ctx.translate(0,-lift);ctx.drawImage(layers.body,0,0);
  animateEyes(ctx,ZODIAC.indexOf(animal),animal,coat,t,0,0,1);ctx.restore();
  ctx.drawImage(layers.foot,0,0);
  ctx.restore();
}
function sprite(ctx,x,y,size,animal,t,coat='original',roster=null,lean=0,idle=false) {
  const art=roster?roster.image(animal,coat):{state:'loading'};
  if(!art.image) {
    if(size>=60) {
      const label=art.state==='failed'?'角色资源未加载':art.state==='tint-failed'?'配色暂不可用':'角色加载中';
      ctx.save();ctx.fillStyle='#6c5e65';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${Math.min(13,size/7)}px sans-serif`;ctx.fillText(label,x,y);ctx.restore();
    }
    return;
  }
  ctx.save();ctx.translate(x,y);ctx.rotate(lean);ctx.scale(size/100,size/100);
  const {image}=art, h=76, ratio=h/image.height, w=image.width*ratio, floor=46;
  if(idle && t!==null && roster && idleFeet.has(animal)) {
    const layers=roster.idle?roster.idle(animal,coat):null;
    if(layers) {drawIdleLayers(ctx,layers,animal,coat,t,-w/2,floor-h,ratio);ctx.restore();return;}
  }
  ctx.drawImage(image,-w/2,floor-h,w,h);
  // Coat selection compares the exact same static pose (the baked PNG eyes).
  // Elsewhere the existing gaze/blink remains anchored to that sprite.
  if(t!==null) animateEyes(ctx,ZODIAC.indexOf(animal),animal,coat,t,-w/2,floor-h,ratio);
  ctx.restore();
}
module.exports = { sprite, ellipse, diamond, polygon, palette, makeRoster, IDS, tintPixels, eyePose, fillIdleBand, idleFeet };
