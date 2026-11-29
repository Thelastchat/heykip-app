// The privacy policy screen. The words live in src/lib/policy.ts (shared with the public web page).
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Glass } from '@/components/glow/Glass';
import { GlowBackground } from '@/components/glow/GlowBackground';
import { monthLong, shownYear, t } from '@/lib/i18n';
import { policySections } from '@/lib/policy';
import { POLICY_UPDATED, PRIVACY_EMAIL } from '@/lib/privacy';
import { colors, fonts, themed } from '@/theme';

export default function PrivacyPolicy() {
  const insets = useSafeAreaInsets();
  const d = POLICY_UPDATED;
  const sections = policySections();
  return (
    <View style={{ flex: 1 }}>
      <GlowBackground />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 12 }}>
        <ScreenHeader title={t('Privacy policy')} />
        <Text style={styles.updated}>{t('HeyKip · updated {date}', { date: `${d.getDate()} ${monthLong(d.getMonth())} ${shownYear(d)}` })}</Text>
        {sections.map((s) => (
          <Glass key={s.title} radius={22} innerStyle={{ padding: 16, gap: 8 }}>
            <Text style={styles.h}>{s.title}</Text>
            {s.lines.map((l) => (
              <View key={l} style={{ flexDirection: 'row', gap: 8 }}>
                <Text style={styles.dot}>•</Text>
                <Text style={styles.p}>{l}</Text>
              </View>
            ))}
          </Glass>
        ))}
        <Text style={[styles.updated, { textDecorationLine: 'underline', color: colors.ink }]} onPress={() => Linking.openURL(`mailto:${PRIVACY_EMAIL}?subject=HeyKip%20privacy`)}>
          {PRIVACY_EMAIL}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    updated: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted, textAlign: 'center' },
    h: { fontFamily: fonts.medium, fontSize: 16, color: colors.ink },
    dot: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
    p: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink },
  }),
);
