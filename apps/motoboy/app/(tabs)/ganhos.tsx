import { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { formatDateTime } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormError,
  Icon,
  Input,
  ListGroup,
  ListItem,
  Modal,
  PushPromptCard,
  playSound,
  Screen,
  SectionLabel,
  Segmented,
  Skeleton,
  PARTNER_TAB_BAR_CLEARANCE,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { CampaignBanners } from '../../src/CampaignBanner';
import { useCampaigns } from '../../src/campaigns';
import { enableWebPush } from '../../src/push';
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
type Filtro = 'todos' | 'servicos' | 'indicacoes';
type Pending = { id: string; company: string; kind: string; amount: number; release_at: string };

/** 07 · Ganhos: período, saldo, saque via Pix e extrato. */
export default function Ganhos() {
  const { profile } = useAuth();
  const { colors, scheme } = useTheme();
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

  const load = useCallback(async () => {
    if (!profile) return;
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
  }, [profile]);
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
    const inP = (x: Entry) => {
      const d = localDay(x.created_at);
      return periodo === 'hoje'
        ? d === today
        : periodo === 'semana'
          ? d >= weekDays[0]!
          : d.startsWith(monthPrefix);
    };
    const sel = earn.filter(inP);
    const bars =
      periodo === 'mes'
        ? Array.from({ length: 5 }, (_, w) => {
            const from = `${monthPrefix}-${String(w * 7 + 1).padStart(2, '0')}`;
            const to = `${monthPrefix}-${String(Math.min(w * 7 + 7, 31)).padStart(2, '0')}`;
            return {
              label: `${w * 7 + 1}–${Math.min(w * 7 + 7, 31)}`,
              v: earn
                .filter((x) => localDay(x.created_at) >= from && localDay(x.created_at) <= to)
                .reduce((s, x) => s + Number(x.amount), 0),
            };
          })
        : weekDays.map((d) => ({
            label: dayLabel(d, { weekday: 'narrow' }).toUpperCase(),
            v: earn
              .filter((x) => localDay(x.created_at) === d)
              .reduce((s, x) => s + Number(x.amount), 0),
            today: d === today,
          }));
    return {
      total: sel.reduce((s, x) => s + Number(x.amount), 0),
      entregas: sel.filter((x) => x.order_id).length,
      turnos: sel.filter((x) => x.shift_id).length,
      bars,
    };
  }, [entries, periodo]);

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

  return (
    <Screen bottomInset={PARTNER_TAB_BAR_CLEARANCE}>
      <Text variant="title1" style={{ marginTop: 8 }}>
        Ganhos
      </Text>
      {profile ? (
        <PushPromptCard
          reason="Receba o alerta de nova entrega mesmo com o celular bloqueado."
          onEnable={() => enableWebPush(supabase, profile.id)}
        />
      ) : null}
      <CampaignBanners list={campaigns} />
      <Segmented
        accessibilityLabel="Período"
        value={periodo}
        onChange={setPeriodo}
        options={[
          { value: 'hoje', label: 'Hoje' },
          { value: 'semana', label: 'Semana' },
          { value: 'mes', label: 'Mês' },
        ]}
      />
      <Card tone="ink">
        <Text variant="caption" color="#BEC2BE">
          {periodo === 'hoje'
            ? 'Ganhos de hoje'
            : periodo === 'semana'
              ? 'Últimos 7 dias'
              : dayLabel(isoDay(0), { month: 'long' }).replace(/^./, (c) => c.toUpperCase())}
        </Text>
        {entries ? (
          <Text variant="display" color="#FFFFFF">
            {brl(stats.total)}
          </Text>
        ) : (
          <Skeleton height={36} width={160} />
        )}
        <Text variant="small" color="#BEC2BE">
          {stats.entregas} {stats.entregas === 1 ? 'entrega' : 'entregas'}
          {stats.turnos ? ` · ${stats.turnos} ${stats.turnos === 1 ? 'turno' : 'turnos'}` : ''}
        </Text>
        {periodo !== 'hoje' ? (
          <View style={styles.bars}>
            {stats.bars.map((b, i) => (
              <View key={`${b.label}${i}`} style={styles.barCol}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: 8 + (b.v / max) * 72,
                      backgroundColor: 'today' in b && b.today ? palette.lime : '#3A413A',
                    },
                  ]}
                />
                <Text variant="caption" color="#9AA09A">
                  {b.label}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>

      <Card>
        <View style={styles.row}>
          <View style={styles.flex}>
            <Text variant="caption" tone="secondary">
              Disponível para saque
            </Text>
            <Text variant="title1">{brl(Math.max(0, balance))}</Text>
          </View>
          <Badge label="Pix na hora" tone="limeSoft" icon="Zap" />
        </View>
        {pending.length ? (
          <View style={styles.row}>
            <Text variant="small" tone="secondary" style={styles.flex}>
              Pendente: {brl(pending.reduce((t, x) => t + Number(x.amount), 0))} (fora do saldo)
            </Text>
            <Text variant="caption" tone="secondary">
              Inclui indicações liberadas
            </Text>
          </View>
        ) : null}
        <View style={[styles.row, styles.pix, { borderColor: colors.border }]}>
          <Icon name="KeyRound" size={18} color={colors.text} />
          <View style={styles.flex}>
            <Text variant="small" tone="secondary">
              Chave Pix{pix ? ` · ${pix.type.toUpperCase()}` : ''}
            </Text>
            <Text variant="bodyStrong">{pix?.key_masked ?? 'Nenhuma chave cadastrada'}</Text>
          </View>
          <Button
            label={pix ? 'Editar' : 'Cadastrar'}
            variant="ghost"
            size="sm"
            onPress={() => router.push('/(onboarding)/pix')}
          />
        </View>
        <Button
          label={balance >= 10 ? `Sacar ${brl(available)}` : 'Saque a partir de R$ 10,00'}
          iconLeft="Download"
          disabled={!pix || balance < 10}
          onPress={openAsk}
        />
        <Text variant="caption" tone="secondary" align="center">
          {paidToday
            ? 'Você já sacou hoje: o próximo saque custa R$ 1,50.'
            : 'O primeiro saque do dia é grátis.'}
        </Text>
      </Card>

      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <View style={styles.shortcuts}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`MotoFreela Indica. Indique empresas e ganhe comissões. ${brl(indicaMonth ?? 0)} este mês`}
            onPress={() => router.push('/indica')}
            style={[
              styles.shortcut,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Minha página profissional"
            onPress={() => router.push('/perfil-profissional')}
            style={[
              styles.shortcut,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Icon name="Globe" size={20} color={colors.text} />
            <Text variant="small" style={styles.bold}>
              Minha página profissional
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={2}>
              Mostre seu trabalho e receba chamados
            </Text>
          </Pressable>
        </View>
        <SectionLabel>Extrato</SectionLabel>
        <Button
          label="Exportar"
          variant="ghost"
          size="sm"
          iconLeft="Share2"
          disabled={!entries?.length}
          onPress={() => void exportCsv()}
        />
      </View>
      <Segmented<Filtro>
        accessibilityLabel="Filtrar extrato"
        value={filtro}
        onChange={setFiltro}
        options={[
          { value: 'todos', label: 'Todos' },
          { value: 'servicos', label: 'Serviços' },
          { value: 'indicacoes', label: 'Indicações' },
        ]}
      />
      {entries === null ? (
        <Skeleton height={200} rounded={18} />
      ) : entries.length || pending.length ? (
        <ListGroup>
          {filtro !== 'servicos'
            ? pending.map((x) => (
                <ListItem
                  key={x.id}
                  icon="Gift"
                  title={`${x.kind === 'ajuste' ? 'Ajuste de indicação' : 'Comissão de indicação'} — ${x.company}`}
                  subtitle={`Pendente até ${dayLabel(x.release_at.slice(0, 10))}`}
                  value={`${Number(x.amount) > 0 ? '+ ' : '− '}${brl(Math.abs(Number(x.amount)))}`}
                  right={<Badge label="Pendente" tone="neutral" />}
                />
              ))
            : null}
          {entries
            .filter((x) =>
              filtro === 'todos'
                ? true
                : filtro === 'indicacoes'
                  ? x.kind === 'indicacao'
                  : x.kind !== 'indicacao',
            )
            .slice(0, 40)
            .map((x) => (
              <ListItem
                key={x.id}
                icon={KIND_ICON[x.kind]}
                title={x.description ?? x.kind}
                subtitle={`${formatDateTime(new Date(x.created_at))}${x.kind === 'indicacao' ? ' · liberada' : ''}`}
                value={`${Number(x.amount) > 0 ? '+ ' : '− '}${brl(Math.abs(Number(x.amount)))}`}
                right={
                  x.kind === 'indicacao' ? (
                    <Badge label="Indicação" tone="limeSoft" />
                  ) : x.order?.type === 'food' ? (
                    <Badge
                      label="Food"
                      tone={scheme === 'dark' ? 'lime' : 'dark'}
                      icon="UtensilsCrossed"
                    />
                  ) : undefined
                }
              />
            ))}
        </ListGroup>
      ) : (
        <Card>
          <EmptyState
            icon="Wallet"
            title="Sem movimentações"
            description="Suas entregas e turnos concluídos aparecem aqui."
          />
        </Card>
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

const styles = StyleSheet.create({
  shortcuts: { flexDirection: 'row', gap: 8, marginTop: 8 },
  bold: { fontWeight: '700' },
  shortcut: { flex: 1, gap: 6, padding: 14, borderRadius: 18, borderWidth: 1, minHeight: 96 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 14, height: 100 },
  barCol: { flex: 1, alignItems: 'center', gap: 4, justifyContent: 'flex-end' },
  bar: { width: '70%', borderRadius: 6 },
  pix: { borderWidth: 1, borderRadius: 14, padding: 12, marginVertical: 12 },
});
