// Agent Kip (approved mockup): Kip turns what someone says into changes; this file makes them with the app's own
// rules and shows every number before anything is saved. Kip never decides money — if a change doesn't fit, it's
// refused here, not guessed.
//
// Two kinds of change:
//   change — the plan: move money between budgets, set a budget, add / remove / pay a bill (monthly or yearly),
//            move fun money to the goal for this month, switch money style, take money out of the goal, or save less
//            for the goal each month to give a budget more (the goal's date moves, shown before Do it).
//   fix    — things already logged: delete one, change its category or amount.
// Logging (spends, money in) isn't here: it's saved straight away with Undo.
import { applyOps } from '@/lib/monthops';
import type { ChangeRow } from '@/components/TellKip';
import { addBill, CATEGORY, lowerBudget, withPaidLog, type BillType, type CatKey, type MonthBudget } from '@/lib/budget';
import { BILL_TYPES, guessType, nextDue, yearlySetAside } from '@/lib/everymonth';
import { arrivals, splitOf, type GoalLite } from '@/lib/goals';
import { period, periodKey } from '@/lib/home';
import { getLang, t } from '@/lib/i18n';
import { DB_CAT_NAME, IN_CAT_NAME, type DbCat, type InCat } from '@/lib/kip';
import { baht } from '@/lib/money';
import { isoDay, monthYear, ordinal } from '@/lib/setup/plan';

export type AgentOp = {
  op: 'move' | 'set' | 'add_bill' | 'remove_bill' | 'pay_bill' | 'to_goal' | 'take_goal' | 'set_due' | 'less_goal';
  from?: string;
  to?: string;
  category?: string;
  amount?: number;
  name?: string;
  bill_type?: string;
  /** add_bill: a yearly bill — `amount` is the whole year, due in this month (1–12). */
  due_month?: number;
  /** add_bill / set_due: the day of the month it's due (1–31). */
  day?: number;
};
/** money: switch an item between spending (out) and money in (in), with its category on the new side. */
export type FixOp = { ref: string; op: 'delete' | 'category' | 'amount' | 'money'; category?: string; amount?: number; money?: 'in' | 'out' };
/** One logged item Kip can point at. money: out = spending, in = money in (its category is then an InCat). */
export type RecentTx = { ref: string; id: string; name: string; amount: number; category: string; at: string; money: 'in' | 'out' };

/** due: the main goal's new arrival date (YYYY-MM-DD, null = no date), when the change moves it. */
export type ChangePlan = { next: MonthBudget; take: number; rows: ChangeRow[]; due?: { id: string; to: string | null } };
export type FixPlan = { edits: { tx: RecentTx; op: FixOp['op']; category?: string; amount?: number; money?: 'in' | 'out' }[]; rows: ChangeRow[] };

const DB_CATS: DbCat[] = ['food', 'transport', 'shopping', 'fun', 'health_beauty', 'home_bills', 'travel', 'family_pets', 'giving', 'learning', 'installments', 'other'];
const IN_CATS: InCat[] = ['pay', 'side_gigs', 'gifts', 'other'];
/** A logged item's category, by the name the person sees ("Pay" for money in, "Food" for spending). */
const catName = (money: 'in' | 'out', c?: string) => (money === 'in' ? IN_CAT_NAME[(IN_CATS.includes(c as InCat) ? c : 'other') as InCat] : (DB_CAT_NAME[c as DbCat] ?? DB_CAT_NAME.other));
/** "Money in · Pay" / "Spending · Food" — which side an item is on, and where. */
const side = (money: 'in' | 'out', c?: string) => `${money === 'in' ? t('Money in') : t('Spending')} · ${catName(money, c)}`;

/** "18th" (Thai: วันที่ 18). */
const nth = (n: number) => (getLang() === 'th' ? t('day {n}', { n }) : ordinal(n));

