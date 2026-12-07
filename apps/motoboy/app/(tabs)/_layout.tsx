import { Tabs } from 'expo-router';
import { PartnerTabBar } from '@motofreela/ui/native';
import { MOTOBOY_TABS, type MotoboyTab } from '../../src/tabs';
import {
  useIncomingOffers,
  useLocationSender,
  useNotificationSounds,
  useOnline,
} from '../../src/work';

export default function TabsLayout() {
  const { online } = useOnline();
  // Posição a cada 10 s e oferta nova em tela cheia, em qualquer aba.
  useLocationSender(online);
  useIncomingOffers(online);
  useNotificationSounds();
  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => (
        <PartnerTabBar<MotoboyTab>
          items={MOTOBOY_TABS}
          center="index"
          labels
          animated
          active={state.routes[state.index]?.name as MotoboyTab}
          onChange={(key) => navigation.navigate(key)}
        />
      )}
    >
      {MOTOBOY_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.key} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
