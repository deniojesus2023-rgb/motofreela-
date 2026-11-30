import { Tabs } from 'expo-router';
import { TabBar } from '@motofreela/ui/native';
import { CLIENTE_TABS, type ClienteTab } from '../../src/tabs';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigation }) => (
        <TabBar<ClienteTab>
          items={CLIENTE_TABS}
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
