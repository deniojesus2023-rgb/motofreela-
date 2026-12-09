import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fontFamily, palette } from '../tokens';
import { Icon, type IconName } from './Icon';
import { ProgressRing } from './ProgressRing';
import { Skeleton } from './Feedback';
import { HistoryBar, LoadMore, SelectCheck } from './History';
import { Text } from './Text';
import { useTheme } from './theme';

/** Item já montado pela lógica da central (@motofreela/auth · buildNotificationCenter). */
export interface NotificationCenterItem {
  key: string;
  title: string;
  body: string;
  route?: { retirada: string; entrega: string; valor: number; km?: number };
  detail?: { line: string; meta: string; total: number };
  icon: string;
  initials?: string;
  ring?:
    | { mode: 'countdown'; deadline: string; started: string }
    | { mode: 'stage'; progress: number; icon: string };
  actions?: { id: string; label: string; primary?: boolean }[];
  expired?: boolean;
  at: string;
  unread: boolean;
}

export interface NotificationCenterProps<T extends NotificationCenterItem> {
  title?: string;
  /** Restaurante e empresa: "Bella Pizza · aberta". */
  subtitle?: string;
  filters: { key: string; label: string }[];
  filter: string;
  onFilter: (key: string) => void;
  sections: { pending: T[]; today: T[]; earlier: T[]; newToday: number } | null;
  now: number;
  time: (iso: string) => string;
  countdown: (deadline: string) => string;
  onBack: () => void;
  onSettings?: () => void;
  onOpen: (item: T) => void;
  onAction: (item: T, action: string) => Promise<void> | void;
  onMarkAll: () => void;
  /** Aviso para ativar o push, antes da lista. */
  header?: ReactNode;
  /** "Avisos pelo WhatsApp" (cliente e parceiro). */
  footer?: ReactNode;
  /** Excluir avisos escolhidos (modo "Selecionar"). */
  onDelete?: (items: T[]) => Promise<void> | void;
  /** "Limpar": apaga todos os avisos. */
  onClearAll?: () => Promise<void> | void;
  /** Só os avisos que têm registro podem ser excluídos (os pendentes de resposta, não). */
  canDelete?: (item: T) => boolean;
  /** Paginação: mais avisos antigos. */
  hasMore?: boolean;
  onLoadMore?: () => void;
}

interface Colors {
  bg: string;
  card: string;
  fill: string;
  seg: string;
  line: string;
  ink: string;
  muted: string;
  soft: string;
  primaryBg: string;
  primaryFg: string;
  dot: string;
  avatarBg: string;
  avatarFg: string;
}

const LIGHT: Colors = {
  bg: '#FFFFFF',
  card: '#F5F7F3',
  fill: '#FFFFFF',
  seg: '#F5F7F3',
  line: '#EBEEE8',
  ink: '#3B463C',
  muted: '#687269',
  soft: '#9AA19B',
  primaryBg: palette.lime,
  primaryFg: '#3B463C',
  dot: palette.green,
  avatarBg: '#FFFFFF',
  avatarFg: '#3B463C',
};
const DARK: Colors = {
  bg: '#0E110E',
  card: '#1A1F1A',
  fill: '#252B25',
  seg: '#252B25',
  line: '#2A302A',
  ink: '#F2F4F0',
  muted: '#9AA09A',
  soft: '#6B716B',
  primaryBg: palette.lime,
  primaryFg: palette.graphite,
  dot: palette.lime,
  avatarBg: palette.lime,
  avatarFg: palette.graphite,
};

const brl = (v: number) =>
  `R$ ${Number(v ?? 0)
    .toFixed(2)
    .replace('.', ',')}`;

/**
 * Central de notificações 29a–29e (estilo 26c), a mesma para Cliente, Parceiro e Empresa.
 * Grupos em cartões brancos, não lida marcada só por título forte + ponto, ações direto da lista
 * e anel com a contagem ou a etapa.
 */