/** A day of the month, 1–31, or 0 when there isn't one. */
const dayOf = (v: unknown) => {
  const d = Math.round(Number(v) || 0);
  return d >= 1 && d <= 31 ? d : 0;
};

/** Make the plan changes. Null = something doesn't fit (a bill that isn't there, more than the goal has…). */
export function planChange(m: MonthBudget, goals: GoalLite[], ops: AgentOp[], now = new Date()): ChangePlan | null {
  let next = m;
  let take = 0;
  const main = goals[0];
  for (const o of ops) {
    const amount = Math.round(Math.abs(Number(o.amount) || 0));
    if (o.op === 'move' || o.op === 'set' || o.op === 'remove_bill') {
      const r = applyOps(next, [o as never]);
      if (!r) return null;
      next = r;
    } else if (o.op === 'add_bill') {
      const name = (o.name ?? '').trim().slice(0, 40);
      if (!name || amount <= 0) return null;
      const type = BILL_TYPES.includes(o.bill_type as BillType) ? (o.bill_type as BillType) : guessType(name);
      const mo = Math.round(Number(o.due_month) || 0);
      const day = dayOf(o.day);
      const withDay = day ? { day, remind: 'before' as const } : {};
      if (mo >= 1 && mo <= 12) {
        const due = nextDue(mo - 1, now);
        const r = addBill(next, name, yearlySetAside(amount, due, 0, now), { type, yearly: { total: amount, due, since: now.toISOString().slice(0, 10) }, ...withDay }, { living: true });
        if (r.short > 0) return null;
        next = r.month;
      } else {
        // A bill bigger than what can bend this month doesn't fit: refused, never an overspent plan.
        const r = addBill(next, name, amount, { type, ...withDay }, { living: true });
        if (r.short > 0) return null;
        next = r.month;
      }
    } else if (o.op === 'set_due') {
      // "Netflix is on the 18th": the due day of a bill that's there (or rent), with a reminder the day before.
      const day = dayOf(o.day);
      const want = (o.name ?? '').trim().toLowerCase();
      if (!day || !want) return null;
      if (/^(rent|ค่าเช่า|ค่าห้อง)$/.test(want)) {
        if (next.bills.rent <= 0) return null;
        next = { ...next, rentDue: { day, remind: next.rentDue?.remind ?? 'before' } };
      } else {
        const i = (next.bills.items ?? []).findIndex((b) => b.name.toLowerCase() === want || b.name.toLowerCase().includes(want));
        if (i < 0) return null;
        const items = (next.bills.items ?? []).map((b, k) => (k === i ? { ...b, day, remind: b.remind ?? ('before' as const) } : b));
        next = { ...next, bills: { ...next.bills, items } };
      }
    } else if (o.op === 'pay_bill') {
      const want = (o.name ?? '').trim().toLowerCase();
      const key = /^(rent|ค่าเช่า|ค่าห้อง)$/.test(want) && next.bills.rent > 0 ? 'rent' : (next.bills.items ?? []).find((b) => b.name.toLowerCase() === want || b.name.toLowerCase().includes(want))?.name;
      if (!key) return null;
      const k = key === 'rent' ? 'rent' : `item:${key}`;
      const pk = periodKey(next.payday, now);
      const keys = next.paid?.period === pk ? next.paid.keys : [];
      if (keys.includes(k)) return null;
      next = { ...next, paid: { period: pk, keys: [...keys, k] }, paidLog: withPaidLog(next, k, true, period(next.payday, now).start, now) };
    } else if (o.op === 'to_goal') {
      const from = (o.from ?? 'fun') as CatKey;
      const cur = next.spend.find((s) => s.key === from)?.amount;
      if (cur === undefined || amount <= 0) return null;
      next = lowerBudget(next, from, Math.max(0, cur - amount), 'goal');
    } else if (o.op === 'less_goal') {
      // "More shopping, I'm fine reaching Japan later": the goal saves `amount` less each month and that budget gets
      // it. Money moved in this month from a lowered budget (goalExtra) goes back first. The safety net never moves.
      const to = o.to as CatKey;
      const per = next.goal.amount + next.goalExtra;
      if (next.goal.isSafetyNet || !next.spend.some((s) => s.key === to) || amount <= 0 || amount > per) return null;
      const fromExtra = Math.min(next.goalExtra, amount);
      const base = next.goal.amount - (amount - fromExtra);
      next = {
        ...next,
        goalExtra: next.goalExtra - fromExtra,
        goal: { ...next.goal, amount: base },
        goalPerMonth: base,
        spend: next.spend.map((s) => (s.key === to ? { ...s, amount: s.amount + amount } : s)),
      };
    } else if (o.op === 'take_goal') {
      if (!main || amount <= 0 || take + amount > main.saved) return null;
      take += amount;
    } else return null;
  }
  return { next, take, rows: changeRows(m, next, goals, take, now), due: dueAfter(m, next, goals, take, now) };
}

