import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AuthLayout, Button, ComingSoonNote, RadioCard } from '@motofreela/ui/native';
import { referral } from '../../src/referral';
import { goBack } from '../../src/nav';

type Perfil = 'cliente' | 'empresa' | 'motoboy';

/** A2 · Escolha do perfil */
export default function EscolhaPerfil() {
  const [perfil, setPerfil] = useState<Perfil>(referral.get() ? 'empresa' : 'cliente');
  // Quem chegou pelo link de indicação de um parceiro provavelmente tem uma empresa.
  useEffect(() => {
    void referral.ready.then(() => referral.get() && setPerfil('empresa'));
  }, []);
  return (
    <AuthLayout
      onBack={() => goBack('/(auth)')}
      step="1 de 3"
      title="Como você vai usar a MotoFreela?"
      subtitle="Dá para mudar depois nas configurações."
      footer={
        <Button
          label="Continuar"
          disabled={perfil === 'motoboy'}
          onPress={() => router.push({ pathname: '/(auth)/telefone', params: { perfil } })}
        />
      }
    >
      <View style={styles.list}>
        <RadioCard
          icon="Package"
          title="Quero usar no dia a dia"
          description="Enviar e receber objetos e pedir comida no Food"
          selected={perfil === 'cliente'}
          onPress={() => setPerfil('cliente')}
        />
        <RadioCard
          icon="Building2"
          title="Tenho uma empresa"
          description="Entregas recorrentes e motoboys por turno"
          selected={perfil === 'empresa'}
          onPress={() => setPerfil('empresa')}
        />
        <RadioCard
          icon="Bike"
          title="Sou motoboy"
          description="Receber oportunidades e trabalhar livre"
          selected={perfil === 'motoboy'}
          onPress={() => setPerfil('motoboy')}
        />
        {perfil === 'motoboy' ? (
          <ComingSoonNote text="O cadastro de motoboy é feito no app MotoFreela Entregador, onde você recebe as oportunidades." />
        ) : null}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ list: { gap: 10 } });
