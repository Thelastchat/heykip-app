import { MonthTellKip } from '@/components/MonthTellKip';
import { CreateFlow } from '@/components/categories/CreateFlow';
import { OwnCategory } from '@/components/categories/OwnCategory';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { CaretRight, Check, Lock, PencilSimple, Plus } from 'phosphor-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Line, LinearGradient as SvgGradient, Pattern, Rect, Stop } from 'react-native-svg';

import { FormScroll } from '@/components/FormScroll';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { CatBadge } from '@/components/CatIcon';
import { Kip } from '@/components/Kip';
import { isTight } from '@/lib/brain';
import { Glass } from '@/components/glow/Glass';
import { GlowBackground } from '@/components/glow/GlowBackground';
import { RiseIn, Ring, Squish } from '@/components/glow/motion';
import { BillGlyph, billTint } from '@/components/home/BillStack';
import { BILL_TYPES, dueLabel, editBill, guessType, monthsToDue, nextDue, typeName, typeOf, variesOf, yearlySetAside } from '@/lib/everymonth';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui';
import {
  CATEGORY,
  isCustom,
  type CustomCat,
  billsTotal,
  dailyOf,
  addBill,
  lowerBudget,
  removeBill,
  raiseBudget,
  savingTotal,
  spendingTotal,
  takePlan,
  type BillItem,
  type Remind,
  type BillType,
  type CatKey,
  type FreedTo,
  type MonthBudget,
} from '@/lib/budget';
import { monthShort, t } from '@/lib/i18n';
import { CAT_ICON3D, goalIcon3D, ICON3D, type Icon3D } from '@/lib/icons3d';
import { baht } from '@/lib/money';
import { isoDay, shortDate } from '@/lib/setup/plan';
import { colors, fonts, glow, money, radius, glassA, inkA, themed, whiteA, blackA } from '@/theme';
import { DragSheet } from '@/components/DragSheet';
import { GuessSheet } from '@/components/home/GuessSheet';
import { DuePicker } from '@/components/DuePicker';
import { askReminders } from '@/lib/reminders';
import { SubsFinder } from '@/components/SubsFinder';
import { KipStill } from '@/components/KipStill';
import { Tour, type TourStop } from '@/components/Tour';
import { isSubscription, subsOf, subsTotal } from '@/lib/subscriptions';
import { tourSpot, useTourScroll, type TourSpot } from '@/lib/tour';
import { useTextStep } from '@/lib/textSize';

/** This pay cycle: payday → the day before next payday (or the calendar month). */
function period(payday: number | null, now = new Date()) {
  const last = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
  const at = (y: number, m: number, d: number) => new Date(y, m, Math.min(d, last(y, m)));
  if (!payday) return [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 0)] as const;
  const back = now.getDate() < Math.min(payday, last(now.getFullYear(), now.getMonth())) ? 1 : 0;
  const start = at(now.getFullYear(), now.getMonth() - back, payday);
  const next = at(start.getFullYear(), start.getMonth() + 1, payday);
  return [start, new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1)] as const;
}

type Sheet =
  | null
  | { stage: 'addBill' }
  | { stage: 'subs' }
  | { stage: 'guess' }
  | { stage: 'editBill'; which: number | 'rent' }
  | { stage: 'edit'; key: CatKey }
  | { stage: 'freed'; key: CatKey; to: number }
  | { stage: 'take'; key: CatKey; to: number };

