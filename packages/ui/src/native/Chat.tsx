import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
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
}

export interface ChatScreenProps {
  title: string;
  subtitle?: string;
  messages: ChatItem[];
  onSend: (text: string) => Promise<void>;
  onBack: () => void;
  /** Mensagens prontas (ex.: "Cheguei", "Estou a caminho"). */
  quickReplies?: string[];
}

/** Conversa do pedido entre cliente e motoboy. */
export function ChatScreen({
  title,
  subtitle,
  messages,
  onSend,
  onBack,
  quickReplies = [],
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

  const send = async (t: string) => {
    if (!t.trim()) return;
    setText('');
    await onSend(t);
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
              <Text color={item.mine ? palette.graphite : colors.text}>{item.body}</Text>
              <Text
                variant="caption"
                color={item.mine ? '#3B4A12' : colors.textSecondary}
                style={styles.time}
              >
                {formatTime(new Date(item.at))}
              </Text>
            </View>
          )}
        />
        {quickReplies.length ? (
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
        <View
          style={[
            styles.composer,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        >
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
  time: { alignSelf: 'flex-end' },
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
