// Online backup of the diary database, safe while the app is running.
//
//   node --disable-warning=ExperimentalWarning server/scripts/backup.cjs [target]
//
// Writes a consistent, compacted copy with SQLite's VACUUM INTO. The default
// target is $DATA_DIR/backups/diary-<date>-<time>.db. Refuses to overwrite.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dataDir = process.env.DATA_DIR || path.resolve('data');
const source = path.join(dataDir, 'diary.db');
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const target = path.resolve(process.argv[2] || path.join(dataDir, 'backups', `diary-${stamp}.db`));

if (!fs.existsSync(source)) {
  console.error(`No database at ${source}`);
  process.exit(1);
}
if (fs.existsSync(target)) {
  console.error(`${target} already exists`);
  process.exit(1);
}
fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o750 });
const db = new DatabaseSync(source, { readOnly: true });
db.prepare('VACUUM INTO ?').run(target);
db.close();
console.log(target);
