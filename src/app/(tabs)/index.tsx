// Home, the glow version: one soft field behind everything, frosted cards on top.
// Today's money first, then the week, Kip, your goal, what's left per category, Plus, and the bills.
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Bell, CalendarBlank, CaretRight, Flame, LockSimple, Plus } from 'phosphor-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlusSheet, type PlusFeature } from '@/components/PlusSheet';
import { plusPitch } from '@/components/plusPitch';
import { Glass } from '@/components/glow/Glass';
import { GlowBackground } from '@/components/glow/GlowBackground';
import { CountUp, Float, RiseIn, Ring, Squish } from '@/components/glow/motion';
import { Sheet as BellSheet } from '@/components/profile/Sheet';
import { BillStack, type Bill } from '@/components/home/BillStack';
import { CatSheet, type CatInfo } from '@/components/home/CatSheet';
import { OverSheet, type OverInfo } from '@/components/home/OverSheet';
import { TodaySheet } from '@/components/home/TodaySheet';
import { Sheet } from '@/components/profile/Sheet';
import { SlipFinder } from '@/components/home/SlipFinder';
import { homeTour, Tour } from '@/components/Tour';
import { tourSpot, useTourScroll } from '@/lib/tour';
import { WeekStrip } from '@/components/home/WeekStrip';
import { Kip } from '@/components/Kip';
import { PaceSheet } from '@/components/home/PaceSheet';
import { KipStill } from '@/components/KipStill';
import { KipSheet } from '@/components/home/KipSheet';
import { KipDone, KipNotice, OverPayCard } from '@/components/home/KipNotice';
import { DaySheet } from '@/components/DaySheet';
import { addBill, CATEGORY, planFit, savingTotal, withPaidLog, type CatKey, type MonthBudget } from '@/lib/budget';
import { useAuth } from '@/lib/auth';
import { dayShort, t } from '@/lib/i18n';
import { monthNumbers, overCover, period, periodKey, useHome, type HomeGoal } from '@/lib/home';
import { cover as coverMonth, moveSaving, savingMoved, savingThisCycle } from '@/lib/moneyin';
import { BankSheet } from '@/components/goals/BankSheet';
import { BANKS, needsRenew, saveBankTransfer, type BankKey } from '@/lib/bankTransfer';
import { arrivals, MAX_GOALS, splitOf } from '@/lib/goals';
import { dueLabel, guessType, monthsToDue, readyOf, rollYearly, typeName, typeOf, variesOf } from '@/lib/everymonth';
import { BillAmountSheet } from '@/components/home/BillAmountSheet';
import { liteOf } from '@/components/goals/bits';
import { GoalCard } from '@/components/goals/GoalCard';
import { CAT_ICON3D, ICON3D, type Icon3D } from '@/lib/icons3d';
import { baht } from '@/lib/money';
import { noteDays } from '@/lib/checkin';
import { nightAmounts } from '@/lib/checkinDays';
import { useMonth } from '@/lib/month';
import { dueBills, nextDue } from '@/lib/billdue';
import { applyOps } from '@/lib/monthops';
import { laterFor, noticesFor, type Notice } from '@/lib/notice';
import { recapFor, type Recap, type Suggestion } from '@/lib/recap';
import { RecapSheet } from '@/components/home/RecapSheet';
import { paceOf } from '@/lib/pace';
import { typeInfo } from '@/lib/setup/goalTypes';
import { dayInMonth, isoDay, monthYear, monthsFromNow, ordinal, parseDay, shortName } from '@/lib/setup/plan';
import { supabase } from '@/lib/supabase';
import { cancelSub, subsOf, subsTotal, type FreedTo, type Renewal } from '@/lib/subscriptions';
import { sweptIn, withSweep } from '@/lib/sweep';
import { CancelSheet, type CancelChoice } from '@/components/home/CancelSheet';
import { useTextStep } from '@/lib/textSize';
import { colors, fonts, glassA, inkA, themed, whiteA } from '@/theme';

/** ฿ drawn smaller next to a big number. */
// The baht sign at about half the number's size: big enough to read, small enough to let the number lead.
const bahtSized = (size: number) => (n: number) => (
  <>
    <Text style={{ fontSize: size }}>฿</Text>
    {n.toLocaleString('en-US')}
  </>
);
const Big = bahtSized(32);
/** Over the limit: a real minus in front, so "−฿120 left" can't be read as money still there (ก้อย, 28 Nov). */
const BigOver = (n: number) => (
  <>
    <Text style={{ fontSize: 44, letterSpacing: -1 }}>−</Text>
    <Text style={{ fontSize: 32 }}>฿</Text>
    {n.toLocaleString('en-US')}
  </>
);
const Small = bahtSized(20);

