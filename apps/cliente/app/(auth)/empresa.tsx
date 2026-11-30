import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { isValidCNPJ, maskCNPJInput } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { AuthLayout, Button, FormError, Input } from '@motofreela/ui/native';
import { lookupCnpj, splitAddress } from '../../src/cnpj';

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
    cnpjOk && legal.trim().length > 2 && trade.trim().length > 1 && address.trim().length > 4;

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
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    router.replace('/(auth)/equipe');
  };

  return (
    <AuthLayout
      onBack={() => router.back()}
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
      <Input
        label="CNPJ"
        value={cnpj}
        onChangeText={(t) => setCnpj(maskCNPJInput(t))}
        keyboardType="number-pad"
        helper={looking ? 'Buscando dados da empresa…' : undefined}
        error={cnpj.replace(/\D/g, '').length === 14 && !cnpjOk ? 'CNPJ inválido' : undefined}
      />
      <Input label="Razão social" value={legal} onChangeText={setLegal} />
      <Input label="Nome fantasia" value={trade} onChangeText={setTrade} />
      <Input
        label="Endereço principal"
        value={address}
        onChangeText={setAddress}
        placeholder="Rua, número — bairro"
      />
    </AuthLayout>
  );
}
