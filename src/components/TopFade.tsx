// Under the clock: as a page scrolls up, it fades out into the background, so titles and cards never sit on top of the
// time and battery (ก้อย 1–2 Dec). Put it right after a screen's ScrollView.
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '@/theme';

export function TopFade() {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[styles.box, { height: insets.top + 20 }]}>
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none" preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs>
          <LinearGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.bg} stopOpacity={0.94} />
            <Stop offset="0.6" stopColor={colors.bg} stopOpacity={0.7} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="10" height="10" fill="url(#topFade)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({ box: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' } });
