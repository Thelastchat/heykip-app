import { baht } from '@/lib/money';

// Kip's notes are translated, but i18n is loaded lazily so this money engine still runs in plain Node
// (scripts/check-plans.ts), where the app's language code can't load — there the notes stay English.
let tr: ((en: string, vars?: Record<string, string | number>) => string) | null | undefined;
function t(en: string, vars?: Record<string, string | number>): string {
  if (tr === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      tr = require('./i18n').t;
    } catch {
      tr = null;
    }
  }
  return tr ? tr(en, vars) : en.replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
}
// Kip's money brain — v2. Realistic first, goal-first second.
//
// The order money is planned in, every month:
//   1. Fixed costs you told Kip about: rent + other bills (phone, internet, electricity, instalments).
//   2. Living costs nobody can skip: food, getting around, health & personal, household bits.
//      Kip never plans these below a realistic floor for one person in Thailand.
//   3. A safety net: always something (5% of income, at least ฿500) until it holds 3 months of 1 + 2.
//      Thai banks advise 3–6 months; 3 is the first milestone.
//   4. Your goal.
//   5. Fun money: shopping, going out, treats. Kip keeps some, always — a plan you hate is a plan you quit.
//
// If a goal can't fit by its date, Kip never shows an impossible plan. It says so and works out
// what is possible: a later date, or how much you'd have by your date.

export type GoalType = 'trip' | 'gadget' | 'car' | 'home' | 'emergency' | 'monthly';
export type Style = 'kip' | '503020' | 'jars' | 'savefirst';

export type Inputs = {
  income: number; // per month (salary, or a slow month for changing income)
  rent: number;
  bills: number; // other fixed bills
  /** extra = side money expected before the goal date (a bonus, or side work for a while) — counted toward the goal. */
  goal: { type: GoalType; title: string; target: number; saved: number; months: number | null; monthly: number | null; extra?: number };
  living?: Partial<Living>; // the person's own numbers, when they change Kip's
};

export type Living = { food: number; transport: number; health: number; household: number };

/** What's still to come from pay: the goal, minus what's saved and any side money expected before the date. */
export const goalNeed = (i: Inputs) => Math.max(0, i.goal.target - i.goal.saved - (i.goal.extra ?? 0));

const r10 = (n: number) => Math.round(n / 10) * 10;
const r100 = (n: number) => Math.round(n / 100) * 100;
const f100 = (n: number) => Math.max(0, Math.floor(n / 100) * 100);

/** Realistic monthly living costs for one person. Floors from what things actually cost in Thailand;
 *  above the floor, people with more income spend a bit more (shares from the Commerce Ministry household survey).
 *  No rent = living with family (27 Nov): meals at home most days, so food starts lower (฿100 a day, still editable). */
export function living(income: number, atHome = false): Living {
  return {
    food: r100(Math.max(atHome ? 3000 : 4500, income * 0.18)), // ฿150/day minimum — two cheap meals and a drink; ฿100 at home
    transport: r100(Math.max(1000, income * 0.06)), // BTS/MRT/bus or motorbike fuel
    health: r100(Math.max(500, income * 0.03)), // pharmacy, toiletries, haircut
    household: r100(Math.max(500, income * 0.02)), // laundry, cleaning, small things for the room
  };
}
export const livingTotal = (l: Living) => l.food + l.transport + l.health + l.household;

/** Kip's realistic numbers, with anything the person changed on top. */
export const livingFor = (i: Inputs): Living => ({ ...living(i.income, i.rent === 0), ...i.living });

/** When pay can't cover rent, bills and realistic living costs (a student's ฿3,000, say), the plan still has to fit the
 *  pay: every living cost shrinks by the same share to what's really there (฿10 steps, rounding to food). Nothing is
 *  planned that isn't there — no saving, no fun money that month. Otherwise Kip's realistic numbers, unchanged. */
