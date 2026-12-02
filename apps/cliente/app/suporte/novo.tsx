import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { openTicket, useAuth } from '@motofreela/auth';
import { Icon, Text, type IconName } from '@motofreela/ui/native';
import {
  CH,
  ChatAvatar,
  ChatError,
  ChatFrame,
  ChatHeader,
  Composer,
  hhmm,
  orderStage,
} from '../../src/ChatKit';
import { goBack } from '../../src/nav';

interface Pick {
  key: string;
  code: string;
  summary: string;
  status: string;
  active: boolean;
  orderId: string | null;
  shiftId?: string;
  at: string;
}

const SUBJECTS: { cat: string; icon: IconName; title: string; sub: string }[] = [
  {
    cat: 'entrega',
    icon: 'PackageX',
    title: 'Problema com a encomenda',
    sub: 'Avaria, item errado ou faltando',
  },
  {
    cat: 'entrega',
    icon: 'MapPinned',
    title: 'Atraso ou endereço',
    sub: 'Mudar destino ou entender o atraso',
  },
  {
    cat: 'pagamento',
    icon: 'CreditCard',
    title: 'Cobrança e reembolso',
    sub: 'Valor, Pix ou cartão',
  },
  { cat: 'outros', icon: 'MessageCircle', title: 'Outro assunto', sub: 'Falar com uma pessoa' },
];

const firstLast = (n: string | null | undefined) => {
  const p = (n ?? '').trim().split(/\s+/).filter(Boolean);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : (p[0] ?? '');
};

