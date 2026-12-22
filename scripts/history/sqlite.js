'use strict';
const fs = require('node:fs');
const {ordered} = require('./ledger');
const {source} = require('./eia');

// Offline derivative only. Refuse to overwrite an existing database.
module.exports = function exportSQLite(records, filename) {
  const {DatabaseSync} = require('node:sqlite');
  const validated = ordered(records);
  fs.closeSync(fs.openSync(filename, 'wx'));
  const db = new DatabaseSync(filename);
  try {
    db.exec(`
      BEGIN;
      CREATE TABLE metadata (source_json TEXT NOT NULL);
      CREATE TABLE checks (
        event_id TEXT PRIMARY KEY, captured_at TEXT NOT NULL, adapter TEXT NOT NULL,
        status TEXT NOT NULL, reason TEXT, published_on TEXT, next_release_on TEXT,
        source_url TEXT NOT NULL, calendar_url TEXT, sha256 TEXT
      );
      CREATE TABLE prices (
        event_id TEXT REFERENCES checks, period TEXT NOT NULL, state TEXT NOT NULL,
        cents_per_kwh REAL NOT NULL, quality TEXT NOT NULL,
        PRIMARY KEY (event_id, period, state)
      );
      CREATE INDEX by_period ON prices(period, state);
    `);
    db.prepare('INSERT INTO metadata VALUES (?)').run(JSON.stringify(source));
    const check = db.prepare('INSERT INTO checks VALUES (?,?,?,?,?,?,?,?,?,?)');
    const price = db.prepare('INSERT INTO prices VALUES (?,?,?,?,?)');
    for (const r of validated) {
      check.run(r.id,r.capturedAt,r.adapter,r.status,r.reason??null,r.publishedOn??null,
        r.nextReleaseOn??null,r.url,r.calendar??null,r.sha256??null);
      for (const v of r.values ?? []) {
        for (const state of ['NV','TX']) price.run(r.id,v.period,state,v[state.toLowerCase()],v.quality);
      }
    }
    db.exec('COMMIT');
  } finally {
    db.close();
  }
};