export function fitLiving(i: Inputs): Living {
  const L = livingFor(i);
  const room = Math.max(0, i.income - i.rent - i.bills);
  const total = livingTotal(L);
  if (total <= room) return L;
  const k = room / total;
  const f = (n: number) => Math.floor((n * k) / 10) * 10;
  const out = { food: f(L.food), transport: f(L.transport), health: f(L.health), household: f(L.household) };
  return { ...out, food: out.food + (room - livingTotal(out)) };
}
/** Pay doesn't cover rent, bills and realistic living costs: the plan covers the basics first, saving waits. */
export const isTight = (i: Inputs) => livingTotal(livingFor(i)) > Math.max(0, i.income - i.rent - i.bills);

/** Below these, a month isn't really liveable — Kip warns. */
export const LIVING_FLOOR: Living = { food: 4500, transport: 1000, health: 500, household: 500 };
/** The floor for this person: living with family (no rent) eats at home most days. */
export const floorFor = (i: Pick<Inputs, 'rent'>): Living => (i.rent === 0 ? { ...LIVING_FLOOR, food: 3000 } : LIVING_FLOOR);

/** Kip's guess for other bills (phone, internet, electricity, water) until it learns the real ones. */
export const billsGuess = (income: number) => r100(Math.max(1000, income * 0.05));

export function safetyNet(i: Inputs) {
  const monthlyCosts = i.rent + i.bills + livingTotal(livingFor(i));
  return {
    monthly: Math.max(500, r100(i.income * 0.05)),
    target: Math.max(10000, Math.round((3 * monthlyCosts) / 5000) * 5000), // 3 months of costs
  };
}

/** How much can go to the goal each month. comfortable = Kip's pick; most = the tightest Kip will plan. */
export function room(i: Inputs) {
  const costs = i.rent + i.bills + livingTotal(livingFor(i));
  const net = i.goal.type === 'emergency' ? 0 : safetyNet(i).monthly;
  const left = i.income - costs - net;
  const funComfy = Math.max(1500, i.income * 0.1);
  const funMin = Math.max(1000, i.income * 0.05);
  return { costs, net, left, comfortable: f100(left - funComfy), most: f100(left - funMin) };
}

export type Verdict =
  | { kind: 'doable'; perMonth: number; months: number } // fits comfortably
  | { kind: 'tight'; perMonth: number; months: number; funLeft: number } // fits, but fun money gets small
  | { kind: 'notByThen'; need: number; months: number; laterComfy: number; laterTight: number; byThen: number; perMonth: number }
  | { kind: 'noRoom'; short: number }; // costs already use up income

export function verdict(i: Inputs): Verdict {
  const R = room(i);
  if (R.most <= 0) return { kind: 'noRoom', short: -R.left + Math.max(1000, i.income * 0.05) };
  if (i.goal.type === 'monthly') {
    const m = i.goal.monthly ?? 0;
    if (m <= R.comfortable) return { kind: 'doable', perMonth: m, months: 12 };
    if (m <= R.most) return { kind: 'tight', perMonth: m, months: 12, funLeft: R.left - m };
    return { kind: 'notByThen', need: m, months: 12, laterComfy: 0, laterTight: 0, byThen: R.comfortable * 12, perMonth: R.comfortable };
  }
  const need = goalNeed(i);
  const months = i.goal.months ?? Math.ceil(need / Math.max(R.comfortable, 100));
  const per = Math.ceil(need / months / 100) * 100;
  if (per <= R.comfortable) return { kind: 'doable', perMonth: per, months };
  if (per <= R.most) return { kind: 'tight', perMonth: per, months, funLeft: R.left - per };
  return {
    kind: 'notByThen',
    need: per,
    months,
    laterComfy: Math.ceil(need / Math.max(R.comfortable, 100)),
    laterTight: Math.ceil(need / R.most),
    byThen: Math.min(need, R.comfortable * months),
    perMonth: R.comfortable,
  };
}

// ---------- money styles: same person, four ways to split the month ----------

