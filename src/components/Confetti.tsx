// Brand-colour confetti falling once (setup's "Yay!" and Plus's "All set"). Skip it when the phone asks for less motion.
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';

import { colors } from '@/theme';

const CONFETTI = [colors.lime, colors.orange, colors.sky, colors.lavender, colors.pink, colors.sage];

/** Brand-colour confetti falling once behind Kip. */
export function Confetti({ count = 22, drop = 260 }: { count?: number; drop?: number } = {}) {
  const { width } = useWindowDimensions();
  const pieces = useRef(
    Array.from({ length: count }, (_, i) => ({
      x: (i * 97) % width,
      delay: (i % 7) * 90,
      color: CONFETTI[i % CONFETTI.length],
      round: i % 3 === 0,
      turn: (i % 2 ? 1 : -1) * (180 + (i % 5) * 60),
      fall: new Animated.Value(0),
    })),
  ).current;

  useEffect(() => {
    Animated.stagger(
      30,
      pieces.map((p) => Animated.timing(p.fall, { toValue: 1, duration: 1800 + p.delay * 4, delay: p.delay, easing: Easing.out(Easing.quad), useNativeDriver: true })),
    ).start();
  }, [pieces]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: p.x,
            top: -20,
            width: p.round ? 8 : 10,
            height: p.round ? 8 : 18,
            borderRadius: p.round ? 4 : 3,
            backgroundColor: p.color,
            opacity: p.fall.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0.9] }),
            transform: [
              { translateY: p.fall.interpolate({ inputRange: [0, 1], outputRange: [0, drop + (i % 4) * 60] }) },
              { rotate: p.fall.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.turn}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}
