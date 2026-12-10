import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@motofreela/auth';
import { formatPhone, LEGAL_VERSION } from '@motofreela/core';
import { deleteAccount, signOut } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import {
  Avatar,
  Badge,
  FormError,
  installGuide,
  ListGroup,
  ListItem,
  Modal,
  Screen,
  Segmented,
  Switch,
  Text,
  useInstallState,
  BOTTOM_TAB_BAR_CLEARANCE,
} from '@motofreela/ui/native';
import { useSoundPreference } from '../../src/sounds';
import { visual } from '../../src/visual';
import { pickAndUploadAvatar } from '../../src/avatar';
import { useCompanyMode } from '../../src/company';
import { useMyRewards, useRedemptions } from '../../src/rewards';
import { PointsWallet } from '../../src/PointsWallet';

type Aba = 'geral' | 'conta';
const ABA_KEY = 'mf.cliente.perfil.aba';

/** Perfil do cliente com abas Geral (Rewards, pedidos, benefícios) e Conta (dados e preferências). */
export default function Perfil() {
  const { client, profile, refreshProfile } = useAuth();
  const params = useLocalSearchParams<{ aba?: string }>();
  const [aba, setAbaState] = useState<Aba>(params.aba === 'conta' ? 'conta' : 'geral');
  const sound = useSoundPreference();
  const install = useInstallState();
  const rewards = useMyRewards();
  const { rows: redemptions } = useRedemptions();
  const { companies } = useCompanyMode();
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<number | null>(null);

  // Última aba escolhida (a da URL tem prioridade).
  useEffect(() => {
    if (params.aba) return;
    void AsyncStorage.getItem(ABA_KEY)
      .then((v) => v === 'conta' && setAbaState('conta'))
      .catch(() => undefined);
  }, [params.aba]);
  const setAba = (a: Aba) => {
    setAbaState(a);
    router.setParams({ aba: a });
    void AsyncStorage.setItem(ABA_KEY, a).catch(() => undefined);
  };

  useFocusEffect(
    useCallback(() => {
      if (!profile) return;
      void Promise.all([
        client
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('customer_id', profile.id),
        client
          .from('food_orders')
          .select('id', { count: 'exact', head: true })
          .eq('customer_id', profile.id),
      ]).then(([o, f]) => setOrders((o.count ?? 0) + (f.count ?? 0)));
    }, [client, profile]),
  );

  if (!profile) return null;

  const changePhoto = async () => {
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      if (await pickAndUploadAvatar(profile.id)) await refreshProfile();
    } catch (e) {
      setPhotoError(e instanceof Error ? e.message : 'Não foi possível trocar a foto.');
    } finally {
      setPhotoBusy(false);
    }
  };
  const canInstall =
    install.web && (install.canPrompt || (install.device === 'ios' && !install.standalone));
  const r = rewards.data;
  const benefits =
    (r?.coupons.length ?? 0) + (redemptions ?? []).filter((x) => x.status === 'ativo').length;
  const isCompany = (companies?.length ?? 0) > 0;

  return (
    <Screen bottomInset={BOTTOM_TAB_BAR_CLEARANCE} background={visual.bg}>
      <View style={styles.head}>
        <Avatar
          url={profile.avatar_url}
          name={profile.full_name}
          size={72}
          radius={22}
          busy={photoBusy}
          ringColor={visual.bg}
          tone="ring"
          onPress={() => void changePhoto()}
        />
        <View style={styles.headText}>
          <Text variant="title2" style={styles.name} numberOfLines={1}>
            {profile.full_name}
          </Text>
          <View style={styles.inline}>
            <Badge label={isCompany ? 'Cliente e empresa' : 'Cliente'} tone="neutral" />
            {r ? <Badge label={`Nível ${r.tier.name}`} tone="neutral" /> : null}
          </View>
        </View>
      </View>
      {!profile.avatar_url ? (
        <Text variant="small" tone="secondary">
          Toque na foto para adicionar uma imagem sua. Ela aparece para o motoboy na entrega.
        </Text>
      ) : null}
      <FormError message={photoError} />

      <Segmented<Aba>
        accessibilityLabel="Seções do perfil"
        size="sm"
        value={aba}
        onChange={setAba}
        options={[
          { value: 'geral', label: 'Geral' },
          { value: 'conta', label: 'Conta' },
        ]}
      />

      {aba === 'geral' ? (
        <>
          <PointsWallet r={r} />

          <ListGroup compact>
            <ListItem
              compact
              icon="ClipboardList"
              title="Meus pedidos"
              subtitle="Entregas e pedidos do Food"
              value={orders != null ? String(orders) : undefined}
              chevron
              onPress={() => router.push('/(tabs)/atividade')}
            />
            <ListItem
              compact
              icon="MapPin"
              title="Endereços"
              subtitle="Casa, Trabalho e outros lugares"
              chevron
              onPress={() => router.push('/enderecos')}
            />
            <ListItem
              compact
              icon="Ticket"
              title="Meus cupons e prêmios"
              subtitle="Resgatados e prontos para usar"
              right={benefits ? <Badge label={String(benefits)} tone="limeSoft" /> : undefined}
              chevron
              onPress={() => router.push('/rewards/beneficios')}
            />
            <ListItem
              compact
              icon="Target"
              title="Missões"
              subtitle="Complete e ganhe pontos"
              chevron
              onPress={() => router.push('/rewards/missoes')}
            />
          </ListGroup>

          <ListGroup compact>
            <ListItem
              compact
              icon="UserRoundPlus"
              title="Contratar motoboy por turno"
              subtitle="Profissional fixo por horas ou dias"
              chevron
              onPress={() => router.push('/turno/catalogo')}
            />
            {isCompany ? (
              <ListItem
                compact
                icon="Building2"
                title="Minha empresa"
                subtitle={companies?.map((c) => c.trade_name).join(', ')}
                chevron
                onPress={() => router.push('/empresa/cadastros')}
              />
            ) : null}
          </ListGroup>

          <ListGroup compact>
            <ListItem
              compact
              icon="LifeBuoy"
              title="Suporte"
              subtitle="Ajuda com pedidos e pagamentos"
              chevron
              onPress={() => router.push('/suporte')}
            />
          </ListGroup>
        </>
      ) : (
        <>
          <Section>Dados</Section>
          <ListGroup compact>
            <ListItem
              compact
              icon="Smartphone"
              title="Celular"
              value={profile.phone ? formatPhone(profile.phone) : '—'}
            />
            {profile.contact_email ? (
              <ListItem compact icon="Mail" title="E-mail" value={profile.contact_email} />
            ) : null}
            {profile.cpf_masked ? (
              <ListItem compact icon="IdCard" title="CPF" value={profile.cpf_masked} />
            ) : null}
          </ListGroup>

          <Section>Preferências</Section>
          <ListGroup compact>
            <ListItem
              compact
              icon="Volume2"
              title="Sons e vibração"
              subtitle="Motoboy encontrado, entrega concluída e mensagens"
              right={
                <Switch
                  value={sound.on}
                  onValueChange={sound.set}
                  accessibilityLabel="Sons e vibração"
                />
              }
            />
            {canInstall ? (
              <ListItem
                compact
                icon="Download"
                title="Instalar o app na tela inicial"
                chevron
                onPress={() => installGuide.open()}
              />
            ) : null}
          </ListGroup>

          <Section>Privacidade</Section>
          <ListGroup compact>
            <ListItem
              compact
              icon="FileText"
              title="Termos de Uso"
              subtitle={`Versão ${LEGAL_VERSION}`}
              chevron
              onPress={() => router.push('/legal/termos')}
            />
            <ListItem
              compact
              icon="ShieldCheck"
              title="Política de Privacidade"
              chevron
              onPress={() => router.push('/legal/privacidade')}
            />
            <ListItem compact icon="LogOut" title="Sair" onPress={() => setConfirmOut(true)} />
            <ListItem
              compact
              icon="Trash2"
              title="Excluir conta"
              destructive
              onPress={() => setConfirmDelete(true)}
            />
          </ListGroup>
          <FormError message={error} />
        </>
      )}

      <Modal
        visible={confirmOut}
        onClose={() => setConfirmOut(false)}
        icon="LogOut"
        title="Sair da conta?"
        description="Você para de receber avisos dos seus pedidos neste aparelho até entrar de novo."
        confirmLabel="Sair"
        onConfirm={async () => {
          setConfirmOut(false);
          await signOut(client);
        }}
      />
      <Modal
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        icon="TriangleAlert"
        tone="danger"
        title="Excluir sua conta?"
        description="Seus dados pessoais e seus pontos do Rewards são apagados e você não consegue mais entrar. O histórico de pedidos fica guardado sem identificação, como exige a lei."
        confirmLabel="Excluir conta"
        onConfirm={async () => {
          setConfirmDelete(false);
          setError(null);
          try {
            await deleteAccount(client);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Não foi possível excluir agora.');
          }
        }}
      />
    </Screen>
  );
}

function Section({ children }: { children: string }) {
  return (
    <Text variant="caption" tone="secondary" style={styles.section}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16 },
  headText: { flex: 1, gap: 6, alignItems: 'flex-start' },
  name: {
    fontFamily: fontFamily.display,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: visual.ink,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bold: { fontWeight: '700' },
  flex: { flex: 1 },
  small: { fontSize: 12, lineHeight: 16 },
  sub: { fontSize: 13, lineHeight: 18, color: visual.sub },
  section: {
    textTransform: 'uppercase',
    letterSpacing: 0.72,
    fontWeight: '600',
    fontSize: 12,
    marginTop: 4,
    marginBottom: -4,
  },
});
