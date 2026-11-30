import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { clientSeesPrice, formatBRL, MATEUS_LEME_RULE, toCents } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  Card,
  FormError,
  ListGroup,
  Segmented,
  StepProgress,
  Stepper,
  Text,
} from '@motofreela/ui/native';

const brl = (v: number) => formatBRL(toCents(v));

/** Etapa 5 · Meus preços (com a prévia de como o cliente vê) */
export default function Precos() {
  const { client, profile } = useAuth();
  const [turno, setTurno] = useState(140);
  const [hora, setHora] = useState(35);
  const [min, setMin] = useState(9.9);
  const [km, setKm] = useState(1.8);
  const [fuel, setFuel] = useState<'incluso' | 'parte'>('incluso');
  const [fuelV, setFuelV] = useState(20);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pct = Math.round(MATEUS_LEME_RULE.platformFeePct * 100);

  useEffect(() => {
    if (!profile) return;
    client
      .from('courier_pricing')
      .select('*')
      .eq('courier_id', profile.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return;
        setTurno(Number(data.shift_price));
        setHora(Number(data.extra_hour));
        setMin(Number(data.min_delivery));
        setKm(Number(data.per_km));
        setFuel(data.fuel_rule);
        setFuelV(Number(data.fuel_allowance));
      });
  }, [client, profile]);

  const save = async () => {
    if (!profile) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client.from('courier_pricing').upsert({
      courier_id: profile.id,
      shift_price: turno,
      shift_hours: 5,
      extra_hour: hora,
      min_delivery: min,
      per_km: km,
      fuel_rule: fuel,
      fuel_allowance: fuel === 'parte' ? fuelV : 0,
      per_delivery_package: 30,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    router.back();
  };

  return (
    <AuthLayout
      onBack={() => router.back()}
      step="Etapa 5 de 5"
      top={<StepProgress total={5} current={5} />}
      title="Meus preços"
      subtitle="Use o − e o + para ajustar. A prévia mostra na hora como o cliente vê o seu preço."
      footer={
        <>
          <FormError message={error} />
          <Button label="Salvar preços" onPress={save} loading={busy} />
        </>
      }
    >
      <Card padding={14}>
        <Stepper
          label="Turno de 5h"
          value={turno}
          onChange={setTurno}
          step={5}
          min={50}
          max={600}
          format={brl}
        />
        <Stepper
          label="Hora adicional"
          value={hora}
          onChange={setHora}
          step={1}
          min={10}
          max={150}
          format={brl}
        />
        <Stepper
          label="Mínimo por entrega"
          value={min}
          onChange={setMin}
          step={0.5}
          min={5}
          max={60}
          format={brl}
        />
        <Stepper
          label="Por km"
          value={km}
          onChange={setKm}
          step={0.1}
          min={0.5}
          max={10}
          format={brl}
        />
      </Card>
      <Card padding={14}>
        <Text variant="bodyStrong">Combustível nos turnos</Text>
        <Segmented
          accessibilityLabel="Combustível nos turnos"
          value={fuel}
          onChange={setFuel}
          options={[
            { value: 'incluso', label: 'Incluso' },
            { value: 'parte', label: 'À parte' },
          ]}
        />
        <Text variant="small" tone="tertiary">
          {fuel === 'incluso'
            ? 'Você paga o combustível. O cliente vê só o valor do turno.'
            : 'O cliente vê a ajuda de combustível separada no resumo e paga junto com o turno.'}
        </Text>
        {fuel === 'parte' ? (
          <Stepper
            label="Ajuda por turno"
            value={fuelV}
            onChange={setFuelV}
            step={5}
            min={0}
            max={100}
            format={brl}
          />
        ) : null}
      </Card>
      <Card tone="ink">
        <Text variant="label" color={palette.lime}>
          Como o cliente vê
        </Text>
        <ListGroup style={styles.preview}>
          <View style={styles.line}>
            <Text color="#BEC2BE">Turno de 5h</Text>
            <Text variant="bodyStrong" color="#FFFFFF">
              {formatBRL(clientSeesPrice(toCents(turno)))}
            </Text>
          </View>
          <View style={styles.line}>
            <Text color="#BEC2BE">Hora adicional</Text>
            <Text variant="bodyStrong" color="#FFFFFF">
              {formatBRL(clientSeesPrice(toCents(hora)))}
            </Text>
          </View>
          {fuel === 'parte' ? (
            <View style={styles.line}>
              <Text color="#BEC2BE">Ajuda de combustível</Text>
              <Text variant="bodyStrong" color="#FFFFFF">
                {brl(fuelV)}
              </Text>
            </View>
          ) : null}
        </ListGroup>
        <Text variant="caption" color="#9AA09A">
          Inclui a taxa da plataforma de {pct}%. Você recebe o valor que definiu.
        </Text>
      </Card>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  preview: { backgroundColor: 'transparent', gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
});
