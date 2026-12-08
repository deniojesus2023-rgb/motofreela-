import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useTheme } from '@motofreela/ui/native';
import { foodPhoto, type FoodBanner } from './food';

/** Proporções das imagens enviadas no painel do restaurante (têm que bater com lib/media.ts de lá). */
export const BANNER_ASPECT = { topo: 16 / 9, rodape: 3 } as const;

/**
 * Banner do cardápio: só a imagem do restaurante. Tocar em qualquer parte abre o produto
 * (`onOpen(item_id)`); não há botão. O de cima é um carrossel; o de baixo, uma faixa.
 */
export function FoodBanners({
  banners,
  slot,
  label,
  onOpen,
}: {
  banners: FoodBanner[];
  slot: 'topo' | 'rodape';
  /** Nome do produto de cada banner, para leitores de tela. */
  label: (b: FoodBanner) => string;
  onOpen: (itemId: string) => void;
}) {
  const { colors } = useTheme();
  const list = banners.filter((b) => b.slot === slot);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const scroll = useRef<ScrollView>(null);
  const aspect = BANNER_ASPECT[slot];
  const many = slot === 'topo' && list.length > 1;

  // Passa sozinho a cada 5 s (para quando a pessoa mexe).
  const touched = useRef(false);
  useEffect(() => {
    if (!many || !width) return;
    const t = setInterval(() => {
      if (touched.current) return;
      setPage((p) => {
        const n = (p + 1) % list.length;
        scroll.current?.scrollTo({ x: n * width, animated: true });
        return n;
      });
    }, 5000);
    return () => clearInterval(t);
  }, [many, width, list.length]);

  if (!list.length) return null;

  const card = (b: FoodBanner, w: number | `${number}%`) => (
    <Pressable
      key={b.id}
      accessibilityRole="link"
      accessibilityLabel={label(b)}
      onPress={() => onOpen(b.item_id)}
      style={{ width: w }}
    >
      <Image
        source={{ uri: foodPhoto(b.image_path) ?? undefined }}
        style={[styles.img, { aspectRatio: aspect, backgroundColor: colors.fill }]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    </Pressable>
  );

  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
      {many ? (
        <>
          <ScrollView
            ref={scroll}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScrollBeginDrag={() => {
              touched.current = true;
            }}
            onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) =>
              setPage(Math.round(e.nativeEvent.contentOffset.x / (width || 1)))
            }
          >
            {list.map((b) => card(b, width))}
          </ScrollView>
          <View style={styles.dots} pointerEvents="none">
            {list.map((b, i) => (
              <View
                key={b.id}
                style={[
                  styles.dot,
                  i === page ? styles.dotOn : null,
                  { backgroundColor: i === page ? '#131713' : 'rgba(19,23,19,0.3)' },
                ]}
              />
            ))}
          </View>
        </>
      ) : (
        card(list[0]!, '100%')
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  img: { width: '100%', borderRadius: 24 },
  dots: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 18 },
});
