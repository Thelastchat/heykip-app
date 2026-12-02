import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { Check } from 'phosphor-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { CatIcon } from '@/components/CatIcon';
import { Kip } from '@/components/Kip';
import { Float } from '@/components/glow/motion';
import { Polaroid } from '@/components/board';
import { DateTile } from '@/components/setup/DateTile';
import { picked, SetupScreen, SmallTile, smallValueStyle } from '@/components/setup/kit';
import { Button } from '@/components/ui';
import type { FormScroll } from '@/components/FormScroll';
import { room, verdict } from '@/lib/brain';
import { rich, t } from '@/lib/i18n';
import { ICON3D, goalTypeIcon3D } from '@/lib/icons3d';
import { baht } from '@/lib/money';
import { goalDone, useSetup } from '@/lib/setup/draft';
import { applyIdea, deal, GOAL_TYPES, ideasFor, typeInfo, type GoalTypeInfo, type Idea } from '@/lib/setup/goalTypes';
import { emergencyTargetFor, inputsFrom, monthYear, monthsFromNow, parseDay, fullDate } from '@/lib/setup/plan';
import { colors, fonts, radius, glassA, inkA, themed } from '@/theme';

// Card colours along the carousel, none alike next to each other (from the canvas).
const CARD = [colors.sage, colors.orange, colors.sky, colors.lime, colors.lavender, colors.pink];
const PIN = [colors.orange, colors.sky, colors.lavender, colors.orange, colors.lime, colors.sage];
const CARD_W = 272;
const GAP = 14;
const QUICK = [1000, 2000, 3000, 5000];
/** "What's it for?" for a monthly saver (approved mockup): names the card; optional. */
const REASONS: { key: string; icon: keyof typeof ICON3D; get title(): string; get sub(): string }[] = [
  {
    key: 'rainy',
    icon: 'shield',
    get title() {
      return t('Rainy day');
    },
    get sub() {
      return t('just in case');
    },
  },
  {
    key: 'peace',
    icon: 'heart',
    get title() {
      return t('Peace of mind');
    },
    get sub() {
      return t('less stress at month end');
    },
  },
  {
    key: 'someday',
    icon: 'plane',
    get title() {
      return t('Someday trip');
    },
    get sub() {
      return t('no date yet');
    },
  },
  {
    key: 'family',
    icon: 'house',
    get title() {
      return t('For family');
    },
    get sub() {
      return t('a bit every month');
    },
  },
];

