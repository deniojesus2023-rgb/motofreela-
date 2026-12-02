import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import {
  type ChatMessage,
  type ChatPhoto,
  useAuth,
  useChatPhoto,
  useOrderChat,
} from '@motofreela/auth';
import type { ChatKind } from '@motofreela/db';
import { fontFamily, palette } from '@motofreela/ui';
import {
  BottomSheet,
  ChatImage,
  Icon,
  LogoSymbol,
  ProgressRing,
  Text,
  playSound,
  type IconName,
} from '@motofreela/ui/native';
import { supabase } from './supabase';

/** Cores das Mensagens (estilo 26c). */
export const CH = {
  bg: '#F7F7F5',
  card: '#FFFFFF',
  line: '#F0F2EE',
  border: '#EEF0EC',
  chipBorder: '#E3E7E0',
  fill: '#F3F4F1',
  pill: '#ECEEEA',
  muted: '#747974',
  soft: '#9CA09C',
  body: '#3D413D',
  ink: palette.graphite,
  lime: palette.lime,
  limeSoft: '#EDF8D2',
  limeInk: '#3F5200',
  read: '#16A34A',
};

// ─── Etapas do pedido (anel) ────────────────────────────────────────────────
const DELIVERY: Record<string, [number, string]> = {
  pendente: [0, 'Agendado'],
  buscando: [0, 'Procurando motoboy'],
  aceita: [1, 'Motoboy a caminho'],
  a_caminho_retirada: [1, 'Indo para a retirada'],
  coletado: [2, 'Coletado'],
  em_transito: [3, 'A caminho'],
  entregue: [4, 'Entregue'],
  cancelada: [0, 'Cancelado'],
  sem_profissionais: [0, 'Sem motoboys'],
};
const FOOD: Record<string, [number, string]> = {
  novo: [1, 'Aguardando a loja'],
  aceito: [2, 'Aceito'],
  em_preparo: [2, 'Em preparo'],
  pronto: [3, 'Pronto'],
  coletado: [4, 'Saiu para entrega'],
  em_transito: [4, 'Saiu para entrega'],
  entregue: [5, 'Entregue'],
  recusado: [0, 'Recusado'],
  cancelado: [0, 'Cancelado'],
};
export const DELIVERY_TOTAL = 4;
export const FOOD_TOTAL = 5;

/** Etapa atual / total e o nome da etapa. */
export function orderStage(kind: 'entrega' | 'food', status: string) {
  const [step, label] = (kind === 'food' ? FOOD : DELIVERY)[status] ?? [0, status];
  const total = kind === 'food' ? FOOD_TOTAL : DELIVERY_TOTAL;
  return { step, total, label, progress: step / total };
}

// ─── Datas ──────────────────────────────────────────────────────────────────
const dayKey = (d: Date) => d.toLocaleDateString('pt-BR');
export const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** "Hoje", "Ontem" ou "12/11". */
export function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(Date.now() - 86_400_000);
  if (dayKey(d) === dayKey(today)) return 'Hoje';
  if (dayKey(d) === dayKey(y)) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

