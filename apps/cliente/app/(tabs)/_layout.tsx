import { useMemo } from 'react';
import { Tabs } from 'expo-router';
import { useAuth, useUnreadMessages } from '@motofreela/auth';
import { PartnerTabBar } from '@motofreela/ui/native';
import { CLIENTE_TABS, type ClienteTab } from '../../src/tabs';

export default function TabsLayout() {
  const { client, profile } = useAuth();
  const { unread } = useUnreadMessages(client, profile?.id);
  // Ponto vermelho em Mensagens só quando há mensagem não lida.
  const items = useMemo(
    () => CLIENTE_TABS.map((t) => (t.key === 'mensagens' ? { ...t, badge: unread > 0 } : t)),
    [unread],
  );
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'shift' }}
      tabBar={({ state, navigation }) => (
        <PartnerTabBar<ClienteTab>
          items={items}
          center="index"
          labels
          animated
          active={state.routes[state.index]?.name as ClienteTab}
          onChange={(key) => navigation.navigate(key)}
        />
      )}
    >
      {CLIENTE_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.key} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