/** The main goal's arrival after a change, when it moves (so Home and the goal show the same date as the card). */
function dueAfter(a: MonthBudget, b: MonthBudget, goals: GoalLite[], take: number, now: Date): ChangePlan['due'] {
  const main = goals[0];
  if (!main || main.kind === 'monthly') return undefined;
  const before = arrivals(goals, splitOf(a, goals), a.payday, now).get(main.id) ?? null;
  const lites = goals.map((g) => (g.id === main.id ? { ...g, saved: g.saved - take } : g));
  const after = arrivals(lites, splitOf(b, lites), b.payday, now).get(main.id) ?? null;
  if ((before?.getTime() ?? 0) === (after?.getTime() ?? 0)) return undefined;
  return { id: main.id, to: after ? isoDay(after) : null };
}

/** Every number that changed, then what it does to the main goal. */
export function changeRows(a: MonthBudget, b: MonthBudget, goals: GoalLite[], take: number, now = new Date()): ChangeRow[] {
  const rows: ChangeRow[] = [];
  for (const s of b.spend) {
    const was = a.spend.find((x) => x.key === s.key)?.amount ?? 0;
    if (was !== s.amount) rows.push({ icon: null, title: CATEGORY[s.key].name, from: baht(was), to: baht(s.amount), warn: s.amount < was });
  }
  const aBills = a.bills.items ?? [];
  for (const bill of b.bills.items ?? [])
    if (!aBills.some((x) => x.name === bill.name))
      rows.push({
        icon: 'bill',
        title: bill.name,
        sub: bill.yearly ? t('{total} a year · set aside every month', { total: baht(bill.yearly.total) }) : t('New bill · every month'),
        to: `+${baht(bill.amount)}`,
      });
  for (const bill of aBills) if (!(b.bills.items ?? []).some((x) => x.name === bill.name)) rows.push({ icon: 'bill', title: bill.name, sub: t('Bill removed'), from: baht(bill.amount), to: baht(0) });
  // A new bill comes out of Kip's guess for other bills first: show it, so nothing looks free.
  if (a.bills.guess !== b.bills.guess)
    rows.push({ icon: null, title: t('Other bills'), sub: t('Kip’s guess shrinks as you add real ones'), from: `~${baht(a.bills.guess)}`, to: `~${baht(b.bills.guess)}` });
  for (const bill of b.bills.items ?? []) {
    const was = aBills.find((x) => x.name === bill.name);
    if (was && bill.day && was.day !== bill.day)
      rows.push({ icon: 'bill', title: bill.name, sub: t('Due day · reminder the day before'), from: was.day ? nth(was.day) : undefined, to: nth(bill.day) });
  }
  if (b.rentDue && a.rentDue?.day !== b.rentDue.day)
    rows.push({ icon: 'bill', title: t('Rent'), sub: t('Due day · reminder the day before'), from: a.rentDue ? nth(a.rentDue.day) : undefined, to: nth(b.rentDue.day) });
  const paidA = a.paid?.keys ?? [];
  for (const k of b.paid?.keys ?? []) if (!paidA.includes(k)) rows.push({ icon: 'bill', title: k === 'rent' ? t('Rent') : k.slice(5), sub: t('Marked paid'), to: '✓' });
  const ga = a.goal.amount + a.goalExtra;
  const gb = b.goal.amount + b.goalExtra;
  const main = goals[0];
  if (ga !== gb) rows.push({ icon: 'piggy', title: t('Saving a month'), from: baht(ga), to: baht(gb), warn: gb < ga });
  if (main && take > 0) rows.push({ icon: 'piggy', title: t('{goal} saved so far', { goal: b.goal.title }), from: baht(main.saved), to: baht(main.saved - take), warn: true });
  if (main && main.kind !== 'monthly') {
    const before = arrivals(goals, splitOf(a, goals), a.payday, now).get(main.id);
    const lites = goals.map((g) => (g.id === main.id ? { ...g, saved: g.saved - take } : g));
    const after = arrivals(lites, splitOf(b, lites), b.payday, now).get(main.id);
    const same = (before?.getTime() ?? 0) === (after?.getTime() ?? 0);
    rows.push({
      icon: 'plane',
      title: b.goal.title,
      sub: same ? t('No change') : undefined,
      from: same || !before ? undefined : monthYear(before),
      to: after ? monthYear(after) : t('No date yet'),
      warn: !same && !!before && !!after && after > before,
    });
  }
  return rows;
}

