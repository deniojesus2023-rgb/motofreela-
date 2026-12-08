import { View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  EmptyState,
  Logo,
  Screen,
  Text,
  BOTTOM_TAB_BAR_CLEARANCE,
} from '@motofreela/ui/native';

/** Tela provisória da Etapa 1. As telas reais chegam nas etapas indicadas. */
export function Placeholder({ title, stage }: { title: string; stage: string }) {
  return (
    <Screen bottomInset={BOTTOM_TAB_BAR_CLEARANCE}>
      <View style={{ marginTop: 12, marginBottom: 8 }}>
        <Logo />
      </View>
      <Text variant="title1">{title}</Text>
      <Card>
        <EmptyState
          icon="Hammer"
          title="Em construção"
          description={`Esta tela chega na ${stage}.`}
        />
      </Card>
      <Button
        label="Ver design system"
        variant="outline"
        iconLeft="Palette"
        onPress={() => router.push('/preview')}
      />
    </Screen>
  );
}
