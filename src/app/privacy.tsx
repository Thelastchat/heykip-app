// Privacy & data (approved mockup): Kip's AI switch, see everything saved, the policy, questions,
// and two ways to delete — all spending & slips (keeps the account), or the whole account.
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { CaretRight } from 'phosphor-react-native';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { aiAllowed, useAiConsent } from '@/components/AiConsent';
import { Kip } from '@/components/Kip';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Glass } from '@/components/glow/Glass';
import { GlowBackground } from '@/components/glow/GlowBackground';
import { RiseIn, Squish } from '@/components/glow/motion';
import { HoldButton } from '@/components/HoldButton';
import { SaveButton, Sheet } from '@/components/profile/Sheet';
import { useAuth } from '@/lib/auth';
import { monthShort, t } from '@/lib/i18n';
import { autoSlipsAvailable, loadAuto, saveAuto, type AutoSlips } from '@/lib/autoslips';
import { ICON3D } from '@/lib/icons3d';
import { PRIVACY_EMAIL } from '@/lib/privacy';
import { useSetup } from '@/lib/setup/draft';
import { startFresh } from '@/lib/startFresh';
import { supabase } from '@/lib/supabase';
import { colors, fonts, inkA, themed } from '@/theme';

export default function Privacy() {
  const insets = useSafeAreaInsets();
  const { session, profile, refreshProfile } = useAuth();
  const ai = useAiConsent(() => router.push('/privacy-policy'));
  const setup = useSetup();
  const [count, setCount] = useState<number | null>(null);
  const [auto, setAuto] = useState<AutoSlips | null>(null);
  const [confirm, setConfirm] = useState<null | 'spending' | 'fresh' | 'account'>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const uid = session?.user.id;
  const on = aiAllowed(profile);
  const paying = profile ? profile.plan !== 'free' : false;
  const dm = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getDate()} ${monthShort(d.getMonth())}`;
  };
  const planLine =
    profile?.plan === 'trial'
      ? t('HeyKip Plus · your free trial still ends {date}', { date: dm(profile.trial_ends_at) })
      : paying
        ? t('HeyKip Plus · stays on')
        : t('Your plan (Free)');

  const loadCount = useCallback(async () => {
    if (!uid) return;
    const { count: n } = await supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('user_id', uid);
    setCount(n ?? 0);
  }, [uid]);
  useFocusEffect(
    useCallback(() => {
      loadCount();
      if (autoSlipsAvailable) loadAuto().then(setAuto);
    }, [loadCount]),
  );

  async function stopFinding() {
    if (!auto) return;
    const next = { ...auto, on: false, dismissed: true };
    await saveAuto(next);
    setAuto(next);
    flash(t('Kip stopped looking in your albums.'));
  }

  function flash(s: string) {
    setToast(s);
    setTimeout(() => setToast(null), 2600);
  }

  async function toggleAi(next: boolean) {
    if (!uid) return;
    if (next) {
      // Turning on: the first time this asks with the full sheet; after that it just switches back on.
      if (!profile?.ai_consent_at) return void (await ai.ensure());
      await supabase.from('profiles').update({ ai_off: false }).eq('id', uid);
    } else {
      await supabase.from('profiles').update({ ai_off: true }).eq('id', uid);
      flash(t('Kip’s reading is off — nothing is sent to the AI.'));
    }
    Haptics.selectionAsync().catch(() => {});
    refreshProfile();
  }

  /** Usage counts: off also deletes what was counted (the database does it). */
  async function toggleCounts(next: boolean) {
    if (!uid) return;
    await supabase.from('profiles').update({ usage_counts: next }).eq('id', uid);
    Haptics.selectionAsync().catch(() => {});
    if (!next) flash(t('Counting is off — what was counted is deleted.'));
    refreshProfile();
  }

  async function deleteSpending() {
    if (!uid) return;
    setBusy(true);
    const { error } = await supabase.from('transactions').delete().eq('user_id', uid);
    setBusy(false);
    setConfirm(null);
    if (error) return flash(t('Couldn’t delete: {msg}', { msg: error.message }));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCount(0);
    flash(t('All spending and slips are deleted.'));
  }

  async function doStartFresh() {
    if (!uid) return;
    setBusy(true);
    const err = await startFresh(uid);
    if (err) {
      setBusy(false);
      setConfirm(null);
      return flash(t('Couldn’t start fresh — check your internet and try again.'));
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setup.reset();
    await refreshProfile(); // onboarded is now false, so HeyKip opens setup
  }

  async function deleteAccount() {
    setBusy(true);
    const { error } = await supabase.functions.invoke('delete-account', { body: {} });
    if (error) {
      setBusy(false);
      setConfirm(null);
      return flash(t('Couldn’t delete your account — check your internet and try again.'));
    }
    await supabase.auth.signOut({ scope: 'local' });
  }

  return (
    <View style={{ flex: 1 }}>
      <GlowBackground />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 14 }}>
        <ScreenHeader title={t('Privacy & data')} />

        <RiseIn>
          <Glass radius={24} innerStyle={styles.hero}>
            <Image source={ICON3D.shield} style={{ width: 44, height: 44 }} contentFit="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t('Your money stays yours')}</Text>
              <Text style={styles.body}>{t('Only your account can see it. Encrypted on the way. Never sold.')}</Text>
            </View>
          </Glass>
        </RiseIn>

        <Text style={styles.cap}>{t('Kip’s AI')}</Text>
        <Glass radius={24} innerStyle={styles.group}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{t('Let Kip read for me')}</Text>
              <Text style={styles.small}>{t('Talk to Kip, slips and finding slips. Sent to Anthropic, deleted in 30 days.')}</Text>
            </View>
            <Switch
              value={on}
              onValueChange={toggleAi}
              trackColor={{ true: colors.ink, false: inkA(0.15) }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF', activeTrackColor: colors.ink } as object)}
              accessibilityLabel={t('Let Kip read for me')}
            />
          </View>
          {auto?.on && (
            <View style={[styles.row, styles.line]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{t('Kip finds slips')}</Text>
                <Text style={styles.small}>{t('Looks only in: {albums}', { albums: auto.albums.map((a) => a.title).join(', ') })}</Text>
              </View>
              <Switch
                value
                onValueChange={(v) => {
                  if (!v) stopFinding();
                }}
                trackColor={{ true: colors.ink, false: inkA(0.15) }}
                thumbColor="#FFFFFF"
                {...({ activeThumbColor: '#FFFFFF', activeTrackColor: colors.ink } as object)}
                accessibilityLabel={t('Kip finds slips')}
              />
            </View>
          )}
        </Glass>

        <Text style={styles.cap}>{t('Making HeyKip better')}</Text>
        <Glass radius={24} innerStyle={styles.group}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{t('Count how I use HeyKip')}</Text>
              <Text style={styles.small}>{t('Daily counts only, like “logged 3 times today”. Never what you write, say or spend. Kept 90 days.')}</Text>
            </View>
            <Switch
              value={profile?.usage_counts !== false}
              onValueChange={toggleCounts}
              trackColor={{ true: colors.ink, false: inkA(0.15) }}
              thumbColor="#FFFFFF"
              {...({ activeThumbColor: '#FFFFFF', activeTrackColor: colors.ink } as object)}
              accessibilityLabel={t('Count how I use HeyKip')}
            />
          </View>
        </Glass>

        <Text style={styles.cap}>{t('Your data')}</Text>
        <Glass radius={24} innerStyle={styles.group}>
          <Row title={t('Everything Kip saved')} sub={t('See every entry · swipe to delete one')} value={count === null ? '' : String(count)} onPress={() => router.push('/history')} />
          <Row title={t('Privacy policy')} sub={t('The full version, in plain words')} line onPress={() => router.push('/privacy-policy')} />
          <Row title={t('Questions')} sub={PRIVACY_EMAIL} line onPress={() => Linking.openURL(`mailto:${PRIVACY_EMAIL}?subject=HeyKip%20privacy`)} />
        </Glass>

        <Glass radius={24} innerStyle={styles.group}>
          <Row title={t('Delete all spending & slips')} sub={t('Keeps your account, goals and plan')} danger onPress={() => setConfirm('spending')} />
          <Row title={t('Start fresh')} sub={t('Clear everything and make a new plan · keeps your login and Plus')} danger line onPress={() => setConfirm('fresh')} />
          <Row
            title={t('Delete account')}
            sub={paying ? t('Everything, for good · cancel Plus in the App Store first') : t('Everything, for good')}
            danger
            line
            onPress={() => setConfirm('account')}
          />
        </Glass>
      </ScrollView>

      {confirm === 'fresh' && (
        <Sheet open onClose={() => setConfirm(null)} title={t('Start fresh?')} sub={t('Everything you made in HeyKip is cleared, then you set up a new plan. This can’t be undone.')}>
          <Glass radius={22} innerStyle={styles.list}>
            <Text style={styles.listHead}>{t('Cleared')}</Text>
            {[t('Spending, slips and money in'), t('Goals, photos and your promise'), t('Bills and your monthly plan'), t('Safety net and what Kip learned')].map((x) => (
              <Text key={x} style={styles.listItem}>
                <Text style={{ color: colors.orangeText }}>– </Text>
                {x}
              </Text>
            ))}
            <View style={styles.listGap} />
            <Text style={styles.listHead}>{t('Kept')}</Text>
            {[t('Your login ({email})', { email: session?.user.email ?? '' }), planLine, t('Your privacy choices')].map((x) => (
              <Text key={x} style={styles.listItem}>
                <Text style={{ color: colors.ink }}>✓ </Text>
                {x}
              </Text>
            ))}
          </Glass>
          <HoldButton label={busy ? t('Clearing…') : t('Hold to start fresh')} disabled={busy} onDone={doStartFresh} />
          <Squish onPress={() => setConfirm(null)} accessibilityRole="button">
            <Glass radius={999} innerStyle={{ height: 52, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={styles.rowTitle}>{t('Keep everything')}</Text>
            </Glass>
          </Squish>
        </Sheet>
      )}
      {(confirm === 'spending' || confirm === 'account') && (
        <Sheet
          open
          onClose={() => setConfirm(null)}
          title={confirm === 'spending' ? t('Delete all spending & slips?') : t('Delete your account?')}
          sub={
            confirm === 'spending'
              ? t('Every entry you saved — typed, from slips or from Kip — is deleted for good. Your account, goals and plan stay. This can’t be undone.')
              : paying
                ? t('Your goals, spending, photos and promise are deleted for good. Deleting doesn’t cancel Plus: cancel it first in Settings → your name → Subscriptions, or Apple keeps charging. Want to keep using HeyKip? Start fresh instead.')
                : t('Your goals, spending, photos and promise are deleted for good. This can’t be undone.')
          }>
          <View style={{ alignItems: 'center', marginVertical: 4 }}>
            <Kip mood="careful" size={90} />
          </View>
          <SaveButton label={busy ? t('Deleting…') : t('Delete everything')} danger disabled={busy} onPress={confirm === 'spending' ? deleteSpending : deleteAccount} />
          <Squish onPress={() => setConfirm(null)} accessibilityRole="button">
            <Glass radius={999} innerStyle={{ height: 52, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={styles.rowTitle}>{confirm === 'spending' ? t('Keep them') : t('Keep my account')}</Text>
            </Glass>
          </Squish>
        </Sheet>
      )}
      {ai.sheet}
      {toast && (
        <View style={[styles.toast, { bottom: insets.bottom + 24 }]} pointerEvents="none">
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

function Row({ title, sub, value, line, danger, onPress }: { title: string; sub: string; value?: string; line?: boolean; danger?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, line && styles.line, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={title}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, danger && { color: colors.orangeText }]}>{title}</Text>
        <Text style={styles.small}>{sub}</Text>
      </View>
      {value ? <Text style={styles.val}>{value}</Text> : null}
      {!danger && <CaretRight size={14} color={colors.faint} weight="bold" />}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    hero: { padding: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
    title: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    body: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.ink },
    cap: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted, marginLeft: 4, marginBottom: -6 },
    group: { paddingHorizontal: 16, paddingVertical: 2 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    line: { borderTopWidth: 1, borderTopColor: inkA(0.06) },
    rowTitle: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
    small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted, marginTop: 1 },
    val: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
    list: { paddingHorizontal: 16, paddingVertical: 14, gap: 6 },
    listHead: { fontFamily: fonts.medium, fontSize: 13, color: colors.muted },
    listItem: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink },
    listGap: { height: 6 },
    toast: { position: 'absolute', alignSelf: 'center', backgroundColor: colors.ink, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, maxWidth: '90%' },
    toastText: { fontFamily: fonts.regular, fontSize: 13, color: colors.paper, textAlign: 'center' },
  }),
);
