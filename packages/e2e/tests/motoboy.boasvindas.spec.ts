import { expect, test } from '@playwright/test';
import { mockSupabase } from './mock';

test('Boas-vindas do Parceiro no visual novo (imagem do entregador, título e ações)', async ({
  context,
  page,
}) => {
  await mockSupabase(context, { logged: false }, () => undefined);
  await page.goto('/');
  await page.waitForTimeout(3200);
  await expect(page.getByRole('heading', { name: /Trabalhe quando quiser/ })).toBeVisible();
  await expect(page.getByLabel(/Entregador de moto/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Já tenho cadastro' })).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/parceiro-boas-vindas.png' });
  // Tela baixa: a imagem é cortada com esmaecer branco e a ação principal segue visível.
  await page.setViewportSize({ width: 375, height: 667 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/visual/parceiro-boas-vindas-pequena.png' });
  await page.getByRole('button', { name: 'Quero ser entregador' }).click();
  await expect(page).toHaveURL(/telefone/);
});