export function MonthScreen({
  month,
  loading,
  error,
  save,
  spent,
  isPlus = true,
  onLocked,
  openAdd = false,
  openSubs = false,
  openEdit,
  back = true,
  progress,
}: {
  month: MonthBudget | null;
  loading: boolean;
  error: string | null;
  save: (m: MonthBudget) => void;
  /** Spent so far this month by category — shows what's left on each ring. */
  spent?: Partial<Record<CatKey, number>>;
  /** Free users: changing amounts and money styles are Plus. Bills are facts, so adding one stays free. */
  isPlus?: boolean;
  onLocked?: (f: 'customize') => void;
  /** Opened from Home's "Add to every month": the add sheet is open straight away. */
  openAdd?: boolean;
  /** Opened from Home's "Show Kip your subscriptions". */
  openSubs?: boolean;
  /** Opened from a bill on Home: that bill's edit sheet is open straight away ('rent' or the bill's name). */
  openEdit?: string;
  /** As the tab (false): no back arrow, no Looks good, and room for the bar. */
  back?: boolean;
  /** For the two saving cards (approved 30 Nov): how far the goal and the safety net have got. */
  progress?: { goalSaved: number; goalTarget: number; goalWhen: string | null; goalIcon: Icon3D; goalPhoto?: string | null; goalPhotoKey?: string | null; safetySaved: number };
}) {
  const textStep = useTextStep();
  const insets = useSafeAreaInsets();
  const startEdit = openEdit === 'rent' ? ('rent' as const) : openEdit ? (month?.bills.items ?? []).findIndex((b) => b.name === openEdit) : -1;
  const [creating, setCreating] = useState(false);
  const [own, setOwn] = useState<CustomCat | null>(null);
  const [sheet, setSheet] = useState<Sheet>(
    openEdit === '\u0000guess'
      ? { stage: 'guess' }
      : openSubs
        ? { stage: 'subs' }
        : openAdd
          ? { stage: 'addBill' }
          : startEdit === 'rent' || startEdit >= 0
            ? { stage: 'editBill', which: startEdit }
            : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  // Opened from a bill on Home before the plan had loaded: open its sheet once it has.
  const editOpened = useRef(startEdit === 'rent' || startEdit >= 0);
  useEffect(() => {
    if (editOpened.current || !openEdit || !month) return;
    editOpened.current = true;
    const w = openEdit === 'rent' ? ('rent' as const) : (month.bills.items ?? []).findIndex((b) => b.name === openEdit);
    if (w === 'rent' || w >= 0) setSheet({ stage: 'editBill', which: w });
  }, [month, openEdit]);

  const tourScroll = useTourScroll();
  // Where each section starts, so the three tiles under the ring can jump there (approved 1 Dec).
  const sectionY = useRef<Record<'saving' | 'bills' | 'spend', number>>({ saving: 0, bills: 0, spend: 0 });
  const jump = (k: 'saving' | 'bills' | 'spend') => tourScroll.scrollTo(sectionY.current[k] - 12);

  if (loading || !month) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <GlowBackground />
        {loading ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.muted}>{error ?? t('Finish Setup to see your month.')}</Text>}
      </View>
    );
  }

  const [from, to] = period(month.payday);
  const spending = spendingTotal(month);
  const saving = savingTotal(month);
  const bills = billsTotal(month);
  const overPay = Math.max(0, saving + bills + spending - month.income);
  const planned = saving + bills + spending;
  const subs = subsOf(month);
  const subsSum = subsTotal(subs);
  // Must-haves and nice-to-haves (the same split bills use: nice-to-haves bend first).
  const isNeedKey = (k: CatKey) => ['food', 'transport', 'health_beauty', 'other'].includes(k) || (isCustom(k) && !!CATEGORY[k]?.need);
  const needs = month.spend.filter((x) => isNeedKey(x.key));
  const wants = month.spend.filter((x) => !isNeedKey(x.key));
  const needSum = needs.reduce((a, x) => a + x.amount, 0);
  const wantSum = wants.reduce((a, x) => a + x.amount, 0);
  const tight = isTight(month.inputs);
  const goalAmount = month.goal.amount + month.goalExtra;

  const change = (key: CatKey, amount: number) => {
    const cur = month.spend.find((s) => s.key === key)?.amount ?? 0;
    if (amount === cur) return setSheet(null);
    if (amount < cur) {
      if (month.alwaysFreedTo) {
        save(lowerBudget(month, key, amount, month.alwaysFreedTo));
        return setSheet(null);
      }
      return setSheet({ stage: 'freed', key, to: amount });
    }
    setSheet({ stage: 'take', key, to: amount });
  };
  const edit = (key: CatKey) => (isPlus ? setSheet({ stage: 'edit', key }) : onLocked?.('customize'));

  return (
    <View style={{ flex: 1 }}>
      <GlowBackground />
      {/* room at the bottom for the footer (Tell Kip, Looks good, the tab bar), so the last lines aren't hidden under it */}
      <ScrollView {...tourScroll.props} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 16) + (isPlus ? 84 : 0) + (back ? 96 : 110) }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 18 }}>
          {back && <ScreenHeader back />}
          {/* ก้อย 2 Dec: a big title on the left, change pay as the round button on the right. */}
          <View style={styles.bigHead}>
            <Text style={styles.bigTitle}>{t('Your pay plan')}</Text>
            <Squish style={styles.roundBtn} onPress={() => router.push('/profile?open=pay' as never)} accessibilityRole="button" accessibilityLabel={t('Change pay')}>
              <PencilSimple size={20} color={colors.ink} />
            </Squish>
          </View>
        </View>

        <View ref={tourSpot('planFlow')} collapsable={false}>
          <RiseIn delay={40} style={styles.hero}>
            {/* ก้อย 2 Dec, bento: one wide card with the whole pay as bars (each part of the plan, tap one to read it),
                then the three parts as cards: saved first and bills on the left, spending money tall on the right. */}
            <PayBars
              pay={month.income}
              from={from}
              to={to}
              bars={[
                { key: 'saving', label: t('Saved first'), v: saving, icon: progress?.goalIcon ?? 'piggy' },
                { key: 'bills', label: t('Bills to pay'), v: bills, icon: 'bill' },
                ...month.spend.filter((x) => x.amount > 0).map((x) => ({ key: x.key, label: CATEGORY[x.key]?.name ?? x.key, v: x.amount, icon: CAT_ICON3D[x.key] ?? 'expense' })),
              ]}
              planned={planned}
            />
            <View style={styles.bento}>
              <View style={{ flex: 1, gap: 10 }}>
                <PartCard label={t('Saved first')} v={saving} planned={planned} color={colors.limeDeep} onPress={() => jump('saving')} />
                <PartCard label={t('Bills to pay')} v={bills} planned={planned} color={colors.ink} onPress={() => jump('bills')} />
              </View>
              <Pressable style={{ flex: 1 }} onPress={() => jump('spend')} accessibilityRole="button" accessibilityLabel={`${t('Spending money')} ${baht(spending)}`}>
                <Glass radius={24} style={{ flex: 1 }} innerStyle={[styles.part, { flex: 1 }]}>
                  <View style={styles.partHead}>
                    <View style={[styles.keyRing, { borderColor: colors.orange }]} />
                    <Text style={styles.partLabel} numberOfLines={1}>{t('Spending money')}</Text>
                  </View>
                  <Text style={styles.partAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{baht(spending)}</Text>
                  <Text style={styles.partSub}>{t('{amount}/day', { amount: baht(dailyOf(month)) })}</Text>
                  <CycleTicks from={from} to={to} />
                </Glass>
              </Pressable>
            </View>
          </RiseIn>
          {/* Pay that can't carry the plan, said plainly and kindly (never red): more than the pay, or only the basics. */}
          {/* The plan against the pay, in one line (approved 1 Dec). */}
          <Text style={styles.planLine}>{t('Plan {planned} · pay {pay}', { planned: baht(planned), pay: baht(month.income) })}</Text>
          {overPay > 0 ? (
            <View style={styles.tight}>
              <Kip mood="careful" size={28} plain />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.tightText}>
                  {bills > month.income
                    ? t('Bills alone are {amt} more than your pay. Is your pay right? If it is, see which bills you can lower or cancel.', { amt: baht(bills - month.income) })
                    : t('This plan is {amt} more than your pay. Lower a budget, or update your pay in Profile.', { amt: baht(overPay) })}
                </Text>
                <Pressable onPress={() => (bills > month.income ? jump('bills') : jump('spend'))} style={styles.tightBtn} accessibilityRole="button">
                  <Text style={styles.tightBtnText}>{bills > month.income ? t('Check bills') : t('Lower a budget')}</Text>
                  <CaretRight size={12} color={colors.ink} weight="bold" />
                </Pressable>
              </View>
            </View>
          ) : tight ? (
            <View style={styles.tight}>
              <Kip mood="happy" size={28} plain />
              <Text style={styles.tightText}>{t('{pay} is tight, so this plan covers the basics first. Saving starts when there’s room.', { pay: baht(month.income) })}</Text>
            </View>
          ) : (
            <View style={styles.fits}>
              <Check size={12} color={colors.ink} weight="bold" />
              <Text style={styles.fitsText}>{t('Your plan fits your pay')}</Text>
            </View>
          )}
        </View>

        {/* 1 · Saved first: the goal and the safety net as two clear pots (approved 30 Nov). */}
        <View ref={tourSpot('planSaving')} collapsable={false} onLayout={(e) => (sectionY.current.saving = e.nativeEvent.layout.y)}>
          <Section n={1} title={t('Saved first')} right={baht(saving)} why={t('The moment your pay lands, these come out first — before you can spend them')} />
          <RiseIn delay={140} style={[styles.cardWrap, { flexDirection: 'row', gap: 10 }]}>
            {!month.goal.isSafetyNet && (
              <Pot
                tint={colors.lime}
                kind={t('Goal')}
                // ก้อย 1 Dec: the goal card opens the goal, and shows its cover photo when there is one.
                onPress={() => router.push('/goals')}
                photo={progress?.goalPhoto ?? null}
                photoKey={progress?.goalPhotoKey ?? null}
                icon={progress?.goalIcon ?? 'plane'}
                name={month.goal.title}
                perMonth={goalAmount}
                saved={progress?.goalSaved ?? null}
                target={progress?.goalTarget ?? 0}
                lines={[
                  progress && progress.goalTarget > 0 ? t('{saved} of {target} saved', { saved: baht(progress.goalSaved), target: baht(progress.goalTarget) }) : '',
                  progress?.goalWhen ? t('Reached in {when}', { when: progress.goalWhen }) : '',
                  month.goalExtra > 0 ? t('Includes {amt} moved from your budgets', { amt: baht(month.goalExtra) }) : '',
                ]}
              />
            )}
            <Pot
              dark
              kind={t('Safety net')}
              icon="shield"
              name={t('For emergencies')}
              perMonth={month.goal.isSafetyNet ? goalAmount : month.safety.amount}
              saved={progress?.safetySaved ?? null}
              target={month.safety.target}
              lines={[
                progress && month.safety.target > 0 ? t('{saved} of {target} saved', { saved: baht(progress.safetySaved), target: baht(month.safety.target) }) : '',
                t('3 months of basic costs, for getting sick or losing a job'),
                month.goal.isSafetyNet ? '' : t('Once it’s full, this money goes to your goal'),
              ]}
            />
          </RiseIn>
        </View>

        {/* 2 · Bills */}
        <View onLayout={(e) => (sectionY.current.bills = e.nativeEvent.layout.y)} collapsable={false} />
        <Section n={2} spot="planBills" title={t('Bills to pay')} right={baht(bills)} why={t('Set aside whole, never mixed with spending money')} />
        <RiseIn delay={180} style={styles.cardWrap}>
          <Glass radius={26} innerStyle={styles.card}>
            {/* every bill (rent too) opens its edit sheet: rename, type, amount, how often, delete */}
            <Pressable onPress={() => setSheet({ stage: 'editBill', which: 'rent' })} accessibilityRole="button" accessibilityLabel={t('Edit {name}', { name: t('Rent') })}>
              <Row glyph={{ name: 'Rent', tint: colors.lavender }} title={t('Rent')} sub={month.rentDue?.day ? t('Every month · due on the {day}', { day: month.rentDue.day }) : t('Every month')} amount={baht(month.bills.rent)} right={<CaretRight size={14} color={colors.faint} />} />
            </Pressable>
            {(month.bills.items ?? []).map((b, i) => !isSubscription(b) && (
              <Pressable key={`${b.name}-${i}`} onPress={() => setSheet({ stage: 'editBill', which: i })} accessibilityRole="button" accessibilityLabel={t('Edit {name}', { name: b.name })}>
                <Row
                  glyph={{ name: b.name, type: typeOf(b), tint: billTint(b.name, typeOf(b)) }}
                  title={b.name}
                  sub={
                    b.yearly
                      ? t('{type} · every year, due {month} · {total}', { type: typeName(typeOf(b)), month: dueLabel(b.yearly.due), total: baht(b.yearly.total) })
                      : b.day
                        ? variesOf(b)
                          ? t('{type} · changes each month · due on the {day}', { type: typeName(typeOf(b)), day: b.day })
                          : t('{type} · monthly · due on the {day}', { type: typeName(typeOf(b)), day: b.day })
                        : variesOf(b)
                          ? t('{type} · changes each month', { type: typeName(typeOf(b)) })
                          : t('{type} · monthly', { type: typeName(typeOf(b)) })
                  }
                  amount={b.yearly ? t('{amount}/mo', { amount: baht(b.amount) }) : baht(b.amount)}
                  divider
                  right={<CaretRight size={14} color={colors.faint} />}
                />
              </Pressable>
            ))}
            <Pressable onPress={() => setSheet({ stage: 'guess' })} accessibilityRole="button" accessibilityLabel={t('Change Kip’s bill guess')}>
              <Row
                glyph={{ name: 'Other bills', tint: colors.sand }}
                title={t('Room for other bills')}
                sub={t('Kip’s estimate — it shrinks as you add real ones')}
                amount={`~${baht(month.bills.guess)}`}
                divider
                right={<CaretRight size={14} color={colors.faint} />}
              />
            </Pressable>
            <Pressable onPress={() => setSheet({ stage: 'addBill' })} style={styles.addRow} accessibilityRole="button">
              <View style={styles.addDot}>
                <Plus size={13} color={colors.paper} weight="bold" />
              </View>
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.muted }}>{t('Add a bill · Netflix, phone, gym…')}</Text>
            </Pressable>
          </Glass>
        </RiseIn>

        {/* Subscriptions (asked 1 Dec): the bills you can cancel, as their own group inside Bills — what each costs, when
            it renews, the total a month and a year, and Kip finding the ones that never send a slip. */}
        <RiseIn delay={200} style={[styles.cardWrap, { marginTop: 12 }]}>
          <Glass radius={26} innerStyle={styles.card}>
            <Pressable onPress={() => router.push('/subscriptions' as never)} style={styles.subsHead} accessibilityRole="button" accessibilityLabel={t('Subscriptions')}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>{t('Subscriptions')}</Text>
                <Text style={styles.sub}>
                  {subs.length
                    ? t('{n} you can cancel · {year} a year', { n: subs.length, year: baht(subsSum.perYear) })
                    : t('Bills you can cancel, like Netflix or a gym')}
                </Text>
              </View>
              <Text style={styles.amount}>{subs.length ? t('{amount}/mo', { amount: baht(subsSum.perMonth) }) : ''}</Text>
              <CaretRight size={14} color={colors.faint} />
            </Pressable>
            {subs.map((x) => {
              const b = (month.bills.items ?? [])[x.index];
              return (
                <Pressable key={`sub-${x.index}`} onPress={() => setSheet({ stage: 'editBill', which: x.index })} accessibilityRole="button" accessibilityLabel={t('Edit {name}', { name: x.name })}>
                  <Row
                    glyph={{ name: x.name, type: typeOf(b), tint: billTint(x.name, typeOf(b)) }}
                    title={x.name}
                    sub={x.next ? t('Renews {date}', { date: shortDate(x.next) }) : x.yearly ? t('Every year') : t('Every month')}
                    amount={x.yearly ? t('{amount}/mo', { amount: baht(x.perMonth) }) : baht(x.charge)}
                    divider
                    right={<CaretRight size={14} color={colors.faint} />}
                  />
                </Pressable>
              );
            })}
            <Pressable onPress={() => setSheet({ stage: 'subs' })} style={styles.addRow} accessibilityRole="button" accessibilityLabel={t('Find subscriptions you forgot')}>
              <KipStill size={20} />
              <Text style={{ flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.muted }}>{t('Find subscriptions you forgot')}</Text>
              <CaretRight size={14} color={colors.faint} />
            </Pressable>
          </Glass>
        </RiseIn>
        {notice ? <Text style={[styles.note, { color: colors.ink }]}>{notice}</Text> : null}

        {/* 3 · Spending, as must-haves and nice-to-haves (approved 30 Nov): bills take from nice-to-haves first. */}
        <View onLayout={(e) => (sectionY.current.spend = e.nativeEvent.layout.y)} collapsable={false} />
        <Section
          n={3}
          spot="planSpend"
          title={t('Spending money')}
          right={baht(spending)}
          why={t('When bills go up, Kip trims “Nice to have” first')}
        />
        <View style={styles.spendTiles}>
          <Glass radius={20} style={{ flex: 1 }} innerStyle={styles.tile}>
            <Text style={styles.legendLabel}>{t('This cycle')}</Text>
            <Text style={styles.legendAmount}>{baht(spending)}</Text>
          </Glass>
          <Glass radius={20} style={{ flex: 1 }} innerStyle={styles.tile}>
            <Text style={styles.legendLabel}>{t('Planned per day')}</Text>
            <Text style={styles.legendAmount}>{t('{amount}/day', { amount: baht(dailyOf(month)) })}</Text>
          </Glass>
        </View>
        {needs.length > 0 && wants.length > 0 && (
          <View style={styles.split}>
            <View style={{ flex: needSum, backgroundColor: colors.orange, borderRadius: 99 }} />
            <View style={{ flex: wantSum, backgroundColor: PEACH_SOFT, borderRadius: 99 }} />
          </View>
        )}
        {[
          { label: t('Must-haves'), list: needs, sum: needSum, tint: colors.orange },
          { label: t('Nice to have'), list: wants, sum: wantSum, tint: PEACH_SOFT },
        ]
          .filter((g) => g.list.length > 0)
          .map((g, gi) => (
            <View key={g.label}>
              <View style={styles.group}>
                <View style={[styles.legendDot, { backgroundColor: g.tint }]} />
                <Text style={styles.groupLabel}>{g.label}</Text>
                <Text style={styles.groupSum}>{baht(g.sum)}</Text>
              </View>
              {gi === 0 && (
                <View style={styles.tableHead}>
                  <Text style={[styles.tableHeadText, { flex: 1 }]}>{t('Category')}</Text>
                  <View style={styles.nums}>
                    <Text style={[styles.tableHeadText, styles.colSet]}>{t('Set')}</Text>
                    <Text style={[styles.tableHeadText, styles.colNum]}>{t('Left')}</Text>
                  </View>
                  <View style={{ width: 14 }} />
                </View>
              )}
              <RiseIn delay={220 + gi * 40} style={styles.cardWrap}>
                <Glass radius={26} innerStyle={styles.card}>
                  {g.list.map((s, i) => {
                    const c = CATEGORY[s.key];
                    const used = spent?.[s.key] ?? 0;
                    const left = Math.max(0, s.amount - used);
                    return (
                      <Pressable
                        key={s.key}
                        onPress={() => (isCustom(s.key) ? setOwn(s.key) : edit(s.key))}
                        accessibilityRole="button"
                        accessibilityLabel={t('{name}, {amount}, {left} left. Change', { name: c.name, amount: baht(s.amount), left: baht(left) })}
                        style={[styles.row, i > 0 && styles.divider]}>
                        <View style={{ width: 40, height: 40 }}>
                          <Ring pct={s.amount ? left / s.amount : 0} size={40} stroke={4} color={colors.limeDeep} delay={300 + i * 60} />
                          <Image source={ICON3D[CAT_ICON3D[s.key]]} style={{ position: 'absolute', left: 8, top: 8, width: 24, height: 24 }} contentFit="contain" />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.rowName} numberOfLines={2}>
                            {c.name}
                          </Text>
                        </View>
                        {/* ก้อย 1 Dec: the amounts never wrap ("฿54,00 / 0"); a wider Set column, and they shrink a little if they must. */}
                        <View style={styles.nums}>
                          <Text style={[styles.amount, styles.colSet]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{baht(s.amount)}</Text>
                          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.colLeft, styles.colNum, used > s.amount && { color: colors.orangeText }]}>{spent ? (used > s.amount ? `−${baht(used - s.amount)}` : baht(left)) : '—'}</Text>
                        </View>
                        {isPlus ? <CaretRight size={14} color={colors.faint} /> : <MiniLock />}
                      </Pressable>
                    );
                  })}
                </Glass>
              </RiseIn>
            </View>
          ))}
        <RiseIn delay={300} style={[styles.cardWrap, { marginTop: 10 }]}>
          <Glass radius={26} innerStyle={styles.card}>
            <Pressable onPress={() => setCreating(true)} accessibilityRole="button" accessibilityLabel={t('Create your own')} style={styles.row}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: inkA(0.06), alignItems: 'center', justifyContent: 'center' }}>
                <Plus size={18} color={colors.ink} weight="bold" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.rowName}>{t('Create your own')}</Text>
                <Text style={styles.sub}>{t('Your own name, icon and money a month')}</Text>
              </View>
            </Pressable>
          </Glass>
        </RiseIn>
        {creating && <CreateFlow onClose={() => setCreating(false)} />}
        {own && month && (
          <OwnCategory
            cat={own}
            month={month}
            spent={spent?.[own] ?? 0}
            save={save}
            isPlus={isPlus}
            onAmount={() => {
              setSheet({ stage: 'edit', key: own });
              setOwn(null);
            }}
            onLocked={() => {
              setOwn(null);
              onLocked?.('customize');
            }}
            onDone={() => setOwn(null)}
            onClose={() => setOwn(null)}
          />
        )}

        <Text style={styles.note}>
          {t('Changing a number? Kip rebalances the rest so your month still adds up.')}
          {!isPlus ? t(' Changing amounts is Plus.') : ''}
        </Text>
        <RiseIn delay={260} style={styles.cardWrap}>
          <Glass radius={22} innerStyle={styles.leftovers}>
            <Image source={ICON3D.shield} style={{ width: 40, height: 40 }} contentFit="contain" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: colors.ink }}>{t('Unspent money isn’t lost')}</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted }}>
                {t('Spending money you didn’t use, and bill money set aside but not needed, moves to your safety net on payday.')}
              </Text>
            </View>
          </Glass>
        </RiseIn>
        <Text style={styles.note}>
          {t('Starting split based on what Thai households spend (Ministry of Commerce, 2025), adjusted for one person. After your first month, I’ll match it to how you really spend.')}
        </Text>
        {error ? <Text style={[styles.note, { color: colors.orange }]}>{error}</Text> : null}
      </ScrollView>

      {/* Under the clock: the page fades out as it scrolls up, so titles never sit on top of the time (ก้อย 1 Dec). */}
      <View pointerEvents="none" style={[styles.topFade, { height: insets.top + 20 }]}>
        <TopFade />
      </View>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + (back ? 8 : 84) }]}>
        <FooterFade />
        {isPlus && <MonthTellKip month={month} save={save} />}
        {back && <Button label={t('Looks good')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
      </View>
      <BottomSheet open={sheet !== null && sheet.stage !== 'guess'} onClose={() => setSheet(null)}>
        {sheet?.stage === 'addBill' && (
          <AddBill
            month={month}
            onAdd={(name, amount, extra) => {
              const r = addBill(month, name, amount, extra, { living: true });
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              save(r.month);
              setNotice(
                r.fromFun === 0 && r.fromGoal === 0 && r.fromLiving === 0
                  ? t('{name} added — it fits inside my bill guess, so nothing else changed.', { name })
                  : t('{name} added: {parts}.', {
                      name,
                      parts: [
                        r.fromGuess ? t('{amt} from my bill guess', { amt: baht(r.fromGuess) }) : '',
                        r.fromFun ? t('{amt} from fun money', { amt: baht(r.fromFun) }) : '',
                        r.fromGoal ? t('{amt} from {goal}', { amt: baht(r.fromGoal), goal: month.goal.title }) : '',
                        r.fromLiving ? t('{amt} from living money', { amt: baht(r.fromLiving) }) : '',
                      ]
                        .filter(Boolean)
                        .join(', '),
                    }),
              );
              setSheet(null);
            }}
          />
        )}
        {sheet?.stage === 'subs' && (
          <SubsFinder
            month={month}
            isPlus={isPlus}
            onLocked={() => {
              setSheet(null);
              onLocked?.('customize');
            }}
            onAdd={(next, names) => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              save(next);
              setNotice(names.length === 1 ? t('{name} added to Every month.', { name: names[0] }) : t('{n} subscriptions added to Every month.', { n: names.length }));
              setSheet(null);
            }}
          />
        )}
        {sheet?.stage === 'editBill' && (
          <AddBill
            month={month}
            which={sheet.which}
            onAdd={() => {}}
            onEdit={(r, name) => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              save(r.month);
              setNotice(
                r.freed > 0
                  ? t('{name} updated — {amt} a month back to {goal}.', { name, amt: baht(r.freed), goal: month.goal.title })
                  : r.fromFun + r.fromGoal + r.fromGuess + r.fromLiving > 0
                    ? t('{name} updated: {parts}.', {
                        name,
                        parts: [
                          r.fromGuess ? t('{amt} from my bill guess', { amt: baht(r.fromGuess) }) : '',
                          r.fromFun ? t('{amt} from fun money', { amt: baht(r.fromFun) }) : '',
                          r.fromGoal ? t('{amt} from {goal}', { amt: baht(r.fromGoal), goal: month.goal.title }) : '',
                          r.fromLiving ? t('{amt} from living money', { amt: baht(r.fromLiving) }) : '',
                        ]
                          .filter(Boolean)
                          .join(', '),
                      })
                    : t('{name} updated.', { name }),
              );
              setSheet(null);
            }}
            onDelete={(i, name) => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              save(removeBill(month, i));
              setNotice(t('{name} deleted — its money goes back to {goal}.', { name, goal: month.goal.title }));
              setSheet(null);
            }}
          />
        )}
        {sheet?.stage === 'edit' && <EditAmount month={month} cat={sheet.key} onDone={(amount) => change(sheet.key, amount)} />}
        {sheet?.stage === 'freed' && (
          <Freed
            month={month}
            cat={sheet.key}
            to={sheet.to}
            onDone={(dest, always) => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              save({ ...lowerBudget(month, sheet.key, sheet.to, dest), alwaysFreedTo: always ? dest : null });
              setSheet(null);
            }}
          />
        )}
        {sheet?.stage === 'take' && (
          <Take
            month={month}
            cat={sheet.key}
            to={sheet.to}
            onYes={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              save(raiseBudget(month, sheet.key, sheet.to));
              setSheet(null);
            }}
            onChoose={() => setSheet({ stage: 'edit', key: sheet.key })}
          />
        )}
      </BottomSheet>
      {sheet?.stage === 'guess' && (
        <GuessSheet
          month={month}
          onClose={() => setSheet(null)}
          onSave={(next, note) => {
            setSheet(null);
            save(next);
            setNotice(note);
          }}
        />
      )}
      {/* First visit (approved coach marks): what each part of the plan is */}
      <Tour name="plan" stops={planTour} ready={!sheet} scrollBy={tourScroll.scrollBy} />
    </View>
  );
}


