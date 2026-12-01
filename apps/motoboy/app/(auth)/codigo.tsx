import { router, useLocalSearchParams } from 'expo-router';
import { sendCode, verifyCode } from '@motofreela/db';
import { CodeStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

/** 16d · Código (parceiro, sempre escuro) */
export default function Codigo() {
  const { phone, modo } = useLocalSearchParams<{ phone: string; modo?: string }>();
  return (
    <CodeStep
      variant="dark"
      showSteps={modo === 'cadastro'}
      onBack={() => router.back()}
      onChangePhone={() => router.back()}
      phone={phone ?? ''}
      onVerify={async (code) => {
        await verifyCode(supabase, phone ?? '', code, 'motoboy');
      }}
      onResend={() => sendCode(supabase, phone ?? '')}
    />
  );
}
