import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatTime } from '@motofreela/core';
import { fontFamily, palette, radius } from '../tokens';
import { IconButton } from './Button';
import { Icon } from './Icon';
import { playSound } from './sounds';
import { Text } from './Text';
import { useTheme } from './theme';

export interface ChatItem {
  id: string;
  body: string;
  mine: boolean;
  at: string;
  /** Mensagem minha já lida do outro lado (visto duplo verde). */
  read?: boolean;
  /** Foto anexada (use <ChatImage>). */
  image?: ReactNode;
}

export interface ChatScreenProps {
  title: string;
  subtitle?: string;
  messages: ChatItem[];
  onSend: (text: string) => Promise<void>;
  onBack: () => void;
  /** Mensagens prontas (ex.: "Cheguei", "Estou a caminho"). */
  quickReplies?: string[];
  /** Botão "+" para anexar foto. */
  onAttach?: () => Promise<void>;
  /** Conversa encerrada há mais de 24 h: só leitura. */
  readOnly?: boolean;
}

/** Conversa do pedido entre cliente e motoboy. */
export function ChatScreen({
  title,
  subtitle,
  messages,
  onSend,
  onBack,
  quickReplies = [],
  onAttach,
  readOnly,
}: ChatScreenProps) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const list = useRef<FlatList<ChatItem>>(null);
  useEffect(() => {
    setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
  }, [messages.length]);
  // Som só para mensagem nova recebida (não na carga inicial nem nas próprias).
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (seen.current !== null && messages.length > seen.current && last && !last.mine)
      playSound('mensagem');
    seen.current = messages.length;
  }, [messages]);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (t: string) => {
    if (!t.trim()) return;
    setText('');
    setError(null);
    try {
      await onSend(t);
    } catch (e) {
      setText(t);
      setError(e instanceof Error ? e.message : 'Não foi possível enviar.');
    }
  };
  const attach = async () => {
    if (!onAttach || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAttach();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar a foto.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <IconButton icon="ArrowLeft" accessibilityLabel="Voltar" onPress={onBack} />
        <View style={styles.flex}>
          <Text variant="title3">{title}</Text>
          {subtitle ? (
            <Text variant="caption" tone="secondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FlatList
          ref={list}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text tone="secondary" align="center" style={styles.empty}>
              Nenhuma mensagem ainda. As mensagens ficam salvas no pedido.
            </Text>
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.bubble,
                item.mine
                  ? { alignSelf: 'flex-end', backgroundColor: palette.lime }
                  : { alignSelf: 'flex-start', backgroundColor: colors.surface },
              ]}
            >
              {item.image ?? (
                <Text color={item.mine ? palette.graphite : colors.text}>{item.body}</Text>
              )}
              <View style={styles.timeRow}>
                <Text variant="caption" color={item.mine ? '#3B4A12' : colors.textSecondary}>
                  {formatTime(new Date(item.at))}
                </Text>
                {item.mine && item.read ? (
                  <Icon name="CheckCheck" size={14} color="#166534" />
                ) : null}
              </View>
            </View>
          )}
        />
        {error ? (
          <Text variant="small" color={palette.error} style={styles.error}>
            {error}
          </Text>
        ) : null}
        {readOnly ? (
          <View style={[styles.closed, { borderTopColor: colors.border }]}>
            <Text variant="small" tone="secondary" align="center">
              Conversa encerrada. Ela fica só para leitura 24 h depois da entrega.
            </Text>
          </View>
        ) : null}
        {!readOnly && quickReplies.length ? (
          <View style={styles.quick}>
            {quickReplies.map((q) => (
              <Pressable
                key={q}
                onPress={() => void send(q)}
                style={[
                  styles.quickChip,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                ]}
              >
                <Text variant="small">{q}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {readOnly ? null : (
          <View
            style={[
              styles.composer,
              { backgroundColor: colors.surface, borderTopColor: colors.border },
            ]}
          >
            {onAttach ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Anexar foto"
                onPress={() => void attach()}
                style={[styles.attach, { backgroundColor: colors.fill }]}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.text} />
                ) : (
                  <Icon name="Plus" size={20} color={colors.text} />
                )}
              </Pressable>
            ) : null}
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Escreva uma mensagem"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Mensagem"
              onSubmitEditing={() => void send(text)}
              returnKeyType="send"
              style={[styles.input, { color: colors.text, backgroundColor: colors.fill }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar"
              onPress={() => void send(text)}
              style={styles.sendBtn}
            >
              <Icon name="SendHorizontal" size={20} color={palette.lime} />
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  list: { padding: 16, gap: 8 },
  empty: { marginTop: 40 },
  bubble: {
    maxWidth: '80%',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end' },
  error: { paddingHorizontal: 16, paddingBottom: 6 },
  closed: { padding: 16, borderTopWidth: 1 },
  attach: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quick: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  quickChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: 1 },
  input: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontFamily: fontFamily.body,
    fontSize: 15,
    outlineWidth: 0,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

/** Foto anexada na conversa: miniatura que abre em tela cheia. */
export function ChatImage({ uri, size = 200 }: { uri: string | null; size?: number }) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel="Foto. Toque para ampliar"
        disabled={!uri}
        onPress={() => setOpen(true)}
        style={[chatImg.thumb, { width: size, height: size, backgroundColor: colors.fill }]}
      >
        {uri ? (
          <Image source={{ uri }} style={chatImg.fill} resizeMode="cover" />
        ) : (
          <ActivityIndicator color={colors.textSecondary} />
        )}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar foto"
          onPress={() => setOpen(false)}
          style={chatImg.full}
        >
          {uri ? <Image source={{ uri }} style={chatImg.fill} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </>
  );
}

const chatImg = StyleSheet.create({
  thumb: { borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fill: { width: '100%', height: '100%' },
  full: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', padding: 16 },
});
