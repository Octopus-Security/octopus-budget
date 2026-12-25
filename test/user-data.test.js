'use strict';
/**
 * Export and delete my data, against the REAL app started as a process, with a stand-in auth.
 * What matters: nothing without a ticket; one person's delete never touches another's rows.
 * Run: node --test test/user-data.test.js
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SLUG = 'budget';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'user-data-'));
// Budget writes beside its code (data/), so the names are ones nobody has, and are removed after.
const TAG = `${process.pid}-${Date.now()}`;
const SAM = `test-sam-${TAG}`, ALEX = `test-alex-${TAG}`;
const getDatabase = require('../database');
async function seed() {
  for (const u of [SAM, ALEX]) {
    const db = getDatabase(u);
    await db.sequelize.sync();
    await db.Account.create({ name: `${u} account`, balance: 5 });
    await db.sequelize.close();
  }
}
const tickets = new Map();
let auth, app, base, log = '';
const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));

before(async () => {
  await seed();
  auth = http.createServer((req, res) => {
    let b = ''; req.on('data', d => { b += d; }); req.on('end', () => {
      if (req.url !== '/api/auth/data-ticket/redeem') return res.writeHead(401, { 'Content-Type': 'application/json' }).end('{}');
      const { ticket, app: slug } = JSON.parse(b);
      const who = slug === SLUG && tickets.get(ticket);
      tickets.delete(ticket);
      return res.writeHead(who ? 200 : 403, { 'Content-Type': 'application/json' }).end(JSON.stringify(who ? { success: true, ...who } : {}));
    });
  });
  const authPort = await listen(auth);
  const free = http.createServer(); const port = await listen(free); await new Promise(r => free.close(r));
  app = spawn(process.execPath, ['index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), AUTH_SERVICE_URL: `http://127.0.0.1:${authPort}`, NODE_ENV: 'test' } });
  for (const s of [app.stdout, app.stderr]) s.on('data', d => { log += d; });
  base = `http://127.0.0.1:${port}`;
  for (let i = 0; ; i++) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* not up yet */ }
    if (i > 150) throw new Error(`the app did not start:\n${log.slice(-1500)}`);
    await new Promise(r => setTimeout(r, 100));
  }
});
after(async () => { if (app) { app.kill(); await new Promise(r => app.once('exit', r)); } auth?.close(); fs.rmSync(tmp, { recursive: true, force: true });
  for (const u of [SAM, ALEX]) await getDatabase.remove(u);
});

let n = 0;
async function ask(username, action) {
  const ticket = (++n).toString(16).padStart(64, '0');
  if (username) tickets.set(ticket, { username, userId: 1, action });
  const r = await fetch(`${base}/api/user-data`, { method: 'POST', headers: { 'X-Data-Ticket': ticket } });
  return { status: r.status, body: await r.json() };
}
const count = (d, k) => (d[k] || []).length;

test('without a ticket auth knows, nothing is read or deleted', async () => {
  const none = await fetch(`${base}/api/user-data`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: SAM, action: 'delete' }) });
  assert.equal(none.status, 401);
  assert.equal((await ask(null)).status, 403);
});

test('export holds my rows, and asking about nobody makes no file', async () => {
  const { status, body } = await ask(SAM, 'export');
  assert.equal(status, 200, log.slice(-800));
  assert.deepEqual(body.data.Accounts.map(a => a.name), [`${SAM} account`]);
  assert.deepEqual((await ask(`nobody-${TAG}`, 'export')).body.data, {});
  assert.equal(fs.existsSync(getDatabase.storageOf(`nobody-${TAG}`)), false);
});

test('delete removes my file and only mine, and the app works for me afterwards', async () => {
  assert.deepEqual((await ask(SAM, 'delete')).body.deleted, { database: 1 });
  for (const s of ['', '-wal', '-shm']) assert.equal(fs.existsSync(getDatabase.storageOf(SAM) + s), false, s);
  assert.equal(count((await ask(ALEX, 'export')).body.data, 'Accounts'), 1);
  assert.deepEqual((await ask(SAM, 'delete')).body.deleted, { database: 0 }, 'again is fine');
});
