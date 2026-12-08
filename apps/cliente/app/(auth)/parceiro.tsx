import { StyleSheet, View } from 'react-native';
import { useAuth } from '@motofreela/auth';
import { signOut } from '@motofreela/db';
import { AuthLayout, Button, HeroIcon } from '@motofreela/ui/native';

/** Conta de motoboy aberta no app do cliente. */
export default function Parceiro() {
  const { client } = useAuth();
  return (
    <AuthLayout
      top={
        <View style={styles.top}>
          <HeroIcon name="Bike" />
        </View>
      }
      title="Esta é uma conta de entregador"
      subtitle="Para receber oportunidades e acompanhar seus ganhos, use o app MotoFreela Entregador com este mesmo celular."
      footer={
        <Button label="Sair e usar outra conta" variant="outline" onPress={() => signOut(client)} />
      }
    />
  );
}

const styles = StyleSheet.create({ top: { marginTop: 56 } });
