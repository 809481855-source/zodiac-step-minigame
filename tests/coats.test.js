const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {inflateSync}=require('node:zlib');
const {IDS,makeRoster,sprite,tintPixels,eyePose}=require('../src/art');
const eyes=require('../src/eyes');
const {ZODIAC,COLOR_IDS,normalizeState,race,snapshot,position}=require('../src/core');

// Decode the exact production PNGs, rather than giving a fake canvas synthetic colors.
// Our manifest only accepts 8-bit, un-interlaced RGBA, so no other PNG modes are needed.
function decode(file) {
  const png=readFileSync(file),w=png.readUInt32BE(16),h=png.readUInt32BE(20), chunks=[];
  assert.deepEqual([...png.subarray(24,29)],[8,6,0,0,0]);
  for(let i=8;i<png.length;) {
    const n=png.readUInt32BE(i);
    if(png.toString('ascii',i+4,i+8)==='IDAT') chunks.push(png.subarray(i+8,i+8+n));
    i+=12+n;
  }
  const rows=inflateSync(Buffer.concat(chunks)), out=new Uint8ClampedArray(w*h*4), stride=w*4;
  for(let y=0,p=0;y<h;y++) {
    const filter=rows[p++]; assert.ok(filter<=4);
    for(let x=0;x<stride;x++) {
      const i=y*stride+x, a=x>=4?out[i-4]:0, b=y?out[i-stride]:0, c=y&&x>=4?out[i-stride-4]:0;
      const v=a+b-c, da=Math.abs(v-a),db=Math.abs(v-b),dc=Math.abs(v-c);
      const undo=filter===0?0:filter===1?a:filter===2?b:filter===3?(a+b)>>1:da<=db&&da<=dc?a:db<=dc?b:c;
      out[i]=(rows[p++]+undo)&255;
    }
  }
  return {width:w,height:h,data:out};
}
const originals=Object.fromEntries(IDS.map(id=>[id,decode(join(__dirname,'../assets/zodiac',id+'.png'))]));
const pixel=({width,data},x,y)=>data.slice(4*(y*width+x),4*(y*width+x)+4);
const protects=[ // cheeks, patterns, accessories, horns or original face finishes
  [[159,66],[230,129],[24,133]],[[144,82],[91,139],[226,55],[113,174]],
  [[112,58],[91,82],[208,163],[138,44]],[[173,76],[228,48],[277,169]],
  [[173,47],[48,117],[249,155]],[[103,217],[172,119],[250,149]],
  [[146,143],[170,160],[270,141]],[[155,38],[297,137],[271,204]],
  [[132,162],[221,155]],[[171,57],[291,146],[209,46]],
  [[168,48],[230,222],[193,113]],[[279,105],[276,141],[280,120]]
];
const materialSamples=[[[75,138]],[[186,203]],[[102,133]],[[110,209]],[[66,214],[135,169],[212,249]],[[128,78],[118,30]],
  [[128,204],[43,168]],[[107,139]],[[87,199]],[[138,166],[77,145]],[[229,62]],[[74,130]]];
const rgbDelta=(a,b)=>Math.max(...a.slice(0,3).map((n,i)=>Math.abs(n-b[i])));
const lin=Array.from({length:256},(_,n)=>n<=10?n/3294.6:((n/255+.055)/1.055)**2.4);
function chroma(r,g,b) {
  r=lin[r];g=lin[g];b=lin[b];
  const l=Math.cbrt(.41222147*r+.53633254*g+.05144599*b), m=Math.cbrt(.2119035*r+.68069955*g+.10739696*b), s=Math.cbrt(.08830246*r+.28171884*g+.6299787*b);
  return Math.hypot(1.9779985*l-2.4285922*m+.4505937*s,.02590404*l+.7827718*m-.80867577*s);
}

test('All 60 species/palette variants retain exact originals, alpha, dark ink and sampled protected paint; chroma stays controlled',()=>{
  const stock=[16,0,0,0,90,60,40,4];
  assert.deepEqual(tintPixels(Uint8ClampedArray.from(stock),2,1,'龙','mint'),Uint8ClampedArray.from(stock));
  for(const [index,id] of IDS.entries()) {
    const name=ZODIAC[index], source=originals[id], {data,width,height}=source;
    const original=tintPixels(data.slice(),width,height,name,'original');
    assert.deepEqual(original,data,id);assert.deepEqual(tintPixels(data.slice(),width,height,name,'unknown'),data,id);
    const used=new Set();
    for(const coat of COLOR_IDS.slice(1)) {
      const target=tintPixels(data.slice(),width,height,name,coat), tag=id+':'+coat;
      let seen=0,changed=0;
      for(let i=0;i<data.length;i+=4) {
        const r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
        if(a!==target[i+3])assert.fail(`${tag} shifted alpha at ${i}`);
        const d=Math.max(Math.abs(r-target[i]),Math.abs(g-target[i+1]),Math.abs(b-target[i+2]));
        if(a<16 || Math.max(r,g,b)<86) {if(d)assert.fail(`${tag} changed transparent or dark ink at ${i}`);}
        if(a>=128) {seen++;if(d>8)changed++;}
        if(d && chroma(target[i],target[i+1],target[i+2])>.144)assert.fail(`${tag} over-saturated paint at ${i}`);
      }
      assert.ok(changed>seen*.18,`${tag} should change a visible section`);
      assert.ok(changed<seen*.78,`${tag} should not recolor the whole drawing`);
      const recolored={width,data:target};
      for(const [x,y] of protects[index])assert.deepEqual(pixel(recolored,x,y),pixel(source,x,y),`${tag} at ${x},${y}`);
      for(const [, , , , px,py,, path] of eyes[index]) {
        const cx=Math.round(px),cy=Math.round(py);
        const oppositeX=Math.round((path[0]+cx)/2), oppositeY=cy+10;
        assert.deepEqual(pixel(recolored,cx,cy),pixel(source,cx,cy),`${tag} baked pupil`);
        assert.deepEqual(pixel(recolored,oppositeX,oppositeY),pixel(source,oppositeX,oppositeY),`${tag} painted sclera`);
      }
      for(const [x,y] of materialSamples[index]) {
        const a=pixel(source,x,y),b=pixel(recolored,x,y),d=rgbDelta(a,b);
        assert.ok(d>=9,`${tag} material at ${x},${y} did not change visibly`);
        if(id==='rabbit'||id==='goat')assert.ok(d<48&&chroma(...b)<.056,`${tag} wool should stay subtle`);
      }
      used.add(materialSamples[index].map(([x,y])=>pixel(recolored,x,y).join(',')).join('|'));
    }
    assert.equal(used.size,4,`${id} variants should be distinct`);
  }
});

