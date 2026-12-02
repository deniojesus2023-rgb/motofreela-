import { expect, test } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const line = (name: string, qty: number, total: number, extra = {}) => ({
  name,
  qty,
  line_total: total,
  notes: null,
  options: [],
  ...extra,
});
const base = {
  subtotal: 74.7,
  total: 88.18,
  payment_method: 'pix',
  payment_status: 'pago',
  notes: null,
  accepted_at: null,
  ready_at: null,
  prep_minutes: null,
  delivered_by: 'motoboy',
  cancel_reason: null,
  district: 'Centro',
  delivery: null,
  reward: null,
  discounts: 0,
};

function orders() {
  return [
    {
      ...base,
      id: 'o1',
      code: 'MF-48321',
      status: 'novo',
      customer: 'Ana P.',
      created_at: isoIn(-1),
      accept_deadline: isoIn(2),
      items: [
        line('Brasa Clássico', 2, 65.8, { notes: 'sem cebola' }),
        line('Refrigerante lata', 1, 6),
      ],
      reward: { code: 'MF-RW-YAZD', name: 'Brasa Clássico', type: 'item' },
    },
    {
      ...base,
      id: 'o3',
      code: 'MF-48315',
      status: 'pronto',
      customer: 'Júlia R.',
      created_at: isoIn(-30),
      accept_deadline: isoIn(-28),
      ready_at: isoIn(-1),
      items: [line('Batata rústica', 1, 18.9)],
      delivery: { status: 'sem_profissionais', courier: null, courier_phone: null, plate: null },
    },
  ];
}

test('Pedidos ao vivo: aceitar com tempo de preparo, procurar motoboy de novo e validar prêmio', async ({
  context,
  page,
}) => {
  type Row = Record<string, any>; // pedidos simulados
  let list: Row[] = orders();
  const calls = await mockSupabase(context, { uid: UID }, (path, body) => {
    if (path === 'rpc/my_restaurants')
      return [
        {
          id: 'r1',
          slug: 'brasa-burger',
          name: 'Brasa Burger',
          status: 'ativo',
          is_open: true,
          logo_path: null,
          is_demo: true,
          role: 'dono',
        },
      ];
    if (path === 'rpc/claim_restaurant_invites') return 0;
    if (path === 'profiles')
      return { id: UID, role: 'cliente', full_name: 'Denis Jesus', phone: '+5531990001801' };
    if (path === 'restaurants') return { prep_time_min: 25, store_delivers: true };
    if (path === 'rpc/restaurant_orders') return list;
    if (path === 'rpc/food_order_transition' && body?.p_to === 'em_preparo') {
      list = list.map((o) =>
        o.id === body.p_order
          ? { ...o, status: 'em_preparo', ready_at: isoIn(Number(body.p_prep_minutes)) }
          : o,
      );
      return {};
    }
    if (path === 'rpc/food_redispatch') {
      list = list.map((o) =>
        o.id === body?.p_order
          ? { ...o, delivery: { ...(o.delivery as Row), status: 'buscando' } }
          : o,
      );
      return {};
    }
    if (path === 'rpc/restaurant_redemption_check' || path === 'rpc/restaurant_redemption_use')
      return {
        code: 'MF-RW-AB23',
        name: 'Brasa Clássico',
        status: path.endsWith('use') ? 'usado' : 'ativo',
        expires_at: isoIn(60 * 24 * 20),
        used_at: path.endsWith('use') ? isoIn(0) : null,
        customer: 'Marcos',
        order_code: null,
      };
    return undefined;
  });

  await page.goto('/pedidos/');
  await expect(page.getByText('MF-48321')).toBeVisible();
  await expect(page.getByText('Prêmio Rewards:')).toBeVisible();
  await expect(page.getByText('MF-RW-YAZD')).toBeVisible();

  await page.getByRole('button', { name: 'Aceitar', exact: true }).click();
  await page.getByRole('radio', { name: '30 min' }).click();
  await page.getByRole('button', { name: /Aceitar · 30 min/ }).click();
  await expect(page.getByRole('tab', { name: /Em preparo/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(calls.find((c) => c.path === 'rpc/food_order_transition')?.body).toMatchObject({
    p_order: 'o1',
    p_to: 'em_preparo',
    p_prep_minutes: 30,
  });

  await page.getByRole('tab', { name: /Prontos/ }).click();
  await expect(page.getByText('Nenhum motoboy aceitou')).toBeVisible();
  await page.getByRole('button', { name: 'Procurar de novo' }).click();
  await expect.poll(() => calls.some((c) => c.path === 'rpc/food_redispatch')).toBe(true);

  await page.getByRole('button', { name: 'Validar prêmio' }).click();
  await page.getByLabel('Código').fill('MF-RW-AB23');
  await page.getByRole('button', { name: 'Conferir código' }).click();
  await expect(page.getByText('Válido', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar uso' }).click();
  await expect(page.getByText('Já usado', { exact: true })).toBeVisible();
});
