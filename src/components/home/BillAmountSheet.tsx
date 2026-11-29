// A bill that changes every month (electricity, water): sliding it to paid asks what it really came to, pre-filled
// with the plan's amount. More than planned comes out of this month's spending money; less goes back to it.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DragSheet } from '@/components/DragSheet';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { Kip } from '@/components/Kip';
import { Button } from '@/components/ui';
import { t } from '@/lib/i18n';
import { baht } from '@/lib/money';
import { colors, fonts, inkA, themed } from '@/theme';

export function BillAmountSheet({ name, planned, onClose, onPaid }: { name: string; planned: number; onClose: () => void; onPaid: (actual: number) => void }) {
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState<number | null>(planned);
  const a = amount ?? 0;
  const d = a - planned;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafe style={{ flex: 1 }}>
        <Pressable style={styles.dim} onPress={onClose} accessibilityLabel={t('Close')} />
        <DragSheet onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
          <View style={styles.grip} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Kip mood="happy" size={50} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t('How much was {name} this month?', { name })}</Text>
              <Text style={styles.sub}>{t('The plan set aside {amount}.', { amount: baht(planned) })}</Text>
            </View>
          </View>
          <View style={styles.amountRow}>
            <Text style={styles.amountB}>฿</Text>
            <TextInput
              value={amount === null ? '' : amount.toLocaleString('en-US')}
              onChangeText={(v) => {
                const n = v.replace(/[^\d]/g, '');
                setAmount(n ? Math.min(Number(n), 999_999) : null);
              }}
              keyboardType="number-pad"
              autoFocus
              selectTextOnFocus
              style={styles.amount}
              accessibilityLabel={t('How much was {name} this month?', { name })}
            />
          </View>
          <Text style={styles.line}>
            {amount === null
              ? ' '
              : d > 0
                ? t('{amt} more than planned. It comes out of this month’s spending money.', { amt: baht(d) })
                : d < 0
                  ? t('{amt} less than planned. It goes back to this month’s spending money.', { amt: baht(-d) })
                  : t('Right on plan.')}
          </Text>
          <Button label={t('Mark paid')} onPress={() => amount !== null && onPaid(a)} disabled={amount === null} />
        </DragSheet>
      </KeyboardSafe>
    </Modal>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    dim: { flex: 1, backgroundColor: inkA(0.3) },
    sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 32, borderTopRightRadius: 32, backgroundColor: colors.sheet, paddingTop: 10, paddingHorizontal: 18, gap: 14 },
    grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: inkA(0.15) },
    title: { fontFamily: fonts.medium, fontSize: 21, letterSpacing: -0.4, color: colors.ink },
    sub: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
    amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
    amount: { fontFamily: fonts.regular, fontSize: 56, letterSpacing: -2.4, color: colors.ink, fontVariant: ['tabular-nums'], padding: 0, minWidth: 80, textAlign: 'center' },
    amountB: { fontFamily: fonts.regular, fontSize: 30, color: colors.ink },
    line: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center', minHeight: 18 },
  }),
);