function canvasFixture() {
  let reads=0,writes=0;
  const roster=makeRoster({
    makeImage:()=>({set src(url){const id=url.split('/').pop().slice(0,-4); Object.assign(this,originals[id]); this.onload();}}),
    makeBuffer:()=>{
      const c={}; let source;
      c.getContext=()=>({drawImage:im=>{source=im;},getImageData:()=>{reads++;return {data:source.data.slice()};},putImageData:p=>{writes++;c.data=p.data;}});
      return c;
    }
  });
  return {roster,counts:()=>[reads,writes]};
}
test('All 12 assets can draw in all five coats; an entire non-original codex holds through eight more frames',()=>{
  const {roster,counts}=canvasFixture();
  let draws=0;
  const ctx=new Proxy({drawImage:(im,x,y,w,h)=>{assert.ok(w>0&&h===76&&im.data);draws++;}},{get:(o,k)=>o[k]||(()=>{})});
  for(const id of COLOR_IDS)for(const name of ZODIAC)sprite(ctx,0,0,226,name,null,id,roster);
  assert.equal(draws,60);assert.deepEqual(counts(),[48,48]);
  // Looking through the other four options for the selected entry must not evict the active 12.
  for(const id of COLOR_IDS)roster.image('龙',id);
  const warm=counts();
  for(let frame=0;frame<8;frame++) {
    for(const name of ZODIAC)sprite(ctx,0,0,42,name,null,'taro',roster);
    sprite(ctx,0,0,70,'龙',null,'taro',roster);
    assert.deepEqual(counts(),warm);
  }
  const original=roster.image('龙','original').image;
  assert.equal(original.data,originals.dragon.data,'Original is drawn directly from the decoded PNG, never an offscreen filter');
});

test('Static color previews draw the original pose; painted lids follow each eye’s local skin in animated sprites',()=>{
  const {roster}=canvasFixture(), draws=[];
  const ctx=new Proxy({drawImage:(...args)=>draws.push(args.slice(1)),createLinearGradient:()=>({addColorStop:(at,color)=>draws.push([at,color])})},{get:(o,k)=>o[k]||(()=>{})});
  sprite(ctx,0,0,226,'龙',null,'original',roster);const original=draws.splice(0);
  sprite(ctx,0,0,226,'龙',null,'mist',roster);assert.deepEqual(draws.splice(0),original);
  const close=2182;assert.equal(eyePose('龙',close).blink,1);
  sprite(ctx,0,0,226,'龙',close,'original',roster);const originalLids=draws.splice(0).slice(1);
  sprite(ctx,0,0,226,'龙',close,'mist',roster);const coatedLids=draws.splice(0).slice(1);
  assert.equal(coatedLids.length,4);assert.notDeepEqual(coatedLids,originalLids);
  assert.notEqual(coatedLids[0][1],coatedLids[2][1],'Lids are not a single flat palette swatch');
});

test('Saved coats round-trip with the original IDs and a historical race palette cannot change splits, ranks, motion or duration',()=>{
  const base={version:1,adopted:true,mode:'demo',animal:'龙',field:12,train:1,timing:1,total:300};
  const neutral=race(snapshot(base));
  for(const color of COLOR_IDS) {
    const record=snapshot({...base,color});
    const restored=normalizeState(JSON.parse(JSON.stringify({...base,color:'mint',replay:{demo:record}})));
    assert.equal(restored.color,'mint');assert.equal(restored.replay.demo.color,color);
    const replay=race(restored.replay.demo);
    assert.equal(replay.runners[0].coat,color);
    assert.equal(replay.duration,neutral.duration);
    const results=x=>x.ranks.map(r=>[r.id,r.splits,r.ms,position(r,3900),position(r,9200)]);
    assert.deepEqual(results(replay),results(neutral));
  }
});
