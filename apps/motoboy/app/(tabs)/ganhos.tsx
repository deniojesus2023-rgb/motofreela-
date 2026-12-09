import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { clearHistory, hideItems, useAuth, usePaged, useSelection } from '@motofreela/auth';
import { formatDateTime } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  Chip,
  EmptyState,
  HistoryBar,
  LoadMore,
  SelectCheck,
  FormError,
  Icon,
  Input,
  Modal,
  Money,
  PushPromptCard,
  playSound,
  Screen,
  SectionTitle,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { BackHome } from '../../src/BackHome';
import { CampaignBanners } from '../../src/CampaignBanner';
import { useCampaigns } from '../../src/campaigns';
import { usePageStats } from '../../src/page';
import { enableWebPush } from '../../src/push';
import { InkCard, LimeButton, PillSegment, SurfaceCard, Tag, Tile } from '../../src/Visual';
import { brl, dayLabel, isoDay } from '../../src/work';

type Entry = {
  id: string;
  kind: 'ganho' | 'taxa' | 'saque' | 'ajuste' | 'indicacao';
  amount: number;
  description: string | null;
  created_at: string;
  order_id: string | null;
  shift_id: string | null;
  order: { type: string } | null;
};
type Periodo = 'hoje' | 'semana' | 'mes';
const localDay = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
const KIND_ICON = {
  ganho: 'ArrowDownLeft',
  ajuste: 'Plus',
  saque: 'ArrowUpRight',
  taxa: 'Receipt',
  indicacao: 'Gift',
} as const;
const hhmm = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
const signed = (v: number) => `${v >= 0 ? '+ ' : '− '}${brl(Math.abs(v))}`;
type Filtro = 'todos' | 'servicos' | 'indicacoes';
type Pending = { id: string; company: string; kind: string; amount: number; release_at: string };

