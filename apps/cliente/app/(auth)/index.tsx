import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AuthLayout, Button, Logo, Text } from '@motofreela/ui/native';

/** A1 · Boas-vindas */
export default function BoasVindas() {
  return (
    <AuthLayout
      top={
        <View style={styles.top}>
          <Logo size={22} />
        </View>
      }
      title="Entregas e motoboys quando você precisar."
      subtitle="Mande um objeto, retire uma compra ou contrate um motoboy por turno em Mateus Leme."
      footer={
        <>
          <Button label="Criar conta" onPress={() => router.push('/(auth)/perfil')} />
          <Button
            label="Já tenho conta"
            variant="outline"
            onPress={() =>
              router.push({ pathname: '/(auth)/telefone', params: { modo: 'entrar' } })
            }
          />
          <Text variant="small" tone="secondary" align="center">
            É motoboy? Baixe o app MotoFreela Parceiro.
          </Text>
        </>
      }
    />
  );
}

const styles = StyleSheet.create({ top: { marginTop: 48, marginBottom: 8 } });
