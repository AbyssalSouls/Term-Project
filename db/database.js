const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, 'app.db'));

// SQLite disables foreign keys by default; enable them on every connection
db.pragma('foreign_keys = ON');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
db.exec(schema);

// Clear the old automatic bio once when an existing database is opened.
db.transaction(() => {
  if (db.pragma('user_version', { simple: true }) === 0) {
    db.prepare("UPDATE users SET bio = '' WHERE bio = ?")
      .run('PC builder and hardware enthusiast.');
    db.pragma('user_version = 1');
  }
}).immediate();

module.exports = db;
