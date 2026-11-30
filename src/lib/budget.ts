// "Your month": how this month's money is split, and how it re-balances when a budget changes.
// The numbers come from Kip's brain (brain.ts): 1 saving first (goal + safety net), 2 bills, 3 living + fun by category.
import { fitLiving, plan as splitMonth, type Inputs, type Result } from '@/lib/brain';
import { t } from '@/lib/i18n';
import type { BudgetStyle } from '@/lib/setup/draft';
import { colors, money } from '@/theme';

export type BuiltinCat = 'food' | 'transport' | 'shopping' | 'fun' | 'health_beauty' | 'learning' | 'giving' | 'other' | 'spend_freely';
/** A person's own category ("Create your own") is `c_` + a short id; it lives in their categories table. */
export type CustomCat = `c_${string}`;
export type CatKey = BuiltinCat | CustomCat;
export const isCustom = (k: string): k is CustomCat => k.startsWith('c_');
/** The person's own categories, as Kip is told about them. */
export const ownList = () =>
  (Object.keys(CATEGORY) as CatKey[]).filter(isCustom).map((k) => ({ key: k, name: CATEGORY[k].name, need: !!CATEGORY[k].need }));
export type IconKey =
  | 'food'
  | 'travel'
  | 'shop'
  | 'fun'
  | 'health'
  | 'book'
  | 'gift'
  | 'more'
  | 'rent'
  | 'bill'
  | 'shield'
  | 'cash'
  | 'plane'
  | 'phone'
  | 'family'
  | 'lipstick'
  | 'shirt'
  | 'note'
  | 'ring'
  | 'sparkle'
  | 'shuffle'
  | 'camera'
  | 'plus';

// Names are getters so they're translated when read, not when this file loads.
export type CatInfo = { name: string; color: string; icon: IconKey; /** own categories: a need (true) or a want */ need?: boolean };
/** Built-in categories, plus the person's own ones (added by customCats.ts once they're loaded). */
export const CATEGORY: Record<BuiltinCat, CatInfo> & Record<CustomCat, CatInfo> = {
  food: {
    get name() {
      return t('Food & drinks');
    },
    color: colors.lime,
    icon: 'food',
  },
  transport: {
    get name() {
      return t('Transport');
    },
    color: colors.sky,
    icon: 'travel',
  },
  shopping: {
    get name() {
      return t('Shopping');
    },
    color: colors.pink,
    icon: 'shop',
  },
  fun: {
    get name() {
      return t('Fun');
    },
    color: money.fun,
    icon: 'fun',
  },
  health_beauty: {
    get name() {
      return t('Health & beauty');
    },
    color: colors.lavender,
    icon: 'health',
  },
  learning: {
    get name() {
      return t('Learning');
    },
    color: colors.clay,
    icon: 'book',
  },
  giving: {
    get name() {
      return t('Giving');
    },
    color: colors.peach,
    icon: 'gift',
  },
  other: {
    get name() {
      return t('Household & other');
    },
    color: colors.grey,
    icon: 'more',
  },
  spend_freely: {
    get name() {
      return t('Spend freely');
    },
    color: colors.lime,
    icon: 'cash',
  },
};


// ---------- the month ----------

/** What kind of thing it is (picks its icon). Missing = guessed from the name. */
export type BillType = 'rent' | 'utilities' | 'phone' | 'internet' | 'streaming' | 'fitness' | 'insurance' | 'loan' | 'family' | 'other';
/** Something paid every month — a bill, a subscription, money for family. A yearly one (insurance) is set aside monthly:
 *  `amount` is what this month sets aside; `yearly` says how much is due and when (see everymonth.ts). */
/** A bill's reminder: 9:00 the day before, on the day, or none. */
export type Remind = 'before' | 'day' | 'off';
/** day: due on this day of the month (31 = the last day); remind: when the phone reminds you. */
/** varies: a bill that's a different amount every month (electricity, water). Unset = by its type (see variesOf). */
export type BillItem = { name: string; amount: number; type?: BillType; yearly?: { total: number; due: string; since: string }; day?: number; remind?: Remind; varies?: boolean };

