import { expect, test, type BrowserContext } from '@playwright/test';
import { isoFrom, middayBase, mockSupabase } from './mock';

const BASE = middayBase();
const isoIn = (m: number) => isoFrom(BASE, m);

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
const O1 = '11111111-1111-4111-8111-111111111111';
const O2 = '22222222-2222-4222-8222-222222222222';
const C1 = 'cccccccc-0000-4000-a000-000000000001';

const n = (
  id: string,
  template: string,
  payload: Record<string, unknown>,
  min: number,
  read = false,
) => ({
  id,
  template,
  payload,
  created_at: isoIn(min),
  read_at: read ? isoIn(min) : null,
});

const notes = [
  n('n1', 'pedido_a_caminho', { code: 'MF-48211', url: `/pedido/${O1}` }, -9),
  n('n2', 'pedido_aceito', { code: 'MF-48211', motoboy: 'Rafael', url: `/pedido/${O1}` }, -20),
  // A lista chega do banco da mais nova para a mais antiga.
  n('n4', 'mensagem', { de: 'Denis', texto: 'Chegou certinho!', url: `/pedido/chat/${O1}` }, -10),
  n(
    'n3',
    'mensagem',
    { de: 'Denis', texto: 'Pode demorar uns minutos', url: `/pedido/chat/${O1}` },
    -12,
  ),
  n(
    'n5',
    'rewards_pontos',
    { pontos: 54, title: '+54 pts no Rewards', body: 'Pedido da Bella Pizza entregue' },
    -30,
  ),
  n(
    'n6',
    'pedido_entregue',
    { code: 'MF-48190', url: `/pedido/comprovante?id=${O2}` },
    -60 * 26,
    true,
  ),
  n(
    'n7',
    'cupom',
    {
      code: 'PRIMEIRA10',
      title: 'Cupom liberado',
      body: '10% no 1º pedido do Food. Válido até 15/12.',
    },
    -60 * 24 * 3,
    true,
  ),
];

async function setup(context: BrowserContext, opts: { company?: boolean } = {}) {
  await context.clock.install({ time: BASE });
  return mockSupabase(context, { storage: opts.company ? { 'mf.mode': C1 } : {} }, (path, body) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
    if (path === 'notifications') return opts.company ? [] : notes;
    if (path === 'company_members')
      return opts.company
        ? [{ role: 'admin', monthly_limit: null, company: { id: C1, trade_name: 'Padaria Leme' } }]
        : [];
    if (path === 'rpc/my_pending_actions')
      return opts.company
        ? [
            {
              kind: 'aprovacao',
              id: 'o9',
              ref_id: 'o9',
              code: 'MF-48340',
              deadline: isoIn(25),
              started: isoIn(-5),
              valor: 38,
              quem: 'Carlos',
              restante: 12,
            },
          ]
        : [];
    if (path === 'rpc/notification_refs')
      return {
        orders: {
          [O1]: {
            status: 'em_transito',
            code: 'MF-48211',
            courier: 'Rafael',
            approval_status: null,
          },
          [O2]: { status: 'entregue', code: 'MF-48190', courier: 'Bruna', approval_status: null },
        },
        shifts: {},
      };
    if (path === 'rpc/my_rewards')
      return {
        balance: 2534,
        pending: 0,
        lifetime: 2600,
        points_12m: 2534,
        expiring_30d: 0,
        tier: null,
        next_tier: null,
        next_prize: { id: 'p2', name: 'uma pizza', points_cost: 2600, photo_path: null },
        prev_prize_cost: 1200,
        min_prize_cost: 400,
        rule: null,
        coupons: [],
      };
    if (path === 'rpc/company_decide_order')
      return { status: 'buscando', approval_status: 'aprovado' };
    if (path === 'rpc/mark_notifications_read_ids') return (body?.p_ids as string[])?.length ?? 0;
    return undefined;
  });
}

test('Notificações 29a: entrega com anel, mensagens agrupadas, Rewards e anteriores', async ({
  context,
  page,
}) => {
  const calls = await setup(context);
  await page.goto('/notificacoes');
  await expect(page.getByText('Rafael está a caminho')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Acompanhar/ })).toBeVisible();
  await expect(page.getByText('Denis · 2 mensagens')).toBeVisible();
  await expect(page.getByText('Chegou certinho! · Pode demorar uns minutos')).toBeVisible();
  await expect(page.getByText(/Faltam 66 pts para uma pizza/)).toBeVisible();
  await expect(page.getByText('Anteriores')).toBeVisible();
  await expect(page.getByText('Cupom liberado')).toBeVisible();
  await expect(page.getByText(/Hoje · 3 novas/)).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/notificacoes-29a.png', fullPage: true });
  await page.getByRole('tab', { name: 'Mensagens' }).click();
  await expect(page.getByText('Rafael está a caminho')).toHaveCount(0);
  await expect(page.getByText('Denis · 2 mensagens')).toBeVisible();
  await page.getByText('Denis · 2 mensagens').click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/mark_notifications_read_ids')?.body)
    .toMatchObject({ p_ids: ['n4', 'n3'] });
});

test('Notificações 29e: empresa aprova entrega acima do limite direto da lista', async ({
  context,
  page,
}) => {
  const calls = await setup(context, { company: true });
  await page.goto('/notificacoes');
  await expect(page.getByText('Padaria Leme · empresa')).toBeVisible();
  await expect(page.getByText('Precisa de resposta')).toBeVisible();
  await expect(page.getByText('Carlos pediu uma entrega acima do limite')).toBeVisible();
  await expect(page.getByText('#MF-48340 · R$ 38,00 · limite restante R$ 12,00')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Equipe' })).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/notificacoes-29e.png', fullPage: true });
  await page.getByRole('button', { name: /^Aprovar/ }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/company_decide_order')?.body)
    .toMatchObject({ p_order: 'o9', p_approve: true });
});

test('Notificações: selecionar e excluir, limpar tudo e paginação', async ({ context, page }) => {
  await setup(context);
  await page.goto('/notificacoes');
  await expect(page.getByText('Cupom liberado')).toBeVisible();
  await page.getByRole('button', { name: 'Selecionar' }).click();
  await page.getByText('Cupom liberado').click();
  await expect(page.getByText('1 selecionado')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/visual/notificacoes-selecionar.png' });
  const del = page.waitForRequest(
    (r) => r.method() === 'DELETE' && r.url().includes('/notifications') && r.url().includes('n7'),
  );
  await page.getByRole('button', { name: 'Excluir' }).first().click();
  await expect(page.getByText('Excluir 1 item?')).toBeVisible();
  await page.getByRole('button', { name: 'Excluir' }).last().click();
  await del;
  await expect(page.getByText('Cupom liberado')).toHaveCount(0);

  // Limpar apaga todas (menos as que ainda estão na fila de envio).
  const clear = page.waitForRequest(
    (r) =>
      r.method() === 'DELETE' &&
      r.url().includes('/notifications') &&
      r.url().includes(`profile_id=eq.${UID}`) &&
      r.url().includes('status=neq.pendente'),
  );
  await page.getByRole('button', { name: 'Limpar' }).click();
  await expect(page.getByText('Limpar as notificações?')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar' }).last().click();
  await clear;
});
