// Talk to Kip: what we send to the server (the person's month as plain numbers) and the money maths the app
// does itself — the AI only understands words; every baht figure comes from here.
import { CATEGORY, ownList, planFit, spendingTotal, type CatKey, type MonthBudget } from '@/lib/budget';
import { budgetKey, monthNumbers, type Spent } from '@/lib/home';
import { getLang, t } from '@/lib/i18n';
import type { Icon3D } from '@/lib/icons3d';
import { CAT_ICON3D } from '@/lib/icons3d';
import { baht } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import type { AgentOp, FixOp } from '@/lib/agent';
import type { KipKnows } from '@/lib/kipknows';

/** Every category key the server can return (the database's categories). */
export type DbCat = 'food' | 'transport' | 'shopping' | 'fun' | 'health_beauty' | 'home_bills' | 'travel' | 'family_pets' | 'giving' | 'learning' | 'installments' | 'other' | `c_${string}`;
/** Money in: the database's income categories ('other' is shared with spending). */
export type InCat = 'pay' | 'side_gigs' | 'gifts' | 'other';
export type LogItem = { name: string; amount: number; category: DbCat; money?: 'in' | 'out'; /** another day they named (YYYY-MM-DD) */ day?: string };
export type InItem = { name: string; amount: number; category: InCat; money: 'in'; day?: string };
export const isIn = (it: LogItem | InItem): it is InItem => it.money === 'in';
export type KipReply = {
  kind: 'log' | 'buy' | 'answer' | 'change' | 'fix' | 'slips' | 'find';
  reply: string;
  /** 2–3 things they might ask next, shown as chips under Kip's answer ("ถามต่อ"). */
  next?: string[];
  /** kind=find: what to look for in everything they logged (the app searches and answers from the real rows). */
  find?: { words: string[]; from?: string; to?: string };
  /** kind=slips: the days to read slips for (YYYY-MM-DD, Thai time, both included). */
  slips?: { from: string; to: string };
  /** Kip messages left today (after this one), from the server */
  left?: number;
  items?: (LogItem | InItem)[];
  buy?: LogItem;
  ops?: AgentOp[];
  fixes?: FixOp[];
  /** Talking out loud: the answer already spoken by the server (one trip) — audio, or why there's none. */
  voice?: Spoken;
};
export type Spoken = { audio?: string; left?: number; said?: 'limit' | 'off' };

/** Category names, translated each time they're read. */
export const DB_CAT_NAME: Record<DbCat, string> = {
  // (the person's own categories are added by customCats.ts)
  get food() {
    return t('Food');
  },
  get transport() {
    return t('Transport');
  },
  get shopping() {
    return t('Shopping');
  },
  get fun() {
    return t('Fun');
  },
  get health_beauty() {
    return t('Health & beauty');
  },
  get home_bills() {
    return t('Rent & bills');
  },
  get travel() {
    return t('Travel');
  },
  get family_pets() {
    return t('Family & pets');
  },
  get giving() {
    return t('Giving');
  },
  get learning() {
    return t('Learning');
  },
  get installments() {
    return t('Installments');
  },
  // Same name as the budget it counts against (8 Dec: "Other" here vs "Household & other" on Budgets confused ก้อย).
  get other() {
    return t('Household & other');
  },
};
export function dbCatIcon(c: DbCat): Icon3D {
  const extra: Partial<Record<DbCat, Icon3D>> = { home_bills: 'house', travel: 'plane', family_pets: 'pet', installments: 'bill' };
  return extra[c] ?? (c in CAT_ICON3D ? CAT_ICON3D[c as CatKey] : 'bill');
}

export const IN_CAT_NAME: Record<InCat, string> = {
  get pay() {
    return t('Pay');
  },
  get side_gigs() {
    return t('Side gig');
  },
  get gifts() {
    return t('Gift');
  },
  get other() {
    return t('Other money in');
  },
};
const IN_ICON: Record<InCat, Icon3D> = { pay: 'income', side_gigs: 'phone', gifts: 'gift', other: 'income' };
export const inCatIcon = (c: InCat): Icon3D => IN_ICON[c] ?? 'income';

/**
 * What money coming in means for the plan. The plan already runs on the usual pay, so pay is "in", not extra;
 * only pay above the usual amount, and anything that isn't pay, is extra. Today's money never changes either way.
 */
