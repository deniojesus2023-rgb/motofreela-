import { router } from 'expo-router';
import {
  Button,
  Card,
  Logo,
  Screen,
  SectionLabel,
  Segmented,
  TAB_BAR_CLEARANCE,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { useAppearance } from '../../src/themePreference';

export default function Perfil() {
  const { scheme } = useTheme();
  const { preference, setPreference } = useAppearance();
  return (
    <Screen bottomInset={TAB_BAR_CLEARANCE}>
      <Logo on={scheme === 'dark' ? 'escuro' : 'claro'} />
      <Text variant="title1">Perfil</Text>
      <SectionLabel>Aparência</SectionLabel>
      <Card padding={14}>
        <Segmented
          accessibilityLabel="Aparência"
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'claro', label: 'Claro' },
            { value: 'escuro', label: 'Escuro' },
            { value: 'sistema', label: 'Sistema' },
          ]}
        />
        <Text variant="small" tone="secondary">
          Fica salvo neste aparelho.
        </Text>
      </Card>
      <Text tone="secondary">Dados, documentos, preços e suporte chegam nas Etapas 3, 6 e 7.</Text>
      <Button
        label="Ver design system"
        variant="outline"
        iconLeft="Palette"
        onPress={() => router.push('/preview')}
      />
    </Screen>
  );
}
