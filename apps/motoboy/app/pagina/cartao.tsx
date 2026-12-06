import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { captureRef } from 'react-native-view-shot';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useAuth } from '@motofreela/auth';
import { palette } from '@motofreela/ui';
import {
  AuthLayout,
  Avatar,
  Button,
  EmptyState,
  FormError,
  Icon,
  Logo,
  LogoSymbol,
  Segmented,
  Skeleton,
  Text,
  PaletteScope,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { initials } from '../../src/work';
import { pageUrl, PUBLIC_HOST, shareLink, useMyPage } from '../../src/page';
import { goBack } from '../../src/nav';

type Tema = 'grafite' | 'lima' | 'claro';
const TEMAS: Record<
  Tema,
  { bg: string; fg: string; sub: string; accent: string; border?: string }
> = {
  grafite: { bg: palette.graphite, fg: '#FFFFFF', sub: '#BEC2BE', accent: palette.lime },
  lima: { bg: palette.lime, fg: palette.graphite, sub: '#3C4A1A', accent: palette.graphite },
  claro: {
    bg: '#FFFFFF',
    fg: palette.graphite,
    sub: '#5E625E',
    accent: palette.graphite,
    border: '#E3E7E0',
  },
};

/** 04 · Cartão digital com QR Code: salvar imagem e compartilhar. */
function CartaoScreen() {
  const { profile } = useAuth();
  const { page } = useMyPage(profile?.id);
  const [tema, setTema] = useState<Tema>('grafite');
  const [info, setInfo] = useState<{ rating: number; services: number; years: number } | null>(
    null,
  );
  const [busy, setBusy] = useState<'salvar' | 'compartilhar' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const card = useRef<View>(null);

  useEffect(() => {
    if (!profile) return;
    void supabase
      .from('couriers')
      .select('rating_avg, deliveries_count, years_exp')
      .eq('profile_id', profile.id)
      .maybeSingle()
      .then(({ data }) =>
        setInfo({
          rating: Number(data?.rating_avg ?? 0),
          services: data?.deliveries_count ?? 0,
          years: data?.years_exp ?? 0,
        }),
      );
  }, [profile]);

  const t = TEMAS[tema];
  const fileName = `cartao-motofreela-${page?.slug ?? 'parceiro'}.png`;

  const capture = () =>
    captureRef(card, {
      format: 'png',
      quality: 1,
      result: Platform.OS === 'web' ? 'data-uri' : 'tmpfile',
    });

  const save = async () => {
    setBusy('salvar');
    setError(null);
    setMsg(null);
    try {
      const uri = await capture();
      if (Platform.OS === 'web') {
        const a = document.createElement('a');
        a.href = uri;
        a.download = fileName;
        a.click();
        setMsg('Imagem baixada.');
      } else {
        const perm = await MediaLibrary.requestPermissionsAsync(true);
        if (!perm.granted) throw new Error('Permita o acesso às fotos para salvar o cartão.');
        await MediaLibrary.saveToLibraryAsync(uri);
        setMsg('Cartão salvo na galeria.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar a imagem.');
    } finally {
      setBusy(null);
    }
  };

  const share = async () => {
    if (!page) return;
    setBusy('compartilhar');
    setError(null);
    setMsg(null);
    try {
      const uri = await capture();
      if (Platform.OS === 'web') {
        const blob = await (await fetch(uri)).blob();
        const file = new File([blob], fileName, { type: 'image/png' });
        const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
        if (nav.canShare?.({ files: [file] })) {
          await nav.share({ files: [file], text: `Contrate meus serviços: ${pageUrl(page.slug)}` });
        } else {
          const r = await shareLink(
            pageUrl(page.slug),
            'Precisou de uma entrega? Contrate meus serviços:',
          );
          if (r === 'copiado') setMsg('Link copiado.');
        }
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Compartilhar cartão',
        });
      }
    } catch (e) {
      if (e instanceof Error && e.name !== 'AbortError') setError('Não foi possível compartilhar.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <AuthLayout
      onBack={() => goBack()}
      headerTitle="Cartão digital"
      footer={
        page?.status === 'publicada' ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                label="Salvar imagem"
                variant="secondary"
                iconLeft="Download"
                loading={busy === 'salvar'}
                onPress={() => void save()}
              />
            </View>
            <View style={styles.flex}>
              <Button
                label="Compartilhar"
                iconLeft="Share2"
                loading={busy === 'compartilhar'}
                onPress={() => void share()}
              />
            </View>
          </View>
        ) : undefined
      }
    >
      {page === undefined || !info ? (
        <Skeleton height={460} rounded={28} />
      ) : !page || page.status !== 'publicada' ? (
        <EmptyState
          icon="Globe"
          title="Publique sua página primeiro"
          description="O cartão leva o link e o QR Code da sua página profissional."
          actionLabel="Ir para o Perfil profissional"
          onAction={() => router.replace('/perfil-profissional')}
        />
      ) : (
        <>
          <View
            ref={card}
            collapsable={false}
            style={[styles.card, { backgroundColor: t.bg, borderColor: t.border ?? t.bg }]}
          >
            <View style={styles.rowBetween}>
              <Logo
                size={18}
                on={tema === 'grafite' ? 'escuro' : tema === 'lima' ? 'limao' : 'claro'}
              />
              <View style={[styles.verified, { borderColor: t.accent }]}>
                <Icon name="BadgeCheck" size={14} color={t.accent} />
                <Text variant="caption" color={t.fg}>
                  Parceiro verificado
                </Text>
              </View>
            </View>
            <View style={styles.who}>
              {profile?.avatar_url ? (
                <Avatar url={profile.avatar_url} name={profile.full_name} size={56} radius={18} />
              ) : (
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: tema === 'grafite' ? palette.lime : palette.graphite },
                  ]}
                >
                  <Text
                    variant="title2"
                    color={tema === 'grafite' ? palette.graphite : palette.lime}
                  >
                    {initials(profile?.full_name)}
                  </Text>
                </View>
              )}
              <View style={styles.flex}>
                <Text variant="title2" color={t.fg}>
                  {page.display_name}
                </Text>
                <Text variant="small" color={t.sub}>
                  {info.rating.toFixed(1).replace('.', ',')} ★ ·{' '}
                  {info.services.toLocaleString('pt-BR')} serviços
                  {info.years ? ` · ${info.years} ${info.years === 1 ? 'ano' : 'anos'}` : ''}
                </Text>
              </View>
            </View>
            <View>
              <Text variant="bodyMedium" color={t.sub}>
                Precisou de uma entrega?
              </Text>
              <Text variant="title1" color={t.fg}>
                Contrate meus serviços.
              </Text>
            </View>
            <View style={styles.qrRow}>
              <View style={styles.qrBox}>
                <QRCode
                  value={pageUrl(page.slug, 'qr')}
                  size={132}
                  ecl="H"
                  color={palette.graphite}
                  backgroundColor="#FFFFFF"
                />
                <View style={styles.qrLogo}>
                  <LogoSymbol size={24} on="claro" />
                </View>
              </View>
              <View style={styles.flex}>
                <Text variant="small" color={t.sub}>
                  Aponte a câmera ou acesse
                </Text>
                <Text variant="small" color={t.fg} style={styles.bold}>
                  {PUBLIC_HOST}/p/{page.slug}
                </Text>
              </View>
            </View>
          </View>
          <Segmented<Tema>
            accessibilityLabel="Tema do cartão"
            value={tema}
            onChange={setTema}
            options={[
              { value: 'grafite', label: 'Grafite' },
              { value: 'lima', label: 'Verde-limão' },
              { value: 'claro', label: 'Claro' },
            ]}
          />
          {msg ? (
            <Text variant="small" tone="secondary" align="center">
              {msg}
            </Text>
          ) : null}
          <FormError message={error} />
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  card: { borderRadius: 28, padding: 22, gap: 20, borderWidth: 1 },
  verified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  qrBox: {
    padding: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrLogo: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bold: { fontWeight: '700' },
});

/** Perfil e telas ligadas a ele ficam com a paleta de antes (fora do estilo 42a). */
export default function Cartao() {
  return (
    <PaletteScope palette="padrao">
      <CartaoScreen />
    </PaletteScope>
  );
}
