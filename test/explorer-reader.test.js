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

function buildSite(cwd) {
  const run = spawnSync(process.execPath, ['scripts/build.js'], {cwd});
  if (run.error) throw run.error;
  assert.equal(run.signal, null);
  return run;
}

test('Market data links to the schedule between Services and the catalog', t => {
  const cwd = sandbox(t);
  const run = buildSite(cwd);
  assert.equal(run.status, 0, run.stderr.toString());
  const index = fs.readFileSync(path.join(cwd, 'dist/index.html'), 'utf8');
  const services = index.indexOf('id="service-title"');
  const catalog = index.indexOf('Reference catalog', services);
  assert.ok(services >= 0 && catalog > services, 'market section boundaries');
  assert.ok(/<a\b[^>]*\shref="schedule\.html"/.test(index.slice(services, catalog)), 'missing schedule link');
});

test('site schedule adds only a header link back to Market data', t => {
  const cwd = sandbox(t);
  const standalone = preview(cwd);
  assert.equal(standalone.status, 0, standalone.stderr.toString());
  assert.equal(createHash('sha256').update(standalone.stdout).digest('hex'),
    'ec071ebb3535a8be56ebb9e26ee6cf3d15034a87025013781ac943267a5b7aa6');
  const run = buildSite(cwd);
  assert.equal(run.status, 0, run.stderr.toString());
  const file = path.join(cwd, 'dist/schedule.html');
  assert.ok(fs.existsSync(file), 'missing site schedule');
  const link = '<a href="index.html#market">← Market data</a>';
  const expected = standalone.stdout.toString().replace('<span class="edition">', link + '$&');
  assert.ok(fs.readFileSync(file).equals(Buffer.from(expected)), 'site schedule must match preview plus backlink');
});

test('default build rejects S1 drift before writing dist', t => {
  const cwd = sandbox(t);
  fs.appendFileSync(path.join(cwd, source), '// drift\n');
  const run = buildSite(cwd);
  assert.notEqual(run.status, 0, 'default build accepted changed S1 bytes');
  assert.match(run.stderr.toString(), /Schedule source changed/);
  assert.equal(fs.existsSync(path.join(cwd, 'dist')), false);
});

test('U1: default build embeds the mix model and links both ways with Market data', t => {
  const cwd = sandbox(t);
  const run = buildSite(cwd);
  assert.equal(run.status, 0, run.stderr.toString());
  const page = fs.readFileSync(path.join(cwd, 'dist/mix.html'));
  const model = fs.readFileSync(path.join(cwd, 'lib/explorer/mix.js'));
  assert.ok(model.length && page.includes(model), 'missing exact mix model bytes');
  const index = fs.readFileSync(path.join(cwd, 'dist/index.html'), 'utf8');
  assert.ok(/<a\b[^>]*\shref=["']mix\.html["']/i.test(index), 'missing mix link');
  assert.ok(/<a\b[^>]*\shref=["']index\.html#market["']/i.test(page), 'missing Market data link');
});
