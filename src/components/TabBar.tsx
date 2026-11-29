import type { BottomTabBarProps } from 'expo-router/js-tabs';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { ChartPieSlice, House, Target, UserCircle } from 'phosphor-react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Kip } from '@/components/Kip';
import { useAuth } from '@/lib/auth';
import { Glass } from '@/components/glow/Glass';
import { t } from '@/lib/i18n';
import { tourSpot, type TourSpot } from '@/lib/tour';
import { colors, scheme, themed } from '@/theme';

// Floating 5-spot bar (approved mockup): Home · Your saving plan · Kip (centre, opens Talk) · Your goals · You.
// The full calendar opens from Home (next to the week).
// Two on each side keeps Kip in the middle. "You" is the person's photo: Profile and settings.
type TabName = 'index' | 'plan' | 'goals' | 'profile';

export function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const current = state.routes[state.index]?.name;

  const go = (name: TabName) => {
    Haptics.selectionAsync();
    const route = state.routes.find((r) => r.name === name);
    if (route) navigateToTab(route.key);
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.bar}>
        <Glass radius={999} style={StyleSheet.absoluteFill} innerStyle={{ flex: 1 }} />
        <TabIcon label={t('Home')} active={current === 'index'} onPress={() => go('index')}>
          <House size={22} weight={current === 'index' ? 'fill' : 'regular'} color={current === 'index' ? colors.paper : colors.ink} />
        </TabIcon>
        <TabIcon spot="plan" label={t('Your saving plan')} active={current === 'plan'} onPress={() => go('plan')}>
          <ChartPieSlice size={22} weight={current === 'plan' ? 'fill' : 'regular'} color={current === 'plan' ? colors.paper : colors.ink} />
        </TabIcon>

        <Pressable
          ref={tourSpot('kip')}
          accessibilityRole="button"
          accessibilityLabel={t('Tell Kip')}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            router.push('/talk');
          }}
          style={styles.kip}>
          <KipLens />
          <Kip size={66} />
        </Pressable>

        <TabIcon spot="goals" label={t('Your goals')} active={current === 'goals'} onPress={() => go('goals')}>
          <Target size={22} weight={current === 'goals' ? 'fill' : 'regular'} color={current === 'goals' ? colors.paper : colors.ink} />
        </TabIcon>
        {/* You: the photo itself, with a black ring when it's the open tab */}
        <TabIcon spot="you" label={t('Profile')} active={false} onPress={() => go('profile')} selected={current === 'profile'}>
          <View style={[styles.face, current === 'profile' && styles.faceOn]}>
            {profile?.avatar_url ? <Image source={{ uri: profile.avatar_url }} style={{ width: 30, height: 30 }} /> : <UserCircle size={30} color={colors.ink} weight="light" />}
          </View>
        </TabIcon>
      </View>
    </View>
  );
}

/**
 * The clear glass Kip sits in (28 Nov, ก้อย's reference): on iOS 26+ Apple's own Liquid Glass ("clear" — it bends
 * what's behind it); elsewhere a drawn lens: see-through, a bright rim, light on top and a little shade below.
 */
let liquid: boolean | undefined;
function KipLens() {
  if (liquid === undefined) {
    try {
      liquid = Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
    } catch {
      liquid = false;
    }
  }
  if (liquid) return <GlassView glassEffectStyle="clear" isInteractive style={[StyleSheet.absoluteFill, styles.round]} />;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.round, styles.lens, scheme() === 'dark' && styles.lensDark]} />;
}

function TabIcon({ spot, label, active, selected, onPress, children }: { spot?: TourSpot; label: string; active: boolean; selected?: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      ref={spot ? tourSpot(spot) : undefined}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: selected ?? active }}
      onPress={onPress}
      hitSlop={8}
      style={[styles.icon, active && { backgroundColor: colors.ink }]}>
      {children}
    </Pressable>
  );
}

const styles = themed(() =>
  StyleSheet.create({
    wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
    bar: {
      width: 344,
      height: 72,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
    },
    icon: { width: 52, height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
    face: { width: 32, height: 32, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.paper },
    faceOn: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.ink },
    kip: { top: -22, width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
    round: { borderRadius: 40 },
    lens: {
      backgroundColor: 'rgba(255,255,255,0.05)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.95)',
      boxShadow:
        '0 0 0 0.5px rgba(60,50,40,0.18), 0 8px 18px rgba(40,30,20,0.10), inset 0 1.5px 1px rgba(255,255,255,0.95), inset 0 -8px 12px rgba(255,255,255,0.35), inset 0 6px 14px rgba(120,100,80,0.06)',
      ...(Platform.OS === 'web' ? ({ backdropFilter: 'saturate(1.4) brightness(1.03)' } as object) : {}),
    },
    lensDark: {
      backgroundColor: 'rgba(255,255,255,0.06)',
      borderColor: 'rgba(255,255,255,0.32)',
      boxShadow: '0 10px 24px rgba(0,0,0,0.35), inset 0 2px 3px rgba(255,255,255,0.25), inset 0 -10px 16px rgba(0,0,0,0.25)',
    },
  }),
);
