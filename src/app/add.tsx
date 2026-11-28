// "Add it yourself" — Spent / Got paid, a category, a note, when, and the keypad.
// Kip shows what this does to today's money before you save, using the same numbers as Home.
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Backspace, CalendarBlank, DotsThree, LockSimple, PencilSimple, Plus, Receipt } from 'phosphor-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CatBadge } from '@/components/CatIcon';
import { Kip } from '@/components/Kip';
import { ChatPeek, PlusSheet } from '@/components/PlusSheet';
import { Glass } from '@/components/glow/Glass';
import { GlowBackground } from '@/components/glow/GlowBackground';
import { Squish } from '@/components/glow/motion';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { dayShort, monthShort, rich, t } from '@/lib/i18n';
import { CATEGORY, type IconKey } from '@/lib/budget';
import { budgetKey, monthNumbers, useHome } from '@/lib/home';
import { ICON3D, type Icon3D } from '@/lib/icons3d';
import { baht } from '@/lib/money';
import { useMonth } from '@/lib/month';
import { pickSlips } from '@/lib/slips';
import { MoneyInSheet } from '@/components/MoneyInSheet';
import type { MoneyIn } from '@/lib/moneyin';
import { useAiConsent } from '@/components/AiConsent';
import { Tour, type TourStop } from '@/components/Tour';
import { tourSpot } from '@/lib/tour';
import { FormScroll } from '@/components/FormScroll';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { supabase } from '@/lib/supabase';
import { colors, fonts, glow, money, inkA, themed } from '@/theme';
import { Accent } from '@/lib/accent';
import { loggedToday } from '@/lib/checkin';
import { CreateFlow } from '@/components/categories/CreateFlow';
import { useCustomCats } from '@/lib/customCats';
import { useTextStep } from '@/lib/textSize';

type Kind = 'spend' | 'income';
type Cat = { key: string; name: string; icon: IconKey; color: string; i3?: Icon3D };

// Spending: the five you use most, then More. Colours follow the budget each one counts against.
// Names are getters so they're translated when shown, not when this file loads.
const SPEND_MAIN: Cat[] = [
  {
    key: 'food',
    get name() {
      return t('Food');
    },
    icon: 'food',
    color: CATEGORY.food.color,
    i3: 'bowl',
  },
  {
    key: 'transport',
    get name() {
      return t('Transport');
    },
    icon: 'travel',
    color: CATEGORY.transport.color,
    i3: 'car',
  },
  {
    key: 'shopping',
    get name() {
      return t('Shopping');
    },
    icon: 'shop',
    color: CATEGORY.shopping.color,
    i3: 'shop',
  },
  {
    key: 'fun',
    get name() {
      return t('Fun');
    },
    icon: 'fun',
    color: CATEGORY.fun.color,
    i3: 'fun',
  },
  {
    key: 'home_bills',
    get name() {
      return t('Home & bills');
    },
    icon: 'rent',
    color: money.fixed,
    i3: 'house',
  },
];
const SPEND_MORE: Cat[] = [
  {
    key: 'health_beauty',
    get name() {
      return t('Health & beauty');
    },
    icon: 'health',
    color: CATEGORY.health_beauty.color,
    i3: 'heart',
  },
  {
    key: 'giving',
    get name() {
      return t('Giving');
    },
    icon: 'gift',
    color: CATEGORY.giving.color,
    i3: 'gift',
  },
  {
    key: 'learning',
    get name() {
      return t('Learning');
    },
    icon: 'book',
    color: CATEGORY.learning.color,
    i3: 'book',
  },
  {
    key: 'travel',
    get name() {
      return t('Travel');
    },
    icon: 'plane',
    color: CATEGORY.other.color,
    i3: 'plane',
  },
  {
    key: 'family_pets',
    get name() {
      return t('Family & pets');
    },
    icon: 'family',
    color: CATEGORY.other.color,
    i3: 'pet',
  },
  {
    key: 'installments',
    get name() {
      return t('Installments');
    },
    icon: 'note',
    color: CATEGORY.other.color,
    i3: 'bill',
  },
  {
    key: 'other',
    get name() {
      return t('Other');
    },
    icon: 'more',
    color: CATEGORY.other.color,
  },
];
// Money in is one kind of thing, so one colour (the Income colour on Home).
const INCOME: Cat[] = [
  {
    key: 'pay',
    get name() {
      return t('Pay');
    },
    icon: 'cash',
    color: colors.lavender,
    i3: 'income',
  },
  {
    key: 'side_gigs',
    get name() {
      return t('Side gigs');
    },
    icon: 'phone',
    color: colors.lavender,
    i3: 'phone',
  },
  {
    key: 'gifts',
    get name() {
      return t('Gifts');
    },
    icon: 'gift',
    color: colors.lavender,
    i3: 'gift',
  },
  {
    key: 'other',
    get name() {
      return t('Other');
    },
    icon: 'more',
    color: colors.lavender,
  },
];