/** Hora na lista: "19:32" hoje, "Ontem", dia da semana na semana, senão "12/11". */
export function listTime(iso: string) {
  const d = new Date(iso);
  const label = dayLabel(iso);
  if (label === 'Hoje') return hhmm(iso);
  if (label === 'Ontem') return label;
  if (Date.now() - d.getTime() < 6 * 86_400_000) {
    const w = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  return label;
}

// ─── Linha do tempo: mensagens + eventos do pedido ──────────────────────────
export interface ChatEvent {
  id: string;
  at: string;
  text: string;
  icon: IconName;
}
export type TimelineEntry =
  | { type: 'day'; id: string; label: string }
  | { type: 'msg'; id: string; m: ChatMessage }
  | { type: 'event'; id: string; e: ChatEvent }
  | { type: 'node'; id: string; at: string; node: ReactNode };

export function buildTimeline(
  messages: ChatMessage[],
  events: ChatEvent[],
  extra: { id: string; at: string; node: ReactNode }[] = [],
): TimelineEntry[] {
  const all: { at: string; e: TimelineEntry }[] = [
    ...messages.map((m) => ({
      at: m.created_at,
      e: { type: 'msg', id: m.id, m } as TimelineEntry,
    })),
    ...events.map((e) => ({ at: e.at, e: { type: 'event', id: e.id, e } as TimelineEntry })),
    ...extra.map((x) => ({ at: x.at, e: { type: 'node', ...x } as TimelineEntry })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const out: TimelineEntry[] = [];
  let last = '';
  for (const it of all) {
    const k = dayKey(new Date(it.at));
    if (k !== last) {
      out.push({ type: 'day', id: `day-${k}`, label: dayLabel(it.at) });
      last = k;
    }
    out.push(it.e);
  }
  return out;
}

// ─── Fotos ──────────────────────────────────────────────────────────────────
/** Escolhe uma foto (câmera ou galeria) e reduz para no máx. 1600 px. */
export async function pickChatPhoto(source: 'camera' | 'galeria'): Promise<ChatPhoto | null> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted)
    throw new Error(
      source === 'camera'
        ? 'Permita o uso da câmera para tirar a foto.'
        : 'Permita o acesso às fotos para enviar uma imagem.',
    );
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  const res =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
  const a = res.canceled ? null : res.assets[0];
  if (!a) return null;
  try {
    const big = Math.max(a.width ?? 0, a.height ?? 0) > 1600;
    const out = await manipulateAsync(
      a.uri,
      big
        ? [{ resize: (a.width ?? 0) >= (a.height ?? 0) ? { width: 1600 } : { height: 1600 } }]
        : [],
      { compress: 0.6, format: SaveFormat.JPEG },
    );
    return { uri: out.uri, mimeType: 'image/jpeg' };
  } catch {
    return { uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg' };
  }
}

function PhotoView({ path }: { path: string }) {
  return <ChatImage uri={useChatPhoto(supabase, path)} size={190} />;
}

// ─── Peças ──────────────────────────────────────────────────────────────────
/** Botão quadrado branco de 42 px (voltar, buscar, anexar). */
export function SquareButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.square}
    >
      <Icon name={icon} size={20} color={CH.ink} />
    </Pressable>
  );
}

