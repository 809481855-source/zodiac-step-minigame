const { createServer } = require('node:http');
const { build } = require('./build-offline');
const html = build();
const port = Number(process.env.PREVIEW_PORT || 8765);
createServer((req, res) => {
  if (req.method !== 'GET' || req.url !== '/') { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(html);
}).listen(port, '127.0.0.1', () => console.log(`Demo-only preview: http://127.0.0.1:${port}/`));
