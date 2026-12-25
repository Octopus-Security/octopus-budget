'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const getDatabase = require('../database');

const USER = `cardsmig_${process.pid}`;
const file = path.join(__dirname, '..', 'data', `${USER}_database.sqlite`);
fs.mkdirSync(path.dirname(file), { recursive: true });
after(() => { for (const s of ['', '-wal', '-shm']) fs.rmSync(file + s, { force: true }); });

test('card columns are added to an OLD Debts table, keep its rows, and a rerun is a no-op', async () => {
  const { sequelize, Debt } = getDatabase(USER);
  // The table as it was before this feature.
  await sequelize.query('CREATE TABLE `Debts` (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(255) NOT NULL UNIQUE, amount FLOAT NOT NULL, balance FLOAT, interest_rate FLOAT, minimum_payment FLOAT, due_date DATETIME, due_day INTEGER, credit_limit FLOAT, notes TEXT, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL)');
  await sequelize.query("INSERT INTO `Debts` (name, amount, balance, interest_rate, createdAt, updatedAt) VALUES ('Old loan', 500, 500, 7, datetime('now'), datetime('now'))");

  const first = await getDatabase.ensureCardColumns(sequelize);
  assert.deepStrictEqual(first.sort(), Object.keys(getDatabase.CARD_COLUMNS).sort());
  const second = await getDatabase.ensureCardColumns(sequelize);
  assert.deepStrictEqual(second, []);

  const old = await Debt.findOne({ where: { name: 'Old loan' } });
  assert.strictEqual(old.balance, 500);
  assert.strictEqual(old.kind, null);
  const card = await Debt.create({ name: 'Visa', amount: 10, balance: 10, kind: 'card', last4: '4242', promo_ends: '2027-01-31' });
  assert.strictEqual((await Debt.findByPk(card.id)).last4, '4242');
});

test('a fresh database (no Debts table yet) is skipped, then sync creates it with the columns', async () => {
  const u2 = `${USER}b`;
  const f2 = path.join(__dirname, '..', 'data', `${u2}_database.sqlite`);
  try {
    const { sequelize } = getDatabase(u2);
    assert.deepStrictEqual(await getDatabase.ensureCardColumns(sequelize), []);
    await require('octopus-kit/server').syncSafely(sequelize);
    assert.deepStrictEqual(await getDatabase.ensureCardColumns(sequelize), []);
    await require('octopus-kit/server').syncSafely(sequelize);
  } finally { for (const s of ['', '-wal', '-shm']) fs.rmSync(f2 + s, { force: true }); }
});
