import { Pressable, StyleSheet, View } from 'react-native';
import { LEGAL_DOCS, LEGAL_OWNER, LEGAL_UPDATED, type LegalSlug } from '@motofreela/core';
import { Header, Screen } from './Screen';
import { Text } from './Text';
import { useTheme } from './theme';

export interface LegalDocumentProps {
  slug: LegalSlug;
  onBack: () => void;
  /** Outros documentos para mostrar no fim (ex.: Política de Privacidade). */
  related?: LegalSlug[];
  onOpen?: (slug: LegalSlug) => void;
}

/** Tela de leitura de Termos de Uso / Política de Privacidade. */
export function LegalDocument({ slug, onBack, related = [], onOpen }: LegalDocumentProps) {
  const { colors } = useTheme();
  const doc = LEGAL_DOCS[slug];
  return (
    <Screen bottomInset={40}>
      <Header title={doc.short} onBack={onBack} />
      <View style={styles.block}>
        <Text variant="title2" accessibilityRole="header">
          {doc.title}
        </Text>
        <Text variant="caption" tone="tertiary">
          Atualizado em {LEGAL_UPDATED}
        </Text>
      </View>
      <Text variant="body" tone="secondary">
        {doc.intro}
      </Text>
      {doc.sections.map((s) => (
        <View key={s.title} style={styles.block}>
          <Text variant="title3" accessibilityRole="header">
            {s.title}
          </Text>
          {s.paragraphs.map((p, i) => (
            <Text key={i} variant="body" tone="secondary">
              {p}
            </Text>
          ))}
        </View>
      ))}
      {related.filter((r) => r !== slug).length && onOpen ? (
        <View style={[styles.related, { borderTopColor: colors.border }]}>
          {related
            .filter((r) => r !== slug)
            .map((r) => (
              <Pressable key={r} accessibilityRole="link" onPress={() => onOpen(r)} hitSlop={6}>
                <Text variant="bodyStrong" style={styles.link}>
                  Ler {LEGAL_DOCS[r].title}
                </Text>
              </Pressable>
            ))}
        </View>
      ) : null}
      <Text variant="caption" tone="tertiary">
        Dúvidas: {LEGAL_OWNER.email}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  related: { borderTopWidth: 1, paddingTop: 16, gap: 12 },
  link: { textDecorationLine: 'underline' },
});
