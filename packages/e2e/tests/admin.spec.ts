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
  // Espera a regra atual carregar no formulário antes de digitar (senão o carregamento sobrescreve).
  const ppr = page.getByLabel('Pontos por R$ 1');
  await expect(ppr).toHaveValue('1');
  await ppr.fill('1,5');
  await expect(ppr).toHaveValue('1,5');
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

test('Campanhas: criar a partir do modelo, conferir lucro, salvar e ativar', async ({
  context,
  page,
}) => {
  type Row = Record<string, any>; // campanhas simuladas
  let list: Row[] = [];
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path, body) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'rpc/admin_campaigns') return list;
    if (path === 'rpc/admin_campaign_save') {
      const c = {
        ...(body?.p as Row),
        id: 'k1',
        status: 'rascunho',
        live: false,
        city_name: 'Mateus Leme',
      };
      list = [c];
      return c;
    }
    if (path === 'rpc/admin_campaign_status') {
      list = list.map((c) => ({ ...c, status: body?.p_status, live: body?.p_status === 'ativa' }));
      return list[0];
    }
    return undefined;
  });
  await page.goto('/campanhas/');
  await expect(page.getByText('Nenhuma campanha ainda', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Nova campanha' }).click();
  await page.getByRole('button', { name: /Boas-vindas/ }).click();
  await expect(page.getByText('Lucro garantido', { exact: false })).toBeVisible();
  await expect(page.getByText('Rodou, ganhou!').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/admin-campanha-editor.png', fullPage: true });
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/admin_campaign_save')?.body?.p)
    .toMatchObject({
      kind: 'boas_vindas',
      budget: 500,
      config: {
        window_days: 90,
        tiers: [{ deliveries: 25 }, { deliveries: 130 }, { deliveries: 300 }],
      },
    });
  await page.getByRole('button', { name: 'Ativar' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/admin_campaign_status')?.body)
    .toMatchObject({ p_id: 'k1', p_status: 'ativa' });
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible();

  // Meta que dá prejuízo acende o aviso.
  await page.getByRole('button', { name: 'Duplicar' }).waitFor();
});

test('Campanhas: aviso de prejuízo quando o prêmio passa de metade da margem', async ({
  context,
  page,
}) => {
  await mockSupabase(context, { uid: ADMIN, mfa: true }, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'rpc/admin_campaigns') return [];
    return undefined;
  });
  await page.goto('/campanhas/');
  await page.getByRole('button', { name: 'Nova campanha' }).click();
  await page.getByRole('button', { name: /Desafio/ }).click();
  await expect(page.getByText('Lucro garantido', { exact: false })).toBeVisible();
  await page.getByLabel('Prêmio em R$').fill('100,00');
  await expect(page.getByText('Pode dar prejuízo', { exact: false })).toBeVisible();
});

test('Campanhas: prêmios com análise, brinde a entregar e pagamento no Pix', async ({
  context,
  page,
}) => {
  type Row = Record<string, any>; // prêmios simulados
  const camp = {
    id: 'k1',
    name: 'Boas-vindas dez/26',
    kind: 'boas_vindas',
    city_id: 'c1',
    city_name: 'Mateus Leme',
    status: 'ativa',
    live: true,
    starts_at: new Date(Date.now() - 86_400_000).toISOString(),
    ends_at: null,
    budget: 500,
    config: { window_days: 90, tiers: [{ deliveries: 25, amount: 30, prize: 'Camiseta' }] },
    banner_title: 'Rodou, ganhou!',
    banner_text: null,
    banner_image: null,
    rules: null,
    spent: 150,
    winners: 2,
    in_review: 1,
    to_deliver: 1,
  };
  let rewards: Row[] = [
    {
      id: 'r1',
      courier: 'Ana Souza',
      phone: null,
      related: null,
      tier: 0,
      kind: 'brinde',
      amount: 30,
      prize: 'Camiseta',
      status: 'em_analise',
      release_at: camp.starts_at,
      note: null,
      created_at: camp.starts_at,
    },
    {
      id: 'r2',
      courier: 'Bruno Lima',
      phone: null,
      related: null,
      tier: 1,
      kind: 'brinde',
      amount: 120,
      prize: 'Bag MotoFreela',
      status: 'a_entregar',
      release_at: camp.starts_at,
      note: null,
      created_at: camp.starts_at,
    },
  ];
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path, body) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'rpc/admin_campaigns') return [camp];
    if (path === 'rpc/admin_campaign_rewards') return rewards;
    if (path === 'rpc/admin_campaign_reward_action') {
      const next = { liberar: 'aguardando', pagar_pix: 'pago', entregue: 'entregue' }[
        body?.p_action as string
      ];
      rewards = rewards.map((r) => (r.id === body?.p_id ? { ...r, status: next } : r));
      return rewards.find((r) => r.id === body?.p_id);
    }
    return undefined;
  });
  await page.goto('/campanhas/');
  await expect(page.getByText('1 em análise · 1 brinde(s) a entregar')).toBeVisible();
  await page.getByText('Boas-vindas dez/26').click();
  const card = page.getByTestId('campanha-premios');
  await expect(card.getByText('2 ganhador(es)', { exact: false })).toBeVisible();
  await expect(card.getByText('Em análise')).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/admin-campanha-premios.png', fullPage: true });
  await card.getByRole('button', { name: 'Liberar' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/admin_campaign_reward_action')?.body)
    .toMatchObject({ p_id: 'r1', p_action: 'liberar' });
  await expect(card.getByText('Aguardando 7 dias')).toBeVisible();
  page.once('dialog', (d) => void d.accept());
  await card.getByRole('button', { name: /Pagar R\$/ }).click();
  await expect(card.getByText('Pago na carteira')).toBeVisible();
});

