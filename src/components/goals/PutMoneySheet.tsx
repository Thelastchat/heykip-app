// "Put money in" — extra money for a goal (a bonus, leftovers, a gift). Kip shows how much sooner it gets you there
// before you save. Saving goes through put_in_goal, which records the move and updates the total together.
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { Check } from 'phosphor-react-native';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardSafe } from '@/components/KeyboardSafe';
import { Kip } from '@/components/Kip';
import { Glass } from '@/components/glow/Glass';
import { Squish } from '@/components/glow/motion';
import { rich, t } from '@/lib/i18n';
import { ICON3D, type Icon3D } from '@/lib/icons3d';
import { baht } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { colors, fonts, inkA, themed } from '@/theme';
import { DragSheet } from '@/components/DragSheet';

export type MoneyFrom = 'bonus' | 'leftover' | 'side' | 'gift';
const FROM: { key: MoneyFrom; label: string; icon: Icon3D }[] = [
  {
    key: 'bonus',
    get label() {
      return t('Bonus');
    },
    icon: 'income',
  },
  {
    key: 'leftover',
    get label() {
      return t('Leftover money');
    },
    icon: 'piggy',
  },
  {
    key: 'side',
    get label() {
      return t('Side gig');
    },
    icon: 'phone',
  },
  {
    key: 'gift',
    get label() {
      return t('Gift');
    },
    icon: 'fun',
  },
];
const QUICK = [500, 1000, 2000];

/** How much sooner `extra` gets you there, in words a person uses. */
export function soonerText(extra: number, perMonth: number) {
  if (perMonth <= 0) return null;
  const months = extra / perMonth;
  if (months >= 1.5) return t('{n} months sooner', { n: Math.round(months) });
  if (months >= 0.9) return t('a month sooner');
  const weeks = Math.round(months * 4.33);
  if (weeks >= 2) return t('{n} weeks sooner', { n: weeks });
  if (weeks === 1) return t('a week sooner');
  return t('a few days sooner');
}

export type PutGoal = { id: string; name: string; saved: number; target: number; perMonth: number; icon: Icon3D; photo?: string | null; photoKey?: string | null; color?: string };

