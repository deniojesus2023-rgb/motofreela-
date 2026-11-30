import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { AuthLayout, Button, HeroIcon } from '@motofreela/ui/native';

/** B2 · Conta criada */
export default function Pronto() {
  const { profile } = useAuth();
  const first = profile?.full_name.split(' ')[0] ?? '';
  return (
    <AuthLayout
      top={
        <View style={styles.top}>
          <HeroIcon name="PartyPopper" />
        </View>
      }
      title={`Tudo pronto${first ? `, ${first}` : ''}!`}
      subtitle="Sua conta está ativa. Que tal fazer a primeira entrega? A coleta costuma levar menos de 10 minutos."
      footer={
        <>
          <Button label="Fazer primeira entrega" onPress={() => router.replace('/(tabs)')} />
          <Button
            label="Explorar o app"
            variant="secondary"
            onPress={() => router.replace('/(tabs)')}
          />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({ top: { marginTop: 56 } });
