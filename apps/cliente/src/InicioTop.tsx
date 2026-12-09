import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { fontFamily } from '@motofreela/ui';
import { Avatar, Icon, Text } from '@motofreela/ui/native';
import type { OrderStatus } from '@motofreela/core';
import type { CourierInfo } from './orders';
import { images, visual } from './visual';

/** Cores do Início novo (referência visual). */
export const ui = {
  ink: '#141414',
  lime: '#CBF938',
  fill: '#F5F6F3',
  sub: '#8C8C87',
  line: '#ECECE8',
} as const;

/** Arte do banner de saudação (PNG transparente, 1681×935; área visível 1640 de largura). */
const GREET_ART_RATIO = 935 / 1681;
const GREET_ART_VISIBLE = 1640 / 1681;
/** Margem transparente à direita do PNG, em fração da largura do arquivo. */
const GREET_ART_RIGHT = 20 / 1681;

/** "Bom dia" / "Boa tarde" / "Boa noite" pelo horário do aparelho. */
export function greetingWord(d = new Date()): string {
  const h = d.getHours();
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

/** Banner de saudação: texto à esquerda, arte da caixa com rota à direita (decorativa). */
export function WelcomeCard({ name }: { name: string | null }) {
  const [w, setW] = useState(0);
  const first = (name ?? '').trim().split(/\s+/)[0] ?? '';
  const narrow = w > 0 && w < 330;
  // A parte visível da arte ocupa ~36% da largura (um pouco menos em telas estreitas).
  const visible = (w || 350) * (narrow ? 0.32 : 0.36);
  const artW = visible / GREET_ART_VISIBLE;
  const artH = Math.min(artW * GREET_ART_RATIO, 76);
  const imgW = artH / GREET_ART_RATIO;
  return (
    <View
      style={s.welcome}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      testID="inicio-boas-vindas"
    >
      <Text
        style={[s.welcomeTitle, narrow && s.welcomeTitleSm]}
        accessibilityRole="header"
        numberOfLines={2}
      >
        {greetingWord()}, {first ? `${first}!` : 'tudo bem?'}
      </Text>
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ marginRight: -imgW * GREET_ART_RIGHT }}
      >
        <Image
          source={images.caixaRota}
          resizeMode="contain"
          accessible={false}
          accessibilityIgnoresInvertColors
          style={{ width: imgW, height: artH }}
        />
      </View>
    </View>
  );
}

export type HomeMode = 'enviar' | 'buscar';

