import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { clearHistory, fetchHidden, hideItems, useAuth, useSelection } from '@motofreela/auth';
import { channelName, rpcMessage } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import {
  Button,
  FormError,
  HistoryBar,
  LoadMore,
  SelectCheck,
  Icon,
  Skeleton,
  Text,
  BOTTOM_TAB_BAR_CLEARANCE,
} from '@motofreela/ui/native';
import { CH, ChatAvatar, SquareButton, StageRing, listTime, orderStage } from '../../src/ChatKit';
import { foodPhoto } from '../../src/food';
import { screenTitle } from '../../src/visual';

export interface Conversation {
  thread_id: string;
  kind: 'entrega' | 'food' | 'suporte' | 'turno';
  ref_id: string;
  title: string;
  avatar_url: string | null;
  logo_path: string | null;
  code: string | null;
  status: string;
  subject: string | null;
  items: string | null;
  last_body: string | null;
  last_at: string | null;
  last_mine: boolean;
  last_read: boolean;
  last_photo: boolean;
  unread: number;
  active: boolean;
  read_only: boolean;
  sort_at: string;
}

/** Conversas encerradas por página. */
const PAST_PAGE = 20;

type Filter = 'todas' | 'entregas' | 'food' | 'suporte';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'todas', label: 'Todas' },
  { key: 'entregas', label: 'Entregas' },
  { key: 'food', label: 'Food' },
  { key: 'suporte', label: 'Suporte' },
];

const match = (c: Conversation, f: Filter) =>
  f === 'todas' ||
  (f === 'entregas' && (c.kind === 'entrega' || c.kind === 'turno')) ||
  (f === 'food' && c.kind === 'food') ||
  (f === 'suporte' && c.kind === 'suporte');

/** Para onde a conversa leva. */
export function conversationHref(c: Pick<Conversation, 'kind' | 'ref_id'>) {
  switch (c.kind) {
    case 'food':
      return { pathname: '/food/chat/[id]', params: { id: c.ref_id } } as const;
    case 'suporte':
      return { pathname: '/suporte/[id]', params: { id: c.ref_id } } as const;
    case 'turno':
      return { pathname: '/turno/chat/[id]', params: { id: c.ref_id } } as const;
    default:
      return { pathname: '/pedido/chat/[id]', params: { id: c.ref_id } } as const;
  }
}

