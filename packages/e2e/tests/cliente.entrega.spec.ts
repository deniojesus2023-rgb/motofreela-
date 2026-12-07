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
const place = (
  id: string,
  label: string | null,
  street: string,
  number: string,
  district: string,
  source = 'salvo',
) => ({
  source,
  address_id: id,
  label,
  street,
  number,
  district,
  lat: -19.95,
  lng: -44.34,
});

test('Fluxo de entrega no visual novo: destino, pedido e revisão', async ({ context, page }) => {
  await mockSupabase(context, {}, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
    if (path === 'addresses')
      return [
        {
          id: 'a1',
          label: 'Casa',
          street: 'Rua das Flores',
          number: '120',
          district: 'Centro',
          lat: -19.95,
          lng: -44.34,
        },
      ];
    if (path === 'rpc/search_places')
      return [
        place('p1', 'Trabalho', 'Av. Brasil', '85', 'Centro'),
        place('p2', null, 'Av. Brasil', '1.200', 'Bela Vista', 'cidade'),
        place('p3', null, 'Av. Brasília', '10', 'Centro', 'cidade'),
      ];
    return undefined;
  });
  await page.goto('/');
  await page.waitForTimeout(3200);
  await page.getByRole('button', { name: 'Enviar. Daqui para lá' }).click();
  await expect(page.getByRole('button', { name: 'Escolher destino' })).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/visual/entrega-pedido-vazio.png' });
  await page.getByRole('button', { name: 'Escolher destino' }).click();
  await expect(page.getByText('Av. Brasil, 85').first()).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/visual/entrega-destino.png' });
  await page.getByText('Av. Brasil, 85').first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/visual/entrega-pedido.png' });
  await page
    .getByRole('button', { name: /Continuar|Revisar/ })
    .first()
    .click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/visual/entrega-revisar.png' });
});

const addr = (street: string, number: string) => ({
  street,
  number,
  complement: null,
  district: 'Centro',
  lat: -19.95,
  lng: -44.34,
});
const order = (status: string) => ({
  id: 'o1',
  code: 'MF-4821',
  status,
  customer_id: UID,
  courier_id: 'c1',
  recipient_name: 'João Silva',
  recipient_phone: null,
  category: 'documentos',
  size: 'M',
  payment_method: 'pix',
  payment_status: 'pago',
  price_total: 15.26,
  delivered_at: '2026-12-07T17:30:00Z',
  created_at: '2026-12-07T17:00:00Z',
  pickup: addr('Rua das Flores', '120'),
  dropoff: addr('Av. Brasil', '85'),
});

for (const [status, file] of [
  ['em_transito', 'entrega-acompanhar'],
  ['entregue', 'entrega-avaliar'],
  ['entregue', 'entrega-detalhe'],
  ['sem_profissionais', 'entrega-sem-motoboy'],
] as const) {
  test(`Visual novo: ${file}`, async ({ context, page }) => {
    await mockSupabase(context, {}, (path) => {
      if (path === 'profiles')
        return path === 'profiles' && status ? [{ ...profile, id: 'c1' }, profile][1] : profile;
      if (path === 'orders') return order(status);
      if (path === 'couriers') return { rating_avg: 4.9, deliveries_count: 120 };
      if (path === 'courier_vehicles') return { model: 'Moto', color: 'Preta', plate: 'ABC1D23' };
      if (path === 'rpc/get_security_code') return '4821';
      return undefined;
    });
    await page.goto(file === 'entrega-avaliar' ? '/pedido/comprovante?id=o1' : '/pedido/o1');
    await page.waitForTimeout(3600);
    await page.screenshot({ path: `test-results/visual/${file}.png` });
  });
}