/** Avatar de 42/48 px: foto, iniciais, símbolo ou ícone. */
export function ChatAvatar({
  name,
  url,
  size = 42,
  tone = 'claro',
  symbol,
}: {
  name: string;
  url?: string | null;
  size?: number;
  tone?: 'claro' | 'escuro' | 'limao' | 'branco';
  symbol?: boolean;
}) {
  const initials = name
    .replace(/[^\p{L}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
  const bg = { claro: CH.fill, escuro: CH.ink, limao: CH.lime, branco: CH.card }[tone];
  const box = {
    width: size,
    height: size,
    borderRadius: size >= 48 ? 16 : 14,
    backgroundColor: bg,
  };
  if (url)
    return (
      <Image
        source={{ uri: url }}
        style={[box, styles.avatarImg]}
        accessibilityIgnoresInvertColors
      />
    );
  return (
    <View style={[box, styles.avatar]}>
      {symbol ? (
        <LogoSymbol size={size * 0.5} on={tone === 'limao' ? 'limao' : 'claro'} />
      ) : (
        <Text style={styles.avatarText} color={tone === 'escuro' ? CH.lime : CH.ink}>
          {initials || '·'}
        </Text>
      )}
    </View>
  );
}

/** Cabeçalho das conversas: voltar, avatar, nome, linha de apoio e ação à direita. */
export function ChatHeader({
  onBack,
  avatar,
  title,
  subtitle,
  right,
}: {
  onBack: () => void;
  avatar: ReactNode;
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <SquareButton icon="ArrowLeft" label="Voltar" onPress={onBack} />
      {avatar}
      <View style={styles.headerText}>
        <Text style={styles.headerTitle} color={CH.ink} numberOfLines={1}>
          {title}
        </Text>
        {typeof subtitle === 'string' ? (
          <Text style={styles.headerSub} color={CH.muted} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {right}
    </View>
  );
}

/** Anel do pedido: etapa atual sobre o total. */
export function StageRing({
  size,
  progress,
  children,
  lime,
}: {
  size: number;
  progress: number;
  children: ReactNode;
  lime?: boolean;
}) {
  return (
    <ProgressRing
      size={size}
      stroke={4}
      inset={6}
      progress={progress}
      centerBg={lime ? CH.lime : CH.fill}
    >
      {children}
    </ProgressRing>
  );
}

function DaySep({ label }: { label: string }) {
  return (
    <Text style={styles.day} color={CH.muted}>
      {label}
    </Text>
  );
}

export function EventPill({ e }: { e: ChatEvent }) {
  return (
    <View style={styles.event} accessibilityRole="text">
      <Icon name={e.icon} size={14} color={CH.body} />
      <Text style={styles.eventText} color={CH.body}>
        {e.text} · {hhmm(e.at)}
      </Text>
    </View>
  );
}

export function Bubble({ m, mine }: { m: ChatMessage; mine: boolean }) {
  return (
    <View style={[styles.bubbleWrap, mine ? styles.right : styles.left]}>
      <View
        style={[
          styles.bubble,
          mine ? styles.mine : styles.theirs,
          m.attachment_path ? styles.photoBubble : null,
        ]}
      >
        {m.attachment_path ? (
          <PhotoView path={m.attachment_path} />
        ) : (
          <Text style={styles.bubbleText} color={mine ? '#FFFFFF' : CH.ink}>
            {m.body}
          </Text>
        )}
      </View>
      <View style={[styles.meta, mine ? styles.metaMine : styles.metaTheirs]}>
        <Text style={styles.time} color={CH.soft}>
          {hhmm(m.created_at)}
        </Text>
        {mine ? (
          <Icon
            name={m.read_at ? 'CheckCheck' : 'Check'}
            size={14}
            color={m.read_at ? CH.read : CH.soft}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Área das mensagens: alinha pelo fim e rola para a última. */
export function ChatBody({
  entries,
  myId,
  empty,
  footer,
}: {
  entries: TimelineEntry[];
  myId: string | undefined;
  empty?: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<ScrollView>(null);
  const count = entries.length;
  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollToEnd({ animated: count > 0 }), 60);
    return () => clearTimeout(t);
  }, [count]);
  // Som só para mensagem nova recebida (não na carga inicial nem nas próprias).
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const msgs = entries.filter((e) => e.type === 'msg');
    const last = msgs[msgs.length - 1];
    if (
      seen.current !== null &&
      msgs.length > seen.current &&
      last?.type === 'msg' &&
      last.m.sender_id !== myId
    )
      playSound('mensagem');
    seen.current = msgs.length;
  }, [entries, myId]);
  return (
    <ScrollView
      ref={ref}
      style={styles.flex}
      contentContainerStyle={styles.body}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => ref.current?.scrollToEnd({ animated: false })}
    >
      {!count && empty ? empty : null}
      {entries.map((it) =>
        it.type === 'day' ? (
          <DaySep key={it.id} label={it.label} />
        ) : it.type === 'event' ? (
          <EventPill key={it.id} e={it.e} />
        ) : it.type === 'msg' ? (
          <Bubble key={it.id} m={it.m} mine={it.m.sender_id === myId} />
        ) : (
          <View key={it.id}>{it.node}</View>
        ),
      )}
      {footer}
    </ScrollView>
  );
}

/** Chips de respostas rápidas acima do campo. */
export function QuickReplies({ items, onPick }: { items: string[]; onPick: (t: string) => void }) {
  if (!items.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.quickWrap}
      contentContainerStyle={styles.quick}
      keyboardShouldPersistTaps="handled"
    >
      {items.map((q) => (
        <Pressable
          key={q}
          accessibilityRole="button"
          accessibilityLabel={`Responder: ${q}`}
          onPress={() => onPick(q)}
          style={styles.chip}
        >
          <Text style={styles.chipText} color={CH.ink}>
            {q}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** Campo de digitação: "+" (foto), campo de 46 px e enviar (verde-limão só com texto). */
export function Composer({
  placeholder,
  onSend,
  onAttach,
  value,
  onChange,
}: {
  placeholder: string;
  onSend: (t: string) => Promise<void>;
  onAttach?: () => void;
  value?: string;
  onChange?: (t: string) => void;
}) {
  const [own, setOwn] = useState('');
  const text = value ?? own;
  const setText = onChange ?? setOwn;
  const [busy, setBusy] = useState(false);
  const ok = text.trim().length > 0 && !busy;
  const submit = async () => {
    if (!ok) return;
    const t = text;
    setText('');
    setBusy(true);
    try {
      await onSend(t);
    } catch (e) {
      setText(t);
      throw e;
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.composer}>
      {onAttach ? <SquareButton icon="Plus" label="Anexar foto" onPress={onAttach} /> : null}
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={CH.soft}
        accessibilityLabel="Mensagem"
        onSubmitEditing={() => void submit().catch(() => undefined)}
        returnKeyType="send"
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Enviar"
        accessibilityState={{ disabled: !ok }}
        disabled={!ok}
        onPress={() => void submit().catch(() => undefined)}
        style={[styles.send, { backgroundColor: ok ? CH.lime : CH.pill }]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={CH.ink} />
        ) : (
          <Icon name="SendHorizontal" size={20} color={ok ? CH.ink : CH.soft} />
        )}
      </Pressable>
    </View>
  );
}

/** Rodapé no lugar do campo quando a conversa virou só leitura. */
export function ReadOnlyNote() {
  return (
    <View style={styles.closed}>
      <Icon name="Lock" size={14} color={CH.muted} />
      <Text style={styles.closedText} color={CH.muted}>
        Conversa encerrada. Fica só para leitura 24 h depois da entrega.
      </Text>
    </View>
  );
}

/** Estrutura da conversa: fundo claro, teclado, cabeçalho, cartão fixo, mensagens e campo. */
export function ChatFrame({
  header,
  context,
  children,
  bottom,
}: {
  header: ReactNode;
  context?: ReactNode;
  children: ReactNode;
  bottom: ReactNode;
}) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.frame}>
      {header}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {context}
        {children}
        {bottom}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Mensagem de erro curta acima do campo. */
export function ChatError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text style={styles.error} color={palette.error}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  frame: { flex: 1, backgroundColor: CH.bg },
  square: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: CH.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  avatarImg: { flexShrink: 0 },
  avatarText: { fontFamily: fontFamily.display, fontSize: 13, fontWeight: '700' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: CH.border,
    backgroundColor: CH.bg,
  },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  headerTitle: { fontSize: 15, fontWeight: '600' },
  headerSub: { fontSize: 12 },
  body: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
  },
  day: {
    alignSelf: 'center',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.66,
  },
  event: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: CH.pill,
    maxWidth: '92%',
  },
  eventText: { fontSize: 12 },
  bubbleWrap: { maxWidth: '78%', gap: 3 },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: { paddingHorizontal: 13, paddingVertical: 10 },
  theirs: {
    backgroundColor: CH.card,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 6,
  },
  mine: {
    backgroundColor: CH.ink,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 6,
    borderBottomLeftRadius: 18,
  },
  photoBubble: { padding: 4 },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaMine: { paddingRight: 4 },
  metaTheirs: { paddingLeft: 4 },
  time: { fontSize: 11 },
  quickWrap: { flexGrow: 0, flexShrink: 0 },
  quick: { gap: 6, paddingHorizontal: 16 },
  chip: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: CH.card,
    borderWidth: 1,
    borderColor: CH.chipBorder,
    justifyContent: 'center',
  },
  chipText: { fontSize: 13, fontWeight: '500' },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 46,
    borderRadius: 16,
    paddingHorizontal: 16,
    backgroundColor: CH.card,
    color: CH.ink,
    fontFamily: fontFamily.body,
    fontSize: 14,
    outlineWidth: 0,
  },
  send: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  closed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  closedText: { fontSize: 12, textAlign: 'center', flexShrink: 1 },
  error: { fontSize: 12, paddingHorizontal: 16, paddingTop: 6 },
  sheet: { gap: 4, paddingBottom: 8 },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  sheetIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: CH.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetText: { fontSize: 15, fontWeight: '500' },
});

