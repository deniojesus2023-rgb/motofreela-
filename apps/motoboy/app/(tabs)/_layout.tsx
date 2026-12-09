import { Tabs } from 'expo-router';
import { BottomTabBar } from '@motofreela/ui/native';
import { MOTOBOY_TABS, useTabBarHidden, type MotoboyTab } from '../../src/tabs';
import {
  useIncomingOffers,
  useLocationSender,
  useNotificationSounds,
  useOnline,
} from '../../src/work';

export default function TabsLayout() {
  const { online } = useOnline();
  const barHidden = useTabBarHidden();
  // Posição a cada 10 s e oferta nova em tela cheia, em qualquer aba.
  useLocationSender(online);
  useIncomingOffers(online);
  useNotificationSounds();
  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) =>
        barHidden && state.routes[state.index]?.name === 'index' ? null : (
          <BottomTabBar<MotoboyTab>
            items={MOTOBOY_TABS}
            active={state.routes[state.index]?.name as MotoboyTab}
            onChange={(key) => navigation.navigate(key)}
          />
        )
      }
    >
      {MOTOBOY_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.key} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
