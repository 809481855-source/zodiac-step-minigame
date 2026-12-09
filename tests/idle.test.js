const test=require('node:test');
const assert=require('node:assert/strict');
const {sprite,IDS,makeRoster,fillIdleBand,idleFeet}=require('../src/art');
const {ZODIAC}=require('../src/core');

const sizes={鼠:[330,242],牛:[332,278],虎:[322,239],兔:[313,292],龙:[388,305],马:[351,266],羊:[326,266],猴:[335,259],鸡:[328,303],狗:[335,284],猪:[332,254]};

function record(size,layers) {
  const calls=[];
  const ctx=new Proxy({
    drawImage:(...args)=>calls.push(['image',...args]),
    translate:(...args)=>calls.push(['translate',...args]),
    createLinearGradient:()=>({addColorStop(){}})
  },{get:(target,key)=>target[key]||(()=>{})});
  const image={width:size[0],height:size[1]};
  const roster={
    image:()=>({image}),
    idle:layers===undefined?undefined:()=>layers
  };
  return {calls,image,ctx,roster};
}

function draw(animal,size,t,{idle=true,layers}={}) {
  const r=record(size,layers);
  sprite(r.ctx,0,0,100,animal,t,'original',r.roster,0,idle);
  return r;
}

test('未分层的蛇待机仍绘制整张原画，不产生位移',()=>{
  const snake=[330,300];
  const still=draw('蛇',snake,700,{idle:false}).calls.filter(c=>c[0]==='image');
  for(const t of [0,700,900]) {
    const r=draw('蛇',snake,t);
    const images=r.calls.filter(c=>c[0]==='image');
    assert.equal(images.length,1);
    assert.equal(images[0][1],r.image);
    assert.deepEqual(images[0].slice(2),still[0].slice(2));
    assert.equal(r.calls.some(c=>c[0]==='translate'&&c[1]===0&&Math.abs(c[2]+4.8)<1e-9),false);
  }
  assert.equal(draw('蛇',snake,null).calls.filter(c=>c[0]==='image').length,1);
});

test('11 只有脚生肖待机绘制身体层与脚层，脚层不随身体抬升',()=>{
  for(const id of IDS) {
    const animal=ZODIAC[IDS.indexOf(id)];
    if(id==='snake')continue;
    const size=sizes[animal];
    const layers={body:{tag:'body'},foot:{tag:'foot'}};
    const peak=draw(animal,size,900,{layers});
    const images=peak.calls.filter(c=>c[0]==='image');
    assert.equal(images.length,2,animal);
    assert.equal(images[0][1],layers.body,animal);
    assert.equal(images[1][1],layers.foot,animal);
    assert.ok(peak.calls.some(c=>c[0]==='translate'&&c[1]===0&&Math.abs(c[2]+4.8)<1e-9),animal);
    const rest=draw(animal,size,0,{layers});
    assert.equal(rest.calls.filter(c=>c[0]==='image').length,2,animal);
    assert.ok(rest.calls.some(c=>c[0]==='translate'&&c[1]===0&&c[2]===0),animal);
  }
});

test('分层不可用、非待机或时间为空时回退为整张原画',()=>{
  for(const animal of ['鼠','鸡']) {
    const size=sizes[animal];
    assert.equal(draw(animal,size,900).calls.filter(c=>c[0]==='image').length,1);
    assert.equal(draw(animal,size,900,{layers:null}).calls.filter(c=>c[0]==='image').length,1);
    assert.equal(draw(animal,size,null,{layers:{body:{},foot:{}}}).calls.filter(c=>c[0]==='image').length,1);
    assert.equal(draw(animal,size,900,{idle:false,layers:{body:{},foot:{}}}).calls.filter(c=>c[0]==='image').length,1);
  }
});

test('补色让脚区上沿以下连续填充，抬升后不露出背景',()=>{
  const w=40,h=40;
  const pixels=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<20;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;pixels[i]=200;pixels[i+3]=255;}
  const feet=[[[10,20],[30,20],[30,40],[10,40]]];
  fillIdleBand(pixels,w,h,feet);
  for(let y=20;y<27;y++)for(let x=10;x<30;x++) assert.equal(pixels[(y*w+x)*4+3],255,`${x},${y}`);
  for(let y=27;y<40;y++)for(let x=10;x<30;x++) assert.equal(pixels[(y*w+x)*4+3],0,`${x},${y}`);
  for(let y=0;y<40;y++){assert.equal(pixels[(y*w+5)*4+3],y<20?255:0);assert.equal(pixels[(y*w+35)*4+3],y<20?255:0);}
});

test('分层缓存按生肖与配色复用，穿帮补色覆盖每个生肖的脚区宽度',()=>{
  function fakeBuffer() {
    const c={width:0,height:0,data:null};
    const ctx=new Proxy({
      getImageData:()=>{const d=new Uint8ClampedArray(c.width*c.height*4);c.data=d;return {data:d,width:c.width,height:c.height};},
      putImageData:(img)=>{c.data=img.data;},
      drawImage:()=>{}
    },{get:(target,key)=>target[key]||(()=>{})});
    c.getContext=()=>ctx;
    return c;
  }
  for(const [animal,spec] of idleFeet) {
    const roster=makeRoster({
      makeImage:()=>{const img={width:spec.size[0],height:spec.size[1]};Object.defineProperty(img,'src',{set(){img.onload&&img.onload();}});return img;},
      makeBuffer:fakeBuffer,
      embedded:null
    });
    const a=roster.idle(animal,'original'),b=roster.idle(animal,'original');
    assert.ok(a&&a.body&&a.foot,animal);
    assert.equal(a,b,animal);
    for(const points of spec.feet) {
      const top=Math.min(...points.map(p=>p[1]));
      const left=Math.min(...points.map(p=>p[0]));
      const right=Math.max(...points.map(p=>p[0]));
      assert.ok(top+4<spec.size[1],animal);
      assert.ok(right<=spec.size[0]&&left>=0,animal);
    }
    for(const animal2 of IDS) if(animal2==='snake') assert.equal(roster.idle('蛇','original'),null);
  }
});