export type MonthBudget = {
  v: 2;
  style: BudgetStyle;
  inputs: Inputs; // what Kip planned from — kept so a style switch can re-plan
  goalPerMonth: number | null;
  income: number;
  payday: number | null; // the month runs payday → payday; null = calendar month
  alwaysFreedTo: FreedTo | null; // "Do this every time I lower a budget"
  goal: { title: string; amount: number; isSafetyNet: boolean };
  safety: { amount: number; target: number };
  goalExtra: number; // money moved to the goal from a lowered budget
  bills: { rent: number; guess: number; items?: BillItem[] }; // guess = bills Kip hasn't seen yet
  spend: { key: CatKey; amount: number }[];
  /** Bills marked paid this month (cleared when a new month starts). */
  paid?: { period: string; keys: string[] };
  /** Every bill ticked paid, with the day (kept about a year), so Kip can say when something was paid. */
  paidLog?: PaidEntry[];
  /** The pay cycle whose saving has already moved to the goal and safety net (once per cycle). */
  payMoved?: string;
  /** Taken back from this cycle's goal saving / the safety net to cover going over — added to spending money. */
  covers?: { period: string; goal: number; safety: number; today?: { day: string; amount: number } };
  /** Spare spending money sent to the goal by the weekly sweep, per pay month (period key → amount). */
  swept?: Record<string, number>;
  /** HeyKip Plus's bill changed by itself (added, new price, ended): what Kip tells them on Home, until "Got it". */
  plusNote?: import('@/lib/plusBill').PlusNote;
  /** More goals (Plus): how the goal saving is split, in pin order. Missing = all to the first goal. */
  goals?: { id: string; amount: number }[];
  /** Rent's due day and reminder (without one, rent is due on payday and has no reminder). */
  rentDue?: { day: number; remind: Remind };
};

/** Living costs + fun (+ learning and giving) as categories. */
function categories(i: Inputs, r: Result, style: BudgetStyle): { key: CatKey; amount: number }[] {
  const L = fitLiving(i); // never more than the pay leaves after rent and bills
  if (style === 'savefirst') return [{ key: 'spend_freely', amount: r.living + r.fun + r.learn + r.give }];
  const shopping = Math.floor(r.fun / 2 / 10) * 10;
  return [
    { key: 'food', amount: L.food },
    { key: 'transport', amount: L.transport },
    { key: 'health_beauty', amount: L.health },
    { key: 'other', amount: L.household },
    { key: 'shopping', amount: shopping },
    { key: 'fun', amount: r.fun - shopping },
    ...(r.learn ? [{ key: 'learning' as const, amount: r.learn }] : []),
    ...(r.give ? [{ key: 'giving' as const, amount: r.give }] : []),
  ];
}

export function monthFrom(inputs: Inputs, style: BudgetStyle, goalPerMonth: number | null, payday: number | null, safetyTarget: number): MonthBudget {
  const r = splitMonth(inputs, style, goalPerMonth);
  return {
    v: 2,
    style,
    inputs,
    goalPerMonth,
    income: Math.round(inputs.income),
    payday,
    alwaysFreedTo: null,
    goal: { title: inputs.goal.title || 'Savings', amount: r.goal, isSafetyNet: inputs.goal.type === 'emergency' },
    safety: { amount: r.net + r.invest, target: safetyTarget },
    goalExtra: 0,
    bills: { rent: inputs.rent, guess: inputs.bills },
    spend: categories(inputs, r, style),
  };
}

/** Switch money style: re-plan from the same numbers, keeping the bills you added (Netflix, gym…) and what this
 *  month already has (bills marked paid, the payday move, the goal split). A new style starts from Kip's amount for
 *  the goal unless `goalPerMonth` says otherwise. */
export function withStyle(m: MonthBudget, style: BudgetStyle, goalPerMonth: number | null = m.goalPerMonth): MonthBudget {
  let next = monthFrom(m.inputs, style, goalPerMonth, m.payday, m.safety.target);
  for (const { name, amount, ...extra } of m.bills.items ?? []) next = addBill(next, name, amount, extra).month;
  for (const own of m.spend.filter((x) => isCustom(x.key))) next = keepOwn(next, own);
  return { ...next, ...keepOnReplan(m) };
}

