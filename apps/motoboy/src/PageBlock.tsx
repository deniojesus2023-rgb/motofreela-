import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { palette } from '@motofreela/ui';
import {
  Badge,
  Button,
  Card,
  Icon,
  ListGroup,
  ListItem,
  SectionLabel,
  Segmented,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { supabase } from './supabase';
import { brl } from './work';
import {
  availabilitySummary,
  copyText,
  deltaAbs,
  deltaPct,
  pageUrl,
  PUBLIC_HOST,
  useMyPage,
  usePageStats,
} from './page';
import { PublishSheet, ShareSheet } from './PageSheets';

type Days = '7' | '30' | '90';

/**
 * 01 · Bloco "Minha página profissional" + "Desempenho da página" + "Informações da página",
 * no topo do Perfil profissional. O restante da tela continua igual.
 */
export function PageBlock({
  courierId,
  fullName,
  initials,
  summary,
  autoPublish,
}: {
  courierId: string;
  /** Abre "Publicar página" ao entrar (vindo do "Como os clientes te veem" sem página publicada). */
  autoPublish?: boolean;
  fullName: string;
  initials: string;
  /** Resumos do perfil já carregados pela tela (apresentação, moto e equipamentos). */
  summary: { bio: string; equipment: string };
}) {
  const { colors } = useTheme();
  const { page, reload } = useMyPage(courierId);
  const [days, setDays] = useState<Days>('30');
  const stats = usePageStats(Number(days));
  const [publishOpen, setPublishOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [prices, setPrices] = useState<string>('—');
  useEffect(() => {
    if (autoPublish && page !== undefined && page?.status !== 'publicada') setPublishOpen(true);
  }, [autoPublish, page]);
  const [agenda, setAgenda] = useState<string>('—');

  useEffect(() => {
    void supabase
      .from('courier_pricing')
      .select('shift_price, min_delivery')
      .eq('courier_id', courierId)
      .maybeSingle()
      .then(({ data }) =>
        setPrices(
          data
            ? `Turno ${brl(data.shift_price)} · mínimo ${brl(data.min_delivery)}`
            : 'Defina seus preços',
        ),
      );
    void supabase
      .from('courier_availability')
      .select('weekday, start_time, end_time, kind')
      .eq('courier_id', courierId)
      .is('date', null)
      .then(({ data }) => setAgenda(availabilitySummary(data ?? [])));
  }, [courierId]);

  const published = page?.status === 'publicada';
  const copy = async () => {
    if (!page) return;
    setCopied(await copyText(pageUrl(page.slug)));
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <View style={styles.gap}>
      <Card tone="limeSoft" padding={18}>
        <View style={styles.gap12}>
          <View style={styles.rowBetween}>
            <Text variant="title3" color="#3B463C">
              Minha página profissional
            </Text>
            {page === undefined ? null : page ? (
              <Badge
                label={published ? 'Publicada' : page.status === 'pausada' ? 'Pausada' : 'Rascunho'}
                tone={published ? 'success' : 'neutral'}
                dot
              />
            ) : null}
          </View>
          {page === undefined ? (
            <Skeleton height={52} rounded={14} />
          ) : page ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copiar o link da página"
                onPress={() => void copy()}
                style={styles.link}
              >
                <View style={styles.flex}>
                  <Text variant="caption" color="#9AA09A" numberOfLines={1}>
                    {PUBLIC_HOST}
                  </Text>
                  <Text variant="small" color="#3B463C" numberOfLines={1} style={styles.bold}>
                    /p/{page.slug}
                  </Text>
                </View>
                {copied ? (
                  <Text variant="caption" color={palette.green}>
                    Copiado
                  </Text>
                ) : (
                  <Icon name="Copy" size={18} color="#3B463C" />
                )}
              </Pressable>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button
                    label={published ? 'Compartilhar meu perfil' : 'Publicar página'}
                    onPress={() => (published ? setShareOpen(true) : setPublishOpen(true))}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Pré-visualizar a página"
                  onPress={() => router.push('/pagina/previa')}
                  style={styles.iconBtn}
                >
                  <Icon name="Eye" size={20} color="#3B463C" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="QR Code e cartão digital"
                  disabled={!published}
                  onPress={() =>
                    router.push({ pathname: '/pagina/cartao', params: { foco: 'qr' } })
                  }
                  style={[styles.iconBtn, !published && styles.disabled]}
                >
                  <Icon name="QrCode" size={20} color="#3B463C" />
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text variant="small" color="#687269">
                Uma página sua para mandar aos clientes, com nota, serviços e preços. Leva menos de
                1 minuto.
              </Text>
              <Button
                label="Criar minha página"
                iconLeft="Globe"
                onPress={() => setPublishOpen(true)}
              />
            </>
          )}
          <View style={styles.divider} />
          <Text variant="bodyStrong" color={palette.green}>
            Seus clientes continuam sendo seus.
          </Text>
          <Text variant="small" color="#687269">
            0% de comissão de intermediação nos serviços contratados pelo seu perfil. Taxa de
            processamento do pagamento à parte.
          </Text>
        </View>
      </Card>

      {page ? (
        <>
          <View style={styles.rowBetween}>
            <SectionLabel>Desempenho da página</SectionLabel>
          </View>
          <Segmented<Days>
            accessibilityLabel="Período"
            value={days}
            onChange={setDays}
            options={[
              { value: '7', label: '7 dias' },
              { value: '30', label: '30 dias' },
              { value: '90', label: '90 dias' },
            ]}
          />
          <View style={styles.metrics}>
            {[
              ['Visualizações', stats?.views, stats ? deltaPct(stats.views, stats.views_prev) : ''],
              [
                'Solicitações pelo perfil',
                stats?.requests,
                stats ? deltaAbs(stats.requests, stats.requests_prev) : '',
              ],
              ['Serviços concluídos', stats?.completed, ''],
              ['Ganhos com clientes próprios', stats ? brl(stats.earnings) : undefined, ''],
            ].map(([label, value, delta]) => (
              <Card key={String(label)} padding={14} style={styles.metric}>
                <Text variant="caption" tone="secondary" numberOfLines={2}>
                  {label}
                </Text>
                {value === undefined ? (
                  <Skeleton height={26} rounded={8} />
                ) : (
                  <View style={styles.metricRow}>
                    <Text variant="title2">{String(value)}</Text>
                    {delta ? (
                      <Text variant="caption" color={colors.success}>
                        {delta}
                      </Text>
                    ) : null}
                  </View>
                )}
              </Card>
            ))}
          </View>
        </>
      ) : null}

      <View style={styles.rowBetween}>
        <SectionLabel>Informações da página</SectionLabel>
        <Text variant="caption" tone="secondary">
          vêm do seu perfil
        </Text>
      </View>
      <ListGroup>
        <ListItem icon="UserRound" title="Apresentação e experiência" subtitle={summary.bio} />
        <ListItem icon="Bike" title="Moto e equipamentos" subtitle={summary.equipment} />
        <ListItem
          icon="Tags"
          title="Preços"
          subtitle={prices}
          chevron
          onPress={() => router.push('/(onboarding)/precos')}
        />
        <ListItem
          icon="CalendarClock"
          title="Disponibilidade"
          subtitle={agenda}
          chevron
          onPress={() => router.push('/(tabs)/agenda')}
        />
      </ListGroup>
      {page ? (
        <Button
          label="Editar página"
          variant="ghost"
          size="sm"
          iconLeft="Pencil"
          onPress={() => setPublishOpen(true)}
        />
      ) : null}

      <PublishSheet
        visible={publishOpen}
        onClose={() => setPublishOpen(false)}
        page={page}
        defaultName={fullName}
        initials={initials}
        onSaved={(p, isPublished) => {
          setPublishOpen(false);
          void reload();
          if (isPublished) setShareOpen(true);
          else router.push('/pagina/previa');
          void p;
        }}
      />
      {page ? (
        <ShareSheet visible={shareOpen} onClose={() => setShareOpen(false)} slug={page.slug} />
      ) : null}
    </View>
  );
}

/** Abre a página pública no navegador. */
export const openPublicPage = (slug: string) => void Linking.openURL(pageUrl(slug));

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  gap12: { gap: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  bold: { fontWeight: '700' },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.4 },
  divider: { height: 1, backgroundColor: '#EBEEE8' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { width: '48%', flexGrow: 1, gap: 6 },
  metricRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
});
