import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { formatDateTime } from '@motofreela/core';
import { CATEGORY_LABEL, SIZE_LABEL } from '@motofreela/db';
import { supabase } from '../../src/supabase';
import { BackHome } from '../../src/BackHome';
import { fontFamily, palette } from '@motofreela/ui';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormError,
  Icon,
  Money,
  Screen,
  SkeletonCard,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { OfferCard } from '../../src/OfferCard';
import { useOffers, useOnline } from '../../src/work';

type Aba = 'todas' | 'avulsas' | 'turnos' | 'agendados';
type Upcoming = {
  at: string;
  de: string;
  para: string;
  km: number;
  valor: number;
  recorrente: boolean;
  categoria: keyof typeof CATEGORY_LABEL;
  tamanho: keyof typeof SIZE_LABEL;
};

/** 42a · Ofertas: cabeçalho flutuante, filtros em chips e cartões de oferta. */
export default function Oportunidades() {
  const { online, toggle, busy } = useOnline();
  const { offers, respond } = useOffers();
  const { colors } = useTheme();
  const [aba, setAba] = useState<Aba>('todas');
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);

  const avulsas = (offers ?? []).filter((o) => o.order_id);
  const turnos = (offers ?? []).filter((o) => !o.order_id);
  const list = aba === 'todas' ? (offers ?? []) : aba === 'avulsas' ? avulsas : turnos;
  const near = (offers ?? []).length;
  const [upcoming, setUpcoming] = useState<Upcoming[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      void supabase
        .rpc('courier_upcoming_scheduled')
        .then(({ data }) => setUpcoming((data as unknown as Upcoming[]) ?? []));
    }, []),
  );

  return (
    <Screen bottomInset={24}>
      <BackHome />
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          Ofertas
        </Text>
        <View
          style={[styles.badge, { backgroundColor: online ? colors.primarySoft : colors.fill }]}
        >
          <View style={[styles.dot, !online && { backgroundColor: colors.textSecondary }]} />
          <Text style={[styles.badgeText, { color: colors.text }]}>
            {online ? 'Online' : 'Offline'}
          </Text>
        </View>
      </View>
      <Text variant="small" tone="secondary" style={styles.sub}>
        {online ? `${near} perto de você` : 'Você está offline'}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        accessibilityRole="tablist"
        accessibilityLabel="Tipo de oferta"
      >
        {(
          [
            { value: 'todas', label: `Todas${near ? ` · ${near}` : ''}` },
            { value: 'avulsas', label: `Avulsas${avulsas.length ? ` · ${avulsas.length}` : ''}` },
            { value: 'turnos', label: `Turnos${turnos.length ? ` · ${turnos.length}` : ''}` },
            { value: 'agendados', label: 'Agendadas' },
          ] as { value: Aba; label: string }[]
        ).map((c) => {
          const on = aba === c.value;
          return (
            <Pressable
              key={c.value}
              accessibilityRole="button"
              accessibilityLabel={c.value === 'todas' ? 'Todas' : c.label}
              accessibilityState={{ selected: on }}
              onPress={() => setAba(c.value)}
              style={[styles.chip, { backgroundColor: on ? colors.text : colors.fill }]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: on ? colors.bg : colors.text, fontWeight: on ? '600' : '500' },
                ]}
              >
                {c.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {last ? (
        <Card tone="limeSoft" padding={12}>
          <Text variant="small">{last}</Text>
        </Card>
      ) : null}
      <FormError message={error} />
      {aba === 'agendados' ? (
        upcoming?.length ? (
          <>
            <Text variant="small" tone="secondary">
              Entregas marcadas na cidade. Fique online uns minutos antes: elas são oferecidas a
              quem estiver mais perto.
            </Text>
            {upcoming.map((u, i) => (
              <Card key={`${u.at}${i}`} padding={16}>
                <View style={styles.row}>
                  <Badge label={formatDateTime(new Date(u.at))} tone="dark" />
                  {u.recorrente ? <Badge label="Recorrente" tone="limeSoft" /> : null}
                </View>
                <Money value={u.valor} size={24} />
                <View style={styles.row}>
                  <Icon name="MapPin" size={16} color={colors.textSecondary} />
                  <Text style={[styles.line, { color: colors.text }]} numberOfLines={1}>
                    {u.de} → {u.para}
                  </Text>
                </View>
                <Text variant="caption" tone="secondary">
                  {CATEGORY_LABEL[u.categoria]} · {SIZE_LABEL[u.tamanho]} ·{' '}
                  {String(u.km).replace('.', ',')} km
                </Text>
              </Card>
            ))}
          </>
        ) : (
          <Card>
            <EmptyState
              icon="CalendarClock"
              title="Nada agendado por enquanto"
              description="Entregas marcadas pelos clientes aparecem aqui antes do horário."
            />
          </Card>
        )
      ) : !online && !list.length ? (
        <Card>
          <EmptyState
            icon="Power"
            title="Você está offline"
            description="Fique online para receber ofertas."
            actionLabel={busy ? 'Aguarde…' : 'Ficar online'}
            onAction={() => void toggle()}
          />
        </Card>
      ) : offers === null ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : list.length ? (
        list.map((o, i) => (
          <OfferCard
            key={o.id}
            offer={o}
            highlight={i === 0}
            onOpen={() => router.push({ pathname: '/oferta/[id]', params: { id: o.id } })}
            onRespond={async (accept) => {
              setError(null);
              try {
                await respond(o.id, accept);
                setLast(
                  o.shift
                    ? accept
                      ? 'Pronto! O turno está na sua agenda.'
                      : 'Turno recusado. O cliente foi avisado.'
                    : accept
                      ? `Aceita · ${o.order?.code ?? ''}. Siga para a retirada.`
                      : `Recusada · ${o.order?.code ?? ''}`,
                );
                if (accept && o.order_id)
                  router.push({ pathname: '/entrega/[id]', params: { id: o.order_id } });
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Não foi possível responder.');
              }
            }}
          />
        ))
      ) : (
        <Card>
          <EmptyState
            icon="Radar"
            title="Sem ofertas agora"
            description={
              aba === 'turnos'
                ? 'Quando uma empresa quiser contratar você por turno, aparece aqui.'
                : 'Avisamos assim que surgir algo perto.'
            }
          />
        </Card>
      )}
      <Button
        label="Mensagens recebidas (WhatsApp)"
        variant="ghost"
        size="sm"
        iconLeft="MessageCircle"
        onPress={() => router.push('/whatsapp')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  line: { fontSize: 13, flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 8,
  },
  title: { fontFamily: fontFamily.display, fontSize: 28, lineHeight: 34, letterSpacing: -1 },
  sub: { marginTop: -10 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 99,
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.green },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: 99, justifyContent: 'center' },
  chipText: { fontSize: 14 },
  chips: { gap: 8, paddingRight: 4 },
});
