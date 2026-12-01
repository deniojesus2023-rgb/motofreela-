import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { sendCode } from '@motofreela/db';
import { Modal, PhoneStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

/** 16c · Celular (parceiro, sempre escuro) */
export default function Telefone() {
  const { modo } = useLocalSearchParams<{ modo?: string }>();
  const [social, setSocial] = useState<string | null>(null);
  return (
    <>
      <PhoneStep
        variant="dark"
        showSteps={modo === 'cadastro'}
        text="Enviamos um código por SMS. É por ele que chegam suas oportunidades."
        onBack={() => router.back()}
        onSubmit={async (phone) => {
          const r = await sendCode(supabase, phone);
          router.push({
            pathname: '/(auth)/codigo',
            params: { phone, modo: modo ?? '', dev: r.devCode ?? '' },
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
