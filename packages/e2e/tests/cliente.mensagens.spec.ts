import { expect, test, type BrowserContext } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

const UID = '255c874d-c4e2-4466-a38d-36c9d77908dc';
const COURIER = '9a7d1f0e-0000-4000-a000-000000000077';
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

const conversations = [
  {
    thread_id: 't1',
    kind: 'entrega',
    ref_id: 'o1',
    title: 'Rafael S.',
    avatar_url: null,
    logo_path: null,
    code: 'MF-48211',
    status: 'coletado',
    subject: null,
    items: null,
    last_body: 'Pode confirmar o número do apartamento?',
    last_at: isoIn(-2),
    last_mine: false,
    last_read: false,
    last_photo: false,
    unread: 2,
    active: true,
    read_only: false,
    sort_at: isoIn(-2),
  },
  {
    thread_id: 't2',
    kind: 'food',
    ref_id: 'f1',
    title: 'Bella Pizza',
    avatar_url: null,
    logo_path: null,
    code: 'MF-48236',
    status: 'em_preparo',
    subject: null,
    items: '1× Pizza grande Calabresa, 1× Guaraná 2 L',
    last_body: 'Seu pedido entrou no forno. Sai em 15 min.',
    last_at: isoIn(-6),
    last_mine: false,
    last_read: false,
    last_photo: false,
    unread: 1,
    active: true,
    read_only: false,
    sort_at: isoIn(-6),
  },
  {
    thread_id: 't3',
    kind: 'entrega',
    ref_id: 'o2',
    title: 'Bruna F.',
    avatar_url: null,
    logo_path: null,
    code: 'MF-47000',
    status: 'entregue',
    subject: null,
    items: null,
    last_body: 'Obrigada, chegou certinho!',
    last_at: isoIn(-60 * 26),
    last_mine: true,
    last_read: true,
    last_photo: false,
    unread: 0,
    active: false,
    read_only: true,
    sort_at: isoIn(-60 * 26),
  },
  {
    thread_id: 't4',
    kind: 'suporte',
    ref_id: 'k1',
    title: 'Suporte MotoFreela',
    avatar_url: null,
    logo_path: null,
    code: null,
    status: 'resolvido',
    subject: 'Reembolso',
    items: null,
    last_body: 'Resolvido! Reembolso feito no Pix.',
    last_at: isoIn(-60 * 24 * 20),
    last_mine: false,
    last_read: false,
    last_photo: false,
    unread: 0,
    active: false,
    read_only: false,
    sort_at: isoIn(-60 * 24 * 20),
  },
];

const order = {
  id: 'o1',
  code: 'MF-48211',
  status: 'coletado',
  type: 'express',
  courier_id: COURIER,
  customer_id: UID,
  duration_min: 12,
  delivered_at: null,
  updated_at: isoIn(-1),
  created_at: isoIn(-20),
  recipient_name: 'Juliana Silva',
  pickup: {
    street: 'Rua da Padaria',
    number: '10',
    complement: null,
    district: 'Centro',
    lat: -19.96,
    lng: -44.2,
  },
  dropoff: {
    street: 'Rua das Flores',
    number: '120',
    complement: 'Apto 302, bloco B',
    district: 'Jardim',
    lat: -19.97,
    lng: -44.21,
  },
};

const foodOrder = {
  id: 'f1',
  code: 'MF-48236',
  status: 'em_preparo',
  total: 54,
  points_earned: 54,
  prep_minutes: 20,
  accepted_at: isoIn(-8),
  delivered_at: null,
  updated_at: isoIn(-6),
  created_at: isoIn(-10),
  delivery_order_id: null,
  items: [
    { name: 'Pizza grande Calabresa', qty: 1 },
    { name: 'Guaraná 2 L', qty: 1 },
  ],
  restaurant: { id: 'r1', name: 'Bella Pizza', logo_path: null, prep_time_min: 25 },
};

const msgs = [
  {
    id: 'm1',
    body: 'Boa noite, Juliana! Já estou indo para a retirada.',
    sender_id: COURIER,
    created_at: isoIn(-15),
    read_at: isoIn(-14),
    attachment_path: null,
  },
  {
    id: 'm2',
    body: 'Boa noite! Está no balcão, em nome de Juliana.',
    sender_id: UID,
    created_at: isoIn(-14),
    read_at: isoIn(-13),
    attachment_path: null,
  },
  {
    id: 'm3',
    body: 'Pode confirmar o número do apartamento?',
    sender_id: COURIER,
    created_at: isoIn(-2),
    read_at: null,
    attachment_path: null,
  },
];

