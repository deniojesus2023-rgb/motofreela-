import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

/**
 * Tela "Algo deu errado" para o ErrorBoundary do expo-router: em vez de a tela apagar,
 * mostra o motivo (para enviar ao suporte) e um botão para recarregar.
 * Usa estilos fixos porque aparece fora dos provedores de tema.
 */
export function AppErrorScreen({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const reload = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
    else void retry();
  };
  return (
    <View style={styles.wrap}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>!</Text>
        </View>
        <Text style={styles.title}>Algo deu errado nesta tela</Text>
        <Text style={styles.text}>
          Toque em Recarregar. Se continuar, mande uma foto desta tela para o suporte.
        </Text>
        <Pressable accessibilityRole="button" onPress={reload} style={styles.button}>
          <Text style={styles.buttonText}>Recarregar</Text>
        </Pressable>
        <Text style={styles.detail} selectable>
          {error?.message ?? String(error)}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#F7F7F5' },
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 14 },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#CBFA38',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 28, fontWeight: '800', color: '#131713' },
  title: { fontSize: 22, fontWeight: '700', color: '#131713', textAlign: 'center' },
  text: { fontSize: 15, color: '#474B47', textAlign: 'center' },
  button: {
    backgroundColor: '#131713',
    borderRadius: 16,
    paddingHorizontal: 28,
    paddingVertical: 14,
    marginTop: 4,
  },
  buttonText: { color: '#CBFA38', fontSize: 16, fontWeight: '700' },
  detail: { fontSize: 12, color: '#747974', textAlign: 'center', marginTop: 12 },
});
