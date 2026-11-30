import { router, useLocalSearchParams } from 'expo-router';
import { sendCode, verifyCode } from '@motofreela/db';
import { CodeStep } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';

export default function Codigo() {
  const { phone, dev } = useLocalSearchParams<{ phone: string; dev?: string }>();
  return (
    <CodeStep
      onBack={() => router.back()}
      phone={phone ?? ''}
      devCode={dev || undefined}
      onVerify={async (code) => {
        await verifyCode(supabase, phone ?? '', code, 'motoboy');
      }}
      onResend={async () => (await sendCode(supabase, phone ?? '')).devCode}
    />
  );
}