export type Result = {
  style: Style;
  goal: number; // per month to the goal
  net: number; // per month to the safety net
  invest: number; // 6 Jars' freedom jar (after the safety net is full)
  fixed: number; // rent + bills
  living: number; // food, transport, health, household
  fun: number; // shopping, going out, treats
  learn: number;
  give: number;
  daily: number; // living + fun + learn + give, per day
  goalMonths: number | null; // months to reach the goal at this pace
  netMonths: number; // months until the safety net is full
  savedIn12: number; // goal + safety net (+ invest) after 12 months
  goalIn12: number; // of which: for the goal
  netIn12: number; // of which: safety net (+ invest)
  notes: string[];
};

export function plan(i: Inputs, style: Style, goalPerMonth?: number | null): Result {
  const L = livingTotal(fitLiving(i));
  const fixed = i.rent + i.bills;
  const S = safetyNet(i);
  const R = room(i);
  const isEmergency = i.goal.type === 'emergency';
  const need = i.goal.type === 'monthly' ? Infinity : goalNeed(i);
  const notes: string[] = [];
  let goal = 0,
    net = isEmergency ? 0 : S.monthly,
    invest = 0,
    learn = 0,
    give = 0;

  const v = verdict(i);
  const kipGoal = goalPerMonth ?? (v.kind === 'doable' || v.kind === 'tight' ? v.perMonth : v.kind === 'notByThen' ? v.perMonth : 0);

  switch (style) {
    case 'kip':
      goal = Math.min(kipGoal, Math.max(0, R.most));
      break;
    case 'savefirst': {
      // Pay yourself first: the most Kip will plan leaves on payday; everything else is one pot.
      // A monthly goal keeps its amount — the extra goes to the safety net, so this style always saves the most.
      const most = Math.max(0, R.most);
      if (i.goal.type === 'monthly') {
        goal = Math.min(kipGoal, most);
        net += most - goal;
      } else {
        goal = Math.min(most, need);
        net += Math.max(0, most - goal); // anything the goal doesn't need still gets saved
      }
      notes.push(t('No categories — one pot for everything else.'));
      break;
    }
    case '503020': {
      const save = r100(i.income * 0.2);
      goal = Math.max(0, Math.min(save - net, Math.max(0, R.most)));
      // A monthly goal is a promise of a set amount (e.g. ฿1,000 to Mom): keep it, the rest of the 20% goes to the safety net.
      if (i.goal.type === 'monthly' && goal > kipGoal) {
        net += goal - kipGoal;
        goal = kipGoal;
      }
      if (i.goal.type === 'monthly' && goal < kipGoal) notes.push(t('20% for saving leaves {goal} a month for your goal, not {want}.', { goal: baht(goal), want: baht(kipGoal) }));
      if (fixed + L > i.income * 0.5) notes.push(t('Your needs are {pct}% of income, not 50% — so the fun part is smaller than “30”.', { pct: Math.round(((fixed + L) / i.income) * 100) }));
      break;
    }
    case 'jars': {
      // 55 necessities · 10 play · 10 learning · 5 giving · 10 long-term saving (goal) · 10 freedom (safety net, then investing)
      learn = r100(i.income * 0.1);
      give = r100(i.income * 0.05);
      goal = Math.min(r100(i.income * 0.1), Math.max(0, R.most));
      net = isEmergency ? 0 : Math.max(net, r100(i.income * 0.1));
      if (i.goal.type === 'monthly' && goal > kipGoal) {
        net += goal - kipGoal; // keep the promised monthly amount; the rest of the jar is extra safety
        goal = kipGoal;
      }
      if (i.goal.type === 'monthly' && goal < kipGoal) notes.push(t('The saving jar holds {goal} a month for your goal, not {want}.', { goal: baht(goal), want: baht(kipGoal) }));
      if (isEmergency) goal = Math.min(r100(i.income * 0.2), Math.max(0, R.most));
      const necessities = i.income * 0.55;
      if (fixed + L > necessities) notes.push(t('Rent, bills and living need {pct}%, not 55% — taken from play first.', { pct: Math.round(((fixed + L) / i.income) * 100) }));
      break;
    }
  }
  if (goalPerMonth !== undefined && goalPerMonth !== null) goal = Math.min(goalPerMonth, Math.max(0, i.income - fixed - L - net), need);
  let fun = i.income - fixed - L - goal - net - invest - learn - give;
  // Fun never drops below its minimum (plans with no fun get abandoned): trim learning/giving first,
  // then the extra saving. Only if that's not enough does the goal slow down.
  const funFloor = Math.min(funMinimum(i.income), Math.max(0, R.left + net - (isEmergency ? 0 : S.monthly)));
  for (const cut of ['learn', 'give', 'net'] as const) {
    if (fun >= funFloor) break;
    const floor = cut === 'net' && !isEmergency ? S.monthly : 0;
    const have = cut === 'learn' ? learn : cut === 'give' ? give : net;
    const take = Math.max(0, Math.min(funFloor - fun, have - floor));
    if (cut === 'learn') learn -= take;
    if (cut === 'give') give -= take;
    if (cut === 'net') net -= take;
    fun += take;
  }
  if (fun < funFloor && goalPerMonth == null) {
    const take = Math.min(goal, funFloor - fun);
    goal -= take;
    fun += take;
  }
  if (fun < 0) {
    goal = Math.max(0, goal + fun);
    fun = 0;
  }
  // Never plan money that isn't there: when rent, bills and living leave less than the usual safety-net amount,
  // giving, learning and the safety net shrink to what's actually left (living costs stay realistic).
  let over = fixed + L + goal + net + invest + learn + give + fun - i.income;
  if (over > 0) {
    const g = Math.min(give, over);
    give -= g;
    over -= g;
    const l = Math.min(learn, over);
    learn -= l;
    over -= l;
    const v = Math.min(invest, over);
    invest -= v;
    over -= v;
    net -= Math.min(net, over);
  }
  fun = r10(fun);

  const goalMonths = i.goal.type === 'monthly' ? null : goal > 0 ? Math.ceil(need / goal) : null;
  const netPace = isEmergency ? goal : net;
  const netMonths = netPace > 0 ? Math.ceil((isEmergency ? goalNeed(i) : S.target) / netPace) : Infinity;
  const goalIn12 = Math.min(goal * 12, need);
  // Once the goal is reached, the same monthly amount keeps going — to the safety net (Kip moves it on payday).
  const netIn12 = net * 12 + invest * 12 + Math.max(0, goal * 12 - goalIn12);
  const savedIn12 = goalIn12 + netIn12;
  return {
    style,
    goal,
    net,
    invest,
    fixed,
    living: L,
    fun,
    learn,
    give,
    daily: Math.floor((L + fun + learn + give) / 30 / 10) * 10,
    goalMonths,
    netMonths,
    savedIn12,
    goalIn12,
    netIn12,
    notes,
  };
}

