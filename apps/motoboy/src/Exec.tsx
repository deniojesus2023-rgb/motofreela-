/**
 * Peças da Execução da entrega (44): cabeçalho flutuante, linha da rota,
 * casas do código e teclado numérico.
 */
import { Fragment, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { fontFamilyCss, palette } from '@motofreela/ui';
import { Avatar, Icon, Text, useCardShadow, useTheme, type IconName } from '@motofreela/ui/native';
import { brl } from './work';

export const mono = Platform.OS === 'web' ? fontFamilyCss.mono : 'monospace';

/** Fundo dos botões secundários (#F3F4F1 no claro). */
export function useSoftBg() {
  const { colors, scheme } = useTheme();
  return scheme === 'dark' ? colors.fill : '#F3F4F1';
}

/** 44 · Barra flutuante: voltar, valor, código, progresso das 5 etapas e SOS. */
export function ExecHeader({
  amount,
  code,
  step,
  onBack,
  onSos,
}: {
  amount: number | string | null | undefined;
  code: string;
  step: number;
  onBack: () => void;
  onSos: () => void;
}) {
  const { colors } = useTheme();
  const shadow = useCardShadow();
  const soft = useSoftBg();
  return (
    <View
      style={[styles.head, { backgroundColor: colors.surface, borderColor: colors.border }, shadow]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Voltar"
        onPress={onBack}
        style={[styles.headBtn, { backgroundColor: soft }]}
      >
        <Icon name="ArrowLeft" size={20} color={colors.text} />
      </Pressable>
      <View style={styles.flex}>
        <View style={styles.headRow}>
          <Text style={[styles.headValue, { color: colors.text }]} numberOfLines={1}>
            {brl(amount)}
          </Text>
          <Text
            style={[styles.headCode, { color: colors.textSecondary, fontFamily: mono }]}
            numberOfLines={1}
          >
            {code}
          </Text>
        </View>
        <View
          style={styles.progress}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Etapa ${step} de 5`}
          accessibilityValue={{ min: 1, max: 5, now: step }}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <View
              key={n}
              style={[
                styles.seg,
                {
                  backgroundColor:
                    n < step ? colors.text : n === step ? palette.lime : colors.border,
                },
              ]}
            />
          ))}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="SOS"
        onPress={onSos}
        style={[styles.headBtn, styles.sos]}
      >
        <Icon name="Siren" size={20} color="#B91C1C" />
      </Pressable>
    </View>
  );
}

type Stop = {
  kind: 'retirada' | 'entrega';
  label: string;
  address: string;
  detail?: string | null;
  state: 'feito' | 'atual' | 'depois';
  avatar?: { url: string | null; name: string } | null;
};

function Marker({ kind, state }: Pick<Stop, 'kind' | 'state'>) {
  const { colors } = useTheme();
  const round = kind === 'retirada' ? 9 : 5;
  if (state === 'atual')
    return (
      <View style={[styles.marker, styles.halo, { borderRadius: round + 4 }]}>
        <View style={[styles.markerIn, { borderRadius: round, backgroundColor: palette.lime }]} />
      </View>
    );
  if (state === 'feito')
    return (
      <View style={styles.marker}>
        <View
          style={[
            styles.markerIn,
            styles.center,
            { borderRadius: round, backgroundColor: colors.text },
          ]}
        >
          <Icon name="Check" size={11} strokeWidth={3} color={colors.surface} />
        </View>
      </View>
    );
  return (
    <View style={styles.marker}>
      <View
        style={[
          styles.markerIn,
          { borderRadius: round, borderWidth: 1.5, borderColor: colors.textSecondary },
        ]}
      />
    </View>
  );
}

/** Retirada (círculo) e entrega (quadrado) ligadas por uma linha, com os botões embaixo. */
export function RouteTimeline({
  stops,
  actions,
}: {
  stops: Stop[];
  actions: { icon: IconName; label: string; onPress: () => void; primary?: boolean }[];
}) {
  const { colors, scheme } = useTheme();
  const shadow = useCardShadow();
  const soft = useSoftBg();
  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, shadow]}
    >
      {stops.map((s, i) => (
        <Fragment key={s.kind}>
          <View style={styles.stop}>
            <View style={styles.rail}>
              <Marker kind={s.kind} state={s.state} />
              {i < stops.length - 1 ? (
                <View style={[styles.line, { backgroundColor: colors.border }]} />
              ) : null}
            </View>
            <View style={[styles.flex, i < stops.length - 1 && styles.stopGap]}>
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                {s.label}
              </Text>
              <Text
                style={[
                  styles.address,
                  { color: colors.text, fontWeight: s.state === 'atual' ? '700' : '500' },
                ]}
                numberOfLines={2}
              >
                {s.address}
              </Text>
              {s.detail ? (
                <Text variant="caption" tone="secondary">
                  {s.detail}
                </Text>
              ) : null}
            </View>
            {s.avatar ? (
              <Avatar url={s.avatar.url} name={s.avatar.name} size={34} radius={12} />
            ) : null}
          </View>
        </Fragment>
      ))}
      {actions.length ? (
        <View style={styles.actions}>
          {actions.map((a) => {
            const fg = a.primary ? (scheme === 'dark' ? palette.graphite : '#FFFFFF') : colors.text;
            return (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                onPress={a.onPress}
                style={({ pressed }) => [
                  styles.action,
                  a.primary ? styles.actionPrimary : null,
                  {
                    backgroundColor: a.primary
                      ? scheme === 'dark'
                        ? '#FFFFFF'
                        : palette.graphite
                      : soft,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <Icon name={a.icon} size={16} color={fg} />
                <Text style={[styles.actionText, { color: fg }]}>{a.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** 4 casas de 66 px para o código do cliente. */
export function CodeBoxes({
  value,
  length = 4,
  state,
}: {
  value: string;
  length?: number;
  state: 'normal' | 'erro' | 'ok';
}) {
  const { colors, scheme } = useTheme();
  const bg = scheme === 'dark' ? colors.surface : '#FFFFFF';
  return (
    <View
      style={styles.boxes}
      accessible
      accessibilityLabel={`Código: ${value.length} de ${length} números digitados`}
      testID="codigo-casas"
    >
      {Array.from({ length }, (_, i) => {
        const ch = value[i];
        const cur = i === value.length && state === 'normal';
        const border =
          state === 'erro'
            ? colors.error
            : state === 'ok'
              ? palette.lime
              : cur
                ? scheme === 'dark'
                  ? palette.lime
                  : colors.text
                : colors.border;
        return (
          <View
            key={i}
            style={[
              styles.box,
              {
                backgroundColor: bg,
                borderColor: border,
                borderWidth: cur || state !== 'normal' ? 2 : 1,
              },
            ]}
          >
            {ch ? (
              <Text style={[styles.boxText, { color: colors.text }]}>{ch}</Text>
            ) : cur ? (
              <View style={[styles.caret, { backgroundColor: colors.text }]} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Teclado numérico 3×4 com apagar. */
export function ExecKeypad({
  onKey,
  disabled,
}: {
  onKey: (k: string) => void;
  disabled?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const bg = scheme === 'dark' ? colors.surface : '#FFFFFF';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
  return (
    <View style={styles.pad}>
      {keys.map((k, i) =>
        k === '' ? (
          <View key={i} style={styles.key} />
        ) : (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={k === 'del' ? 'Apagar' : k}
            disabled={disabled}
            onPress={() => onKey(k)}
            style={({ pressed }) => [
              styles.key,
              k !== 'del' && { backgroundColor: bg },
              { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
            ]}
          >
            {k === 'del' ? (
              <Icon name="Delete" size={22} color={colors.text} />
            ) : (
              <Text style={[styles.keyText, { color: colors.text }]}>{k}</Text>
            )}
          </Pressable>
        ),
      )}
    </View>
  );
}

/** Título da folha: "ETAPA 1 DE 5" e o nome da etapa. */
export function SheetTitle({
  kicker,
  title,
  right,
}: {
  kicker: string;
  title: string;
  right?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.titleRow}>
      <View style={styles.flex}>
        <Text style={[styles.kicker, { color: colors.textSecondary }]} numberOfLines={1}>
          {kicker.toUpperCase()}
        </Text>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  head: {
    height: 62,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 9,
  },
  headBtn: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sos: { backgroundColor: '#FEE2E2' },
  headRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  headValue: { fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  headCode: { fontSize: 11, flexShrink: 1 },
  progress: { flexDirection: 'row', gap: 4, marginTop: 7 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  card: { borderRadius: 24, borderWidth: 1, padding: 16 },
  stop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stopGap: { paddingBottom: 16 },
  rail: { width: 22, alignItems: 'center', alignSelf: 'stretch' },
  marker: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  halo: { backgroundColor: 'rgba(203,250,56,.28)' },
  markerIn: { width: 14, height: 14 },
  line: { width: 2, flex: 1, marginTop: 4, borderRadius: 1 },
  address: { fontSize: 15, marginTop: 1 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 16 },
  action: {
    height: 46,
    borderRadius: 15,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionPrimary: { flex: 1 },
  actionText: { fontSize: 14, fontWeight: '700' },
  boxes: { flexDirection: 'row', gap: 10 },
  box: { flex: 1, height: 66, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  boxText: { fontSize: 26, fontWeight: '700' },
  caret: { width: 2, height: 26, borderRadius: 1 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  key: {
    width: '31.5%',
    flexGrow: 1,
    height: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 22, fontWeight: '600' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.7, marginTop: 2 },
});
