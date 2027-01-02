'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');

const source = 'lib/explorer/schedule.js';
const digest = 'd0f0c7ced3f7247ae34e7cae625d9f22b3fa86a5df7ac497cd3d23cbf3dc89ba';

function sandbox(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-'));
  t.after(() => fs.rmSync(cwd, {recursive: true, force: true}));
  for (const dir of ['scripts', 'lib', 'web', 'economy', 'history/eia/backfill.json', 'history/eia/source.json']) {
    fs.cpSync(path.resolve(__dirname, '..', dir), path.join(cwd, dir), {recursive: true});
  }
  return cwd;
}

function preview(cwd) {
  const run = spawnSync(process.execPath, ['scripts/build.js', '--schedule-preview'], {cwd});
  if (run.error) throw run.error;
  assert.equal(run.signal, null);
  return run;
}

test('schedule preview writes one standalone document to stdout with the reviewed S1 bytes', t => {
  const cwd = sandbox(t);
  const run = preview(cwd);
  assert.equal(run.status, 0, run.stderr.toString());
  const html = new TextDecoder('utf-8', {fatal: true}).decode(run.stdout);
  assert.match(html, /^<!doctype html>[\s\S]*<\/html>\s*$/i);
  assert.equal(fs.existsSync(path.join(cwd, 'dist')), false, 'preview wrote dist');
  assert.equal(html.match(/<!doctype/gi)?.length, 1);
  assert.doesNotMatch(html, /<(?:script|img|iframe)\b[^>]*\bsrc=|<link\b|@import\b/i);
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 2);
  assert.ok(scripts[0][0].startsWith('<script id="s1">'));
  const bytes = fs.readFileSync(path.join(cwd, source));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), digest);
  const embedded = scripts[0][1].match(/^\/\/ BEGIN S1\n([\s\S]*?)^\/\/ END S1$/m);
  assert.ok(embedded, 'S1 source markers');
  assert.deepEqual(Buffer.from(embedded[1]), bytes);
});

test('preview starts with a generic live region outside the replaceable results', t => {
  const run = preview(sandbox(t));
  assert.equal(run.status, 0, run.stderr.toString());
  const [markup] = run.stdout.toString().split(/<script\b/i);
  assert.match(markup, /<div id="results">\s*<\/div>/);
  const regions = markup.match(/<[^>]+\sid="status"[^>]*>/g) || [];
  assert.equal(regions.length, 1);
  const [status] = regions;
  assert.doesNotMatch(status, /\srole\s*=/i);
  assert.match(status, /^<div\s/);
  assert.match(status, /\saria-live="polite"/);
  assert.match(status, /\saria-atomic="true"/);
});

test('preview refuses even comment-only S1 drift before emitting anything', t => {
  const cwd = sandbox(t);
  fs.appendFileSync(path.join(cwd, source), '// drift\n');
  const run = preview(cwd);
  assert.notEqual(run.status, 0, 'preview accepted changed S1 bytes');
  assert.equal(run.stdout.length, 0);
  assert.equal(fs.existsSync(path.join(cwd, 'dist')), false);
});
