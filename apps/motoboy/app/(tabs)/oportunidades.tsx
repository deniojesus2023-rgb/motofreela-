import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormError,
  Screen,
  Segmented,
  SkeletonCard,
  TAB_BAR_CLEARANCE,
  Text,
} from '@motofreela/ui/native';
import { OfferCard } from '../../src/OfferCard';
import { useOffers, useOnline } from '../../src/work';

type Aba = 'avulsas' | 'turnos';

/** 02 · Central de oportunidades. */
export default function Oportunidades() {
  const { online, toggle, busy } = useOnline();
  const { offers, respond } = useOffers();
  const [aba, setAba] = useState<Aba>('avulsas');
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);

  const avulsas = (offers ?? []).filter((o) => o.order_id);
  const turnos = (offers ?? []).filter((o) => !o.order_id);
  const list = aba === 'avulsas' ? avulsas : turnos;

  return (
    <Screen bottomInset={TAB_BAR_CLEARANCE}>
      <View style={styles.head}>
        <Text variant="title1">Oportunidades</Text>
        <Badge label={online ? 'Online' : 'Offline'} tone={online ? 'success' : 'neutral'} dot />
      </View>
      <Segmented<Aba>
        accessibilityLabel="Tipo de oportunidade"
        value={aba}
        onChange={setAba}
        options={[
          { value: 'avulsas', label: `Avulsas${avulsas.length ? ` · ${avulsas.length}` : ''}` },
          { value: 'turnos', label: `Turnos${turnos.length ? ` · ${turnos.length}` : ''}` },
        ]}
      />
      {last ? (
        <Card tone="limeSoft" padding={12}>
          <Text variant="small">{last}</Text>
        </Card>
      ) : null}
      <FormError message={error} />
      {!online && !list.length ? (
        <Card>
          <EmptyState
            icon="Power"
            title="Você está offline"
            description="Fique online para receber oportunidades."
            actionLabel={busy ? 'Aguarde…' : 'Ficar online'}
            onAction={() => void toggle()}
          />
        </Card>
      ) : offers === null ? (
        <>
          <SkeletonCard />
          <SkeletonCard />
        </>
      ) : list.length ? (
        list.map((o) => (
          <OfferCard
            key={o.id}
            offer={o}
            onOpen={() => router.push({ pathname: '/oferta/[id]', params: { id: o.id } })}
            onRespond={async (accept) => {
              setError(null);
              try {
                await respond(o.id, accept);
                setLast(
                  o.shift
                    ? accept
                      ? 'Pronto! O turno está na sua agenda.'
                      : 'Turno recusado. O cliente foi avisado.'
                    : accept
                      ? `Aceita · ${o.order?.code ?? ''}. Siga para a retirada.`
                      : `Recusada · ${o.order?.code ?? ''}`,
                );
                if (accept && o.order_id)
                  router.push({ pathname: '/entrega/[id]', params: { id: o.order_id } });
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Não foi possível responder.');
              }
            }}
          />
        ))
      ) : (
        <Card>
          <EmptyState
            icon="Radar"
            title="Sem oportunidades agora"
            description={
              aba === 'turnos'
                ? 'Quando uma empresa quiser contratar você por turno, aparece aqui.'
                : 'Avisamos assim que surgir algo perto.'
            }
          />
        </Card>
      )}
      <Button
        label="Mensagens recebidas (WhatsApp)"
        variant="ghost"
        size="sm"
        iconLeft="MessageCircle"
        onPress={() => router.push('/whatsapp')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
});
