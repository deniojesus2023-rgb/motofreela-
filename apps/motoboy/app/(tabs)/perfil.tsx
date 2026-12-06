import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@motofreela/auth';
import { formatPhone } from '@motofreela/core';
import { deleteAccount, signOut } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  Avatar,
  Badge,
  FormError,
  Icon,
  installGuide,
  ListGroup,
  ListItem,
  Modal,
  Screen,
  Segmented,
  Switch,
  PARTNER_TAB_BAR_CLEARANCE,
  Text,
  useInstallState,
  useTheme,
  PaletteScope,
} from '@motofreela/ui/native';
import { useAppearance } from '../../src/themePreference';
import { useSoundPreference } from '../../src/sounds';
import { pickAndUploadAvatar } from '../../src/avatar';
import { openPublicPage } from '../../src/PageBlock';
import { useMyPage } from '../../src/page';
import { INDICA_SEEN_KEY } from '../../src/indica';
import { supabase } from '../../src/supabase';

type Aba = 'profissional' | 'conta';
const ABA_KEY = 'mf.perfil.aba';
type DocStatus = 'em_dia' | 'pendente' | 'recusado';

/** Status da documentação a partir dos dados reais (documentos e marcação da conta). */
function useDocsAndSeal(profileId: string | undefined) {
  const [docs, setDocs] = useState<DocStatus | null>(null);
  const [verified, setVerified] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!profileId) return;
      void Promise.all([
        supabase
          .from('couriers')
          .select('status, docs_pending, verified_at')
          .eq('profile_id', profileId)
          .maybeSingle(),
        supabase.from('courier_documents').select('status, expires_at').eq('courier_id', profileId),
      ]).then(([c, d]) => {
        const list = d.data ?? [];
        const now = Date.now();
        setVerified(Boolean(c.data?.verified_at) || c.data?.status === 'aprovado');
        if (list.some((x) => x.status === 'recusado')) setDocs('recusado');
        else if (
          c.data?.docs_pending ||
          list.length === 0 ||
          list.some(
            (x) =>
              x.status === 'enviado' ||
              x.status === 'em_analise' ||
              (x.expires_at && new Date(x.expires_at).getTime() < now),
          )
        )
          setDocs('pendente');
        else setDocs('em_dia');
      });
    }, [profileId]),
  );
  return { docs, verified };
}