// Setup 3/6 · What are you saving for? Kip's ideas (sized to your pay) — or make your own.
export default function SetupGoal() {
  const { draft, update } = useSetup();
  const editing = Boolean(useLocalSearchParams<{ edit?: string }>().edit);
  const scroll = useRef<ComponentRef<typeof FormScroll>>(null);
  const formY = useRef(0);
  const { width } = useWindowDimensions();

  const inputs = inputsFrom(draft);
  const all = useMemo(() => ideasFor(draft), [draft.monthlyIncome, draft.slowMonth, draft.goodMonth, draft.rent, draft.bills, draft.incomeType]); // eslint-disable-line react-hooks/exhaustive-deps
  const [shuffles, setShuffles] = useState(0);
  const [page, setPage] = useState(0);
  const deck = deal(all, shuffles);
  const cards = useRef<ComponentRef<typeof ScrollView>>(null);

  const type = typeInfo(draft.goalType, draft.goalKind);
  const monthly = draft.goalKind === 'monthly';
  const emergency = draft.goalKind === 'safety_net';

  function shuffle() {
    Haptics.selectionAsync().catch(() => {});
    setShuffles((n) => n + 1);
    setPage(0);
    cards.current?.scrollTo({ x: 0, animated: true });
  }

  function pickIdea(idea: Idea) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    update(applyIdea(draft, idea));
    setTimeout(() => scroll.current?.scrollTo({ y: formY.current - 12, animated: true }), 60);
  }

  function pickType(g: GoalTypeInfo) {
    Haptics.selectionAsync().catch(() => {});
    if (g.key === draft.goalType) return;
    const was = typeInfo(draft.goalType, draft.goalKind);
    const title = !draft.goalTitle.trim() || draft.goalTitle === was.example || all.some((i) => i.title === draft.goalTitle) ? '' : draft.goalTitle;
    const R = room({ ...inputs, goal: { ...inputs.goal, type: g.kind === 'monthly' ? 'monthly' : 'gadget' } });
    if (g.kind === 'monthly')
      update({ goalType: g.key, goalKind: 'monthly', goalTitle: title, goalMonthly: draft.goalMonthly ?? Math.max(500, Math.min(3000, Math.floor(R.comfortable / 500) * 500)), goalPerMonth: null });
    else if (g.kind === 'safety_net')
      update({
        goalType: g.key,
        goalKind: 'safety_net',
        goalTitle: title || t('Emergency fund'),
        goalTarget: emergencyTargetFor({ ...draft, goalKind: 'safety_net' }),
        goalSaved: draft.goalSaved ?? 0,
        goalDue: null,
        goalPerMonth: null,
      });
    else
      update({
        goalType: g.key,
        goalKind: g.kind,
        goalTitle: title,
        goalPerMonth: null,
        ...(draft.goalKind === 'monthly' || draft.goalKind === 'safety_net' ? { goalTarget: null, goalDue: null } : {}),
      });
  }

  /** Saving first (approved mockup): "A bit every month" (no target, no deadline) or "For something" (a dated goal). */
  function pickMode(mode: 'monthly' | 'goal') {
    Haptics.selectionAsync().catch(() => {});
    if (mode === 'monthly') {
      if (monthly) return;
      const R = room({ ...inputs, goal: { ...inputs.goal, type: 'monthly' } });
      update({
        goalType: 'monthly',
        goalKind: 'monthly',
        goalTitle: t('My savings'),
        goalMonthly: draft.goalMonthly ?? Math.max(500, Math.min(3000, Math.floor(R.comfortable / 500) * 500)),
        goalPerMonth: null,
        goalTarget: null,
        goalDue: null,
      });
    } else if (monthly) {
      const g = GOAL_TYPES.find((x) => x.kind === 'trip') ?? GOAL_TYPES[0];
      update({ goalType: null, goalKind: g.kind, goalTitle: '', goalPerMonth: null, goalTarget: null, goalDue: null });
    }
  }
  const comfy = room({ ...inputs, goal: { ...inputs.goal, type: 'monthly' } }).comfortable;
  // A fresh setup starts on "a bit every month" with Kip's comfortable amount already in.
  useEffect(() => {
    if (monthly && draft.goalMonthly == null) update({ goalMonthly: Math.max(500, Math.min(3000, Math.floor(comfy / 500) * 500)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthly]);

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 3], quality: 0.7 });
    if (!result.canceled && result.assets[0]) update({ goalPhoto: result.assets[0].uri });
  }

  function next() {
    if (editing) return router.back();
    router.push(verdict(inputs).kind === 'doable' ? '/setup/thinking' : '/setup/check');
  }

  const chosenIdea = all.find((i) => i.title === draft.goalTitle && (i.target === draft.goalTarget || (i.monthly !== null && i.monthly === draft.goalMonthly)));

  return (
    <SetupScreen step={3} scrollRef={scroll} footer={<Button label={editing ? t('Update my plan') : t('Next')} disabled={!goalDone(draft)} onPress={next} />}>
      <View style={styles.titleRow}>
        <Text style={styles.h1} accessibilityRole="header">
          {t('How do you want\nto save?')}
        </Text>
        <Kip mood="idle" size={70} />
      </View>

      {/* Saving first (approved mockup): every month with no target or deadline, or for something with a date. */}
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {(
          [
            { mode: 'monthly' as const, icon: 'piggy' as const, title: t('A bit every month'), sub: t('No target, no deadline. Kip sets it aside on payday and it adds up.') },
            { mode: 'goal' as const, icon: 'plane' as const, title: t('For something'), sub: t('A trip, a phone, a car — with a date that fits your pay.') },
          ] as const
        ).map((o) => {
          const on = (o.mode === 'monthly') === monthly;
          return (
            <Pressable
              key={o.mode}
              onPress={() => pickMode(o.mode)}
              style={[styles.mode, on && styles.modeOn]}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={o.title}>
              <Image source={ICON3D[o.icon]} style={{ width: 44, height: 44 }} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Text style={styles.modeT}>{o.title}</Text>
                <Text style={styles.modeS}>{o.sub}</Text>
              </View>
              <View style={[styles.modeCk, on && styles.modeCkOn]}>{on ? <Check size={14} color={colors.paper} weight="bold" /> : null}</View>
            </Pressable>
          );
        })}
      </View>

      {monthly ? (
        <View style={styles.own}>
          <Text style={styles.label}>{t('How much each month?')}</Text>
          {/* ก้อย 3 Dec: the two tiles share one height and one top line; the range stays on one line. */}
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
            <BahtField label={t('Each month')} value={draft.goalMonthly} onChange={(goalMonthly) => update({ goalMonthly })} placeholder="0" flex={1} />
            <SmallTile label={t('Kip: comfortable')} style={[styles.white, { flex: 1, minWidth: 0 }]}>
              <Text style={smallValueStyle()} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {comfy >= 1000
                  ? `${baht(Math.floor(comfy / 500) * 500)}–${baht(Math.floor((comfy * 1.5) / 500) * 500)}`
                  : t('up to {amount}', { amount: baht(Math.max(500, Math.floor(comfy / 100) * 100)) })}
              </Text>
            </SmallTile>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {QUICK.map((a) => {
              const on = draft.goalMonthly === a;
              return (
                <Pressable key={a} onPress={() => update({ goalMonthly: a })} style={[styles.quick, on && picked(colors.orange)]} accessibilityRole="button">
                  <Text style={[styles.quickText, on && { fontFamily: fonts.semibold, color: colors.onAccent }]}>{baht(a)}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.labelRow}>
            <Text style={styles.label}>{t('What’s it for?')}</Text>
            <Text style={styles.hint}>{t('optional')}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }} keyboardShouldPersistTaps="handled">
            {REASONS.map((r) => {
              const on = draft.goalTitle === r.title;
              return (
                <Pressable
                  key={r.key}
                  onPress={() => update({ goalTitle: on ? t('My savings') : r.title })}
                  style={[styles.reason, on && picked(colors.orange)]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={r.title}>
                  <Image source={ICON3D[r.icon]} style={{ width: 36, height: 36 }} contentFit="contain" />
                  <Text style={[styles.reasonT, on && { fontFamily: fonts.semibold, color: colors.onAccent }]}>{r.title}</Text>
                  <Text style={[styles.reasonS, on && { color: colors.onAccentMuted }]}>{r.sub}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingTop: 2 }}>
            <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel={draft.goalPhoto ? t('Change photo') : t('Add a photo')}>
              <Polaroid
                photo={draft.goalPhoto}
                width={Math.min(132, width * 0.34)}
                photoHeight={Math.min(112, width * 0.29)}
                padding={7}
                bottom={26}
                rotate={-3}
                empty={{
                  color: colors.grey,
                  icon: (
                    <View style={{ alignItems: 'center', gap: 6 }}>
                      <CatIcon name="camera" size={26} />
                      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: colors.ink }}>{t('Add a photo')}</Text>
                    </View>
                  ),
                }}>
                <Text style={[styles.hand, styles.polaroidNote]}>{draft.goalPhoto ? t('why I save') : t('a photo, if you like')}</Text>
              </Polaroid>
            </Pressable>
            <View style={{ flex: 1, gap: 8 }}>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>{t('Call it')}</Text>
                <TextInput
                  value={draft.goalTitle}
                  onChangeText={(goalTitle) => update({ goalTitle })}
                  placeholder={t('My savings')}
                  placeholderTextColor={colors.faint}
                  maxLength={40}
                  style={[smallValueStyle(), { fontSize: 16 }]}
                  accessibilityLabel={t('Name your saving')}
                />
              </View>
              <Text style={styles.muted12}>{t('Add a photo and a note — it keeps you going on payday.')}</Text>
            </View>
          </View>
          <FitCheck />
        </View>
      ) : null}

      {/* Kip's suggestions */}
      {!monthly && deck.length > 0 && (
        <View style={styles.suggested}>
          <View style={styles.suggestedHead}>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.kipTag}>
                <Text style={styles.kipTagText}>{t('Suggested by Kip')}</Text>
              </View>
              <Text style={styles.suggestedSub}>
                {rich('Ideas sized to **your {income}**. They’re only ideas — nothing is set until you pick one.', { income: baht(inputs.income) }, (s) => (
                  <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{s}</Text>
                ))}
              </Text>
            </View>
            <Pressable onPress={shuffle} style={styles.shuffle} accessibilityRole="button" accessibilityLabel={t('Shuffle ideas')} hitSlop={6}>
              <CatIcon name="shuffle" size={17} />
              <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.ink }}>{t('Shuffle')}</Text>
            </Pressable>
          </View>

          <ScrollView
            ref={cards}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_W + GAP}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 22, gap: GAP, paddingTop: 14, paddingBottom: 18 }}
            onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (CARD_W + GAP)))}
            scrollEventThrottle={32}
            accessibilityLabel={t('Kip’s suggestions, swipe for more')}>
            {deck.map((idea, i) => (
              <IdeaCard key={`${shuffles}-${idea.id}`} idea={idea} i={i} on={chosenIdea?.id === idea.id} onPick={() => pickIdea(idea)} draftMonths={(m) => monthYear(monthsFromNow(m, draft))} />
            ))}
          </ScrollView>

          <View style={styles.dotsRow}>
            <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}>
              {deck.map((d, i) => (
                <View key={d.id} style={[styles.dot, i === Math.min(page, deck.length - 1) && styles.dotOn]} />
              ))}
            </View>
            <Text style={styles.hint}>{t('swipe for more →')}</Text>
          </View>
        </View>
      )}

      {/* Make your own (a dated goal) */}
      {!monthly && (
        <>
          <View
            onLayout={(e) => {
              formY.current = e.nativeEvent.layout.y;
            }}
            style={styles.sectionHead}>
            <Text style={styles.h2}>{chosenIdea ? chosenIdea.title : t('Or make your own')}</Text>
            <Text style={styles.muted12}>{chosenIdea ? t('change anything') : t('nothing fits? build it')}</Text>
          </View>

          <View style={styles.own}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>{t('1 · What kind of goal?')}</Text>
              <Text style={styles.hint}>{t('swipe →')}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 6 }} accessibilityRole="radiogroup">
              {GOAL_TYPES.filter((g) => g.kind !== 'monthly').map((g) => {
                const on = draft.goalType ? draft.goalType === g.key : g.key === type.key && Boolean(draft.goalTitle);
                return (
                  <Pressable key={g.key} onPress={() => pickType(g)} style={styles.sticker} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={g.label}>
                    <View style={[styles.stickerDot, g.key === 'other' && !on && styles.stickerOther, on && picked(g.color)]}>
                      <CatIcon name={g.icon} size={g.key === 'other' ? 20 : 26} />
                    </View>
                    <Text style={[styles.stickerText, on && { fontFamily: fonts.semibold }]} numberOfLines={1}>
                      {g.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.label}>{t('2 · Make it yours')}</Text>
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingTop: 6 }}>
              <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel={draft.goalPhoto ? t('Change photo') : t('Add a photo')}>
                <Polaroid
                  photo={draft.goalPhoto}
                  width={Math.min(132, width * 0.34)}
                  photoHeight={Math.min(112, width * 0.29)}
                  padding={7}
                  bottom={26}
                  rotate={-3}
                  empty={{
                    color: colors.grey,
                    icon: (
                      <View style={{ alignItems: 'center', gap: 6 }}>
                        <CatIcon name="camera" size={26} />
                        <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: colors.ink }}>{t('Add a photo')}</Text>
                      </View>
                    ),
                  }}>
                  <Text style={[styles.hand, styles.polaroidNote]}>{draft.goalPhoto ? t('my dream') : t('your dream here')}</Text>
                </Polaroid>
              </Pressable>
              <View style={{ flex: 1, gap: 8 }}>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>{t('Name your goal')}</Text>
                  <TextInput
                    value={draft.goalTitle}
                    onChangeText={(goalTitle) => update({ goalTitle })}
                    placeholder={t('e.g. {example}', { example: type.example })}
                    placeholderTextColor={colors.faint}
                    maxLength={40}
                    style={[smallValueStyle(), { fontSize: 16 }]}
                    accessibilityLabel={t('Name your goal')}
                  />
                </View>
                <Text style={styles.muted12}>{t('A photo of the real thing keeps you going on payday.')}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <BahtField label={t('How much?')} value={draft.goalTarget} onChange={(goalTarget) => update({ goalTarget })} placeholder="0" flex={1.2} />
              <BahtField label={t('Saved so far')} value={draft.goalSaved} onChange={(goalSaved) => update({ goalSaved })} placeholder="0" flex={1.2} />
              <DateTile label={t('By when?')} value={draft.goalDue} onChange={(goalDue) => update({ goalDue })} style={[styles.white, { flex: 1 }]} emptyLabel={emergency ? t('No rush') : t('Pick')} />
            </View>

            <FitCheck />
          </View>
        </>
      )}
    </SetupScreen>
  );
}

