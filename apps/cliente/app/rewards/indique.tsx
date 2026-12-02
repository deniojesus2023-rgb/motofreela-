import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import { AuthLayout, Icon, Skeleton, Text, useTheme, type IconName } from '@motofreela/ui/native';
import { brl } from '../../src/food';
import { pts } from '../../src/rewards';
import { goBack } from '../../src/nav';

interface MyReferral {
  code: string;
  points: number;
  coupon_value: number | null;
  invites: number;
  ordered: number;
  earned: number;
  referrals: {
    name: string;
    status: 'convidado' | 'cadastrado' | 'recompensado' | 'invalido';
    created_at: string;
    rewarded_at: string | null;
  }[];
}

const APP = 'https://motofreela-cliente.deniojesus2023.workers.dev';

const referralLink = (code: string) =>
  `${Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : APP}/r/${code}`;

const STATUS: Record<
  MyReferral['referrals'][number]['status'],
  { label: string; bg: string; fg: string }
> = {
  recompensado: { label: 'Recompensado', bg: '#DCFCE7', fg: '#166534' },
  cadastrado: { label: 'Aguardando pedido', bg: '#FEF3C7', fg: '#92400E' },
  convidado: { label: 'Convidado', bg: '#F0F2EE', fg: '#3D413D' },
  invalido: { label: 'Não elegível', bg: '#FEE2E2', fg: '#991B1B' },
};

const dateBR = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));