// ---------- "Make it yours": change one number, Kip re-balances the rest ----------
//
// Income is fixed, so every change has to come from somewhere. The rules, like a careful friend would:
//  • More for the goal → it comes out of fun money, but fun never drops below its minimum
//    (5% of income, at least ฿1,000). Plans with no fun at all get abandoned.
//  • A cost goes up (rent, bills, food…) → fun money pays first; if that's at its minimum, the goal slows down.
//    Living costs can't go up past what's possible; rent and bills are facts, so Kip accepts them and says so.
//  • A cost goes down → if fun money was squeezed below comfortable, it gets refilled first;
//    the rest goes to the goal, so the date gets closer. A cut should have a purpose.
//  • Living costs never go below a realistic floor (food ฿150 a day). Kip sets the floor and explains.
//  • The safety net and money for the goal you already planned are never raided silently.

export const funMinimum = (income: number) => Math.max(1000, r100(income * 0.05));

export type CostKey = 'rent' | 'bills' | keyof Living;
export type Edit = { kind: 'goal'; to: number } | { kind: 'cost'; key: CostKey; to: number } | { kind: 'fun'; to: number };

export type EditResult = {
  inputs: Inputs; // with the new cost
  goal: number; // new money for the goal each month
  fromFun: number;
  fromGoal: number;
  toGoal: number;
  toFun: number;
  limit: null | { why: 'floor' | 'goalMax' | 'funMin' | 'nothingLeft'; value: number };
  short: number; // > 0 when costs are now more than income can carry
  /** > 0 when locks stop Kip from finding the money: nothing was changed, the person decides. */
  blocked: number;
};

