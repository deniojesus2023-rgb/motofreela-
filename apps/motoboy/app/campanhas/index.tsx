import { StyleSheet, View } from 'react-native';
import { AuthLayout, EmptyState, Skeleton, Text } from '@motofreela/ui/native';
import { CampaignBanner } from '../../src/CampaignBanner';
import { useCampaigns } from '../../src/campaigns';
import { goBack } from '../../src/nav';

/** Promoções ativas: todas as campanhas no ar para este motoboy. */
export default function Campanhas() {
  const { list } = useCampaigns();
  return (
    <AuthLayout
      onBack={() => goBack('/(tabs)')}
      headerTitle="Promoções ativas"
      title="Promoções ativas"
      subtitle="Bata as metas e ganhe prêmios e bônus na carteira."
    >
      {!list ? (
        <View style={styles.gap}>
          <Skeleton height={140} rounded={20} />
          <Skeleton height={140} rounded={20} />
        </View>
      ) : list.length ? (
        <View style={styles.gap}>
          {list.map((c) => (
            <CampaignBanner key={c.id} c={c} wide />
          ))}
        </View>
      ) : (
        <EmptyState
          icon="Megaphone"
          title="Nenhuma promoção agora"
          description="Quando uma campanha começar, ela aparece aqui e no seu Início."
        />
      )}
      <Text variant="caption" tone="secondary">
        Só contam entregas concluídas com o código do cliente.
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ gap: { gap: 12 } });