/** A brand colour softened to see-through, so the card sits in the glow. */
function soft(hex: string, a = 0.55) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function IdeaCard({ idea, i, on, onPick, draftMonths }: { idea: Idea; i: number; on: boolean; onPick: () => void; draftMonths: (m: number) => string }) {
  const bg = CARD[i % CARD.length];
  const amount = idea.monthly !== null ? baht(idea.monthly) : baht(idea.target ?? 0);
  const date = draftMonths(idea.months ?? 1);
  const chip = idea.monthly !== null ? t('Every month') : idea.months === 1 ? t('{n} month · {date}', { n: idea.months, date }) : t('{n} months · {date}', { n: String(idea.months), date });
  return (
    <View style={{ width: CARD_W, paddingTop: 34 }}>
      <View style={[styles.card, { backgroundColor: soft(bg) }]}>
        <View style={styles.cardTop}>
          {idea.kipsPick ? (
            <View style={styles.tag}>
              <Text style={styles.tagText}>{t('Kip’s pick')}</Text>
            </View>
          ) : (
            <View style={styles.tag}>
              <Text style={styles.tagText}>{t('Suggested')}</Text>
            </View>
          )}
        </View>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {idea.title}
        </Text>
        <Text style={styles.cardAmount}>
          {amount}
          {idea.monthly !== null && <Text style={{ fontSize: 16 }}>{t('/mo')}</Text>}
        </Text>
        <View style={styles.chip}>
          <Text style={styles.chipText}>{chip}</Text>
        </View>
        <Text style={styles.why} numberOfLines={3}>
          {idea.why}
        </Text>
        <Pressable onPress={onPick} style={[styles.pickBtn, on && { backgroundColor: colors.paper }]} accessibilityRole="button" accessibilityLabel={t('Pick {title}', { title: idea.title })}>
          <Text style={[styles.pickText, on && { color: colors.ink }]}>{on ? t('✎ Edit amount, date or name') : t('Pick this goal')}</Text>
        </Pressable>
      </View>
      <Float delay={i * 500} amount={5} style={styles.big3d}>
        <Image source={ICON3D[goalTypeIcon3D(idea.type)]} style={{ width: 96, height: 96 }} contentFit="contain" />
      </Float>
    </View>
  );
}

