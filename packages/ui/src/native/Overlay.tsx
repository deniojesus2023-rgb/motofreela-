import type { ReactNode } from 'react';
import { Modal as RNModal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius } from '../tokens';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Folha inferior com alça 40×5 e cantos de 24. */
export function BottomSheet({ visible, onClose, title, children }: BottomSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <RNModal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.fill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: Math.max(insets.bottom, 16) + 8 },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.inputBorder }]} />
          {title ? (
            <Text variant="title3" accessibilityRole="header" style={styles.sheetTitle}>
              {title}
            </Text>
          ) : null}
          {children}
        </View>
      </View>
    </RNModal>
  );
}

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: IconName;
  tone?: 'default' | 'danger';
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm?: () => void;
  children?: ReactNode;
}

/** Diálogo centralizado (confirmações, cancelamento com motivo). */
export function Modal({
  visible,
  onClose,
  title,
  description,
  icon,
  tone = 'default',
  confirmLabel = 'Confirmar',
  cancelLabel = 'Voltar',
  onConfirm,
  children,
}: ModalProps) {
  const { colors } = useTheme();
  return (
    <RNModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[styles.fill, styles.center]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.surface }]}>
          {icon ? (
            <View
              style={[
                styles.dialogIcon,
                { backgroundColor: tone === 'danger' ? '#FEE2E2' : colors.primarySoft },
              ]}
            >
              <Icon name={icon} size={22} color={tone === 'danger' ? colors.error : colors.text} />
            </View>
          ) : null}
          <Text variant="title2" accessibilityRole="header">
            {title}
          </Text>
          {description ? <Text tone="tertiary">{description}</Text> : null}
          {children}
          <View style={styles.actions}>
            {onConfirm ? (
              <Button
                label={confirmLabel}
                variant={tone === 'danger' ? 'danger' : 'primary'}
                onPress={onConfirm}
              />
            ) : null}
            <Button label={cancelLabel} variant="ghost" onPress={onClose} />
          </View>
        </View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  center: { justifyContent: 'center', padding: 20 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(19,23,19,0.45)' },
  sheet: {
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    paddingHorizontal: 20,
    gap: 14,
  },
  handle: { width: 40, height: 5, borderRadius: 999, alignSelf: 'center', marginTop: 10 },
  sheetTitle: { marginTop: 4 },
  dialog: { borderRadius: radius.xxl, padding: 20, gap: 10 },
  dialogIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { gap: 4, marginTop: 8 },
});
