import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { deleteAccount, signOut } from '@motofreela/db';
import { AccountScreen, Button } from '@motofreela/ui/native';

const ROLE_LABEL: Record<string, string> = {
  cliente: 'Cliente',
  empresa_membro: 'Empresa',
  motoboy: 'Parceiro',
  admin: 'Equipe',
};

export default function Perfil() {
  const { client, profile } = useAuth();
  if (!profile) return null;
  return (
    <AccountScreen
      name={profile.full_name}
      phone={profile.phone}
      email={profile.contact_email}
      cpfMasked={profile.cpf_masked}
      roleLabel={ROLE_LABEL[profile.role] ?? profile.role}
      onSignOut={() => signOut(client)}
      onDeleteAccount={() => deleteAccount(client)}
    >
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
      <Button
        label="Ver design system"
        variant="outline"
        iconLeft="Palette"
        onPress={() => router.push('/preview')}
      />
    </AccountScreen>
  );
}
