// Takes the files that tools/bake-light.js sends from the browser on this computer, and puts them where they belong. Ends after the last one.
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';

const PLACES = { 'bounce.light': 'public/world/bounce.light', 'bounce.json': 'src/world/bounce.json' };
const left = new Set(Object.keys(PLACES));
const server = createServer((request, response) => {
  const name = request.url.slice(1), chunks = [];
  request.on('data', (chunk) => chunks.push(chunk)).on('end', () => {
    response.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:5180').setHeader('Vary', 'Origin');
    if (request.headers.origin === 'http://localhost:5180') response.setHeader('Access-Control-Allow-Origin', request.headers.origin);
    if (request.method === 'POST' && name === 'report.txt') { console.log(String(Buffer.concat(chunks))); response.end('ok'); return; }
    if (request.method !== 'POST' || !(name in PLACES)) { response.writeHead(404).end(); return; }
    writeFileSync(PLACES[name], Buffer.concat(chunks));
    console.log(PLACES[name], Buffer.concat(chunks).length);
    response.end('ok', () => { left.delete(name); if (!left.size) server.close(() => process.exit()); });
  });
}).listen(5199, '127.0.0.1');
