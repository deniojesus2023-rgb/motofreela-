import { expect, test } from '@playwright/test';
import { mockSupabase } from './mock';

const UID = '255c874d-c4e2-4466-a38d-36c9d77908dc';
const profile = {
  id: UID,
  role: 'cliente',
  full_name: 'Juliana Silva',
  phone: '+5531990001111',
  city_id: '00000000-0000-4000-c000-000000000001',
  cpf_masked: '***',
  couriers: null,
  terms_version: '2026-11',
};
const addresses = [
  { id: 'a1', label: 'Casa', street: 'Rua das Flores', number: '120', district: 'Centro' },
  { id: 'a2', label: 'Trabalho', street: 'Av. Brasil', number: '85', district: 'Centro' },
  {
    id: 'a3',
    label: 'Casa da Maria',
    street: 'Rua Central',
    number: '300',
    district: 'Bela Vista',
  },
].map((a) => ({ ...a, lat: -19.95, lng: -44.34 }));

const base = (path: string) => {
  if (path === 'profiles') return profile;
  if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
  return undefined;
};

test('Estados no visual novo: endereços, atividade vazia e sem conexão', async ({
  context,
  page,
}) => {
  let addrCalls = 0;
  await mockSupabase(context, {}, (path) => {
    if (path === 'addresses') {
      addrCalls += 1;
      return addresses;
    }
    if (path === 'orders' || path === 'food_orders' || path === 'shifts') return [];
    return base(path);
  });
  await page.goto('/enderecos');
  await page.waitForTimeout(3200);
  await expect(page.getByText('Casa da Maria')).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/estado-enderecos.png' });
  await page.getByRole('button', { name: 'Editar Casa da Maria' }).click();
  await expect(page.getByLabel('Nome (ex.: Casa, Trabalho)')).toHaveValue('Casa da Maria');
  expect(addrCalls).toBeGreaterThan(0);

  await page.goto('/atividade');
  await page.waitForTimeout(3200);
  await expect(page.getByText('Nenhuma entrega ainda')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar objeto' })).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/estado-atividade-vazia.png' });

  await page.goto('/');
  await page.waitForTimeout(3200);
  await context.setOffline(true);
  await expect(page.getByText('Sem conexão com a internet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/visual/estado-sem-conexao.png' });
  await context.setOffline(false);
  await expect(page.getByText('Sem conexão com a internet')).toBeHidden();
});
