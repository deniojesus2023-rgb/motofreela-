import { router, useLocalSearchParams } from 'expo-router';
import { sendCode } from '@motofreela/db';
import { PhoneStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

export default function Telefone() {
  const { modo } = useLocalSearchParams<{ modo?: string }>();
  return (
    <PhoneStep
      step={modo === 'cadastro' ? 'Etapa 1 de 5' : undefined}
      onBack={() => router.back()}
      onSubmit={async (phone) => {
        const r = await sendCode(supabase, phone);
        router.push({ pathname: '/(auth)/codigo', params: { phone, dev: r.devCode ?? '' } });
      }}
    />
  );
}
