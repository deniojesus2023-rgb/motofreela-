import { Tabs } from 'expo-router';
import { MOTOBOY_TABS } from '../../src/tabs';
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
      // Sem barra de abas: o menu do topo do Início leva às outras telas.
      tabBar={() => null}
    >
      {MOTOBOY_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.key} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
