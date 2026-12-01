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
  Switch,
  Text,
} from '@motofreela/ui/native';
import { useSoundPreference } from '../../src/sounds';
import { pickAndUploadAvatar } from '../../src/avatar';

const ROLE_LABEL: Record<string, string> = {
  cliente: 'Cliente',
  empresa_membro: 'Empresa',
  motoboy: 'Parceiro',
  admin: 'Equipe',
};

export default function Perfil() {
  const { client, profile, refreshProfile } = useAuth();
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
      roleLabel={ROLE_LABEL[profile.role] ?? profile.role}
      onSignOut={() => signOut(client)}
      onDeleteAccount={() => deleteAccount(client)}
    >
      <InstallAppButton />
      <SectionLabel>Sons</SectionLabel>
      <Card padding={14}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Sons e vibração</Text>
            <Text variant="small" tone="secondary">
              Motoboy encontrado, entrega concluída e mensagens.
            </Text>
          </View>
          <Switch value={sound.on} onValueChange={sound.set} accessibilityLabel="Sons e vibração" />
        </View>
      </Card>
      <Button
        label="Suporte"
        variant="outline"
        iconLeft="LifeBuoy"
        onPress={() => router.push('/suporte')}
      />
      <Button
        label="Contratar motoboy por turno"
        variant="outline"
        iconLeft="UserRoundPlus"
        onPress={() => router.push('/turno/catalogo')}
      />
    </AccountScreen>
  );
}
