import { useEffect, useState } from 'react';
import { Image, Modal as RNModal, Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { palette } from '@motofreela/ui';
import { BottomSheet, Icon, Text, useTheme } from '@motofreela/ui/native';
import {
  activateCampaign,
  blockText,
  brl,
  campaignImage,
  fillCampaignText,
  roundEnd,
  roundProgress,
  type Campaign,
} from './campaigns';
import { ProgressBar } from './PromoCard';

const INK = '#3B463C';
const INK_SUB = '#687269';
const FESTA_KEY = 'mf.parceiro.campanha.festa';

/**
 * Rodada de hoje de um desafio: botão para ativar, progresso depois de ativar,
 * motivo quando não dá para ativar e comemoração ao bater a meta (uma vez por rodada).
 */
export function RoundPanel({ c, onChanged }: { c: Campaign; onChanged: () => void }) {
  const r = c.round;
  const ui = c.ui ?? {};
  const [confirm, setConfirm] = useState(false);
  const [party, setParty] = useState(false);

  useEffect(() => {
    if (!r?.done) return;
    const key = `${FESTA_KEY}.${c.id}.${r.round}`;
    // Espera a abertura do app terminar para a comemoração não aparecer por cima dela.
    const t = setTimeout(() => {
      AsyncStorage.getItem(key)
        .then((v) => {
          if (v) return;
          setParty(true);
          return AsyncStorage.setItem(key, '1');
        })
        .catch(() => undefined);
    }, 2500);
    return () => clearTimeout(t);
  }, [c.id, r?.done, r?.round]);

  if (!r) return null;
  const prize = c.config.prize?.trim() || brl(c.config.amount ?? 0);
  const p = roundProgress(c);
  const block = blockText(c);

  let body;
  if (r.done) {
    body = (
      <View style={styles.doneRow} testID="rodada-batida">
        <View style={styles.doneIcon}>
          <Icon name="Check" size={16} color={palette.graphite} />
        </View>
        <Text style={styles.strong}>
          {r.reward?.status === 'pago' || c.config.pay_now
            ? `Meta batida! ${prize} na carteira`
            : `Meta batida! ${prize} em análise`}
        </Text>
      </View>
    );
  } else if (r.counting && (r.activated_at || !r.opt_in)) {
    body = (
      <View style={styles.progress} testID="rodada-progresso">
        <View style={styles.rowBetween}>
          {r.opt_in ? (
            <View style={styles.tag}>
              <Icon name="Zap" size={12} color={palette.graphite} />
              <Text style={styles.tagText}>{ui.active_label?.trim() || 'Ativado'}</Text>
            </View>
          ) : (
            <Text style={styles.sub}>Hoje</Text>
          )}
        </View>
        <ProgressBar value={p.value} />
        <Text style={styles.strong}>
          {p.label} · {p.left}
        </Text>
      </View>
    );
  } else if (r.can_activate) {
    const extra = [
      r.activate_until ? `Ative até ${roundEnd({ ...r, ends: r.activate_until })}` : null,
      r.slots_left !== null ? `${r.slots_left} ${r.slots_left === 1 ? 'vaga' : 'vagas'}` : null,
    ].filter(Boolean);
    body = (
      <View style={styles.progress}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ui.cta_label?.trim() || 'Ativar'}
          onPress={() => setConfirm(true)}
          testID="promocao-ativar"
          style={({ pressed }) => [styles.cta, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Icon name="Zap" size={18} color={palette.graphite} />
          <Text style={styles.ctaText} numberOfLines={1}>
            {ui.cta_label?.trim() || 'Ativar'}
          </Text>
        </Pressable>
        {extra.length ? <Text style={[styles.sub, styles.center]}>{extra.join(' · ')}</Text> : null}
      </View>
    );
  } else if (block) {
    body = (
      <Text style={styles.sub} testID="rodada-bloqueio">
        {block}
      </Text>
    );
  } else return null;

  return (
    <View style={styles.wrap}>
      {body}
      <ActivateSheet
        c={c}
        visible={confirm}
        onClose={() => setConfirm(false)}
        onActivated={() => {
          setConfirm(false);
          onChanged();
        }}
      />
      <Celebration c={c} visible={party} onClose={() => setParty(false)} />
    </View>
  );
}

/** Confirmação antes de ativar: regra curta, horário e prêmio. */
function ActivateSheet({
  c,
  visible,
  onClose,
  onActivated,
}: {
  c: Campaign;
  visible: boolean;
  onClose: () => void;
  onActivated: () => void;
}) {
  const ui = c.ui ?? {};
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = c.round;
  const title = fillCampaignText(ui.confirm_title?.trim() || 'Ativar esta promoção?', c);
  const text = fillCampaignText(
    ui.confirm_text?.trim() ||
      'Faça {meta} até {fim} e ganhe {premio}. Só contam as entregas feitas depois de ativar.',
    c,
  );
  const go = async () => {
    setBusy(true);
    setErr(null);
    const res = await activateCampaign(c.id);
    setBusy(false);
    if ('error' in res) return setErr(res.error ?? null);
    onActivated();
  };
  const rows: [string, string][] = [
    ['Meta', r?.metric === 'ganhos' ? brl(r.goal) + ' em ganhos' : `${r?.goal ?? 0} entregas`],
    ['Prêmio', c.config.prize?.trim() || brl(c.config.amount ?? 0)],
    ['Vale até', roundEnd(r)],
    ['Pagamento', c.config.pay_now ? 'Na hora, na carteira' : 'Na carteira em 7 dias'],
  ];
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.sheet} testID="ativar-confirmacao">
        <Text style={[styles.sheetText, { color: colors.textSecondary }]}>{text}</Text>
        <View style={[styles.sheetRows, { backgroundColor: colors.fill }]}>
          {rows.map(([l, v]) => (
            <View key={l} style={styles.rowBetween}>
              <Text style={[styles.sub, { color: colors.textSecondary }]}>{l}</Text>
              <Text style={[styles.strong, { color: colors.text }]}>{v}</Text>
            </View>
          ))}
        </View>
        {err ? (
          <Text style={styles.err} accessibilityRole="alert">
            {err}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Confirmar: ${ui.cta_label?.trim() || 'Ativar'}`}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => void go()}
          testID="ativar-confirmar"
          style={({ pressed }) => [styles.cta, { opacity: busy ? 0.6 : pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.ctaText} numberOfLines={1}>
            {busy ? 'Ativando…' : ui.cta_label?.trim() || 'Ativar'}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.ghost} hitSlop={8}>
          <Text style={[styles.ghostText, { color: colors.textSecondary }]}>Agora não</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

/** Tela de comemoração ao bater a meta (imagem e textos do admin). */
function Celebration({
  c,
  visible,
  onClose,
}: {
  c: Campaign;
  visible: boolean;
  onClose: () => void;
}) {
  const ui = c.ui ?? {};
  const img = campaignImage(ui.success_image ?? null);
  const title = fillCampaignText(ui.success_title?.trim() || 'Bateu a meta!', c);
  const text = fillCampaignText(
    ui.success_text?.trim() ||
      (c.config.pay_now
        ? '{premio} já está na sua carteira.'
        : '{premio} cai na sua carteira em 7 dias.'),
    c,
  );
  return (
    <RNModal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.partyFill}>
        <View style={styles.party} accessibilityViewIsModal testID="comemoracao">
          {img ? (
            <Image
              source={{ uri: img }}
              style={styles.partyImg}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View style={styles.partyIcon}>
              <Icon name="Trophy" size={44} color={palette.graphite} />
            </View>
          )}
          <Text style={styles.partyTitle} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.partyText}>{text}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            testID="comemoracao-fechar"
            style={({ pressed }) => [styles.cta, styles.full, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Text style={styles.ctaText}>Valeu!</Text>
          </Pressable>
        </View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  progress: { gap: 8 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sub: { fontSize: 12, color: INK_SUB },
  center: { textAlign: 'center' },
  strong: { fontSize: 13, fontWeight: '700', color: INK, flexShrink: 1 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.lime,
    borderRadius: 999,
    paddingHorizontal: 8,
    height: 22,
  },
  tagText: { fontSize: 11, fontWeight: '700', color: palette.graphite },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  doneIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: {
    height: 48,
    borderRadius: 16,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  ctaText: { fontSize: 15, fontWeight: '700', color: palette.graphite },
  full: { alignSelf: 'stretch' },
  sheet: { gap: 14 },
  sheetText: { fontSize: 14, lineHeight: 20 },
  sheetRows: { gap: 8, borderRadius: 16, padding: 14 },
  err: { fontSize: 13, color: '#B42318' },
  ghost: { alignSelf: 'center', paddingVertical: 4 },
  ghostText: { fontSize: 14, fontWeight: '600' },
  partyFill: {
    flex: 1,
    backgroundColor: 'rgba(19,23,19,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  party: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  partyImg: { width: 140, height: 140 },
  partyIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  partyTitle: { fontSize: 22, fontWeight: '800', color: INK, textAlign: 'center' },
  partyText: { fontSize: 14, lineHeight: 20, color: INK_SUB, textAlign: 'center' },
});