/** Its own line in the month: `amount` a month, taken from `from` (never more than `from` has), so the month still adds
 *  up and each day stays the same. */
export function addToMonth(m: MonthBudget, key: CustomCat, amount: number, from: string): MonthBudget {
  const src = m.spend.find((s) => s.key === from);
  const take = Math.max(0, Math.min(amount, src?.amount ?? 0));
  const spend = m.spend.map((s) => (s.key === from ? { ...s, amount: s.amount - take } : s)).filter((s) => s.key !== key);
  return { ...m, spend: [...spend, { key, amount: take }] };
}

/** Which category a new one's money comes from by default: wants from shopping or fun, needs from household. */
export function defaultFrom(m: MonthBudget, need: boolean): string {
  const order = need ? ['other', 'food', 'spend_freely'] : ['shopping', 'fun', 'spend_freely', 'other'];
  return order.find((k) => (m.spend.find((s) => s.key === k)?.amount ?? 0) > 0) ?? m.spend[0]?.key ?? 'other';
}

/** A re-plan keeps the person's own categories at the same amount, taken from where a new one's money would come
 *  from (wants: shopping, then fun; needs: household, then food) — never more than is there, so it still adds up. */
function keepOwn(m: MonthBudget, own: { key: CatKey; amount: number }): MonthBudget {
  const need = CATEGORY[own.key]?.need ?? false;
  const order: CatKey[] = need ? ['other', 'food', 'spend_freely'] : ['shopping', 'fun', 'spend_freely', 'other'];
  let left = own.amount;
  let spend = m.spend.filter((x) => x.key !== own.key);
  for (const k of order) {
    if (left <= 0) break;
    spend = spend.map((x) => {
      if (x.key !== k || left <= 0) return x;
      const take = Math.min(left, x.amount);
      left -= take;
      return { ...x, amount: x.amount - take };
    });
  }
  return { ...m, spend: [...spend, { key: own.key, amount: own.amount - left }] };
}

/** A bill ticked paid: its key (rent / item:<name>), name, amount and the day (YYYY-MM-DD, the phone's time). */
/** actual: what a changing bill really came to this time, when it wasn't the plan's amount. */
export type PaidEntry = { key: string; name: string; amount: number; on: string; actual?: number };

const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * The paid-bill history after ticking `key` paid (or unticking it): a tick adds today's entry, an untick takes back
 * this cycle's entry for that bill (a mistaken tap leaves no trace). At most 80 entries, none older than 400 days.
 */
export function withPaidLog(m: MonthBudget, key: string, paid: boolean, cycleStart: Date, now = new Date(), actual?: number): PaidEntry[] {
  const since = dayOf(new Date(now.getTime() - 400 * 86_400_000));
  let log = (m.paidLog ?? []).filter((e) => e.on >= since);
  const start = dayOf(cycleStart);
  if (paid) {
    if (!log.some((e) => e.key === key && e.on >= start)) {
      const item = key.startsWith('item:') ? (m.bills.items ?? []).find((b) => `item:${b.name}` === key) : null;
      const amount = key === 'rent' ? m.bills.rent : item ? (item.yearly ? item.yearly.total : item.amount) : 0;
      const real = actual !== undefined && Math.round(actual) !== amount ? { actual: Math.max(0, Math.round(actual)) } : {};
      if (key === 'rent' || item) log = [...log, { key, name: key === 'rent' ? 'rent' : item!.name, amount, on: dayOf(now), ...real }];
    }
  } else {
    const i = log.map((e) => e.key === key && e.on >= start).lastIndexOf(true);
    if (i >= 0) log = log.filter((_, j) => j !== i);
  }
  return log.slice(-80);
}

/**
 * Changing bills this pay cycle: what the plan set aside minus what they really came to. Above 0 = money back to this
 * month's spending; below 0 = the extra comes out of it. Only bills paid since `cycleStart` with a real amount count.
 */
export function billDiffSince(m: MonthBudget | null, cycleStart: Date): number {
  if (!m?.paidLog) return 0;
  const start = dayOf(cycleStart);
  return m.paidLog.filter((e) => e.on >= start && e.actual !== undefined).reduce((a, e) => a + (e.amount - e.actual!), 0);
}

