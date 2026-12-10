import { useEffect, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { MotoFreelaClient } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import { Text } from '@motofreela/ui/native';
import { foodPhoto } from './food';
import { allCategoriesArt, categoryArt } from './foodArt';
import { images, visual } from './visual';
import mulher from '../assets/images/rewards-mulher.png';
import dupla from '../assets/images/indique-dupla.png';
import degraus from '../assets/images/missoes-degraus.png';

/** Ações que um banner pode disparar (as mesmas aceitas pelo banco). */
export type BannerAction =
  | 'enviar'
  | 'retirar'
  | 'agendar'
  | 'documentos'
  | 'compras'
  | 'turno'
  | 'food'
  | 'restaurante'
  | 'rewards'
  | 'indique'
  | 'missoes';

export interface HomeBanner {
  id: string;
  section: 'envios' | 'food';
  title: string;
  body: string | null;
  cta: string;
  action: BannerAction;
  action_value: string | null;
  image: string | null;
  bg: keyof typeof BANNER_BG;
  city_id: string | null;
}

/** Fundos claros dos cards (mesma paleta do painel). */
export const BANNER_BG = {
  cinza: '#F5F7F3',
  branco: '#FFFFFF',
  pessego: '#FFF1E6',
  ceu: '#EAF3FB',
  lavanda: '#F1EEFB',
  areia: '#FBF6E9',
} as const;

/** Ilustração padrão de cada ação, usada enquanto o banner não tem imagem própria. */
function fallbackArt(b: HomeBanner): ImageSourcePropType {
  switch (b.action) {
    case 'retirar':
      return images.buscar;
    case 'compras':
      return images.sacola;
    case 'agendar':
      return images.trabalho;
    case 'turno':
      return images.motoboy;
    case 'food':
      return (b.action_value && categoryArt(b.action_value)) || allCategoriesArt;
    case 'restaurante':
      return images.hamburguer;
    case 'rewards':
      return mulher;
    case 'indique':
      return dupla;
    case 'missoes':
      return degraus;
    default:
      return images.enviar;
  }
}

/** Banners no ar do Início, já separados por carrossel. */
export function useHomeBanners(client: MotoFreelaClient, cityId: string | null | undefined) {
  const [list, setList] = useState<HomeBanner[]>([]);
  useEffect(() => {
    let alive = true;
    void client
      .from('home_banners')
      .select('id, section, title, body, cta, action, action_value, image, bg, city_id')
      .order('sort')
      .then(({ data, error }) => {
        if (!alive || error) return;
        setList(
          ((data ?? []) as unknown as HomeBanner[]).filter(
            (b) => !b.city_id || b.city_id === cityId,
          ),
        );
      });
    return () => {
      alive = false;
    };
  }, [client, cityId]);
  return {
    envios: list.filter((b) => b.section === 'envios'),
    food: list.filter((b) => b.section === 'food'),
  };
}

const GAP = 12;
/** Quanto do próximo card fica à mostra, para indicar que dá para arrastar. */
const PEEK = 36;

/** Carrossel de banners: card claro, texto à esquerda e ilustração à direita, lado a lado. */
export function BannerCarousel({
  title,
  testID,
  banners,
  onPress,
  maxCardWidth,
  bleed = 0,
}: {
  /** Título acima do carrossel (o Food não usa). */
  title?: string;
  testID: string;
  banners: HomeBanner[];
  onPress: (b: HomeBanner) => void;
  /** Largura máxima do card (o Food usa ~300, mostrando um pedaço do próximo). */
  maxCardWidth?: number;
  /** Margem lateral da tela: a rolagem vai até a borda e o primeiro card fica alinhado. */
  bleed?: number;
}) {
  const [w, setW] = useState(0);
  const [index, setIndex] = useState(0);
  if (!banners.length) return null;
  const single = banners.length === 1;
  const cardW = Math.min(single ? w : Math.max(0, w - PEEK), maxCardWidth ?? Infinity);
  const food = maxCardWidth != null;
  const compact = cardW > 0 && cardW < 280;
  const artW = Math.round(Math.min(food ? 104 : 132, cardW * (compact ? 0.3 : 0.36)));

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (cardW + GAP));
    if (i !== index) setIndex(Math.max(0, Math.min(banners.length - 1, i)));
  };

  return (
    <View style={s.wrap} testID={testID} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {title ? (
        <Text style={s.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {w ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + GAP}
          decelerationRate="fast"
          disableIntervalMomentum
          onScroll={onScroll}
          scrollEventThrottle={32}
          style={[
            s.scroller,
            bleed ? { marginHorizontal: -bleed } : null,
            bleed && Platform.OS === 'web' ? ({ scrollPaddingInline: bleed } as object) : null,
          ]}
          contentContainerStyle={[s.row, bleed ? { paddingHorizontal: bleed } : null]}
        >
          {banners.map((b) => {
            const photo = foodPhoto(b.image);
            return (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                accessibilityLabel={`${b.title}. ${b.cta}`}
                onPress={() => onPress(b)}
                style={[
                  s.card,
                  food && s.cardFood,
                  { width: cardW, backgroundColor: BANNER_BG[b.bg] ?? BANNER_BG.cinza },
                ]}
              >
                <View style={s.text}>
                  <Text
                    style={[s.title, compact && s.titleSmall]}
                    color={visual.ink}
                    numberOfLines={2}
                  >
                    {b.title}
                  </Text>
                  {b.body ? (
                    <Text
                      style={[s.body, compact && s.bodySmall]}
                      color={visual.sub}
                      numberOfLines={food ? 2 : 3}
                    >
                      {b.body}
                    </Text>
                  ) : null}
                  <View style={s.cta}>
                    <Text style={s.ctaText} color={visual.ink} numberOfLines={1}>
                      {b.cta}
                    </Text>
                  </View>
                </View>
                <Image
                  source={photo ? { uri: photo } : fallbackArt(b)}
                  resizeMode="contain"
                  style={{ width: artW, height: artW }}
                  accessibilityIgnoresInvertColors
                />
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {!single ? (
        <View style={s.dots} accessibilityElementsHidden importantForAccessibility="no">
          {banners.map((b, i) => (
            <View key={b.id} style={[s.dot, i === index && s.dotOn]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12, marginTop: 8 },
  sectionTitle: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.36,
    color: visual.ink,
  },
  // A rolagem vai até a borda da tela; o conteúdo continua alinhado com o resto do Início.
  scroller: Platform.OS === 'web' ? ({ scrollSnapType: 'x mandatory' } as object) : {},
  row: { gap: GAP },
  card: {
    minHeight: 148,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: visual.line,
    paddingVertical: 16,
    paddingLeft: 18,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...(Platform.OS === 'web' ? ({ scrollSnapAlign: 'start' } as object) : {}),
  },
  cardFood: { minHeight: 140, borderRadius: 20, paddingVertical: 14 },
  text: { flex: 1, minWidth: 0, gap: 6, justifyContent: 'center' },
  title: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  titleSmall: { fontSize: 15, lineHeight: 19 },
  body: { fontSize: 13, lineHeight: 18 },
  bodySmall: { fontSize: 12, lineHeight: 16 },
  cta: {
    alignSelf: 'flex-start',
    marginTop: 4,
    backgroundColor: visual.lime,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  ctaText: { fontSize: 13, fontWeight: '700' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: visual.connector },
  dotOn: { width: 18, backgroundColor: visual.green },
});
