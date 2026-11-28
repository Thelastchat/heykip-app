// A slip, big: tap the little picture beside it while choosing categories and it fills the screen, so the name,
// note and amount on the slip itself can be read (ก้อย, 28 Nov). Pinch to zoom on the phone; tap ✕ or the dark
// space to close. The picture stays on the phone — nothing is sent anywhere to show it.
import { Image } from 'expo-image';
import { X } from 'phosphor-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/lib/i18n';
import { fonts } from '@/theme';

export function SlipViewer({ uri, title, detail, onClose }: { uri: string | null; title?: string; detail?: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('Close')} />
        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {!!title && (
              <Text style={styles.title} numberOfLines={1}>
                {title}
              </Text>
            )}
            {!!detail && <Text style={styles.detail}>{detail}</Text>}
          </View>
          <Pressable onPress={onClose} style={styles.close} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Close')}>
            <X size={20} color="#fff" weight="bold" />
          </Pressable>
        </View>
        {uri && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingBottom: insets.bottom + 24 }}
            maximumZoomScale={4}
            minimumZoomScale={1}
            centerContent
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}>
            <Image source={{ uri }} style={styles.img} contentFit="contain" accessibilityLabel={t('The slip')} />
          </ScrollView>
        )}
        <Text style={[styles.hint, { bottom: insets.bottom + 12 }]} pointerEvents="none">
          {t('Pinch to zoom')}
        </Text>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(10,10,12,0.98)' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 8 },
  title: { fontFamily: fonts.medium, fontSize: 17, color: '#fff' },
  detail: { fontFamily: fonts.regular, fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 2, fontVariant: ['tabular-nums'] },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  img: { width: '100%', aspectRatio: 0.56, alignSelf: 'center' },
  hint: { position: 'absolute', alignSelf: 'center', fontFamily: fonts.regular, fontSize: 12, color: 'rgba(255,255,255,0.55)' },
});
