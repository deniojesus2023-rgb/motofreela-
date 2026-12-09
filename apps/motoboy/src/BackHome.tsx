import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Icon, useTheme } from '@motofreela/ui/native';

/** Sem barra de abas: as telas do menu voltam ao Início por este botão. */
export function BackHome() {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Voltar ao início"
      hitSlop={8}
      onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: colors.fill, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Icon name="ChevronLeft" size={22} strokeWidth={2} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 6,
  },
});
