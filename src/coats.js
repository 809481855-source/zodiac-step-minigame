// Coat stencils for the shipped zodiac PNGs, in original image pixels. Each swatch is
// an actual (or representative) painted color. Widths are OKLab L and ab tolerances.
// Area vertices are only needed when separate materials share the same painted color.
const { ZODIAC, normalizeColor } = require('./core');
const eyes = require('./eyes');
const FAMILIES = ['sakura','mint','mist','taro'];
const LABELS = ['樱粉','薄荷','雾蓝','星芋'];
const main=(sources,l,c,gain=1,area)=>({sources,l,c,gain,area});
const accent=(sources,l,c,gain,area,tones)=>({...main(sources,l,c,gain,area),tones});
const shape=(...points)=>points;
// A region can have one or several islands (e.g. the spots on the snake's coil).
const islands=(...areas)=>areas;
const wool=(area)=>main(['fcf9f9','f4eff0'],.105,.031,1,area);
const profiles = [
  // Rat: gray fur, not the pink tail, ears, blush or muzzle.
  ['b6aab5',['d8a5b6','a0bca8','a1b4cf','b9a6ce'],[main(['c5c0c7','b4afb7'],.16,.039)],[[231,62,'c1bcc5'],[257,64,'c8c2c9']]],
  // Ox: hide and darker hooves; blanket, red headband, bell and horns are separate.
  ['d99554',['d296ab','85af8d','8aa9c9','ad96c2'],[
    main(['ec8a3f','eb9655'],.20,.065,1,shape(29,120,47,110,77,187,155,190,169,144,173,132,169,113,192,91,242,94,293,90,332,105,330,277,31,277)),
    accent(['af653d','a76543'],.15,.040,.55,shape(0,221,249,221,248,278,0,278),['a37386','718b71','6d829e','86769e'])],[[223,106,'e8904d'],[274,98,'ec893c']]],
  // Tiger: orange fur only; dark stripes, cream ears and muzzle stay painted.
  ['f78f24',['dd9aa8','87b698','8aafd5','b299cb'],[main(['fc9b29','ee8920'],.19,.070)],[[227,63,'fda029'],[272,59,'fd9a21']]],
  // Rabbit: almost-white outer fur, with an explicit boundary around the mouth and eyes.
  ['f4e9eb',['f1d9e4','dcece2','dce8f2','eae0f0'],[wool(shape(0,0,266,0,273,105,248,137,221,131,193,143,177,167,168,195,178,219,203,239,235,247,280,251,280,292,0,292))],[[221,108,'fbf7f6'],[251,108,'f8f5f5']]],
  // Dragon: red scales, orange mane, golden markings and ventral plates; keep horns,
  // whisker, face and tail flame. The plates and painted bands have different L.
  ['dc5538',['cb829d','73a98a','789ac4','a481bf'],[
    main(['e7492e','e84d33','cc452c'],.21,.069),
    accent(['fa962c','ec8c2e'],.17,.059,.94,shape(90,86,220,87,219,155,242,223,226,296,52,296,49,174),['e9adbc','a9c8a0','a4c0db','c0a8d8']),
    accent(['fdd118','fbc431','fce459','ce8e08'],.19,.057,.78,shape(76,141,152,141,169,173,211,193,271,207,273,234,250,267,215,281,176,271,69,240),['efd0b0','d2d7a2','cbd5b7','e0c7bb'])],[[262,90,'e84b32'],[307,86,'ea5333']]],
  // Snake: leaf-green skin and paler markings, leave warm belly, face and tongue alone.
  ['91b941',['c9899f','8cb995','82a7c9','a98ac5'],[
    main(['8cbd33','81ad29'],.17,.060),
    accent(['e6e772','bcd350','dbe86a','f0ec84','f6ec83'],.19,.052,.87,islands(
      shape(79,0,265,0,270,42,205,67,174,100,172,140,148,164,108,150,76,111),
      shape(17,138,31,120,51,114,65,123,52,158,32,165,26,156),
      shape(62,104,94,98,97,117,87,125,63,130),
      shape(61,151,86,155,107,151,114,172,103,179,64,181),
      shape(24,171,66,165,69,190,51,194,35,188),
      shape(105,165,146,165,150,184,125,197,102,193)),['e8bec3','c4d5a1','bacbd8','cebae0'])],[[206,38,'8ec235'],[246,40,'88b733']]],
  // Horse: tan body and darker mane/tail. The saddle and cream muzzle are unchanged.
  ['c88c55',['ce91a4','8caf92','8aa6c1','ab93c0'],[
    main(['e79f5e','de975a'],.17,.053),
    accent(['845031','925738'],.15,.047,.84,shape(0,0,327,0,329,60,238,72,197,64,178,108,115,132,81,218,0,222),['9a626d','637d67','616f87','7b658a'])],[[249,66,'eba05a'],[300,57,'865134']]],
  // Goat: wool/forelock, not horns, cream toes, face or beard.
  ['eee6db',['f0dce5','d9eadc','dce7f1','e9deef'],[wool(shape(0,0,325,0,325,105,306,121,249,117,220,121,198,138,190,156,195,180,222,194,241,205,238,224,165,239,20,231,0,211))],[[233,64,'fbfafa'],[276,64,'f5f5f6']]],
  // Monkey: rich brown fur; peach ears, mask and feet are intentionally not targeted.
  ['bd8053',['b77c87','7f9d77','8096b0','a081ab'],[main(['bf7643','af693b'],.135,.043)],[[215,72,'ffe1bc'],[261,62,'ffe1c1']]],
  // Rooster: warm feathers and golden tail, not comb, wattle and beak.
  ['e4b857',['f1dce1','dbe8de','dce6f1','e9dff0'],[
    main(['fff7ec','f4e8da'],.16,.034,.94),
    accent(['f9d507','e8bb06'],.19,.062,.95,shape(0,57,92,55,132,82,132,106,111,120,84,157,76,213,35,238,0,233),['d992a5','90b18e','88a8cb','ab91c7'])],[[237,80,'fdf7ed'],[257,73,'fbf7f1']]],
  // Dog: gold fur, not the white blaze, red collar, gold tag or ear lining.
  ['eba441',['dda1ae','91ba96','91b2d3','b39bcd'],[main(['f7b044','eca23a'],.18,.056)],[[233,58,'f7af3f'],[271,54,'fcb340']]],
  // Pig: pale skin; explicitly keep rosy snout and cheek. Ears remain a shade deeper.
  ['efabbb',['e2acc1','a3c6ad','a5bfda','c4acd8'],[
    main(['fdced7','f9c7ce','ffdbe1'],.14,.045,1),
    accent(['fdc2c9','ffa7ab','ec8690'],.17,.051,.82,islands(
      shape(110,42,119,23,145,14,179,8,196,24,194,60,185,85,163,93,136,83,111,67),
      shape(230,26,246,7,285,1,324,18,334,40,321,58,307,68,292,53,268,42,238,35),
      shape(100,209,245,209,248,254,100,254)),['dba1b2','98b89f','97b0c9','b59aca'])],[[224,46,'ffc9d0'],[254,43,'fdc6ce']]]
];