/** Indique e ganhe: link pessoal, compartilhar e acompanhar as indicações. */
export default function Indique() {
  const { client } = useAuth();
  const { colors } = useTheme();
  const [d, setD] = useState<MyReferral | null>(null);
  const [copied, setCopied] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void client
        .rpc('my_customer_referral')
        .then(({ data }) => setD(data as unknown as MyReferral));
    }, [client]),
  );

  const link = d ? referralLink(d.code) : '';
  const gift = d?.coupon_value ? brl(d.coupon_value) : 'um desconto';
  const message = d ? `Peça no MotoFreela Food e ganhe ${gift} no primeiro pedido: ${link}` : '';

  const copy = async () => {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard)
        await navigator.clipboard.writeText(link);
      else await Share.share({ message });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // sem permissão para copiar
    }
  };
  const more = async () => {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'share' in navigator)
        await navigator.share({ title: 'MotoFreela Food', text: message, url: link });
      else await Share.share({ message });
    } catch {
      // compartilhamento cancelado
    }
  };

  const OPTS: { t: string; icon: IconName; on: () => void }[] = [
    {
      t: 'WhatsApp',
      icon: 'MessageCircle',
      on: () => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`),
    },
    { t: 'Copiar', icon: 'Link', on: () => void copy() },
    { t: 'Mais', icon: 'Share2', on: () => void more() },
  ];

  return (
    <AuthLayout onBack={() => goBack('/rewards')} headerTitle="Indique e ganhe">
      <View style={styles.hero}>
        <Text style={styles.heroTitle} color={palette.graphite}>
          Ganhe {d ? pts(d.points) : '500'} pts por amigo.
        </Text>
        <Text variant="body" color={palette.graphite}>
          Seu amigo ganha {gift} no primeiro pedido do Food. Você recebe os pontos quando o pedido
          for entregue.
        </Text>
        <View style={styles.linkBox}>
          {d ? (
            <Text variant="small" color="#FFFFFF" numberOfLines={1} style={styles.flex}>
              <Text variant="small" color="#A9ADA9">
                {link.replace(/^https?:\/\//, '').replace(d.code, '')}
              </Text>
              {d.code.toLowerCase()}
            </Text>
          ) : (
            <View style={styles.flex} />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Copiar link de indicação"
            disabled={!d}
            onPress={() => void copy()}
            style={[styles.copy, { backgroundColor: copied ? '#FFFFFF' : palette.lime }]}
          >
            <Icon name={copied ? 'Check' : 'Copy'} size={16} color={palette.graphite} />
            <Text variant="small" color={palette.graphite} style={styles.semi}>
              {copied ? 'Copiado' : 'Copiar'}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.opts}>
        {OPTS.map((o) => (
          <Pressable
            key={o.t}
            accessibilityRole="button"
            accessibilityLabel={`Compartilhar por ${o.t}`}
            disabled={!d}
            onPress={o.on}
            style={styles.opt}
          >
            <View style={[styles.optIcon, { backgroundColor: colors.surface }]}>
              <Icon name={o.icon} size={21} color={colors.text} />
            </View>
            <Text variant="caption">{o.t}</Text>
          </Pressable>
        ))}
      </View>

      <View style={[styles.stats, { backgroundColor: colors.surface }]}>
        {(
          [
            [d?.invites ?? 0, 'Convites'],
            [d?.ordered ?? 0, 'Pedidos feitos'],
            [d?.earned ?? 0, 'Pts ganhos'],
          ] as const
        ).map(([v, t], i) => (
          <View
            key={t}
            style={[styles.stat, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.border }]}
          >
            <Text style={[styles.statValue, { color: colors.text }]}>{pts(v)}</Text>
            <Text variant="caption" tone="secondary">
              {t}
            </Text>
          </View>
        ))}
      </View>

      <Text variant="caption" tone="secondary" style={styles.caps}>
        Suas indicações
      </Text>
      <View style={[styles.list, { backgroundColor: colors.surface }]}>
        {!d ? (
          <View style={styles.pad}>
            <Skeleton height={56} rounded={12} />
          </View>
        ) : d.referrals.length ? (
          d.referrals.map((r, i) => {
            const st = STATUS[r.status];
            const ini = r.name
              .split(' ')
              .map((p) => p[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();
            return (
              <View
                key={`${r.name}-${r.created_at}`}
                style={[styles.ref, i > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}
              >
                <View style={[styles.ini, { backgroundColor: colors.fill }]}>
                  <Text style={styles.iniText}>{ini}</Text>
                </View>
                <View style={styles.flex}>
                  <Text variant="body">{r.name}</Text>
                  <Text variant="caption" tone="secondary">
                    {r.status === 'recompensado' && r.rewarded_at
                      ? `Pediu em ${dateBR(r.rewarded_at)} · +${pts(d.points)} pts`
                      : `Cadastrou em ${dateBR(r.created_at)}`}
                  </Text>
                </View>
                <View style={[styles.status, { backgroundColor: st.bg }]}>
                  <Text style={styles.statusText} color={st.fg}>
                    {st.label}
                  </Text>
                </View>
              </View>
            );
          })
        ) : (
          <View style={styles.pad}>
            <Text variant="small" tone="secondary">
              Ninguém usou seu link ainda. Mande para um amigo que ainda não pediu no Food.
            </Text>
          </View>
        )}
      </View>
      <Text variant="caption" tone="secondary" style={styles.note}>
        Vale para quem cria a conta pelo seu link e ainda não pediu no Food. Indicações do mesmo
        aparelho, CPF ou telefone não contam.
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  semi: { fontWeight: '600' },
  caps: { textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: '600', marginBottom: -4 },
  hero: { gap: 14, padding: 20, borderRadius: 26, backgroundColor: palette.lime },
  heroTitle: {
    fontFamily: fontFamily.display,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.9,
    lineHeight: 28,
  },
  linkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: 15,
    backgroundColor: palette.graphite,
  },
  copy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 11,
  },
  opts: { flexDirection: 'row', justifyContent: 'space-around' },
  opt: { alignItems: 'center', gap: 7 },
  optIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { flexDirection: 'row', borderRadius: 18, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontFamily: fontFamily.display, fontSize: 19, fontWeight: '700' },
  list: { borderRadius: 20, paddingHorizontal: 14 },
  pad: { paddingVertical: 14 },
  ref: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  ini: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iniText: { fontFamily: fontFamily.display, fontSize: 13, fontWeight: '700' },
  status: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7 },
  statusText: { fontSize: 11, fontWeight: '600' },
  note: { lineHeight: 18 },
});