async function setup(context: BrowserContext) {
  return mockSupabase(context, {}, (path, body, url) => {
    if (path === 'profiles') {
      const id = url.searchParams.get('id') ?? '';
      if (id.startsWith('in.')) return [{ id: COURIER, full_name: 'Rafael Souza' }];
      if (id.includes(COURIER)) return { full_name: 'Rafael Souza', phone: null, avatar_url: null };
      return profile;
    }
    if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
    if (path === 'rpc/my_conversations') return conversations;
    if (path === 'rpc/my_unread_messages') return 3;
    if (path === 'rpc/mark_thread_read') return 1;
    if (path === 'rpc/chat_reply_minutes') return 3;
    if (path === 'rpc/get_security_code') return '4821';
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
      return msgs;
    }
    if (path === 'orders') {
      if (url.searchParams.get('id')) return order;
      return [order];
    }
    if (path === 'order_events')
      return [
        { id: 1, status: 'aceita', created_at: isoIn(-16) },
        { id: 2, status: 'coletado', created_at: isoIn(-5) },
      ];
    if (path === 'couriers')
      return { rating_avg: 4.9, deliveries_count: 320, last_lat: null, last_lng: null };
    if (path === 'courier_vehicles')
      return { model: 'Honda CG 160', color: null, plate: 'QPT3F47' };
    if (path === 'food_orders') {
      if (url.searchParams.get('id')) return foodOrder;
      return [{ ...foodOrder, restaurant: { name: 'Bella Pizza' } }];
    }
    if (path === 'food_order_events')
      return [
        { id: 1, status: 'aceito', created_at: isoIn(-8) },
        { id: 2, status: 'em_preparo', created_at: isoIn(-7) },
      ];
    if (path === 'rpc/open_ticket') return { ticket_id: 'k2', thread_id: 't5' };
    if (path === 'rpc/ticket_thread') return { subject: 'Cobrança e reembolso', status: 'aberto' };
    return undefined;
  });
}

test('Mensagens 28a: lista com em andamento, anteriores, não lidas e filtro', async ({
  context,
  page,
}) => {
  await setup(context);
  await page.goto('/');
  await page.getByRole('tab', { name: /Mensagens/ }).click();
  await expect(page.getByText('Em andamento', { exact: true }).last()).toBeVisible();
  await expect(page.getByText('Anteriores')).toBeVisible();
  await expect(page.getByText('Rafael S.')).toBeVisible();
  await expect(page.getByText('Você: Obrigada, chegou certinho!')).toBeVisible();
  await expect(page.getByText('As conversas ficam abertas até 24 h após a entrega')).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/mensagens-28a.png' });
  await page.getByRole('tab', { name: 'Food', exact: true }).first().click();
  await expect(page.getByText('Bella Pizza')).toBeVisible();
  await expect(page.getByText('Rafael S.')).toHaveCount(0);
});

test('Mensagens 28b: conversa com o motoboy, código, eventos e respostas rápidas', async ({
  context,
  page,
}) => {
  const calls = await setup(context);
  await page.goto('/pedido/chat/o1');
  await expect(page.getByText('Rafael Souza')).toBeVisible();
  await expect(page.getByText('4,9 ★ · Honda CG 160 · QPT3F47')).toBeVisible();
  await expect(page.getByText('4821', { exact: true })).toBeVisible();
  await expect(page.getByText(/Rafael aceitou sua entrega/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Responder: Apto 302, bloco B' })).toBeVisible();
  const sendBtn = page.getByRole('button', { name: 'Enviar' });
  await expect(sendBtn).toBeDisabled();
  await page.getByLabel('Mensagem').fill('É o 302');
  await expect(sendBtn).toBeEnabled();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/mensagens-28b.png' });
  await sendBtn.click();
  await expect(page.getByText('É o 302')).toBeVisible();
  expect(calls.some((c) => c.path === 'messages' && c.body?.body === 'É o 302')).toBe(true);
  expect(calls.some((c) => c.path === 'rpc/mark_thread_read')).toBe(true);
});

test('Mensagens 28c: conversa com o restaurante e aviso dos pontos', async ({ context, page }) => {
  await setup(context);
  await page.goto('/food/chat/f1');
  await expect(page.getByText('Responde em ~3 min')).toBeVisible();
  await expect(page.getByText('+54 pts')).toBeVisible();
  await expect(page.getByText('entram quando o pedido for entregue')).toBeVisible();
  await expect(page.getByText('2/5')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Responder: Quanto tempo falta?' })).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/mensagens-28c.png' });
});

test('Mensagens 28d: suporte cria chamado com pedido e assunto', async ({ context, page }) => {
  const calls = await setup(context);
  await page.goto('/suporte/novo');
  await expect(page.getByText('Sobre qual pedido e qual assunto?', { exact: false })).toBeVisible();
  await expect(page.getByRole('radio', { name: /MF-48211/ })).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/mensagens-28d.png' });
  await page.getByRole('button', { name: /Cobrança e reembolso/ }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/open_ticket')?.body)
    .toMatchObject({ p_category: 'pagamento', p_subject: 'Cobrança e reembolso' });
});
