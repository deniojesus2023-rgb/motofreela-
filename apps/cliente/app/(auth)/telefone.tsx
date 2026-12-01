import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { sendCode } from '@motofreela/db';
import { Modal, PhoneStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

/** 16a · Celular (cliente) */
export default function Telefone() {
  const { perfil, modo } = useLocalSearchParams<{ perfil?: string; modo?: string }>();
  const [social, setSocial] = useState<string | null>(null);
  return (
    <>
      <PhoneStep
        variant="light"
        showSteps={modo !== 'entrar'}
        onBack={() => router.back()}
        onSubmit={async (phone) => {
          const r = await sendCode(supabase, phone);
          router.push({
            pathname: '/(auth)/codigo',
            params: { phone, perfil: perfil ?? 'cliente', modo: modo ?? '', dev: r.devCode ?? '' },
          });
        }}
        onGoogle={() => setSocial('Google')}
        onApple={() => setSocial('Apple')}
        onEmail={() => router.push('/(auth)/email')}
      />
      <Modal
        visible={social !== null}
        onClose={() => setSocial(null)}
        icon="Info"
        title={`Entrar com ${social ?? ''}`}
        description="Esta opção será ligada em breve. Por enquanto, entre com o celular ou com e-mail e senha."
        cancelLabel="Entendi"
      />
    </>
  );
}
