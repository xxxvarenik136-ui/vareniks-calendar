const http = require('http'), fs = require('fs'), path = require('path');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
http.createServer((req, res) => {
  const p = path.join(__dirname, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'index.html' : req.url.split('?')[0]);
  fs.readFile(p, (e, d) => e ? (res.writeHead(404), res.end()) :
    (res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }), res.end(d)));
}).listen(8931, () => console.log('serving on 8931'));
