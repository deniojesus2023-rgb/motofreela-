import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { palette } from '../tokens';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { Text } from './Text';
import { installGuide, useInstallState, webPushPermission } from './pwa';

/**
 * Convite para ativar as notificações no navegador / app instalado.
 * iPhone só recebe push com o app aberto pela tela inicial: aí o convite vira "instale primeiro".
 */
export function PushPromptCard({
  onEnable,
  reason,
}: {
  onEnable: () => Promise<boolean>;
  reason: string;
}) {
  const { web, device, standalone } = useInstallState();
  const [perm, setPerm] = useState(webPushPermission());
  const [busy, setBusy] = useState(false);
  if (!web || perm === 'granted' || perm === 'denied') return null;
  const needsInstall = device === 'ios' && !standalone;
  if (perm === 'indisponivel' && !needsInstall) return null;

  const enable = async () => {
    setBusy(true);
    try {
      await onEnable();
    } finally {
      setPerm(webPushPermission());
      setBusy(false);
    }
  };
  return (
    <Card tone="ink" padding={14}>
      <View style={styles.row}>
        <View style={styles.icon}>
          <Icon name="BellRing" size={20} color={palette.graphite} />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyStrong" color="#FFFFFF">
            {needsInstall ? 'Instale para receber avisos' : 'Ative as notificações'}
          </Text>
          <Text variant="small" color="#BEC2BE">
            {needsInstall
              ? `No iPhone, as notificações chegam pelo app na tela inicial. ${reason}`
              : reason}
          </Text>
        </View>
      </View>
      <Button
        label={needsInstall ? 'Ver como instalar' : 'Ativar notificações'}
        size="sm"
        loading={busy}
        onPress={() => (needsInstall ? installGuide.open() : void enable())}
        style={{ marginTop: 12 }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
