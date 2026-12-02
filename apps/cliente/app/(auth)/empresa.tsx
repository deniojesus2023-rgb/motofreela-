import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { isValidCNPJ, maskCNPJInput } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { AuthLayout, Button, FormError, Icon, Input, Text, useTheme } from '@motofreela/ui/native';
import { lookupCnpj, splitAddress } from '../../src/cnpj';
import { isReferralFormat, normalizeReferral, referral } from '../../src/referral';
import { goBack } from '../../src/nav';

type Owner = { code: string; name: string };

/** B3 · Dados da empresa (preenche pelo CNPJ via BrasilAPI) */
export default function Empresa() {
  const { client } = useAuth();
  const [cnpj, setCnpj] = useState('');
  const [legal, setLegal] = useState('');
  const [trade, setTrade] = useState('');
  const [address, setAddress] = useState('');
  const [looking, setLooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cnpjOk = isValidCNPJ(cnpj);
  const { colors } = useTheme();
  const [isNew, setIsNew] = useState<boolean | null>(null);
  // 16 · Indicação: vem do link do parceiro (30 dias) ou é digitada; a empresa pode remover.
  const [owner, setOwner] = useState<Owner | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);

  const resolveCode = async (code: string) => {
    const { data } = await client.rpc('referral_code_owner', { p_code: code });
    return (data as Owner | null) ?? null;
  };

  useEffect(() => {
    let alive = true;
    void referral.ready.then(async () => {
      const code = referral.get();
      if (!code) return;
      const o = await resolveCode(code);
      if (!alive) return;
      if (o) setOwner(o);
      else referral.clear();
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!cnpjOk) return setIsNew(null);
    let alive = true;
    void client.rpc('cnpj_available', { p_cnpj: cnpj }).then(({ data }) => {
      if (alive) setIsNew(data ?? null);
    });
    return () => {
      alive = false;
    };
  }, [client, cnpj, cnpjOk]);

  const applyTyped = async () => {
    const code = normalizeReferral(typed);
    if (!isReferralFormat(code)) return setTypedError('Use o formato NOME-XXX, como RAFAEL-7K2.');
    const o = await resolveCode(code);
    if (!o) return setTypedError('Código não encontrado. Confira com quem indicou.');
    referral.set(o.code);
    setOwner(o);
    setTyping(false);
    setTypedError(null);
  };
  const removeCode = () => {
    referral.clear();
    setOwner(null);
    setTyped('');
  };

  useEffect(() => {
    if (!cnpjOk) return;
    let alive = true;
    setLooking(true);
    lookupCnpj(cnpj).then((info) => {
      if (!alive) return;
      setLooking(false);
      if (!info) return;
      setLegal((v) => v || info.legalName);
      setTrade((v) => v || info.tradeName);
      setAddress((v) => v || info.address);
    });
    return () => {
      alive = false;
    };
  }, [cnpj, cnpjOk]);

  const ok =
    cnpjOk &&
    isNew !== false &&
    legal.trim().length > 2 &&
    trade.trim().length > 1 &&
    address.trim().length > 4;

  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    setError(null);
    const a = splitAddress(address);
    const { error: e } = await client.rpc('create_company', {
      p_cnpj: cnpj,
      p_legal_name: legal,
      p_trade_name: trade,
      p_street: a.street,
      p_number: a.number,
      p_district: a.district,
      p_referral_code: owner?.code,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    referral.clear();
    router.replace('/(auth)/equipe');
  };

  return (
    <AuthLayout
      onBack={() => goBack('/(auth)')}
      step="4 de 5"
      title="Dados da empresa"
      subtitle="Preenchemos o resto a partir do CNPJ."
      footer={
        <>
          <FormError message={error} />
          <Button label="Continuar" onPress={submit} disabled={!ok} loading={busy} />
        </>
      }
    >
      {owner ? (
        <View style={[styles.ref, { backgroundColor: colors.fill }]}>
          <Icon name="Gift" size={16} color={colors.textSecondary} />
          <Text variant="small" tone="secondary" style={styles.flex}>
            Indicada por{' '}
            <Text variant="small" style={styles.bold}>
              {owner.name}
            </Text>{' '}
            · código {owner.code}
          </Text>
          <Pressable accessibilityRole="button" onPress={removeCode} hitSlop={10}>
            <Text variant="small" style={styles.bold}>
              Remover
            </Text>
          </Pressable>
        </View>
      ) : typing ? (
        <Input
          label="Código de indicação"
          value={typed}
          onChangeText={(t) => {
            setTyped(t.toUpperCase());
            setTypedError(null);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="RAFAEL-7K2"
          onSubmitEditing={() => void applyTyped()}
          onBlur={() => typed.trim() && void applyTyped()}
          error={typedError ?? undefined}
          helper="Opcional. De quem indicou a MotoFreela para você."
        />
      ) : null}
      <Input
        label="CNPJ"
        value={cnpj}
        onChangeText={(t) => setCnpj(maskCNPJInput(t))}
        keyboardType="number-pad"
        helper={
          looking ? 'Buscando dados da empresa…' : isNew ? 'Empresa nova na MotoFreela' : undefined
        }
        error={
          cnpj.replace(/\D/g, '').length === 14 && !cnpjOk
            ? 'CNPJ inválido'
            : isNew === false
              ? 'Esta empresa já está cadastrada. Peça um convite ao administrador dela.'
              : undefined
        }
      />
      <Input label="Razão social" value={legal} onChangeText={setLegal} />
      <Input label="Nome fantasia" value={trade} onChangeText={setTrade} />
      <Input
        label="Endereço principal"
        value={address}
        onChangeText={setAddress}
        placeholder="Rua, número — bairro"
      />
      {!owner && !typing ? (
        <Button
          label="Tenho um código de indicação"
          variant="ghost"
          size="sm"
          onPress={() => setTyping(true)}
        />
      ) : null}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  ref: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
});