const DAY_MS = 86_400_000;
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dayName = (d: Date) => `${dayShort(d.getDay())} ${d.getDate()} ${monthShort(d.getMonth())}`;

function whenLabel(d: Date) {
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / DAY_MS);
  const day = diff === 0 ? t('Today') : diff === 1 ? t('Yesterday') : dayName(d);
  return t('{day}, {time}', { day, time: hhmm(d) });
}

/** The bold part of Kip's hint: orange when it's a warning. */
const hintBold = (warn: boolean) => (s: string) => <Text style={{ fontFamily: fonts.semibold, color: warn ? colors.orangeText : colors.ink }}>{s}</Text>;

export default function Add() {
  // Larger text (iPhone Text Size): Note and When drop their icons (the labels say it), so both still fit side by side.
  const larger = useTextStep() === 2;
  const insets = useSafeAreaInsets();
  const { session, profile } = useAuth();
  const { month } = useMonth();
  const { spent, goals } = useHome(month);
  const isPlus = profile ? profile.plan !== 'free' : false;
  const ai = useAiConsent(() => router.push('/privacy-policy'));

  const [kind, setKind] = useState<Kind>('spend');
  const [digits, setDigits] = useState('');
  const [cat, setCat] = useState<Cat>(SPEND_MAIN[0]);
  const [more, setMore] = useState(false);
  const [note, setNote] = useState('');
  // Opened from a day ("Add to this day"): that day is already set.
  const { at } = useLocalSearchParams<{ at?: string }>();
  const [when, setWhen] = useState(() => {
    const d = at ? new Date(at) : null;
    return d && !Number.isNaN(d.getTime()) && d.getTime() <= Date.now() ? d : new Date();
  });
  const [pickWhen, setPickWhen] = useState(false);
  const [slip, setSlip] = useState(false);
  const [opening, setOpening] = useState(false);
  const [moneyIn, setMoneyIn] = useState<MoneyIn[] | null>(null);
  const [ids, setIds] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const custom = useCustomCats();
  const ownChips: Cat[] = custom.map((c) => ({ key: c.key, name: c.name, icon: 'more', color: colors.lime, i3: c.icon }));

  // Category ids, so a row points at the shared category list.
  useEffect(() => {
    supabase
      .from('categories')
      .select('id, key, kind') // built-in and their own (the database only shows them their own)
      .then(({ data }) => setIds(Object.fromEntries((data ?? []).map((c) => [`${c.kind}:${c.key}`, c.id]))));
  }, []);

  const amount = Number(digits || '0');
  const short = goals[0]?.title ?? t('your goal');

  // ---- what Kip says before you save ----
  const hint = useMemo((): { line: ReactNode; warn: boolean } | null => {
    if (!month) return null;
    if (kind === 'spend') {
      const bucket = budgetKey(cat.key, month);
      if (bucket === 'bills') return { line: t('Bills are already in your plan — this won’t touch today’s money'), warn: false };
      const isToday = when.toDateString() === new Date().toDateString();
      // Pretend it's saved, then ask the same question Home asks.
      const after = monthNumbers(month, { ...spent, total: spent.total + amount, today: spent.today + (isToday ? amount : 0) });
      const before = monthNumbers(month, spent);
      if (!isToday) {
        const warn = after.leftToday < before.leftToday;
        return { line: rich('Left for today after this: **{amt}**', { amt: baht(after.leftToday) }, hintBold(warn)), warn };
      }
      const over = amount - before.leftToday;
      if (over > 0) return { line: t('That’s {over} over today — fine, I’ll spread it over the next {n} days', { over: baht(over), n: before.P.daysLeft - 1 || 1 }), warn: true };
      return {
        line: amount
          ? rich('Left for today after this: **{amt}**', { amt: baht(after.leftToday) }, hintBold(false))
          : rich('Left for today: **{amt}**', { amt: baht(after.leftToday) }, hintBold(false)),
        warn: false,
      };
    }
    // Money in. Pay is what the plan already runs on; anything extra gets a job.
    const extra = cat.key === 'pay' ? Math.max(0, amount - month.income) : amount;
    if (cat.key === 'pay' && amount > 0 && amount < month.income)
      return { line: rich('Part of this month’s pay — **{amt}** still to come', { amt: baht(month.income - amount) }, hintBold(false)), warn: false };
    if (cat.key === 'pay' && extra === 0) return { line: t('Your plan runs on {amt} a month — this is it', { amt: baht(month.income) }), warn: false };
    if (extra === 0) return null;
    // What happens next is the "give it a job" sheet — so the hint only says that, and promises nothing else.
    return { line: rich('**{amt}** extra — next, give it a job: {goal}, safety net or spending', { amt: baht(extra), goal: short }, hintBold(false)), warn: false };
  }, [month, kind, cat, amount, when, spent, isPlus, short]);

  function press(k: string) {
    Haptics.selectionAsync().catch(() => {});
    setError(null);
    setDigits((d) => {
      if (k === 'del') return d.slice(0, -1);
      if (k === '.') return d.includes('.') ? d : (d || '0') + '.';
      if (d.includes('.') && d.split('.')[1].length >= 2) return d;
      if (!d.includes('.') && d.replace('.', '').length >= 7) return d;
      if (d === '0') return k;
      return d + k;
    });
  }

  function switchKind(k: Kind) {
    if (k === kind) return;
    setKind(k);
    setMore(false);
    setCat(k === 'spend' ? SPEND_MAIN[0] : INCOME[0]);
  }

  async function save() {
    if (!session || amount <= 0) return;
    setBusy(true);
    setError(null);
    const { data: row, error: e } = await supabase
      .from('transactions')
      .insert({
        user_id: session.user.id,
        kind,
        amount,
        category_id: ids[`${kind}:${cat.key}`] ?? null,
        note: note.trim() || null,
        occurred_at: when.toISOString(),
        source: 'manual',
      })
      .select('id')
      .single();
    setBusy(false);
    if (e) return setError(t('Couldn’t save: {msg}', { msg: e.message }));
    loggedToday('manual');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // Money in: give it a job first (usual pay moves the saving; extra picks goal, safety net or spending).
    if (kind === 'income' && row) return setMoneyIn([{ id: row.id as string, amount, category: cat.key, note: note.trim() || null }]);
    router.canGoBack() ? router.back() : router.replace('/');
  }

  const chips = kind === 'income' ? INCOME : [...SPEND_MAIN, ...(more ? SPEND_MORE : []), ...ownChips];
  const shown = digits ? Number(digits.replace(/\.$/, '')).toLocaleString('en-US', { maximumFractionDigits: 2 }) + (digits.endsWith('.') ? '.' : '') : '0';

  return (
    <KeyboardSafe style={{ flex: 1, paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 16) }}>
      <GlowBackground />
      <View style={{ paddingHorizontal: 20 }}>
        <ScreenHeader
          title={t('Add it yourself')}
          right={
            <Squish
              ref={tourSpot('addSlip')}
              onPress={async () => {
                if (!isPlus) return setSlip(true);
                if (opening) return;
                setError(null);
                if (!(await ai.ensure())) return;
                setOpening(true);
                const picked = await pickSlips((msg) => setError(t('Photos didn’t open: {msg}', { msg })));
                setOpening(false);
                if (picked) router.push('/slips');
              }}
              accessibilityRole="button"
              accessibilityLabel={isPlus ? t('Add from a slip') : t('Add from a slip — Plus')}>
              <Glass radius={23} innerStyle={styles.slip}>
                {opening ? <ActivityIndicator size="small" color={colors.ink} /> : <Receipt size={17} color={colors.ink} weight="fill" />}
                <Text style={styles.slipText}>{opening ? t('Opening…') : t('Slip')}</Text>
                {!isPlus && <LockSimple size={16} color={colors.muted} />}
              </Glass>
            </Squish>
          }
        />
      </View>

      <FormScroll contentContainerStyle={{ paddingTop: 16, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View ref={tourSpot('addKind')} collapsable={false} style={{ marginHorizontal: 20 }}>
          <Switch kind={kind} onChange={switchKind} />
        </View>

        <View style={{ alignItems: 'center', gap: 12, paddingTop: 8 }}>
          <View ref={tourSpot('addAmount')} collapsable={false} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 }}>
            <Text style={[styles.amount, !digits && { color: colors.faint }]} numberOfLines={1} adjustsFontSizeToFit>
              <Text style={{ fontSize: 34 }}>฿</Text>
              {shown}
            </Text>
            <Caret />
          </View>
          {hint && (
            <View style={styles.kipLine}>
              <Kip mood={hint.warn ? 'careful' : 'happy'} size={30} />
              <Text style={[styles.hint, hint.warn && { color: colors.orangeText }]}>{hint.line}</Text>
            </View>
          )}
        </View>

        {/* every choice in view, no hidden ones off the edge */}
        <View ref={tourSpot('addCats')} collapsable={false} style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: 20, gap: 8 }}>
          {chips.map((c) => {
            const on = c.key === cat.key;
            return (
              <Squish key={c.key} onPress={() => setCat(c)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={c.name}>
                <Glass radius={23} tint={on ? colors.lime : undefined} innerStyle={[styles.chip, on && styles.chipOn]}>
                  {c.i3 ? <Image source={ICON3D[c.i3]} style={{ width: 36, height: 36 }} contentFit="contain" /> : <CatBadge name={c.icon} color={c.color} size={30} />}
                  <Text style={[styles.chipText, on && { fontFamily: fonts.medium }]}>{c.name}</Text>
                </Glass>
              </Squish>
            );
          })}
          {kind === 'spend' && !more && (
            <Squish onPress={() => setMore(true)} accessibilityRole="button" accessibilityLabel={t('More categories')}>
              <Glass radius={23} innerStyle={styles.chip}>
                <View style={{ width: 36, alignItems: 'center' }}>
                  <DotsThree size={20} color={colors.muted} weight="bold" />
                </View>
                <Text style={styles.chipText}>{t('More')}</Text>
              </Glass>
            </Squish>
          )}
          {kind === 'spend' && (
            <Squish onPress={() => setCreating(true)} accessibilityRole="button" accessibilityLabel={t('Create your own')}>
              <View style={[styles.chip, styles.create]}>
                <View style={styles.plus}>
                  <Plus size={16} color={colors.ink} weight="bold" />
                </View>
                <Text style={[styles.chipText, { fontFamily: fonts.medium }]}>{t('Create your own')}</Text>
              </View>
            </Squish>
          )}
        </View>
        {creating && (
          <CreateFlow
            onClose={() => setCreating(false)}
            onCreated={(c) => {
              setIds((m) => ({ ...m, [`spend:${c.key}`]: c.id }));
              setCat({ key: c.key, name: c.name, icon: 'more', color: colors.lime, i3: c.icon });
            }}
          />
        )}

        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 20 }}>
          <Glass radius={16} style={{ flex: 1 }} innerStyle={styles.field}>
            {!larger && <PencilSimple size={16} color={colors.muted} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldK}>{t('Note')}</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={kind === 'spend' ? t('Grab to work') : t('Logo for a café')}
                placeholderTextColor={colors.faint}
                style={styles.fieldV}
                maxLength={60}
              />
            </View>
          </Glass>
          <Pressable style={{ flex: 1 }} onPress={() => setPickWhen(true)} accessibilityRole="button" accessibilityLabel={t('When: {when}', { when: whenLabel(when) })}>
            <Glass radius={16} innerStyle={styles.field}>
              {!larger && <CalendarBlank size={16} color={colors.muted} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldK}>{t('When')}</Text>
                <Text style={styles.fieldV} numberOfLines={1}>
                  {whenLabel(when)}
                </Text>
              </View>
            </Glass>
          </Pressable>
        </View>
      </FormScroll>

      <View style={{ paddingHorizontal: 20, gap: 12 }}>
        <View style={{ gap: 8 }}>
          {[
            ['1', '2', '3'],
            ['4', '5', '6'],
            ['7', '8', '9'],
            ['.', '0', 'del'],
          ].map((row) => (
            <View key={row.join('')} style={{ flexDirection: 'row', gap: 8 }}>
              {row.map((k) => (
                <Squish key={k} haptic={false} onPress={() => press(k)} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={k === 'del' ? t('Delete') : k}>
                  <Glass radius={16} tint={glow.glassSolid} innerStyle={styles.key}>
                    {k === 'del' ? <Backspace size={24} color={colors.ink} /> : <Text style={styles.keyText}>{k}</Text>}
                  </Glass>
                </Squish>
              ))}
            </View>
          ))}
        </View>
        {error && <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.orangeText, textAlign: 'center' }}>{error}</Text>}
        <Button label={amount > 0 ? t('Save {amt}', { amt: baht(amount) }) : t('Save')} disabled={amount <= 0 || busy} loading={busy} onPress={save} />
      </View>

      <Modal visible={pickWhen} transparent animationType="fade" onRequestClose={() => setPickWhen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPickWhen(false)} />
        <View style={[styles.whenSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <Text style={styles.whenTitle}>{t('When was it?')}</Text>
          {Array.from({ length: 7 }, (_, i) => {
            const now = new Date();
            const d = i === 0 ? now : new Date(new Date(now.getTime() - i * DAY_MS).setHours(12, 0, 0, 0));
            const on = d.toDateString() === when.toDateString();
            return (
              <Pressable
                key={i}
                onPress={() => {
                  setWhen(d);
                  setPickWhen(false);
                }}
                style={[styles.whenRow, on && { backgroundColor: colors.lime, borderColor: colors.ink }]}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}>
                <Accent on={on}>
                  <Text style={styles.chipText}>{i === 0 ? t('Today') : i === 1 ? t('Yesterday') : dayName(d)}</Text>
                </Accent>
              </Pressable>
            );
          })}
        </View>
      </Modal>

      {ai.sheet}
      {/* First visit (approved coach marks) */}
      <Tour name="add" stops={addTour} ready={!slip && !moneyIn && !pickWhen} />
      {moneyIn && (
        <MoneyInSheet
          items={moneyIn}
          onClose={() => {
            setMoneyIn(null);
            router.canGoBack() ? router.back() : router.replace('/');
          }}
        />
      )}
      {slip && !isPlus && (
        <PlusSheet
          open
          onClose={() => setSlip(false)}
          onUnlocked={() => setSlip(false)}
          title={t('Snap a slip, I’ll log it')}
          sub={t('Take a photo of a bank slip and I fill in the amount, category and time for you.')}>
          <ChatPeek ask={t('KBank slip · 13:05')} answer={t('Got it — ฿80, Transport, today 13:05. Saved')} />
        </PlusSheet>
      )}
    </KeyboardSafe>
  );
}