/** Each part is at least wide enough to read its amount (฿12,345), however small its share. */
function FlowPart({ flex, color, label, amount, delay, kind }: { flex: number; color: string; label: string; amount: number; delay: number; kind: 'accent' | 'solid' | 'plain' }) {
  if (flex <= 0) return null;
  return (
    <Animated.View
      entering={FadeInLeft.delay(300 + delay).duration(700)}
      style={{ flex, minWidth: 76, backgroundColor: color, justifyContent: 'flex-end', paddingHorizontal: 8, paddingVertical: 7, overflow: 'hidden' }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: kind === 'solid' ? colors.onSolid : kind === 'accent' ? colors.onAccent : colors.ink }} numberOfLines={1}>
        {label}
      </Text>
      <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: kind === 'solid' ? whiteA(0.7) : kind === 'accent' ? blackA(0.6) : inkA(0.6) }} numberOfLines={1}>
        {baht(amount)}
      </Text>
    </Animated.View>
  );
}

function Row({
  icon,
  glyph,
  title,
  sub,
  amount,
  amountSub,
  divider,
  right,
}: {
  icon?: Icon3D;
  glyph?: { name: string; tint: string; type?: BillType };
  title: string;
  sub: string;
  amount: string;
  amountSub?: string;
  divider?: boolean;
  right?: ReactNode;
}) {
  return (
    <View style={[styles.row, divider && styles.divider]}>
      {icon ? (
        <Image source={ICON3D[icon]} style={{ width: 44, height: 44 }} contentFit="contain" />
      ) : glyph ? (
        <View style={[styles.gico, { backgroundColor: glyph.tint }]}>
          <BillGlyph name={glyph.name} type={glyph.type} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowName} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={styles.amount}>{amount}</Text>
        {amountSub ? <Text style={styles.sub}>{amountSub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

function MiniLock() {
  return (
    <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
      <Lock size={9} color={colors.paper} weight="fill" />
    </View>
  );
}

function Section({ n, title, right, spot, below, why }: { n: number; title: string; right: string; spot?: TourSpot; below?: boolean; why?: string }) {
  return (
    <View style={{ paddingTop: 28 }}>
      <View
        ref={spot ? tourSpot(spot) : undefined}
        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 22, paddingTop: 6, paddingBottom: 6, marginBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={styles.nDot}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.paper }}>{n}</Text>
          </View>
          <View>
            <Text style={styles.sectionTitle}>{title}</Text>
            {below && <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{right}</Text>}
          </View>
        </View>
        {!below && <Text style={styles.sectionRight}>{right}</Text>}
      </View>
      {why ? <Text style={styles.why}>{why}</Text> : null}
    </View>
  );
}

/** Behind the clock: solid page colour at the very top, see-through below it. */
function TopFade() {
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none" preserveAspectRatio="none" viewBox="0 0 10 10">
      <Defs>
        <SvgGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.bg} stopOpacity={0.94} />
          <Stop offset="0.6" stopColor={colors.bg} stopOpacity={0.7} />
          <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
        </SvgGradient>
      </Defs>
      <Rect x="0" y="0" width="10" height="10" fill="url(#topFade)" />
    </Svg>
  );
}

/** Behind the bottom bar: the page fades into it (see-through at the top), never a solid band with a line. */
function FooterFade() {
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none" preserveAspectRatio="none" viewBox="0 0 10 10">
      <Defs>
        <SvgGradient id="footFade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.bg} stopOpacity={0} />
          <Stop offset="0.45" stopColor={colors.bg} stopOpacity={0.72} />
          <Stop offset="1" stopColor={colors.bg} stopOpacity={0.9} />
        </SvgGradient>
      </Defs>
      <Rect x="0" y="0" width="10" height="10" fill="url(#footFade)" />
    </Svg>
  );
}

