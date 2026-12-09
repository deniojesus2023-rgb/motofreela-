import { StyleSheet, View } from 'react-native';
import { EmptyState, Screen, Skeleton, Text } from '@motofreela/ui/native';
import { useCampaigns } from '../../src/campaigns';
import { PromoCard } from '../../src/PromoCard';
import { RoundPanel } from '../../src/Activation';
import { BackHeader, SurfaceCard } from '../../src/Visual';

/** 48c/48d · Promoções: bônus valendo agora em destaque, desafios e indique e ganhe. */
export default function Campanhas() {
  const { list, reload } = useCampaigns();
  // Bônus valendo agora primeiro.
  const sorted = [...(list ?? [])].sort((a, b) => Number(!!b.bonus_now) - Number(!!a.bonus_now));
  return (
    <Screen>
      <BackHeader title="Promoções" />
      {!list ? (
        <View style={styles.gap}>
          <Skeleton height={130} rounded={24} />
          <Skeleton height={150} rounded={24} />
        </View>
      ) : sorted.length ? (
        <View style={styles.gap}>
          {sorted.map((c) =>
            c.round ? (
              // Bônus com ativação: dá para ativar e acompanhar aqui mesmo.
              <View key={c.id} style={styles.gap} testID="promocao-rodada">
                <PromoCard c={c} />
                <SurfaceCard>
                  <RoundPanel c={c} onChanged={() => void reload()} />
                </SurfaceCard>
              </View>
            ) : (
              <PromoCard key={c.id} c={c} />
            ),
          )}
        </View>
      ) : (
        <SurfaceCard>
          <EmptyState
            icon="Megaphone"
            title="Nenhuma promoção agora"
            description="Quando uma campanha começar, ela aparece aqui e em Ganhos."
          />
        </SurfaceCard>
      )}
      <Text variant="caption" tone="secondary">
        Só contam entregas concluídas com o código do cliente.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { gap: 12 } });
