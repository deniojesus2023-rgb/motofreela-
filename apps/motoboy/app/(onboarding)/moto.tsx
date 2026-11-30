import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { isValidPlate, maskPlateInput } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import {
  AuthLayout,
  Button,
  Chip,
  FormError,
  Input,
  SectionLabel,
  StepProgress,
} from '@motofreela/ui/native';

const EQUIPMENT = [
  'Baú',
  'Bag térmica',
  'Capa de chuva',
  'Suporte de celular',
  'Carregador veicular',
];

export default function Moto() {
  const { client, profile } = useAuth();
  const [model, setModel] = useState('');
  const [plate, setPlate] = useState('');
  const [year, setYear] = useState('');
  const [color, setColor] = useState('');
  const [items, setItems] = useState<string[]>(['Baú']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const y = Number(year);
  const ok =
    model.trim().length > 2 &&
    isValidPlate(plate) &&
    y >= 1990 &&
    y <= new Date().getFullYear() + 1;

  const submit = async () => {
    if (!ok || !profile) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client
      .from('courier_vehicles')
      .insert({
        courier_id: profile.id,
        model: model.trim(),
        plate: maskPlateInput(plate),
        year: y,
        color: color.trim() || null,
      });
    if (e) {
      setBusy(false);
      return setError(e.code === '23505' ? 'Esta placa já está cadastrada.' : rpcMessage(e));
    }
    await client.from('courier_equipment').delete().eq('courier_id', profile.id);
    if (items.length)
      await client
        .from('courier_equipment')
        .insert(items.map((item) => ({ courier_id: profile.id, item })));
    setBusy(false);
    router.back();
  };

  return (
    <AuthLayout
      onBack={() => router.back()}
      step="Etapa 2 de 5"
      top={<StepProgress total={5} current={2} />}
      title="Sua moto"
      subtitle="O cliente vê o modelo e a placa para reconhecer você na coleta."
      footer={
        <>
          <FormError message={error} />
          <Button label="Salvar" onPress={submit} disabled={!ok} loading={busy} />
        </>
      }
    >
      <Input
        label="Modelo"
        value={model}
        onChangeText={setModel}
        placeholder="Honda CG 160 Fan"
        autoCapitalize="words"
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Input
            label="Placa"
            value={plate}
            onChangeText={(t) => setPlate(maskPlateInput(t))}
            autoCapitalize="characters"
            placeholder="QPT3F47"
            error={plate.length === 7 && !isValidPlate(plate) ? 'Placa inválida' : undefined}
          />
        </View>
        <View style={styles.flex}>
          <Input
            label="Ano"
            value={year}
            onChangeText={(t) => setYear(t.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            placeholder="2021"
          />
        </View>
      </View>
      <Input label="Cor (opcional)" value={color} onChangeText={setColor} placeholder="Preta" />
      <SectionLabel>Equipamentos</SectionLabel>
      <View style={styles.chips}>
        {EQUIPMENT.map((e) => (
          <Chip
            key={e}
            size="sm"
            label={e}
            selected={items.includes(e)}
            onPress={() => setItems((l) => (l.includes(e) ? l.filter((x) => x !== e) : [...l, e]))}
          />
        ))}
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