/** 45a–d · Ganhos: período, saldo, saque via Pix e extrato por dia. */
export default function Ganhos() {
  const { profile } = useAuth();
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  const [hide, setHide] = useState(false);
  const pageStats = usePageStats(30);
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const { list: campaigns } = useCampaigns();
  const [indicaMonth, setIndicaMonth] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      void supabase
        .rpc('my_referral_summary')
        .then(({ data: s }) =>
          setIndicaMonth(Number((s as { month_amount?: number } | null)?.month_amount ?? 0)),
        );
    }, []),
  );
  const params = useLocalSearchParams<{ filtro?: string }>();
  const [filtro, setFiltro] = useState<Filtro>(
    params.filtro === 'indicacoes' ? 'indicacoes' : 'todos',
  );
  const [pending, setPending] = useState<Pending[]>([]);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [balance, setBalance] = useState(0);
  const [pix, setPix] = useState<{ key_masked: string; type: string } | null>(null);
  const [paidToday, setPaidToday] = useState(0);
  const [ask, setAsk] = useState(false);
  const [amount, setAmount] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Extrato: paginado e sem o que a pessoa tirou da lista (o saldo usa tudo).
  const sel = useSelection<string>();
  const [histErr, setHistErr] = useState<string | null>(null);
  const extrato = usePaged<Entry>((from, to) =>
    profile
      ? supabase
          .from('wallet_entries')
          .select(
            'id, kind, amount, description, created_at, order_id, shift_id, order:orders(type)',
          )
          .eq('courier_id', profile.id)
          .filter('hidden_for_me', 'is', false)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to)
          .then((r) => (r.data as Entry[] | null) ?? [])
      : Promise.resolve([]),
  );
  const reloadExtrato = extrato.reload;

  const load = useCallback(async () => {
    if (!profile) return;
    void reloadExtrato();
    const since = new Date(Date.now() - 62 * 86_400_000).toISOString();
    void supabase
      .rpc('my_pending_referral_commissions')
      .then(({ data }) => setPending((data as unknown as Pending[]) ?? []));
    const [e, b, k, p] = await Promise.all([
      supabase
        .from('wallet_entries')
        .select('id, kind, amount, description, created_at, order_id, shift_id, order:orders(type)')
        .eq('courier_id', profile.id)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(300),
      supabase.from('wallet_entries').select('amount').eq('courier_id', profile.id),
      supabase
        .from('pix_keys')
        .select('key_masked, type')
        .eq('courier_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('payouts')
        .select('id, requested_at')
        .eq('courier_id', profile.id)
        .neq('status', 'falhou')
        .gte('requested_at', new Date(Date.now() - 86_400_000).toISOString()),
    ]);
    setEntries((e.data as Entry[]) ?? []);
    setBalance((b.data ?? []).reduce((s, x) => s + Number(x.amount), 0));
    setPix(k.data ?? null);
    setPaidToday((p.data ?? []).filter((x) => localDay(x.requested_at) === isoDay(0)).length);
  }, [profile, reloadExtrato]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const stats = useMemo(() => {
    const today = isoDay(0);
    const list = entries ?? [];
    const earn = list.filter((x) => x.kind === 'ganho' || x.kind === 'ajuste');
    const weekDays = Array.from({ length: 7 }, (_, i) => isoDay(i - 6));
    const monthPrefix = today.slice(0, 7);
    const dom = today.slice(8);
    const prevMonth = isoDay(-Number(dom)).slice(0, 7);
    const sum = (f: (d: string) => boolean) =>
      earn.filter((x) => f(localDay(x.created_at))).reduce((t, x) => t + Number(x.amount), 0);
    const inP = (d: string) =>
      periodo === 'hoje'
        ? d === today
        : periodo === 'semana'
          ? d >= weekDays[0]!
          : d.startsWith(monthPrefix);
    const inPrev = (d: string) =>
      periodo === 'hoje'
        ? d === isoDay(-1)
        : periodo === 'semana'
          ? d >= isoDay(-13) && d <= isoDay(-7)
          : d.startsWith(prevMonth) && d.slice(8) <= dom;
    const sel = earn.filter((x) => inP(localDay(x.created_at)));
    const bars =
      periodo === 'mes'
        ? Array.from({ length: 5 }, (_, w) => {
            const from = `${monthPrefix}-${String(w * 7 + 1).padStart(2, '0')}`;
            const to = `${monthPrefix}-${String(Math.min(w * 7 + 7, 31)).padStart(2, '0')}`;
            return {
              label: `${w * 7 + 1}–${Math.min(w * 7 + 7, 31)}`,
              v: sum((d) => d >= from && d <= to),
              today: today >= from && today <= to,
            };
          })
        : weekDays.map((d) => ({
            label: dayLabel(d, { weekday: 'narrow' }).toUpperCase(),
            v: sum((x) => x === d),
            today: d === today,
          }));
    const total = sel.reduce((t, x) => t + Number(x.amount), 0);
    const prev = sum(inPrev);
    return {
      total,
      delta: prev > 0 ? Math.round(((total - prev) / prev) * 100) : null,
      entregas: sel.filter((x) => x.order_id).length,
      turnos: sel.filter((x) => x.shift_id).length,
      bars,
    };
  }, [entries, periodo]);

  const groups = useMemo(() => {
    const list = (extrato.rows ?? []).filter((x) =>
      filtro === 'todos'
        ? true
        : filtro === 'indicacoes'
          ? x.kind === 'indicacao'
          : x.kind !== 'indicacao',
    );
    const out: { day: string; items: Entry[] }[] = [];
    for (const x of list) {
      const d = localDay(x.created_at);
      const g = out[out.length - 1];
      if (g?.day === d) g.items.push(x);
      else out.push({ day: d, items: [x] });
    }
    return out;
  }, [extrato.rows, filtro]);
  const dayName = (d: string) =>
    d === isoDay(0) ? 'Hoje' : d === isoDay(-1) ? 'Ontem' : dayLabel(d);
  const pendingTotal = pending.reduce((t, x) => t + Number(x.amount), 0);

  const fee = paidToday > 0 ? 1.5 : 0;
  const available = Math.max(0, balance - fee);
  const max = Math.max(1, ...stats.bars.map((b) => b.v));

  const openAsk = () => {
    setAmount(available.toFixed(2).replace('.', ','));
    setError(null);
    setAsk(true);
  };
  const withdraw = async () => {
    const v = Number(amount.replace(/\./g, '').replace(',', '.'));
    setBusy(true);
    const { error: e } = await supabase.rpc('request_payout', { p_amount: v });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setAsk(false);
    playSound('dinheiro');
    setDone(`${brl(v)} a caminho da sua conta (${pix?.key_masked}). Costuma cair em segundos.`);
    await load();
  };

  const exportCsv = async () => {
    const rows = [
      ['data', 'tipo', 'descricao', 'valor'],
      ...(entries ?? []).map((x) => [
        formatDateTime(new Date(x.created_at)),
        x.kind,
        (x.description ?? '').replace(/;/g, ','),
        Number(x.amount).toFixed(2).replace('.', ','),
      ]),
    ];
    const csv = rows.map((r) => r.join(';')).join('\n');
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
      a.download = `extrato-motofreela-${isoDay(0)}.csv`;
      a.click();
    } else {
      await Share.share({ title: 'Extrato MotoFreela', message: csv });
    }
  };

  const money = (v: number, size: number, color?: string) =>
    hide ? (
      <Text style={{ fontSize: size * 0.8, fontWeight: '700', color }}>R$ ••••</Text>
    ) : (
      <Money value={v} size={size} color={color} />
    );

  return (
    <Screen bottomInset={24}>
      <BackHome />
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          Ganhos
        </Text>
        <PillSegment<Periodo>
          label="Período"
          value={periodo}
          onChange={setPeriodo}
          options={[
            { value: 'hoje', label: 'Hoje' },
            { value: 'semana', label: 'Semana' },
            { value: 'mes', label: 'Mês' },
          ]}
        />
      </View>

      <InkCard>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hide ? 'Mostrar valores' : 'Esconder valores'}
          onPress={() => setHide((h) => !h)}
          style={styles.row}
        >
          <Text style={styles.inkLabel}>
            {periodo === 'hoje'
              ? 'Ganhos de hoje'
              : periodo === 'semana'
                ? 'Últimos 7 dias'
                : dayLabel(isoDay(0), { month: 'long' }).replace(/^./, (c) => c.toUpperCase())}
          </Text>
          <Icon name={hide ? 'EyeOff' : 'Eye'} size={15} color="#687269" />
        </Pressable>
        <View style={[styles.row, styles.total]}>
          {entries ? money(stats.total, 40, '#3B463C') : <Skeleton height={40} width={170} />}
          {stats.delta != null && !hide ? (
            <View style={[styles.delta, stats.delta < 0 && styles.deltaDown]}>
              <Text style={[styles.deltaText, stats.delta < 0 && { color: '#FCA5A5' }]}>
                {stats.delta >= 0 ? '+' : ''}
                {stats.delta}%
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.row}>
          <Icon name="Zap" size={14} color="#687269" />
          <Text style={styles.inkStat}>
            <Text style={styles.inkStatStrong}>{stats.entregas}</Text>{' '}
            {stats.entregas === 1 ? 'entrega' : 'entregas'}
          </Text>
          <View style={{ width: 8 }} />
          <Icon name="Clock" size={14} color="#687269" />
          <Text style={styles.inkStat}>
            <Text style={styles.inkStatStrong}>{stats.turnos}</Text>{' '}
            {stats.turnos === 1 ? 'turno' : 'turnos'}
          </Text>
        </View>
        {periodo !== 'hoje' ? (
          <View style={styles.bars} testID="ganhos-barras">
            {stats.bars.map((b, i) => (
              <View key={`${b.label}${i}`} style={styles.barCol}>
                {b.today && b.v > 0 && !hide ? (
                  <Text style={styles.barValue}>{Math.round(b.v)}</Text>
                ) : null}
                <View
                  style={[
                    styles.bar,
                    {
                      height: 14 + (b.v / max) * 58,
                      backgroundColor: b.today ? palette.lime : 'rgba(141,182,0,0.25)',
                    },
                  ]}
                />
                <Text style={[styles.barLabel, b.today && { color: '#3B463C', fontWeight: '700' }]}>
                  {b.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </InkCard>

      <SurfaceCard style={styles.gap}>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="caption" tone="secondary">
              Disponível para saque
            </Text>
            {money(Math.max(0, balance), 26)}
          </View>
          <Tag label="⚡ Pix na hora" tone="limeSoft" />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={pix ? 'Editar chave Pix' : 'Cadastrar chave Pix'}
          onPress={() => router.push('/(onboarding)/pix')}
          style={[styles.pix, { backgroundColor: colors.fill }]}
        >
          <Icon name="KeyRound" size={18} color={colors.text} />
          <View style={styles.flex}>
            <Text variant="caption" tone="secondary">
              Chave Pix{pix ? ` · ${pix.type.toUpperCase()}` : ''}
            </Text>
            <Text style={[styles.pixKey, { color: colors.text }]}>
              {pix?.key_masked ?? 'Nenhuma chave cadastrada'}
            </Text>
          </View>
          <Text style={[styles.link, { color: colors.text }]}>{pix ? 'Editar' : 'Cadastrar'}</Text>
        </Pressable>
        <LimeButton
          label={balance >= 10 ? `Sacar ${brl(available)}` : 'Saque a partir de R$ 10,00'}
          icon="Download"
          disabled={!pix || balance < 10}
          onPress={openAsk}
        />
        <Text variant="caption" tone="secondary" align="center">
          {paidToday
            ? 'Você já sacou hoje: o próximo saque custa R$ 1,50.'
            : 'O primeiro saque do dia é grátis.'}
          {pendingTotal ? ` · pendente ${brl(pendingTotal)}` : ''}
        </Text>
      </SurfaceCard>

      {profile ? (
        <PushPromptCard
          reason="Receba o alerta de nova entrega mesmo com o celular bloqueado."
          onEnable={() => enableWebPush(supabase, profile.id)}
        />
      ) : null}
      <CampaignBanners list={campaigns} />

      <View style={styles.shortcuts}>
        <SurfaceCard
          style={styles.shortcut}
          onPress={() => router.push('/indica')}
          label={`MotoFreela Indica. ${brl(indicaMonth ?? 0)} este mês`}
        >
          <Tile icon="Gift" />
          <View style={styles.flex}>
            <Text style={[styles.shortTitle, { color: colors.text }]} numberOfLines={2}>
              MotoFreela Indica
            </Text>
            <Text
              variant="caption"
              color={indicaMonth ? (dark ? palette.lime : colors.success) : colors.textSecondary}
              numberOfLines={2}
            >
              {indicaMonth ? `${brl(indicaMonth)} este mês` : 'Indique empresas'}
            </Text>
          </View>
        </SurfaceCard>
        <SurfaceCard
          style={styles.shortcut}
          onPress={() => router.push('/perfil-profissional')}
          label="Minha página profissional"
        >
          <Tile icon="Globe" />
          <View style={styles.flex}>
            <Text style={[styles.shortTitle, { color: colors.text }]} numberOfLines={1}>
              Minha página
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {pageStats ? `${pageStats.views} visitas` : 'Seu perfil público'}
            </Text>
          </View>
        </SurfaceCard>
      </View>

      <SectionTitle
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exportar extrato"
            disabled={!entries?.length}
            onPress={() => void exportCsv()}
            style={[styles.row, { opacity: entries?.length ? 1 : 0.4 }]}
          >
            <Icon name="Share" size={16} color={colors.text} />
            <Text style={[styles.link, { color: colors.text }]}>Exportar</Text>
          </Pressable>
        }
      >
        Extrato
      </SectionTitle>
      <View style={styles.chips} accessibilityRole="tablist" accessibilityLabel="Filtrar extrato">
        {(
          [
            { value: 'todos', label: 'Todos' },
            { value: 'servicos', label: 'Serviços' },
            { value: 'indicacoes', label: 'Indicações' },
          ] as { value: Filtro; label: string }[]
        ).map((c) => (
          <Chip
            key={c.value}
            label={c.label}
            selected={filtro === c.value}
            onPress={() => setFiltro(c.value)}
          />
        ))}
      </View>

      <HistoryBar
        selecting={sel.selecting}
        count={sel.count}
        empty={!extrato.rows?.length}
        noun="o extrato"
        hideOnly
        onStart={sel.start}
        onCancel={sel.stop}
        onDelete={async () => {
          const ids = [...sel.selected];
          setHistErr(await hideItems(supabase, 'carteira', ids));
          extrato.drop((x) => ids.includes(x.id));
          sel.stop();
        }}
        onClear={async () => {
          setHistErr(await clearHistory(supabase, ['carteira']));
          sel.stop();
          await extrato.reload();
        }}
      />
      <FormError message={histErr} />

      {extrato.rows === null ? (
        <Skeleton height={200} rounded={24} />
      ) : groups.length || (pending.length && filtro !== 'servicos') ? (
        <>
          {pending.length && filtro !== 'servicos' && !sel.selecting ? (
            <View style={styles.group}>
              <Text variant="caption" tone="secondary">
                A liberar · {signed(pendingTotal)}
              </Text>
              <SurfaceCard style={styles.list}>
                {pending.map((x, i) => (
                  <Row
                    key={x.id}
                    first={i === 0}
                    icon="Gift"
                    tone="limeSoft"
                    title={`${x.kind === 'ajuste' ? 'Ajuste' : 'Comissão'} — ${x.company}`}
                    subtitle={`Pendente até ${dayLabel(x.release_at.slice(0, 10))}`}
                    value={signed(Number(x.amount))}
                    tag={<Tag label="Pendente" tone="warning" />}
                  />
                ))}
              </SurfaceCard>
            </View>
          ) : null}
          {groups.map((g) => (
            <View key={g.day} style={styles.group}>
              <View style={styles.dayHead}>
                <Text style={[styles.dayName, { color: colors.text }]}>{dayName(g.day)}</Text>
                <Text
                  variant="caption"
                  tone="secondary"
                  accessibilityLabel={`${dayName(g.day)} · ${signed(g.items.reduce((t, x) => t + Number(x.amount), 0))}`}
                >
                  {signed(g.items.reduce((t, x) => t + Number(x.amount), 0))}
                </Text>
              </View>
              <SurfaceCard style={styles.list}>
                {g.items.map((x, i) => (
                  <Row
                    key={x.id}
                    first={i === 0}
                    icon={KIND_ICON[x.kind]}
                    tone={x.kind === 'indicacao' ? 'limeSoft' : 'soft'}
                    title={x.description ?? x.kind}
                    subtitle={`${hhmm(x.created_at)}${x.kind === 'indicacao' ? ' · liberada' : ''}`}
                    value={signed(Number(x.amount))}
                    select={sel.selecting ? sel.selected.has(x.id) : undefined}
                    onPress={sel.selecting ? () => sel.toggle(x.id) : undefined}
                    tag={
                      x.kind === 'indicacao' ? (
                        <Tag label="Indicação" tone="limeSoft" />
                      ) : x.order?.type === 'food' ? (
                        <Tag label="Food" tone="lime" />
                      ) : null
                    }
                  />
                ))}
              </SurfaceCard>
            </View>
          ))}
          {extrato.hasMore && !sel.selecting ? (
            <LoadMore
              label="Ver lançamentos anteriores"
              loading={extrato.loading}
              onPress={() => void extrato.loadMore()}
            />
          ) : null}
        </>
      ) : (
        <SurfaceCard>
          <EmptyState
            icon="Wallet"
            title="Sem movimentações"
            description="Suas entregas e turnos concluídos aparecem aqui."
          />
        </SurfaceCard>
      )}

      <Modal
        visible={ask}
        onClose={() => setAsk(false)}
        title="Confirmar saque"
        description={`Para ${pix?.type.toUpperCase() ?? ''} ${pix?.key_masked ?? ''} · Taxa: ${fee ? brl(fee) : 'Grátis'}`}
        icon="Download"
        confirmLabel={busy ? 'Enviando…' : 'Sacar agora'}
        cancelLabel="Cancelar"
        onConfirm={() => void withdraw()}
      >
        <Input
          label="Valor"
          value={amount}
          onChangeText={(t) => setAmount(t.replace(/[^\d,]/g, ''))}
          keyboardType="decimal-pad"
        />
        <FormError message={error} />
      </Modal>
      <Modal
        visible={done !== null}
        onClose={() => setDone(null)}
        title="Pix enviado"
        description={done ?? ''}
        icon="CircleCheck"
        confirmLabel="Fechar"
        onConfirm={() => setDone(null)}
      />
    </Screen>
  );
}

/** Linha do extrato: ícone, título, horário e valor com etiqueta. */
function Row({
  icon,
  tone,
  title,
  subtitle,
  value,
  tag,
  first,
  select,
  onPress,
}: {
  select?: boolean;
  onPress?: () => void;
  icon: (typeof KIND_ICON)[keyof typeof KIND_ICON];
  tone: 'soft' | 'limeSoft';
  title: string;
  subtitle: string;
  value: string;
  tag?: React.ReactNode;
  first: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[styles.item, !first && { borderTopWidth: 1, borderTopColor: colors.border }]}
      accessible
      accessibilityRole={onPress ? 'checkbox' : undefined}
      accessibilityState={select === undefined ? undefined : { checked: select }}
      accessibilityLabel={`${title}, ${subtitle}, ${value}`}
    >
      {select !== undefined ? <SelectCheck on={select} /> : null}
      <Tile icon={icon} tone={tone} />
      <View style={styles.flex}>
        <Text style={[styles.itemTitle, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <View style={styles.itemRight}>
        <Text style={[styles.itemValue, { color: colors.text }]}>{value}</Text>
        {tag}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 10,
  },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.9 },
  inkLabel: { fontSize: 13, color: '#687269' },
  total: { gap: 10, marginTop: 6, marginBottom: 10 },
  delta: {
    backgroundColor: 'rgba(203,250,56,.16)',
    borderRadius: 8,
    paddingHorizontal: 8,
    height: 24,
    justifyContent: 'center',
  },
  deltaDown: { backgroundColor: 'rgba(239,68,68,.18)' },
  deltaText: { color: palette.green, fontSize: 12, fontWeight: '700' },
  inkStat: { color: '#687269', fontSize: 13 },
  inkStatStrong: { color: '#3B463C', fontWeight: '700' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 18, height: 106 },
  barCol: { flex: 1, alignItems: 'center', gap: 6, justifyContent: 'flex-end' },
  bar: { width: '100%', maxWidth: 26, borderRadius: 8 },
  barValue: { color: palette.green, fontSize: 11, fontWeight: '700' },
  barLabel: { color: '#8C928C', fontSize: 11 },
  gap: { gap: 14 },
  pix: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12 },
  pixKey: { fontSize: 14, fontWeight: '700', marginTop: 1 },
  link: { fontSize: 14, fontWeight: '700' },
  shortcuts: { flexDirection: 'row', gap: 10 },
  shortcut: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11 },
  shortTitle: { fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  group: { gap: 8 },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  dayName: { fontSize: 14, fontWeight: '700' },
  list: { padding: 0, overflow: 'hidden' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  itemTitle: { fontSize: 14, fontWeight: '600' },
  itemRight: { alignItems: 'flex-end', gap: 4 },
  itemValue: { fontSize: 14, fontWeight: '700' },
});
