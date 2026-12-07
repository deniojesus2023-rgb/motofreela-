import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { formatBRL, formatTime, toCents } from '@motofreela/core';
import { fontFamily } from '@motofreela/ui';
import { AuthLayout, Icon, Text } from '@motofreela/ui/native';
import { CATEGORY_LABEL, PAYMENT_LABEL, type CourierInfo, type OrderRow } from './orders';
import { LimeButton, Marker, streetLine } from './PointFields';
import { visual } from './visual';

const brl = (v: number | string) => formatBRL(toCents(Number(v)));
const dayLabel = (d: Date) => {
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Hoje';
  if (d.toDateString() === y.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
};
const shortName = (n?: string | null) => {
  if (!n) return null;
  const [a, b] = n.split(' ');
  return b ? `${a} ${b[0]}.` : a;
};

/** Detalhe de uma entrega concluída (aberta pela Atividade). */
export function EntregaDetalhe({
  order,
  courier,
  onBack,
  onAgain,
}: {
  order: OrderRow;
  courier: CourierInfo | null;
  onBack: () => void;
  onAgain: () => void;
}) {
  const done = order.delivered_at ? new Date(order.delivered_at) : null;
  const picked = order.picked_up_at ? new Date(order.picked_up_at) : null;
  const service = Number(order.price_service ?? 0);
  const total = Number(order.price_total ?? 0);
  return (
    <AuthLayout
      onBack={onBack}
      headerTitle={`Entrega #${order.code}`}
      footer={
        <>
          <LimeButton
            label="Pedir de novo"
            right={<Icon name="ArrowRight" size={20} color={visual.ink} />}
            onPress={onAgain}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Preciso de ajuda"
            onPress={() =>
              router.push({
                pathname: '/suporte/novo',
                params: { pedido: order.id, codigo: order.code },
              })
            }
            style={s.help}
          >
            <Text style={s.helpText}>Preciso de ajuda</Text>
          </Pressable>
        </>
      }
    >
      <View style={s.badge}>
        <Text style={s.badgeText}>Entregue</Text>
      </View>
      <View>
        <Text style={s.title}>
          {CATEGORY_LABEL[order.category]} para {order.recipient_name.split(' ')[0]}
        </Text>
        <Text style={s.sub}>
          {done ? `${dayLabel(done)}, ${formatTime(done)}` : '—'}
          {courier ? ` · ${shortName(courier.name)}` : ''}
        </Text>
      </View>

      <View style={s.route}>
        <View style={s.point}>
          <Marker kind="from" />
          <View style={s.flex}>
            <Text style={s.pLabel}>Retirada{picked ? ` · ${formatTime(picked)}` : ''}</Text>
            <Text style={s.pValue} numberOfLines={1}>
              {order.pickup ? streetLine(order.pickup) : '—'}
            </Text>
          </View>
        </View>
        <View style={s.point}>
          <Marker kind="to" />
          <View style={s.flex}>
            <Text style={s.pLabel}>Entrega{done ? ` · ${formatTime(done)}` : ''}</Text>
            <Text style={s.pValue} numberOfLines={1}>
              {order.dropoff ? streetLine(order.dropoff) : '—'}
            </Text>
          </View>
        </View>
      </View>

      <View>
        <View style={s.kv}>
          <Text style={s.k}>Frete</Text>
          <Text style={s.v}>{brl(total - service)}</Text>
        </View>
        <View style={s.kv}>
          <Text style={s.k}>Taxa de serviço</Text>
          <Text style={s.v}>{brl(service)}</Text>
        </View>
        <View style={[s.kv, s.totalRow]}>
          <Text style={s.totalK}>Total · {PAYMENT_LABEL[order.payment_method]}</Text>
          <Text style={s.totalV}>{brl(total)}</Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver comprovante e avaliar"
        onPress={() => router.push({ pathname: '/pedido/comprovante', params: { id: order.id } })}
        style={s.proof}
      >
        <Icon name="ReceiptText" size={18} color={visual.ink} />
        <Text style={[s.helpText, s.flex]}>Comprovante e avaliação</Text>
        <Icon name="ChevronRight" size={18} color={visual.sub} />
      </Pressable>
    </AuthLayout>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#E3F6E5',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 12.5, fontWeight: '600', color: '#2E7D32' },
  title: { fontFamily: fontFamily.display, fontSize: 26, lineHeight: 32, color: visual.ink },
  sub: { fontSize: 14, color: visual.sub, marginTop: 4 },
  route: { borderWidth: 1, borderColor: visual.line, borderRadius: 20, padding: 16, gap: 16 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pLabel: { fontSize: 12.5, color: visual.sub },
  pValue: { fontFamily: fontFamily.bodyMedium, fontSize: 16, color: visual.ink },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  k: { fontSize: 15, color: visual.sub },
  v: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
  totalRow: { borderTopWidth: 1, borderTopColor: visual.line, marginTop: 4, paddingTop: 14 },
  totalK: { fontFamily: fontFamily.bodySemibold, fontSize: 17, color: visual.ink },
  totalV: { fontFamily: fontFamily.display, fontSize: 26, color: visual.ink },
  proof: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: visual.fill,
  },
  help: {
    minHeight: 52,
    borderRadius: 18,
    backgroundColor: visual.fill,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  helpText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
});
