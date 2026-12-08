// "Latest" on Home (ก้อย 8 Dec: people get confused where the money went and why a number didn't move): the last three
// entries, each saying which money it came out of — today's spending, the bills money set aside, or money in. "See all"
// opens History, where every entry can be changed or deleted.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { CaretRight } from 'phosphor-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Squish } from '@/components/glow/motion';
import type { MonthBudget } from '@/lib/budget';
import { budgetKey } from '@/lib/home';
import { t } from '@/lib/i18n';
import { ICON3D } from '@/lib/icons3d';
import { DB_CAT_NAME, dbCatIcon, IN_CAT_NAME, inCatIcon, type DbCat, type InCat } from '@/lib/kip';
import { baht } from '@/lib/money';
import { shortDate } from '@/lib/setup/plan';
import { colors, fonts, inkA, themed } from '@/theme';

type Tx = { id: string; note: string | null; amount: number; kind: string; occurred_at: string; cat: string };

const IN: InCat[] = ['pay', 'side_gigs', 'gifts', 'other'];
const asIn = (c: string): InCat => (IN.includes(c as InCat) ? (c as InCat) : 'other');
const asSpend = (c: string): DbCat => (c in DB_CAT_NAME ? (c as DbCat) : 'other');
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** "12:59" today, "Yesterday 18:10", or "5 Dec" further back. */
function when(at: string, now: Date) {
  const d = new Date(at);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return hhmm(d);
  if (d.toDateString() === y.toDateString()) return `${t('Yesterday')} ${hhmm(d)}`;
  return shortDate(d);
}

/** Which money an entry came out of, in plain words. */
function whereFrom(x: Tx, month: MonthBudget | null, now: Date): string {
  if (x.kind === 'income') return t('money in');
  if (budgetKey(x.cat, month) === 'bills') return t('from bills money');
  return new Date(x.occurred_at).toDateString() === now.toDateString() ? t('from today’s spending') : t('from spending');
}

export function Latest({ tx, month, now = new Date() }: { tx: Tx[]; month: MonthBudget | null; now?: Date }) {
  const last = [...tx].sort((a, b) => (a.occurred_at < b.occurred_at ? 1 : -1)).slice(0, 3);
  if (!last.length) return null;
  return (
    <View style={{ marginTop: 20 }}>
      <View style={styles.head}>
        <Text style={styles.lbl}>{t('Latest')}</Text>
        <Squish style={styles.all} accessibilityRole="button" onPress={() => router.push('/history' as never)}>
          <Text style={styles.allText}>{t('See all')}</Text>
          <CaretRight size={12} color={colors.ink} weight="bold" />
        </Squish>
      </View>
      <View style={styles.card}>
        {last.map((x, i) => {
          const isIn = x.kind === 'income';
          const name = isIn ? IN_CAT_NAME[asIn(x.cat)] : DB_CAT_NAME[asSpend(x.cat)];
          const icon = isIn ? inCatIcon(asIn(x.cat)) : dbCatIcon(asSpend(x.cat));
          return (
            <Pressable key={x.id} onPress={() => router.push('/history' as never)} style={[styles.row, i > 0 && styles.line]} accessibilityRole="button">
              <Image source={ICON3D[icon]} style={{ width: 32, height: 32 }} contentFit="contain" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {x.note || name}
                </Text>
                <Text style={styles.small} numberOfLines={1}>
                  {when(x.occurred_at, now)} · {whereFrom(x, month, now)}
                </Text>
              </View>
              <Text style={[styles.amt, isIn && { color: colors.lavenderText }]}>
                {isIn ? '+' : ''}
                {baht(x.amount)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    lbl: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    all: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 4 },
    allText: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
    card: { borderRadius: 20, overflow: 'hidden', backgroundColor: colors.card, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 14 },
    line: { borderTopWidth: 1, borderTopColor: inkA(0.06) },
    name: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted, marginTop: 1 },
    amt: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] },
  }),
);
