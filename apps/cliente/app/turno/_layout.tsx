import { Stack } from 'expo-router';
import { light } from '@motofreela/ui';

export default function PedidoLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: light.bg },
        animation: 'slide_from_right',
      }}
    />
  );
}
