import { useLocalSearchParams } from 'expo-router';
import { sendCode, verifyCode } from '@motofreela/db';
import { CodeStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { goBack } from '../../src/nav';

/** 16d · Código (parceiro, sempre escuro) */
export default function Codigo() {
  const { phone, modo, dev } = useLocalSearchParams<{
    phone: string;
    modo?: string;
    dev?: string;
  }>();
  return (
    <CodeStep
      variant="light"
      showSteps={modo === 'cadastro'}
      onBack={() => goBack('/(auth)')}
      onChangePhone={() => goBack('/(auth)')}
      phone={phone ?? ''}
      devCode={dev || undefined}
      onVerify={async (code) => {
        await verifyCode(supabase, phone ?? '', code, 'motoboy');
      }}
      onResend={() => sendCode(supabase, phone ?? '')}
    />
  );
}