/** What any re-plan keeps: the "always" choice, bills marked paid, this cycle's payday move, covers, the goal split. */
export const keepOnReplan = (m: MonthBudget) => ({
  alwaysFreedTo: m.alwaysFreedTo,
  ...(m.paid ? { paid: m.paid } : {}),
  ...(m.paidLog ? { paidLog: m.paidLog } : {}),
  ...(m.payMoved ? { payMoved: m.payMoved } : {}),
  ...(m.covers ? { covers: m.covers } : {}),
  ...(m.goals ? { goals: m.goals } : {}),
  ...(m.rentDue ? { rentDue: m.rentDue } : {}),
});

const round10 = (n: number) => Math.round(n / 10) * 10;

/** Split an amount by shares, in ฿10 steps, so the parts add up exactly. */
function splitBy(total: number, shares: [CatKey, number][]): { key: CatKey; amount: number }[] {
  const sum = shares.reduce((a, [, s]) => a + s, 0) || 1;
  const parts = shares.map(([key, s]) => ({ key, amount: Math.floor((total * s) / sum / 10) * 10 }));
  const rest = total - parts.reduce((a, p) => a + p.amount, 0);
  if (parts.length) parts[0].amount += rest;
  return parts;
}

export const savingTotal = (m: MonthBudget) => m.goal.amount + m.goalExtra + m.safety.amount;
export const billsTotal = (m: MonthBudget) => m.bills.rent + m.bills.guess + (m.bills.items ?? []).reduce((a, b) => a + b.amount, 0);
export const spendingTotal = (m: MonthBudget) => m.spend.reduce((a, s) => a + s.amount, 0);
/**
 * Does the plan fit the pay? (approved 30 Nov) planned = saving + bills + spending budgets. overPay = how much the plan is
 * more than the pay; billsOver = how much bills alone are more than the pay. Null when there's no pay to compare with.
 */
export function planFit(m: MonthBudget) {
  if (!(m.income > 0)) return null;
  const saving = savingTotal(m);
  const bills = billsTotal(m);
  const spending = spendingTotal(m);
  const planned = saving + bills + spending;
  return { income: m.income, saving, bills, spending, planned, overPay: Math.max(0, planned - m.income), billsOver: Math.max(0, bills - m.income) };
}
export const dailyOf = (m: MonthBudget) => Math.floor(spendingTotal(m) / 30 / 10) * 10;

export type FreedTo = 'goal' | 'food' | 'transport' | 'fun';

/** A budget went down: the freed money goes to the goal, food, transport or fun money — never to bills. */
export function lowerBudget(m: MonthBudget, key: CatKey, to: number, dest: FreedTo): MonthBudget {
  const cur = m.spend.find((s) => s.key === key)?.amount ?? 0;
  const freed = Math.max(0, cur - to);
  const spend = m.spend.map((s) => (s.key === key ? { ...s, amount: to } : s));
  if (dest === 'goal') return { ...m, spend, goalExtra: m.goalExtra + freed };
  const target: CatKey = dest === 'fun' ? (spend.some((s) => s.key === 'fun') ? 'fun' : 'spend_freely') : dest;
  if (!spend.some((s) => s.key === target)) return { ...m, spend, goalExtra: m.goalExtra + freed };
  return { ...m, spend: spend.map((s) => (s.key === target ? { ...s, amount: s.amount + freed } : s)) };
}

// ---------- a new bill (YouTube Premium, a gym, a phone instalment…) ----------
//
// Kip's bill guess exists for exactly this: bills it hasn't seen yet. So a new bill comes out of the guess first —
// often nothing else changes. Beyond the guess: fun money pays (shopping, fun), then the goal slows down.
// Living costs and the safety net are left alone.

export type BillImpact = { month: MonthBudget; fromGuess: number; fromFun: number; fromGoal: number; fromLiving: number; living: { key: CatKey; amount: number }[]; short: number };

