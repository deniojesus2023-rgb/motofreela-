import { useLocalSearchParams } from 'expo-router';
import { sendCode, verifyCode } from '@motofreela/db';
import { CodeStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { goBack } from '../../src/nav';

/** 16b · Código (cliente). Depois de confirmar, o porteiro do app decide o próximo passo. */
export default function Codigo() {
  const { phone, perfil, modo, dev } = useLocalSearchParams<{
    phone: string;
    perfil?: string;
    modo?: string;
    dev?: string;
  }>();
  return (
    <CodeStep
      variant="light"
      showSteps={modo !== 'entrar'}
      onBack={() => goBack('/(auth)')}
      onChangePhone={() => goBack('/(auth)')}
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
      onResend={() => sendCode(supabase, phone ?? '')}
    />
  );
}
