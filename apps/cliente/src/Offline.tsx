import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { fontFamily } from '@motofreela/ui';
import { Icon, Text } from '@motofreela/ui/native';
import { visual } from './visual';

/** No navegador, acompanha online/offline. No app nativo, considera sempre online. */
export function useOnline() {
  const [online, setOnline] = useState(
    Platform.OS !== 'web' || typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** Aviso amarelo do topo quando a conexão cai. */
export function OfflineBanner() {
  return (
    <View style={s.banner} accessibilityRole="alert">
      <Icon name="WifiOff" size={18} color="#9A5B00" />
      <Text style={s.bannerText}>Sem conexão com a internet</Text>
    </View>
  );
}

/** Ação de tentar de novo e a explicação do que continua funcionando. */
export function OfflineRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={s.retryWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tentar de novo"
        onPress={onRetry}
        style={s.retry}
      >
        <Icon name="RotateCw" size={18} color={visual.ink} />
        <Text style={s.retryText}>Tentar de novo</Text>
      </Pressable>
      <Text style={s.note}>
        Pedidos em andamento continuam com o motoboy. Atualizamos assim que a conexão voltar.
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF1C7',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bannerText: { fontFamily: fontFamily.bodySemibold, fontSize: 14.5, color: '#9A5B00' },
  retryWrap: { gap: 12 },
  retry: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: visual.fill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  retryText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
  note: { fontSize: 13.5, lineHeight: 19, color: visual.sub, textAlign: 'center' },
});
