'use strict';
// sync({ alter: true }) turned "one paycheck per job and day" into "one per job", so the second was refused.
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { syncSafely } = require('octopus-kit/server');
const getDatabase = require('../database');

const USER = `paymig_${process.pid}`;
const file = path.join(__dirname, '..', 'data', `${USER}_database.sqlite`);
fs.mkdirSync(path.dirname(file), { recursive: true });
after(() => { for (const s of ['', '-wal', '-shm']) fs.rmSync(file + s, { force: true }); });

test('a database that alter damaged takes a second paycheck again, and keeps the first', async () => {
  const { sequelize } = getDatabase(USER);
  const Paycheck = sequelize.models.Paycheck;
  await sequelize.sync(); await sequelize.sync({ alter: true });
  await Paycheck.create({ source_id: 1, pay_date: '2026-12-01', actual_amount: 100 });
  await assert.rejects(Paycheck.create({ source_id: 1, pay_date: '2026-12-15' }), 'alter no longer does this');
  assert.deepStrictEqual((await syncSafely(sequelize, { log: { warn() {}, error: console.error } })).repaired.sort(), ['BillDates', 'Paychecks']);
  await Paycheck.create({ source_id: 1, pay_date: '2026-12-15', actual_amount: 120 });
  await syncSafely(sequelize);
  assert.deepStrictEqual((await Paycheck.findAll({ order: ['pay_date'] })).map(p => p.actual_amount), [100, 120]);
  await assert.rejects(Paycheck.create({ source_id: 1, pay_date: '2026-12-15' }));
});

test('the app itself never uses alter', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8'), /sync\(\{ alter: true \}\);/);
});
