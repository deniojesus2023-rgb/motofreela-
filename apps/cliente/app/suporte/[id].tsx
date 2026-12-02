import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { TICKET_STATUS, useAuth, type Ticket } from '@motofreela/auth';
import { Text } from '@motofreela/ui/native';
import { CH, ChatAvatar, ChatHeader, Conversation } from '../../src/ChatKit';
import { goBack } from '../../src/nav';

/** 28d · Conversa do chamado com o suporte. */
export default function Chamado() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client } = useAuth();
  const [info, setInfo] = useState<{ subject: string; status: Ticket['status'] } | null>(null);
  const [reply, setReply] = useState<number | null>(null);
  useEffect(() => {
    if (!id) return;
    void client
      .rpc('ticket_thread', { p_ticket: id })
      .then(({ data }) => setInfo(data as { subject: string; status: Ticket['status'] } | null));
    void client.rpc('chat_reply_minutes').then(({ data }) => {
      if (typeof data === 'number') setReply(data);
    });
  }, [client, id]);
  const done = info?.status === 'resolvido';
  return (
    <Conversation
      refId={id}
      kind="ticket"
      placeholder="Escreva para o suporte"
      quickReplies={done ? [] : ['Obrigado!', 'Ainda preciso de ajuda']}
      header={
        <ChatHeader
          onBack={() => goBack('/suporte')}
          avatar={<ChatAvatar name="Suporte" tone="limao" symbol />}
          title="Suporte MotoFreela"
          subtitle={
            <View style={styles.online}>
              {!done ? <View style={styles.dot} /> : null}
              <Text style={styles.sub} color={CH.muted} numberOfLines={1}>
                {done
                  ? `${info?.subject ?? 'Chamado'} · Resolvido`
                  : `Online · resposta em ~${reply ?? 10} min`}
              </Text>
            </View>
          }
        />
      }
      context={
        info && !done ? (
          <View style={styles.ctx}>
            <Text style={styles.ctxLabel} color={CH.muted}>
              Chamado · {TICKET_STATUS[info.status]}
            </Text>
            <Text style={styles.ctxTitle} color={CH.ink} numberOfLines={1}>
              {info.subject}
            </Text>
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  online: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 999, backgroundColor: CH.read },
  sub: { fontSize: 12, flexShrink: 1 },
  ctx: {
    marginTop: 12,
    marginHorizontal: 16,
    gap: 2,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: CH.card,
  },
  ctxLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.66 },
  ctxTitle: { fontSize: 14, fontWeight: '600' },
});
