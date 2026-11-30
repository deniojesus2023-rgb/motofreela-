import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import {
  AuthLayout,
  Badge,
  Button,
  HeroIcon,
  ListGroup,
  ListItem,
  Modal,
} from '@motofreela/ui/native';

/** C4 · Em análise */
export default function Analise() {
  const [suporte, setSuporte] = useState(false);
  return (
    <AuthLayout
      top={
        <View style={styles.top}>
          <HeroIcon name="Hourglass" tone="warning" />
        </View>
      }
      title="Recebemos tudo!"
      subtitle="Vamos conferir seus documentos em até 24 horas. Avisamos por WhatsApp e notificação."
      footer={
        <>
          <Button
            label="Configurar meus preços"
            onPress={() => router.push('/(onboarding)/precos')}
          />
          <Button
            label="Falar com o suporte"
            variant="secondary"
            onPress={() => setSuporte(true)}
          />
        </>
      }
    >
      <ListGroup>
        <ListItem
          icon="Check"
          title="Dados e moto"
          subtitle="Enviados"
          right={<Badge label="Feito" tone="limeSoft" />}
        />
        <ListItem
          icon="FileSearch"
          title="Documentos"
          subtitle="Em análise"
          right={<Badge label="Em análise" tone="warning" />}
        />
        <ListItem
          icon="Zap"
          title="Liberação para ficar online"
          subtitle="Depois da análise"
          right={<Badge label="Aguardando" tone="neutral" />}
        />
      </ListGroup>
      <Modal
        visible={suporte}
        onClose={() => setSuporte(false)}
        icon="LifeBuoy"
        title="Suporte MotoFreela"
        description="O atendimento pelo WhatsApp e o chat de suporte chegam na Etapa 7. Por enquanto, aguarde a análise do seu cadastro."
        cancelLabel="Entendi"
      />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({ top: { marginTop: 56 } });
