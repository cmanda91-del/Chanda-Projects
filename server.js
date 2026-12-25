const http = require('http'), fs = require('fs'), path = require('path');
const type = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', webmanifest: 'application/manifest+json', png: 'image/png' };
const files = Object.fromEntries(fs.readdirSync(path.join(__dirname, 'public')).map(f => ['/' + f, fs.readFileSync(path.join(__dirname, 'public', f))]));
files['/'] = files['/index.html'];
const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://fonts.googleapis.com https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
http.createServer((q, r) => {
  const p = q.url.split('?')[0], b = Object.hasOwn(files, p) ? files[p] : null;
  if (!b) { r.writeHead(404, { 'content-type': 'text/plain' }); return r.end('Not found') }
  r.writeHead(200, { 'content-type': type[p === '/' ? 'html' : p.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache', 'content-security-policy': csp, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
  r.end(q.method === 'HEAD' ? undefined : b);
}).listen(process.env.PORT || 3000);
