import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '@motofreela/auth';
import type { DocumentKind } from '@motofreela/core';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Badge,
  Button,
  Card,
  FormError,
  HeroIcon,
  Icon,
  ListGroup,
  ListItem,
  Text,
  PaletteScope,
} from '@motofreela/ui/native';
import { DOCUMENT_LABELS } from '../src/onboarding';
import { compressPhoto } from '../src/photo';
import { supabase } from '../src/supabase';
import { isoDay } from '../src/work';
import { goBack } from '../src/nav';

type Doc = {
  kind: DocumentKind;
  status: 'enviado' | 'em_analise' | 'aprovado' | 'recusado';
  expires_at: string | null;
  reason: string | null;
  created_at: string;
};
const KINDS: DocumentKind[] = ['cnh_frente', 'cnh_verso', 'crlv', 'selfie'];
const daysTo = (d: string) =>
  Math.round(
    (new Date(`${d}T12:00:00Z`).getTime() - new Date(`${isoDay(0)}T12:00:00Z`).getTime()) /
      86_400_000,
  );
const br = (d: string) => d.split('-').reverse().join('/');

/** 08 · Documentos e verificação. */
function DocumentacaoScreen() {
  const { profile, refreshProfile } = useAuth();
  const [docs, setDocs] = useState<Partial<Record<DocumentKind, Doc>>>({});
  const [busy, setBusy] = useState<DocumentKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const { data } = await supabase
      .from('courier_documents')
      .select('kind, status, expires_at, reason, created_at')
      .eq('courier_id', profile.id)
      .order('created_at', { ascending: false });
    const last: Partial<Record<DocumentKind, Doc>> = {};
    for (const d of (data as Doc[]) ?? []) if (!last[d.kind]) last[d.kind] = d;
    setDocs(last);
  }, [profile]);
  useEffect(() => {
    void load();
  }, [load]);

  const state = (k: DocumentKind) => {
    const d = docs[k];
    if (!d) return { label: 'Faltando', tone: 'error' as const, bad: true, d: 'Envie a foto' };
    if (d.status === 'recusado')
      return {
        label: 'Recusado',
        tone: 'error' as const,
        bad: true,
        d: d.reason ?? 'Envie uma foto nova',
      };
    if (d.expires_at && daysTo(d.expires_at) < 0)
      return {
        label: 'Vencido',
        tone: 'error' as const,
        bad: true,
        d: `Venceu em ${br(d.expires_at)}`,
      };
    if (d.expires_at && daysTo(d.expires_at) <= 30)
      return {
        label: `Vence em ${daysTo(d.expires_at)} dias`,
        tone: 'warning' as const,
        bad: false,
        d: `Validade ${br(d.expires_at)}`,
      };
    if (d.status === 'aprovado')
      return {
        label: 'Aprovado',
        tone: 'success' as const,
        bad: false,
        d: d.expires_at ? `Validade ${br(d.expires_at)}` : 'Verificado',
      };
    return {
      label: 'Em análise',
      tone: 'warning' as const,
      bad: false,
      d: 'Conferimos em até 24 horas',
    };
  };
  const states = KINDS.map(state);
  const bad = states.filter((s) => s.bad).length;
  const expiring = states.some((s) => s.tone === 'warning' && s.label.startsWith('Vence'));

  const upload = async (kind: DocumentKind) => {
    if (!profile || busy) return;
    setError(null);
    const camera = Platform.OS !== 'web';
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
      return setError('Permita o acesso à câmera para fotografar o documento.');
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
    const res = camera
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
    const asset = res.canceled ? null : res.assets[0];
    if (!asset) return;
    setBusy(kind);
    try {
      const small = await compressPhoto(asset);
      const body = await (await fetch(small.uri)).arrayBuffer();
      const type = small.mimeType;
      const path = `${profile.id}/${kind}-${Date.now()}.${small.ext}`;
      const up = await supabase.storage
        .from('documentos')
        .upload(path, body, { contentType: type });
      if (up.error) throw up.error;
      const ins = await supabase
        .from('courier_documents')
        .insert({ courier_id: profile.id, kind, storage_path: path });
      if (ins.error) throw ins.error;
      await load();
      await refreshProfile();
    } catch {
      setError('Não foi possível enviar a foto. Tente de novo.');
    } finally {
      setBusy(null);
    }
  };

  const firstBad =
    KINDS.find((_, i) => states[i]?.bad) ??
    KINDS.find((_, i) => states[i]?.label.startsWith('Vence'));
  return (
    <AuthLayout
      onBack={() => goBack()}
      headerTitle="Documentação"
      footer={
        firstBad ? (
          <Button
            label={`Fotografar ${DOCUMENT_LABELS[firstBad]}`}
            iconLeft="Camera"
            loading={busy === firstBad}
            onPress={() => void upload(firstBad)}
          />
        ) : null
      }
    >
      <Card tone={bad ? 'surface' : 'limeSoft'}>
        <View style={styles.row}>
          <HeroIcon
            name={bad ? 'TriangleAlert' : expiring ? 'Clock' : 'ShieldCheck'}
            tone={bad || expiring ? 'warning' : 'success'}
          />
          <View style={styles.flex}>
            <Text variant="title3">
              {bad
                ? 'Falta um documento para ficar online'
                : expiring
                  ? 'Um documento vence em breve'
                  : 'Tudo certo com seus documentos'}
            </Text>
            <Text variant="small" tone="secondary">
              {bad
                ? 'Envie a foto para voltar a receber oportunidades.'
                : expiring
                  ? 'Envie a versão nova antes do vencimento.'
                  : 'Você pode ficar online normalmente.'}
            </Text>
          </View>
        </View>
      </Card>
      <ListGroup>
        {KINDS.map((k, i) => (
          <ListItem
            key={k}
            icon={k === 'selfie' ? 'ScanFace' : k === 'crlv' ? 'Bike' : 'IdCard'}
            title={DOCUMENT_LABELS[k]}
            subtitle={states[i]?.d}
            right={
              <Badge
                label={busy === k ? 'Enviando…' : (states[i]?.label ?? '')}
                tone={states[i]?.tone ?? 'neutral'}
              />
            }
            onPress={() => void upload(k)}
          />
        ))}
      </ListGroup>
      <View style={styles.row}>
        <Icon name="Lock" size={16} color={palette.success} />
        <Text variant="small" tone="secondary" style={styles.flex}>
          Seus documentos são criptografados e usados só para verificação. Nunca são mostrados aos
          clientes.
        </Text>
      </View>
      <FormError message={error} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});

/** Perfil e telas ligadas a ele ficam com a paleta de antes (fora do estilo 42a). */
export default function Documentacao() {
  return (
    <PaletteScope palette="padrao">
      <DocumentacaoScreen />
    </PaletteScope>
  );
}
