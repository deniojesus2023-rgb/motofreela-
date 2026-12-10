import { router, useLocalSearchParams } from 'expo-router';
import { isLegalSlug, type LegalSlug } from '@motofreela/core';
import { LegalDocument } from '@motofreela/ui/native';
import { goBack } from '../../src/nav';

/** /legal/termos-entregador e /legal/privacidade: abrem com ou sem login. */
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const slug: LegalSlug = isLegalSlug(doc) ? doc : 'termos-entregador';
  return (
    <LegalDocument
      slug={slug}
      onBack={() => goBack('/(auth)')}
      related={slug === 'privacidade' ? ['termos-entregador'] : ['privacidade', 'termos']}
      onOpen={(s) => router.push(`/legal/${s}`)}
    />
  );
}