/** Seletor "Enviar | Buscar pra mim". */
export function ModeSwitch({
  mode,
  onChange,
}: {
  mode: HomeMode;
  onChange: (m: HomeMode) => void;
}) {
  const opts: [HomeMode, string][] = [
    ['enviar', 'Enviar'],
    ['buscar', 'Buscar pra mim'],
  ];
  return (
    <View style={s.switch} accessibilityRole="radiogroup">
      {opts.map(([k, label]) => {
        const on = mode === k;
        return (
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={label}
            onPress={() => onChange(k)}
            style={[s.switchOpt, on && s.switchOn]}
          >
            <Text style={[s.switchText, on ? s.switchTextOn : null]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Uma linha do card de endereços. */
function RouteRow({
  kind,
  label,
  value,
  placeholder,
  onPress,
}: {
  kind: 'from' | 'to';
  label: string;
  value: string | null;
  placeholder: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value ?? placeholder}`}
      onPress={onPress}
      style={s.routeRow}
    >
      <View style={s.markerCol}>
        {kind === 'from' ? <View style={s.ring} /> : <View style={s.square} />}
      </View>
      <View style={s.routeText}>
        <Text style={s.routeLabel}>{label}</Text>
        <Text style={[s.routeValue, !value && s.routePlaceholder]} numberOfLines={1}>
          {value ?? placeholder}
        </Text>
      </View>
    </Pressable>
  );
}

/** Card de endereços (Retirada → Entrega), com a linha tracejada entre os marcadores. */
export function RouteCard({
  from,
  to,
  fromPlaceholder,
  toPlaceholder,
  onFrom,
  onTo,
}: {
  from: string | null;
  to: string | null;
  fromPlaceholder: string;
  toPlaceholder: string;
  onFrom: () => void;
  onTo: () => void;
}) {
  return (
    <View style={s.route} testID="inicio-enderecos">
      <RouteRow
        kind="from"
        label="Retirada"
        value={from}
        placeholder={fromPlaceholder}
        onPress={onFrom}
      />
      <View style={s.dash} />
      <View style={s.divider} />
      <RouteRow kind="to" label="Entrega" value={to} placeholder={toPlaceholder} onPress={onTo} />
    </View>
  );
}

/** Botão principal preto "Chamar motoboy →". */
export function CallButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Chamar motoboy"
      onPress={onPress}
      style={({ pressed }) => [s.call, { opacity: pressed ? 0.9 : 1 }]}
    >
      <Text style={s.callText}>Chamar motoboy</Text>
      <Icon name="ArrowRight" size={22} color={visual.ink} />
    </Pressable>
  );
}

/** Texto do card de entrega em andamento, pela etapa do pedido. */
export function activeLine(
  status: OrderStatus,
  courier: string | null,
  minutes: number | null,
): { title: string; sub: string | null } {
  const who = courier?.split(' ')[0] ?? 'O motoboy';
  const eta = minutes != null ? ` · ~${minutes} min` : '';
  switch (status) {
    case 'aceita':
    case 'a_caminho_retirada':
      return { title: `${who} está indo buscar`, sub: 'A caminho da coleta' };
    case 'coletado':
    case 'em_transito':
      return { title: `${who} está levando`, sub: `A caminho da entrega${eta}` };
    case 'sem_profissionais':
      return { title: 'Nenhum motoboy livre agora', sub: 'Toque para tentar de novo' };
    default:
      return { title: 'Procurando um motoboy', sub: 'Leva poucos minutos' };
  }
}

/** Card da entrega em andamento: motoboy, etapa, tempo e destino. */
export function ActiveOrderCard({
  status,
  code,
  destination,
  courier,
  minutes,
  onPress,
}: {
  status: OrderStatus;
  code: string;
  destination: string;
  courier: CourierInfo | null;
  minutes: number | null;
  onPress: () => void;
}) {
  const line = activeLine(status, courier?.name ?? null, minutes);
  const searching = !courier;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Entrega em andamento. ${line.title}. Acompanhar`}
      onPress={onPress}
      testID="inicio-em-andamento"
      style={({ pressed }) => [s.active, { opacity: pressed ? 0.92 : 1 }]}
    >
      {searching ? (
        <View style={s.activeIcon}>
          <Icon name="Search" size={20} color={visual.ink} />
        </View>
      ) : (
        <Avatar url={courier.avatar} name={courier.name} size={44} tone="soft" />
      )}
      <View style={s.activeText}>
        <Text style={s.activeTitle} numberOfLines={1}>
          {line.title}
        </Text>
        <Text style={s.activeSub} numberOfLines={1}>
          {line.sub}
        </Text>
        <Text style={s.activeDest} numberOfLines={1}>
          #{code} · {destination}
        </Text>
      </View>
      <View style={s.activeBtn}>
        <Icon name="ChevronRight" size={20} color={visual.ink} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  welcome: {
    minHeight: 94,
    borderRadius: 20,
    backgroundColor: '#EFF4EC',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 14,
    paddingRight: 14,
    paddingVertical: 9,
    marginBottom: 3,
  },
  welcomeTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fontFamily.display,
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.7,
    color: ui.ink,
  },
  welcomeTitleSm: { fontSize: 21, lineHeight: 25 },
  switch: {
    flexDirection: 'row',
    backgroundColor: ui.fill,
    borderRadius: 16,
    padding: 4,
  },
  switchOpt: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  switchOn: {
    backgroundColor: '#FFFFFF',
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 1px 4px rgba(20,20,20,0.10)' } as object)
      : {
          shadowColor: '#141414',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.1,
          shadowRadius: 4,
          elevation: 2,
        }),
  },
  switchText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: ui.sub },
  switchTextOn: { color: ui.ink },
  route: {
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  markerCol: { width: 14, alignItems: 'center' },
  ring: { width: 13, height: 13, borderRadius: 7, borderWidth: 2.5, borderColor: ui.ink },
  square: { width: 12, height: 12, borderRadius: 3, backgroundColor: ui.lime },
  // Linha tracejada vertical entre os dois marcadores.
  dash: {
    position: 'absolute',
    left: 22,
    top: 36,
    height: 40,
    width: 0,
    borderLeftWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#B9BAB4',
  },
  divider: { height: 1, backgroundColor: ui.line, marginLeft: 28 },
  routeText: { flex: 1, minWidth: 0, gap: 1 },
  routeLabel: { fontFamily: fontFamily.body, fontSize: 12.5, color: ui.sub },
  routeValue: { fontFamily: fontFamily.bodyMedium, fontSize: 16, color: ui.ink },
  routePlaceholder: { color: ui.sub, fontFamily: fontFamily.body },
  call: {
    height: 54,
    borderRadius: 16,
    backgroundColor: visual.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  callText: { fontFamily: fontFamily.bodySemibold, fontSize: 16.5, color: visual.ink },
  active: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: visual.line,
    backgroundColor: visual.bg,
  },
  activeIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: visual.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeText: { flex: 1, minWidth: 0 },
  activeTitle: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
  activeSub: { fontSize: 13, color: visual.green, fontFamily: fontFamily.bodyMedium },
  activeDest: { fontSize: 12.5, color: visual.sub },
  activeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: visual.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
