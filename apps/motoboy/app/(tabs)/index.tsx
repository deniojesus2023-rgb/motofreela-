import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth, useCity, useInboxContext } from '@motofreela/auth';
import { formatHourRange, formatPoint } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormError,
  Icon,
  IconButton,
  PushPromptCard,
  Screen,
  SectionLabel,
  Skeleton,
  PARTNER_TAB_BAR_CLEARANCE,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { OfferCard } from '../../src/OfferCard';
import { CampaignBanners } from '../../src/CampaignBanner';
import { useCampaigns } from '../../src/campaigns';
import { supabase } from '../../src/supabase';
import { enableWebPush } from '../../src/push';
import {
  brl,
  firstName,
  initials,
  useActiveOrder,
  useDashboard,
  useOffers,
  useOnline,
  useNextShift,
  startsIn,
  dayLabel,
} from '../../src/work';

const STEP_LABEL: Record<string, string> = {
  aceita: 'Siga para a retirada',
  a_caminho_retirada: 'A caminho da retirada',
  coletado: 'Coletado · leve ao destino',
  em_transito: 'Em trânsito · peça o código',
};

/** 01 · Dashboard do parceiro. */
export default function Inicio() {
  const { client, profile } = useAuth();
  const city = useCity(client, profile?.city_id);
  const { colors } = useTheme();
  const { online, toggle, busy, error } = useOnline();
  const { data, reload } = useDashboard();
  const { offers, respond } = useOffers();
  const { order } = useActiveOrder();
  const next = useNextShift();
  const [rating, setRating] = useState<{ avg: number; count: number } | null>(null);
  const { unread } = useInboxContext();
  const [indicaMonth, setIndicaMonth] = useState<number | null>(null);
  const { list: campaigns } = useCampaigns();

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      void supabase
        .from('couriers')
        .select('rating_avg, rating_count')
        .eq('profile_id', profile.id)
        .maybeSingle()
        .then(
          ({ data: c }) => c && setRating({ avg: Number(c.rating_avg), count: c.rating_count }),
        );
      void supabase
        .rpc('my_referral_summary')
        .then(({ data: s }) =>
          setIndicaMonth(Number((s as { month_amount?: number } | null)?.month_amount ?? 0)),
        );
    }, [profile]),
  );
  useEffect(() => {
    void reload();
  }, [offers?.length, reload]);

  const pending = offers ?? [];
  return (
    <Screen bottomInset={PARTNER_TAB_BAR_CLEARANCE}>
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: palette.graphite }]}>
          <Text variant="title3" color={palette.lime}>
            {initials(profile?.full_name)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="title3">Olá, {firstName(profile?.full_name)}</Text>
          <View style={styles.inline}>
            <Icon name="Star" size={13} color={palette.warning} fill={palette.warning} />
            <Text variant="caption" tone="secondary">
              {rating ? rating.avg.toFixed(1).replace('.', ',') : '–'}
              {city ? ` · ${city.name}` : ''}
            </Text>
          </View>
        </View>
        <View>
          <IconButton
            icon="Bell"
            accessibilityLabel={unread ? `Notificações, ${unread} novas` : 'Notificações'}
            onPress={() => router.push('/notificacoes')}
          />
          {unread ? <View style={styles.dot} /> : null}
        </View>
      </View>

      <Pressable
        accessibilityRole="switch"
        accessibilityState={{ checked: online, busy }}
        accessibilityLabel={
          online
            ? 'Você está online. Toque para ficar offline'
            : 'Você está offline. Toque para ficar online'
        }
        onPress={() => void toggle()}
        style={[
          styles.online,
          {
            backgroundColor: online ? palette.lime : colors.surface,
            borderColor: online ? palette.lime : colors.border,
          },
        ]}
      >
        <View style={[styles.power, { backgroundColor: palette.graphite }]}>
          <Icon name="Power" size={22} color={online ? palette.lime : '#FFFFFF'} />
        </View>
        <View style={styles.flex}>
          <Text variant="title3" color={online ? palette.graphite : colors.text}>
            {busy ? 'Atualizando…' : online ? 'Você está online' : 'Você está offline'}
          </Text>
          <Text variant="small" color={online ? '#3B4A12' : colors.textSecondary}>
            {online ? 'Recebendo oportunidades perto de você' : 'Toque para receber oportunidades'}
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: online ? palette.graphite : colors.fill }]}>
          <View
            style={[
              styles.knob,
              {
                alignSelf: online ? 'flex-end' : 'flex-start',
                backgroundColor: online ? palette.lime : '#FFFFFF',
              },
            ]}
          />
        </View>
      </Pressable>
      {profile?.couriers?.docs_pending ? (
        <Card
          onPress={() => router.push('/documentacao')}
          accessibilityLabel="Documentação pendente"
        >
          <View style={styles.inline}>
            <Icon name="TriangleAlert" size={20} color={palette.warning} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">Falta um documento para ficar online</Text>
              <Text variant="small" tone="secondary">
                Toque para enviar a foto
              </Text>
            </View>
            <Icon name="ChevronRight" size={18} color={colors.textSecondary} />
          </View>
        </Card>
      ) : null}
      <FormError message={error} />
      {profile ? (
        <PushPromptCard
          reason="Receba o alerta de nova entrega mesmo com o celular bloqueado."
          onEnable={() => enableWebPush(supabase, profile.id)}
        />
      ) : null}

      <CampaignBanners list={campaigns} />

      <Card tone="ink">
        <Text variant="caption" color="#BEC2BE">
          Ganhos de hoje
        </Text>
        {data ? (
          <Text variant="display" color="#FFFFFF">
            {brl(data.hoje)}
          </Text>
        ) : (
          <Skeleton height={36} width={160} />
        )}
        <Text variant="small" color="#BEC2BE">
          {data
            ? `${data.entregas_hoje} ${data.entregas_hoje === 1 ? 'entrega' : 'entregas'} hoje`
            : ' '}
        </Text>
        <View style={styles.split}>
          <View style={styles.flex}>
            <Text variant="caption" color="#9AA09A">
              Semana
            </Text>
            <Text variant="title3" color="#FFFFFF">
              {data ? brl(data.semana) : '–'}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text variant="caption" color="#9AA09A">
              {new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' })
                .format(new Date())
                .replace(/^./, (c) => c.toUpperCase())}
            </Text>
            <Text variant="title3" color="#FFFFFF">
              {data ? brl(data.mes) : '–'}
            </Text>
          </View>
        </View>
      </Card>

      {next ? (
        <>
          <SectionLabel>Próximo trabalho</SectionLabel>
          <Card
            onPress={() => router.push('/(tabs)/agenda')}
            accessibilityLabel="Ver próximo turno na agenda"
          >
            <View style={styles.inline}>
              <Badge label={dayLabel(next.date)} tone="dark" />
              <Text variant="caption" tone="secondary">
                {Number(next.start_time.slice(0, 2))}h
              </Text>
            </View>
            <View style={[styles.inline, { justifyContent: 'space-between', marginTop: 8 }]}>
              <View style={styles.flex}>
                <Text variant="title3">Turno · {next.quem}</Text>
                <Text variant="small" tone="secondary">
                  {formatHourRange(next.start_time, next.end_time)} · {next.endereco}
                </Text>
              </View>
              <Text variant="title3">{brl(next.amount)}</Text>
            </View>
            <View style={[styles.inline, { justifyContent: 'space-between', marginTop: 10 }]}>
              <View style={styles.inline}>
                <Icon name="Clock" size={14} color={colors.textSecondary} />
                <Text variant="small" tone="secondary">
                  {startsIn(next.starts_at)}
                </Text>
              </View>
              <Button
                label="Rota"
                variant="outline"
                size="sm"
                iconLeft="Navigation"
                onPress={() =>
                  void Linking.openURL(
                    `https://www.google.com/maps/dir/?api=1&destination=${next.lat},${next.lng}`,
                  )
                }
              />
            </View>
          </Card>
        </>
      ) : null}

      {order ? (
        <>
          <SectionLabel>Entrega em andamento</SectionLabel>
          <Card
            tone="limeSoft"
            onPress={() => router.push({ pathname: '/entrega/[id]', params: { id: order.id } })}
            accessibilityLabel="Abrir entrega em andamento"
          >
            <View style={styles.inline}>
              <Badge label={STEP_LABEL[order.status] ?? order.status} tone="dark" />
              <Text variant="caption" tone="secondary">
                {order.code}
              </Text>
            </View>
            <Text variant="title3" style={{ marginTop: 8 }}>
              {formatPoint(
                order.status === 'coletado' || order.status === 'em_transito'
                  ? order.dropoff
                  : order.pickup,
              )}
            </Text>
            <View style={[styles.inline, { marginTop: 8, justifyContent: 'space-between' }]}>
              <Text variant="small">Você recebe {brl(order.courier_amount)}</Text>
              <View style={styles.inline}>
                <Text variant="small">Continuar</Text>
                <Icon name="ArrowRight" size={16} color={colors.text} />
              </View>
            </View>
          </Card>
        </>
      ) : null}

      <View style={[styles.inline, { justifyContent: 'space-between' }]}>
        <SectionLabel>Solicitações para você</SectionLabel>
        {pending.length ? <Badge label={String(pending.length)} tone="lime" /> : null}
      </View>
      {!online && !pending.length ? (
        <Card>
          <EmptyState
            icon="Power"
            title="Fique online para ver"
            description="As oportunidades perto de você aparecem aqui."
          />
        </Card>
      ) : offers === null ? (
        <Skeleton height={140} rounded={18} />
      ) : pending.length ? (
        pending.slice(0, 3).map((o) => (
          <OfferCard
            key={o.id}
            offer={o}
            compact
            onOpen={() => router.push({ pathname: '/oferta/[id]', params: { id: o.id } })}
            onRespond={async (accept) => {
              await respond(o.id, accept);
              if (accept && o.order_id)
                router.push({ pathname: '/entrega/[id]', params: { id: o.order_id } });
            }}
          />
        ))
      ) : (
        <Card>
          <EmptyState
            icon="Radar"
            title="Tudo respondido."
            description="Avisamos assim que surgir algo perto."
          />
        </Card>
      )}
      {pending.length > 3 ? (
        <Button
          label="Ver todas"
          variant="ghost"
          size="sm"
          onPress={() => router.push('/(tabs)/oportunidades')}
        />
      ) : null}

      <SectionLabel>Atalhos</SectionLabel>
      <View style={styles.shortcuts}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Minha página profissional"
          onPress={() => router.push('/perfil-profissional')}
          style={[styles.shortcut, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Icon name="Globe" size={20} color={colors.text} />
          <Text variant="small" style={styles.bold}>
            Minha página profissional
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`MotoFreela Indica. Indique empresas e ganhe comissões. ${brl(indicaMonth ?? 0)} este mês`}
          onPress={() => router.push('/indica')}
          style={[styles.shortcut, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Icon name="Gift" size={20} color={colors.text} />
          <Text variant="small" style={styles.bold}>
            MotoFreela Indica
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={2}>
            Indique empresas e ganhe comissões
          </Text>
          {indicaMonth ? (
            <Text variant="caption" color={colors.success}>
              {brl(indicaMonth)} este mês
            </Text>
          ) : null}
        </Pressable>
      </View>

      <SectionLabel>Sua reputação</SectionLabel>
      <Card>
        <View style={styles.inline}>
          <Text variant="display">{rating ? rating.avg.toFixed(1).replace('.', ',') : '–'}</Text>
          <View>
            <View style={styles.inline}>
              {[1, 2, 3, 4, 5].map((i) => (
                <Icon
                  key={i}
                  name="Star"
                  size={14}
                  color={palette.warning}
                  fill={rating && i <= Math.round(rating.avg) ? palette.warning : 'none'}
                />
              ))}
            </View>
            <Text variant="caption" tone="secondary">
              {rating ? `${rating.count} avaliações` : ''}
            </Text>
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  shortcuts: { flexDirection: 'row', gap: 8 },
  shortcut: { flex: 1, gap: 6, padding: 14, borderRadius: 18, borderWidth: 1, minHeight: 96 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: palette.error,
  },
  online: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  power: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { width: 46, height: 28, borderRadius: 14, padding: 3, justifyContent: 'center' },
  knob: { width: 22, height: 22, borderRadius: 11 },
  split: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#2E342E',
  },
});