export function incomeNotes(items: InItem[], month: MonthBudget | null) {
  const usual = month?.income ?? 0;
  const pay = items.filter((i) => i.category === 'pay').reduce((a, i) => a + i.amount, 0);
  const payExtra = usual > 0 ? Math.max(0, pay - usual) : 0;
  const notes = items.map((i) => {
    if (i.category !== 'pay') return { text: t('extra, not in your plan'), extra: true };
    if (usual <= 0) return { text: t('pay'), extra: false };
    if (pay < usual) return { text: t('part of this month’s pay — {amount} still to come', { amount: baht(usual - pay) }), extra: false };
    if (payExtra > 0) return { text: t('{amount} more than usual — that part is extra', { amount: baht(payExtra) }), extra: true };
    return { text: t('this month’s pay is in'), extra: false };
  });
  const others = items.filter((i) => i.category !== 'pay');
  const extra = payExtra + others.reduce((a, i) => a + i.amount, 0);
  // Where the extra mostly came from, for the goal's history.
  const parts: [string, number][] = [
    ['bonus', payExtra],
    ['side', others.filter((i) => i.category === 'side_gigs').reduce((a, i) => a + i.amount, 0)],
    ['gift', others.filter((i) => i.category === 'gifts').reduce((a, i) => a + i.amount, 0)],
    ['other', others.filter((i) => i.category === 'other').reduce((a, i) => a + i.amount, 0)],
  ];
  const from = parts.sort((a, b) => b[1] - a[1])[0][0] as 'bonus' | 'side' | 'gift' | 'other';
  return { notes, extra, from };
}

/** YYYY-MM-DD in the phone's own time (Thailand for HeyKip's people). */
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The month as numbers Kip may quote. */
export function kipContext(
  month: MonthBudget | null,
  spent: Spent,
  goal: { name: string; arrives: string | null } | null,
  name?: string | null,
  extra: { goalSaved?: number; recent?: { ref: string; name: string; amount: number; category: string; day: string }[] } & Partial<KipKnows> = {},
) {
  if (!month) return { language: getLang() };
  const n = monthNumbers(month, spent);
  return {
    language: getLang(),
    name: name ?? undefined,
    // Dates for "this month", "since payday", "last week" (Kip's slip reading needs real days).
    today: ymd(new Date()),
    payMonthStart: ymd(n.P.start),
    usualPayPerMonth: month.income,
    // The plan is bigger than the pay (Home shows it in orange): Kip starts there, never with a daily amount.
    ...(() => {
      const f = planFit(month);
      return f && f.overPay > 0 ? { planOverPay: f.overPay, billsOverPay: f.billsOver, plannedTotal: f.planned, billsTotal: f.bills } : {};
    })(),
    leftToday: n.leftToday,
    leftThisMonth: n.leftMonth,
    daysLeft: n.P.daysLeft,
    dailyBudget: n.dailyToday,
    paceThisMonth: n.pace > 0 ? `${n.pace} baht faster than plan` : `${-n.pace} baht under plan`,
    goal: goal ? { name: goal.name, arrives: goal.arrives, perMonth: month.goal.amount + month.goalExtra, savedSoFar: extra.goalSaved } : undefined,
    categories: month.spend.map((s) => ({ key: s.key, name: CATEGORY[s.key].name, budget: s.amount, spent: spent.byCat[s.key] ?? 0, left: Math.max(0, s.amount - (spent.byCat[s.key] ?? 0)) })),
    rent: month.bills.rent,
    bills: (month.bills.items ?? []).map((b) => ({ name: b.name, perMonth: b.amount, ...(b.yearly ? { yearly: b.yearly.total, due: b.yearly.due } : {}) })),
    // Their own categories ("Create your own"): Kip logs into these when what they said fits.
    own: ownList(),
    saving: { goal: month.goal.amount + month.goalExtra, safetyNet: month.safety.amount, goalKind: goal && goal.arrives === null ? 'monthly' : 'dated' },
    ...extra,
  };
}

/** What this build can show, so the server only uses kinds it knows (older builds send nothing). */
const KIP_CAN = ['find', 'less_goal', 'next', 'money', 'findall'];