/** 20c · Perfil do parceiro com abas Profissional e Conta. */
function PerfilScreen() {
  const { client, profile, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ aba?: string }>();
  const [aba, setAbaState] = useState<Aba>(params.aba === 'conta' ? 'conta' : 'profissional');
  const { preference, setPreference } = useAppearance();
  const sound = useSoundPreference();
  const install = useInstallState();
  const { page } = useMyPage(profile?.id);
  const { docs, verified } = useDocsAndSeal(profile?.id);
  const [indicaSeen, setIndicaSeen] = useState(true);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Última aba escolhida (a da URL tem prioridade).
  useEffect(() => {
    if (params.aba) return;
    void AsyncStorage.getItem(ABA_KEY)
      .then((v) => v === 'conta' && setAbaState('conta'))
      .catch(() => undefined);
  }, [params.aba]);
  useFocusEffect(
    useCallback(() => {
      void AsyncStorage.getItem(INDICA_SEEN_KEY)
        .then((v) => setIndicaSeen(v === '1'))
        .catch(() => undefined);
    }, []),
  );
  const setAba = (a: Aba) => {
    setAbaState(a);
    router.setParams({ aba: a });
    void AsyncStorage.setItem(ABA_KEY, a).catch(() => undefined);
  };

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
  const published = page?.status === 'publicada';

  return (
    <Screen bottomInset={PARTNER_TAB_BAR_CLEARANCE}>
      <View style={styles.head}>
        <Avatar
          url={profile.avatar_url}
          name={profile.full_name}
          size={56}
          radius={18}
          busy={photoBusy}
          ringColor={colors.bg}
          onPress={() => void changePhoto()}
        />
        <View style={styles.headText}>
          <Text variant="title2" style={styles.name} numberOfLines={1}>
            {profile.full_name}
          </Text>
          <Badge label="Parceiro" tone="limeSoft" />
        </View>
      </View>
      {!profile.avatar_url ? (
        <Text variant="small" tone="secondary">
          Toque na foto para adicionar uma imagem sua. Ela aparece para clientes e parceiros.
        </Text>
      ) : null}
      <FormError message={photoError} />

      <Segmented<Aba>
        accessibilityLabel="Seções do perfil"
        size="sm"
        value={aba}
        onChange={setAba}
        options={[
          { value: 'profissional', label: 'Profissional' },
          { value: 'conta', label: 'Conta' },
        ]}
      />

      {aba === 'profissional' ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              published ? 'Ver como os clientes te veem' : 'Publicar sua página profissional'
            }
            onPress={() =>
              page && published
                ? openPublicPage(page.slug)
                : router.push({ pathname: '/perfil-profissional', params: { publicar: '1' } })
            }
            style={[styles.preview, { backgroundColor: colors.ink }]}
          >
            <View style={styles.previewTop}>
              <Text variant="caption" color={palette.lime} style={styles.caps}>
                Como os clientes te veem
              </Text>
              <View style={styles.inline}>
                <Icon name={published ? 'Eye' : 'Globe'} size={15} color="#FFFFFF" />
                <Text variant="caption" color="#FFFFFF" style={styles.bold}>
                  {published ? 'Ver' : 'Publicar'}
                </Text>
              </View>
            </View>
            <View style={styles.inline12}>
              <View style={styles.miniAvatar}>
                {profile.avatar_url ? (
                  <Avatar url={profile.avatar_url} name={profile.full_name} size={40} radius={12} />
                ) : (
                  <Text variant="bodyStrong" color={palette.graphite}>
                    {initials(profile.full_name)}
                  </Text>
                )}
              </View>
              <View style={styles.flex}>
                <View style={styles.inline}>
                  <Text variant="bodyStrong" color="#FFFFFF" numberOfLines={1}>
                    {page?.display_name ?? profile.full_name}
                  </Text>
                  {verified ? (
                    <View accessibilityLabel="Parceiro verificado">
                      <Icon name="BadgeCheck" size={15} color={palette.lime} />
                    </View>
                  ) : null}
                </View>
                <Text variant="caption" color="#BEC2BE">
                  Foto, apresentação, preços e avaliações
                </Text>
              </View>
            </View>
          </Pressable>

          <ListGroup compact>
            <ListItem
              compact
              icon="CalendarDays"
              title="Agenda"
              subtitle="Turnos, agendadas e horários"
              chevron
              onPress={() => router.push('/(tabs)/agenda')}
            />
            <ListItem
              compact
              icon="IdCard"
              title="Perfil profissional"
              subtitle="Apresentação, experiência e moto"
              chevron
              onPress={() => router.push('/perfil-profissional')}
            />
            <ListItem
              compact
              icon="Wallet"
              title="Meus preços"
              subtitle="Turno, hora extra, entrega e km"
              chevron
              onPress={() => router.push('/(onboarding)/precos')}
            />
            <ListItem
              compact
              icon="Star"
              title="Avaliações"
              subtitle="O que os clientes disseram"
              chevron
              onPress={() => router.push('/avaliacoes')}
            />
          </ListGroup>
          <ListGroup compact>
            <ListItem
              compact
              icon="Gift"
              title="MotoFreela Indica"
              subtitle="Indique empresas e ganhe comissões"
              right={!indicaSeen ? <Badge label="Novo" tone="limeSoft" /> : undefined}
              chevron
              onPress={() => router.push('/indica')}
            />
            <ListItem
              compact
              icon="FileText"
              title="Documentação"
              subtitle="CNH, documento da moto e selfie"
              right={
                docs ? (
                  <Badge
                    label={
                      docs === 'em_dia' ? 'Em dia' : docs === 'pendente' ? 'Pendente' : 'Recusado'
                    }
                    tone={docs === 'em_dia' ? 'success' : docs === 'pendente' ? 'warning' : 'error'}
                  />
                ) : undefined
              }
              chevron
              onPress={() => router.push('/documentacao')}
            />
          </ListGroup>
          <ListGroup compact>
            <ListItem
              compact
              icon="LifeBuoy"
              title="Suporte"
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
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <ListItem compact icon="Moon" title="Aparência" subtitle="Fica salvo neste aparelho" />
            <View style={styles.segPad}>
              <Segmented
                accessibilityLabel="Aparência"
                size="sm"
                value={preference}
                onChange={setPreference}
                options={[
                  { value: 'claro', label: 'Claro' },
                  { value: 'escuro', label: 'Escuro' },
                  { value: 'sistema', label: 'Sistema' },
                ]}
              />
            </View>
          </View>
          <ListGroup compact>
            <ListItem
              compact
              icon="Volume2"
              title="Sons e vibração"
              subtitle="Nova entrega, código, ganhos e mensagens"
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
              title="Termos de Uso e Privacidade"
              subtitle="Aceitos na versão 2026-11"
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
        description="Você para de receber ofertas neste aparelho até entrar de novo."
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
        description="Seus dados pessoais são apagados e você não consegue mais entrar. O histórico de pedidos fica guardado sem identificação, como exige a lei."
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

const initials = (n: string) =>
  n
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16 },
  headText: { flex: 1, gap: 6, alignItems: 'flex-start' },
  name: { fontSize: 20, fontWeight: '700' },
  preview: { borderRadius: 22, padding: 16, gap: 12 },
  previewTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  caps: { textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: '700', fontSize: 12 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inline12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bold: { fontWeight: '700' },
  miniAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  card: { borderRadius: 20, overflow: 'hidden' },
  segPad: { paddingHorizontal: 14, paddingBottom: 14 },
  section: {
    textTransform: 'uppercase',
    letterSpacing: 0.72,
    fontWeight: '600',
    fontSize: 12,
    marginTop: 4,
    marginBottom: -4,
  },
});

/** Perfil e telas ligadas a ele ficam com a paleta de antes (fora do estilo 42a). */
export default function Perfil() {
  return (
    <PaletteScope palette="padrao">
      <PerfilScreen />
    </PaletteScope>
  );
}