/** Kip checks the goal against the person's month as they type. */
function FitCheck() {
  const { draft } = useSetup();
  const inputs = inputsFrom(draft);
  const R = room(inputs);
  const monthly = draft.goalKind === 'monthly';
  let text: ReactNode;
  let mood: 'idle' | 'happy' | 'careful' = 'idle';
  let bg: string = colors.paper;

  if (monthly) {
    const m = draft.goalMonthly ?? 0;
    if (!m) text = t('Pick an amount for each month and I’ll check it fits.');
    else if (m <= R.comfortable) {
      mood = 'happy';
      bg = colors.lime;
      text = rich('**Fits your month.** {amount} a month = **{year}** in a year, and fun money stays {fun}.', { amount: baht(m), year: baht(m * 12), fun: baht(R.left - m) }, (s) => <B>{s}</B>);
    } else if (m <= R.most) {
      mood = 'careful';
      bg = colors.peach;
      text = rich('**Possible, but tight.** Fun money drops to {fun}. {comfy} a month is comfortable.', { fun: baht(R.left - m), comfy: baht(R.comfortable) }, (s) => <B>{s}</B>);
    } else {
      mood = 'careful';
      bg = '#F8E1D8';
      text = rich('**That’s more than fits.** After rent, bills, living and a safety net, the most is {most} a month.', { most: baht(Math.max(0, R.most)) }, (s) => <B>{s}</B>);
    }
  } else if (!draft.goalTarget) {
    text = t('Type an amount and I’ll check it fits your month — and tell you a date that works.');
  } else if ((draft.goalSaved ?? 0) >= draft.goalTarget) {
    mood = 'happy';
    text = t('You’ve already saved enough for this one — make it bigger, or pick another goal.');
  } else {
    const v = verdict(inputs);
    const comfy = verdict({ ...inputs, goal: { ...inputs.goal, months: null } });
    const comfyDate = comfy.kind === 'doable' ? monthYear(monthsFromNow(comfy.months, draft)) : null;
    if (v.kind === 'noRoom') {
      mood = 'careful';
      bg = '#F8E1D8';
      text = rich('**Your costs already use up your pay.** I’ll show you a few ways to make room next.', undefined, (s) => <B>{s}</B>);
    } else if (!draft.goalDue && draft.goalKind !== 'safety_net') {
      text = comfyDate ? rich('At a comfortable pace you’d have it by **{date}**. Pick that date — or another one.', { date: comfyDate }, (s) => <B>{s}</B>) : t('Pick a date and I’ll check it.');
    } else if (v.kind === 'doable') {
      mood = 'happy';
      bg = colors.lime;
      text = draft.goalDue
        ? rich('**Fits your month.** {amount} a month gets you there by {date}.', { amount: baht(v.perMonth), date: fullDate(parseDay(draft.goalDue)) }, (s) => <B>{s}</B>)
        : rich('**Fits your month.** {amount} a month gets you there in {n} months.', { amount: baht(v.perMonth), n: v.months }, (s) => <B>{s}</B>);
    } else if (v.kind === 'tight') {
      mood = 'careful';
      bg = colors.peach;
      text = comfyDate
        ? rich('**Possible, but tight.** {amount} a month leaves {fun} for fun. {date} is comfortable.', { amount: baht(v.perMonth), fun: baht(v.funLeft), date: comfyDate }, (s) => <B>{s}</B>)
        : rich('**Possible, but tight.** {amount} a month leaves {fun} for fun.', { amount: baht(v.perMonth), fun: baht(v.funLeft) }, (s) => <B>{s}</B>);
    } else {
      mood = 'careful';
      bg = '#F8E1D8';
      text = comfyDate
        ? rich('**That date needs {need} a month** — more than fits. Comfortable: {date}. I’ll show you options next.', { need: baht(v.need), date: comfyDate }, (s) => <B>{s}</B>)
        : rich('**That date needs {need} a month** — more than fits. I’ll show you options next.', { need: baht(v.need) }, (s) => <B>{s}</B>);
    }
  }

  return (
    <View style={[styles.fit, { backgroundColor: bg }]}>
      <Kip mood={mood} size={34} />
      <Text style={{ flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: bg === colors.paper ? colors.muted : colors.ink }}>{text}</Text>
    </View>
  );
}

