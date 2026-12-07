import { Image, Pressable, StyleSheet, View } from 'react-native';
import { palette } from '../tokens';
import { Icon } from './Icon';
import { Text } from './Text';

export const initialsOf = (name?: string | null) =>
  (name ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || '•';

/** Foto de perfil (ou iniciais em grafite com verde-limão). Com `onPress`, mostra o botão de câmera. */
export function Avatar({
  url,
  name,
  size = 60,
  radius,
  onPress,
  busy,
  ringColor = '#FFFFFF',
  tone = 'dark',
}: {
  url?: string | null;
  name?: string | null;
  size?: number;
  radius?: number;
  onPress?: () => void;
  busy?: boolean;
  /** Cor da borda do selo da câmera (use a cor do fundo da tela). */
  ringColor?: string;
  /** `soft`: iniciais grafite sobre verde-limão suave. `ring`: cinza claro com anel limão (Parceiro). */
  tone?: 'dark' | 'soft' | 'ring';
}) {
  const r = radius ?? Math.round(size * 0.33);
  const body = (
    <View
      style={[
        styles.box,
        { width: size, height: size, borderRadius: r },
        tone === 'soft' && !url && { backgroundColor: '#F1FCCB' },
        tone === 'ring' && {
          backgroundColor: '#F5F7F3',
          borderWidth: 2,
          borderColor: palette.lime,
        },
      ]}
    >
      {url ? (
        <Image
          source={{ uri: url }}
          style={{ width: size, height: size, borderRadius: r }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text
          variant={size >= 80 ? 'title1' : 'title3'}
          color={tone === 'dark' ? palette.lime : '#3B463C'}
          style={{ fontSize: Math.round(size * 0.34) }}
        >
          {initialsOf(name)}
        </Text>
      )}
      {busy ? <View style={[StyleSheet.absoluteFill, styles.dim, { borderRadius: r }]} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={url ? 'Trocar foto do perfil' : 'Adicionar foto do perfil'}
      onPress={onPress}
      disabled={busy}
      style={styles.wrap}
    >
      {body}
      <View style={[styles.badge, { borderColor: ringColor }]}>
        <Icon name="Camera" size={14} color={palette.graphite} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'relative' },
  box: {
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dim: { backgroundColor: 'rgba(0,0,0,0.45)' },
  badge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: palette.lime,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