export function PutMoneySheet({ open, onClose, onDone, goals, startId }: { open: boolean; onClose: () => void; onDone: (amount: number) => void; goals: PutGoal[]; startId?: string }) {
  const insets = useSafeAreaInsets();
  const [pick, setPick] = useState(startId ?? goals[0]?.id);
  const goal = goals.find((g) => g.id === pick) ?? goals[0];
  const several = goals.length > 1;
  const [amount, setAmount] = useState<number | null>(1000);
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState<MoneyFrom | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const a = amount ?? 0;
  const before = goal.target > 0 ? Math.min(100, (goal.saved / goal.target) * 100) : 0;
  const after = goal.target > 0 ? Math.min(100, ((goal.saved + a) / goal.target) * 100) : 0;
  const sooner = a > 0 ? soonerText(a, goal.perMonth) : null;
  const done = goal.target > 0 && goal.saved + a >= goal.target;

  async function save() {
    if (a <= 0 || busy) return;
    setBusy(true);
    setError(null);
    const { data, error: e } = await supabase.rpc('put_in_goal', { p_goal: goal.id, p_amount: a, p_source: 'extra', p_from: from });
    setBusy(false);
    if (e) return setError(t('Couldn’t save: {error}', { error: e.message }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    void data;
    onDone(a);
  }

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafe style={{ flex: 1 }}>
        <Pressable style={styles.dim} onPress={onClose} accessibilityLabel={t('Close')} />
        <DragSheet onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <View style={styles.grip} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Kip mood="happy" size={50} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{several ? t('Put money in') : t('Put money in {goal}', { goal: goal.name })}</Text>
              <Text style={styles.sub}>{t('Extra money gets you there sooner.')}</Text>
            </View>
          </View>

          {several && (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {goals.map((g) => {
                const on = g.id === goal.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => setPick(g.id)}
                    style={[styles.pickWrap, on && styles.pickOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={g.name}>
                    <View style={[styles.pick, { backgroundColor: g.color ?? colors.lime }, !on && { opacity: 0.55 }]}>
                      {g.photo ? (
                        <Image source={{ uri: g.photo, cacheKey: g.photoKey ?? undefined }} cachePolicy="disk" style={StyleSheet.absoluteFill} contentFit="cover" />
                      ) : (
                        <Image source={ICON3D[g.icon]} style={{ width: 56, height: 56, alignSelf: 'center', marginTop: 8 }} contentFit="contain" />
                      )}
                      {/* Picked: a tick in the corner, the others a little faded (ก้อย 3 Dec: no outlines). */}
                      {on && (
                        <View style={styles.pickTick}>
                          <Check size={14} color={colors.paper} weight="bold" />
                        </View>
                      )}
                      <View style={styles.pickLabel}>
                        <Text style={styles.pickText} numberOfLines={1}>
                          {g.name}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {custom ? (
            <View style={styles.amountRow}>
              <Text style={styles.amountB}>฿</Text>
              <TextInput
                autoFocus
                value={amount === null ? '' : amount.toLocaleString('en-US')}
                onChangeText={(v) => {
                  const d = v.replace(/[^\d]/g, '');
                  setAmount(d ? Math.min(Number(d), 9_999_999) : null);
                }}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.faint}
                style={[styles.amount, { minWidth: 60, outlineStyle: 'none' } as never]}
                accessibilityLabel={t('Amount')}
              />
            </View>
          ) : (
            <Text style={[styles.amount, { textAlign: 'center' }]}>
              <Text style={styles.amountB}>฿</Text>
              {a.toLocaleString('en-US')}
            </Text>
          )}
          <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
            {QUICK.map((q) => {
              const on = !custom && amount === q;
              return (
                <Squish
                  key={q}
                  onPress={() => {
                    setCustom(false);
                    setAmount(q);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}>
                  <Glass radius={999} tint={on ? colors.lime : undefined} innerStyle={[styles.pill, on && styles.on]}>
                    <Text style={[styles.pillText, on && { fontFamily: fonts.medium }]}>{baht(q)}</Text>
                  </Glass>
                </Squish>
              );
            })}
            <Squish onPress={() => setCustom(true)} accessibilityRole="radio" accessibilityState={{ selected: custom }}>
              <Glass radius={999} tint={custom ? colors.lime : undefined} innerStyle={[styles.pill, custom && styles.on]}>
                <Text style={[styles.pillText, custom && { fontFamily: fonts.medium }]}>{t('Other')}</Text>
              </Glass>
            </Squish>
          </View>

          <Text style={styles.label}>
            {rich('Where’s it from? **· helps Kip plan**', undefined, (s) => (
              <Text style={{ color: colors.muted, fontFamily: fonts.regular }}>{s}</Text>
            ))}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {FROM.map((f) => {
              const on = from === f.key;
              return (
                <Squish key={f.key} onPress={() => setFrom(on ? null : f.key)} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Glass radius={999} tint={on ? colors.lime : undefined} innerStyle={[styles.chip, on && styles.on]}>
                    <Image source={ICON3D[f.icon]} style={{ width: 30, height: 30 }} contentFit="contain" />
                    <Text style={[styles.pillText, on && { fontFamily: fonts.medium }]}>{f.label}</Text>
                  </Glass>
                </Squish>
              );
            })}
          </View>

          {a > 0 && (
            <Glass radius={22} innerStyle={styles.moves}>
              <Image source={ICON3D[goal.icon]} style={{ width: 40, height: 40 }} contentFit="contain" />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.movesText}>
                  {done
                    ? rich('That’s **everything** — {goal} is fully paid for', { goal: goal.name }, (s) => <Text style={{ fontFamily: fonts.medium }}>{s}</Text>)
                    : sooner
                      ? rich('That moves {goal} **{when}**.', { goal: goal.name, when: sooner }, (s) => <Text style={{ fontFamily: fonts.medium }}>{s}</Text>)
                      : t('Every baht counts — {goal} gets a little closer.', { goal: goal.name })}
                </Text>
                {goal.target > 0 && (
                  <>
                    <Bar label={t('Before')} pct={before} color={inkA(0.25)} />
                    <Bar label={t('After')} pct={after} color={colors.limeDeep} />
                  </>
                )}
              </View>
            </Glass>
          )}

          {error && <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.orangeText, textAlign: 'center' }}>{error}</Text>}
          <Squish onPress={save} style={[styles.save, (a <= 0 || busy) && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel={t('Put {amount} in', { amount: baht(a) })}>
            <Text style={styles.saveText}>{busy ? t('Saving…') : a > 0 ? t('Put {amount} in', { amount: baht(a) }) : t('Put money in')}</Text>
          </Squish>
        </DragSheet>
      </KeyboardSafe>
    </Modal>
  );
}

function Bar({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
        <Text style={styles.small}>{label}</Text>
        <Text style={[styles.small, { color: colors.ink, fontFamily: fonts.medium }]}>{Math.round(pct)}%</Text>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: inkA(0.07) }}>
        <View style={{ width: `${Math.max(pct, 1.5)}%`, height: 10, borderRadius: 5, backgroundColor: color }} />
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    dim: { flex: 1, backgroundColor: inkA(0.3) },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      borderTopLeftRadius: 32,
      borderTopRightRadius: 32,
      backgroundColor: colors.sheet,
      paddingTop: 10,
      paddingHorizontal: 18,
      gap: 14,
    },
    grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: inkA(0.15) },
    title: { fontFamily: fonts.medium, fontSize: 21, letterSpacing: -0.4, color: colors.ink },
    sub: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
    amount: { fontFamily: fonts.regular, fontSize: 56, letterSpacing: -2.4, color: colors.ink, fontVariant: ['tabular-nums'], padding: 0 },
    amountB: { fontFamily: fonts.regular, fontSize: 30, color: colors.ink },
    pill: { height: 36, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
    pillText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
    on: {}, // ก้อย 3 Dec: picked = filled with its colour, never an outline.
    pickWrap: { flex: 1, borderRadius: 22, padding: 2, borderWidth: 2, borderColor: 'transparent' },
    pickOn: {},
    pickTick: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
    pick: { height: 96, borderRadius: 18, overflow: 'hidden' },
    pickLabel: { position: 'absolute', left: 6, right: 6, bottom: 6, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.85)', paddingVertical: 4, paddingHorizontal: 8 },
    pickText: { fontFamily: fonts.medium, fontSize: 13, color: colors.onAccent },
    label: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink, marginBottom: -6 },
    chip: { height: 40, paddingLeft: 5, paddingRight: 13, flexDirection: 'row', alignItems: 'center', gap: 4 },
    moves: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
    movesText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.ink },
    small: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
    save: { height: 56, borderRadius: 999, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
    saveText: { fontFamily: fonts.medium, fontSize: 16, color: colors.paper },
  }),
);
