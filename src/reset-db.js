// Deletes the SQLite database so the next start re-creates it with fresh seed data.
const fs = require('fs');
const config = require('./config');
for (const f of [config.dbFile, `${config.dbFile}-wal`, `${config.dbFile}-shm`]) fs.rmSync(f, { force: true });
console.log('Database removed. Start the server to re-seed.');