export async function askKip(
  text: string,
  context: object,
  history: { me: string; kip: string }[] = [],
  /** They're talking out loud: Kip answers in one or two short spoken sentences. */
  voice = false,
): Promise<{ ok: true; reply: KipReply } | { ok: false; reason: 'plus' | 'consent' | 'nokey' | 'busy' | 'offline' | 'limit' }> {
  const { data, error } = await supabase.functions.invoke('kip', { body: { text, context, history, voice, speak: voice, can: KIP_CAN } });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 402) return { ok: false, reason: 'plus' };
    if (status === 403) return { ok: false, reason: 'consent' };
    if (status === 429) return { ok: false, reason: 'limit' };
    if (status === 503) return { ok: false, reason: 'nokey' };
    if (status === undefined) return { ok: false, reason: 'offline' };
    return { ok: false, reason: 'busy' };
  }
  if (!data || typeof data !== 'object' || !('kind' in data)) return { ok: false, reason: 'busy' };
  return { ok: true, reply: data as KipReply };
}

// ---------- "Can I buy this?" ----------

export type BuyPlan =
  | { fits: true; key: CatKey | 'bills'; left: number; moves: [] }
  | { fits: true; key: CatKey; left: number; moves: { from: CatKey; amount: number; leftAfter: number; tight: boolean }[] }
  | { fits: false; key: CatKey | 'bills'; left: number; short: number };

/**
 * Can this purchase fit this month without touching savings? First from its own budget's unspent money,
 * then borrowed from other budgets' spare money: fun-type budgets first (all their unspent money),
 * then everyday ones (only what's above pace, so food and transport still last the month).
 */
export function buyPlan(month: MonthBudget, spent: Spent, item: LogItem): BuyPlan {
  const key = budgetKey(item.category, month);
  const n = monthNumbers(month, spent);
  const share = n.P.total ? n.P.daysLeft / n.P.total : 0;
  const leftOf = (k: CatKey) => Math.max(0, (month.spend.find((s) => s.key === k)?.amount ?? 0) - (spent.byCat[k] ?? 0));
  if (key === 'bills') return { fits: true, key, left: 0, moves: [] };
  const left = leftOf(key);
  if (item.amount <= left) return { fits: true, key, left: left - item.amount, moves: [] };

  let need = item.amount - left;
  const everyday: CatKey[] = ['food', 'transport', 'health_beauty', 'other'];
  const others = month.spend.filter((s) => s.key !== key);
  const rounds = [
    others.filter((s) => !everyday.includes(s.key)).map((s) => ({ key: s.key, spare: leftOf(s.key) })),
    others.filter((s) => everyday.includes(s.key)).map((s) => ({ key: s.key, spare: Math.max(0, Math.floor((leftOf(s.key) - s.amount * share) / 10) * 10) })),
  ];
  const take = new Map<CatKey, number>();
  for (const round of rounds) {
    const pool = round.reduce((a, r) => a + r.spare, 0);
    if (need <= 0 || pool <= 0) continue;
    const want = Math.min(need, pool);
    let got = 0;
    round
      .filter((r) => r.spare > 0)
      .forEach((r, i, arr) => {
        const cut = i === arr.length - 1 ? Math.min(r.spare, want - got) : Math.min(r.spare, Math.round((want * r.spare) / pool / 10) * 10);
        take.set(r.key, (take.get(r.key) ?? 0) + cut);
        got += cut;
      });
    need -= got;
  }
  if (need > 0) return { fits: false, key, left, short: need };
  const moves = [...take.entries()]
    .filter(([, a]) => a > 0)
    .map(([from, amount]) => {
      const leftAfter = leftOf(from) - amount;
      const budget = month.spend.find((s) => s.key === from)?.amount ?? 0;
      return { from, amount, leftAfter, tight: leftAfter < budget * share * 0.6 };
    })
    .sort((a, b) => b.amount - a.amount);
  return { fits: true, key, left: 0, moves };
}

/** Apply a buy plan to the month: the item's budget grows by what's borrowed, the others shrink. Totals stay the same. */
export function applyBuy(month: MonthBudget, plan: BuyPlan): MonthBudget {
  if (!plan.fits || plan.moves.length === 0 || plan.key === 'bills') return month;
  const got = plan.moves.reduce((a, m) => a + m.amount, 0);
  const spend = month.spend.map((s) => {
    if (s.key === plan.key) return { ...s, amount: s.amount + got };
    const m = plan.moves.find((x) => x.from === s.key);
    return m ? { ...s, amount: s.amount - m.amount } : s;
  });
  const next = { ...month, spend };
  if (spendingTotal(next) !== spendingTotal(month)) return month; // never change the month's total
  return next;
}
