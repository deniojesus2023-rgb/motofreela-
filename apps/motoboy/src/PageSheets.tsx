import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { rpcMessage } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  BottomSheet,
  Button,
  Chip,
  FormError,
  Icon,
  Input,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { supabase } from './supabase';
import {
  copyText,
  pageUrl,
  PUBLIC_HOST,
  SERVICE_OPTIONS,
  shareLink,
  toSlug,
  type PublicPage,
} from './page';

/** 02 · Publicar página: nome público, link (checagem ao vivo) e serviços. Uma etapa. */
export function PublishSheet({
  visible,
  onClose,
  page,
  defaultName,
  initials,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  page: PublicPage | null | undefined;
  defaultName: string;
  initials: string;
  onSaved: (p: PublicPage, published: boolean) => void;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [services, setServices] = useState<string[]>(['avulsa', 'turno', 'agendada']);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<'rascunho' | 'publicada' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(page?.display_name ?? defaultName);
    setSlug(page?.slug ?? toSlug(defaultName));
    setServices(page?.services ?? ['avulsa', 'turno', 'agendada']);
    setError(null);
  }, [visible, page, defaultName]);

  // Disponibilidade do link em tempo real.
  useEffect(() => {
    const s = toSlug(slug);
    if (s.length < 3) {
      setAvailable(null);
      return;
    }
    setAvailable(null);
    const t = setTimeout(() => {
      void supabase.rpc('slug_available', { p_slug: s }).then(({ data }) => setAvailable(!!data));
    }, 350);
    return () => clearTimeout(t);
  }, [slug]);

  const ok =
    name.trim().length >= 2 && toSlug(slug).length >= 3 && available && services.length > 0;
  const save = async (status: 'rascunho' | 'publicada') => {
    if (!ok) return;
    setBusy(status);
    setError(null);
    const { data, error: e } = await supabase.rpc('publish_page', {
      p_slug: toSlug(slug),
      p_display_name: name.trim(),
      p_services: services,
      p_status: status,
    });
    setBusy(null);
    if (e || !data) return setError(rpcMessage(e));
    onSaved(data as PublicPage, status === 'publicada');
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.gap}>
        <View style={styles.headRow}>
          <View style={styles.flex}>
            <Text variant="title2" accessibilityRole="header">
              Publicar sua página
            </Text>
            <Text variant="small" tone="secondary">
              Leva menos de 1 minuto. Usamos o que você já cadastrou.
            </Text>
          </View>
          <Text variant="caption" tone="secondary">
            1 de 1
          </Text>
        </View>
        <View style={styles.nameRow}>
          <View style={styles.avatar}>
            <Text variant="bodyStrong" color={palette.lime}>
              {initials}
            </Text>
          </View>
          <View style={styles.flex}>
            <Input label="Nome público" value={name} onChangeText={setName} maxLength={60} />
          </View>
        </View>
        <Input
          label="Seu link"
          value={slug}
          onChangeText={(v) => setSlug(v.toLowerCase())}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={40}
          helper={`${available ? '✓ Disponível · ' : ''}${PUBLIC_HOST}/p/${toSlug(slug) || 'seu-nome'}`}
          error={available === false ? 'Este link já está em uso. Tente outro.' : undefined}
        />
        <Text variant="label">Serviços que aparecem na página</Text>
        <View style={styles.chips}>
          {SERVICE_OPTIONS.map((s) => (
            <Chip
              key={s.id}
              label={s.label}
              selected={services.includes(s.id)}
              onPress={() =>
                setServices((l) => (l.includes(s.id) ? l.filter((x) => x !== s.id) : [...l, s.id]))
              }
            />
          ))}
        </View>
        <View style={[styles.note, { backgroundColor: colors.fill }]}>
          <Icon name="ShieldCheck" size={18} color={colors.textSecondary} />
          <Text variant="small" tone="secondary" style={styles.flex}>
            Nunca mostramos CPF, telefone, placa, endereço, chave Pix ou sua localização exata.
          </Text>
        </View>
        <FormError message={error} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button
              label="Revisar"
              variant="secondary"
              disabled={!ok}
              loading={busy === 'rascunho'}
              onPress={() => void save('rascunho')}
            />
          </View>
          <View style={styles.flex}>
            <Button
              label="Publicar página"
              disabled={!ok}
              loading={busy === 'publicada'}
              onPress={() => void save('publicada')}
            />
          </View>
        </View>
      </View>
    </BottomSheet>
  );
}

function ShareAction({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: pressed ? colors.inputBorder : colors.fill },
      ]}
    >
      <Icon name={icon} size={22} color={colors.text} />
      <Text variant="small" align="center" style={styles.actionLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 03 · Compartilhar perfil: copiar, compartilhar, QR, cartão digital e o benefício. */
export function ShareSheet({
  visible,
  onClose,
  slug,
}: {
  visible: boolean;
  onClose: () => void;
  slug: string;
}) {
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const url = pageUrl(slug);
  useEffect(() => {
    if (!visible) setCopied(false);
  }, [visible]);
  const copy = async () => setCopied(await copyText(url));
  const open = (tema?: string) => {
    onClose();
    router.push({ pathname: '/pagina/cartao', params: tema ? { foco: tema } : {} });
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Compartilhar perfil">
      <View style={styles.gap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copiar link"
          onPress={() => void copy()}
          style={[styles.linkBox, { backgroundColor: colors.fill }]}
        >
          <View style={styles.flex}>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {PUBLIC_HOST}
            </Text>
            <Text variant="small" numberOfLines={1} style={styles.bold}>
              /p/{slug}
            </Text>
          </View>
          {copied ? (
            <View style={styles.copied}>
              <Icon name="Check" size={14} color={palette.graphite} />
              <Text variant="caption" color={palette.graphite}>
                Copiado
              </Text>
            </View>
          ) : (
            <Icon name="Copy" size={18} color={colors.text} />
          )}
        </Pressable>
        <View style={styles.grid}>
          <ShareAction icon="Copy" label="Copiar link" onPress={() => void copy()} />
          <ShareAction
            icon="Share2"
            label="Compartilhar"
            onPress={() =>
              void shareLink(
                url,
                'Precisou de uma entrega? Contrate meus serviços pela MotoFreela:',
              ).then((r) => r === 'copiado' && setCopied(true))
            }
          />
          <ShareAction icon="QrCode" label="QR Code" onPress={() => open('qr')} />
          <ShareAction icon="IdCard" label="Cartão digital" onPress={() => open()} />
        </View>
        <View style={[styles.benefit, { backgroundColor: colors.primarySoft }]}>
          <Text variant="bodyStrong">Seus clientes continuam sendo seus.</Text>
          <Text variant="small" tone="secondary">
            Quem contratar pelo seu link fica com você: 0% de comissão de intermediação. A taxa de
            processamento do pagamento é mostrada à parte.
          </Text>
        </View>
        <Button label="Fechar" variant="secondary" onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 14, alignItems: 'center' },
  linkBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 56,
    paddingVertical: 8,
    borderRadius: 16,
  },
  bold: { fontWeight: '700' },
  copied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.lime,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: {
    width: '48%',
    flexGrow: 1,
    height: 84,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionLabel: { fontWeight: '600' },
  benefit: { padding: 14, borderRadius: 16, gap: 4 },
});
