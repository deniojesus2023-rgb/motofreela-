import { Tabs } from 'expo-router';
import { TabBar } from '@motofreela/ui/native';
import { MOTOBOY_TABS, type MotoboyTab } from '../../src/tabs';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => (
        <TabBar<MotoboyTab>
          items={MOTOBOY_TABS}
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