test('Campanhas: bônus por entrega mostra o que foi pago e deixa ajustar a chuva', async ({
  context,
  page,
}) => {
  const camp = {
    id: 'k3',
    name: 'Bônus de pico',
    kind: 'bonus_entrega',
    city_id: 'c1',
    city_name: 'Mateus Leme',
    status: 'ativa',
    live: true,
    active_now: 'horario',
    starts_at: new Date(Date.now() - 86_400_000).toISOString(),
    ends_at: null,
    budget: 500,
    config: {
      amount: 2,
      paid_by: 'cliente',
      weekly_cap: 40,
      triggers: {
        rain: true,
        demand: true,
        schedule: [{ days: [5, 6], start: '18:00', end: '23:00' }],
      },
    },
    banner_title: 'Bônus de pico',
    banner_text: null,
    banner_image: null,
    rules: null,
    spent: 0,
    bonus: { orders: 31, paid: 58, platform: 0, capped: 4, couriers: 6 },
  };
  let weather = {
    raining: false,
    auto_raining: false,
    precip_mm: 0,
    checked_at: new Date().toISOString(),
    manual: null as boolean | null,
    manual_until: null as string | null,
    demand: false,
  };
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path, body) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'rpc/admin_campaigns') return [camp];
    if (path === 'rpc/admin_city_weather') return weather;
    if (path === 'rpc/admin_set_rain') {
      weather = {
        ...weather,
        raining: body?.p_raining === true,
        manual: body?.p_raining as boolean,
        manual_until: new Date(Date.now() + 3 * 3_600_000).toISOString(),
      };
      return weather;
    }
    return undefined;
  });
  await page.goto('/campanhas/');
  await expect(page.getByText('Valendo agora: horário de pico')).toBeVisible();
  await page.getByText('Bônus de pico').first().click();
  const bonus = page.getByTestId('campanha-bonus');
  await expect(bonus.getByText('Entregas com bônus')).toBeVisible();
  await expect(bonus.getByText('31')).toBeVisible();
  const chuva = page.getByTestId('campanha-chuva');
  await expect(chuva.getByText('Sem chuva', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/admin-campanha-bonus.png', fullPage: true });
  await chuva.getByRole('button', { name: 'Está chovendo (3 h)', exact: true }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/admin_set_rain')?.body)
    .toMatchObject({ p_city: 'c1', p_raining: true });
  await expect(chuva.getByText('Chovendo', { exact: true })).toBeVisible();
  await expect(chuva.getByRole('button', { name: 'Voltar ao automático' })).toBeVisible();
});

test('Campanhas: bônus do dia com ativação, textos, imagem da comemoração e avisos', async ({
  context,
  page,
}) => {
  type Row = Record<string, any>; // campanhas simuladas
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path, body) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'rpc/admin_campaigns') return [];
    if (path === 'rpc/admin_campaign_save') return { ...(body?.p as Row), id: 'k1' };
    if (path === 'rpc/admin_campaign_days') return [];
    return undefined;
  });
  await context.route('**/storage/v1/object/**', (r) =>
    r.request().method() === 'POST'
      ? r.fulfill({ json: { Key: 'food/banners/x.png' } })
      : r.fulfill({ body: Buffer.alloc(0), contentType: 'image/png' }),
  );
  await page.goto('/campanhas/');
  await page.getByRole('button', { name: 'Nova campanha' }).click();
  await page.getByRole('button', { name: /Desafio/ }).click();

  const regras = page.getByTestId('regras-desafio');
  await expect(regras.getByRole('button', { name: 'Seg' })).toHaveAttribute('aria-pressed', 'true');
  await expect(regras.getByRole('button', { name: 'Dom' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(regras.getByLabel('O entregador precisa ativar para participar')).toBeChecked();
  await expect(regras.getByLabel('Pagar na hora')).toBeChecked();
  await expect(regras.getByText('Custo máximo por dia: R$ 300,00', { exact: false })).toBeVisible();

  // Meta por valor ganho em vez de entregas.
  await regras.getByRole('button', { name: 'Valor ganho em R$' }).click();
  await regras.getByLabel('Meta de ganhos por dia (R$)').fill('150,00');
  await regras.getByLabel('Prêmio em R$').fill('50,00');
  await regras.getByRole('button', { name: 'Sáb' }).click();
  await regras.getByLabel('Prazo para ativar (opcional)').fill('17:00');

  // Botão e textos aparecem na prévia.
  const ativ = page.getByTestId('campanha-ativacao');
  await ativ.getByLabel('Texto do botão').fill('Quero participar');
  const previa = page.getByTestId('previa-ativacao');
  await expect(previa.getByText('Quero participar')).toBeVisible();
  await expect(previa.getByText('R$ 0,00 de R$ 150,00')).toBeVisible();
  await expect(previa.getByText('Ative até 17h00')).toBeVisible();
  await ativ.getByLabel('Título da comemoração').fill('Você bateu!');
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 400;
    c.getContext('2d')!.fillRect(100, 100, 200, 200);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByLabel('Imagem da comemoração').setInputFiles({
    name: 'trofeu.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await expect(ativ.getByTestId('comemoracao-imagem')).toBeVisible();

  // Avisos com variáveis e prévia preenchida.
  const avisos = page.getByTestId('campanha-avisos');
  await avisos.getByLabel('Horário do aviso').fill('07:30');
  await avisos.getByLabel('Falta pouco · texto').fill('Faltam {faltam} pra ganhar {premio}!');
  await expect(avisos.getByText('Faltam R$ 149,00 pra ganhar R$ 50,00!')).toBeVisible();
  await page.screenshot({
    path: 'test-results/visual/admin-campanha-ativacao.png',
    fullPage: true,
  });

  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === 'rpc/admin_campaign_save')?.body?.p)
    .toMatchObject({
      kind: 'desafio',
      config: {
        metric: 'ganhos',
        goal_amount: 150,
        amount: 50,
        opt_in: true,
        pay_now: true,
        repeat_days: [1, 2, 3, 4, 5, 6],
        activate_until: '17:00',
        slots: 30,
        daily_budget: 300,
      },
      ui: {
        cta_label: 'Quero participar',
        success_title: 'Você bateu!',
        notify_at: '07:30',
        near_body: 'Faltam {faltam} pra ganhar {premio}!',
      },
    });
  const saved = calls.find((c) => c.path === 'rpc/admin_campaign_save')?.body?.p as Row;
  expect(saved.ui.success_image).toMatch(/^banners\/.+\.png$/);
});

test('Campanhas: resultado por dia do bônus (aviso, ativaram, bateram, pago)', async ({
  context,
  page,
}) => {
  const camp = {
    id: 'k1',
    name: 'Bônus de hoje',
    kind: 'desafio',
    city_id: 'c1',
    city_name: 'Mateus Leme',
    status: 'ativa',
    live: true,
    starts_at: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    ends_at: null,
    budget: 3000,
    config: {
      metric: 'entregas',
      deliveries: 15,
      amount: 15,
      opt_in: true,
      repeat_days: [1, 2, 3, 4, 5],
      pay_now: true,
    },
    ui: { cta_label: 'Ativar bônus' },
    banner_title: '15 entregas hoje = R$ 15',
    banner_text: null,
    banner_image: null,
    rules: null,
    spent: 45,
  };
  await mockSupabase(context, { uid: ADMIN, mfa: true }, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'rpc/admin_campaigns') return [camp];
    if (path === 'rpc/admin_campaign_rewards') return [];
    if (path === 'rpc/admin_campaign_days')
      return [
        {
          round: '2026-12-08',
          activated: 12,
          done: 3,
          amount: 45,
          paid: 45,
          in_review: 0,
          notice_sent_at: '2026-12-08T11:00:00Z',
          notice_recipients: 40,
        },
        {
          round: '2026-12-07',
          activated: 9,
          done: 0,
          amount: 0,
          paid: 0,
          in_review: 0,
          notice_sent_at: null,
          notice_recipients: null,
        },
      ];
    return undefined;
  });
  await page.goto('/campanhas/');
  await page.getByText('Bônus de hoje').first().click();
  const dias = page.getByTestId('campanha-dias');
  await expect(dias.getByRole('columnheader', { name: 'Ativaram' })).toBeVisible();
  const linha = dias.getByRole('row').nth(1);
  await expect(linha).toContainText('40 pessoas');
  await expect(linha).toContainText('12');
  await expect(linha).toContainText('R$ 45,00');
  // No ar: regras travadas, textos e avisos continuam editáveis.
  await expect(page.getByTestId('regras-desafio').getByLabel('Prêmio em R$')).toBeDisabled();
  await expect(page.getByTestId('campanha-ativacao').getByLabel('Texto do botão')).toBeEditable();
});

