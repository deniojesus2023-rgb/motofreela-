import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { formatTime } from '@motofreela/core';
import { rpcMessage, channelName } from '@motofreela/db';
import { Icon, IconButton, Text } from '@motofreela/ui/native';
import { supabase } from '../src/supabase';
import { brl } from '../src/work';

const WA = {
  bg: '#ECE5DD',
  header: '#075E54',
  bubble: '#FFFFFF',
  accent: '#128C7E',
  text: '#111B21',
  muted: '#667781',
};

type Note = {
  id: string;
  template: string;
  payload: Record<string, unknown>;
  created_at: string;
  read_at: string | null;
};

function render(n: Note) {
  const p = n.payload;
  switch (n.template) {
    case 'nova_entrega':
      return {
        tag: 'Nova entrega',
        title: 'Nova entrega perto de você',
        body: `${p.retirada} → ${p.destino}\n${String(p.distancia_km ?? '').replace('.', ',')} km · ${brl(p.valor as number)}\nResponda em até 30 segundos.`,
        offer: true,
      };
    case 'nova_oportunidade_turno':
      return {
        tag: 'Nova oportunidade · turno',
        title: 'Nova oportunidade — MotoFreela',
        body: `${p.quem} · ${p.data}, ${p.inicio} às ${p.fim}\n${p.endereco}\nVocê recebe ${brl(p.valor as number)}. Responda em até 10 minutos.`,
        offer: true,
      };
    case 'cancelamento':
      return {
        tag: 'Cancelamento',
        title: String(p.title ?? 'Cancelamento'),
        body: String(p.body ?? ''),
        offer: false,
      };
    default:
      return {
        tag: 'Aviso',
        title: String(p.title ?? 'MotoFreela'),
        body: String(p.body ?? ''),
        offer: false,
      };
  }
}

/** 03 · Mensagens por WhatsApp (simulação da API oficial). */
export default function Whatsapp() {
  const { profile } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [status, setStatus] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('notifications')
      .select('id, template, payload, created_at, read_at')
      .eq('profile_id', profile.id)
      .eq('channel', 'whatsapp')
      .order('created_at', { ascending: false })
      .limit(30);
    setNotes(((data ?? []) as Note[]).reverse());
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('profile_id', profile.id)
      .is('read_at', null);
  }, [profile]);

  useEffect(() => {
    void load();
    if (!profile) return;
    const ch = supabase
      .channel(channelName(`wa-${profile.id}`))
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `profile_id=eq.${profile.id}`,
        },
        () => void load(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [profile, load]);

  const answer = async (n: Note, button: string) => {
    const orderId = n.payload.order_id as string | undefined;
    const shiftId = n.payload.shift_id as string | undefined;
    if ((!orderId && !shiftId) || !profile) return;
    const { data: offer } = await supabase
      .from('order_offers')
      .select('id, response, expires_at')
      .eq(orderId ? 'order_id' : 'shift_id', (orderId ?? shiftId) as string)
      .eq('courier_id', profile.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!offer) return setStatus((s) => ({ ...s, [n.id]: 'Oferta não encontrada.' }));
    if (button === 'Ver detalhes')
      return router.push({ pathname: '/oferta/[id]', params: { id: offer.id } });
    if (offer.response || new Date(offer.expires_at).getTime() < Date.now()) {
      return setStatus((s) => ({ ...s, [n.id]: 'Essa oportunidade já foi encerrada.' }));
    }
    const accept = button === 'Aceitar';
    const { error } = await supabase.rpc('respond_offer', {
      p_offer_id: offer.id,
      p_accept: accept,
    });
    if (error) return setStatus((s) => ({ ...s, [n.id]: rpcMessage(error) }));
    setStatus((s) => ({
      ...s,
      [n.id]: accept
        ? orderId
          ? 'Aceita! Abra o app para seguir a entrega.'
          : 'Pronto! O turno está na sua agenda.'
        : 'Recusada.',
    }));
    if (accept && orderId) router.push({ pathname: '/entrega/[id]', params: { id: orderId } });
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: WA.header }]}>
      <View style={styles.header}>
        <IconButton
          icon="ArrowLeft"
          accessibilityLabel="Voltar"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        />
        <View style={styles.flex}>
          <View style={styles.inline}>
            <Text variant="title3" color="#FFFFFF">
              MotoFreela
            </Text>
            <Icon name="BadgeCheck" size={16} color="#25D366" />
          </View>
          <Text variant="caption" color="#D1F4CC">
            Conta comercial
          </Text>
        </View>
      </View>
      <ScrollView
        style={[styles.flex, { backgroundColor: WA.bg }]}
        contentContainerStyle={styles.list}
      >
        <View style={styles.banner}>
          <Text variant="caption" color={WA.text} align="center">
            Integração futura · API oficial do WhatsApp Business. Aqui você vê, em simulação, as
            mensagens que seriam enviadas.
          </Text>
        </View>
        {!notes.length ? (
          <Text variant="small" color={WA.muted} align="center">
            Nenhuma mensagem ainda. Fique online para receber oportunidades.
          </Text>
        ) : null}
        {notes.map((n) => {
          const m = render(n);
          return (
            <View key={n.id} style={styles.bubble}>
              <Text variant="caption" color={WA.accent}>
                {m.tag}
              </Text>
              <Text variant="title3" color={WA.text}>
                {m.title}
              </Text>
              <Text variant="small" color={WA.text}>
                {m.body}
              </Text>
              <Text variant="caption" color={WA.muted} style={styles.time}>
                {formatTime(new Date(n.created_at))}
              </Text>
              {m.offer
                ? ['Aceitar', 'Recusar', 'Ver detalhes'].map((b) => (
                    <Pressable
                      key={b}
                      accessibilityRole="button"
                      onPress={() => void answer(n, b)}
                      style={styles.waBtn}
                    >
                      <Text variant="small" color={WA.accent} align="center">
                        {b}
                      </Text>
                    </Pressable>
                  ))
                : null}
              {status[n.id] ? (
                <Text variant="caption" color={WA.muted} align="center">
                  {status[n.id]}
                </Text>
              ) : null}
            </View>
          );
        })}
        <Text variant="caption" color={WA.muted} align="center">
          Responda pelos botões acima
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  list: { padding: 12, gap: 10 },
  banner: { backgroundColor: '#FFF3C4', borderRadius: 10, padding: 10, alignSelf: 'center' },
  bubble: { backgroundColor: WA.bubble, borderRadius: 12, padding: 12, gap: 4, maxWidth: '90%' },
  time: { alignSelf: 'flex-end' },
  waBtn: { borderTopWidth: 1, borderTopColor: '#E9EDEF', paddingVertical: 10, marginTop: 4 },
});
