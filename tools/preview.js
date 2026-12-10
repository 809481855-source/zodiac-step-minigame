// 本地预览线上版：node tools/preview.js
// 只服务工作区内的静态文件，避免把仓库里的其它内容暴露出去。
const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { buildSite } = require('./build-offline');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.ttf': 'font/ttf' };
const site = buildSite();
const port = Number(process.env.PREVIEW_PORT || 8765);
createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (req.method !== 'GET') { res.writeHead(405).end(); return; }
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'Content-Type': types['.html'], 'Cache-Control': 'no-store' }).end(site.html);
    return;
  }
  if (url === '/web/game.js') {
    res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store' }).end(site.script);
    return;
  }
  const file = path.join(root, path.normalize(url).replace(/^[\\/]+/, ''));
  const type = types[path.extname(file)];
  if (!type || !file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(fs.readFileSync(file));
}).listen(port, '127.0.0.1', () => console.log(`Site preview: http://127.0.0.1:${port}/`));
