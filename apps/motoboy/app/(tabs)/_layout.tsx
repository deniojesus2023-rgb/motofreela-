import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OnlineQuickToggle, PartnerTabBar } from '@motofreela/ui/native';
import { MOTOBOY_TABS, type MotoboyTab } from '../../src/tabs';
import {
  useIncomingOffers,
  useLocationSender,
  useNotificationSounds,
  useOnline,
} from '../../src/work';

/** Abas com a pílula online flutuante (no Início fica o deslizar; Perfil não muda). */
const QUICK_TOGGLE: MotoboyTab[] = ['oportunidades', 'agenda', 'ganhos'];

export default function TabsLayout() {
  const { online, toggle, busy } = useOnline();
  const insets = useSafeAreaInsets();
  // Posição a cada 10 s e oferta nova em tela cheia, em qualquer aba.
  useLocationSender(online);
  useIncomingOffers(online);
  useNotificationSounds();
  return (
    <Tabs
      initialRouteName="index"
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => {
        const active = state.routes[state.index]?.name as MotoboyTab;
        return (
          <>
            {QUICK_TOGGLE.includes(active) ? (
              <View
                pointerEvents="box-none"
                style={{
                  position: 'absolute',
                  right: 16,
                  bottom: 76 + Math.max(insets.bottom, 34) + 14,
                }}
              >
                <OnlineQuickToggle online={online} busy={busy} onToggle={() => void toggle()} />
              </View>
            ) : null}
            <PartnerTabBar<MotoboyTab>
              items={MOTOBOY_TABS}
              center="index"
              active={active}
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