/** 28d · Suporte: escolhe o pedido e o assunto (ou escreve) e o chamado é criado. */
export default function NovoChamado() {
  const { client, profile } = useAuth();
  const { pedido, turno, codigo, categoria } = useLocalSearchParams<{
    pedido?: string;
    turno?: string;
    codigo?: string;
    categoria?: string;
  }>();
  const [picks, setPicks] = useState<Pick[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [reply, setReply] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opened] = useState(() => new Date().toISOString());

  useEffect(() => {
    void client.rpc('chat_reply_minutes').then(({ data }) => {
      if (typeof data === 'number') setReply(data);
    });
  }, [client]);

  useEffect(() => {
    if (!profile?.id) return;
    const run = async () => {
      const [o, f] = await Promise.all([
        client
          .from('orders')
          .select('id, code, status, courier_id, recipient_name, created_at, type')
          .eq('customer_id', profile.id)
          .neq('type', 'food')
          .order('created_at', { ascending: false })
          .limit(5),
        client
          .from('food_orders')
          .select('id, code, status, delivery_order_id, created_at, restaurant:restaurants(name)')
          .eq('customer_id', profile.id)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);
      const courierIds = [...new Set((o.data ?? []).map((r) => r.courier_id).filter(Boolean))];
      const names = new Map<string, string>();
      if (courierIds.length) {
        const { data } = await client
          .from('profiles')
          .select('id, full_name')
          .in('id', courierIds as string[]);
        if (Array.isArray(data)) for (const p of data) names.set(p.id, firstLast(p.full_name));
      }
      const list: Pick[] = [
        ...(o.data ?? []).map((r) => ({
          key: `o-${r.id}`,
          code: r.code,
          summary: `Entrega · ${(r.courier_id && names.get(r.courier_id)) || r.recipient_name}`,
          status: r.status,
          active: !['entregue', 'cancelada', 'sem_profissionais'].includes(r.status),
          orderId: r.id,
          at: r.created_at,
        })),
        ...(f.data ?? []).map((r) => ({
          key: `f-${r.id}`,
          code: r.code,
          summary: `Food · ${(r.restaurant as { name?: string } | null)?.name ?? 'Restaurante'}`,
          status: r.status,
          active: !['entregue', 'recusado', 'cancelado'].includes(r.status),
          orderId: r.delivery_order_id,
          at: r.created_at,
        })),
      ]
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 4);
      setPicks(list);
      const fromParam = pedido ? list.find((p) => p.orderId === pedido) : undefined;
      setSel(fromParam?.key ?? (turno ? null : (list[0]?.key ?? null)));
    };
    // Sem a lista de pedidos, o chamado ainda pode ser aberto sem pedido.
    run().catch(() => setPicks([]));
  }, [client, profile?.id, pedido, turno]);

  const chosen = picks?.find((p) => p.key === sel) ?? null;
  const about = chosen ? ` · pedido ${chosen.code}` : codigo ? ` · pedido ${codigo}` : '';

  const create = async (key: string, category: string, subject: string, message: string) => {
    setBusy(key);
    setError(null);
    try {
      const id = await openTicket(client, {
        category,
        subject,
        message: `${message}${about}`,
        orderId: chosen?.orderId ?? (chosen ? undefined : pedido),
        shiftId: turno,
      });
      router.replace({ pathname: '/suporte/[id]', params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir o chamado.');
      setBusy(null);
    }
  };

  const first = profile?.full_name?.split(' ')[0];
  return (
    <ChatFrame
      header={
        <ChatHeader
          onBack={() => goBack('/(tabs)/mensagens')}
          avatar={<ChatAvatar name="Suporte" tone="limao" symbol />}
          title="Suporte MotoFreela"
          subtitle={
            <View style={styles.online}>
              <View style={styles.dot} />
              <Text style={styles.onlineText} color={CH.muted} numberOfLines={1}>
                Online · resposta em ~{reply ?? 10} min
              </Text>
            </View>
          }
        />
      }
      bottom={
        <>
          <ChatError message={error} />
          <Composer
            placeholder="Descreva com suas palavras"
            onSend={async (t) => {
              const subject = t.trim().replace(/\s+/g, ' ');
              await create(
                'texto',
                categoria ?? (chosen || pedido ? 'entrega' : turno ? 'turno' : 'outros'),
                subject.length > 60 ? `${subject.slice(0, 57)}…` : subject,
                t.trim(),
              );
            }}
          />
        </>
      }
    >
      <View style={styles.body}>
        <Text style={styles.day} color={CH.muted}>
          Agora
        </Text>
        <View style={styles.bubbleWrap}>
          <View style={styles.bubble}>
            <Text style={styles.bubbleText} color={CH.ink}>
              {first ? `Oi, ${first}. ` : 'Oi! '}Sobre qual pedido e qual assunto?
            </Text>
          </View>
          <Text style={styles.time} color={CH.soft}>
            {hhmm(opened)}
          </Text>
        </View>

        {picks === null ? (
          <ActivityIndicator color={CH.muted} />
        ) : (
          <View style={styles.picks} accessibilityRole="radiogroup">
            {picks.map((p) => {
              const on = p.key === sel;
              const st = orderStage(p.key.startsWith('f-') ? 'food' : 'entrega', p.status);
              return (
                <Pressable
                  key={p.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`Pedido ${p.code}, ${p.summary}, ${st.label}`}
                  onPress={() => setSel(on ? null : p.key)}
                  style={[styles.pick, on && styles.pickOn]}
                >
                  <Text style={styles.pickCode} color={CH.ink}>
                    #{p.code}
                  </Text>
                  <Text style={styles.pickSum} color={CH.muted} numberOfLines={1}>
                    {p.summary}
                  </Text>
                  <View style={[styles.chip, p.active ? styles.chipLime : styles.chipGray]}>
                    <Text style={styles.chipText} color={p.active ? CH.limeInk : CH.body}>
                      {st.label}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <View style={styles.card}>
          {SUBJECTS.map((s, i) => (
            <Pressable
              key={s.title}
              accessibilityRole="button"
              accessibilityLabel={`${s.title}. ${s.sub}`}
              disabled={!!busy}
              onPress={() => void create(s.title, s.cat, s.title, s.title)}
              style={[styles.subject, i > 0 && styles.subjectLine]}
            >
              <View style={styles.subjectIcon}>
                <Icon name={s.icon} size={17} color={CH.ink} />
              </View>
              <View style={styles.subjectText}>
                <Text style={styles.subjectTitle} color={CH.ink}>
                  {s.title}
                </Text>
                <Text style={styles.subjectSub} color={CH.muted}>
                  {s.sub}
                </Text>
              </View>
              {busy === s.title ? (
                <ActivityIndicator size="small" color={CH.muted} />
              ) : (
                <Icon name="ChevronRight" size={18} color="#B4B8B3" />
              )}
            </Pressable>
          ))}
        </View>
      </View>
    </ChatFrame>
  );
}

const styles = StyleSheet.create({
  online: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 999, backgroundColor: CH.read },
  onlineText: { fontSize: 12 },
  // Alinha pelo fim: sem espaço, somem as mensagens de cima, não as opções.
  body: {
    flex: 1,
    justifyContent: 'flex-end',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    overflow: 'hidden',
  },
  day: {
    alignSelf: 'center',
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.66,
  },
  bubbleWrap: { alignSelf: 'flex-start', maxWidth: '78%', gap: 3 },
  bubble: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    backgroundColor: CH.card,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomRightRadius: 18,
    borderBottomLeftRadius: 6,
  },
  bubbleText: { fontSize: 14, lineHeight: 20 },
  time: { fontSize: 11, paddingLeft: 4 },
  picks: { gap: 8 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: CH.card,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  pickOn: { borderColor: CH.ink },
  pickCode: { fontSize: 13, fontWeight: '600' },
  pickSum: { flex: 1, minWidth: 0, fontSize: 12 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  chipLime: { backgroundColor: CH.limeSoft },
  chipGray: { backgroundColor: CH.fill },
  chipText: { fontSize: 11, fontWeight: '600' },
  card: { borderRadius: 20, backgroundColor: CH.card },
  subject: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  subjectLine: { borderTopWidth: 1, borderTopColor: CH.line },
  subjectIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: CH.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectText: { flex: 1, gap: 1 },
  subjectTitle: { fontSize: 14, fontWeight: '500' },
  subjectSub: { fontSize: 12 },
});