/** Nice-to-haves: the spending orange's lighter step, our peach (one colour family for spending, not a new hue). */
const PEACH_SOFT = '#FCDCB3';

/** The pay as a ring in parts (approved 30 Nov; bigger and without the ruler ticks, 1 Dec): rounded segments with a gap
 * between them, and a frosted centre. */
/** The whole pay as bars, one per part of the plan (saved first, bills, then each spending category), each as tall
 *  as its share. The chosen bar is solid; the rest are hatched. The readout above names the chosen one. */
function PayBars({ pay, from, to, bars, planned }: { pay: number; from: Date; to: Date; bars: { key: string; label: string; v: number; icon: Icon3D }[]; planned: number }) {
  const [sel, setSel] = useState('saving');
  const chosen = bars.find((b) => b.key === sel) ?? bars[0];
  const top = Math.max(1, ...bars.map((b) => b.v));
  return (
    <Glass radius={28} style={{ alignSelf: 'stretch' }} innerStyle={styles.payCard}>
      <View style={styles.payHead}>
        <View style={{ flexShrink: 1 }}>
          <View style={styles.partHead}>
            <Image source={ICON3D.income} style={{ width: 24, height: 24 }} contentFit="contain" />
            <Text style={styles.partLabel}>{t('Pay')}</Text>
          </View>
          <Text style={styles.partSub}>{t('{from} – {to}', { from: shortDate(from), to: shortDate(to) })}</Text>
        </View>
        <Text style={styles.payAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
          {baht(pay)}
        </Text>
      </View>
      {chosen && (
        <View style={styles.readout}>
          <Text style={styles.readoutLabel} numberOfLines={1}>{chosen.label}</Text>
          <Text style={styles.readoutAmount}>
            {baht(chosen.v)}
            <Text style={styles.partSub}>{planned > 0 ? `  ${Math.round((chosen.v / planned) * 100)}%` : ''}</Text>
          </Text>
        </View>
      )}
      <View style={styles.bars}>
        {bars.map((b) => {
          const on = b.key === chosen?.key;
          return (
            <Pressable key={b.key} style={styles.barCol} onPress={() => setSel(b.key)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${b.label} ${baht(b.v)}`}>
              <View style={styles.barWell}>
                <View style={[styles.bar, { height: `${Math.max(8, (b.v / top) * 100)}%` }, on && { backgroundColor: colors.ink }]}>
                  {!on && (
                    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
                      <Defs>
                        <Pattern id={`hatch-${b.key}`} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
                          <Line x1={1} y1={0} x2={1} y2={6} stroke={inkA(0.26)} strokeWidth={1.5} />
                        </Pattern>
                      </Defs>
                      <Rect x={0} y={0} width="100%" height="100%" fill={`url(#hatch-${b.key})`} />
                    </Svg>
                  )}
                </View>
              </View>
              <Image source={ICON3D[b.icon]} style={[styles.barIcon, !on && { opacity: 0.55 }]} contentFit="contain" />
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

/** One part of the plan as a small card: what it is, how much, and its share of the plan. */
function PartCard({ label, v, planned, color, onPress }: { label: string; v: number; planned: number; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${baht(v)}`}>
      <Glass radius={24} innerStyle={styles.part}>
        <View style={styles.partHead}>
          <View style={[styles.keyRing, { borderColor: color }]} />
          <Text style={styles.partLabel} numberOfLines={1}>{label}</Text>
        </View>
        <Text style={styles.partAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{baht(v)}</Text>
        <Text style={styles.partSub}>{planned > 0 ? t('{pct}% of the plan', { pct: Math.round((v / planned) * 100) }) : ' '}</Text>
      </Glass>
    </Pressable>
  );
}

/** The days of this pay cycle as thin lines: the days gone in ink, today in orange and taller, the rest faint. */
function CycleTicks({ from, to }: { from: Date; to: Date }) {
  const day = 864e5;
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  const total = Math.max(1, Math.round((end - start) / day) + 1);
  const now = new Date();
  const today = Math.min(total, Math.max(1, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - start) / day) + 1));
  return (
    <View style={{ marginTop: 'auto', gap: 8 }}>
      <View style={styles.ticks}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.tick, i + 1 < today ? { backgroundColor: colors.ink } : i + 1 === today ? styles.tickToday : null]} />
        ))}
      </View>
      <Text style={styles.partSub}>{t('Day {n} of {total}', { n: today, total })}</Text>
    </View>
  );
}

/** One saving pot: what it is, what goes in each month, and how far it has got. The goal is lime (with its cover photo
 *  on top when it has one) and opens the goal; the safety net is the black card in both looks, like Plus (ก้อย 1 Dec). */
function Pot({ tint, dark = false, kind, icon, photo, photoKey, name, perMonth, saved, target, lines, onPress }: { tint?: string; dark?: boolean; kind: string; icon: Icon3D; photo?: string | null; photoKey?: string | null; name: string; perMonth: number; saved: number | null; target: number; lines: string[]; onPress?: () => void }) {
  const ink = dark ? '#FFFFFF' : colors.onAccent;
  const muted = dark ? 'rgba(255,255,255,0.66)' : colors.onAccentMuted;
  const body = (
    <>
      {photo ? (
        <View style={styles.potPhoto}>
          <Image source={{ uri: photo, cacheKey: photoKey ?? undefined }} cachePolicy="disk" style={StyleSheet.absoluteFill} contentFit="cover" />
          <View style={[styles.potChip, { position: 'absolute', left: 10, top: 10 }]}>
            <Text style={styles.potChipText}>{kind}</Text>
          </View>
        </View>
      ) : (
        <>
          <View style={[styles.potChip, dark && { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
            <Text style={[styles.potChipText, dark && { color: '#FFFFFF' }]}>{kind}</Text>
          </View>
          <Image source={ICON3D[icon]} style={{ width: 44, height: 44 }} contentFit="contain" />
        </>
      )}
      <View style={styles.potNameRow}>
        <Text style={[styles.potName, { color: ink, flex: 1 }]} numberOfLines={2}>
          {name}
        </Text>
        {onPress && <CaretRight size={14} color={muted} weight="bold" />}
      </View>
      <Text style={[styles.potAmount, { color: ink }]}>
        {baht(perMonth)}
        <Text style={[styles.potPer, { color: muted }]}> {t('/ month')}</Text>
      </Text>
      {saved !== null && target > 0 && (
        <View style={[styles.potTrack, dark && { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
          <View style={[styles.potFill, { width: `${Math.max(3, Math.min(100, (saved / target) * 100))}%` }, dark && { backgroundColor: colors.limeDeep }]} />
        </View>
      )}
      {lines.filter(Boolean).map((l) => (
        <Text key={l} style={[styles.potLine, { color: muted }]}>
          {l}
        </Text>
      ))}
    </>
  );
  const box = [styles.pot, dark ? styles.potDark : { backgroundColor: tint }, photo ? { paddingTop: 0 } : null];
  return onPress ? (
    <Squish style={box} onPress={onPress} haptic={false} accessibilityRole="button" accessibilityLabel={t('{name}, open your goal', { name })}>
      {body}
    </Squish>
  ) : (
    <View style={box}>{body}</View>
  );
}

const planTour = (): TourStop[] => [
  { spot: 'planFlow', title: t('Every baht has a job'), body: t('Your pay, split in three: saving goes first, then bills, then what’s yours to spend.') },
  { spot: 'planSaving', title: t('Saving first'), body: t('What goes to your goal and safety net every payday, before anything else is spent.') },
  { spot: 'planBills', title: t('Rent and bills'), body: t('Add your real bills here. Kip’s guess covers the ones you haven’t added yet — tap it to change.') },
  { spot: 'planSpend', title: t('Spending budget a month'), body: t('Split into categories. Tap one to raise or lower it, and Kip shows what it changes.') },
];

// ---------- sheets ----------

function BottomSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafe style={{ flex: 1 }}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('Close')} />
        <DragSheet onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 10 }]}>
          <View style={styles.grabber} />
          <FormScroll style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 14 }} showsVerticalScrollIndicator={false} bounces={false}>
            {children}
          </FormScroll>
        </DragSheet>
      </KeyboardSafe>
    </Modal>
  );
}

function SheetTitle({ mood, title, sub }: { mood: 'happy' | 'think' | 'idle'; title: string; sub: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
      <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Kip mood={mood} size={42} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: fonts.semibold, fontSize: 20, letterSpacing: -0.3, color: colors.ink }}>{title}</Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.muted }}>{sub}</Text>
      </View>
    </View>
  );
}

function EditAmount({ month, cat, onDone }: { month: MonthBudget; cat: CatKey; onDone: (amount: number) => void }) {
  const cur = month.spend.find((s) => s.key === cat)?.amount ?? 0;
  const max = spendingTotal(month);
  const [value, setValue] = useState<number | null>(cur);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const c = CATEGORY[cat];
  const v = Math.min(value ?? 0, max);
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <CatBadge name={c.icon} color={c.color} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 20, color: colors.ink }}>{c.name}</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{t('Now {amt} a month', { amt: baht(cur) })}</Text>
        </View>
      </View>
      <Pressable onPress={() => input.current?.focus()} style={styles.moneyField}>
        <Text style={[styles.moneyText, value === null && { color: colors.faint }]}>฿</Text>
        <TextInput
          ref={input}
          autoFocus
          value={value === null ? '' : value.toLocaleString('en-US')}
          onChangeText={(t) => {
            const d = t.replace(/[^\d]/g, '');
            setValue(d ? Math.min(Number(d), 9_999_999) : null);
          }}
          keyboardType="number-pad"
          selectTextOnFocus
          style={[styles.moneyText, { flex: 1, minWidth: 0, padding: 0 }]}
          accessibilityLabel={t('{name} budget', { name: c.name })}
        />
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[-500, -100, 100, 500].map((d) => (
          <Pressable key={d} onPress={() => setValue(Math.max(0, (value ?? 0) + d))} style={styles.step} accessibilityRole="button">
            <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.ink }}>{d > 0 ? `+${d}` : `−${-d}`}</Text>
          </Pressable>
        ))}
      </View>
      {cat === 'food' && v < 4500 && (
        <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.orange }}>{t('That’s {amt} a day — below ฿150 a day is very hard to keep.', { amt: baht(Math.round(v / 30)) })}</Text>
      )}
      {(value ?? 0) > max && <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.orange }}>{t('That’s all your spending money — {amt} at most.', { amt: baht(max) })}</Text>}
      <Button label={v === cur ? t('Done') : t('Set to {amt}', { amt: baht(v) })} onPress={() => onDone(Math.round(v / 10) * 10)} />
    </>
  );
}

function Freed({ month, cat, to, onDone }: { month: MonthBudget; cat: CatKey; to: number; onDone: (dest: FreedTo, always: boolean) => void }) {
  const cur = month.spend.find((s) => s.key === cat)?.amount ?? 0;
  const freed = cur - to;
  const [dest, setDest] = useState<FreedTo>('goal');
  const [always, setAlways] = useState(false);
  const goalName = month.goal.isSafetyNet ? t('Safety net') : month.goal.title;
  const amt = (k: CatKey) => month.spend.find((s) => s.key === k)?.amount ?? 0;
  const funKey: CatKey = month.spend.some((s) => s.key === 'fun') ? 'fun' : 'spend_freely';
  const options: { key: FreedTo; title: string; sub: string; tag?: string; color: string }[] = [
    {
      key: 'goal',
      title: goalName,
      sub: t('{from} → {to} a month · get there sooner', { from: baht(month.goal.amount + month.goalExtra), to: baht(month.goal.amount + month.goalExtra + freed) }),
      tag: t('Kip’s pick'),
      color: money.goalChoice,
    },
    ...(cat !== 'food' && month.spend.some((s) => s.key === 'food')
      ? [{ key: 'food' as const, title: t('Food & drinks'), sub: t('{from} → {to} a month', { from: baht(amt('food')), to: baht(amt('food') + freed) }), color: colors.lime }]
      : []),
    ...(cat !== 'transport' && month.spend.some((s) => s.key === 'transport')
      ? [{ key: 'transport' as const, title: t('Transport'), sub: t('{from} → {to} a month', { from: baht(amt('transport')), to: baht(amt('transport') + freed) }), color: colors.sky }]
      : []),
    ...(cat !== funKey ? [{ key: 'fun' as const, title: t('Fun money'), sub: t('{from} → {to} a month', { from: baht(amt(funKey)), to: baht(amt(funKey) + freed) }), color: money.fun }] : []),
  ];
  const label = options.find((o) => o.key === dest)?.title ?? goalName;
  return (
    <>
      <SheetTitle
        mood="happy"
        title={t('Nice — {amt} freed up', { amt: baht(freed) })}
        sub={t('{name} {from} → {to}. Where should it go? (Bills stay as they are.)', { name: CATEGORY[cat].name, from: baht(cur), to: baht(to) })}
      />
      <View style={{ gap: 8 }}>
        {options.map((o) => (
          <Option key={o.key} title={o.title} sub={o.sub} tag={o.tag} color={o.color} on={dest === o.key} onPress={() => setDest(o.key)} />
        ))}
      </View>
      <Pressable onPress={() => setAlways(!always)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="checkbox" accessibilityState={{ checked: always }}>
        <View style={[styles.check, always && { backgroundColor: colors.lime, borderColor: colors.ink }]}>{always && <Check size={12} color={colors.ink} weight="bold" />}</View>
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{t('Do this every time I lower a budget')}</Text>
      </Pressable>
      <Button label={t('Move {amt} to {to}', { amt: baht(freed), to: label })} onPress={() => onDone(dest, always)} />
    </>
  );
}

/** Add to every month (approved mockup): what kind it is, its name, every month or every year, and what it does. */
/** Add a bill — or, with `which`, edit one (rent or an item): the same sheet, filled in (approved mockup). */
function AddBill({
  month,
  onAdd,
  which,
  onEdit,
  onDelete,
}: {
  month: MonthBudget;
  onAdd: (name: string, amount: number, extra: Omit<BillItem, 'name' | 'amount'>) => void;
  which?: number | 'rent';
  onEdit?: (r: NonNullable<ReturnType<typeof editBill>>, name: string) => void;
  onDelete?: (index: number, name: string) => void;
}) {
  const isRent = which === 'rent';
  const old = typeof which === 'number' ? month.bills.items?.[which] : undefined;
  const editing = isRent || !!old;
  const [type, setType] = useState<BillType | null>(isRent ? 'rent' : (old?.type ?? (old ? guessType(old.name) : null)));
  const [name, setName] = useState(isRent ? t('Rent') : (old?.name ?? ''));
  const [yearly, setYearly] = useState(!!old?.yearly);
  // Same amount every month, or changes (electricity, water): by type until the person picks.
  const [variesPick, setVariesPick] = useState<boolean | null>(old?.varies ?? null);
  const [amount, setAmount] = useState<number | null>(isRent ? month.bills.rent : old ? (old.yearly ? old.yearly.total : old.amount) : null);
  const [sure, setSure] = useState(false);
  // Due day and reminder (approved mockup): none until you pick one.
  const [day, setDay] = useState<number | null>(isRent ? (month.rentDue?.day ?? null) : (old?.day ?? null));
  const [remind, setRemind] = useState<Remind>(isRent ? (month.rentDue?.remind ?? 'before') : (old?.remind ?? 'before'));
  const due0 = isRent ? (month.rentDue ? `${month.rentDue.day}|${month.rentDue.remind}` : '') : old?.day ? `${old.day}|${old.remind ?? 'before'}` : '';
  const dueNow = day ? `${day}|${remind}` : '';
  const dueChanged = editing && dueNow !== due0;
  const dueOut = day ? { day, remind } : null;
  const now = new Date();
  const [dueMonth, setDueMonth] = useState(old?.yearly ? Number(old.yearly.due.slice(5)) - 1 : (now.getMonth() + 3) % 12);
  const due = nextDue(dueMonth, now);
  const kind = type ?? (name.trim() ? guessType(name) : 'other');
  const varies = !isRent && !yearly && (variesPick ?? kind === 'utilities');
  const variesChanged = !!old && !isRent && varies !== variesOf(old);
  // A yearly item sets aside what still has to be ready over the months left; that's what the month carries.
  // Editing a yearly bill without touching its total or month keeps what it sets aside now.
  const sameYearly = !!old?.yearly && yearly && amount === old.yearly.total && due === old.yearly.due;
  const perMonth = amount ? (yearly ? (sameYearly ? old!.amount : yearlySetAside(amount, due, 0, now)) : amount) : 0;
  const edit =
    editing && amount !== null
      ? editBill(month, which!, {
          perMonth,
          name: name.trim(),
          type: isRent ? undefined : kind,
          yearly: isRent ? undefined : yearly ? (sameYearly ? old!.yearly : { total: amount, due, since: isoDay(now) }) : null,
          due: dueChanged ? dueOut : undefined,
          varies: variesChanged ? varies : undefined,
        })
      : null;
  const preview = editing
    ? edit
      ? { fromGuess: edit.fromGuess, fromFun: edit.fromFun, fromGoal: edit.fromGoal, fromLiving: edit.fromLiving, living: edit.living, short: 0 }
      : perMonth
        ? { fromGuess: 0, fromFun: 0, fromGoal: 0, fromLiving: 0, living: [], short: addBill(month, 'x', Math.max(0, perMonth - (isRent ? month.bills.rent : (old?.amount ?? 0))), {}, { living: true }).short }
        : null
    : perMonth
      ? addBill(month, name || t('New bill'), perMonth, {}, { living: true })
      : null;
  const changed =
    editing &&
    (dueChanged || variesChanged || isRent
      ? amount !== month.bills.rent
      : !!old && (name.trim() !== old.name || kind !== (old.type ?? guessType(old.name)) || yearly !== !!old.yearly || perMonth !== old.amount || (yearly && !sameYearly)));
  /** A reminder needs the phone's permission: asked once, when it's first set. */
  const ask = () => {
    if (day && remind !== 'off') askReminders();
  };
  const goalName = month.goal.isSafetyNet ? t('your safety net') : month.goal.title;
  const months = monthsToDue(due, now);
  const after = amount ? yearlySetAside(amount, `${Number(due.slice(0, 4)) + 1}${due.slice(4)}`, 0, new Date(Number(due.slice(0, 4)), Number(due.slice(5)) - 1, 2)) : 0;
  return (
    <>
      <SheetTitle
        mood="think"
        title={editing ? (isRent ? t('Rent') : t('Edit bill')) : t('Add to every month')}
        sub={editing ? t('Changes start this pay month') : t('Kip sets the money aside before you spend')}
      />
      {!isRent && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {BILL_TYPES.map((k) => {
            const on = kind === k && (type !== null || !!name.trim());
            const dark = k === 'loan'; // the loan glyph sits on a black circle, so its picked chip is black with white text
            return (
              <Pressable
                key={k}
                onPress={() => setType(k)}
                style={[styles.typeChip, on && { backgroundColor: billTint(name, k), borderColor: dark ? colors.lime : colors.onAccent }]}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={typeName(k)}>
                <View style={[styles.typeIco, { backgroundColor: billTint(name, k) }]}>
                  <BillGlyph name={name} type={k} />
                </View>
                <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 13, color: on ? (dark ? '#FFFFFF' : colors.onAccent) : colors.ink }}>{typeName(k)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!isRent && (
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('Name — e.g. AIS Fibre, Mum & Dad')}
          placeholderTextColor={colors.faint}
          style={styles.field}
          accessibilityLabel={t('Bill name')}
        />
      )}
      {!isRent && (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[false, true].map((y) => (
            <Pressable key={String(y)} onPress={() => setYearly(y)} style={[styles.pill2, yearly === y && styles.pill2On]} accessibilityRole="radio" accessibilityState={{ selected: yearly === y }}>
              <Text style={{ fontFamily: yearly === y ? fonts.semibold : fonts.medium, fontSize: 14, color: yearly === y ? colors.onAccent : colors.ink }}>
                {y ? t('Every year') : t('Every month')}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <View style={[styles.field, { flexDirection: 'row', alignItems: 'center' }]}>
        <Text style={styles.fieldText}>฿</Text>
        <TextInput
          value={amount === null ? '' : amount.toLocaleString('en-US')}
          onChangeText={(v) => {
            const d = v.replace(/[^\d]/g, '');
            setAmount(d ? Math.min(Number(d), 9_999_999) : null);
          }}
          placeholder={yearly ? '12,000' : '599'}
          placeholderTextColor={colors.faint}
          keyboardType="number-pad"
          style={[styles.fieldText, { flex: 1, padding: 0 }]}
          accessibilityLabel={yearly ? t('Amount a year') : t('Amount a month')}
        />
      </View>
      {yearly && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
          {Array.from({ length: 12 }, (_, i) => (now.getMonth() + 1 + i) % 12).map((mo) => (
            <Pressable
              key={mo}
              onPress={() => setDueMonth(mo)}
              style={[styles.pill2, { flex: 0, paddingHorizontal: 14 }, dueMonth === mo && styles.pill2On]}
              accessibilityRole="radio"
              accessibilityState={{ selected: dueMonth === mo }}
              accessibilityLabel={t('Due in {month}', { month: monthShort(mo) })}>
              <Text style={{ fontFamily: dueMonth === mo ? fonts.semibold : fonts.medium, fontSize: 14, color: dueMonth === mo ? colors.onAccent : colors.ink }}>{monthShort(mo)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {!isRent && !yearly && (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[false, true].map((v) => (
            <Pressable key={String(v)} onPress={() => setVariesPick(v)} style={[styles.pill2, varies === v && styles.pill2On]} accessibilityRole="radio" accessibilityState={{ selected: varies === v }}>
              <Text style={{ fontFamily: varies === v ? fonts.semibold : fonts.medium, fontSize: 14, color: varies === v ? colors.onAccent : colors.ink }}>
                {v ? t('Changes each month') : t('Same every month')}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <DuePicker day={day} remind={remind} yearlyMonth={yearly ? dueMonth : null} onDay={setDay} onRemind={setRemind} />
      {editing && edit && edit.freed > 0 && (
        <View style={styles.takeBox}>
          <Text style={[styles.impact, { paddingVertical: 8 }]}>{t('✓ {amt} a month goes back to {goal}.', { amt: baht(edit.freed), goal: goalName })}</Text>
        </View>
      )}
      {preview && !(editing && (!changed || (edit && edit.freed > 0) || perMonth === (isRent ? month.bills.rent : old?.amount))) && (
        <View style={styles.takeBox}>
          {yearly && amount ? (
            <Text style={[styles.impact, { paddingTop: 6 }]}>
              {months > 1
                ? perMonth > after
                  ? t('{month} is {n} months away. I’ll set aside {per} a month until then, then {after} a month.', { month: monthShort(dueMonth), n: months, per: baht(perMonth), after: baht(after) })
                  : t('{month} is {n} months away. I’ll set aside {per} a month.', { month: monthShort(dueMonth), n: months, per: baht(perMonth) })
                : t('It’s due next month: I’ll set aside {per} this month, then {after} a month.', { per: baht(perMonth), after: baht(after) })}
            </Text>
          ) : null}
          <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.ink, paddingVertical: 6 }}>{t('What it does to your month')}</Text>
          {preview.fromGuess > 0 && <Text style={styles.impact}>{t('✓ {amt} fits inside my bill guess — that’s what the guess is for.', { amt: baht(preview.fromGuess) })}</Text>}
          {preview.fromFun > 0 && <Text style={styles.impact}>{t('• {amt} less fun money a month.', { amt: baht(preview.fromFun) })}</Text>}
          {preview.fromGoal > 0 && <Text style={styles.impact}>{t('• {amt} less for {goal} a month — it’ll take a little longer.', { amt: baht(preview.fromGoal), goal: goalName })}</Text>}
          {preview.fromLiving > 0 && (
            <Text style={styles.impact}>
              {t('• {amt} less for living a month: {parts}.', { amt: baht(preview.fromLiving), parts: preview.living.map((x) => `${CATEGORY[x.key].name} ${baht(x.amount)}`).join(', ') })}
            </Text>
          )}
          {preview.short > 0 && <Text style={[styles.impact, { color: colors.orange }]}>{t('• {amt} more than your month can carry. Something else has to go.', { amt: baht(preview.short) })}</Text>}
          {preview.fromFun === 0 && preview.fromGoal === 0 && preview.fromLiving === 0 && preview.short === 0 && <Text style={styles.impact}>{t('Nothing else changes.')}</Text>}
          {!yearly && (
            <Text style={[styles.impact, { color: colors.muted, paddingBottom: 6 }]}>
              {t('{amt} a year. Worth it? Only you can say — I just make sure you see it.', { amt: baht((amount ?? 0) * 12) })}
            </Text>
          )}
        </View>
      )}
      {editing ? (
        <>
          <Button
            label={t('Save changes')}
            disabled={!changed || !edit || (!isRent && !name.trim())}
            onPress={() => {
              if (!edit) return;
              ask();
              onEdit?.(edit, isRent ? t('Rent') : name.trim());
            }}
          />
          {!isRent && old && (
            <Pressable onPress={() => (sure ? onDelete?.(which as number, old.name) : setSure(true))} style={{ alignItems: 'center', paddingVertical: 12 }} accessibilityRole="button">
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.orangeText }}>{sure ? t('Delete {name}? Tap again', { name: old.name }) : t('Delete this bill')}</Text>
            </Pressable>
          )}
        </>
      ) : (
        <Button
          label={
            amount
              ? yearly
                ? t('Add {name} · {amt} a year', { name: name || t('bill'), amt: baht(amount) })
                : t('Add {name} · {amt} a month', { name: name || t('bill'), amt: baht(amount) })
              : t('Add')
          }
          disabled={!amount || !name.trim() || (preview?.short ?? 0) > 0}
          onPress={() => {
            if (!amount || (preview?.short ?? 0) > 0) return;
            ask();
            onAdd(name.trim(), perMonth, { type: kind, ...(yearly ? { yearly: { total: amount, due, since: isoDay(now) } } : {}), ...(dueOut ?? {}), ...(variesPick !== null && !yearly ? { varies: variesPick } : {}) });
          }}
        />
      )}
    </>
  );
}

function Take({ month, cat, to, onYes, onChoose }: { month: MonthBudget; cat: CatKey; to: number; onYes: () => void; onChoose: () => void }) {
  const cur = month.spend.find((s) => s.key === cat)?.amount ?? 0;
  const cuts = useMemo(() => takePlan(month, cat, to), [month, cat, to]);
  const got = cuts.reduce((a, c) => a + c.was - c.now, 0);
  return (
    <>
      <SheetTitle
        mood="think"
        title={t('{name} gets {amt} more', { name: CATEGORY[cat].name.split(' &')[0], amt: baht(got) })}
        sub={t('{from} → {to}. I’ll take a little from each of these:', { from: baht(cur), to: baht(cur + got) })}
      />
      <View style={styles.takeBox}>
        {cuts
          .filter((c) => c.was !== c.now)
          .map((c) => (
            <View key={c.from} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
              <CatBadge name={CATEGORY[c.from].icon} color={CATEGORY[c.from].color} size={30} />
              <Text style={{ flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink }}>{CATEGORY[c.from].name}</Text>
              <Text style={styles.was}>{baht(c.was)}</Text>
              <Text style={[styles.amount, { width: 64, textAlign: 'right', fontSize: 14 }]}>{baht(c.now)}</Text>
              <Text style={{ width: 44, textAlign: 'right', fontFamily: fonts.regular, fontSize: 12, color: colors.orange }}>−{c.was - c.now}</Text>
            </View>
          ))}
      </View>
      {got < to - cur && <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.orange }}>{t('That’s everything the other categories can give.')}</Text>}
      <Text style={{ fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted }}>
        {month.goal.isSafetyNet ? t('Your safety net and bills stay exactly the same.') : t('{goal}, your safety net and bills stay exactly the same.', { goal: month.goal.title })}
      </Text>
      <Button label={t('Yes, do it')} onPress={onYes} />
      <Pressable onPress={onChoose} hitSlop={8} style={{ alignSelf: 'center' }} accessibilityRole="button">
        <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.ink, textDecorationLine: 'underline' }}>{t('Let me choose')}</Text>
      </Pressable>
    </>
  );
}

function Option({ title, sub, on, tag, onPress, color = colors.lime }: { title: string; sub: string; on: boolean; tag?: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[styles.option, on && [styles.optionOn, { backgroundColor: color }]]}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 15, color: colors.ink }}>{title}</Text>
          {tag ? (
            <View style={[styles.tag, on && { backgroundColor: colors.paper }]}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.ink }}>{tag}</Text>
            </View>
          ) : null}
        </View>
        <Text style={{ fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: on ? inkA(0.7) : colors.muted }} numberOfLines={3}>
          {sub}
        </Text>
      </View>
      <View style={[styles.radio, on && { borderWidth: 7, borderColor: colors.ink }]} />
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, textAlign: 'center' },
    heroLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    big: { fontFamily: fonts.medium, fontSize: 46, letterSpacing: -2, lineHeight: 52, color: colors.ink, fontVariant: ['tabular-nums'], marginTop: 4 },
    flowBar: { flexDirection: 'row', gap: 3, height: 54, marginHorizontal: 18, marginTop: 18, borderRadius: 18, overflow: 'hidden' },
    note: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted, paddingHorizontal: 22, marginTop: 10 },
    tight: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 18, marginTop: 12, padding: 12, borderRadius: 18, backgroundColor: glassA(0.42), borderWidth: 1, borderColor: whiteA(0.6) },
    tightText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.ink },
    sectionTitle: { fontFamily: fonts.medium, fontSize: 17, color: colors.ink },
    sectionRight: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
    why: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, paddingLeft: 52, paddingRight: 22, marginBottom: 12 },
    hero: { alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingTop: 16 },
    bigHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, marginTop: 8 },
    bigTitle: { flex: 1, fontFamily: fonts.medium, fontSize: 40, lineHeight: 46, letterSpacing: -1.2, color: colors.ink },
    roundBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: glassA(0.7), borderWidth: StyleSheet.hairlineWidth, borderColor: inkA(0.08) },
    payCard: { padding: 20, gap: 16 },
    payHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
    payAmount: { maxWidth: '62%', fontFamily: fonts.medium, fontSize: 32, letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] },
    readout: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, height: 24 },
    readoutLabel: { flexShrink: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    readoutAmount: { fontFamily: fonts.medium, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
    bars: { flexDirection: 'row', gap: 6, height: 176 },
    barCol: { flex: 1, alignItems: 'center', gap: 8 },
    barWell: { flex: 1, alignSelf: 'stretch', justifyContent: 'flex-end' },
    bar: { borderRadius: 999, overflow: 'hidden', backgroundColor: inkA(0.04) },
    barIcon: { width: 22, height: 22 },
    bento: { flexDirection: 'row', alignSelf: 'stretch', gap: 10 },
    part: { padding: 16, gap: 4 },
    partHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    partLabel: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
    partAmount: { fontFamily: fonts.medium, fontSize: 26, letterSpacing: -0.8, color: colors.ink, fontVariant: ['tabular-nums'], marginTop: 4 },
    partSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
    ticks: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 48 },
    tick: { width: 2, height: 32, borderRadius: 1, backgroundColor: inkA(0.14) },
    tickToday: { height: 48, backgroundColor: colors.orange },
    ringLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    ringEdit: { marginTop: 8, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: inkA(0.06) },
    ringEditText: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink },
    ringAmount: { maxWidth: '86%', fontFamily: fonts.medium, fontSize: 34, letterSpacing: -1.2, color: colors.ink, fontVariant: ['tabular-nums'], marginTop: 2 },
    ringSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, marginTop: 4 },
    tile: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12, gap: 4 },
    actions: { flexDirection: 'row', alignSelf: 'stretch', gap: 8, marginTop: -4 },
    actionCol: { flex: 1, alignItems: 'center', gap: 8 },
    action: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
    actionText: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, color: colors.ink, textAlign: 'center' },
    ringCentre: { alignItems: 'center', justifyContent: 'center', backgroundColor: glassA(0.55), borderWidth: StyleSheet.hairlineWidth, borderColor: inkA(0.08) },
    legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendDot: { width: 10, height: 10, borderRadius: 3 },
    legendLabel: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    legendAmount: { fontFamily: fonts.medium, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] },
    legendPct: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
    fits: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, marginTop: 12, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: glassA(0.6), borderWidth: StyleSheet.hairlineWidth, borderColor: inkA(0.08) },
    fitsText: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
    keyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56, paddingHorizontal: 16 },
    keyRowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: inkA(0.08) },
    keyRing: { width: 14, height: 14, borderRadius: 7, borderWidth: 4 },
    keyLabel: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
    keyPct: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
    keyAmount: { minWidth: 72, maxWidth: 132, textAlign: 'right', fontFamily: fonts.medium, fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
    pot: { flex: 1, borderRadius: 24, padding: 16, gap: 4, overflow: 'hidden' },
    // The black card in both looks (like Plus). In dark mode a thin light edge keeps it from sinking into the page.
    potDark: { backgroundColor: colors.solid, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)' },
    potPhoto: { height: 96, marginHorizontal: -16, marginBottom: 8 },
    potNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    potChip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: whiteA(0.7), marginBottom: 4 },
    potChipText: { fontFamily: fonts.medium, fontSize: 11, color: colors.onAccent },
    potName: { fontFamily: fonts.medium, fontSize: 15, color: colors.onAccent },
    potAmount: { fontFamily: fonts.medium, fontSize: 22, letterSpacing: -0.5, color: colors.onAccent, fontVariant: ['tabular-nums'] },
    potPer: { fontFamily: fonts.regular, fontSize: 12, letterSpacing: 0, color: colors.onAccentMuted },
    potTrack: { height: 6, borderRadius: 3, backgroundColor: blackA(0.08), overflow: 'hidden', marginVertical: 4 },
    potFill: { height: 6, borderRadius: 3, backgroundColor: colors.solid },
    potLine: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.onAccentMuted },
    subsHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 14 },
    planLine: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 16, fontVariant: ['tabular-nums'] },
    tightBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: inkA(0.06) },
    tightBtnText: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
    spendTiles: { flexDirection: 'row', gap: 8, paddingHorizontal: 18, marginBottom: 4 },
    tableHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 38, paddingRight: 38, marginBottom: 6 },
    tableHeadText: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    colNum: { width: 64, textAlign: 'right' },
    colSet: { width: 74, textAlign: 'right' },
    nums: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    colLeft: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
    split: { flexDirection: 'row', gap: 3, height: 10, marginLeft: 52, marginRight: 22, marginBottom: 4 },
    group: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22, marginTop: 12, marginBottom: 8 },
    groupLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
    groupSum: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
    nDot: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
    cardWrap: { paddingHorizontal: 18 },
    card: { paddingVertical: 4, paddingHorizontal: 16 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    divider: { borderTopWidth: 1, borderTopColor: inkA(0.06) },
    rowName: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    sub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.muted },
    amount: { fontFamily: fonts.medium, fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
    gico: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    xBtn: { width: 24, height: 24, borderRadius: 12, backgroundColor: glow.control, alignItems: 'center', justifyContent: 'center' },
    addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, borderTopWidth: 1, borderTopColor: inkA(0.06) },
    addDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
    leftovers: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
    topFade: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 20,
      paddingTop: 28,
    },

    scrim: { flex: 1, backgroundColor: inkA(0.38) },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      maxHeight: '92%',
      backgroundColor: colors.paper,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingTop: 10,
      paddingHorizontal: 20,
      gap: 14,
      boxShadow: '0 -8px 30px rgba(0,0,0,0.12)',
    },
    grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: radius.pill, backgroundColor: inkA(0.15) },
    option: {
      borderRadius: 18,
      borderWidth: 2,
      borderColor: 'transparent',
      backgroundColor: colors.grey,
      paddingVertical: 12,
      paddingHorizontal: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    optionOn: { borderColor: colors.ink },
    radio: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: 2, borderColor: colors.faint },
    tag: { height: 20, paddingHorizontal: 8, borderRadius: radius.pill, backgroundColor: colors.lime, justifyContent: 'center' },
    check: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: colors.faint, alignItems: 'center', justifyContent: 'center' },
    moneyField: { borderRadius: 18, backgroundColor: colors.grey, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'baseline' },
    moneyText: { fontFamily: fonts.bold, fontSize: 34, letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] },
    step: { flex: 1, height: 40, borderRadius: radius.pill, backgroundColor: colors.grey, alignItems: 'center', justifyContent: 'center' },
    takeBox: { borderRadius: 18, backgroundColor: colors.grey, paddingVertical: 6, paddingHorizontal: 14 },
    typeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 40,
      paddingLeft: 4,
      paddingRight: 12,
      borderRadius: radius.pill,
      backgroundColor: inkA(0.05),
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    typeIco: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    pill2: { flex: 1, height: 42, borderRadius: radius.pill, backgroundColor: inkA(0.05), alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
    pill2On: { backgroundColor: colors.lime, borderColor: colors.onAccent },
    quickChip: { height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.grey, borderWidth: 1.5, borderColor: 'transparent', justifyContent: 'center' },
    field: { height: 50, borderRadius: 14, backgroundColor: colors.grey, paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 16, color: colors.ink },
    fieldText: { fontFamily: fonts.semibold, fontSize: 18, color: colors.ink, fontVariant: ['tabular-nums'] },
    impact: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.ink, paddingVertical: 2 },
    was: { fontFamily: fonts.regular, fontSize: 13, color: colors.faint, textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] },
  }),
);
