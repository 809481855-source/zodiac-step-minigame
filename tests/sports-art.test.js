const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { SPORTS } = require('../src/core');
const { SPORTS_ART, installSportsArt } = require('../src/sports-art');
const { build } = require('../tools/build-offline');

test('all sports have local PNGs embedded in the offline build', () => {
  assert.deepEqual(Object.keys(SPORTS_ART), SPORTS);
  const html = build();
  for (const id of Object.values(SPORTS_ART)) {
    const bytes = fs.readFileSync(path.join(__dirname, '../assets/sports', id + '.png'));
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.ok(html.includes(bytes.toString('base64')));
  }
  assert.ok(html.includes('OpenMoji'));
});

test('native paths and list drawing degrade safely until images load', () => {
  const calls = [], images = [];
  const context = { fillText(...args) { calls.push(['text', ...args]); }, drawImage(...args) { calls.push(['image', ...args]); } };
  installSportsArt({ getContext:() => context }, () => { const image = {}; images.push(image); return image; });
  assert.equal(images.length, 18);
  assert.equal(images[0].src, 'assets/sports/1F3C0.png');
  context.fillText('篮球', 38, 97);
  assert.deepEqual(calls.pop(), ['text', '篮球', 38, 97]);
  images[0].onload();
  context.fillText('篮球', 38, 97);
  assert.equal(calls[0][0], 'image');
  assert.deepEqual(calls[1], ['text', '篮球', 87, 97]);
  calls.length = 0;
  context.fillText('篮球', 36, 97);
  assert.deepEqual(calls, [['text', '篮球', 36, 97]]);
});
