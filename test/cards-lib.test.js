'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const c = require('../lib/cards');

const T = '2026-12-21';

test('utilization per card and overall; null without a limit', () => {
  assert.strictEqual(c.utilization({ balance: 250, credit_limit: 1000 }), 0.25);
  assert.strictEqual(c.utilization({ balance: 250 }), null);
  assert.strictEqual(c.utilization({ balance: 250, credit_limit: 0 }), null);
  assert.strictEqual(c.overallUtilization([{ balance: 100, credit_limit: 1000 }, { balance: 300, credit_limit: 1000 }, { balance: 999 }]), 0.2);
  assert.strictEqual(c.overallUtilization([{ balance: 5 }]), null);
});

test('utilization bands', () => {
  assert.strictEqual(c.utilizationBand(0.05), 'low');
  assert.strictEqual(c.utilizationBand(0.10), 'ok');
  assert.strictEqual(c.utilizationBand(0.29), 'ok');
  assert.strictEqual(c.utilizationBand(0.30), 'high');
  assert.strictEqual(c.utilizationBand(0.90), 'high');
  assert.strictEqual(c.utilizationBand(0.91), 'danger');
  assert.strictEqual(c.utilizationBand(null), 'none');
});

test('interest uses the promo APR only while the promo is running', () => {
  const card = { balance: 1200, interest_rate: 24, promo_apr: 0, promo_ends: '2027-02-01' };
  assert.strictEqual(c.estimatedMonthlyInterest(card, T), 0);
  assert.strictEqual(c.estimatedMonthlyInterest(card, '2027-02-02'), 24);
  assert.strictEqual(c.estimatedMonthlyInterest({ balance: 1200, interest_rate: 24 }, T), 24);
  assert.strictEqual(c.estimatedMonthlyInterest({ balance: 0, interest_rate: 24 }, T), 0);
  assert.strictEqual(c.estimatedMonthlyInterest({ balance: 100 }, T), 0);
});

test('days until promo ends', () => {
  assert.strictEqual(c.promoDaysLeft({ promo_apr: 0, promo_ends: '2026-12-31' }, T), 10);
  assert.strictEqual(c.promoDaysLeft({ promo_apr: 0, promo_ends: T }, T), 0);
  assert.strictEqual(c.promoDaysLeft({ promo_apr: 0, promo_ends: '2026-12-01' }, T), null);
  assert.strictEqual(c.promoDaysLeft({ promo_ends: '2026-12-31' }, T), null);
});

test('next statement / due dates roll over and clamp to month length', () => {
  assert.strictEqual(c.nextDayOfMonth(25, T), '2026-12-25');
  assert.strictEqual(c.nextDayOfMonth(21, T), '2026-12-21');
  assert.strictEqual(c.nextDayOfMonth(5, T), '2027-01-05');
  assert.strictEqual(c.nextDayOfMonth(31, '2027-02-10'), '2027-02-28');
  assert.strictEqual(c.nextDayOfMonth(31, '2027-02-28'), '2027-02-28');
  assert.strictEqual(c.nextDayOfMonth(30, '2027-01-31'), '2027-02-28');
  assert.strictEqual(c.nextDayOfMonth(0, T), null);
  assert.strictEqual(c.nextDayOfMonth(null, T), null);
  assert.strictEqual(c.nextStatementDate({ statement_day: 3 }, T), '2027-01-03');
  assert.strictEqual(c.nextDueDate({ due_day: 28 }, T), '2026-12-28');
});

test('annual fee due next month, including December -> January', () => {
  assert.strictEqual(c.annualFeeDueNextMonth({ annual_fee: 95, annual_fee_month: 1 }, T), true);
  assert.strictEqual(c.annualFeeDueNextMonth({ annual_fee: 95, annual_fee_month: 12 }, T), false);
  assert.strictEqual(c.annualFeeDueNextMonth({ annual_fee: 0, annual_fee_month: 1 }, T), false);
  assert.strictEqual(c.annualFeeDueNextMonth({ annual_fee: 95, annual_fee_month: 7 }, '2026-06-10'), true);
});

test('sort by APR and summary', () => {
  const cards = [
    { name: 'B', balance: 100, credit_limit: 1000, interest_rate: 19 },
    { name: 'A', balance: 100, credit_limit: 1000, interest_rate: 27 },
    { name: 'N', balance: 0 },
  ];
  assert.deepStrictEqual(c.sortByApr(cards, T).map(x => x.name), ['A', 'B', 'N']);
  const s = c.summarize(cards, T);
  assert.strictEqual(s.totalBalance, 200);
  assert.strictEqual(s.totalLimit, 2000);
  assert.strictEqual(s.utilization, 0.1);
  assert.deepStrictEqual(s.highestApr, { name: 'A', apr: 27 });
  assert.strictEqual(s.interestThisMonth, 3.83);
  assert.strictEqual(c.summarize([], T).highestApr, null);
});

test('full card numbers are recognised, ordinary text is not', () => {
  for (const bad of ['4111111111111111', '4111 1111 1111 1111', '4111-1111-1111-1111', 'my card 378282246310005 ok', '6011 0009 9013 9424 123']) {
    assert.strictEqual(c.looksLikeCardNumber(bad), true, bad);
  }
  for (const ok of ['Chase Sapphire', 'ends in 4242', 'call 555-123-4567', 'opened 2024-05-01', '12345678901', 'APR 24.99%']) {
    assert.strictEqual(c.looksLikeCardNumber(ok), false, ok);
  }
});

test('last4 must be exactly four digits or empty', () => {
  assert.ok(c.isValidLast4('1234') && c.isValidLast4('') && c.isValidLast4(null));
  for (const bad of ['123', '12345', 'abcd', '12 4', '1234 ']) assert.ok(!c.isValidLast4(bad), bad);
});
