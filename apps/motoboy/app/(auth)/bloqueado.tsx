import { StyleSheet, View } from 'react-native';
import { useAuth } from '@motofreela/auth';
import { signOut } from '@motofreela/db';
import { AuthLayout, Button, HeroIcon } from '@motofreela/ui/native';

export default function Bloqueado() {
  const { client } = useAuth();
  return (
    <AuthLayout
      top={
        <View style={styles.top}>
          <HeroIcon name="ShieldAlert" tone="warning" />
        </View>
      }
      title="Cadastro bloqueado"
      subtitle="Seu acesso foi suspenso pela equipe MotoFreela. Fale com o suporte para entender o motivo."
      footer={<Button label="Sair" variant="outline" onPress={() => signOut(client)} />}
    />
  );
}

const styles = StyleSheet.create({ top: { marginTop: 56 } });