/** 28a · Lista de conversas: em andamento e anteriores, filtro por tipo e busca. */
export default function Mensagens() {
  const { client, profile } = useAuth();
  const [list, setList] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('todas');
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sel = useSelection<string>();
  const [pastLimit, setPastLimit] = useState(PAST_PAGE);

  const load = useCallback(async () => {
    const [{ data, error: e }, hidden] = await Promise.all([
      client.rpc('my_conversations'),
      fetchHidden(client, 'conversa'),
    ]);
    if (e) return setError(rpcMessage(e));
    setError(null);
    // Conversas que a pessoa tirou da lista (as em andamento sempre aparecem).
    const all = (data as unknown as Conversation[]) ?? [];
    setList(
      all.filter(
        (c) =>
          c.active ||
          (!hidden.ids.has(c.thread_id) &&
            !(hidden.clearedAt && Date.parse(c.sort_at) <= Date.parse(hidden.clearedAt))),
      ),
    );
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Mensagem nova ou mudança de etapa: recarrega (agrupado).
  useEffect(() => {
    if (!profile?.id) return;
    const soon = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void load(), 400);
    };
    const ch = client
      .channel(channelName(`conversas-${profile.id}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, soon)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, soon)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'food_orders' }, soon)
      .subscribe();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      void client.removeChannel(ch);
    };
  }, [client, profile?.id, load]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (list ?? []).filter(
      (c) =>
        match(c, filter) &&
        (!term ||
          [c.title, c.last_body, c.code, c.subject, c.items]
            .filter(Boolean)
            .some((s) => String(s).toLowerCase().includes(term))),
    );
  }, [list, filter, q]);
  const active = shown.filter((c) => c.active);
  const pastAll = shown.filter((c) => !c.active);
  const past = pastAll.slice(0, pastLimit);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.title} color={CH.ink}>
          Mensagens
        </Text>
        <SquareButton
          icon={searching ? 'X' : 'Search'}
          label={searching ? 'Fechar busca' : 'Buscar conversa'}
          onPress={() => {
            setSearching((s) => !s);
            setQ('');
          }}
        />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {searching ? (
          <View style={styles.search}>
            <Icon name="Search" size={18} color={CH.muted} />
            <TextInput
              autoFocus
              value={q}
              onChangeText={setQ}
              placeholder="Buscar por nome ou mensagem"
              placeholderTextColor={CH.soft}
              accessibilityLabel="Buscar conversa"
              style={styles.searchInput}
            />
          </View>
        ) : null}

        <View style={styles.segment} accessibilityRole="tablist">
          {FILTERS.map((f) => {
            const on = f.key === filter;
            return (
              <Pressable
                key={f.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(f.key)}
                style={[styles.segItem, on && styles.segOn]}
              >
                <Text style={styles.segText} color={on ? CH.ink : '#5E625E'}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <HistoryBar
          selecting={sel.selecting}
          count={sel.count}
          empty={!pastAll.length}
          noun="as conversas"
          hideOnly
          onStart={sel.start}
          onCancel={sel.stop}
          onDelete={async () => {
            const ids = [...sel.selected];
            setError(await hideItems(client, 'conversa', ids));
            setList((l) => l?.filter((c) => !ids.includes(c.thread_id)) ?? l);
            sel.stop();
          }}
          onClear={async () => {
            setError(await clearHistory(client, ['conversa']));
            sel.stop();
            await load();
          }}
        />

        {error ? (
          <View style={styles.card}>
            <View style={styles.errorBox}>
              <FormError message={error} />
              <Button
                label="Tentar de novo"
                variant="outline"
                size="sm"
                onPress={() => void load()}
              />
            </View>
          </View>
        ) : null}

        {!list && !error ? (
          <View style={styles.card}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.row, i > 0 && styles.rowLine]}>
                <Skeleton width={48} height={48} rounded={16} />
                <View style={styles.rowText}>
                  <Skeleton width={120} height={14} />
                  <Skeleton width={200} height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {list && !shown.length && !error ? (
          <View style={[styles.card, styles.empty]}>
            <View style={styles.emptyIcon}>
              <Icon name="MessageCircle" size={22} color={CH.ink} />
            </View>
            <Text style={styles.emptyText} color={CH.muted}>
              {q || filter !== 'todas'
                ? 'Nenhuma conversa encontrada.'
                : 'Nenhuma conversa ainda. Elas aparecem quando você faz um pedido.'}
            </Text>
          </View>
        ) : null}

        {active.length ? (
          <>
            <Text style={styles.label} color={CH.muted}>
              Em andamento
            </Text>
            <View style={styles.card}>
              {active.map((c, i) => (
                <Row key={c.thread_id} c={c} first={i === 0} />
              ))}
            </View>
          </>
        ) : null}

        {past.length ? (
          <>
            <Text style={styles.label} color={CH.muted}>
              Anteriores
            </Text>
            <View style={styles.card}>
              {past.map((c, i) => (
                <Row
                  key={c.thread_id}
                  c={c}
                  first={i === 0}
                  select={sel.selecting ? sel.selected.has(c.thread_id) : undefined}
                  onSelect={() => sel.toggle(c.thread_id)}
                />
              ))}
            </View>
            {pastAll.length > past.length && !sel.selecting ? (
              <LoadMore
                label="Ver conversas anteriores"
                onPress={() => setPastLimit((n) => n + PAST_PAGE)}
              />
            ) : null}
          </>
        ) : null}

        {list && list.length ? (
          <View style={styles.foot}>
            <Icon name="Clock" size={14} color={CH.muted} />
            <Text style={styles.footText} color={CH.muted}>
              As conversas ficam abertas até 24 h após a entrega
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  c,
  first,
  select,
  onSelect,
}: {
  c: Conversation;
  first: boolean;
  /** Modo "Selecionar" (só conversas encerradas). */
  select?: boolean;
  onSelect?: () => void;
}) {
  const unread = c.unread > 0;
  const body = c.last_photo ? '📷 Foto' : (c.last_body ?? '');
  const preview = c.last_at
    ? `${c.last_mine ? 'Você: ' : ''}${body}`
    : c.kind === 'food'
      ? (c.items ?? 'Fale com a loja sobre o seu pedido')
      : 'Fale com o motoboy sobre a entrega';
  const isDelivery = c.kind === 'entrega' || c.kind === 'turno';
  const stage = c.kind === 'entrega' ? orderStage('entrega', c.status) : null;

  const avatar =
    c.kind === 'suporte' ? (
      <ChatAvatar name={c.title} size={48} tone="limao" symbol />
    ) : c.active && stage ? (
      <StageRing size={48} progress={stage.progress}>
        <Icon name="Bike" size={18} color={CH.ink} />
      </StageRing>
    ) : (
      <ChatAvatar
        name={c.title}
        size={48}
        url={c.kind === 'food' ? foodPhoto(c.logo_path) : c.avatar_url}
      />
    );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${c.title}. ${preview}${unread ? `. ${c.unread} não lida${c.unread > 1 ? 's' : ''}` : ''}`}
      accessibilityState={select === undefined ? undefined : { selected: select }}
      onPress={() => (select !== undefined ? onSelect?.() : router.push(conversationHref(c)))}
      style={[styles.row, !first && styles.rowLine]}
    >
      {select !== undefined ? <SelectCheck on={select} /> : null}
      {avatar}
      <View style={styles.rowText}>
        <View style={styles.nameRow}>
          <Text style={styles.name} color={CH.ink} numberOfLines={1}>
            {c.title}
          </Text>
          {c.active && (isDelivery || c.kind === 'food') ? (
            <View style={[styles.chip, isDelivery ? styles.chipLime : styles.chipGray]}>
              <Text style={styles.chipText} color={isDelivery ? CH.limeInk : CH.body}>
                {isDelivery ? (c.kind === 'turno' ? 'Turno' : 'Entrega') : 'Food'}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[styles.preview, unread && styles.previewBold]}
          color={unread ? CH.ink : CH.muted}
          numberOfLines={1}
        >
          {preview}
        </Text>
      </View>
      <View style={styles.side}>
        {c.last_at ? (
          <Text style={[styles.time, unread && styles.timeBold]} color={unread ? CH.ink : CH.soft}>
            {listTime(c.last_at)}
          </Text>
        ) : null}
        {unread ? (
          <View style={styles.count}>
            <Text style={styles.countText} color={CH.lime}>
              {c.unread > 99 ? '99+' : c.unread}
            </Text>
          </View>
        ) : c.last_mine ? (
          <Icon
            name={c.last_read ? 'CheckCheck' : 'Check'}
            size={16}
            color={c.last_read ? CH.read : CH.soft}
          />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: CH.bg },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 14,
  },
  title: screenTitle,
  content: { gap: 16, paddingHorizontal: 20, paddingBottom: BOTTOM_TAB_BAR_CLEARANCE },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: CH.card,
  },
  searchInput: {
    flex: 1,
    height: 46,
    fontFamily: fontFamily.body,
    fontSize: 14,
    color: CH.ink,
    outlineWidth: 0,
  },
  segment: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 13, backgroundColor: CH.pill },
  segItem: {
    flex: 1,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segOn: { backgroundColor: CH.card },
  segText: { fontSize: 13, fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.72 },
  card: {
    borderRadius: 22,
    backgroundColor: CH.card,
    borderWidth: 1,
    borderColor: CH.line,
    overflow: 'hidden',
  },
  errorBox: { padding: 16, gap: 10, alignItems: 'flex-start' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rowLine: { borderTopWidth: 1, borderTopColor: CH.line },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  chipLime: { backgroundColor: CH.limeSoft },
  chipGray: { backgroundColor: CH.fill },
  chipText: { fontSize: 11, fontWeight: '600' },
  preview: { fontSize: 13, lineHeight: 17.5 },
  previewBold: { fontWeight: '500' },
  side: { alignItems: 'flex-end', gap: 6 },
  time: { fontSize: 12 },
  timeBold: { fontWeight: '600' },
  count: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 999,
    backgroundColor: CH.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontSize: 11, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 12, padding: 24 },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: CH.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  footText: { fontSize: 12 },
});
