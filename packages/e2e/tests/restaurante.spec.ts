import { expect, test } from '@playwright/test';
import { isoFrom, isoIn, middayBase, mockSupabase } from './mock';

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

test('Mensagens: a loja vê as não lidas do pedido e responde o cliente', async ({
  context,
  page,
}) => {
  const CUSTOMER = 'c0000000-0000-4000-a000-000000000001';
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
    if (path === 'rpc/restaurant_orders') return orders();
    if (path === 'rpc/restaurant_unread') return { o1: 2 };
    if (path === 'rpc/restaurant_chat')
      return {
        thread_id: 't1',
        code: 'MF-48321',
        status: 'novo',
        customer: 'Marcos A.',
        customer_id: CUSTOMER,
        read_only: false,
      };
    if (path === 'threads') return { id: 't1' };
    if (path === 'messages') {
      if (body)
        return {
          id: 'm9',
          body: body.body,
          sender_id: UID,
          created_at: isoIn(0),
          read_at: null,
          attachment_path: null,
        };
      return [
        {
          id: 'm1',
          body: 'Pode tirar a cebola?',
          sender_id: CUSTOMER,
          created_at: isoIn(-3),
          read_at: null,
          attachment_path: null,
        },
      ];
    }
    return undefined;
  });

  await page.goto('/pedidos/');
  await expect(page.getByText('MF-48321')).toBeVisible();
  await expect(page.getByLabel('2 não lidas')).toBeVisible();
  await page
    .getByRole('button', { name: /Mensagens/ })
    .first()
    .click();
  await expect(page.getByText('Marcos A. · MF-48321')).toBeVisible();
  await expect(page.getByText('Pode tirar a cebola?')).toBeVisible();
  await page.getByLabel('Mensagem').fill('Claro, tiramos a cebola.');
  await page.getByRole('button', { name: 'Enviar' }).click();
  await expect(page.getByText('Claro, tiramos a cebola.')).toBeVisible();
  expect(calls.some((c) => c.path === 'rpc/mark_thread_read')).toBe(true);
  await page.screenshot({ path: 'test-results/visual/restaurante-mensagens.png' });
});

test('Notificações da loja (29d): aceitar pedido e reativar produto direto da lista', async ({
  context,
  page,
}) => {
  const BASE = middayBase();
  const isoAt = (m: number) => isoFrom(BASE, m);
  await context.clock.install({ time: BASE });
  const calls = await mockSupabase(context, { uid: UID }, (path) => {
    if (path === 'rpc/my_restaurants')
      return [
        {
          id: 'r1',
          slug: 'bella-pizza',
          name: 'Bella Pizza',
          status: 'ativo',
          is_open: true,
          logo_path: null,
          is_demo: false,
          role: 'dono',
        },
      ];
    if (path === 'rpc/claim_restaurant_invites') return 0;
    if (path === 'profiles')
      return { id: UID, role: 'cliente', full_name: 'Denis Jesus', phone: '+5531990001801' };
    if (path === 'restaurants') return { prep_time_min: 25, store_delivers: false };
    if (path === 'notifications')
      return [
        {
          id: 'n1',
          template: 'motoboy_retirada',
          payload: {
            title: 'Motoboy a caminho para retirar',
            body: 'Rafael Souza · pedido MF-48314 está pronto?',
          },
          created_at: isoAt(-6),
          read_at: null,
        },
        {
          id: 'n2',
          template: 'avaliacao_loja',
          payload: {
            title: 'Nova avaliação ★★★★★',
            body: '“Pizza chegou quentinha e no horário.”',
          },
          created_at: isoAt(-50),
          read_at: null,
        },
        {
          id: 'n3',
          template: 'produto_esgotado',
          payload: {
            item_id: 'i1',
            title: 'Produto esgotado',
            body: 'Calabresa ficou indisponível no cardápio. Reativar?',
          },
          created_at: isoAt(-120),
          read_at: null,
        },
      ];
    if (path === 'rpc/my_pending_actions')
      return [
        {
          kind: 'pedido_loja',
          id: 'f9',
          ref_id: 'f9',
          code: 'MF-48320',
          deadline: isoAt(2.2),
          started: isoAt(-0.5),
          valor: 54,
          itens: '1× Pizza grande Calabresa · 1× Guaraná 2 L',
          cliente: 'Juliana S.',
          pagamento: 'pix',
          pago: true,
          restaurant_id: 'r1',
        },
      ];
    if (path === 'rpc/notification_refs') return { orders: {}, shifts: {} };
    if (path === 'rpc/food_order_transition') return {};
    return undefined;
  });
  await page.goto('/notificacoes/');
  await expect(page.getByText('Bella Pizza · aberta')).toBeVisible();
  await expect(page.getByText('Novo pedido #MF-48320')).toBeVisible();
  await expect(page.getByText('1× Pizza grande Calabresa · 1× Guaraná 2 L')).toBeVisible();
  await expect(page.getByText('R$ 54,00')).toBeVisible();
  await expect(page.getByText('Hoje · 3 novas')).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/notificacoes-29d.png', fullPage: true });
  await page.getByRole('button', { name: 'Aceitar', exact: true }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/food_order_transition')?.body)
    .toMatchObject({ p_order: 'f9', p_to: 'em_preparo', p_prep_minutes: 25 });
  await page.getByRole('button', { name: 'Reativar', exact: true }).click();
  await expect.poll(() => calls.some((c) => c.path.startsWith('menu_items'))).toBe(true);
});

test('Recuperação do painel: sem tempo real e após queda de conexão, o pedido novo aparece pela busca de 15 s', async ({
  context,
  page,
}) => {
  test.setTimeout(90_000);
  type Row = Record<string, any>; // pedidos simulados
  let list: Row[] = orders().slice(0, 1);
  const calls = await mockSupabase(context, { uid: UID }, (path) => {
    if (path === 'rpc/my_restaurants')
      return [
        {
          id: 'r1',
          slug: 'brasa-burger',
          name: 'Brasa Burger',
          status: 'ativo',
          is_open: true,
          logo_path: null,
          is_demo: false,
          role: 'dono',
        },
      ];
    if (path === 'rpc/claim_restaurant_invites') return 0;
    if (path === 'profiles')
      return { id: UID, role: 'cliente', full_name: 'Denis Jesus', phone: '+5531990001801' };
    if (path === 'restaurants') return { prep_time_min: 25, store_delivers: false };
    if (path === 'rpc/restaurant_orders') return list;
    return undefined;
  });
  await page.goto('/pedidos/');
  await expect(page.getByText('MF-48321')).toBeVisible();

  // Tempo real recusado (mock) + 6 s sem internet; nesse meio um pedido novo é salvo.
  await context.setOffline(true);
  list = [
    { ...orders()[0], id: 'o9', code: 'MF-48999', customer: 'Novo C.', created_at: isoIn(0) },
    ...list,
  ];
  const t0 = Date.now();
  await page.waitForTimeout(6000);
  await context.setOffline(false);
  await expect(page.getByText('MF-48999')).toBeVisible({ timeout: 20_000 });
  const ms = Date.now() - t0;
  console.log(`painel: pedido salvo durante a queda apareceu em ${ms} ms (busca a cada 15 s)`);
  expect(ms).toBeLessThan(21_000);

  // Recarregar não duplica nem perde.
  await page.reload();
  await expect(page.getByText('MF-48999')).toHaveCount(1);
  await expect(page.getByText('MF-48321')).toHaveCount(1);
  expect(calls.filter((c) => c.path === 'rpc/restaurant_orders').length).toBeGreaterThan(2);
});
