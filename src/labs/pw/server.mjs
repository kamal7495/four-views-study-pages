// Serves the stand-in app on :4200 with SPA fallback; /api/* returns 404 (no backend).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('./app/index.html', import.meta.url));
createServer((req, res) => {
  if (req.url.startsWith('/api/')) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'text/html' }); res.end(html);
}).listen(4200, () => console.log('listening on 4200'));