const FUN_KEYS: CatKey[] = ['shopping', 'fun', 'spend_freely', 'learning', 'giving'];
/** Money that can pay for a new bill: fun money, and the person's own categories that are wants. */
const isFunKey = (k: CatKey) => FUN_KEYS.includes(k) || (isCustom(k) && CATEGORY[k]?.need === false);

/** A name no other bill has (two "Netflix" would share a key): the second becomes "Netflix 2". */
export function uniqueBillName(m: MonthBudget, name: string, except = -1): string {
  const taken = new Set((m.bills.items ?? []).filter((_, i) => i !== except).map((b) => b.name.trim().toLowerCase()));
  const base = name.trim();
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
}

/** Living money a bill can take from as a last resort: food, transport, household (never health or the safety net). */
const LIVING_KEYS: CatKey[] = ['food', 'transport', 'other'];

/** Take `want` from these budgets in proportion (฿10 steps), never below ฿0; rounding leftovers go where there's room. */
function cutInProportion(list: { key: CatKey; amount: number }[], want: number): Map<CatKey, number> {
  const pool = list.reduce((a, s) => a + s.amount, 0);
  const cut = new Map<CatKey, number>();
  let got = 0;
  for (const s of list) {
    const c = Math.max(0, Math.min(s.amount, round10((want * s.amount) / pool), want - got));
    cut.set(s.key, c);
    got += c;
  }
  for (const s of list) {
    if (got >= want) break;
    const more = Math.min(s.amount - (cut.get(s.key) ?? 0), want - got);
    cut.set(s.key, (cut.get(s.key) ?? 0) + more);
    got += more;
  }
  return cut;
}

/**
 * `living`: when the guess, fun money and the goal still aren't enough, the rest comes out of food, transport and
 * household in proportion (approved 30 Nov for editing a bill: a real bill is a fact, so the plan bends rather than
 * refusing it). Off by default, so a new bill still only takes from the guess, fun and the goal.
 */
export function addBill(m: MonthBudget, name: string, amount: number, extra: Omit<BillItem, 'name' | 'amount'> = {}, opts: { living?: boolean } = {}): BillImpact {
  name = uniqueBillName(m, name);
  let left = Math.max(0, Math.round(amount));
  const fromGuess = Math.min(left, m.bills.guess);
  left -= fromGuess;
  // Fun money, in proportion, down to zero (a bill is a must; fun bends).
  const fun = m.spend.filter((s) => isFunKey(s.key) && s.amount > 0);
  const fromFun = Math.min(left, fun.reduce((a, s) => a + s.amount, 0));
  const cut = fromFun > 0 ? cutInProportion(fun, fromFun) : new Map<CatKey, number>();
  left -= fromFun;
  const goalHave = m.goal.amount + m.goalExtra;
  const fromGoal = Math.min(left, goalHave);
  left -= fromGoal;
  const extraCut = Math.min(fromGoal, m.goalExtra);
  // Last: living money, only when asked for.
  const liv = opts.living ? m.spend.filter((s) => LIVING_KEYS.includes(s.key) && s.amount > 0) : [];
  const fromLiving = Math.min(left, liv.reduce((a, s) => a + s.amount, 0));
  const livCut = fromLiving > 0 ? cutInProportion(liv, fromLiving) : new Map<CatKey, number>();
  left -= fromLiving;
  for (const [k, v] of livCut) cut.set(k, (cut.get(k) ?? 0) + v);
  return {
    month: {
      ...m,
      bills: { ...m.bills, guess: m.bills.guess - fromGuess, items: [...(m.bills.items ?? []), { ...extra, name, amount }] },
      spend: m.spend.map((s) => ({ ...s, amount: s.amount - (cut.get(s.key) ?? 0) })),
      goalExtra: m.goalExtra - extraCut,
      goal: { ...m.goal, amount: m.goal.amount - (fromGoal - extraCut) },
    },
    fromGuess,
    fromFun,
    fromGoal,
    fromLiving,
    living: liv.map((s) => ({ key: s.key, amount: livCut.get(s.key) ?? 0 })).filter((x) => x.amount > 0),
    short: left,
  };
}

/**
 * Kip's bill guess, changed by hand (approved mockup). Raising it takes the extra like a real bill (fun money, then
 * the goal — never the guess itself); lowering it gives the difference to the goal this month. Null = doesn't fit.
 */
