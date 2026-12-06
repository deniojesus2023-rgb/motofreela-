import { useEffect } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FormError, PartnerTabBar } from '@motofreela/ui/native';
import { MOTOBOY_BAR, MOTOBOY_TABS, type MotoboyTab } from '../../src/tabs';
import { OnlineRing } from '../../src/OnlineRing';
import {
  useDashboard,
  useIncomingOffers,
  useLocationSender,
  useNotificationSounds,
  useOnline,
} from '../../src/work';

export default function TabsLayout() {
  const { online, toggle, busy, error } = useOnline();
  const { data, reload } = useDashboard();
  const insets = useSafeAreaInsets();
  // Posição a cada 10 s e oferta nova em tela cheia, em qualquer aba.
  useLocationSender(online);
  useIncomingOffers(online);
  useNotificationSounds();
  // Ganhos do dia para o anel da meta no botão.
  useEffect(() => {
    void reload();
    const id = setInterval(() => void reload(), 60_000);
    return () => clearInterval(id);
  }, [online, reload]);
  return (
    <Tabs
      initialRouteName="index"
      backBehavior="history"
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => {
        const active = state.routes[state.index]?.name as MotoboyTab;
        return (
          <>
            {error ? (
              <View
                pointerEvents="box-none"
                style={{
                  position: 'absolute',
                  left: 16,
                  right: 16,
                  bottom: 76 + Math.max(insets.bottom, 34) + 56,
                }}
              >
                <FormError message={error} />
              </View>
            ) : null}
            <PartnerTabBar<MotoboyTab>
              items={MOTOBOY_BAR}
              centerNode={
                <OnlineRing
                  online={online}
                  busy={busy}
                  earnings={Number(data?.hoje ?? 0)}
                  onToggle={() => void toggle()}
                  onOpen={() => void reload()}
                />
              }
              active={active === 'agenda' ? 'perfil' : active}
              onChange={(key) => navigation.navigate(key)}
            />
          </>
        );
      }}
    >
      {MOTOBOY_TABS.map((t) => (
        <Tabs.Screen key={t.key} name={t.key} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
