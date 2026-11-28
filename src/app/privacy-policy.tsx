// The privacy policy, in plain words. Only states what is true of the app today — update POLICY_UPDATED
// and these lines whenever what we collect or who processes it changes.
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Glass } from '@/components/glow/Glass';
import { GlowBackground } from '@/components/glow/GlowBackground';
import { monthLong, shownYear, t } from '@/lib/i18n';
import { POLICY_UPDATED, PRIVACY_EMAIL } from '@/lib/privacy';
import { colors, fonts, themed } from '@/theme';

export default function PrivacyPolicy() {
  const insets = useSafeAreaInsets();
  const d = POLICY_UPDATED;
  const sections: { title: string; lines: string[] }[] = [
    {
      title: t('What we keep'),
      lines: [
        t('Your email, and the name and photo you add.'),
        t('Your goal photos, and the promise you sign at setup.'),
        t('Your plan: pay, payday, rent, bills, budgets and goals.'),
        t('What you log: amount, category, note, time — and for slips, who you paid and the slip’s reference number.'),
        t('When you agreed to let Kip read for you.'),
        t('How much you use Kip each day and what his AI costs us: counts only, to keep the daily limits fair.'),
        t('How you use HeyKip, as daily counts only (like “logged 3 times today”): never what you write, say or spend. Kept 90 days. Turn it off in Privacy & data.'),
      ],
    },
    {
      title: t('What we never keep'),
      lines: [
        t('Slip pictures — they stay in your Photos.'),
        t('Voice recordings — what you say becomes text, and the sound isn’t saved.'),
        t('Photos you didn’t add to HeyKip, your contacts, location or bank logins.'),
        t('Anything to sell. We don’t sell or share your data for ads.'),
      ],
    },
    {
      title: t('Why'),
      lines: [t('To run your money plan and show your money — that’s the app you signed up for.'), t('Kip’s AI reading (Talk to Kip, slips) only with your Allow, and you can turn it off any time.'), t('Daily counts show us what helps and what doesn’t, so we can make HeyKip better. Only HeyKip sees them.')],
    },
    {
      title: t('Who helps us'),
      lines: [
        t('Supabase stores your account and data (servers in Singapore).'),
        t(
          'Anthropic’s AI reads what you type or say to Kip and the slips you send, only when you allow it (servers in the USA). It deletes it within 30 days — longer only if its safety checks flag misuse — and doesn’t use it to train AI.',
        ),
        t('Apple turns your voice into words when you tap the mic (Apple’s speech recognition).'),
        t('Google turns Kip’s replies into his voice when you talk to him out loud — only Kip’s words go, nothing else about you (servers outside Thailand).'),
        t('RevenueCat checks your Plus subscription with Apple. It gets your account number and what you bought, never your money or spending.'),
        t('So your data does leave Thailand — each of them is bound to protect it.'),
      ],
    },
    {
      title: t('How long'),
      lines: [t('Until you delete it. Delete one entry, all spending, or your whole account any time in Profile → Privacy & data.')],
    },
    {
      title: t('Your rights'),
      lines: [
        t('Under Thailand’s PDPA you can see, correct, take a copy of, or delete your data, and take back your consent.'),
        t('Ask us at {email}. You can also complain to the Personal Data Protection Committee (PDPC).', { email: PRIVACY_EMAIL }),
      ],
    },
    {
      title: t('Keeping it safe'),
      lines: [
        t('Encrypted connections, and every row is locked to your own account.'),
        t('Your sign-in is kept in your iPhone’s Keychain, and your photos are private to you.'),
        t('If your data is ever leaked, we tell the PDPC within 72 hours, and tell you quickly if it could affect you.'),
      ],
    },
  ];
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