const addTour = (): TourStop[] => [
  { spot: 'addKind', title: t('Spent or got paid'), body: t('Money going out, or money coming in — switch here.') },
  { spot: 'addAmount', title: t('How much'), body: t('Type it on the keypad below.') },
  { spot: 'addCats', title: t('What it was'), body: t('Pick a category so Kip knows which budget it comes from.') },
  { spot: 'addSlip', title: t('Or use a slip'), body: t('Pick bank slips from Photos and Kip fills everything in for you.'), round: true },
];

/** Spent / Got paid — a black knob slides between them. */
function Switch({ kind, onChange }: { kind: Kind; onChange: (k: Kind) => void }) {
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withSpring(kind === 'spend' ? 0 : 1, { damping: 16, stiffness: 180 });
  }, [kind, x]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * (w / 2 - 4) }] }));
  return (
    <Glass radius={24} innerStyle={styles.seg}>
      <View style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents="none" />
      <Animated.View style={[styles.segKnob, { width: w / 2 - 4 }, knob]} />
      {(['spend', 'income'] as Kind[]).map((k) => (
        <Pressable key={k} onPress={() => onChange(k)} style={styles.segBtn} accessibilityRole="tab" accessibilityState={{ selected: kind === k }}>
          <Text style={[styles.segText, kind === k && { color: colors.paper }]}>{k === 'spend' ? t('Spent') : t('Got paid')}</Text>
        </Pressable>
      ))}
    </Glass>
  );
}