const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const p=clamp((x-a)/(b-a));return p*p*(3-2*p);};
const lin = Float64Array.from({length:256},(_,i)=>i<=10 ? i/3294.6 : ((i/255+.055)/1.055)**2.4);
const srgb = x => Math.round(255*(x<=.0031308 ? 12.92*x : 1.055*x**(1/2.4)-.055));
const rgb = s => [0,2,4].map(i=>parseInt(s.slice(i,i+2),16));
const hex = cs => '#'+cs.map(x=>x.toString(16).padStart(2,'0')).join('');
function lab(r,g,b) {
  r=lin[r];g=lin[g];b=lin[b];
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
function toRgb(L,A,B) {
  // Reduce chroma (rather than clip channels) if the target is outside sRGB.
  for(let i=0;i<12;i++,A*=.8,B*=.8) {
    const l=(L+.3963377774*A+.2158037573*B)**3;
    const m=(L-.1055613458*A-.0638541728*B)**3;
    const s=(L-.0894841775*A-1.291485548*B)**3;
    const r=4.0767416621*l-3.3077115913*m+.2309699292*s;
    const g=-1.2684380046*l+2.6097574011*m-.3413193965*s;
    const b=-.0041960863*l-.7034186147*m+1.707614701*s;
    if(Math.min(r,g,b)>=0 && Math.max(r,g,b)<=1)return [srgb(r),srgb(g),srgb(b)];
  }
  const gray=srgb(clamp(L)**3);return [gray,gray,gray];
}
function polygon(points) {
  const xs=points.filter((_,i)=>!(i%2)),ys=points.filter((_,i)=>i%2);
  return {points,l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys)};
}
// Signed distance to the nearest polygon edge: broad material regions
// are annotated as polygons, then feathered by only a few source pixels.
function coverage(p,x,y,feather) {
  if(x<p.l-feather || x>p.r+feather || y<p.t-feather || y>p.b+feather)return 0;
  const pts=p.points;
  let inside=false, dist=feather*feather;
  for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2) {
    const px=pts[j],py=pts[j+1],dx=pts[i]-px,dy=pts[i+1]-py,tx=x-px,ty=y-py;
    if((py>y)!==(pts[i+1]>y) && tx<dx*ty/dy)inside=!inside;
    const u=clamp((tx*dx+ty*dy)/(dx*dx+dy*dy||1));
    dist=Math.min(dist,(tx-u*dx)**2+(ty-u*dy)**2);
  }
  return smooth(-feather,feather,(inside?1:-1)*Math.sqrt(dist));
}
const pigSnout=polygon(shape(235,113,241,98,260,86,283,77,312,78,327,88,334,119,325,137,311,145,294,140,273,148,250,145,237,136));
const compiled=profiles.map(([base,tones,regions,lids],i)=>({
  palette:[{label:'原色',pair:['#'+base,'#664555']},...tones.map((tone,k)=>{
    const [l,a,b]=lab(...rgb(tone));return {label:LABELS[k],pair:['#'+tone,hex(toRgb(l*.81,a,b))]};
  })],
  regions: regions.map(r=>({...r,areas:r.area && (Array.isArray(r.area[0])?r.area:[r.area]).map(polygon),nodes:r.sources.map(s=>lab(...rgb(s))),targets:(r.tones||tones).map(s=>lab(...rgb(s)))})),
  eyes:eyes[i].map(e=>polygon(e[7])), lids, snout:i===11?pigSnout:null
}));
const species = animal => compiled[ZODIAC.indexOf(animal)] || compiled[4];
const colorIndex = id => FAMILIES.indexOf(normalizeColor(id));
const palette = (animal,id) => species(animal).palette[colorIndex(id)+1];
function recolor(r,g,blue,alpha,x,y,p,k) {
  if(alpha<16 || Math.max(r,g,blue)<86)return null; // retain antialiasing and black ink
  const [L,A,B]=lab(r,g,blue), ink=smooth(.29,.52,L)*smooth(15,125,alpha);
  if(!ink)return null;
  let winning=0, next=null;
  for(const zone of p.regions) {
    let weight=0;
    for(const [l,a,b] of zone.nodes) {
      const d=((L-l)/zone.l)**2+((A-a)**2+(B-b)**2)/(zone.c*zone.c);
      weight=Math.max(weight,1-smooth(.27,1,d));
    }
    if(!weight)continue;
    if(zone.areas) {
      let area=0;
      for(const island of zone.areas) area=Math.max(area,coverage(island,x,y,3.5));
      weight*=area;
    }
    if(weight<=winning)continue;
    winning=weight;next=zone;
  }
  if(!next)return null;
  // Eye-white/highlight geometry is independent of the material rules (important
  // for nearly white wool). Feather outside the sclera; never change its interior.
  let eye=0;
  for(const pEye of p.eyes) eye=Math.max(eye,coverage(pEye,x,y,2.4));
  const [l,a,b]=next.nodes[0], [tl,ta,tb]=next.targets[k];
  const highlight=1-.37*smooth(.979,.999,L);
  // Keep the rosy pig muzzle. The adjacent blush falls off gradually into its coat.
  const blush=p.snout ? 1-Math.max(smooth(.03,.5,coverage(p.snout,x,y,3)),.30*(1-smooth(.15,1,((x-251)/40)**2+((y-148)/34)**2))) : 1;
  const mix=ink*next.gain*winning*highlight*blush*(1-smooth(0,.48,eye));
  if(mix<.006)return null;
  const toneL=L+mix*(tl-l), toneA=A+mix*(ta-a), toneB=B+mix*(tb-b);
  const c2=toneA*toneA+toneB*toneB, cap=.139;
  const scale=c2>cap*cap ? cap/Math.sqrt(c2) : 1;
  return toRgb(Math.min(.997,Math.max(.12,toneL)),toneA*scale,toneB*scale);
}
function tintPixels(data,w,h,animal,color) {
  const k=colorIndex(color);
  if(k<0)return data; // originals are never round-tripped through the color space
  const p=species(animal);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4) {
    const next=recolor(data[i],data[i+1],data[i+2],data[i+3],x+.5,y+.5,p,k);
    if(next) {data[i]=next[0];data[i+1]=next[1];data[i+2]=next[2];}
  }
  return data;
}
const lidCache=new Map();
function eyelids(animal,id) {
  const k=colorIndex(id), key=animal+':'+k;
  if(!lidCache.has(key)) {
    const p=species(animal);
    lidCache.set(key,p.lids.map(([x,y,s])=>{
      const original=rgb(s), c=k<0?original:recolor(...original,255,x+.5,y+.5,p,k)||original;
      const [l,a,b]=lab(...c);
      return [hex(toRgb(Math.min(.992,l+.018),a*.94,b*.94)),hex(toRgb(l-.045,a,b))];
    }));
  }
  return lidCache.get(key);
}
module.exports={palette,tintPixels,eyelids};