import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { sendCode } from '@motofreela/db';
import { Modal, PhoneStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

/** A3 · Entrar com telefone */
export default function Telefone() {
  const { perfil, modo } = useLocalSearchParams<{ perfil?: string; modo?: string }>();
  const [social, setSocial] = useState<string | null>(null);
  return (
    <>
      <PhoneStep
        step={modo === 'entrar' ? undefined : '2 de 3'}
        onBack={() => router.back()}
        onSubmit={async (phone) => {
          const r = await sendCode(supabase, phone);
          router.push({
            pathname: '/(auth)/codigo',
            params: { phone, perfil: perfil ?? 'cliente', dev: r.devCode ?? '' },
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
        description="Esta opção será ligada quando as credenciais de produção forem configuradas. Por enquanto, entre com o celular."
        cancelLabel="Entendi"
      />
    </>
  );
}