test('Campanhas: banner com enquadramento, otimizado para o app Parceiro', async ({
  context,
  page,
}) => {
  type Row = Record<string, any>; // campanhas simuladas
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path, body) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'rpc/admin_campaigns') return [];
    if (path === 'rpc/admin_campaign_save') return { ...(body?.p as Row), id: 'k1' };
    return undefined;
  });
  // O arquivo enviado volta como a imagem pública (mesma URL do bucket).
  let uploaded: Buffer | null = null;
  let uploadedType = '';
  await context.route('**/storage/v1/object/**', async (r) => {
    if (r.request().method() === 'POST') {
      // O supabase-js manda o arquivo dentro de um multipart: separa o JPEG (FFD8 … FFD9).
      const raw = r.request().postDataBuffer() ?? Buffer.alloc(0);
      const start = raw.indexOf(Buffer.from([0xff, 0xd8, 0xff]));
      const end = raw.lastIndexOf(Buffer.from([0xff, 0xd9]));
      uploaded = start >= 0 && end > start ? raw.subarray(start, end + 2) : null;
      uploadedType = raw.toString('latin1').match(/Content-Type: (image\/[a-z]+)/i)?.[1] ?? '';
      return r.fulfill({ json: { Key: 'food/campanhas/x.jpg' } });
    }
    return r.fulfill({ body: uploaded ?? Buffer.alloc(0), contentType: 'image/jpeg' });
  });

  await page.goto('/campanhas/');
  await page.getByRole('button', { name: 'Nova campanha' }).click();
  await page.getByRole('button', { name: /Desafio/ }).click();

  // Uma foto grande e fora da proporção (3000 × 2000), como sai do celular.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 3000;
    c.height = 2000;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 3000, 2000);
    grd.addColorStop(0, '#131713');
    grd.addColorStop(1, '#CBFA38');
    g.fillStyle = grd;
    g.fillRect(0, 0, 3000, 2000);
    g.fillStyle = '#FFFFFF';
    g.font = 'bold 260px sans-serif';
    g.fillText('MOTOFREELA', 400, 1100);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await page.getByLabel('Imagem do banner').setInputFiles({
    name: 'banner.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });

  const frame = page.getByRole('img', { name: 'Enquadramento do banner' });
  await expect(frame).toBeVisible();
  await expect(page.getByText('Como fica no app Entregador')).toBeVisible();
  // Arrasta para o lado e aproxima.
  await frame.scrollIntoViewIfNeeded();
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 80, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Aproximar' }).click();
  await page.waitForTimeout(300);
  await page.getByText('Como fica no app Entregador').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/visual/admin-banner-editor.png' });

  await page.getByRole('button', { name: 'Usar esta imagem' }).click();
  await expect(frame).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Tirar imagem/ })).toBeVisible();
  expect(uploadedType).toContain('image/jpeg');
  // Saiu no tamanho do banner (1200 × 480) e leve.
  const size = await page.evaluate(
    async (b64) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${b64}`;
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    },
    (uploaded as unknown as Buffer).toString('base64'),
  );
  expect(size).toEqual([1200, 480]);
  expect((uploaded as unknown as Buffer).length).toBeLessThan(400_000);

  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect
    .poll(
      () => (calls.find((c) => c.path === 'rpc/admin_campaign_save')?.body?.p as Row)?.banner_image,
    )
    .toMatch(/^campanhas\/.+\.jpg$/);
});

test('Banners do app: dois carrosséis, novo banner com PNG transparente, ordem e liga/desliga', async ({
  context,
  page,
}) => {
  const banners = [
    {
      id: 'b1',
      section: 'envios',
      title: 'Precisa mandar algo agora?',
      body: 'Um motoboy parceiro coleta em minutos.',
      cta: 'Enviar agora',
      action: 'enviar',
      action_value: null,
      image: null,
      bg: 'cinza',
      city_id: null,
      sort: 10,
      active: true,
      starts_at: null,
      ends_at: null,
    },
    {
      id: 'b2',
      section: 'envios',
      title: 'Esqueceu algo? A gente busca.',
      body: null,
      cta: 'Pedir retirada',
      action: 'retirar',
      action_value: null,
      image: null,
      bg: 'pessego',
      city_id: null,
      sort: 20,
      active: false,
      starts_at: null,
      ends_at: null,
    },
    {
      id: 'b3',
      section: 'food',
      title: 'Fome de quê hoje?',
      body: null,
      cta: 'Ver restaurantes',
      action: 'food',
      action_value: null,
      image: null,
      bg: 'pessego',
      city_id: null,
      sort: 10,
      active: true,
      starts_at: null,
      ends_at: null,
    },
  ];
  const calls = await mockSupabase(context, { uid: ADMIN, mfa: true }, (path) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return [{ id: 'c1', name: 'Mateus Leme' }];
    if (path === 'home_banners') return banners;
    return undefined;
  });
  let uploadedType = '';
  await context.route('**/storage/v1/object/**', async (r) => {
    if (r.request().method() === 'POST') {
      const raw = r.request().postDataBuffer() ?? Buffer.alloc(0);
      uploadedType = raw.toString('latin1').match(/Content-Type: (image\/[a-z]+)/i)?.[1] ?? '';
      return r.fulfill({ json: { Key: 'food/banners/x.png' } });
    }
    return r.fulfill({ status: 404, body: '' });
  });

  await page.goto('/banners/');
  const envios = page.getByTestId('secao-envios');
  await expect(envios.getByText('Precisa mandar algo agora?')).toBeVisible();
  await expect(envios.getByText('Desligado')).toBeVisible();
  await expect(page.getByTestId('secao-food').getByText('Fome de quê hoje?')).toBeVisible();

  // Liga o banner desligado.
  await envios.getByRole('button', { name: 'Ligar', exact: true }).click();
  await expect.poll(() => calls.some((c) => c.body?.active === true)).toBe(true);

  // Desce o primeiro: a seção é renumerada (b2 = 10, b1 = 20).
  await envios.getByRole('button', { name: 'Descer' }).first().click();
  await expect.poll(() => calls.filter((c) => typeof c.body?.sort === 'number').length).toBe(2);

  // Novo banner no Food, abrindo a categoria Açaí.
  await page.getByTestId('secao-food').getByRole('button', { name: 'Novo banner' }).click();
  await page.getByLabel(/^Título/).fill('Aquele açaí no fim da tarde');
  await page.getByLabel(/^Texto/).fill('Açaí gelado chegando rapidinho.');
  await page.getByLabel(/^Botão/).fill('Pedir açaí');
  await page.getByLabel(/^Categoria/).fill('Açaí');
  await page.getByRole('radio', { name: 'Lavanda' }).click();
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1400;
    c.height = 1400;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8DB600';
    g.beginPath();
    g.arc(700, 700, 500, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL('image/png').split(',')[1]!;
  });
  await page.locator('input[type=file]').setInputFiles({
    name: 'acai.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await expect(page.getByText('Trocar imagem')).toBeVisible();
  expect(uploadedType).toBe('image/png');
  await expect(page.getByText('Aquele açaí no fim da tarde').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/admin-banners-editor.png', fullPage: true });
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect
    .poll(() => calls.find((c) => c.body?.title === 'Aquele açaí no fim da tarde')?.body)
    .toMatchObject({
      section: 'food',
      action: 'food',
      action_value: 'Açaí',
      bg: 'lavanda',
      cta: 'Pedir açaí',
      sort: 20,
      active: true,
    });
  const saved = calls.find((c) => c.body?.title === 'Aquele açaí no fim da tarde')!.body!;
  expect(String(saved.image)).toMatch(/^banners\/.+\.png$/);
});
