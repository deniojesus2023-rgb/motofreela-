import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { deleteAccount, signOut } from '@motofreela/db';
import { AccountScreen, Button, Card, SectionLabel, Segmented, Text } from '@motofreela/ui/native';
import { useAppearance } from '../../src/themePreference';

export default function Perfil() {
  const { client, profile } = useAuth();
  const { preference, setPreference } = useAppearance();
  if (!profile) return null;
  return (
    <AccountScreen
      name={profile.full_name}
      phone={profile.phone}
      email={profile.contact_email}
      cpfMasked={profile.cpf_masked}
      roleLabel="Parceiro"
      onSignOut={() => signOut(client)}
      onDeleteAccount={() => deleteAccount(client)}
    >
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
      <Button
        label="Avaliações"
        variant="outline"
        iconLeft="Star"
        onPress={() => router.push('/avaliacoes')}
      />
      <Button
        label="Documentação"
        variant="outline"
        iconLeft="FileText"
        onPress={() => router.push('/documentacao')}
      />
      <Button
        label="Suporte"
        variant="outline"
        iconLeft="LifeBuoy"
        onPress={() => router.push('/suporte')}
      />
      <Button
        label="Perfil profissional"
        variant="outline"
        iconLeft="IdCard"
        onPress={() => router.push('/perfil-profissional')}
      />
      <Button
        label="Meus preços"
        variant="outline"
        iconLeft="Wallet"
        onPress={() => router.push('/(onboarding)/precos')}
      />
      <Button
        label="Ver design system"
        variant="outline"
        iconLeft="Palette"
        onPress={() => router.push('/preview')}
      />
    </AccountScreen>
  );
}
