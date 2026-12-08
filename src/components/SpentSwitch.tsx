// Spent / Got paid — a black knob slides between them (the + screen, and a slip read the wrong way round).
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Glass } from '@/components/glow/Glass';
import { t } from '@/lib/i18n';
import { colors, fonts, themed } from '@/theme';

type Kind = 'spend' | 'income';

export function SpentSwitch({ kind, onChange }: { kind: Kind; onChange: (k: Kind) => void }) {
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

const styles = themed(() =>
  StyleSheet.create({
    seg: { flexDirection: 'row', height: 48, padding: 4 },
    segKnob: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: 999, backgroundColor: colors.ink },
    segBtn: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
    segText: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
  }),
);