export default function Home() {
  const insets = useSafeAreaInsets();
  // Larger text (iPhone Text Size): the month numbers go under today's, so the big number keeps the whole width.
  const stacked = useTextStep() === 2;
  const { width } = useWindowDimensions();
  const { profile, session, refreshProfile } = useAuth();
  const { month, save } = useMonth();
  const { goals, spent, streak, reload, spendsIn, dayOf, last, tx } = useHome(month);
  const [sheet, setSheet] = useState<PlusFeature | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState(new Date().toDateString());
  const [overOpen, setOverOpen] = useState(false);
  const [kipOpen, setKipOpen] = useState(false);
  const [cancelFor, setCancelFor] = useState<Renewal | null>(null);
  // Tapping a day on the week opens that day (approved mockup) — everything spent, money in, and Add to this day.
  const [dayOpen, setDayOpen] = useState<Date | null>(null);
  const [paceOpen, setPaceOpen] = useState(false);
  const [catOpen, setCatOpen] = useState<CatKey | null>(null);
  const tourScroll = useTourScroll();
  const isPlus = profile ? profile.plan !== 'free' : false;

  useFocusEffect(
    useCallback(() => {
      reload();
      setSelectedDay(new Date().toDateString());
    }, [reload]),
  );

  const now = new Date();
  const goal = goals[0];
  const short = goal ? (goal.kind === 'monthly' ? goal.title : shortName(goal.title, goal.kind as never)) : t('your goal');

  // ---- the month in numbers (the same numbers as the + screen) ----
  const { P, spendBudget, leftMonth, dailyToday, leftToday, pace, overToday, overMonth, leftAtStart, daysAfter, dailyAfter, extraIn, billDiff, cover: coverIn, coverToday, swept } = monthNumbers(month, spent, now);
  const [todayOpen, setTodayOpen] = useState(false);
  const [allBills, setAllBills] = useState(false);
  // The bell (ก้อย 1 Dec): Kip's reminders and questions wait here instead of filling Home.
  const [bellOpen, setBellOpen] = useState(false);
  // The plan is bigger than the pay (approved 30 Nov): Home leads with the gap, not a daily amount that isn't real money.
  const fit = month ? planFit(month) : null;
  const overPlan = !!fit && fit.overPay > 0;
  // Every evening check-in says that day's real amount (it's only sent on a night nothing was logged).
  useEffect(() => {
    // A plan bigger than the pay has no real daily amount (Home shows the gap): the nudge then just asks, no number.
    if (month) noteDays(overPlan ? {} : nightAmounts(month, spent, monthNumbers, (p, d) => period(p, d).start.getTime(), now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, dailyToday, spent.total, overPlan]);
  const saving = month ? savingTotal(month) : 0;
  const split = month ? splitOf(month, goals.map(liteOf)) : new Map<string, number>();
  // When each goal really arrives at this month's pace — the same as the Goals screen (a new bill or a style change
  // moves it), not the date saved at setup.
  const arrive = month ? arrivals(goals.map(liteOf), splitOf(month, goals.map(liteOf)), month.payday ?? null) : new Map<string, Date | null>();
  const goalDate = goal && goal.kind !== 'monthly' ? (arrive.get(goal.id) ?? null) : null;
  const fast = spent.total > 0 && pace > 0;
  const isTodaySelected = selectedDay === now.toDateString();
  const dailyPlan = P.total ? spendBudget / P.total : 0;
  const line = paceOf(spent.byDay, P.start, P.total, P.dayIndex, spendBudget);
  const firstName = profile?.display_name?.split(' ')[0];
  const showOverToday = isTodaySelected && overToday > 0;
  const monthOver = overMonth > 0;

  // Going over: what it changes (the sheet behind the minus numbers).
  const goalPerMonth = month && !month.goal.isSafetyNet ? savingThisCycle(month, Number(profile?.safety_saved ?? 0)).goal : 0;
  const goalLeft = goal ? Math.max(0, goal.target - goal.saved) : 0;
  const safetySaved = Number(profile?.safety_saved ?? 0);
  const cover = overCover(overMonth, goal && goal.kind !== 'monthly' ? goalPerMonth : 0, safetySaved, goalLeft);
  const laterBy = (amount: number) => {
    if (!goalDate || goalPerMonth <= 0) return null;
    const later = Math.ceil((goalLeft + amount) / goalPerMonth) - Math.ceil(goalLeft / goalPerMonth);
    return later > 0 ? monthYear(new Date(goalDate.getFullYear(), goalDate.getMonth() + later, 1)) : null;
  };
  const overInfo: OverInfo = {
    spentToday: spent.today,
    dailyToday,
    overToday,
    overMonth,
    daysAfter,
    dailyAfter,
    leftAtStart,
    leftMonth,
    goal:
      goal && goal.kind !== 'monthly'
        ? {
            name: short,
            perMonth: goalPerMonth,
            date: goalDate ? monthYear(goalDate) : null,
            laterDate: goalDate && cover.later > 0 ? monthYear(new Date(goalDate.getFullYear(), goalDate.getMonth() + cover.later, 1)) : null,
            laterBy,
          }
        : null,
    fromGoal: cover.fromGoal,
    fromSafety: cover.fromSafety,
    safetySaved,
  };
  async function coverIt(take: { goal: number; safety: number }, forToday: boolean) {
    if (!month) return t('Your plan isn’t loaded yet — try again in a moment.');
    const r = await coverMonth(month, goal?.id ?? null, take, forToday);
    if ('error' in r) return t('Couldn’t save: {msg}', { msg: r.error });
    save(r.month);
    refreshProfile();
    reload();
    return null;
  }

  // ---- Kip notices first (approved mockup): the app's own maths, one card at a time ----
  const hideKey = session ? `heykip.notices.${session.user.id}` : '';
  const [hidden, setHidden] = useState<Record<string, number>>({});
  const [kipDone, setKipDone] = useState<{ text: string; undo: () => Promise<string | null> } | null>(null);
  const [noticeBusy, setNoticeBusy] = useState(false);
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!hideKey) return;
    AsyncStorage.getItem(hideKey)
      .then((v) => {
        const all = JSON.parse(v ?? '{}') as Record<string, number>;
        // Forget what's no longer hidden, so the list never grows.
        setHidden(Object.fromEntries(Object.entries(all).filter(([, until]) => until > Date.now())));
      })
      .catch(() => {});
  }, [hideKey]);
  useEffect(() => () => void (doneTimer.current && clearTimeout(doneTimer.current)), []);
  function hide(id: string, until: number | null) {
    setHidden((h) => {
      const next = { ...h };
      if (until) next[id] = until;
      else delete next[id];
      if (hideKey) AsyncStorage.setItem(hideKey, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }
  const noticeGoals = useMemo(() => goals.map((g) => ({ ...liteOf(g), title: g.kind === 'monthly' ? g.title : shortName(g.title, g.kind as never) })), [goals]);
  // Payday recap (approved mockup): the first days of a new pay month, once it's been opened it moves to History.
  const today = now.toDateString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recap = useMemo(() => recapFor(month, tx, last, noticeGoals, new Date()), [month, tx, last, noticeGoals, today]);
  // From History: last month's recap, any day of this pay month.
  const { recap: recapParam } = useLocalSearchParams<{ recap?: string }>();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recapAny = useMemo(() => (recapParam === '1' ? recapFor(month, tx, last, noticeGoals, new Date(), 40) : recap), [recapParam, recap, month, tx, last, noticeGoals]);
  const [recapOpen, setRecapOpenRaw] = useState<Recap | null>(null);
  const setRecapOpen = (on: boolean) => setRecapOpenRaw(on ? recapAny : null);
  useEffect(() => {
    if (recapParam === '1' && recapAny) {
      setRecapOpenRaw(recapAny);
      router.setParams({ recap: undefined } as never);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recapParam, !!recapAny]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const notices = useMemo(() => noticesFor(month, spent, period(month?.payday ?? null), last, noticeGoals, hidden, new Date(), tx, recap), [month, spent, last, noticeGoals, hidden, tx, recap, today]);
  // Payday made real: in the first days of the pay month, before anything else, Kip asks about this payday's saving —
  // "did your bank move it?" when a transfer is set up, else "move it now" (and offers to make it automatic).
  const pk = periodKey(month?.payday ?? null, now);
  const cycleSaving = month ? savingThisCycle(month, safetySaved, now) : { goal: 0, safety: 0 };
  const paydayTotal = cycleSaving.goal + cycleSaving.safety;
  const bankT = profile?.bank_transfer ?? null;
  // Answered: the bank's transfer was confirmed, the card was answered, or (no bank) the saving was already moved in the app.
  const paydayConfirmed = !!month && (bankT?.ok === pk || (hidden[`payday:${pk}`] ?? 0) > now.getTime() || (!bankT && savingMoved(month, now)));
  const paydayNotice: Notice | null =
    month && month.payday && P.dayIndex <= 2 && paydayTotal > 0 && !monthOver && !paydayConfirmed && !((hidden[`paydaylater:${pk}`] ?? 0) > now.getTime())
      ? {
          id: `payday:${pk}`,
          kind: 'payday',
          amount: paydayTotal,
          parts: [
            ...(cycleSaving.goal > 0 ? [{ label: month.goal.isSafetyNet ? t('Safety net') : short, amount: cycleSaving.goal }] : []),
            ...(cycleSaving.safety > 0 ? [{ label: t('Safety net'), amount: cycleSaving.safety }] : []),
          ],
          bank: bankT ? (BANKS.find((b) => b.key === bankT.bank)?.name ?? null) : null,
          moved: savingMoved(month, now),
          renew: needsRenew(bankT, now),
        }
      : null;
  const [bankOpen, setBankOpen] = useState(false);
  // Bigger text: Kip's line gets a line more per step, so what fits at Default is never cut off.
  const textStep = useTextStep();
  // "+฿x this month" on a goal: only money that really went in — this payday's share once it moved, and the weekly
  // sweeps (they go to the first goal).
  const payMoved = !!month && savingMoved(month, now);
  const sweptNow = month && !month.goal.isSafetyNet ? sweptIn(month, now) : 0;
  const addedTo = (id: string) => (payMoved ? (split.get(id) ?? 0) : 0) + (goals[0]?.id === id ? sweptNow : 0);
  // HeyKip Plus's bill changed by itself (paid, new price, ended): Kip says what it costs and where the money came from.
  const plusNotice: Notice | null = month?.plusNote ? { id: 'plus', kind: 'plus', note: month.plusNote, goalName: month.goal.isSafetyNet ? t('Safety net') : short } : null;
  const allNotices = [plusNotice, paydayNotice, ...notices].filter((x): x is Notice => !!x);
  const notice = kipDone ? null : allNotices[0];
  function showDone(text: string, undo: () => Promise<string | null>) {
    if (doneTimer.current) clearTimeout(doneTimer.current);
    setKipDone({ text, undo });
    // Undo stays for a while, then Kip's line (or the next card) is back.
    doneTimer.current = setTimeout(() => setKipDone(null), 12_000);
  }
  /** Keep or cancel → "Cancel it": what its money would do in each place it can go. */
  function cancelChoice(n: Renewal): CancelChoice | null {
    if (!month) return null;
    const lites = goals.map(liteOf);
    const arriveAfter = (m: MonthBudget, id: string) => arrivals(lites, splitOf(m, lites), month.payday ?? null).get(id) ?? null;
    const freed = cancelSub(month, n.index, { to: 'goal' }).freed;
    const fun = cancelSub(month, n.index, { to: 'fun' }).month;
    const funKey = fun.spend.find((s, i) => s.amount !== month.spend[i]?.amount)?.key;
    const funWas = funKey ? (month.spend.find((s) => s.key === funKey)?.amount ?? 0) : 0;
    // The safety net, while it isn't full: when it fills at today's monthly amount, and with this added.
    const saved = Number(profile?.safety_saved ?? 0);
    const need = month.safety.target - saved;
    const fullIn = (per: number) => (per > 0 ? dayInMonth(now.getFullYear(), now.getMonth() + Math.ceil(need / per), month.payday ?? 1) : null);
    const safety = !month.goal.isSafetyNet && month.safety.target > 0 && need > 0 ? { was: fullIn(month.safety.amount), will: fullIn(month.safety.amount + freed) } : null;
    return {
      name: n.name,
      perMonth: freed,
      goals: goals.map((g, i) => ({
        id: g.id,
        name: g.kind === 'monthly' ? g.title : shortName(g.title, g.kind as never),
        was: g.kind === 'monthly' ? null : (arrive.get(g.id) ?? null),
        will: g.kind === 'monthly' ? null : arriveAfter(cancelSub(month, n.index, { to: 'goal', goalId: i === 0 ? undefined : g.id }).month, g.id),
      })),
      safety,
      fun: funKey ? { was: funWas, now: funWas + freed } : null,
    };
  }
  function cancelDone(n: Renewal, to: FreedTo) {
    if (!month) return;
    const before = month;
    const r = cancelSub(month, n.index, to);
    save(r.month);
    setCancelFor(null);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const where =
      to.to === 'goal'
        ? (() => {
            const g = to.goalId ? goals.find((x) => x.id === to.goalId) : goals[0];
            return g ? (g.kind === 'monthly' ? g.title : shortName(g.title, g.kind as never)) : short;
          })()
        : to.to === 'safety'
          ? t('the safety net')
          : t('fun money');
    showDone(
      t('{name} cancelled · {amount} a month to {where}', { name: n.name, amount: baht(r.freed), where }),
      async () => {
        save(before);
        return null;
      },
    );
  }

  async function doNotice(n: Notice) {
    if (!month || noticeBusy) return;
    if (n.kind === 'runout') {
      const before = month;
      save(n.next);
      hide(n.id, P.end.getTime());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showDone(n.moves.map((m) => `${t(CATEGORY[m.key].name)} ${baht(m.now)}`).join(', '), async () => {
        save(before);
        hide(n.id, null);
        return null;
      });
      return;
    }
    if (n.kind === 'billdue') {
      const before = month;
      setPaid(n.key, true, true);
      showDone(t('{name} marked paid', { name: n.key === 'rent' ? t('Rent') : n.name }), async () => {
        save(before); // exactly as it was, a yearly bill's next year included
        return null;
      });
      return;
    }
    if (n.kind === 'sub' || n.kind === 'subprice' || n.kind === 'substop') {
      // A plan change, made with the app's own bill rules: the card already showed what it does.
      const before = month;
      save(n.next);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showDone(
        n.kind === 'sub'
          ? t('{name} added · {amount} a month', { name: n.name, amount: baht(n.amount) })
          : n.kind === 'subprice'
            ? t('{name} now {amount}', { name: n.name, amount: baht(n.now) })
            : t('{name} removed', { name: n.name }),
        async () => {
          save(before);
          return null;
        },
      );
      return;
    }
    if (n.kind === 'substream') {
      hide(n.id, laterFor(n, new Date()));
      return;
    }
    if (n.kind === 'payday') {
      // It moved / I moved it: Kip records this payday's saving (once per pay month) and stops asking.
      setNoticeBusy(true);
      if (!savingMoved(month, now)) {
        const r = await moveSaving(month, goals.map(liteOf), safetySaved, now);
        if ('error' in r) {
          setNoticeBusy(false);
          return flash(t('Couldn’t save: {msg}', { msg: r.error }));
        }
        save(r.month);
      }
      if (bankT && profile) await saveBankTransfer(profile.id, { ...bankT, ok: pk });
      hide(n.id, P.end.getTime());
      setNoticeBusy(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      reload();
      refreshProfile();
      return;
    }
    if (n.kind === 'sweep') {
      // Spare money → the goal (or the safety net), and this pay month's spending money goes down by the same.
      setNoticeBusy(true);
      const sent = n.goalId
        ? await supabase.rpc('put_in_goal', { p_goal: n.goalId, p_amount: n.amount, p_source: 'extra', p_from: 'leftover', p_note: t('Kip: spare this week') })
        : await supabase.rpc('put_in_safety', { p_amount: n.amount, p_kind: 'extra' });
      setNoticeBusy(false);
      if (sent.error) return flash(t('Couldn’t save: {msg}', { msg: sent.error.message }));
      const before = month;
      save(withSweep(month, n.amount));
      hide(n.id, laterFor(n, new Date()));
      reload();
      refreshProfile();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      showDone(t('{amount} sent to {goal}', { amount: baht(n.amount), goal: n.goalId ? n.goalName : t('the safety net') }), async () => {
        const back = n.goalId
          ? await supabase.rpc('take_from_goal', { p_goal: n.goalId, p_amount: n.amount, p_note: t('Undo') })
          : await supabase.rpc('put_in_safety', { p_amount: -n.amount, p_kind: 'extra' });
        if (back.error) return t('Couldn’t undo: {msg}', { msg: back.error.message });
        save(before);
        hide(n.id, null);
        reload();
        refreshProfile();
        return null;
      });
      return;
    }
    if (n.kind === 'renew') {
      // Still using it: quiet until it has renewed; the next renewal asks again.
      hide(n.id, laterFor(n, new Date()));
      flash(t('Kept. Kip asks again before the next one'));
      return;
    }
    if (n.kind === 'plus') {
      // Got it: the note is read; the bill stays where it is.
      save({ ...month, plusNote: undefined });
      return;
    }
    if (n.kind === 'recap') {
      // Opened: the card's done for this pay month; the recap stays in History.
      hide(n.id, P.end.getTime());
      setRecapOpen(true);
      return;
    }
    setNoticeBusy(true);
    const r = await putLeftover(n);
    setNoticeBusy(false);
    if (typeof r === 'string') return flash(r);
    showDone(r.text, r.undo);
  }
  /** Left over → the goal (put_in_goal; Undo takes it back out). */
  async function putLeftover(n: Extract<Notice, { kind: 'leftover' }>): Promise<{ text: string; undo: () => Promise<string | null> } | string> {
    const { error } = await supabase.rpc('put_in_goal', { p_goal: n.goalId, p_amount: n.amount, p_source: 'extra', p_from: 'leftover', p_note: t('Kip: left over last month') });
    if (error) return t('Couldn’t save: {msg}', { msg: error.message });
    hide(n.id, Date.now() + 40 * 86_400_000);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    reload();
    return {
      text: t('{amount} put toward {goal}', { amount: baht(n.amount), goal: n.goalName }),
      undo: async () => {
        const { error: e } = await supabase.rpc('take_from_goal', { p_goal: n.goalId, p_amount: n.amount, p_note: t('Undo') });
        if (e) return t('Couldn’t undo: {msg}', { msg: e.message });
        hide(n.id, null);
        reload();
        return null;
      },
    };
  }
  /** A recap suggestion, made on the month as it is now (an earlier one may have changed it). */
  async function applySuggestion(sg: Suggestion): Promise<{ text: string; undo: () => Promise<string | null> } | string> {
    if (!month) return t('Your plan isn’t loaded yet — try again in a moment.');
    if (sg.kind === 'leftover') return putLeftover(sg.notice);
    const before = month;
    const next =
      sg.kind === 'move'
        ? applyOps(month, [{ op: 'move', from: sg.from, to: sg.to, amount: sg.amount }])
        : (() => {
            const r = addBill(month, sg.notice.name, sg.notice.amount, { type: guessType(sg.notice.name), day: sg.notice.day, remind: 'before' });
            return r.short > 0 ? null : r.month;
          })();
    if (!next) return t('That doesn’t fit your month any more.');
    save(next);
    if (sg.kind === 'sub') hide(sg.id, Date.now() + 365 * 86_400_000);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    return {
      text: '',
      undo: async () => {
        save(before);
        if (sg.kind === 'sub') hide(sg.id, null);
        return null;
      },
    };
  }
  async function undoNotice() {
    if (!kipDone || noticeBusy) return;
    setNoticeBusy(true);
    const err = await kipDone.undo();
    setNoticeBusy(false);
    if (err) return flash(err);
    if (doneTimer.current) clearTimeout(doneTimer.current);
    setKipDone(null);
    flash(t('Undone — back how it was.'));
  }

  // Everything put away so far: every goal plus the safety net. The one number on Home that only goes up.
  const totalSaved = goals.reduce((a, g) => a + g.saved, 0) + safetySaved;
  const subsNow = subsOf(month);
  const subsLine = { n: subsNow.length, perMonth: subsTotal(subsNow).perMonth };
  // Where the plan is at the start of today — the same line "under plan" is measured against, so the numbers agree.
  const planSoFar = Math.max(0, spent.total - pace);
  // Payday (and the day after): the month's saving has just gone in — Kip says so before anything else.
  const paydaySaved = P.dayIndex <= 2 && goalPerMonth > 0 && !monthOver && paydayConfirmed && !!month && savingMoved(month, now);
  // The bell: everything Kip wants to tell you or ask you waits there; the number is how many are waiting.
  const overPayShown = overPlan && !!fit && !((hidden[`overpay:${fit.overPay}`] ?? 0) > now.getTime());
  const bellCount = (kipDone ? 1 : 0) + (overPayShown ? 1 : 0) + allNotices.length + (paydaySaved ? 1 : 0);
  /** A notice's second button: later, keep or cancel, or set up the bank. Anything that opens another screen closes the bell first. */
  function later(n: Notice) {
    if (n.kind === 'renew') {
      setBellOpen(false);
      setCancelFor(n);
    } else if (n.kind === 'plus') {
      setBellOpen(false);
      save({ ...month!, plusNote: undefined });
      router.push('/subscriptions');
    } else if (n.kind === 'payday') {
      if (n.bank) hide(`paydaylater:${pk}`, laterFor(n, new Date()));
      else {
        setBellOpen(false);
        setBankOpen(true);
      }
    } else hide(n.id, laterFor(n, new Date()));
  }

  // Kip's line: one whole sentence per case, so Thai word order stays natural.
  const say =
    overMonth > 0
      ? t('This month’s spending money is used up — {amount} over. That happens. It comes out of your saving, so rent and bills are safe, and payday resets everything.', { amount: baht(overMonth) })
      : overToday > 0 && daysAfter > 0
        ? goalDate
          ? t('A big day — that’s okay. I spread the {amount} over the next {n} days, so {goal} stays on {date}.', { amount: baht(overToday), n: daysAfter, goal: short, date: monthYear(goalDate) })
          : t('A big day — that’s okay. I spread the {amount} over the next {n} days, so {goal} stays on track.', { amount: baht(overToday), n: daysAfter, goal: short })
        : spent.total === 0
          ? t('Your plan is running. Tell me what you spend and I’ll keep {goal} on track.', { goal: short })
          : pace < 0 && overToday <= 0
            ? goalDate
              ? t('{amount} under plan so far. {goal} stays on track for {date}', { amount: baht(-pace), goal: short, date: monthYear(goalDate) })
              : t('{amount} under plan so far. {goal} stays on track', { amount: baht(-pace), goal: short })
          : pace <= 0
            ? goalDate
              ? t('You’re doing great — {amount} under pace. {goal} is on track for {date}.', { amount: baht(-pace), goal: short, date: monthYear(goalDate) })
              : t('You’re doing great — {amount} under pace. {goal} is on track.', { amount: baht(-pace), goal: short })
            : goalDate
              ? t('A bit fast this month — {amount} over pace. Keep to {daily} a day and {goal} stays on {date}.', {
                  amount: baht(pace),
                  daily: baht(dailyToday),
                  goal: short,
                  date: monthYear(goalDate),
                })
              : t('A bit fast this month — {amount} over pace. Keep to {daily} a day and {goal} stays on track.', { amount: baht(pace), daily: baht(dailyToday), goal: short });

  // ---- Plus ----
  function openFeature(f: PlusFeature) {
    if (!isPlus) return setSheet(f);
    unlocked(f);
  }
  async function unlocked(f: PlusFeature) {
    if (f === 'customize') return router.push('/month');
    if (f === 'talk') return router.push('/talk');
    if (f === 'goals') return router.push(goals.length < MAX_GOALS ? '/goal-new' : '/goals');
    if (f === 'automove' && session) {
      await supabase.from('profiles').update({ split_when_paid: true }).eq('id', session.user.id);
      await refreshProfile();
      flash(t('Auto-move on: {amount} moves to {goal} when you log your pay', { amount: baht(saving), goal: short }));
    }
  }
  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  const funLeft = Math.max(0, (month?.spend.find((s) => s.key === 'fun')?.amount ?? 0) - (spent.byCat.fun ?? 0));
  const pitch = plusPitch(month, short, funLeft);

  const plusCards: { f: PlusFeature; icon: Icon3D; title: string; teaser: string; on?: boolean }[] = [
    {
      f: 'automove',
      icon: 'income',
      title: t('Payday auto-move'),
      teaser: t('{amount} moves itself when you log your pay', { amount: baht(saving) }),
      on: !!profile?.split_when_paid,
    },
    { f: 'customize', icon: 'shield', title: t('Customize & locks'), teaser: t('Lock {goal}, move food & fun your way', { goal: short }) },
    { f: 'talk', icon: 'phone', title: t('Talk to Kip'), teaser: t('“Can I afford hotpot on Friday?”') },
  ];

  // ---- bills (paid marks reset each pay period); a bill with a due day shows when it's due next ----
  const withDue = month ? dueBills(month, now) : [];
  const dueNext = new Map(withDue.map((b) => [b.key, nextDue(b, month?.payday ?? null, now)] as const));
  const paidKeys = month?.paid?.period === pk ? month.paid.keys : [];
  const bills: Bill[] = month
    ? [
        ...(month.bills.rent > 0 ? [{ key: 'rent', name: t('Rent'), amount: month.bills.rent, type: 'rent' as const }] : []),
        ...(month.bills.items ?? []).map((b) => ({
          key: `item:${b.name}`,
          name: b.name,
          amount: b.amount,
          type: typeOf(b),
          ...(b.yearly
            ? {
                sub: t('Every year · due {month}', { month: dueLabel(b.yearly.due) }),
                note: t('{ready} of {total} ready', { ready: baht(readyOf(b, now)), total: baht(b.yearly.total) }),
                perMonth: true,
              }
            : { sub: variesOf(b) ? t('Changes each month') : t('{type} · monthly', { type: typeName(typeOf(b)) }) }),
          varies: variesOf(b),
          // what it really came to this cycle, when that wasn't the plan's amount
          actual: (month.paidLog ?? []).filter((e) => e.key === `item:${b.name}` && e.on >= isoDay(P.start) && e.actual !== undefined).at(-1)?.actual,
        })),
        ...(month.bills.guess > 0 ? [{ key: 'guess', name: t('Other bills'), amount: month.bills.guess, estimate: true }] : []),
      ].map((b) => ({ ...b, paid: paidKeys.includes(b.key), due: dueNext.get(b.key) ?? null }))
    : [];
  // A bill that changes every month asks what it really came to before it's ticked off.
  const [asking, setAsking] = useState<{ key: string; name: string; planned: number } | null>(null);
  function setPaid(key: string, paid: boolean, quiet = false, actual?: number) {
    if (!month) return;
    const askFor = paid && actual === undefined && !quiet ? bills.find((b) => b.key === key && b.varies) : undefined;
    if (askFor) return setAsking({ key, name: askFor.name, planned: askFor.amount });
    const keys = new Set(paidKeys);
    if (paid) keys.add(key);
    else keys.delete(key);
    // A yearly item paid in (or after) the month it's due starts its next year: due again in a year, total ÷ 12 a month.
    const item = (month.bills.items ?? []).find((b) => `item:${b.name}` === key);
    const base = paid && item?.yearly && monthsToDue(item.yearly.due, now) <= 1 ? rollYearly(month, item.name, now) : month;
    save({ ...base, paid: { period: pk, keys: [...keys] }, paidLog: withPaidLog(month, key, paid, P.start, now, actual) } as MonthBudget);
    const name = bills.find((b) => b.key === key)?.name ?? t('Bill');
    const d = actual !== undefined ? actual - (bills.find((b) => b.key === key)?.amount ?? actual) : 0;
    if (paid && !quiet)
      flash(
        d > 0
          ? t('{name} paid · {amt} more, taken from this month’s spending', { name, amt: baht(d) })
          : d < 0
            ? t('{name} paid · {amt} back to this month’s spending', { name, amt: baht(-d) })
            : t('{name} marked paid', { name }),
      );
  }

  // Left to spend: whatever is going faster than plan comes first, so it's never hidden off-screen.
  const gone = P.total ? P.dayIndex / P.total : 0;
  const spendTiles = (month?.spend ?? [])
    .map((s) => {
      const used = spent.byCat[s.key] ?? 0;
      const budget = s.amount + (spent.extraCats?.[s.key] ?? 0); // + extra money kept for this category
      const share = budget ? used / budget : 0;
      return { s: { ...s, amount: budget }, used, left: Math.max(0, budget - used), going: used > 0 && share > Math.max(gone + 0.15, gone * 1.5) };
    })
    .sort((a, b) => Number(b.going) - Number(a.going));

  const catTile = catOpen ? spendTiles.find((x) => x.s.key === catOpen) : undefined;

  const shownSpent = spent.byDay[selectedDay] ?? 0;
  const sel = new Date(selectedDay);
  // How long this pay cycle has left: the plain-words version of the old "23 days" circle.
  const cycleLeft = month?.payday
    ? P.daysLeft > 1
      ? t('{n} days to payday', { n: P.daysLeft })
      : t('Payday is tomorrow')
    : P.daysLeft > 1
      ? t('{n} days left this month', { n: P.daysLeft })
      : t('Last day of the month');

  return (
    <View style={{ flex: 1 }}>
      <GlowBackground mood={fast ? 'fast' : 'calm'} />
      <ScrollView
        {...tourScroll.props}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 200 }}
        showsVerticalScrollIndicator={false}>
        {/* top */}
        <RiseIn style={styles.top}>
          <View style={styles.streak}>
            <Flame size={16} color={colors.muted} />
            <Text style={styles.streakText}>
              {streak > 0 ? <Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{streak} </Text> : null}
              {streak > 0 ? (streak > 1 ? t('days logged') : t('day logged')) : t('Log today to start a streak')}
            </Text>
          </View>
          {totalSaved > 0 && (
            <Pressable style={styles.saved} hitSlop={8} onPress={() => router.push('/goals')} accessibilityRole="button" accessibilityLabel={t('{amount} saved in total', { amount: baht(totalSaved) })}>
              <Text style={styles.streakText}>
                <Text style={{ fontFamily: fonts.medium, color: colors.ink, fontVariant: ['tabular-nums'] }}>{baht(totalSaved)} </Text>
                {t('saved')}
              </Text>
              <CaretRight size={12} color={colors.muted} weight="bold" />
            </Pressable>
          )}
          <Squish
            ref={tourSpot('bell')}
            style={styles.bell}
            onPress={() => setBellOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={bellCount ? t('From Kip, {n} new', { n: bellCount }) : t('From Kip')}>
            <Bell size={20} color={colors.ink} weight={bellCount ? 'fill' : 'regular'} />
            {bellCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellNum}>{bellCount > 9 ? '9+' : bellCount}</Text>
              </View>
            )}
          </Squish>
        </RiseIn>

        <RiseIn delay={60}>
          <Text style={styles.hello}>
            {firstName ? t('Hello, {name}', { name: firstName }) : t('Hello, there')}
            {'\n'}
            <Text style={{ color: colors.soft }}>{cycleLeft}</Text>
          </Text>
        </RiseIn>

        {/* the two numbers (approved mockup G2): the one that matters on the left, big; the other on the right.
            Over (28 Nov): the same "Left today / Left this month" label as always, the number below zero with a real
            minus, and an orange "Over" you can tap. Only one number is orange at a time:
            once the month is used up, "over today" means nothing, so the month leads and today just says what you spent. */}
        <RiseIn delay={120} style={[styles.nums, stacked && styles.numsStacked]}>
          {overPlan && isTodaySelected ? (
            <Pressable
              style={stacked ? { flexShrink: 1 } : styles.lead}
              onPress={() => router.push('/month')}
              accessibilityRole="button"
              accessibilityLabel={t('Your plan is {amount} more than your pay — see the plan', { amount: baht(fit!.overPay) })}>
              <CountUp value={fit!.overPay} format={Big} style={[styles.n1, { color: colors.orangeText }]} fit />
              <View style={styles.overLbl}>
                <View style={styles.overPill}>
                  <Text style={styles.overPillText}>{t('Plan is over your pay')}</Text>
                  <CaretRight size={10} color={colors.orangeText} weight="bold" />
                </View>
              </View>
              <Text style={styles.l2}>{t('Pay {pay} · plan {plan}', { pay: baht(fit!.income), plan: baht(fit!.planned) })}</Text>
            </Pressable>
          ) : monthOver && isTodaySelected ? (
            <Pressable
              style={stacked ? { flexShrink: 1 } : styles.lead}
              onPress={() => setOverOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t('{amount} over this month — see what it changes', { amount: baht(overMonth) })}>
              <CountUp value={overMonth} format={BigOver} style={[styles.n1, { color: colors.orangeText }]} fit />
              <View style={styles.overLbl}>
                <Text style={[styles.l1, styles.l1Row]}>{t('Left this cycle')}</Text>
                <View style={styles.overPill}>
                  <Text style={styles.overPillText}>{t('Over budget')}</Text>
                  <CaretRight size={10} color={colors.orangeText} weight="bold" />
                </View>
              </View>
              <Text style={styles.l2}>{t('Spending money was {amount}', { amount: baht(spendBudget) })}</Text>
            </Pressable>
          ) : (
            <Pressable
              ref={tourSpot('today')}
              style={stacked ? { flexShrink: 1 } : styles.lead}
              disabled={!showOverToday && !isTodaySelected}
              onPress={() => (showOverToday ? setOverOpen(true) : setTodayOpen(true))}
              accessibilityRole={showOverToday || isTodaySelected ? 'button' : undefined}
              accessibilityLabel={
                showOverToday
                  ? t('{amount} over today — see what it changes', { amount: baht(overToday) })
                  : isTodaySelected
                    ? t('{amount} left to spend today — see how it’s worked out', { amount: baht(leftToday) })
                    : undefined
              }>
              <CountUp
                value={isTodaySelected ? (showOverToday ? overToday : leftToday) : shownSpent}
                format={showOverToday ? BigOver : Big}
                style={[styles.n1, showOverToday && { color: colors.orangeText }]}
                fit
              />
              {showOverToday ? (
                <View style={styles.overLbl}>
                  <Text style={[styles.l1, styles.l1Row]}>{t('Left to spend today')}</Text>
                  <View style={styles.overPill}>
                    <Text style={styles.overPillText}>{t('Over budget')}</Text>
                    <CaretRight size={10} color={colors.orangeText} weight="bold" />
                  </View>
                </View>
              ) : (
                isTodaySelected ? (
                  <View style={styles.todayLbl}>
                    <Text style={[styles.l1, { marginTop: 0 }]}>{t('Left to spend today')}</Text>
                    <CaretRight size={10} color={colors.muted} weight="bold" />
                  </View>
                ) : (
                  <View style={styles.lblRow}>
                    <Text style={[styles.l1, styles.l1Row]}>{t('Spent {day} {date}', { day: dayShort(sel.getDay()), date: sel.getDate() })}</Text>
                  </View>
                )
              )}
              {isTodaySelected && <Text style={styles.l2}>{t('{spent} spent of {total}', { spent: baht(spent.today), total: baht(dailyToday) })}</Text>}
            </Pressable>
          )}
          {monthOver && isTodaySelected ? (
            <Pressable
              style={stacked ? { alignItems: 'flex-start' } : styles.side}
              onPress={() => router.push('/history')}
              accessibilityRole="button"
              accessibilityLabel={t('{amount} spent today — see history', { amount: baht(spent.today) })}>
              <CountUp value={spent.today} format={Small} style={[styles.n2, !stacked && styles.n2Side]} fit />
              <View style={[styles.lblRow, !stacked && { justifyContent: 'flex-end' }]}>
                <Text style={[styles.l1, styles.l1Row, !stacked && styles.right]}>{t('Spent today')}</Text>
              </View>
              <Text style={[styles.l2, !stacked && styles.right]}>{t('Payday resets it')}</Text>
            </Pressable>
          ) : (
            <Pressable
              style={stacked ? { alignItems: 'flex-start' } : styles.side}
              onPress={() => router.push('/history')}
              accessibilityRole="button"
              accessibilityLabel={t('{amount} left this cycle — see history', { amount: baht(leftMonth) })}>
              <CountUp value={leftMonth} format={Small} style={[styles.n2, !stacked && styles.n2Side]} fit />
              <View style={[styles.lblRow, !stacked && { justifyContent: 'flex-end' }]}>
                <Text style={[styles.l1, styles.l1Row, !stacked && styles.right]}>{t('Left this cycle')}</Text>
              </View>
              <Text style={[styles.l2, !stacked && styles.right]}>{overPlan ? t('of {amount} planned', { amount: baht(spendBudget) }) : t('of {amount}', { amount: baht(spendBudget) })}</Text>
              {extraIn > 0 && <Text style={styles.extraIn}>{t('incl. +{amount} extra', { amount: baht(extraIn) })}</Text>}
            </Pressable>
          )}
        </RiseIn>

        {/* The week and found slips, right under the numbers (ก้อย 1 Dec: in place of the black Log spending button). */}
        <RiseIn delay={200} style={{ paddingHorizontal: 20, marginTop: 20 }}>
          <View ref={tourSpot('week')} collapsable={false}>
            <View style={styles.weekHead}>
              <Text style={styles.weekLbl}>{t('This week')}</Text>
              <Squish style={styles.calBtn} accessibilityRole="button" onPress={() => router.push('/calendar' as never)}>
                <CalendarBlank size={15} color={colors.ink} />
                <Text style={styles.calText}>{t('Full calendar')}</Text>
              </Squish>
            </View>
            <WeekStrip start={P.start} end={P.end} byDay={spent.byDay} daily={dailyPlan} selected={selectedDay} onSelect={(d) => setDayOpen(d)} now={now} />
          </View>
        </RiseIn>

        {/* Kip finding slips: only when there's something to set up or something new */}
        <SlipFinder isPlus={isPlus} />

        {/* the pay month, small: spent so far against the plan's line. Tap for the whole chart. */}
        {spendBudget > 0 && (
          <RiseIn delay={180} style={{ paddingHorizontal: 20, marginTop: 16 }}>
            <Pressable ref={tourSpot('month')} style={styles.paceRow} onPress={() => setPaceOpen(true)} accessibilityRole="button" accessibilityLabel={t('This pay month — see the details')}>
              <View style={styles.paceHead}>
                <Text style={styles.weekLbl}>{t('This pay month')}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={styles.paceSpent}>{t('{spent} spent of {total}', { spent: baht(line.spent), total: baht(spendBudget) })}</Text>
                  <CaretRight size={12} color={colors.muted} weight="bold" />
                </View>
              </View>
              <View style={styles.paceTrack}>
                <View style={[styles.paceFill, { width: `${Math.min(100, Math.max(2, (line.spent / spendBudget) * 100))}%`, backgroundColor: line.inside ? colors.limeDeep : colors.orange }]} />
                <View style={[styles.paceMark, { left: `${Math.min(100, Math.max(0, (planSoFar / spendBudget) * 100))}%` }]} />
              </View>
              <View style={styles.paceFoot}>
                <Text style={styles.paceNote}>{t('Plan so far {amount}', { amount: baht(planSoFar) })}</Text>
                {/* The verdict (approved 1 Dec): no working it out — over, under or on plan, against the plan for today. */}
                <Text style={[styles.paceVerdict, line.spent - planSoFar > 10 ? { color: colors.orangeText } : null]}>
                  {line.spent - planSoFar > 10
                    ? t('{amount} over plan', { amount: baht(line.spent - planSoFar) })
                    : planSoFar - line.spent > 10
                      ? t('{amount} under plan', { amount: baht(planSoFar - line.spent) })
                      : t('On plan')}
                </Text>
              </View>
            </Pressable>
          </RiseIn>
        )}

        {/* bills */}
        {bills.length > 0 && (
          <RiseIn delay={300} style={{ paddingHorizontal: 20 }}>
            <View ref={tourSpot('bills')} collapsable={false}>
              <Section title={t('Bills this cycle')} right={t('{n} of {total} paid', { n: bills.filter((b) => b.paid).length, total: bills.length })} inset={false} />
              <BillStack bills={bills} onPaid={(k, p) => setPaid(k, p)} subs={subsLine} compact onAll={() => setAllBills(true)} />
              <Sheet open={allBills} onClose={() => setAllBills(false)} title={t('Bills this cycle')}>
                <BillStack bills={bills} onPaid={(k, p) => setPaid(k, p)} subs={subsLine} />
              </Sheet>
              {asking && (
                <BillAmountSheet
                  name={asking.name}
                  planned={asking.planned}
                  onClose={() => setAsking(null)}
                  onPaid={(actual) => {
                    const k = asking.key;
                    setAsking(null);
                    setPaid(k, true, false, actual);
                  }}
                />
              )}
            </View>
          </RiseIn>
        )}
        {/* goal */}
        <RiseIn delay={300}>
          <Section title={goals.length > 1 ? t('Your goals') : goal?.kind === 'monthly' ? t('Savings goals') : t('Your goal')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={322} decelerationRate="fast" style={styles.rowOuter} contentContainerStyle={styles.rowInner}>
            {goals.map((g) => (
              <GoalCard
                key={g.id}
                g={{ ...g, perMonth: split.get(g.id) ?? 0, arrives: arrive.get(g.id) ?? null, added: addedTo(g.id) }}
                width={Math.min(312, width - 60)}
                onPress={() => router.push('/goals')}
                accessibilityLabel={
                  g.kind === 'monthly'
                    ? t('{goal}, {amount} a month', { goal: g.title, amount: baht(split.get(g.id) ?? 0) })
                    : t('{goal}, {pct}% saved', { goal: g.title, pct: g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0 })
                }
              />
            ))}
            {goals.length < MAX_GOALS && (
              <Squish onPress={() => openFeature('goals')} style={styles.addGoal} accessibilityRole="button" accessibilityLabel={isPlus ? t('Add a goal') : t('Pin 2 more goals')}>
                <Image source={ICON3D.piggy} style={{ width: 66, height: 66 }} contentFit="contain" />
                <Text style={styles.addGoalText}>{isPlus ? t('Add a goal') : t('Pin 2 more goals')}</Text>
                {!isPlus && <Text style={styles.quiet}>Plus</Text>}
              </Squish>
            )}
          </ScrollView>
        </RiseIn>

        {/* left to spend */}
        <RiseIn delay={360}>
          <Section title={t('Left to spend')} right={t('Your saving plan')} onRight={() => router.push('/month')} caret />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rowOuter} contentContainerStyle={styles.rowInner}>
            {spendTiles.map(({ s, left, going }, i) => {
              return (
                <Squish
                  key={s.key}
                  onPress={() => setCatOpen(s.key)}
                  accessibilityRole="button"
                  accessibilityLabel={t('{category}: {left} left of {total}', { category: t(CATEGORY[s.key].name), left: baht(left), total: baht(s.amount) })}>
                  <Glass radius={24} innerStyle={styles.cat}>
                    <View style={{ width: 64, height: 64, marginBottom: 12 }}>
                      <Ring pct={s.amount ? left / s.amount : 0} color={going ? colors.orange : colors.limeDeep} delay={500 + i * 80} />
                      <Float delay={i * 600} style={StyleSheet.absoluteFill}>
                        <Image source={ICON3D[CAT_ICON3D[s.key]]} style={{ width: 40, height: 40, margin: 12 }} contentFit="contain" />
                      </Float>
                    </View>
                    <Text style={styles.catName} numberOfLines={1}>
                      {catShort(s.key)}
                    </Text>
                    <Text style={styles.catBig}>{baht(left)}</Text>
                    {going ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.orange }} />
                        <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.orangeText }}>{t('Going fast')}</Text>
                      </View>
                    ) : (
                      <Text style={styles.catOf}>{t('of {amount}', { amount: baht(s.amount) })}</Text>
                    )}
                  </Glass>
                </Squish>
              );
            })}
          </ScrollView>
        </RiseIn>

        {/* Plus: only for people who don't have it yet */}
        {!isPlus && (
          <RiseIn delay={420}>
            <Section title={t('Do more with Kip')} right="Plus" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.rowOuter, { marginTop: -38, marginBottom: -46 }]}
              contentContainerStyle={[styles.rowInner, { paddingTop: 56 }]}>
              {plusCards.map((c, i) => (
                <Squish key={c.f} onPress={() => openFeature(c.f)} style={styles.plus} accessibilityRole="button" accessibilityLabel={t('{title} — Plus', { title: c.title })}>
                  <Float delay={i * 700} style={styles.plusIcon}>
                    <Image source={ICON3D[c.icon]} style={{ width: 84, height: 84 }} contentFit="contain" />
                  </Float>
                  <Text style={styles.plusTitle} numberOfLines={2}>
                    {c.title}
                  </Text>
                  <Text style={styles.plusTeaser} numberOfLines={2}>
                    {c.teaser}
                  </Text>
                  <View style={styles.tryc}>
                    <Text style={styles.trycText}>{t('Try free')}</Text>
                  </View>
                </Squish>
              ))}
            </ScrollView>
          </RiseIn>
        )}

      </ScrollView>

      {paceOpen && month && (
        <PaceSheet
          pace={line}
          budget={spendBudget}
          total={P.total}
          start={P.start}
          end={P.end}
          left={leftMonth}
          daysAfter={P.daysLeft - 1}
          perDayAfter={P.daysLeft > 1 ? Math.floor(leftMonth / (P.daysLeft - 1) / 10) * 10 : 0}
          cats={month.spend
            .map((x) => ({ key: x.key, spent: spent.byCat[x.key] ?? 0, budget: x.amount }))
            .filter((c) => c.spent > 0)
            .sort((a, b) => b.spent - a.spent)
            .slice(0, 3)}
          onCat={(k) => setCatOpen(k)}
          onClose={() => setPaceOpen(false)}
        />
      )}
      {bankOpen && month && paydayNotice && (
        <BankSheet
          amount={savingTotal(month)}
          day={month.payday}
          parts={paydayNotice.parts}
          onClose={() => setBankOpen(false)}
          onDone={async (b: BankKey) => {
            if (!profile) return;
            const err = await saveBankTransfer(profile.id, { amount: savingTotal(month), day: month.payday, bank: b, at: new Date().toISOString() });
            setBankOpen(false);
            await refreshProfile();
            flash(err ? t('Couldn’t save: {msg}', { msg: err }) : t('Set. On payday Kip checks it went through'));
          }}
        />
      )}
      {cancelFor && cancelChoice(cancelFor) && (
        <CancelSheet c={cancelChoice(cancelFor)!} onClose={() => setCancelFor(null)} onDone={(to) => cancelDone(cancelFor, to)} />
      )}
      {recapOpen && month && (
        <RecapSheet
          recap={recapOpen}
          month={month}
          isPlus={isPlus}
          goalSaved={goal?.saved ?? 0}
          onApply={applySuggestion}
          onSkip={(sg) => hide(sg.id, sg.kind === 'sub' ? Date.now() + 365 * 86_400_000 : Date.now() + 40 * 86_400_000)}
          onLocked={() => {
            setRecapOpen(false);
            setSheet('talk');
          }}
          onClose={() => setRecapOpen(false)}
        />
      )}
      {dayOpen && <DaySheet day={dayOpen} {...dayOf(dayOpen)} daily={dailyPlan} onClose={() => setDayOpen(null)} />}
      {/* The bell (ก้อย 1 Dec): Kip's notes, reminders and questions, all in one place, newest first. */}
      <BellSheet
        open={bellOpen}
        onClose={() => setBellOpen(false)}
        title={t('From Kip')}
        sub={bellCount ? (bellCount > 1 ? t('{n} things waiting for you', { n: bellCount }) : t('1 thing waiting for you')) : t('Nothing new right now')}>
        {kipDone && <KipDone text={kipDone.text} busy={noticeBusy} onUndo={undoNotice} />}
        {overPayShown && fit && (
          <OverPayCard
            overPay={fit.overPay}
            billsOver={fit.billsOver}
            bills={fit.bills}
            income={fit.income}
            onPay={() => (setBellOpen(false), router.push('/profile?open=pay' as never))}
            onPlan={() => (setBellOpen(false), router.push('/month'))}
            // Closed: back in a week, or sooner if the gap changes (a new number is a new card).
            onClose={() => hide(`overpay:${fit.overPay}`, now.getTime() + 7 * 864e5)}
          />
        )}
        {allNotices.map((n) => (
          <KipNotice
            key={n.id}
            notice={n}
            index={0}
            count={1}
            busy={noticeBusy}
            isPlus={isPlus}
            onLocked={() => (setBellOpen(false), setSheet('talk'))}
            onDo={() => doNotice(n)}
            onLater={() => later(n)}
          />
        ))}
        {paydaySaved && (
          <Squish style={styles.payday} onPress={() => (setBellOpen(false), router.push('/goals'))} accessibilityRole="button">
            <Kip mood="celebrate" size={56} />
            <View style={{ flex: 1 }}>
              <Text style={styles.paydayTitle}>{t('Payday. {amount} went to {goal}', { amount: baht(goalPerMonth), goal: short })}</Text>
              <Text style={styles.paydayText}>
                {goalDate ? t('{saved} saved, on track for {date}', { saved: baht(goal?.saved ?? 0), date: monthYear(goalDate) }) : t('{saved} saved so far', { saved: baht(goal?.saved ?? 0) })}
              </Text>
            </View>
          </Squish>
        )}
        {/* Kip's line for today: always here, last, so the bell is never empty. */}
        <Glass radius={24}>
          <Squish style={styles.kipLine} onPress={() => (setBellOpen(false), setKipOpen(true))} accessibilityRole="button" accessibilityLabel={t('Kip says: {text}', { text: say })}>
            <KipStill size={32} />
            <Text style={styles.kipText} numberOfLines={3 + textStep}>
              <Text style={styles.kipName}>Kip </Text>
              {say}
            </Text>
            <View style={styles.readBtn}>
              <Text style={styles.readText}>{t('Read')}</Text>
              <CaretRight size={12} color={colors.muted} weight="bold" />
            </View>
          </Squish>
        </Glass>
      </BellSheet>

      {kipOpen && (
        <KipSheet
          say={say}
          spentToday={t('{spent} of {total}', { spent: baht(spent.today), total: baht(dailyToday) })}
          over={overToday > 0}
          goalName={short}
          goalWhen={goalDate ? monthYear(goalDate) : goal?.monthly ? t('{amount}/mo', { amount: baht(goal.monthly) }) : '—'}
          isPlus={isPlus}
          onAsk={() => openFeature('talk')}
          onClose={() => setKipOpen(false)}
        />
      )}
      <TodaySheet
        info={
          todayOpen && month
            ? {
                base: spendBudget - extraIn - coverIn - billDiff,
                extraIn,
                cover: coverIn,
                coverToday,
                billDiff,
                spentBefore: spent.total - spent.today,
                swept,
                leftAtStart,
                daysLeft: P.daysLeft,
                payday: P.end,
                daily: dailyToday,
                spentToday: spent.today,
                leftToday,
                billsToGo: bills.filter((b) => !b.paid).reduce((a, b) => a + b.amount, 0),
                billsApprox: bills.some((b) => !b.paid && (b.estimate || b.varies)),
                goal: month.goal.amount + month.goalExtra > 0 ? { name: month.goal.isSafetyNet ? t('Safety net') : month.goal.title, amount: month.goal.amount + month.goalExtra } : null,
                safety: month.goal.isSafetyNet ? 0 : month.safety.amount,
              }
            : null
        }
        onClose={() => setTodayOpen(false)}
      />
      {overOpen && (overToday > 0 || overMonth > 0) && (
        <OverSheet
          info={overInfo}
          isPlus={isPlus}
          onCover={coverIt}
          onClose={(msg) => {
            setOverOpen(false);
            if (msg) flash(msg);
          }}
        />
      )}
      {catTile && (
        <CatSheet
          info={{ key: catTile.s.key, name: catShort(catTile.s.key), budget: catTile.s.amount, used: catTile.used, going: catTile.going, daysLeft: P.daysLeft } satisfies CatInfo}
          spends={spendsIn(catTile.s.key)}
          onClose={() => setCatOpen(null)}
        />
      )}
      {toast && (
        <View style={[styles.toast, { bottom: 176 + Math.max(insets.bottom, 12) }]} pointerEvents="none">
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}


      {/* The round + is back for good (ก้อย 1 Dec): one way to log, always in reach. */}
        <Squish
          ref={tourSpot('plus')}
          haptic={false}
          accessibilityRole="button"
          accessibilityLabel={t('Log spending')}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            router.push('/add');
          }}
          style={[styles.fab, { bottom: 104 + Math.max(insets.bottom, 12) - 12 }]}>
          <Plus size={26} color={colors.paper} weight="bold" />
        </Squish>

      {/* First-use tour (approved mockup): once, after Home has loaded */}
      <Tour name="home" stops={homeTour} ready={Boolean(month) && !sheet} scrollBy={tourScroll.scrollBy} />

      {sheet && (
        <PlusSheet open onClose={() => setSheet(null)} onUnlocked={() => unlocked(sheet)} title={pitch[sheet].title} sub={pitch[sheet].sub}>
          {pitch[sheet].body}
        </PlusSheet>
      )}
    </View>
  );
}