/** What the person locked on "Make it yours": Kip never moves these on its own. */
export type Locks = { goal: boolean; fun: boolean };

export function applyEdit(i: Inputs, style: Style, goalNow: number, e: Edit, locks: Locks = { goal: false, fun: false }): EditResult {
  const now = plan(i, style, goalNow);
  const funMin = funMinimum(i.income);
  const spareFun = Math.max(0, now.fun - funMin);
  const need = i.goal.type === 'monthly' ? Infinity : goalNeed(i);
  const out: EditResult = { inputs: i, goal: goalNow, fromFun: 0, fromGoal: 0, toGoal: 0, toFun: 0, limit: null, short: 0, blocked: 0 };

  if (e.kind === 'goal') {
    const max = Math.min(goalNow + spareFun, need);
    let to = Math.max(0, r100(e.to));
    if (to > max) {
      to = max;
      out.limit = { why: 'goalMax', value: max };
    }
    if (to >= goalNow) out.fromFun = to - goalNow;
    else out.toFun = goalNow - to;
    out.goal = to;
    return out;
  }

  if (e.kind === 'fun') {
    let to = Math.max(0, r10(e.to));
    if (to < funMin) {
      to = funMin;
      out.limit = { why: 'funMin', value: funMin };
    }
    const d = to - now.fun;
    if (d > 0) {
      out.fromGoal = Math.min(d, goalNow);
      if (d > goalNow) out.limit = { why: 'nothingLeft', value: now.fun + goalNow };
      out.goal = goalNow - out.fromGoal;
    } else {
      out.toGoal = Math.min(-d, need - goalNow);
      out.goal = goalNow + out.toGoal;
    }
    return out;
  }

  // A cost changed.
  const L = livingFor(i);
  const isLiving = e.key !== 'rent' && e.key !== 'bills';
  const old = e.key === 'rent' ? i.rent : e.key === 'bills' ? i.bills : L[e.key as keyof Living];
  let to = Math.max(0, r10(e.to));
  if (isLiving && to < floorFor(i)[e.key as keyof Living]) {
    to = floorFor(i)[e.key as keyof Living];
    out.limit = { why: 'floor', value: to };
  }
  let d = to - old;
  if (d > 0) {
    out.fromFun = locks.fun ? 0 : Math.min(d, spareFun);
    out.fromGoal = locks.goal ? 0 : Math.min(d - out.fromFun, goalNow);
    const rest = d - out.fromFun - out.fromGoal;
    if (rest > 0 && (locks.goal || locks.fun)) {
      // A lock is in the way: change nothing and let the person choose.
      return { ...out, fromFun: 0, fromGoal: 0, blocked: rest };
    }
    if (rest > 0) {
      if (isLiving) {
        to -= rest; // can't spend money that isn't there
        d -= rest;
        out.limit = { why: 'nothingLeft', value: to };
      } else {
        out.short = rest; // rent and bills are facts — accept, and say so
      }
    }
    out.goal = goalNow - out.fromGoal;
  } else if (d < 0) {
    // Fun money first gets back to a comfortable level (if earlier changes squeezed it), then the goal.
    const funComfy = Math.max(1500, i.income * 0.1);
    const refill = locks.goal ? -d : locks.fun ? 0 : Math.min(-d, Math.max(0, r10(funComfy - now.fun)));
    out.toGoal = locks.goal ? 0 : Math.min(-d - refill, Math.max(0, need - goalNow));
    out.toFun = -d - out.toGoal;
    out.goal = goalNow + out.toGoal;
  }
  // Rent changing to or from ฿0 would quietly move the food floor (at home vs not); keep their living as it is —
  // paying rent can mean paying parents, so food changes only when they change it.
  const keepLiving = e.key === 'rent' && (i.rent === 0) !== (to === 0) ? { living: L } : {};
  out.inputs = e.key === 'rent' ? { ...i, rent: to, ...keepLiving } : e.key === 'bills' ? { ...i, bills: to } : { ...i, living: { ...i.living, [e.key]: to } };
  return out;
}
