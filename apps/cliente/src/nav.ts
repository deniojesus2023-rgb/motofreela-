import { router, type Href } from 'expo-router';

/**
 * Voltar com segurança: se não há tela anterior (abriu por link, recarregou a página
 * ou chegou por um redirecionamento), vai para a tela de origem em vez de ficar parado.
 */
export function goBack(fallback: Href = '/(tabs)') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
