import { Stack } from 'expo-router';
import { useTheme } from '@motofreela/ui/native';

export default function GroupLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: 'slide_from_right',
      }}
    />
  );
}
