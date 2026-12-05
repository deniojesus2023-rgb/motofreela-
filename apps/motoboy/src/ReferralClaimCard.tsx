import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { rpcMessage } from '@motofreela/db';
import { Button, Card, FormError, Input, Text } from '@motofreela/ui/native';
import { supabase } from './supabase';

interface Status {
  claimed: boolean;
  referrer: string | null;
  can_claim: boolean;
}

/**
 * "Fui indicado por um motoboy": o motoboy novo informa o código de quem o indicou.
 * Só aparece nos primeiros 30 dias do cadastro e antes da primeira entrega.
 */
export function ReferralClaimCard({ onClaimed }: { onClaimed?: () => void }) {
  const [st, setSt] = useState<Status | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('courier_referral_status');
    setSt((data as unknown as Status) ?? null);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!st || (!st.can_claim && !st.claimed)) return null;
  if (st.claimed)
    return st.referrer ? (
      <Card padding={16}>
        <Text variant="small" tone="secondary">
          Você foi indicado por{' '}
          <Text variant="small" style={styles.bold}>
            {st.referrer}
          </Text>
          .
        </Text>
      </Card>
    ) : null;

  const send = async () => {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.rpc('courier_claim_referral', { p_code: code.trim() });
    setBusy(false);
    if (error) return setErr(rpcMessage(error));
    setCode('');
    await load();
    onClaimed?.();
  };

  return (
    <Card padding={16}>
      <View style={styles.gap}>
        <Text variant="bodyStrong">Foi indicado por um motoboy?</Text>
        <Text variant="small" tone="secondary">
          Informe o código dele antes da sua primeira entrega. Quando você bater as metas, vocês
          dois ganham.
        </Text>
        <Input
          label="Código de quem te indicou"
          value={code}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={16}
          onChangeText={(t) => setCode(t.toUpperCase())}
        />
        <FormError message={err} />
        <Button
          label={busy ? 'Enviando…' : 'Confirmar indicação'}
          disabled={busy || code.trim().length < 4}
          onPress={() => void send()}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 10 },
  bold: { fontWeight: '700' },
});
