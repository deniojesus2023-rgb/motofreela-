import { expect, test } from '@playwright/test';
import { mockSupabase } from './mock';

const profile = {
  id: '255c874d-c4e2-4466-a38d-36c9d77908dc',
  role: 'cliente',
  full_name: 'Juliana Silva',
  phone: '+5531990001111',
  city_id: '00000000-0000-4000-c000-000000000001',
  cpf_masked: '***',
  couriers: null,
  terms_version: '2026-11',
};

// iPhone no Safari, fora do app instalado: o Início convida a instalar.
test.use({
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});

test('Aviso de instalar some de vez ao tocar em "Já instalei"', async ({ context, page }) => {
  await mockSupabase(context, {}, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
    return undefined;
  });
  // Como num iPhone que ainda não respondeu sobre notificações.
  await context.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'default' });
    // O simulador marca o app como instalado a cada carregamento (para o guia não atrapalhar os
    // outros testes). Aqui a pessoa ainda não instalou: vale o que a própria página gravou.
    localStorage.removeItem('mf.install');
    const salvo = sessionStorage.getItem('teste.mf.install');
    if (salvo) localStorage.setItem('mf.install', salvo);
    window.addEventListener('pagehide', () => {
      const v = localStorage.getItem('mf.install');
      if (v) sessionStorage.setItem('teste.mf.install', v);
    });
  });
  await page.goto('/');
  // Espera a animação de abertura terminar.
  await expect(page.getByRole('button', { name: 'Chamar motoboy' })).toBeVisible();
  await page.waitForTimeout(2600);
  await expect(page.getByLabel('Abrindo o MotoFreela')).toHaveCount(0, { timeout: 15000 });
  // O guia de instalação abre sozinho no iPhone na primeira visita: fecha com "Agora não".
  const guia = page.getByRole('dialog');
  if (await guia.isVisible({ timeout: 3000 }).catch(() => false)) {
    await guia.getByRole('button', { name: 'Agora não' }).click();
    await expect(guia).toHaveCount(0);
  }
  await expect(page.getByText('Instale para receber avisos')).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/cliente-aviso-instalar.png' });
  await page.getByRole('button', { name: 'Já instalei' }).click();
  await expect(page.getByText('Instale para receber avisos')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Chamar motoboy' })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText('Instale para receber avisos')).toHaveCount(0);
});
