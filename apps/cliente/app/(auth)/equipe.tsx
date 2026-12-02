import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { isValidPhoneBR, maskMoneyInput, maskPhoneInput, toE164BR } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import {
  AuthLayout,
  Badge,
  Button,
  FormError,
  Input,
  ListGroup,
  ListItem,
} from '@motofreela/ui/native';
import { goBack } from '../../src/nav';

interface Invite {
  phone: string;
}

/** B4 · Quem pode pedir pela empresa? */
export default function Equipe() {
  const { client, profile } = useAuth();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [limit, setLimit] = useState(maskMoneyInput('150000'));
  const [phone, setPhone] = useState('');
  const [invites, setInvites] = useState<Invite[]>([]);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    client
      .from('company_members')
      .select('company_id')
      .eq('profile_id', profile?.id ?? '')
      .eq('role', 'admin')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setCompanyId(data?.company_id ?? null));
  }, [client, profile?.id]);

  const invite = async () => {
    const e164 = toE164BR(phone);
    if (!companyId || !e164) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('invite_company_member', {
      p_company: companyId,
      p_phone: e164,
      p_monthly_limit: limit.cents / 100,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setInvites((l) => [...l, { phone }]);
    setPhone('');
    setAdding(false);
  };

  const finish = async () => {
    if (companyId) {
      await client
        .from('companies')
        .update({ monthly_limit_default: limit.cents / 100 })
        .eq('id', companyId);
    }
    router.replace('/(auth)/pronto');
  };

  return (
    <AuthLayout
      onBack={() => goBack('/(auth)')}
      step="5 de 5"
      title="Quem pode pedir pela empresa?"
      subtitle="Convide colaboradores agora ou depois. Cada um usa o próprio login."
      footer={
        <>
          <Button label="Concluir cadastro" onPress={finish} />
          <Button
            label="Pular por enquanto"
            variant="ghost"
            onPress={() => router.replace('/(auth)/pronto')}
          />
        </>
      }
    >
      <Input
        label="Limite mensal por colaborador"
        value={limit.text}
        onChangeText={(t) => setLimit(maskMoneyInput(t))}
        keyboardType="number-pad"
      />
      <ListGroup>
        <ListItem
          icon="UserRound"
          title={profile?.full_name ?? 'Você'}
          subtitle="Administradora · você"
          right={<Badge label="Admin" tone="lime" />}
        />
        {invites.map((i) => (
          <ListItem
            key={i.phone}
            icon="Send"
            title={i.phone}
            subtitle="Convite enviado"
            right={<Badge label="Pendente" tone="warning" />}
          />
        ))}
        <ListItem
          icon="UserPlus"
          title="Adicionar colaborador"
          subtitle="Por e-mail ou WhatsApp"
          chevron
          onPress={() => setAdding((v) => !v)}
        />
      </ListGroup>
      {adding ? (
        <View style={styles.add}>
          <Input
            label="WhatsApp do colaborador"
            value={phone}
            onChangeText={(t) => setPhone(maskPhoneInput(t))}
            keyboardType="phone-pad"
            placeholder="(31) 90000-0000"
          />
          <Button
            label="Enviar convite"
            variant="dark"
            size="sm"
            onPress={invite}
            disabled={!isValidPhoneBR(phone, { mobileOnly: true })}
            loading={busy}
          />
        </View>
      ) : null}
      <FormError message={error} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ add: { gap: 10 } });