/** A blinking cursor after the amount. */
function Caret() {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(1, { duration: 500 }), withTiming(0, { duration: 0 }), withTiming(0, { duration: 500 }), withTiming(1, { duration: 0 })), -1);
  }, [o]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.caret, a]} />;
}

const styles = themed(() =>
  StyleSheet.create({
    slip: { height: 44, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
    slipText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
    seg: { flexDirection: 'row', height: 48, padding: 4 },
    segKnob: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: 999, backgroundColor: colors.ink },
    segBtn: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
    segText: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
    amount: { fontFamily: fonts.regular, fontSize: 64, letterSpacing: -3, color: colors.ink, fontVariant: ['tabular-nums'], maxWidth: 320 },
    caret: { width: 3, height: 54, backgroundColor: colors.ink, marginLeft: 4, borderRadius: 2 },
    kipLine: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24 },
    hint: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.muted, textAlign: 'center', flexShrink: 1 },
    chip: { height: 44, paddingLeft: 4, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
    chipOn: { borderWidth: 1.5, borderColor: colors.onAccent }, // picked: lime + black outline, in both looks
    chipText: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink },
    create: { borderRadius: 23, backgroundColor: inkA(0.06), paddingLeft: 6 },
    plus: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' },
    field: { minHeight: 56, paddingHorizontal: 16, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
    fieldK: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    fieldV: { fontFamily: fonts.regular, fontSize: 15, color: colors.ink, padding: 0, outlineStyle: 'none' } as never,
    key: { height: 52, alignItems: 'center', justifyContent: 'center' },
    keyText: { fontFamily: fonts.regular, fontSize: 24, color: colors.ink },
    backdrop: { flex: 1, backgroundColor: inkA(0.45) },
    whenSheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 8 },
    whenTitle: { fontFamily: fonts.medium, fontSize: 19, color: colors.ink, marginBottom: 4 },
    whenRow: { height: 48, borderRadius: 16, backgroundColor: colors.grey, borderWidth: 1.5, borderColor: 'transparent', paddingHorizontal: 16, justifyContent: 'center' },
  }),
);
