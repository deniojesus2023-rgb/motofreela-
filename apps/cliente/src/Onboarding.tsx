import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { fontFamily } from '@motofreela/ui';
import { Logo, Text } from '@motofreela/ui/native';
import hero from '../assets/images/onboarding-hero.png';
import { visual } from './visual';

/** Boas-vindas do cliente: ilustração no topo, título forte e uma ação principal. */
export function Onboarding({
  onCreate,
  onEnter,
  onPartner,
}: {
  onCreate: () => void;
  onEnter: () => void;
  onPartner: () => void;
}) {
  const { width, height } = useWindowDimensions();
  // Altura calculada (não depende de aspectRatio do navegador), limitada para os botões sempre caberem.
  const heroH = Math.round(Math.min(width * (1063 / 1480), height * 0.42));
  return (
    <SafeAreaView edges={['top', 'bottom']} style={s.root}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.content} bounces={false}>
        <Image
          source={hero}
          resizeMode="contain"
          style={[s.hero, { height: heroH }]}
          accessibilityIgnoresInvertColors
          accessibilityLabel="Motoboy entregando um pedido na porta de casa"
        />
        <View style={s.body}>
          <Logo size={20} symbol={false} />
          <Text style={s.title} accessibilityRole="header">
            Entregas, comida e motoboys quando você precisar.
          </Text>
          <Text style={s.text}>Objetos, compras e turnos, com rastreio ao vivo.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Criar conta"
            onPress={onCreate}
            style={({ pressed }) => [s.primary, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={s.primaryText}>Criar conta</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Já tenho conta"
            onPress={onEnter}
            style={s.secondary}
          >
            <Text style={s.secondaryText}>Já tenho conta</Text>
          </Pressable>
          <Text style={s.foot}>
            É motoboy?{' '}
            <Text
              style={s.footLink}
              accessibilityRole="link"
              accessibilityLabel="Baixe o app Entregador"
              onPress={onPartner}
            >
              Baixe o app Entregador
            </Text>
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F7F7F5' },
  content: { flexGrow: 1 },
  hero: { width: '100%', flexGrow: 0, flexShrink: 0 },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 12 },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 34,
    lineHeight: 37,
    fontWeight: '700',
    letterSpacing: -1.4,
    color: visual.ink,
  },
  text: { fontSize: 15, lineHeight: 20, color: visual.sub },
  primary: {
    height: 56,
    borderRadius: 18,
    backgroundColor: visual.lime,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  primaryText: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    fontWeight: '700',
    color: visual.ink,
  },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
  foot: { textAlign: 'center', fontSize: 14, color: visual.sub },
  footLink: {
    fontFamily: fontFamily.bodySemibold,
    color: visual.ink,
    textDecorationLine: 'underline',
  },
});