export function NotificationCenter<T extends NotificationCenterItem>({
  title = 'Notificações',
  subtitle,
  filters,
  filter,
  onFilter,
  sections,
  now,
  time,
  countdown,
  onBack,
  onSettings,
  onOpen,
  onAction,
  onMarkAll,
  header,
  footer,
  onDelete,
  onClearAll,
  canDelete = () => true,
  hasMore,
  onLoadMore,
}: NotificationCenterProps<T>) {
  const { scheme } = useTheme();
  const c = scheme === 'dark' ? DARK : LIGHT;
  const [busy, setBusy] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const all = sections ? [...sections.pending, ...sections.today, ...sections.earlier] : [];
  const toggle = (k: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const empty =
    sections && !sections.pending.length && !sections.today.length && !sections.earlier.length;

  const act = async (item: T, action: string) => {
    setBusy(`${item.key}:${action}`);
    try {
      await onAction(item, action);
    } finally {
      setBusy(null);
    }
  };

  const renderList = (list: T[]) => (
    <View style={[styles.card, { backgroundColor: c.card }]}>
      {list.map((it, i) => (
        <Row
          key={it.key}
          it={it}
          first={i === 0}
          c={c}
          now={now}
          time={time}
          countdown={countdown}
          busy={busy?.startsWith(`${it.key}:`) ? busy.split(':')[1]! : null}
          select={selecting && canDelete(it) ? picked.has(it.key) : undefined}
          onOpen={() => (selecting ? canDelete(it) && toggle(it.key) : onOpen(it))}
          onAction={(a) => void act(it, a)}
        />
      ))}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={styles.top}>
        <Square c={c} icon="ArrowLeft" label="Voltar" onPress={onBack} />
        <View style={styles.topText}>
          <Text style={styles.title} color={c.ink}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} color={c.muted} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {onSettings ? (
          <Square c={c} icon="Settings" label="Preferências de notificação" onPress={onSettings} />
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.segment, { backgroundColor: c.seg }]} accessibilityRole="tablist">
          {filters.map((f) => {
            const on = f.key === filter;
            return (
              <Pressable
                key={f.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => onFilter(f.key)}
                style={[
                  styles.segItem,
                  on && { backgroundColor: c === LIGHT ? '#FFFFFF' : c.card },
                ]}
              >
                <Text style={styles.segText} color={on ? c.ink : c.muted} numberOfLines={1}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {onDelete && onClearAll ? (
          <HistoryBar
            selecting={selecting}
            count={picked.size}
            empty={!all.some(canDelete)}
            noun="as notificações"
            onStart={() => setSelecting(true)}
            onCancel={stopSelecting}
            onDelete={async () => {
              await onDelete(all.filter((x) => picked.has(x.key)));
              stopSelecting();
            }}
            onClear={async () => {
              await onClearAll();
              stopSelecting();
            }}
          />
        ) : null}

        {header}

        {!sections ? (
          <View style={[styles.card, { backgroundColor: c.card }]}>
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.line }]}
              >
                <Skeleton width={40} height={40} rounded={13} />
                <View style={styles.mid}>
                  <Skeleton width={160} height={14} />
                  <Skeleton width={220} height={12} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {empty ? (
          <View style={[styles.card, styles.empty, { backgroundColor: c.card }]}>
            <View style={[styles.emptyIcon, { backgroundColor: palette.lime }]}>
              <Icon name="BellRing" size={20} color={palette.graphite} />
            </View>
            <Text style={styles.emptyText} color={c.muted}>
              Tudo em dia. Avisos novos aparecem aqui.
            </Text>
          </View>
        ) : null}

        {sections?.pending.length ? (
          <>
            <Label c={c}>Precisa de resposta</Label>
            {renderList(sections.pending)}
          </>
        ) : null}

        {sections?.today.length ? (
          <>
            <Label
              c={c}
              right={
                sections.newToday ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={onMarkAll}
                    style={styles.markAll}
                    hitSlop={8}
                  >
                    <Icon name="CheckCheck" size={15} color={c.ink} />
                    <Text style={styles.markAllText} color={c.ink}>
                      Marcar como lidas
                    </Text>
                  </Pressable>
                ) : null
              }
            >
              {sections.newToday
                ? `Hoje · ${sections.newToday} ${sections.newToday === 1 ? 'nova' : 'novas'}`
                : 'Hoje'}
            </Label>
            {renderList(sections.today)}
          </>
        ) : null}

        {sections?.earlier.length ? (
          <>
            <Label c={c}>Anteriores</Label>
            {renderList(sections.earlier)}
          </>
        ) : null}

        {hasMore && onLoadMore && !selecting ? (
          <LoadMore label="Ver notificações anteriores" onPress={onLoadMore} />
        ) : null}

        {footer}
      </ScrollView>
    </SafeAreaView>
  );
}

function Square({
  c,
  icon,
  label,
  onPress,
}: {
  c: Colors;
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.square, { backgroundColor: c.card }]}
    >
      <Icon name={icon} size={20} color={c.ink} />
    </Pressable>
  );
}