/**
 * Conversa completa (28b, 28c, 28d): mensagens ao vivo, eventos do pedido, respostas rápidas,
 * foto pela câmera ou galeria e só leitura depois de 24 h.
 */
export function Conversation({
  refId,
  kind,
  header,
  context,
  events = [],
  extra = [],
  quickReplies = [],
  placeholder,
  readOnly,
  empty,
  footer,
  attach = true,
}: {
  refId: string | undefined;
  kind: ChatKind;
  header: ReactNode;
  context?: ReactNode;
  events?: ChatEvent[];
  extra?: { id: string; at: string; node: ReactNode }[];
  quickReplies?: string[];
  placeholder: string;
  readOnly?: boolean;
  empty?: ReactNode;
  footer?: ReactNode;
  attach?: boolean;
}) {
  const { profile } = useAuth();
  const { messages, send, sendPhoto } = useOrderChat(supabase, refId, profile?.id, kind);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [sending, setSending] = useState(false);

  const say = async (t: string) => {
    setError(null);
    try {
      await send(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar.');
      throw e;
    }
  };
  const photo = async (source: 'camera' | 'galeria') => {
    setSheet(false);
    setError(null);
    try {
      const p = await pickChatPhoto(source);
      if (!p) return;
      setSending(true);
      await sendPhoto(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar a foto.');
    } finally {
      setSending(false);
    }
  };

  const entries = buildTimeline(messages, events, extra);
  return (
    <ChatFrame
      header={header}
      context={context}
      bottom={
        readOnly ? (
          <ReadOnlyNote />
        ) : (
          <>
            <ChatError message={error} />
            {sending ? (
              <Text style={styles.error} color={CH.muted}>
                Enviando foto…
              </Text>
            ) : null}
            <QuickReplies items={quickReplies} onPick={(t) => void say(t).catch(() => undefined)} />
            <Composer
              placeholder={placeholder}
              onSend={say}
              onAttach={attach ? () => setSheet(true) : undefined}
            />
            <BottomSheet visible={sheet} onClose={() => setSheet(false)} title="Enviar foto">
              <View style={styles.sheet}>
                <SheetOption
                  icon="Camera"
                  label="Tirar foto"
                  onPress={() => void photo('camera')}
                />
                <SheetOption
                  icon="Image"
                  label="Escolher da galeria"
                  onPress={() => void photo('galeria')}
                />
              </View>
            </BottomSheet>
          </>
        )
      }
    >
      <ChatBody entries={entries} myId={profile?.id} empty={empty} footer={footer} />
    </ChatFrame>
  );
}

function SheetOption({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.sheetRow}>
      <View style={styles.sheetIcon}>
        <Icon name={icon} size={18} color={CH.ink} />
      </View>
      <Text style={styles.sheetText}>{label}</Text>
    </Pressable>
  );
}
