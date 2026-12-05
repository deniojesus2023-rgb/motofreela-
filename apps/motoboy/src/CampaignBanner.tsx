import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontFamily, palette } from '@motofreela/ui';
import { Icon, Text } from '@motofreela/ui/native';
import { KIND_LABEL, campaignImage, progressText, type Campaign } from './campaigns';

/** Banner de uma campanha (grafite, destaque em verde-limão). */
export function CampaignBanner({ c, wide }: { c: Campaign; wide?: boolean }) {
  const img = campaignImage(c.banner_image);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${c.banner_title}. ${c.banner_text ?? ''} Ver detalhes`}
      onPress={() => router.push({ pathname: '/campanhas/[id]', params: { id: c.id } })}
      style={[styles.card, wide ? styles.wide : styles.slide]}
    >
      {img ? <Image source={{ uri: img }} style={styles.img} resizeMode="cover" /> : null}
      <View style={styles.body}>
        <View style={styles.tag}>
          <Text style={styles.tagText} color={palette.graphite}>
            {KIND_LABEL[c.kind]}
          </Text>
        </View>
        <Text style={styles.title} color="#FFFFFF" numberOfLines={2}>
          {c.banner_title}
        </Text>
        {c.banner_text ? (
          <Text style={styles.text} color="rgba(255,255,255,0.8)" numberOfLines={2}>
            {c.banner_text}
          </Text>
        ) : null}
        <View style={styles.more}>
          <Text style={styles.moreText} color={palette.lime} numberOfLines={2}>
            {progressText(c)}
          </Text>
          <Icon name="ArrowRight" size={16} color={palette.lime} />
        </View>
      </View>
    </Pressable>
  );
}

/** Carrossel de campanhas no Início (some quando não há nenhuma). */
export function CampaignBanners({ list }: { list: Campaign[] | null }) {
  if (!list?.length) return null;
  if (list.length === 1) return <CampaignBanner c={list[0]!} wide />;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToAlignment="start"
      decelerationRate="fast"
      contentContainerStyle={styles.row}
      accessibilityLabel="Promoções ativas"
    >
      {list.map((c) => (
        <CampaignBanner key={c.id} c={c} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10 },
  card: { borderRadius: 20, backgroundColor: palette.graphite, overflow: 'hidden' },
  wide: { width: '100%' },
  slide: { width: 290 },
  img: { ...StyleSheet.absoluteFillObject, opacity: 0.4 },
  body: { padding: 16, gap: 4 },
  tag: {
    alignSelf: 'flex-start',
    backgroundColor: palette.lime,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  tagText: { fontSize: 11, fontWeight: '700' },
  title: { fontFamily: fontFamily.display, fontSize: 18, lineHeight: 22, marginTop: 2 },
  text: { fontSize: 13, lineHeight: 18 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  moreText: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
});
