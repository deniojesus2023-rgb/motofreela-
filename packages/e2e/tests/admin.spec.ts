import { expect, test } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

const ADMIN = '00000000-0000-4000-a003-000000000001';
const profile = {
  id: ADMIN,
  role: 'admin',
  admin_role: 'super_admin',
  full_name: 'Lucas Carvalho',
  phone: null,
  city_id: 'c1',
  theme: 'sistema',
  deleted_at: null,
  couriers: null,
};

const stores = () => [
  {
    id: 'r2',
    slug: 'pastelaria-do-ze',
    name: 'Pastelaria do Zé',
    category: 'Lanches',
    status: 'rascunho',
    is_demo: false,
    is_open: false,
    city: 'Mateus Leme',
    has_address: true,
    items: 6,
    members: [],
    invites: [{ phone: '+5531988887777', role: 'dono' }],
    orders_30d: 0,
    gmv_30d: 0,
    open_orders: 0,
  },
];

const foodOrders = () => [
  {
    id: 'f1',
    code: 'MF-48312',
    status: 'em_preparo',
    restaurant: 'Brasa Burger',
    customer: 'Juliana Silva',
    customer_phone: '+5531990001111',
    subtotal: 65.8,
    total: 55.8,
    payment_method: 'pix',
    payment_status: 'pago',
    created_at: isoIn(-20),
    accept_deadline: isoIn(-18),
    ready_at: isoIn(-1),
    delivered_by: 'motoboy',
    points_used: 1000,
    discounts: 10,
    cancel_reason: null,
    delivery: { id: 'o1', code: 'MF-20513', status: 'sem_profissionais', courier: null },
  },
];

test('Food: aprovar loja e cancelar pedido com motivo', async ({ context, page }) => {
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'rpc/admin_restaurants') return stores();
    if (path === 'rpc/admin_food_orders') return foodOrders();
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    return undefined;
  });
  await page.goto('/food/');
  await page.getByText('Pastelaria do Zé').first().click();
  await page.getByRole('button', { name: 'Aprovar e ativar' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/admin_restaurant_set')?.body)
    .toMatchObject({ p_restaurant: 'r2', p_status: 'ativo' });

  await page.getByRole('radio', { name: 'Pedidos ao vivo' }).click();
  await expect(page.getByText('Sem motoboy', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByLabel('Motivo (o cliente vê)').fill('Cliente pediu por telefone');
  await page.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/admin_food_cancel')?.body)
    .toEqual({ p_order: 'f1', p_reason: 'Cliente pediu por telefone' });
});

test('Rewards: relatório, nova versão da regra e ajuste manual com motivo', async ({
  context,
  page,
}) => {
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'rpc/admin_food_rewards_report')
      return {
        food: {
          orders: 64,
          delivered: 58,
          cancelled: 6,
          refused: 2,
          gmv: 4512.3,
          delivery_fees: 612,
          discounts: 248.4,
          avg_ticket: 77.8,
          store_delivered: 3,
        },
        by_restaurant: [{ name: 'Brasa Burger', orders: 40, cancelled: 3, gmv: 3120.5 }],
        points: {
          issued: 6820,
          used: 2900,
          used_checkout: 1700,
          used_redeem: 1200,
          expired: 150,
          adjusted: 300,
          by_source: { pedido_food: 5120 },
        },
        liability: { points: 18432, pending: 820, brl: 184.32, accounts: 41 },
        tiers: [{ name: 'Bronze', accounts: 33 }],
        redemptions: [{ name: 'Entrega grátis', count: 3, points: 1200, used: 2, stock: null }],
        missions: [
          { title: 'Primeiro pedido', participants: 20, completed: 20, claimed: 17, points: 3400 },
        ],
        referrals: { total: 9, rewarded: 5, waiting: 3, invalid: 1 },
      };
    if (path === 'reward_rules')
      return [
        {
          id: 'v1',
          version: '1.0',
          points_per_real: 1,
          expiry_months: 12,
          redeem_value_cents_per_point: 1,
          min_points_redeem: 500,
          max_points_pct_order: 50,
          valid_from: isoIn(-60 * 24 * 30),
        },
      ];
    if (path === 'rpc/admin_reward_rule_new') return { version: '1.1' };
    if (path === 'rpc/admin_reward_accounts')
      return [
        {
          id: 'c1',
          name: 'Juliana Silva',
          phone: '+5531990001111',
          balance: 2480,
          pending: 120,
          points_12m: 2480,
          tier: 'Prata',
          ledger: [],
        },
      ];
    if (path === 'rpc/admin_reward_adjust') return { balance: 2630 };
    return undefined;
  });
  await page.goto('/rewards/');
  await expect(page.getByText('R$ 184,32')).toBeVisible();
  await expect(page.getByText('17 (85%)')).toBeVisible();

  await page.getByRole('radio', { name: 'Regras' }).click();
  await page.getByLabel('Pontos por R$ 1').fill('1,5');
  await page.getByRole('button', { name: 'Publicar nova versão' }).click();
  await expect(page.getByText('Versão 1.1 publicada.', { exact: false })).toBeVisible();
  expect(calls.find((c) => c.path === 'rpc/admin_reward_rule_new')?.body).toMatchObject({
    p_rule: { points_per_real: 1.5, min_points_redeem: 500 },
  });

  await page.getByRole('radio', { name: 'Ajustes' }).click();
  await page.getByLabel('Cliente (nome ou celular)').fill('Juliana');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByText('Juliana Silva').first().click();
  await page.getByLabel('Pontos').fill('150');
  const apply = page.getByRole('button', { name: 'Lançar ajuste' });
  await expect(apply).toBeDisabled();
  await page.getByLabel(/Motivo/).fill('Compensação por atraso');
  await apply.click();
  await expect(page.getByText('+150 pts lançados para Juliana Silva.')).toBeVisible();
  expect(calls.find((c) => c.path === 'rpc/admin_reward_adjust')?.body).toEqual({
    p_profile: 'c1',
    p_amount: 150,
    p_reason: 'Compensação por atraso',
  });
});
