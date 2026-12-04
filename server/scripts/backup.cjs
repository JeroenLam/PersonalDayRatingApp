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

// `docker compose exec` runs as root: back up as the owner of the data, so the
// app can still write everything in DATA_DIR afterwards.
if (process.getuid && process.getuid() === 0) {
  const owner = fs.statSync(dataDir);
  if (owner.uid !== 0) {
    const { status } = require('node:child_process').spawnSync(
      'setpriv',
      [`--reuid=${owner.uid}`, `--regid=${owner.gid}`, '--clear-groups', '--', process.execPath, ...process.execArgv, __filename, ...process.argv.slice(2)],
      { stdio: 'inherit' },
    );
    process.exit(status ?? 1);
  }
}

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
