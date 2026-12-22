'use strict';
const { test, after, before } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const getDatabase = require('../database');
const { register } = require('../lib/cards-routes');
const { asset } = require('../build');

const USER = `cardsroutes_${process.pid}`;
const file = path.join(__dirname, '..', 'data', `${USER}_database.sqlite`);
fs.mkdirSync(path.dirname(file), { recursive: true });

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '..', 'views'));
app.locals.asset = asset;
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => { req.user = { username: USER }; next(); });
const pass = (req, res, next) => next();
register(app, { requireLogin: pass, authenticateJWT: pass, getDatabase });

let server, base;
const post = (p, body) => fetch(base + p, { method: 'POST', redirect: 'manual',
  headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });

before(async () => {
  await getDatabase(USER).sequelize.sync();
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.close();
  for (const s of ['', '-wal', '-shm']) fs.rmSync(file + s, { force: true });
});

test('/cards renders empty, then lists cards highest APR first with a summary', async () => {
  let r = await fetch(base + '/cards');
  assert.strictEqual(r.status, 200);
  assert.match(await r.text(), /No cards yet/);

  const t = require('../lib/cards').todayET().split('-').map(Number);
  const future = new Date(Date.UTC(t[0], t[1] - 1, t[2] + 30)).toISOString().slice(0, 10);
  r = await post('/cards', { name: 'Low card', issuer: 'Bank A', network: 'Visa', last4: '1111', balance: '100', credit_limit: '1000', interest_rate: '15.5', due_day: '31', statement_day: '5' });
  assert.strictEqual(r.status, 302);
  r = await post('/cards', { name: 'High card', network: 'Amex', last4: '2222', balance: '500', credit_limit: '1000', interest_rate: '28.99', promo_apr: '0', promo_ends: future, annual_fee: '95', annual_fee_month: '1' });
  assert.strictEqual(r.status, 302);

  const html = await (await fetch(base + '/cards')).text();
  assert.ok(html.indexOf('<h3>High card') < html.indexOf('<h3>Low card'), 'highest APR first');
  assert.match(html, /•••• 2222/);
  assert.match(html, /Purchase APR/);
  assert.match(html, /ends in 30 days/);
  assert.match(html, /Utilization/);
  assert.match(html, /Only the last 4 digits are kept/);
  assert.doesNotMatch(html, /<table/);

  const j = await (await fetch(base + '/api/cards')).json();
  assert.strictEqual(j.cards.length, 2);
  assert.strictEqual(j.summary.totalBalance, 600);
  assert.strictEqual(j.summary.highestApr.name, 'High card');
});

test('a card is a Debt row, so the debt planner and dashboard still see it', async () => {
  const { Debt } = getDatabase(USER);
  const d = await Debt.findOne({ where: { name: 'Low card' } });
  assert.strictEqual(d.kind, 'card');
  assert.strictEqual(d.balance, 100);
  assert.strictEqual(d.amount, 100);
});

test('a full card number is refused in every text field and nothing is saved', async () => {
  const { Debt } = getDatabase(USER);
  for (const field of ['name', 'notes', 'rewards', 'issuer']) {
    for (const num of ['4111111111111111', '4111 1111 1111 1111', '4111-1111-1111-1111']) {
      const body = { name: 'Sneaky', [field]: field === 'name' ? `Visa ${num}` : num };
      const r = await post('/cards', body);
      assert.strictEqual(r.status, 400, `${field} ${num}`);
      assert.match(await r.text(), /Don&#39;t save the full card number here, just the last 4 digits\./);
    }
  }
  assert.strictEqual(await Debt.count({ where: { name: 'Sneaky' } }), 0);
  assert.strictEqual(await Debt.count({ where: { notes: '4111111111111111' } }), 0);
});

test('last4 must be exactly four digits', async () => {
  for (const bad of ['123', '12345', 'abcd', '4111111111111111']) {
    const r = await post('/cards', { name: 'Bad last4', last4: bad });
    assert.strictEqual(r.status, 400, bad);
  }
  const { Debt } = getDatabase(USER);
  assert.strictEqual(await Debt.count({ where: { name: 'Bad last4' } }), 0);
  assert.strictEqual((await post('/cards', { name: 'Ok last4', last4: '0042' })).status, 302);
});

test('bad numbers and dates are refused; edit updates in place; delete is POST only', async () => {
  assert.strictEqual((await post('/cards', { name: 'X', interest_rate: '-3' })).status, 400);
  assert.strictEqual((await post('/cards', { name: 'X', due_day: '40' })).status, 400);
  assert.strictEqual((await post('/cards', { name: 'X', promo_ends: 'soon' })).status, 400);
  assert.strictEqual((await post('/cards', { name: '' })).status, 400);

  const { Debt } = getDatabase(USER);
  const row = await Debt.findOne({ where: { name: 'Low card' } });
  let r = await fetch(base + `/cards?edit=${row.id}`);
  assert.match(await r.text(), /Edit card/);
  r = await post('/cards', { id: String(row.id), name: 'Low card', balance: '250', interest_rate: '16' });
  assert.strictEqual(r.status, 302);
  assert.strictEqual((await Debt.findByPk(row.id)).balance, 250);
  assert.strictEqual(await Debt.count({ where: { name: 'Low card' } }), 1);

  r = await fetch(base + `/cards/${row.id}/delete`, { redirect: 'manual' });
  assert.strictEqual(r.status, 404, 'GET must not delete');
  assert.ok(await Debt.findByPk(row.id));
  r = await post(`/cards/${row.id}/delete`, {});
  assert.strictEqual(r.status, 302);
  assert.strictEqual(await Debt.findByPk(row.id), null);
});

test('delete only removes cards, not plain debts', async () => {
  const { Debt } = getDatabase(USER);
  const loan = await Debt.create({ name: 'Car loan', amount: 9000, balance: 9000 });
  await post(`/cards/${loan.id}/delete`, {});
  assert.ok(await Debt.findByPk(loan.id));
});
