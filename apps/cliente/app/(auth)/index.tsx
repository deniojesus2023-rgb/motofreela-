import { Linking } from 'react-native';
import { router } from 'expo-router';
import { Onboarding } from '../../src/Onboarding';

const PARCEIRO_URL = 'https://motofreela-parceiro.deniojesus2023.workers.dev';

/** 15b · Boas-vindas cliente (sempre claro) */
export default function BoasVindas() {
  return (
    <Onboarding
      onCreate={() => router.push('/(auth)/perfil')}
      onEnter={() => router.push({ pathname: '/(auth)/telefone', params: { modo: 'entrar' } })}
      onPartner={() => void Linking.openURL(PARCEIRO_URL)}
    />
  );
}