const B = ({ children }: { children: ReactNode }) => <Text style={{ fontFamily: fonts.semibold, color: colors.ink }}>{children}</Text>;

function BahtField({ label, value, onChange, placeholder, flex = 1 }: { label: string; value: number | null; onChange: (n: number | null) => void; placeholder: string; flex?: number }) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <SmallTile label={label} style={[styles.white, { flex, minWidth: 0 }]} onPress={() => input.current?.focus()}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text style={[smallValueStyle(), value === null && { color: colors.faint }]}>฿</Text>
        <TextInput
          ref={input}
          value={value === null ? '' : value.toLocaleString('en-US')}
          onChangeText={(t) => {
            const d = t.replace(/[^\d]/g, '');
            onChange(d ? Math.min(Number(d), 99_999_999) : null);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          keyboardType="number-pad"
          style={[smallValueStyle(), { flex: 1 }]}
          accessibilityLabel={label}
        />
      </View>
    </SmallTile>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
    h1: { fontFamily: fonts.semibold, fontSize: 30, lineHeight: 34, letterSpacing: -0.7, color: colors.ink },
    h2: { fontFamily: fonts.semibold, fontSize: 19, letterSpacing: -0.3, color: colors.ink },
    muted12: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },
    hand: { fontFamily: fonts.hand, fontSize: 20, color: '#4A4A44' },
    // the handwriting belongs to the dream photo and the promise; hints are plain
    hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },

    suggested: { marginHorizontal: -6, paddingTop: 8, paddingBottom: 8 },
    suggestedHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 16 },
    kipTag: { alignSelf: 'flex-start', height: 26, paddingLeft: 9, paddingRight: 11, borderRadius: radius.pill, backgroundColor: colors.lime, flexDirection: 'row', alignItems: 'center', gap: 6 },
    kipTagText: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
    suggestedSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
    shuffle: {
      height: 38,
      paddingLeft: 11,
      paddingRight: 14,
      borderRadius: radius.pill,
      backgroundColor: glassA(0.55),
      borderWidth: 1,
      borderColor: glassA(0.95),
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      boxShadow: '0 1px 2px rgba(0,0,0,0.05), 0 6px 16px rgba(0,0,0,0.08)',
    },
    dotsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: inkA(0.2) },
    dotOn: { width: 18, backgroundColor: colors.ink },

    card: {
      height: 316,
      borderRadius: 28,
      paddingTop: 16,
      paddingHorizontal: 16,
      paddingBottom: 16,
      gap: 8,
      borderWidth: 1,
      borderColor: glassA(0.95),
      boxShadow: '0 1px 2px rgba(17,17,17,0.03), 0 16px 36px rgba(17,17,17,0.08)',
    },
    big3d: { position: 'absolute', right: 4, top: 0 },
    cardTop: { height: 50, flexDirection: 'row', alignItems: 'flex-start' },
    cardIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: glassA(0.75), alignItems: 'center', justifyContent: 'center' },
    tag: { height: 24, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: glassA(0.8), flexDirection: 'row', alignItems: 'center', gap: 4 },
    tagText: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink },
    cardTitle: { fontFamily: fonts.semibold, fontSize: 19, color: colors.ink, marginTop: 2, flexShrink: 0 },
    cardAmount: { fontFamily: fonts.bold, fontSize: 32, letterSpacing: -0.8, color: colors.ink, fontVariant: ['tabular-nums'] },
    chip: { alignSelf: 'flex-start', height: 24, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: glassA(0.8), justifyContent: 'center' },
    chipText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ink },
    why: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: inkA(0.78) },
    pickBtn: { height: 44, borderRadius: radius.pill, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
    pickText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.paper },

    sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 10, paddingHorizontal: 2 },
    mode: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, backgroundColor: glassA(0.55), borderWidth: 1, borderColor: glassA(0.95), padding: 14 },
    modeOn: { backgroundColor: colors.lime, borderColor: colors.lime },
    modeT: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
    modeS: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 },
    modeCk: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: inkA(0.25), alignItems: 'center', justifyContent: 'center' },
    modeCkOn: { backgroundColor: colors.ink, borderColor: colors.ink },
    reason: { width: 132, borderRadius: 18, backgroundColor: glassA(0.55), borderWidth: 1.5, borderColor: 'transparent', padding: 12, gap: 4 },
    reasonT: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink, marginTop: 4 },
    reasonS: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    own: { borderRadius: 26, backgroundColor: glassA(0.55), borderWidth: 1, borderColor: glassA(0.95), paddingTop: 18, paddingHorizontal: 14, paddingBottom: 14, gap: 12 },
    labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 2 },
    label: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, paddingHorizontal: 2 },
    sticker: { width: 70, alignItems: 'center', gap: 6 },
    stickerDot: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
    stickerOther: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: inkA(0.3), backgroundColor: 'transparent' },
    stickerText: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink },
    polaroidNote: { fontSize: 17, textAlign: 'center', color: '#8E8E86', position: 'absolute', left: 0, right: 0, bottom: 2 },
    field: { borderRadius: 16, backgroundColor: glassA(0.55), borderWidth: 1, borderColor: glassA(0.95), paddingVertical: 10, paddingHorizontal: 14, gap: 2 },
    fieldLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    white: { backgroundColor: colors.paper, borderRadius: 18, overflow: 'hidden' },
    quick: { flex: 1, height: 36, borderRadius: radius.pill, backgroundColor: glassA(0.55), borderWidth: 1.5, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    quickText: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
    fit: { borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  }),
);
