// Writes .br and .gz next to each compressible file in web/dist, so the server
// can send pre-compressed assets (@fastify/static `preCompressed`) without
// compressing on every request. Run after `vite build`.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const root = path.resolve(__dirname, '../web/dist');
const COMPRESSIBLE = /\.(js|css|html|svg|json|webmanifest|txt|map)$/;
const MIN_BYTES = 1024;

let before = 0;
let after = 0;
for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !COMPRESSIBLE.test(entry.name)) continue;
  const file = path.join(entry.parentPath ?? entry.path, entry.name);
  const data = fs.readFileSync(file);
  if (data.length < MIN_BYTES) continue;
  const br = zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
  fs.writeFileSync(file + '.br', br);
  fs.writeFileSync(file + '.gz', zlib.gzipSync(data, { level: 9 }));
  before += data.length;
  after += br.length;
}
console.log(`compressed web/dist: ${(before / 1024).toFixed(0)} kB -> ${(after / 1024).toFixed(0)} kB (brotli)`);