export function setGuess(m: MonthBudget, to: number): { month: MonthBudget; fromFun: number; fromGoal: number; freed: number } | null {
  const want = Math.max(0, Math.round(to));
  const d = want - m.bills.guess;
  if (d <= 0) return { month: { ...m, bills: { ...m.bills, guess: want }, goalExtra: m.goalExtra - d }, fromFun: 0, fromGoal: 0, freed: -d };
  const r = addBill({ ...m, bills: { ...m.bills, guess: 0 } }, '\u0000guess', d);
  if (r.short > 0) return null;
  const items = (r.month.bills.items ?? []).filter((b) => b.name !== '\u0000guess');
  return { month: { ...r.month, bills: { ...r.month.bills, items, guess: want } }, fromFun: r.fromFun, fromGoal: r.fromGoal, freed: 0 };
}

/** Remove a bill: the money goes back the way it came — goal first, then fun, then the guess. */
export function removeBill(m: MonthBudget, index: number): MonthBudget {
  const items = [...(m.bills.items ?? [])];
  const [bill] = items.splice(index, 1);
  if (!bill) return m;
  // A bill bigger than everything it could take from left the month short; only the money it really took comes back.
  const short = Math.max(0, billsTotal(m) + savingTotal(m) + spendingTotal(m) - m.income);
  return { ...m, bills: { ...m.bills, items }, goalExtra: m.goalExtra + bill.amount - Math.min(bill.amount, short) };
}

/** A budget went up: take a little from each other category, in proportion. Never from bills, the goal or the safety net. */
/** Living-cost categories Kip won't push below a realistic floor when taking money for another category. */
const FLOOR: Partial<Record<CatKey, number>> = { food: 4500, transport: 1000, health_beauty: 500, other: 500 };

/** A budget went up: take from fun money first (shopping, fun, learning, giving, their own wants), in proportion.
 *  Only if that isn't enough, take from living costs — never below their realistic floor.
 *  Never from bills, the goal, the safety net or their own needs. */
export function takePlan(m: MonthBudget, key: CatKey, to: number): { from: CatKey; was: number; now: number }[] {
  const cur = m.spend.find((s) => s.key === key)?.amount ?? 0;
  let left = Math.max(0, to - cur);
  const cuts = new Map<CatKey, number>();
  const takeFrom = (keys: { key: CatKey; spare: number }[]) => {
    const pool = keys.reduce((a, k) => a + k.spare, 0);
    if (pool <= 0 || left <= 0) return;
    const want = Math.min(left, pool);
    let got = 0;
    keys.forEach((k, i) => {
      const cut = i === keys.length - 1 ? Math.min(k.spare, want - got) : Math.min(k.spare, round10((want * k.spare) / pool));
      cuts.set(k.key, (cuts.get(k.key) ?? 0) + cut);
      got += cut;
    });
    left -= got;
  };
  // The person's own needs (cat food, medicine…) are never cut to pay for something else: Kip doesn't know their floor.
  const others = m.spend.filter((s) => s.key !== key && !(isCustom(s.key) && CATEGORY[s.key]?.need !== false));
  takeFrom(others.filter((s) => !(s.key in FLOOR)).map((s) => ({ key: s.key, spare: s.amount })));
  takeFrom(others.filter((s) => s.key in FLOOR).map((s) => ({ key: s.key, spare: Math.max(0, s.amount - (FLOOR[s.key] ?? 0)) })));
  return others.filter((s) => cuts.get(s.key)).map((s) => ({ from: s.key, was: s.amount, now: s.amount - (cuts.get(s.key) ?? 0) }));
}

export function raiseBudget(m: MonthBudget, key: CatKey, to: number): MonthBudget {
  const cuts = takePlan(m, key, to);
  const cur = m.spend.find((s) => s.key === key)?.amount ?? 0;
  const got = cuts.reduce((a, c) => a + (c.was - c.now), 0);
  return {
    ...m,
    spend: m.spend.map((s) => (s.key === key ? { ...s, amount: cur + got } : { ...s, amount: cuts.find((c) => c.from === s.key)?.now ?? s.amount })),
  };
}
