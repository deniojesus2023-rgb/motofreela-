import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { fontFamily, palette } from '@motofreela/ui';
import { Logo, Text } from '@motofreela/ui/native';
import hero from '../../assets/images/entregador-boas-vindas.jpg';

const INK = '#3B463C';
const SUB = '#687269';
const HERO_RATIO = 946 / 1000;

/** Boas-vindas do Parceiro: ilustração do entregador, título com "Pix" sublinhado e uma ação. */
export default function BoasVindasParceiro() {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, 560);
  // Altura calculada em JS (sem aspectRatio); ~47% da tela, cortada pelo topo da imagem.
  const heroH = Math.round(Math.min(w * HERO_RATIO, height * 0.47));
  const go = (modo: 'cadastro' | 'entrar') =>
    router.push({ pathname: '/(auth)/telefone', params: { modo } });
  return (
    <SafeAreaView edges={['top', 'bottom']} style={s.root}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={s.content} bounces={false}>
        <View style={s.top}>
          <Logo size={22} symbol={false} />
          <View style={s.badge}>
            <Text style={s.badgeText}>Entregador</Text>
          </View>
        </View>
        <View style={[s.heroBox, { height: heroH }]}>
          <Image
            source={hero}
            resizeMode="cover"
            style={{ width: w, height: Math.round(w * HERO_RATIO) }}
            accessibilityIgnoresInvertColors
            accessibilityLabel="Entregador de moto sorrindo numa rua ao pôr do sol"
          />
          {heroH < Math.round(w * HERO_RATIO) - 4 ? (
            // Tela baixa: a imagem é cortada embaixo, então refazemos o esmaecer branco.
            <Svg width="100%" height={96} style={s.fade} pointerEvents="none">
              <Defs>
                <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                  <Stop offset="1" stopColor="#FFFFFF" stopOpacity="1" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="96" fill="url(#fade)" />
            </Svg>
          ) : null}
        </View>
        <View style={s.body}>
          <Text style={s.title} accessibilityRole="header">
            Trabalhe quando quiser. Receba no <Text style={[s.title, s.pix]}>Pix</Text>.
          </Text>
          <Text style={s.text}>
            Cadastro gratuito. Você define preço e horário. Entregas avulsas, turnos e pedidos dos
            restaurantes do MotoFreela Food.
          </Text>
        </View>
        <View style={s.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quero ser entregador"
            onPress={() => go('cadastro')}
            style={({ pressed }) => [s.primary, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={s.primaryText}>Quero ser entregador</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Já tenho cadastro"
            onPress={() => go('entrar')}
            style={s.secondary}
          >
            <Text style={s.secondaryText}>Já tenho cadastro</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, paddingTop: 12, paddingBottom: 20 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    zIndex: 1,
  },
  badge: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 99,
    backgroundColor: palette.lime,
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fontFamily.bodySemibold, fontSize: 13, color: INK },
  heroBox: { width: '100%', maxWidth: 560, alignSelf: 'center', overflow: 'hidden', marginTop: 8 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  body: { paddingHorizontal: 24, marginTop: -8, gap: 10 },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -1.2,
    color: INK,
  },
  pix: {
    textDecorationLine: 'underline',
    textDecorationColor: palette.lime,
    textDecorationStyle: 'solid',
  },
  text: { fontSize: 15, lineHeight: 22, color: SUB },
  actions: { paddingHorizontal: 20, marginTop: 'auto', paddingTop: 24, gap: 6 },
  primary: {
    height: 60,
    borderRadius: 18,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontFamily: fontFamily.display, fontSize: 17, fontWeight: '700', color: INK },
  secondary: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: INK },
});
