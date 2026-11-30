import { router, useLocalSearchParams } from 'expo-router';
import { sendCode, verifyCode } from '@motofreela/db';
import { CodeStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

/** A4 · Código de verificação. Depois de confirmar, o porteiro do app decide o próximo passo. */
export default function Codigo() {
  const { phone, perfil, dev } = useLocalSearchParams<{
    phone: string;
    perfil?: string;
    dev?: string;
  }>();
  return (
    <CodeStep
      step="2 de 3"
      onBack={() => router.back()}
      phone={phone ?? ''}
      devCode={dev || undefined}
      onVerify={async (code) => {
        await verifyCode(
          supabase,
          phone ?? '',
          code,
          perfil === 'empresa' ? 'empresa_membro' : 'cliente',
        );
      }}
      onResend={async () => (await sendCode(supabase, phone ?? '')).devCode}
    />
  );
}
