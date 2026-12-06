import { useEffect, useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@motofreela/auth';
import { palette } from '@motofreela/ui';
import {
  Button,
  Icon,
  IconButton,
  Logo,
  Skeleton,
  Text,
  PaletteScope,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { brl, initials } from '../../src/work';
import { pageUrl, PUBLIC_HOST, useMyPage } from '../../src/page';
import { goBack } from '../../src/nav';

interface PublicData {
  name: string;
  status: string;
  rating: number;
  rating_count: number;
  services_count: number;
  show_rate: number;
  available_until: string | null;
  radius_km: number;
  services: {
    id: string;
    from?: number;
    price?: number;
    hours?: number;
    fuel_included?: boolean;
  }[];
  review: { comment: string; author: string } | null;
}

const SERVICE_TEXT: Record<
  string,
  { title: string; desc: (s: PublicData['services'][number]) => string }
> = {
  avulsa: { title: 'Entrega avulsa', desc: () => 'Coleta em ~10 min' },
  turno: {
    title: 'Turno',
    desc: (s) => `${s.hours ?? 5} horas${s.fuel_included ? ' · combustível incluso' : ''}`,
  },
  agendada: { title: 'Agendada', desc: () => 'Dia e hora combinados' },
  recorrente: { title: 'Recorrente', desc: () => 'Toda semana, no mesmo horário' },
};

/** Pré-visualização da página pública (19a) com os dados reais, inclusive em rascunho. */
function PreviaScreen() {
  const { profile } = useAuth();
  const { page } = useMyPage(profile?.id);
  const [data, setData] = useState<PublicData | null | undefined>(undefined);

  useEffect(() => {
    if (!page) return;
    void supabase
      .rpc('public_page', { p_slug: page.slug })
      .then(({ data: d }) => setData((d as unknown as PublicData) ?? null));
  }, [page]);

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <SafeAreaView edges={['top']} style={styles.cover}>
          <View style={styles.rowBetween}>
            <IconButton icon="ArrowLeft" accessibilityLabel="Voltar" onPress={() => goBack()} />
            <Logo size={18} on="escuro" />
            <View style={styles.badge}>
              <Text variant="caption" color={palette.graphite}>
                Prévia
              </Text>
            </View>
          </View>
          {data === undefined || !page ? (
            <Skeleton height={180} rounded={20} />
          ) : data ? (
            <>
              <View style={styles.who}>
                {profile?.avatar_url ? (
                  <Image source={{ uri: profile.avatar_url }} style={styles.photo} />
                ) : (
                  <View style={styles.photo}>
                    <Text variant="title1" color={palette.graphite}>
                      {initials(profile?.full_name)}
                    </Text>
                  </View>
                )}
                <View style={styles.flex}>
                  {data.available_until ? (
                    <View style={styles.avail}>
                      <Text variant="caption" color={palette.graphite}>
                        Disponível hoje até {data.available_until.slice(0, 2)}h
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.nameRow}>
                    <Text variant="title2" color="#FFFFFF">
                      {data.name}
                    </Text>
                    <Icon name="BadgeCheck" size={18} color={palette.lime} />
                  </View>
                  <Text variant="small" color="#BEC2BE">
                    Centro e bairros vizinhos · {data.radius_km} km
                  </Text>
                </View>
              </View>
              <View style={styles.stats}>
                {[
                  [
                    `${Number(data.rating).toFixed(1).replace('.', ',')} ★`,
                    `${data.rating_count} avaliações`,
                  ],
                  [data.services_count.toLocaleString('pt-BR'), 'serviços'],
                  [`${data.show_rate}%`, 'comparece'],
                ].map(([v, l]) => (
                  <View key={l} style={styles.stat}>
                    <Text variant="title3" color="#FFFFFF">
                      {v}
                    </Text>
                    <Text variant="caption" color="#BEC2BE">
                      {l}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Text color="#FFFFFF">Não foi possível carregar a prévia.</Text>
          )}
        </SafeAreaView>
        {data ? (
          <View style={styles.body}>
            <Text variant="title3">Escolha o serviço</Text>
            {data.services.map((s) => (
              <View key={s.id} style={styles.service}>
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{SERVICE_TEXT[s.id]?.title ?? s.id}</Text>
                  <Text variant="small" tone="secondary">
                    {SERVICE_TEXT[s.id]?.desc(s)}
                  </Text>
                </View>
                <View style={styles.price}>
                  <Text variant="caption" tone="secondary">
                    {s.id === 'turno' ? 'por turno' : 'a partir de'}
                  </Text>
                  <Text variant="bodyStrong">{brl(s.id === 'turno' ? s.price : s.from)}</Text>
                </View>
              </View>
            ))}
            {data.review ? (
              <View style={styles.review}>
                <Text variant="body">“{data.review.comment}”</Text>
                <Text variant="small" tone="secondary">
                  {data.review.author} · ★★★★★
                </Text>
              </View>
            ) : null}
            <Text variant="small" tone="secondary" align="center">
              {data.status === 'publicada'
                ? `Publicada em ${PUBLIC_HOST}/p/${page?.slug}`
                : 'Rascunho: só você vê. Publique para aparecer no link.'}
            </Text>
            {data.status === 'publicada' && page ? (
              <Button
                label="Abrir no navegador"
                variant="secondary"
                iconLeft="ExternalLink"
                onPress={() => void Linking.openURL(pageUrl(page.slug))}
              />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: 32 },
  cover: {
    backgroundColor: palette.graphite,
    padding: 20,
    gap: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  badge: {
    backgroundColor: palette.lime,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  who: { flexDirection: 'row', gap: 14, alignItems: 'flex-end' },
  photo: {
    width: 92,
    height: 108,
    borderRadius: 26,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avail: {
    alignSelf: 'flex-start',
    backgroundColor: palette.lime,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 6,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: '#1C211C', borderRadius: 16, padding: 12, gap: 2 },
  body: { padding: 20, gap: 12 },
  service: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E3E7E0',
  },
  price: { alignItems: 'flex-end' },
  review: { padding: 14, borderRadius: 18, backgroundColor: '#ECEEEA', gap: 6 },
});

/** Perfil e telas ligadas a ele ficam com a paleta de antes (fora do estilo 42a). */
export default function Previa() {
  return (
    <PaletteScope palette="padrao">
      <PreviaScreen />
    </PaletteScope>
  );
}
