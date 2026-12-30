// A stand-in house for trying the screens on a computer: the real screens from docs/, talking to
// backend/Code.gs running on stand-ins for Google's services. Run: node tests/serve.js   then open http://localhost:8790/
// The passphrase in this stand-in house is "open sesame". Nothing here touches the real Sheet.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { load } = require('./mock-google');

const DOCS = path.join(__dirname, '..', 'docs');
const FONTS = process.env.BCH_FONTS || '';   // optional folder of @fontsource packages, for computers with no internet
const options = { props: { PASSPHRASE: 'open sesame', OPENAI_API_KEY: 'test' } };
const app = load(options);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

let slow = 0, trips = [];     // how long each trip takes, and which were made, for checks
http.createServer((req, res) => {   // the back end
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/__state') return res.end(JSON.stringify({ feedback: app.sheets.Feedback.rows, notes: app.sheets['Voice notes'].rows, members: app.sheets.Members.rows, schedule: app.sheets.Schedule.rows, tasks: app.sheets.Tasks.rows }));
  if (req.url.startsWith('/__at?iso=')) { app.at(decodeURIComponent(req.url.slice(10))); return res.end('{}'); }   // the stand-in house's clock, for checks
  if (req.url.startsWith('/__slow?ms=')) { slow = Number(req.url.slice(11)); const was = trips; trips = []; return res.end(JSON.stringify(was)); }
  if (req.url.startsWith('/__seen?text=')) { options.seen = decodeURIComponent(req.url.slice(13)); return res.end('{}'); }      // what the stand-in reads in the next picture
  if (req.url.startsWith('/__setting?')) { const q = new URLSearchParams(req.url.slice(11)); app.sheets.Settings.rows.push([q.get('key'), q.get('value')]); return res.end('{}'); }
  if (req.url === '/__rooms') {   // sample floors and rooms in the stand-in Rooms tab, for checks
    [['Top floor', 'Piso de arriba'], ["Girls' room", 'Cuarto de las niñas'], ['Main floor', 'Planta principal'], ['Kitchen', 'Cocina'], ['Dining room', 'Comedor'], ['Basement', 'Sótano']]
      .forEach((r, i) => app.sheets.Rooms.rows.push(['R' + i, r[0], r[1], i + 1, i < 2 ? 'Top floor' : i < 5 ? 'Main floor' : 'Basement']));
    return res.end('{}');
  }
  if (req.method === 'GET') return res.end(JSON.stringify(app.get()));
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => { const out = JSON.stringify(app.raw(body)); trips.push(JSON.parse(body).action); setTimeout(() => res.end(out), slow); });
}).listen(8791);

http.createServer((req, res) => {   // the screens
  let file = req.url.split('?')[0];
  if (file === '/') file = '/index.html';
  if (file.startsWith('/fontfiles/') && FONTS) {
    const f = path.join(FONTS, path.normalize(file.slice(11)).replace(/^(\.\.[\/\\])+/, ''));
    return fs.existsSync(f) ? (res.setHeader('Content-Type', 'font/woff2'), res.end(fs.readFileSync(f))) : (res.statusCode = 404, res.end());
  }
  if (file === '/fonts.css') {
    const face = (fam, pkg, ws) => ws.map((w) => `@font-face{font-family:'${fam}';font-weight:${w};src:url('/fontfiles/${pkg}/files/${pkg}-latin-${w}-normal.woff2') format('woff2')}`).join('\n');
    res.setHeader('Content-Type', 'text/css');
    return res.end(face('Lora', 'lora', [500, 600, 700]) + '\n' + face('Nunito', 'nunito', [400, 600, 700, 800]) + '\n' + face('Fredoka', 'fredoka', [500, 600, 700]) +
      "\n@font-face{font-family:'Lora';font-style:italic;font-weight:500;src:url('/fontfiles/lora/files/lora-latin-500-italic.woff2') format('woff2')}");
  }
  const full = path.join(DOCS, path.normalize(file).replace(/^(\.\.[\/\\])+/, ''));
  if (!full.startsWith(DOCS) || !fs.existsSync(full)) { res.statusCode = 404; return res.end('not found'); }
  if (path.extname(full) === '.png') { res.setHeader('Content-Type', 'image/png'); return res.end(fs.readFileSync(full)); }   // pictures are sent as they are
  let text = fs.readFileSync(full, 'utf8');
  if (file === '/config.js') text = text.replace(/backendUrl: "[^"]*"/, 'backendUrl: "http://localhost:8791/"');
  if (file === '/index.html') {
    text = text.replace("connect-src https://script.google.com https://script.googleusercontent.com", "connect-src http://localhost:8791");
    if (FONTS) text = text.replace(/<link rel="preconnect"[^>]*>\n/, '').replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, '<link rel="stylesheet" href="fonts.css">').replace("style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com", "style-src 'self'; font-src 'self'");
  }
  res.setHeader('Content-Type', TYPES[path.extname(full)] || 'text/plain');
  res.end(text);
}).listen(8790, () => console.log('screens on http://localhost:8790/  (passphrase: open sesame)'));
