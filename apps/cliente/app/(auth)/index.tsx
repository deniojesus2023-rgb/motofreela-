import { Linking } from 'react-native';
import { router } from 'expo-router';
import { BrandWelcome } from '@motofreela/ui/native';

const PARCEIRO_URL = 'https://motofreela-parceiro.deniojesus2023.workers.dev';

/** 15b · Boas-vindas cliente (sempre claro) */
export default function BoasVindas() {
  return (
    <BrandWelcome
      variant="light"
      title="Entregas, comida e motoboys quando você precisar."
      text="Objetos, compras e turnos, com rastreio ao vivo."
      primary={{ label: 'Criar conta', onPress: () => router.push('/(auth)/perfil') }}
      secondary={{
        label: 'Já tenho conta',
        onPress: () => router.push({ pathname: '/(auth)/telefone', params: { modo: 'entrar' } }),
      }}
      footLink={{
        text: 'É motoboy?',
        link: 'Baixe o app Parceiro',
        onPress: () => void Linking.openURL(PARCEIRO_URL),
      }}
    />
  );
}
