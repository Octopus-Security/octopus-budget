'use strict';
/**
 * Credit cards: a card is a Debt row with kind='card', so it still feeds net worth,
 * upcoming payments and the debt planner. This file holds the routes; lib/cards.js
 * holds the arithmetic. Registered from index.js with one call.
 *
 * Only the LAST FOUR digits are ever stored. A full number, CVV, expiry or PIN is
 * refused here, in server code, whatever the form says.
 */
const C = require('./cards');

const fmt = n => (n < 0 ? '-$' : '$') + Math.abs(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const TEXT_FIELDS = ['name', 'issuer', 'notes', 'rewards'];

const blank = v => v === undefined || v === null || String(v).trim() === '';
function num(v, { min = 0, max = 1e9 } = {}) {
  if (blank(v)) return { value: null };
  const n = Number(String(v).replace(/[$,%\s]/g, ''));
  if (!Number.isFinite(n) || n < min || n > max) return { bad: true };
  return { value: Math.round(n * 1000) / 1000 };
}
function int(v, min, max) {
  if (blank(v)) return { value: null };
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) return { bad: true };
  return { value: n };
}
function date(v) {
  if (blank(v)) return { value: null };
  const s = String(v).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) ? { value: s } : { bad: true };
}

/** Form body -> Debt fields, or { error }. */
function parseCard(b) {
  b = b || {};
  for (const f of TEXT_FIELDS) {
    if (C.looksLikeCardNumber(String(b[f] || ''))) return { error: C.FULL_NUMBER_MESSAGE };
  }
  // The last-4 box itself must be exactly four digits, so a pasted number cannot hide there either.
  if (!blank(b.last4) && !C.isValidLast4(String(b.last4).trim())) return { error: 'Last 4 must be exactly 4 digits (or leave it empty).' };
  const name = String(b.name || '').trim().slice(0, 80);
  if (!name) return { error: 'Give the card a name.' };

  const checks = [
    ['Balance', 'balance', num(b.balance)],
    ['Credit limit', 'credit_limit', num(b.credit_limit)],
    ['Purchase APR', 'interest_rate', num(b.interest_rate, { max: 100 })],
    ['Cash advance APR', 'cash_advance_apr', num(b.cash_advance_apr, { max: 100 })],
    ['Balance transfer APR', 'balance_transfer_apr', num(b.balance_transfer_apr, { max: 100 })],
    ['Promo APR', 'promo_apr', num(b.promo_apr, { max: 100 })],
    ['Minimum payment', 'minimum_payment', num(b.minimum_payment)],
    ['Annual fee', 'annual_fee', num(b.annual_fee)],
    ['Due day', 'due_day', int(b.due_day, 1, 31)],
    ['Statement day', 'statement_day', int(b.statement_day, 1, 31)],
    ['Annual fee month', 'annual_fee_month', int(b.annual_fee_month, 1, 12)],
    ['Grace days', 'grace_days', int(b.grace_days, 0, 90)],
    ['Promo ends', 'promo_ends', date(b.promo_ends)],
    ['Opened', 'opened', date(b.opened)],
  ];
  const f = {};
  for (const [label, key, r] of checks) {
    if (r.bad) return { error: `${label} is not a valid value.` };
    f[key] = r.value;
  }
  const network = String(b.network || '').trim();
  Object.assign(f, {
    name,
    kind: 'card',
    issuer: String(b.issuer || '').trim().slice(0, 80) || null,
    network: C.NETWORKS.includes(network) ? network : null,
    last4: blank(b.last4) ? null : String(b.last4).trim(),
    rewards: String(b.rewards || '').trim().slice(0, 500) || null,
    notes: String(b.notes || '').trim().slice(0, 1000) || null,
  });
  f.balance = f.balance === null ? 0 : f.balance;
  f.amount = f.balance;
  return { fields: f };
}

/** One card, plus everything the page shows about it, computed once. */
function view(card, today) {
  const d = card.toJSON ? card.toJSON() : card;
  const util = C.utilization(d);
  const promoLeft = C.promoDaysLeft(d, today);
  return {
    ...d,
    util,
    utilPct: util === null ? null : Math.round(util * 100),
    band: C.utilizationBand(util),
    available: d.credit_limit ? d.credit_limit - (d.balance || 0) : null,
    promoLeft,
    promoSoon: promoLeft !== null && promoLeft < 60,
    effectiveApr: C.effectiveApr(d, today),
    monthlyInterest: C.estimatedMonthlyInterest(d, today),
    nextStatement: C.nextStatementDate(d, today),
    nextDue: C.nextDueDate(d, today),
    feeNextMonth: C.annualFeeDueNextMonth(d, today),
  };
}

function register(app, { requireLogin, authenticateJWT, getDatabase }) {
  const cardsOf = async (db) => (await db.Debt.findAll({ where: { kind: 'card' } }));

  async function page(req, res, status, extra = {}) {
    const db = getDatabase(req.user.username);
    const today = C.todayET();
    const rows = C.sortByApr(await cardsOf(db)).map(c => view(c, today));
    let editing = null;
    if (extra.form) editing = extra.form;
    else if (req.query.edit) {
      const hit = rows.find(r => String(r.id) === String(req.query.edit));
      if (hit) editing = hit;
    }
    res.status(status).render('cards', {
      title: 'Credit cards', fmt, user: req.user, cards: rows, summary: C.summarize(rows, today),
      editing, networks: C.NETWORKS,
      error: extra.error || (req.query.error ? String(req.query.error).slice(0, 200) : ''),
      success: req.query.saved ? 'Saved.' : (req.query.deleted ? 'Deleted.' : ''),
    });
  }

  app.get('/cards', requireLogin, (req, res, next) => page(req, res, 200).catch(next));

  app.post('/cards', requireLogin, async (req, res, next) => {
    try {
      const parsed = parseCard(req.body);
      if (parsed.error) return page(req, res, 400, { error: parsed.error, form: { ...req.body, last4: C.isValidLast4(req.body && req.body.last4) ? req.body.last4 : '' } });
      const { Debt } = getDatabase(req.user.username);
      const f = parsed.fields;
      let row = null;
      if (!blank(req.body.id)) row = await Debt.findByPk(Number(req.body.id));
      if (row && row.kind !== 'card') row = null;
      // The same name as an existing debt updates that row (what /debts does) and marks it a card.
      if (!row) row = await Debt.findOne({ where: { name: f.name } });
      if (row) {
        const clash = await Debt.findOne({ where: { name: f.name } });
        if (clash && clash.id !== row.id) return page(req, res, 400, { error: 'Another debt already has that name.', form: req.body });
        await row.update(f);
      } else {
        await Debt.create(f);
      }
      res.redirect('/cards?saved=1');
    } catch (e) { next(e); }
  });

  // POST, not GET: a link from another site must not be able to delete a card.
  app.post('/cards/:id/delete', requireLogin, async (req, res, next) => {
    try {
      const { Debt } = getDatabase(req.user.username);
      await Debt.destroy({ where: { id: Number(req.params.id), kind: 'card' } });
      res.redirect('/cards?deleted=1');
    } catch (e) { next(e); }
  });

  app.get('/api/cards', authenticateJWT, async (req, res) => {
    try {
      const today = C.todayET();
      const rows = C.sortByApr(await cardsOf(getDatabase(req.user.username))).map(c => view(c, today));
      res.json({ cards: rows, summary: C.summarize(rows, today) });
    } catch (e) {
      console.error('API get cards error:', e && e.name);
      res.status(500).json({ error: 'Failed to fetch cards' });
    }
  });
}

module.exports = { register, parseCard, view };
