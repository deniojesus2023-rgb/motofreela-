import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { deleteAccount, signOut } from '@motofreela/db';
import { View } from 'react-native';
import {
  AccountScreen,
  InstallAppButton,
  Button,
  Card,
  SectionLabel,
  Segmented,
  Switch,
  Text,
} from '@motofreela/ui/native';
import { useAppearance } from '../../src/themePreference';
import { useSoundPreference } from '../../src/sounds';
import { pickAndUploadAvatar } from '../../src/avatar';

export default function Perfil() {
  const { client, profile, refreshProfile } = useAuth();
  const { preference, setPreference } = useAppearance();
  const sound = useSoundPreference();
  if (!profile) return null;
  return (
    <AccountScreen
      name={profile.full_name}
      phone={profile.phone}
      email={profile.contact_email}
      cpfMasked={profile.cpf_masked}
      avatarUrl={profile.avatar_url}
      onChangePhoto={async () => {
        if (await pickAndUploadAvatar(profile.id)) await refreshProfile();
      }}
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
      <InstallAppButton />
      <SectionLabel>Sons</SectionLabel>
      <Card padding={14}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Sons e vibração</Text>
            <Text variant="small" tone="secondary">
              Alerta de nova entrega, código, ganhos e mensagens.
            </Text>
          </View>
          <Switch value={sound.on} onValueChange={sound.set} accessibilityLabel="Sons e vibração" />
        </View>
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
        label="MotoFreela Indica"
        variant="outline"
        iconLeft="Gift"
        onPress={() => router.push('/indica')}
      />
      <Button
        label="Meus preços"
        variant="outline"
        iconLeft="Wallet"
        onPress={() => router.push('/(onboarding)/precos')}
      />
    </AccountScreen>
  );
}
