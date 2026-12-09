import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { fontFamily, palette } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Modal } from './Overlay';
import { Text } from './Text';
import { useTheme } from './theme';

/** Bolinha de seleção (modo "Selecionar" das listas de histórico). */
export function SelectCheck({ on }: { on: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.check,
        on
          ? { backgroundColor: palette.lime, borderColor: palette.lime }
          : { borderColor: colors.border },
      ]}
    >
      {on ? <Icon name="Check" size={14} strokeWidth={3} color={palette.graphite} /> : null}
    </View>
  );
}

function Pill({
  icon,
  label,
  onPress,
  disabled,
  danger,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  const fg = danger ? '#C2410C' : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={[styles.pill, { backgroundColor: colors.fill, opacity: disabled ? 0.4 : 1 }]}
    >
      <Icon name={icon} size={15} color={fg} />
      <Text style={styles.pillText} color={fg}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface HistoryBarProps {
  selecting: boolean;
  count: number;
  /** Nada para limpar: a barra some. */
  empty?: boolean;
  onStart: () => void;
  onCancel: () => void;
  onDelete: () => Promise<void> | void;
  onClear: () => Promise<void> | void;
  /** "lançamentos", "notificações", "pedidos"… */
  noun: string;
  /** Só esconde para a pessoa (extratos, pedidos, conversas). */
  hideOnly?: boolean;
}

/**
 * Barra das listas de histórico: "Selecionar" e "Limpar".
 * Selecionando: quantos itens, "Excluir" e "Cancelar". Sempre pede confirmação.
 */
export function HistoryBar({
  selecting,
  count,
  empty,
  onStart,
  onCancel,
  onDelete,
  onClear,
  noun,
  hideOnly,
}: HistoryBarProps) {
  const { colors } = useTheme();
  const [ask, setAsk] = useState<'excluir' | 'limpar' | null>(null);
  const [busy, setBusy] = useState(false);
  const note = hideOnly
    ? 'Some só da sua lista. O registro continua guardado na MotoFreela.'
    : 'Não dá para desfazer.';
  const run = async () => {
    const what = ask;
    setBusy(true);
    try {
      if (what === 'excluir') await onDelete();
      if (what === 'limpar') await onClear();
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };
  if (empty && !selecting) return null;
  return (
    <View style={styles.bar} testID="historico-barra">
      {selecting ? (
        <>
          <Text style={styles.count} color={colors.textSecondary}>
            {count
              ? `${count} ${count === 1 ? 'selecionado' : 'selecionados'}`
              : 'Toque para escolher'}
          </Text>
          <Pill
            icon="Trash2"
            label="Excluir"
            danger
            disabled={!count}
            onPress={() => setAsk('excluir')}
          />
          <Pill icon="X" label="Cancelar" onPress={onCancel} />
        </>
      ) : (
        <>
          <View style={styles.flex} />
          <Pill icon="ListChecks" label="Selecionar" onPress={onStart} />
          <Pill icon="Trash2" label="Limpar" onPress={() => setAsk('limpar')} />
        </>
      )}
      <Modal
        visible={ask !== null}
        onClose={() => (busy ? undefined : setAsk(null))}
        tone="danger"
        icon="Trash2"
        title={
          ask === 'limpar'
            ? `Limpar ${noun}?`
            : `Excluir ${count} ${count === 1 ? 'item' : 'itens'}?`
        }
        description={
          ask === 'limpar'
            ? `${hideOnly ? 'O que já terminou' : 'Tudo'} sai da lista. ${note}`
            : note
        }
        confirmLabel={busy ? 'Excluindo…' : ask === 'limpar' ? 'Limpar' : 'Excluir'}
        cancelLabel="Voltar"
        onConfirm={() => void run()}
      />
    </View>
  );
}

/** "Carregar mais" no fim das listas paginadas. */
export function LoadMore({
  onPress,
  loading,
  label = 'Carregar mais',
}: {
  onPress: () => void;
  loading?: boolean;
  label?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={loading}
      onPress={onPress}
      style={[styles.more, { borderColor: colors.border }]}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <Text style={styles.moreText} color={colors.text}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 },
  count: { flex: 1, fontSize: 13.5, fontFamily: fontFamily.bodyMedium },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  pillText: { fontSize: 13, fontFamily: fontFamily.bodySemibold },
  more: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontSize: 14, fontFamily: fontFamily.bodySemibold },
});
