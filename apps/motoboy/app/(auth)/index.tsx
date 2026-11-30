import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AuthLayout, Button, Logo, Text } from '@motofreela/ui/native';

/** C1 · Boas-vindas parceiro (fundo grafite) */
export default function BoasVindasParceiro() {
  return (
    <AuthLayout
      dark
      top={
        <View style={styles.top}>
          <Logo size={22} on="escuro" />
        </View>
      }
      title="Trabalhe quando quiser. Receba no Pix."
      subtitle="Cadastro gratuito. Você define seus preços e horários."
      footer={
        <>
          <Button
            label="Quero ser parceiro"
            onPress={() =>
              router.push({ pathname: '/(auth)/telefone', params: { modo: 'cadastro' } })
            }
          />
          <Button
            label="Já tenho cadastro"
            variant="outlineLight"
            onPress={() =>
              router.push({ pathname: '/(auth)/telefone', params: { modo: 'entrar' } })
            }
          />
          <Text variant="small" align="center" color="#9AA09A">
            Leva cerca de 5 minutos.
          </Text>
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 48, marginBottom: 8 },
});
