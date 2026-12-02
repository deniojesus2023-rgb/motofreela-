import { expect, test } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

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

test('Recuperação no cliente: sem tempo real, o acompanhamento do Food atualiza sozinho?', async ({
  context,
  page,
}) => {
  // DEFEITO CONHECIDO (validação do piloto): a tela só atualiza pelo tempo real. Quando a busca
  // periódica existir, remova o test.fail() abaixo.
  test.fail();
  test.setTimeout(90_000);
  let status = 'novo';
  const order = () => ({
    id: 'f1',
    code: 'MF-48320',
    status,
    items: [
      {
        name: 'Pizza grande Calabresa',
        qty: 1,
        line_total: 59.9,
        options: [],
        notes: null,
        photo_path: null,
      },
    ],
    subtotal: 59.9,
    delivery_fee: 11.84,
    delivery_discount: 0,
    discount_coupon: 0,
    discount_points: 0,
    points_used: 0,
    tier_free_delivery: false,
    redemption_id: null,
    total: 71.74,
    points_earned: 0,
    payment_method: 'dinheiro',
    payment_status: 'pendente',
    notes: null,
    accept_deadline: isoIn(3),
    accepted_at: status === 'novo' ? null : isoIn(0),
    ready_at: null,
    prep_minutes: status === 'novo' ? null : 25,
    delivery_order_id: null,
    delivered_by: 'motoboy',
    cancel_reason: null,
    created_at: isoIn(-1),
    restaurant: { name: 'Pizzaria Piloto', slug: 'pizzaria-piloto', logo_path: null },
  });
  const calls = await mockSupabase(context, {}, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return { id: profile.city_id, name: 'Mateus Leme', uf: 'MG' };
    if (path === 'food_orders') return order();
    if (path === 'food_order_events')
      return [{ status: 'novo', created_at: isoIn(-1), note: null }].concat(
        status === 'novo' ? [] : [{ status: 'em_preparo', created_at: isoIn(0), note: null }],
      );
    return undefined;
  });
  await page.goto('/food/pedido/f1');
  await expect(page.getByText('MF-48320').first()).toBeVisible();
  await expect(page.getByText('Aguardando a loja').first()).toBeVisible();

  // A loja aceita; o tempo real está bloqueado (mock), como numa queda do websocket.
  status = 'em_preparo';
  const n0 = calls.filter((c) => c.path === 'food_orders').length;
  await page.waitForTimeout(20_000);
  const refetches = calls.filter((c) => c.path === 'food_orders').length - n0;
  console.log(`cliente: ${refetches} nova(s) busca(s) do pedido em 20 s sem tempo real`);
  await page.screenshot({ path: 'test-results/visual/recuperacao-cliente-20s.png' });
  // Recarregar resolve.
  await page.reload();
  await expect.poll(() => calls.filter((c) => c.path === 'food_orders').length).toBeGreaterThan(n0);
  expect(
    refetches,
    'o acompanhamento deveria buscar o pedido de novo sem tempo real',
  ).toBeGreaterThan(0);
});
