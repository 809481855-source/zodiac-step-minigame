const SPORTS_ART = {
  '篮球':'1F3C0', '羽毛球':'1F3F8', '足球':'26BD', '乒乓球':'1F3D3',
  '游泳':'1F3CA', '跑步':'1F3C3', '快走':'1F6B6', '骑行':'1F6B4',
  '跳绳':'1FAE7', '瑜伽':'1F9D8', '健身操':'1F938', '力量训练':'1F3CB',
  '爬山':'1F9D7', '网球':'1F3BE', '排球':'1F3D0', '舞蹈':'1F483',
  '滑冰':'26F8', '徒步':'1F97E'
};

function installSportsArt(canvas, makeImage, embedded) {
  const images = {};
  Object.keys(SPORTS_ART).forEach(sport => {
    const image = makeImage();
    const entry = images[sport] = { image, ready:false };
    image.onload = () => { entry.ready = true; };
    image.src = embedded ? embedded[SPORTS_ART[sport]] : 'assets/sports/' + SPORTS_ART[sport] + '.png';
  });
  const context = canvas.getContext('2d');
  const original = context.fillText;
  context.fillText = function(value, x, y, ...rest) {
    const entry = images[value];
    if (entry && x === 38 && entry.ready) {
      this.drawImage(entry.image, x, y - 19, 38, 38);
      return original.call(this, value, x + 49, y, ...rest);
    }
    return original.call(this, value, x, y, ...rest);
  };
}

module.exports = { SPORTS_ART, installSportsArt };
