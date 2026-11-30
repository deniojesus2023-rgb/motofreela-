import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { formatDateTime } from '@motofreela/core';
import { palette } from '@motofreela/ui';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Icon,
  SectionLabel,
  Skeleton,
  Text,
} from '@motofreela/ui/native';
import type { MyCompany } from './company';
import { draftStore, rruleLabel, type Point } from './orders';
import { brl, initials } from './shifts';

type Dash = {
  trade_name: string;
  my_role: 'admin' | 'solicitante';
  my_limit: number | null;
  my_spent: number;
  members: number;
  entregas_hoje: number;
  em_andamento: number;
  gasto_mes: number;
  proximas: {
    kind: 'agendada' | 'recorrente' | 'turno';
    id: string;
    at: string;
    title: string;
    sub: string;
    rrule?: string;
    status?: string;
    total: number;
  }[];
  favoritos: { courier_id: string; name: string; count: number; rating: number }[];
};

/** 06 · Painel da empresa (Início no modo empresa). */
export function CompanyHome({ company }: { company: MyCompany }) {
  const { client } = useAuth();
  const [d, setD] = useState<Dash | null>(null);
  const [main, setMain] = useState<Point | null>(null);

  useFocusEffect(
    useCallback(() => {
      void client
        .rpc('company_dashboard', { p_company: company.id })
        .then(({ data }) => setD(data as unknown as Dash));
      void client
        .from('addresses')
        .select('id, label, street, number, district, lat, lng')
        .eq('company_id', company.id)
        .order('created_at')
        .limit(1)
        .maybeSingle()
        .then(({ data }) => setMain(data ? { ...data, address_id: data.id } : null));
    }, [client, company.id]),
  );

  const start = (when: 'agora' | 'agendar' | 'repetir' = 'agora') => {
    draftStore.reset({
      companyId: company.id,
      companyName: company.trade_name,
      payment: 'faturado',
      pickup: main,
      when,
    });
    router.push('/pedido/novo');
  };
  const today = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  })
    .format(new Date())
    .replace(/^./, (c) => c.toUpperCase());

  return (
    <>
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Text variant="title3" color={palette.lime}>
            {initials(company.trade_name)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="title2">{company.trade_name}</Text>
          <Text variant="small" tone="secondary">
            Conta empresa ·{' '}
            {d ? `${d.members} ${d.members === 1 ? 'colaborador' : 'colaboradores'}` : '…'}
          </Text>
        </View>
        <Button
          label="Cadastros"
          variant="ghost"
          size="sm"
          onPress={() => router.push('/empresa/cadastros')}
        />
      </View>

      <Card tone="ink">
        <Text variant="caption" color="#BEC2BE">
          {today}
        </Text>
        <View style={styles.kpi}>
          <Text variant="display" color="#FFFFFF">
            {d?.entregas_hoje ?? '–'}
          </Text>
          <Text color="#BEC2BE">entregas hoje · {d?.em_andamento ?? 0} em andamento</Text>
        </View>
        <View style={styles.split}>
          <View style={styles.flex}>
            <Text variant="caption" color="#9AA09A">
              Gasto no mês
            </Text>
            <Text variant="title3" color="#FFFFFF">
              {d ? brl(d.gasto_mes) : '–'}
            </Text>
          </View>
          {d && d.my_role !== 'admin' && d.my_limit != null ? (
            <View style={styles.flex}>
              <Text variant="caption" color="#9AA09A">
                Seu limite
              </Text>
              <Text variant="title3" color="#FFFFFF">
                {brl(d.my_spent)} de {brl(d.my_limit)}
              </Text>
            </View>
          ) : null}
        </View>
      </Card>

      <Pressable accessibilityRole="button" onPress={() => start()} style={styles.hero}>
        <View style={styles.flex}>
          <Text variant="title3" color={palette.graphite}>
            Solicitar entrega
          </Text>
          <Text variant="small" color={palette.graphite}>
            Usa os endereços e o pagamento da empresa
          </Text>
        </View>
        <View style={styles.heroArrow}>
          <Icon name="ArrowUpRight" color={palette.lime} />
        </View>
      </Pressable>
      <View style={styles.actions}>
        {(
          [
            ['CalendarClock', 'Agendar entrega', () => start('agendar')],
            ['Repeat', 'Entrega recorrente', () => start('repetir')],
            ['UserRoundPlus', 'Contratar turno', () => router.push('/turno/catalogo')],
          ] as const
        ).map(([icon, label, onPress]) => (
          <Card
            key={label}
            padding={12}
            onPress={onPress}
            accessibilityLabel={label}
            style={styles.action}
          >
            <Icon name={icon} size={18} />
            <Text variant="bodyStrong">{label}</Text>
          </Card>
        ))}
      </View>

      <SectionLabel>Próximas contratações</SectionLabel>
      {d === null ? (
        <Skeleton height={120} rounded={18} />
      ) : d.proximas.length ? (
        d.proximas.map((p) => (
          <Card
            key={`${p.kind}${p.id}`}
            padding={14}
            onPress={() =>
              router.push(p.kind === 'turno' ? `/turno/${p.id}` : `/pedido/agendado/${p.id}`)
            }
          >
            <View style={styles.row}>
              <Icon
                name={
                  p.kind === 'turno'
                    ? 'UserRoundCheck'
                    : p.kind === 'recorrente'
                      ? 'Repeat'
                      : 'CalendarClock'
                }
                size={18}
              />
              <View style={styles.flex}>
                <Text variant="bodyStrong">{p.title}</Text>
                <Text variant="small" tone="secondary">
                  {formatDateTime(new Date(p.at))} ·{' '}
                  {p.kind === 'recorrente' && p.rrule ? rruleLabel(p.rrule) : p.sub}
                </Text>
              </View>
              {p.kind === 'turno' ? (
                <Badge
                  label={p.status === 'confirmado' ? 'Confirmado' : 'Aguardando'}
                  tone={p.status === 'confirmado' ? 'success' : 'warning'}
                />
              ) : (
                <Text variant="small">{brl(p.total)}</Text>
              )}
            </View>
          </Card>
        ))
      ) : (
        <Card>
          <EmptyState
            icon="CalendarClock"
            title="Nada agendado"
            description="Agende entregas, crie repetições ou contrate turnos."
          />
        </Card>
      )}

      <SectionLabel>Profissionais favoritos</SectionLabel>
      {d?.favoritos.length ? (
        <View style={styles.favs}>
          {d.favoritos.map((f) => (
            <Card
              key={f.courier_id}
              padding={12}
              style={styles.fav}
              onPress={() => router.push(`/turno/profissional/${f.courier_id}`)}
            >
              <View style={styles.favAvatar}>
                <Text variant="bodyStrong" color={palette.lime}>
                  {initials(f.name)}
                </Text>
              </View>
              <Text variant="small" numberOfLines={1}>
                {f.name.split(' ')[0]}
              </Text>
              <Text variant="caption" tone="secondary">
                ★ {Number(f.rating).toFixed(1).replace('.', ',')} · {f.count}
              </Text>
            </Card>
          ))}
        </View>
      ) : (
        <Text variant="small" tone="secondary">
          Os motoboys que mais atendem a empresa aparecem aqui.
        </Text>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpi: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  split: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#2E342E',
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.lime,
    borderRadius: 22,
    padding: 18,
    gap: 12,
  },
  heroArrow: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  favs: { flexDirection: 'row', gap: 8 },
  fav: { flex: 1, alignItems: 'center', gap: 4 },
  favAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