function Label({ c, children, right }: { c: Colors; children: string; right?: ReactNode }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label} color={c.muted}>
        {children}
      </Text>
      {right}
    </View>
  );
}

function Row<T extends NotificationCenterItem>({
  it,
  first,
  c,
  now,
  time,
  countdown,
  busy,
  select,
  onOpen,
  onAction,
}: {
  it: T;
  first: boolean;
  c: Colors;
  now: number;
  time: (iso: string) => string;
  countdown: (deadline: string) => string;
  busy: string | null;
  /** Modo "Selecionar": marcado ou não (undefined = fora do modo). */
  select?: boolean;
  onOpen: () => void;
  onAction: (a: string) => void;
}) {
  const ring = it.ring;
  let left: ReactNode;
  if (ring?.mode === 'countdown') {
    const total = new Date(ring.deadline).getTime() - new Date(ring.started).getTime();
    const left_ = new Date(ring.deadline).getTime() - now;
    left = (
      <ProgressRing
        size={40}
        stroke={3.5}
        inset={5}
        progress={total > 0 ? left_ / total : 0}
        centerBg={c.fill}
        accessibilityLabel={`Faltam ${countdown(ring.deadline)}`}
      >
        <Text style={styles.ringText} color={c.ink}>
          {countdown(ring.deadline)}
        </Text>
      </ProgressRing>
    );
  } else if (ring?.mode === 'stage') {
    left = (
      <ProgressRing size={40} stroke={3.5} inset={5} progress={ring.progress} centerBg={c.fill}>
        <Icon name={ring.icon as IconName} size={16} color={c.ink} />
      </ProgressRing>
    );
  } else if (it.initials) {
    left = (
      <View style={[styles.iconBox, { backgroundColor: c.avatarBg }]}>
        <Text style={styles.initials} color={c.avatarFg}>
          {it.initials}
        </Text>
      </View>
    );
  } else {
    left = (
      <View style={[styles.iconBox, { backgroundColor: c.fill }]}>
        <Icon name={it.icon as IconName} size={18} color={c.ink} />
      </View>
    );
  }
  const actions = it.expired ? [] : (it.actions ?? []);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${it.unread ? 'Não lida. ' : ''}${it.title}. ${it.body}`}
      accessibilityState={select === undefined ? undefined : { selected: select }}
      onPress={onOpen}
      style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.line }]}
    >
      {select !== undefined ? <SelectCheck on={select} /> : null}
      {left}
      <View style={styles.mid}>
        <View style={styles.titleRow}>
          <Text style={[styles.itemTitle, { fontWeight: it.unread ? '600' : '500' }]} color={c.ink}>
            {it.title}
          </Text>
          <Text
            style={[styles.time, it.unread && styles.timeBold]}
            color={it.unread ? c.ink : c.soft}
          >
            {time(it.at)}
          </Text>
        </View>
        {it.route ? (
          <View style={styles.route}>
            <View style={styles.routeLine}>
              <Text style={styles.routeLabel} color={c.muted}>
                RETIRADA
              </Text>
              <Text style={styles.routeText} color={c.ink}>
                {it.route.retirada}
              </Text>
            </View>
            <View style={styles.routeLine}>
              <Text style={styles.routeLabel} color={c.muted}>
                ENTREGA
              </Text>
              <Text style={styles.routeText} color={c.ink}>
                {it.route.entrega}
              </Text>
            </View>
            <Text style={styles.money} color={c.ink}>
              {brl(it.route.valor)}
              {it.route.km != null ? (
                <Text style={styles.moneySub} color={c.muted}>
                  {` · ${String(it.route.km).replace('.', ',')} km`}
                </Text>
              ) : null}
            </Text>
          </View>
        ) : null}
        {it.detail ? (
          <View style={styles.route}>
            <Text style={styles.body} color={c.ink}>
              {it.detail.line}
            </Text>
            <Text style={styles.body} color={c.muted}>
              {it.detail.meta} ·{' '}
              <Text style={styles.total} color={c.ink}>
                {brl(it.detail.total)}
              </Text>
            </Text>
          </View>
        ) : null}
        {it.body ? (
          <Text style={styles.body} color={c.muted}>
            {it.body}
          </Text>
        ) : null}
        {it.expired ? (
          <View style={[styles.expired, { backgroundColor: c.fill }]}>
            <Text style={styles.expiredText} color={c.muted}>
              Expirada
            </Text>
          </View>
        ) : null}
        {actions.length ? (
          <View style={styles.actions}>
            {actions.map((a) => (
              <Pressable
                key={a.id}
                accessibilityRole="button"
                accessibilityLabel={`${a.label}: ${it.title}`}
                disabled={!!busy}
                onPress={() => onAction(a.id)}
                style={[
                  styles.btn,
                  { backgroundColor: a.primary ? c.primaryBg : c.fill },
                  busy && busy !== a.id && styles.dim,
                ]}
              >
                {busy === a.id ? (
                  <ActivityIndicator size="small" color={a.primary ? c.primaryFg : c.ink} />
                ) : (
                  <Text style={styles.btnText} color={a.primary ? c.primaryFg : c.ink}>
                    {a.label}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <View style={styles.dotCol}>
        {it.unread ? <View style={[styles.dot, { backgroundColor: c.dot }]} /> : null}
      </View>
    </Pressable>
  );
}

/** Rodapé "Avisos pelo WhatsApp · Ver mensagens simuladas". */
export function NotificationWhatsAppRow({ onPress }: { onPress: () => void }) {
  const { scheme } = useTheme();
  const c = scheme === 'dark' ? DARK : LIGHT;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.wa, { backgroundColor: c.card }]}
    >
      <View style={[styles.iconBox, { backgroundColor: c.fill }]}>
        <Icon name="MessageCircle" size={18} color={c.ink} />
      </View>
      <View style={styles.mid}>
        <Text style={styles.waTitle} color={c.ink}>
          Avisos pelo WhatsApp
        </Text>
        <Text style={styles.waSub} color={c.muted}>
          Ver mensagens simuladas
        </Text>
      </View>
      <Icon name="ChevronRight" size={18} color={c.soft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 14,
  },
  topText: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontFamily: fontFamily.display, fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { fontSize: 12 },
  square: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { gap: 12, paddingHorizontal: 20, paddingBottom: 40 },
  segment: { flexDirection: 'row', gap: 3, padding: 3, borderRadius: 13 },
  segItem: {
    flex: 1,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segText: { fontSize: 13, fontWeight: '600' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.72 },
  markAll: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  markAllText: { fontSize: 13, fontWeight: '600' },
  card: { borderRadius: 22, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 11, paddingHorizontal: 14 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: fontFamily.display, fontSize: 13, fontWeight: '700' },
  ringText: { fontSize: 11, fontWeight: '700' },
  mid: { flex: 1, minWidth: 0, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  itemTitle: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 18 },
  time: { fontSize: 12 },
  timeBold: { fontWeight: '600' },
  body: { fontSize: 13, lineHeight: 18 },
  route: { gap: 3 },
  routeLine: { flexDirection: 'row', gap: 6 },
  routeLabel: {
    width: 64,
    flexShrink: 0,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.44,
    paddingTop: 1,
  },
  routeText: { flex: 1, fontSize: 13, lineHeight: 18 },
  money: { fontFamily: fontFamily.display, fontSize: 16, fontWeight: '700', paddingTop: 2 },
  moneySub: { fontFamily: fontFamily.body, fontSize: 12, fontWeight: '400' },
  total: { fontSize: 13, fontWeight: '700' },
  expired: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  expiredText: { fontSize: 11, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 7 },
  btn: {
    height: 32,
    minWidth: 72,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '600' },
  dim: { opacity: 0.5 },
  dotCol: { width: 8, paddingTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 999 },
  empty: { alignItems: 'center', gap: 12, padding: 24 },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  wa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
  },
  waTitle: { fontSize: 14, fontWeight: '500' },
  prefRow: { alignItems: 'center' },
  track: { width: 44, height: 26, borderRadius: 999, padding: 3, justifyContent: 'center' },
  knob: { width: 20, height: 20, borderRadius: 999 },
  knobOn: { alignSelf: 'flex-end' },
  waSub: { fontSize: 12 },
});

export interface NotificationPrefOption {
  key: string;
  title: string;
  subtitle: string;
  icon: string;
}

/**
 * Preferências de notificação (engrenagem da central): liga/desliga o aviso no celular por tipo.
 * O aviso continua aparecendo na central; só o push deixa de tocar.
 */
export function NotificationPrefsScreen({
  options,
  values,
  onChange,
  onBack,
  header,
}: {
  options: NotificationPrefOption[];
  values: Record<string, boolean>;
  onChange: (key: string, on: boolean) => void;
  onBack: () => void;
  header?: ReactNode;
}) {
  const { scheme } = useTheme();
  const c = scheme === 'dark' ? DARK : LIGHT;
  return (
    <SafeAreaView edges={['top']} style={[styles.screen, { backgroundColor: c.bg }]}>
      <View style={styles.top}>
        <Square c={c} icon="ArrowLeft" label="Voltar" onPress={onBack} />
        <View style={styles.topText}>
          <Text style={styles.title} color={c.ink}>
            Preferências
          </Text>
          <Text style={styles.subtitle} color={c.muted}>
            Avisos no celular
          </Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {header}
        <View style={[styles.card, { backgroundColor: c.card }]}>
          {options.map((o, i) => {
            const on = values[o.key] !== false;
            return (
              <Pressable
                key={o.key}
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${o.title}. ${o.subtitle}`}
                onPress={() => onChange(o.key, !on)}
                style={[
                  styles.row,
                  styles.prefRow,
                  i > 0 && { borderTopWidth: 1, borderTopColor: c.line },
                ]}
              >
                <View style={[styles.iconBox, { backgroundColor: c.fill }]}>
                  <Icon name={o.icon as IconName} size={18} color={c.ink} />
                </View>
                <View style={styles.mid}>
                  <Text style={styles.waTitle} color={c.ink}>
                    {o.title}
                  </Text>
                  <Text style={styles.waSub} color={c.muted}>
                    {o.subtitle}
                  </Text>
                </View>
                <View
                  style={[
                    styles.track,
                    {
                      backgroundColor: on
                        ? scheme === 'dark'
                          ? palette.lime
                          : palette.green
                        : c.line,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.knob,
                      on ? styles.knobOn : null,
                      { backgroundColor: on && scheme === 'dark' ? palette.graphite : '#FFFFFF' },
                    ]}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.body} color={c.muted}>
          Os avisos desligados continuam aparecendo em Notificações; só deixam de tocar no celular.
          Avisos da sua conta, como aprovação de cadastro, sempre chegam.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
