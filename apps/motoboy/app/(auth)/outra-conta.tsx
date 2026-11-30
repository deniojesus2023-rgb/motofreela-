import { StyleSheet, View } from 'react-native';
import { useAuth } from '@motofreela/auth';
import { signOut } from '@motofreela/db';
import { AuthLayout, Button, HeroIcon } from '@motofreela/ui/native';

/** Conta de cliente/empresa aberta no app do parceiro. */
export default function OutraConta() {
  const { client } = useAuth();
  return (
    <AuthLayout
      top={
        <View style={styles.top}>
          <HeroIcon name="UserRound" />
        </View>
      }
      title="Esta conta é de cliente"
      subtitle="Para pedir entregas, use o app MotoFreela. Para ser parceiro, cadastre-se com outro número de celular."
      footer={
        <Button label="Sair e usar outra conta" variant="outline" onPress={() => signOut(client)} />
      }
    />
  );
}

const styles = StyleSheet.create({ top: { marginTop: 56 } });
