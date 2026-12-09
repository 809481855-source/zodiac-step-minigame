const fs = require('node:fs');
const path = require('node:path');
const { SPORTS_ART } = require('../src/sports-art');
const root = path.resolve(__dirname, '..', 'assets', 'sports');
const base = 'https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@17.0.0';

async function main() {
  fs.mkdirSync(root, { recursive:true });
  for (const id of Object.values(SPORTS_ART)) {
    const response = await fetch(`${base}/color/72x72/${id}.png`);
    if (!response.ok) throw Error(`${id}: HTTP ${response.status}`);
    const data = Buffer.from(await response.arrayBuffer());
    if (!data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) throw Error(`${id}: invalid PNG`);
    fs.writeFileSync(path.join(root, id + '.png'), data);
  }
  const license = await fetch(`${base}/LICENSE.txt`);
  if (!license.ok) throw Error(`license: HTTP ${license.status}`);
  fs.writeFileSync(path.join(root, 'LICENSE.txt'), await license.text());
}
main().catch(error => { console.error(error); process.exitCode = 1; });
