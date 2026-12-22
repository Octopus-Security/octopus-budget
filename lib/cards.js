'use strict';
/**
 * Pure helpers for the Credit cards page. A card is a Debt row with kind='card',
 * so nothing here touches the database. All dates are ET calendar days
 * ('YYYY-MM-DD'); pass `today` in tests, otherwise it is read from the ET clock.
 */

const todayET = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

const parseYMD = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
};
const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const dayNumber = (s) => { const p = parseYMD(s); return p ? Math.round(Date.UTC(p.y, p.m - 1, p.d) / 86400000) : null; };
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** balance / limit as a fraction (0.25 = 25%); null when there is no limit. */
function utilization(card) {
  const limit = num(card && card.credit_limit);
  if (!limit || limit <= 0) return null;
  return (num(card.balance) || 0) / limit;
}

/** Overall utilization across the cards that have a limit; null when none do. */
function overallUtilization(cards) {
  let bal = 0, lim = 0;
  for (const c of cards || []) {
    const l = num(c.credit_limit);
    if (!l || l <= 0) continue;
    lim += l; bal += num(c.balance) || 0;
  }
  return lim > 0 ? bal / lim : null;
}

/** 'low' (<10%), 'ok' (<30%), 'high' (<=90%), 'danger' (>90%), 'none' without a limit. */
function utilizationBand(u) {
  if (u === null || u === undefined) return 'none';
  if (u < 0.10) return 'low';
  if (u < 0.30) return 'ok';
  if (u <= 0.90) return 'high';
  return 'danger';
}

/** Whole days from today until `date` (negative if past); null for no date. */
function daysUntil(date, today = todayET()) {
  const a = dayNumber(date), b = dayNumber(today);
  return a === null || b === null ? null : a - b;
}

/** Days until the promo ends; null if no promo date, or it has already ended. */
function promoDaysLeft(card, today = todayET()) {
  if (!card || num(card.promo_apr) === null || !card.promo_ends) return null;
  const n = daysUntil(card.promo_ends, today);
  return n === null || n < 0 ? null : n;
}

/** The APR in force today: promo_apr until promo_ends (inclusive), else the purchase APR. */
function effectiveApr(card, today = todayET()) {
  if (card && num(card.promo_apr) !== null) {
    if (!card.promo_ends || daysUntil(card.promo_ends, today) >= 0) return Number(card.promo_apr);
  }
  const apr = num(card && card.interest_rate);
  return apr === null ? 0 : apr;
}

/** Rough interest for one month: balance × APR / 12 / 100 (APR is a percent). */
function estimatedMonthlyInterest(card, today = todayET()) {
  const bal = num(card && card.balance) || 0;
  if (bal <= 0) return 0;
  return Math.round(bal * effectiveApr(card, today) / 12) / 100;
}

/** Next date (>= today) that falls on `day` of a month, clamped to month length. */
function nextDayOfMonth(day, today = todayET()) {
  const d = parseInt(day, 10);
  const t = parseYMD(today);
  if (!t || !Number.isInteger(d) || d < 1 || d > 31) return null;
  let { y, m } = t;
  for (let i = 0; i < 2; i++) {
    const cand = Math.min(d, daysInMonth(y, m));
    if (i === 1 || cand >= t.d) return ymd(y, m, cand);
    m += 1; if (m > 12) { m = 1; y += 1; }
  }
  return null;
}
const nextStatementDate = (card, today) => nextDayOfMonth(card && card.statement_day, today);
const nextDueDate = (card, today) => nextDayOfMonth(card && card.due_day, today);

/** Does the annual fee land next calendar month? (Month number 1-12.) */
function annualFeeDueNextMonth(card, today = todayET()) {
  const fee = num(card && card.annual_fee), mo = parseInt(card && card.annual_fee_month, 10);
  const t = parseYMD(today);
  if (!fee || fee <= 0 || !t || !(mo >= 1 && mo <= 12)) return false;
  return mo === (t.m % 12) + 1;
}

/** Highest effective APR first; cards with no APR last. */
function sortByApr(cards, today = todayET()) {
  return [...(cards || [])].sort((a, b) => {
    const ax = num(a.interest_rate) === null && num(a.promo_apr) === null ? -1 : effectiveApr(a, today);
    const bx = num(b.interest_rate) === null && num(b.promo_apr) === null ? -1 : effectiveApr(b, today);
    return bx - ax || String(a.name).localeCompare(String(b.name));
  });
}

function summarize(cards, today = todayET()) {
  const list = cards || [];
  const withApr = list.filter(c => num(c.interest_rate) !== null || num(c.promo_apr) !== null);
  const top = sortByApr(withApr, today)[0] || null;
  return {
    count: list.length,
    totalBalance: list.reduce((a, c) => a + (num(c.balance) || 0), 0),
    totalLimit: list.reduce((a, c) => a + (num(c.credit_limit) || 0), 0),
    utilization: overallUtilization(list),
    interestThisMonth: Math.round(list.reduce((a, c) => a + estimatedMonthlyInterest(c, today), 0) * 100) / 100,
    highestApr: top ? { name: top.name, apr: effectiveApr(top, today) } : null,
  };
}

// ── What may be saved ────────────────────────────────────────────────────────
const FULL_NUMBER_MESSAGE = "Don't save the full card number here, just the last 4 digits.";
// 12-19 digits, optionally separated by single spaces or dashes: a card number.
const LONG_DIGITS = /(?<!\d)\d(?:[ -]?\d){11,18}(?!\d)/;
const looksLikeCardNumber = (text) => typeof text === 'string' && LONG_DIGITS.test(text);
const LAST4 = /^\d{4}$/;
const isValidLast4 = (v) => v === null || v === undefined || v === '' || LAST4.test(String(v));
const NETWORKS = ['Visa', 'Mastercard', 'Amex', 'Discover', 'Other'];

module.exports = {
  todayET, utilization, overallUtilization, utilizationBand, daysUntil, promoDaysLeft,
  effectiveApr, estimatedMonthlyInterest, nextDayOfMonth, nextStatementDate, nextDueDate,
  annualFeeDueNextMonth, sortByApr, summarize,
  FULL_NUMBER_MESSAGE, looksLikeCardNumber, isValidLast4, LAST4, NETWORKS,
};