function Section({ title, right, onRight, caret, inset = true }: { title: string; right?: string; onRight?: () => void; caret?: boolean; inset?: boolean }) {
  return (
    <View style={[styles.sec, inset && { paddingHorizontal: 20 }]}>
      <Text style={styles.secTitle}>{title}</Text>
      {right ? (
        <Pressable onPress={onRight} disabled={!onRight} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={styles.secRight}>{right}</Text>
          {caret && <CaretRight size={14} color={colors.muted} />}
        </Pressable>
      ) : null}
    </View>
  );
}

/** The short category name on a tile ("Food", not "Food & drinks"). */
function catShort(key: CatKey) {
  const short: Partial<Record<CatKey, string>> = {
    food: t('Food'),
    transport: t('Transport'),
    shopping: t('Shopping'),
    fun: t('Fun'),
    health_beauty: t('Health'),
    learning: t('Learning'),
    giving: t('Giving'),
    other: t('Household'),
    spend_freely: t('Spend freely'),
  };
  return short[key] ?? t(CATEGORY[key].name.split(' &')[0]);
}

const styles = themed(() =>
  StyleSheet.create({
    top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
    streak: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, height: 40 },
    bell: { width: 40, height: 40, borderRadius: 20, marginLeft: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: glassA(0.6), borderWidth: 1, borderColor: glassA(0.9) },
    bellBadge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.orange, alignItems: 'center', justifyContent: 'center' },
    bellNum: { fontFamily: fonts.medium, fontSize: 11, color: colors.onAccent, fontVariant: ['tabular-nums'] },
    streakText: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
    quiet: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    hello: { paddingHorizontal: 20, paddingTop: 20, fontFamily: fonts.regular, fontSize: 30, lineHeight: 36, letterSpacing: -0.9, color: colors.ink },
    l1: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink, marginTop: 4 },
    l2: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, marginTop: 2, fontVariant: ['tabular-nums'] },
    paceVerdict: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
    paceRow: { borderRadius: 24, backgroundColor: colors.paper, paddingHorizontal: 20, paddingVertical: 16, boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 10px 30px rgba(0,0,0,0.06)' },
    paceHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    paceTrack: { height: 8, borderRadius: 4, backgroundColor: inkA(0.07) },
    paceFill: { height: 8, borderRadius: 4 },
    paceMark: { position: 'absolute', top: -4, width: 2, height: 16, borderRadius: 1, backgroundColor: colors.ink },
    paceFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
    paceNote: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
    saved: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 40 },
    payday: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 28, backgroundColor: colors.paper, boxShadow: '0 1px 2px rgba(0,0,0,0.04), 0 10px 30px rgba(0,0,0,0.06)' },
    paydayTitle: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: colors.ink },
    paydayText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 },
    paceSpent: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
    weekHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    weekLbl: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    kipLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 12,
      paddingLeft: 12,
      paddingRight: 16,
      borderRadius: 24,
    },
    kipText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
    readBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4 },
    readText: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
    nums: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 24, paddingHorizontal: 20, paddingTop: 20 },
    numsStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 14 },
    n1: { fontFamily: fonts.medium, fontSize: 60, letterSpacing: -3, lineHeight: 70, marginTop: -8, color: colors.ink, fontVariant: ['tabular-nums'] },
    n2: { fontFamily: fonts.medium, fontSize: 26, letterSpacing: -0.8, lineHeight: 34, color: colors.ink, fontVariant: ['tabular-nums'] },
    lbl: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, marginTop: 4 },
    /** The big number keeps its width (up to three quarters of the row); the small column beside it wraps first. */
    // ก้อย 2 Dec: the two sides share the width 3 : 2, so a longer number shrinks inside its own side instead of
    // crowding the other; the numbers sit on one baseline, the labels on one line, the small lines on one line.
    lead: { flex: 3, minWidth: 0 },
    side: { flex: 2, minWidth: 0, alignItems: 'flex-end' },
    // Lifts the small number so its digits sit on the big number's baseline (measured: 16 px).
    n2Side: { marginBottom: 16, fontSize: 24, letterSpacing: -0.6 },
    lblRow: { height: 28, marginTop: 6, flexDirection: 'row', alignItems: 'center' },
    l1Row: { marginTop: 0 },
    right: { textAlign: 'right' },
    overLbl: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, minHeight: 28, marginTop: 6 },
    todayLbl: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 3, height: 28, marginTop: 6, paddingLeft: 10, paddingRight: 8, borderRadius: 14, backgroundColor: colors.grey },
    overPill: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: 'rgba(226,129,81,0.16)' },
    overPillText: { fontFamily: fonts.medium, fontSize: 12, color: colors.orangeText },
    overText: { color: colors.orangeText, fontFamily: fonts.medium },
    extraIn: { fontFamily: fonts.medium, fontSize: 12, color: colors.lavenderText, marginTop: 2 },
    vbar: { width: 1, height: 56, marginBottom: 4, backgroundColor: inkA(0.08) },
    kipName: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
    say: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 24, color: colors.ink, marginTop: 4 },
    two: { flexDirection: 'row', marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: inkA(0.08) },
    twoR: { flex: 1, borderLeftWidth: 1, borderLeftColor: inkA(0.08), paddingLeft: 16 },
    twoK: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    twoV: { fontFamily: fonts.medium, fontSize: 16, color: colors.ink, marginTop: 2, fontVariant: ['tabular-nums'] },
    foot: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderTopWidth: 1,
      borderTopColor: inkA(0.08),
      backgroundColor: inkA(0.04),
    },
    footText: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    sec: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 32, paddingBottom: 12 },
    secTitle: { fontFamily: fonts.medium, fontSize: 19, letterSpacing: -0.3, color: colors.ink },
    secRight: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    // swipe rows: room for shadows to fade out, then the space is pulled back — no clipped edges
    rowOuter: { marginTop: -20, marginBottom: -30 },
    rowInner: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 48, gap: 12 },
    calBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.card, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
    calText: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
    addGoal: {
      width: 140,
      height: 272,
      borderRadius: 28,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: inkA(0.16),
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      padding: 12,
    },
    addGoalText: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, textAlign: 'center' },
    cat: { width: 136, padding: 16 },
    catName: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
    catBig: { fontFamily: fonts.medium, fontSize: 24, letterSpacing: -0.8, color: colors.ink, marginTop: 1, fontVariant: ['tabular-nums'] },
    catOf: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    plus: { width: 236, height: 136, borderRadius: 24, padding: 16, backgroundColor: colors.solid, boxShadow: '0 1px 2px rgba(17,17,17,0.04), 0 14px 28px rgba(17,17,17,0.12)' },
    plusIcon: { position: 'absolute', right: 2, top: -30 },
    plusTitle: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 20, color: colors.onSolid, maxWidth: 124 },
    plusTeaser: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: whiteA(0.62), marginTop: 4, maxWidth: 124 },
    tryc: { position: 'absolute', left: 16, bottom: 16, height: 28, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.limeDeep, justifyContent: 'center' },
    trycText: { fontFamily: fonts.medium, fontSize: 12, color: colors.onAccent },
    fab: {
      position: 'absolute',
      right: 20,
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: colors.ink,
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: '0 14px 28px rgba(17,17,17,0.28)',
    },
    toast: { position: 'absolute', alignSelf: 'center', backgroundColor: colors.ink, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999 },
    toastText: { fontFamily: fonts.regular, fontSize: 13, color: colors.paper },
    bubble: { alignSelf: 'flex-start', maxWidth: '88%', borderRadius: 16, borderTopLeftRadius: 4, backgroundColor: colors.grey, paddingVertical: 9, paddingHorizontal: 12 },
    bubbleMe: { alignSelf: 'flex-end', borderTopLeftRadius: 16, borderTopRightRadius: 4, backgroundColor: colors.lime },
    bubbleText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.ink },
  }),
);
