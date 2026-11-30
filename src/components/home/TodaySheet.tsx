// Tap "Left to spend today" (approved mockup 30 Nov): how today's number is worked out, from the same numbers Home
// uses (monthNumbers), and what is already set aside — so bills and saving are never mistaken for spending money.
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DragSheet } from '@/components/DragSheet';
import { monthShort, t } from '@/lib/i18n';
import { baht } from '@/lib/money';
import { colors, fonts, inkA, themed } from '@/theme';

export type TodayInfo = {
  /** The pay cycle's spending money before extras (food, transport, fun… — bills and saving already out). */
  base: number;
  extraIn: number;
  cover: number;
  coverToday: number;
  billDiff: number;
  /** Spent in this cycle before today, and what the weekly sweep sent to the goal. */
  spentBefore: number;
  swept: number;
  leftAtStart: number;
  daysLeft: number;
  payday: Date;
  daily: number;
  spentToday: number;
  leftToday: number;
  /** Already set aside, not in today's money. */
  billsToGo: number;
  billsApprox: boolean;
  goal: { name: string; amount: number } | null;
  safety: number;
};

const Line = ({ label, sub, amount, sum, big }: { label: string; sub?: string; amount: string; sum?: boolean; big?: boolean }) => (
  <View style={[styles.ln, sum && styles.sum]}>
    <View style={{ flex: 1 }}>
      <Text style={[styles.lnText, sum && styles.bold, big && styles.big]}>{label}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
    <Text style={[styles.lnText, styles.num, sum && styles.bold, big && styles.big]}>{amount}</Text>
  </View>
);

const minus = (n: number) => `−${baht(n)}`;
const plus = (n: number) => (n >= 0 ? `+${baht(n)}` : minus(-n));

export function TodaySheet({ info, onClose }: { info: TodayInfo | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  if (!info) return null;
  const i = info;
  const date = `${i.payday.getDate()} ${monthShort(i.payday.getMonth())}`;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel={t('Close')} />
      <DragSheet onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.grip} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
          <View>
            <Text style={styles.title}>{t('How {amount} is worked out', { amount: baht(i.leftToday) })}</Text>
            <Text style={styles.subTitle}>{t('This pay cycle’s real numbers, until payday on {date}', { date })}</Text>
          </View>
          <View style={styles.box}>
            <Line label={t('Spending money this cycle')} sub={t('Food, transport, fun… after bills and saving')} amount={baht(i.base)} />
            {i.extraIn > 0 && <Line label={t('Extra money in, kept for spending')} amount={plus(i.extraIn)} />}
            {i.cover > 0 && <Line label={t('Taken back to cover going over')} amount={plus(i.cover)} />}
            {i.billDiff !== 0 && <Line label={i.billDiff < 0 ? t('Changing bills came to more') : t('Changing bills came to less')} amount={plus(i.billDiff)} />}
            <Line label={t('Spent before today')} amount={minus(i.spentBefore)} />
            {i.swept > 0 && <Line label={t('Sent to your goal')} amount={minus(i.swept)} />}
            <Line label={t('Left when today began')} amount={baht(i.leftAtStart)} sum />
            <Line
              label={t('÷ {n} days to payday', { n: i.daysLeft })}
              sub={i.coverToday > 0 ? t('Rounded to ฿10, plus {amount} taken back for today', { amount: baht(i.coverToday) }) : t('Rounded to ฿10')}
              amount={t('{amount} a day', { amount: baht(i.daily) })}
            />
            <Line label={t('Spent today')} amount={minus(i.spentToday)} />
            <Line label={t('Left to spend today')} amount={baht(i.leftToday)} sum big />
          </View>
          <Text style={styles.cap}>{t('Already set aside — not in {amount}', { amount: baht(i.leftToday) })}</Text>
          <View style={styles.box}>
            <Line label={t('Bills still to pay')} sub={i.billsApprox ? t('Includes estimates') : undefined} amount={i.billsApprox ? `~${baht(i.billsToGo)}` : baht(i.billsToGo)} />
            {i.goal && i.goal.amount > 0 && <Line label={i.goal.name} sub={t('Moves on payday')} amount={baht(i.goal.amount)} />}
            {i.safety > 0 && <Line label={t('Safety net')} amount={baht(i.safety)} />}
          </View>
          <Text style={styles.foot}>{t('Spend less on any day and the days after get a little more.')}</Text>
        </ScrollView>
      </DragSheet>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    dim: { flex: 1, backgroundColor: inkA(0.3) },
    sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: colors.sheet, paddingTop: 10, paddingHorizontal: 20 },
    grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: inkA(0.15), marginBottom: 14 },
    title: { fontFamily: fonts.semibold, fontSize: 21, letterSpacing: -0.4, color: colors.ink },
    subTitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted, marginTop: 3 },
    box: { borderRadius: 18, backgroundColor: colors.grey, paddingVertical: 4, paddingHorizontal: 14 },
    ln: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 9 },
    sum: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: inkA(0.15) },
    lnText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
    num: { fontVariant: ['tabular-nums'] },
    bold: { fontFamily: fonts.semibold },
    big: { fontSize: 17 },
    sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, marginTop: 1 },
    cap: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink, marginTop: 4 },
    foot: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },
  }),
);
