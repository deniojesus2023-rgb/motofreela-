import { Pressable, StyleSheet, View } from 'react-native';
import { formatRelativeDay } from '@motofreela/core';
import { palette } from '../tokens';
import { AuthLayout } from './AuthSteps';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState, Skeleton } from './Feedback';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface InboxItem {
  id: string;
  title: string;
  body: string;
  icon: string;
  tone: 'sucesso' | 'aviso' | 'alerta' | 'neutro';
  at: string;
  unread: boolean;
  url?: string;
}

export interface InboxScreenProps {
  items: InboxItem[] | null;
  onBack: () => void;
  onOpen: (item: InboxItem) => void;
  onMarkAll: () => void;
  /** Cartão extra no topo (ex.: ativar notificações). */
  header?: React.ReactNode;
  footer?: React.ReactNode;
}

const TONE: Record<InboxItem['tone'], { bg: string; fg: string }> = {
  sucesso: { bg: palette.successBg, fg: palette.successFg },
  aviso: { bg: palette.limeSoft, fg: palette.graphite },
  alerta: { bg: palette.warningBg, fg: palette.warningFg },
  neutro: { bg: '#ECEEEA', fg: palette.graphite },
};

/** Sininho: notificações da pessoa, mais novas primeiro. */
export function InboxScreen({
  items,
  onBack,
  onOpen,
  onMarkAll,
  header,
  footer,
}: InboxScreenProps) {
  const { colors } = useTheme();
  const unread = (items ?? []).filter((i) => i.unread).length;
  return (
    <AuthLayout onBack={onBack} headerTitle="Notificações" footer={footer}>
      {header}
      {unread ? (
        <View style={styles.bar}>
          <Text variant="small" tone="secondary">
            {unread} {unread === 1 ? 'nova' : 'novas'}
          </Text>
          <Button
            label="Marcar todas como lidas"
            variant="ghost"
            size="sm"
            iconLeft="CheckCheck"
            onPress={onMarkAll}
          />
        </View>
      ) : null}
      {items === null ? (
        <>
          <Skeleton height={72} rounded={18} />
          <Skeleton height={72} rounded={18} />
          <Skeleton height={72} rounded={18} />
        </>
      ) : items.length ? (
        <Card padding={0}>
          {items.map((n, i) => (
            <Pressable
              key={n.id}
              accessibilityRole="button"
              onPress={() => onOpen(n)}
              style={({ pressed }) => [
                styles.row,
                i ? { borderTopWidth: 1, borderTopColor: colors.border } : null,
                n.unread ? { backgroundColor: colors.primarySoft } : null,
                pressed ? { opacity: 0.7 } : null,
              ]}
            >
              <View style={[styles.icon, { backgroundColor: TONE[n.tone].bg }]}>
                <Icon name={n.icon as IconName} size={18} color={TONE[n.tone].fg} />
              </View>
              <View style={styles.flex}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {n.title}
                </Text>
                <Text variant="small" tone="secondary" numberOfLines={2}>
                  {n.body}
                </Text>
                <Text variant="caption" tone="secondary">
                  {formatRelativeDay(new Date(n.at))}
                </Text>
              </View>
              {n.unread ? <View style={styles.dot} /> : null}
            </Pressable>
          ))}
        </Card>
      ) : (
        <EmptyState
          icon="Bell"
          title="Nenhuma notificação"
          description="Os avisos dos seus pedidos e mensagens aparecem aqui."
        />
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: palette.error },
});