/** Fixes to things already logged. Null when Kip pointed at something that isn't in the recent list. */
export function planFix(recent: RecentTx[], fixes: FixOp[]): FixPlan | null {
  const edits: FixPlan['edits'] = [];
  for (const f of fixes) {
    const tx = recent.find((r) => r.ref === f.ref);
    if (!tx) return null;
    const cats: string[] = tx.money === 'in' ? IN_CATS : DB_CATS;
    if (f.op === 'delete') edits.push({ tx, op: 'delete' });
    else if (f.op === 'category') {
      if (!cats.includes(f.category ?? '') || f.category === tx.category) return null;
      edits.push({ tx, op: 'category', category: f.category });
    } else if (f.op === 'amount') {
      const amount = Math.round(Math.abs(Number(f.amount) || 0));
      if (amount <= 0 || amount === tx.amount) return null;
      edits.push({ tx, op: 'amount', amount });
    } else if (f.op === 'money') {
      // Spending ↔ money in (8 Dec: a ฿180 payment read as pay, and Kip couldn't turn it around).
      const money = f.money === 'in' ? 'in' : 'out';
      if (money === tx.money) return null;
      const valid: string[] = money === 'in' ? IN_CATS : DB_CATS;
      edits.push({ tx, op: 'money', money, category: valid.includes(f.category ?? '') ? f.category : 'other' });
    } else return null;
  }
  if (!edits.length) return null;
  const rows: ChangeRow[] = edits.map((e) =>
    e.op === 'delete'
      ? { icon: null, title: e.tx.name, sub: catName(e.tx.money, e.tx.category), from: baht(e.tx.amount), to: t('Deleted'), warn: true }
      : e.op === 'category'
        ? { icon: null, title: e.tx.name, sub: baht(e.tx.amount), from: catName(e.tx.money, e.tx.category), to: catName(e.tx.money, e.category) }
        : e.op === 'money'
          ? { icon: null, title: e.tx.name, sub: baht(e.tx.amount), from: side(e.tx.money, e.tx.category), to: side(e.money!, e.category) }
          : { icon: null, title: e.tx.name, sub: catName(e.tx.money, e.tx.category), from: baht(e.tx.amount), to: baht(e.amount!) },
  );
  return { edits, rows };
}

/** What Kip remembers of a turn: what was said, and what came of it — short, so memory stays cheap. */
export function memoryLine(kind: string, reply: string, outcome: string | null): string {
  return [reply, outcome].filter(Boolean).join(' ').slice(0, 280);
}
