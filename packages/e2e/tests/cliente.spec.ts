import { expect, test, type BrowserContext } from '@playwright/test';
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

function rewards(balance: number) {
  return {
    balance,
    pending: 120,
    lifetime: 2630,
    points_12m: 2480,
    expiring_30d: 150,
    tier: {
      id: 't1',
      name: 'Prata',
      multiplier: 1.25,
      color: '#D5D9D2',
      points_expire: true,
      free_deliveries_month: 1,
      free_delivery_min_order: null,
      benefits: ['1,25 ponto a cada R$ 1'],
      min_points_12m: 1000,
    },
    next_tier: { name: 'Ouro', min_points_12m: 3000, multiplier: 1.5 },
    next_prize: { id: 'p2', name: 'Pizza grande Calabresa', points_cost: 2600, photo_path: null },
    prev_prize_cost: 1200,
    min_prize_cost: 400,
    rule: {
      version: '1.0',
      points_per_real: 1,
      expiry_months: 12,
      cents_per_point: 1,
      min_points_redeem: 500,
      max_points_pct_order: 50,
    },
    coupons: [
      {
        code: 'PRIMEIRA10',
        type: 'percentual',
        value: 10,
        min_order: 0,
        ends_at: null,
        description: '10% no primeiro pedido do Food',
        restaurant: null,
      },
    ],
  };
}

const prize = {
  id: 'p1',
  category: 'comida',
  name: 'Brasa Clássico',
  partner_name: 'Brasa Burger',
  description: 'Pão brioche, blend de 160 g e cheddar.',
  photo_path: null,
  points_cost: 1200,
  conditions: ['Válido para 1 unidade, sem adicionais.'],
  validity_days: 30,
  stock: null,
  restaurant: { name: 'Brasa Burger' },
};

const bag = {
  restaurant: {
    id: 'r1',
    slug: 'brasa-burger',
    name: 'Brasa Burger',
    logo_path: null,
    prep_time_min: 25,
  },
  lines: [
    {
      key: 'i1||',
      item_id: 'i1',
      name: 'Brasa Clássico',
      photo_path: null,
      unit_price: 32.9,
      qty: 2,
      option_ids: [],
      options_label: 'Ao ponto',
      notes: null,
    },
  ],
  notes: '',
  coupon: '',
  dropoff: {
    label: 'Casa',
    street: 'Rua das Flores',
    number: '120',
    district: 'Jardim',
    lat: -20.01,
    lng: -44.43,
    address_id: 'a1',
  },
  payment: 'pix',
};

/** Cotação simulada com as mesmas regras do servidor: prêmio, entrega do nível e pontos até 50%. */
function quote(body: Record<string, unknown> | null, balance: number) {
  const sub = 65.8;
  const fee = 13.48;
  const gift = body?.p_coupon === 'INDICACAO10';
  const disc = body?.p_redemption ? 32.9 : gift ? 10 : 0;
  const ship = body?.p_tier_delivery === false ? 0 : fee;
  const max = Math.min(balance, Math.floor(Math.min(sub * 0.5, sub + fee - ship - disc) * 100));
  const used = body?.p_points ? max : 0;
  return {
    lines: [],
    subtotal: sub,
    delivery_fee: fee,
    delivery_discount: ship,
    discount_coupon: disc,
    discount_points: used / 100,
    total: Math.round((sub + fee - ship - disc - used / 100) * 100) / 100,
    coupon: gift ? { id: 'cp1', code: 'INDICACAO10', discount: 10, delivery_discount: 0 } : null,
    redemption: body?.p_redemption
      ? { id: body.p_redemption, name: 'Brasa Clássico', type: 'item' }
      : null,
    min_order: 20,
    below_min: false,
    open_now: true,
    distance_km: 1.2,
    out_of_area: false,
    eta_min: 35,
    rewards: {
      balance,
      tier: 'Prata',
      multiplier: 1.25,
      earn: 82,
      max_points: max,
      min_points: 500,
      cents_per_point: 1,
      points_used: used,
      points_error: null,
      tier_delivery: {
        tier: 'Prata',
        quota: 1,
        used: 0,
        min_order: null,
        eligible: true,
        applied: ship > 0,
      },
    },
  };
}

async function setup(
  context: BrowserContext,
  opts: { logged?: boolean; storage?: Record<string, string> } = {},
) {
  let balance = 2480;
  const reds: Record<string, unknown>[] = [];
  let missions = [
    {
      id: 'm1',
      title: 'Primeiro pedido',
      description: 'Faça seu primeiro pedido',
      icon: 'Flag',
      goal: 1,
      metric: 'primeiro_pedido',
      reward_points: 200,
      period: 'unica',
      progress: 1,
      completed_at: 'x',
      claimed_at: 'x',
    },
    {
      id: 'm3',
      title: 'Explorador',
      description: 'Peça em 3 restaurantes',
      icon: 'Store',
      goal: 3,
      metric: 'restaurantes_distintos',
      reward_points: 250,
      period: 'mensal',
      progress: 3,
      completed_at: 'x',
      claimed_at: null,
    },
  ];
  const calls = await mockSupabase(
    context,
    { logged: opts.logged, storage: { 'mf.food.sacola': JSON.stringify(bag), ...opts.storage } },
    (path, body, url) => {
      if (path === 'profiles') return profile;
      if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
      if (path === 'rpc/my_rewards') {
        const r = rewards(balance);
        return {
          ...r,
          coupons: [
            ...r.coupons,
            {
              code: 'INDICACAO10',
              type: 'valor',
              value: 10,
              min_order: 20,
              ends_at: null,
              description: null,
              restaurant: null,
            },
          ],
        };
      }
      if (path === 'reward_prizes') return url.searchParams.get('id') ? [prize] : [prize];
      if (path === 'rpc/rewards_redeem') {
        balance -= 1200;
        reds.unshift({
          id: 'd1',
          code: 'MF-RW-YAZD',
          points: 1200,
          created_at: isoIn(0),
          expires_at: isoIn(60 * 24 * 30),
          status: 'ativo',
          used_at: null,
          prize_id: 'p1',
          name: 'Brasa Clássico',
          category: 'comida',
          photo_path: null,
          partner: 'Brasa Burger',
          restaurant_slug: 'brasa-burger',
          benefit: { type: 'item' },
        });
        return { id: 'd1', code: 'MF-RW-YAZD', name: 'Brasa Clássico', balance };
      }
      if (path === 'rpc/my_redemptions') return reds;
      if (path === 'rpc/food_quote') return quote(body, balance);
      if (path === 'restaurants') return { slug: 'brasa-burger' };
      if (path === 'rpc/my_missions') return missions;
      if (path === 'rpc/my_customer_referral')
        return {
          code: 'JULIANA-4K8',
          points: 500,
          coupon_value: 10,
          invites: 1,
          ordered: 0,
          earned: 0,
          referrals: [
            { name: 'Marcos', status: 'cadastrado', created_at: isoIn(-600), rewarded_at: null },
          ],
        };
      if (path === 'reward_tiers')
        return [
          {
            id: 't0',
            name: 'Bronze',
            min_points_12m: 0,
            multiplier: 1,
            benefits: ['1 ponto a cada R$ 1|Em todo pedido do Food'],
          },
          {
            id: 't1',
            name: 'Prata',
            min_points_12m: 1000,
            multiplier: 1.25,
            benefits: [
              '1,25 ponto a cada R$ 1|25% a mais em todo pedido',
              '1 entrega grátis por mês|Aplicada sozinha no checkout',
            ],
          },
          {
            id: 't2',
            name: 'Ouro',
            min_points_12m: 3000,
            multiplier: 1.5,
            benefits: [
              '1,5 ponto a cada R$ 1|50% a mais em todo pedido',
              '2 entregas grátis por mês|Aplicadas sozinhas no checkout',
            ],
          },
          {
            id: 't3',
            name: 'Black',
            min_points_12m: 8000,
            multiplier: 2,
            benefits: ['2 pontos a cada R$ 1|O dobro em todo pedido'],
          },
        ];
      if (path === 'rpc/rewards_claim_mission') {
        missions = missions.map((m) => (m.id === body?.p_mission ? { ...m, claimed_at: 'x' } : m));
        return { points: 250, balance };
      }
      if (path === 'rpc/customer_referral_preview') return { name: 'Juliana', coupon_value: 10 };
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
          {
            id: 'a2',
            label: 'Trabalho',
            street: 'Av. Brasil',
            number: '85',
            district: 'Centro',
            lat: -19.96,
            lng: -44.35,
          },
        ];
      return undefined;
    },
  );
  return calls;
}

test('Rewards: só no Perfil (fora da Início), Central, resgate com código e uso no checkout com pontos', async ({
  context,
  page,
}) => {
  const calls = await setup(context);
  await page.goto('/');
  await expect(page.getByTestId('inicio-boas-vindas')).toContainText('Juliana!');
  await expect(page.getByRole('radio', { name: 'Enviar' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Buscar pra mim' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Chamar motoboy' })).toBeVisible();
  // Sem rastrear código nem pílula da cidade; Agendar foi para Mais serviços.
  await expect(page.getByLabel('Rastrear código')).toHaveCount(0);
  await expect(page.getByText('Rua das Flores, 120').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Comida', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Casa', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agendar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retirar compra' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Por turno', exact: true })).toBeVisible();
  await expect(page.getByText('Juatuba', { exact: true })).toHaveCount(0);
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/cliente-inicio.png' });
  // Os pontos ficam só no Perfil (saíram da Início).
  await expect(page.getByRole('button', { name: /MotoFreela Rewards/ })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Perfil' }).click();
  await page.getByRole('button', { name: 'Ver benefícios' }).click();
  await expect(page).toHaveURL(/\/rewards$/);
  await expect(page.getByText('Nível Prata').last()).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/rewards-27a.png', fullPage: true });

  await page.getByRole('button', { name: 'Catálogo' }).click();
  await page.getByRole('button', { name: /Brasa Clássico, 1\.200 pontos/ }).click();
  await page.getByRole('button', { name: 'Resgatar por 1.200 pts' }).click();
  await page.getByRole('button', { name: 'Confirmar resgate' }).last().click();
  await expect(page.getByText('MF-RW-YAZD')).toBeVisible();
  await page.getByRole('button', { name: 'Ver em Meus benefícios' }).click();
  await page.getByRole('button', { name: 'Usar Brasa Clássico' }).click();

  await page.goto('/food/sacola');
  await page.waitForTimeout(3200);
  await page.screenshot({ path: 'test-results/visual/food-sacola.png' });
  await page.goto('/food/finalizar');
  await expect(page.getByText('Entrega grátis', { exact: true })).toBeVisible();
  await expect(page.getByText(/Você vai ganhar/)).toBeVisible();
  await page.waitForTimeout(3200);
  await page.screenshot({ path: 'test-results/visual/food-finalizar.png' });
  await page.getByRole('switch', { name: /Usar/ }).click();
  await expect
    .poll(() => calls.filter((c) => c.path === 'rpc/food_quote').at(-1)?.body)
    .toMatchObject({
      p_redemption: 'd1',
      p_points: 1_000_000,
      p_tier_delivery: true,
    });
  // 65,80 + 13,48 − 13,48 (nível) − 32,90 (prêmio) − 12,80 (1.280 pts) = 20,10
  await expect(page.getByRole('button', { name: /Pagar com Pix/ })).toContainText('20,10');
});

test('Missões: receber uma missão concluída', async ({ context, page }) => {
  const calls = await setup(context);
  await page.goto('/rewards/missoes');
  await expect(page.getByText('2/2', { exact: true })).toBeVisible();
  await expect(page.getByText('250 pts ainda disponíveis')).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/rewards-27b.png', fullPage: true });
  await page.getByRole('button', { name: 'Receber: Explorador' }).click();
  await expect(page.getByText('+250 pts', { exact: true })).toBeVisible();
  await expect(page.getByText('0 pts ainda disponíveis')).toBeVisible();
  await expect(page.getByText('Recebido')).toHaveCount(2);
  expect(calls.find((c) => c.path === 'rpc/rewards_claim_mission')?.body).toEqual({
    p_mission: 'm3',
  });
});

test('Convite /r/{código}: abre sem login e guarda o código', async ({ context, page }) => {
  await setup(context, { logged: false });
  await page.goto('/r/JULIANA-4K8');
  await expect(page.getByText('Juliana te deu R$ 10,00 no primeiro pedido.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Criar conta e ganhar' })).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem('mf.rewards.ref'));
  expect(JSON.parse(saved ?? '{}').code).toBe('JULIANA-4K8');
});

test('Indicação: presente aparece depois do cadastro e o desconto entra sozinho no checkout', async ({
  context,
  page,
}) => {
  const calls = await setup(context, {
    storage: {
      'mf.rewards.presente': JSON.stringify({ code: 'INDICACAO10', referrer: 'Juliana' }),
    },
  });
  await page.goto('/');
  await expect(page.getByText('Juliana te deu R$ 10,00')).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/cliente-presente.png' });
  await page.getByRole('button', { name: 'Resgatar e pedir' }).click();
  await page.goto('/food/finalizar');
  await expect(page.getByText('Indicação de Juliana')).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({
    path: 'test-results/visual/cliente-presente-checkout.png',
    fullPage: true,
  });
  await expect
    .poll(() => calls.filter((c) => c.path === 'rpc/food_quote').at(-1)?.body?.p_coupon)
    .toBe('INDICACAO10');
});

test('Voltar sem histórico (aberto por link ou depois de recarregar) leva para a tela de origem', async ({
  context,
  page,
}) => {
  await setup(context);
  await page.goto('/rewards/extrato');
  await expect(page.getByText('Extrato de pontos')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(/\/rewards$/);
  await expect(page.getByText(/^Nível /)).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(/localhost:\d+\/$/);
});

test('Perfil do cliente: abas Geral e Conta', async ({ context, page }) => {
  await setup(context);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Perfil' }).click();
  await expect(page.getByRole('radio', { name: 'Geral' })).toBeVisible();
  await expect(page.getByText('Nível Prata')).toBeVisible();
  await expect(page.getByText('Meus cupons e prêmios')).toBeVisible();
  // "Indique e ganhe" saiu da lista: o botão Indicar da carteira já leva para lá.
  await expect(page.getByText('Indique e ganhe')).toHaveCount(0);
  // Cartão do Rewards: próximo prêmio, barra com meta e atalhos.
  await expect(page.getByTestId('vale-premio').getByText('Pizza grande Calabresa')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resgatar', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Extrato', exact: true })).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/cliente-perfil-geral.png', fullPage: true });
  await page.getByRole('button', { name: 'Extrato', exact: true }).click();
  await expect(page).toHaveURL(/\/rewards\/extrato$/);
  await page.goBack();
  await page.getByRole('radio', { name: 'Conta' }).click();
  await expect(page.getByText('Sons e vibração')).toBeVisible();
  await expect(page.getByText('Excluir conta')).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/cliente-perfil-conta.png', fullPage: true });
});

test('Rewards v2: Níveis e Meus benefícios', async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await setup(context);
  await page.goto('/rewards/niveis');
  await expect(page.getByText('Você é Prata')).toBeVisible();
  await expect(page.getByText('Benefícios Ouro')).toBeVisible();
  await expect(page.getByText('Próximo nível')).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/rewards-27c.png', fullPage: true });
  await page.goto('/rewards/beneficios');
  await expect(page.getByText('No Ouro você ganharia', { exact: false })).toBeVisible();
  await expect(page.getByText('PRIMEIRA10').first()).toBeVisible();
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/visual/rewards-27d.png', fullPage: true });
  await page.getByRole('button', { name: 'Copiar código PRIMEIRA10' }).click();
  await expect(page.getByText('Código copiado')).toBeVisible();
});

test('Checkout: toque duplo no botão de pagar envia o pedido só uma vez', async ({
  context,
  page,
}) => {
  const calls = await setup(context);
  await page.goto('/food/finalizar');
  const pay = page.getByRole('button', { name: /Pagar com Pix/ });
  await expect(pay).toBeEnabled();
  await pay.dblclick();
  await page.waitForTimeout(1500);
  const n = calls.filter((c) => c.path === 'rpc/food_order_create').length;
  console.log(`checkout: toque duplo gerou ${n} chamada(s) de food_order_create`);
  expect(n).toBe(1);
  // A tentativa leva uma chave: se a rede reenviar, o banco devolve o mesmo pedido.
  expect(calls.find((c) => c.path === 'rpc/food_order_create')?.body?.p_idem).toEqual(
    expect.any(String),
  );
});

test('Abas Food e Atividade no visual novo (claro)', async ({ context, page }) => {
  await setup(context);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Food' }).click();
  await expect(page.getByRole('button', { name: 'Trocar endereço de entrega' })).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/visual/cliente-food.png' });
  await page.getByRole('tab', { name: 'Atividade' }).click();
  await expect(
    page.getByRole('radio', { name: 'Todas' }).or(page.getByText('Todas')),
  ).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/visual/cliente-atividade.png' });
});

/** Caixas de dois elementos não se cruzam. */
const semSobrepor = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) =>
  a.x + a.width <= b.x + 0.5 ||
  b.x + b.width <= a.x + 0.5 ||
  a.y + a.height <= b.y + 0.5 ||
  b.y + b.height <= a.y + 0.5;

for (const width of [390, 320]) {
  test(`Indique e ganhe (${width}px): ilustração sem sobrepor, Copiar e WhatsApp funcionam`, async ({
    context,
    page,
  }) => {
    await setup(context);
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    // O WhatsApp abre em outra janela: guarda o endereço em vez de abrir.
    await context.addInitScript(() => {
      (window as unknown as { __abriu: string[] }).__abriu = [];
      window.open = ((url: string) => {
        (window as unknown as { __abriu: string[] }).__abriu.push(String(url));
        return null;
      }) as typeof window.open;
    });
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/rewards/indique');
    const titulo = page.getByText('Ganhe 500 pts por amigo.');
    await expect(titulo).toBeVisible();
    const arte = page.getByTestId('indique-dupla');
    await expect(arte).toBeVisible();
    await page.waitForTimeout(2600);
    const explicacao = page.getByText(/Seu amigo ganha/);
    const link = page.getByRole('button', { name: 'Copiar link de indicação' });
    const [bArte, bTexto, bTitulo, bLink] = await Promise.all([
      arte.boundingBox(),
      explicacao.boundingBox(),
      titulo.boundingBox(),
      link.boundingBox(),
    ]);
    expect(semSobrepor(bArte!, bTexto!)).toBe(true);
    // Lado a lado e centralizados: a arte à direita da explicação, os centros na mesma altura.
    expect(bArte!.x).toBeGreaterThanOrEqual(bTexto!.x + bTexto!.width);
    expect(Math.abs(bArte!.y + bArte!.height / 2 - (bTexto!.y + bTexto!.height / 2))).toBeLessThan(
      4,
    );
    expect(semSobrepor(bArte!, bTitulo!)).toBe(true);
    expect(semSobrepor(bArte!, bLink!)).toBe(true);
    expect(bArte!.x + bArte!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.screenshot({ path: `test-results/visual/indique-${width}.png` });

    await link.click();
    await expect(link).toContainText('Copiado');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('/r/JULIANA-4K8');
    await page.getByRole('button', { name: 'Compartilhar por WhatsApp' }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __abriu: string[] }).__abriu))
      .toEqual([expect.stringMatching(/^https:\/\/wa\.me\/\?text=.*juliana-4k8/i)]);
  });

  test(`Missões (${width}px): ilustração não cobre o texto do resumo`, async ({
    context,
    page,
  }) => {
    await setup(context);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/rewards/missoes');
    const titulo = page.getByText('250 pts ainda disponíveis');
    await expect(titulo).toBeVisible();
    await page.waitForTimeout(2600);
    const arte = page.getByTestId('resumo-arte');
    await expect(arte).toBeVisible();
    const [bArte, bTitulo, bLinha] = await Promise.all([
      arte.boundingBox(),
      titulo.boundingBox(),
      page.getByText(/^Renova em/).boundingBox(),
    ]);
    expect(semSobrepor(bArte!, bTitulo!)).toBe(true);
    expect(semSobrepor(bArte!, bLinha!)).toBe(true);
    // Lado a lado: a arte à direita do título, na mesma faixa vertical do resumo.
    expect(bArte!.x).toBeGreaterThanOrEqual(bTitulo!.x + bTitulo!.width);
    expect(bArte!.y).toBeLessThan(bTitulo!.y + bTitulo!.height);
    expect(bArte!.x + bArte!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.screenshot({ path: `test-results/visual/missoes-${width}.png` });
  });
}

const banner = (o: Record<string, unknown>) => ({
  body: null,
  action_value: null,
  image: null,
  bg: 'cinza',
  city_id: null,
  ...o,
});
const HOME_BANNERS = [
  banner({
    id: 'e1',
    section: 'envios',
    title: 'Precisa mandar algo agora?',
    body: 'Um motoboy coleta em minutos e leva pela cidade.',
    cta: 'Enviar agora',
    action: 'enviar',
  }),
  banner({
    id: 'e2',
    section: 'envios',
    title: 'Esqueceu algo? A gente busca.',
    body: 'Chave ou encomenda: o motoboy busca e traz pra você.',
    cta: 'Pedir retirada',
    action: 'retirar',
    bg: 'pessego',
  }),
  banner({
    id: 'f1',
    section: 'food',
    title: 'Aquele açaí no fim da tarde',
    body: 'Açaí e sorvete gelado chegando rapidinho.',
    cta: 'Pedir açaí',
    action: 'food',
    action_value: 'Açaí',
    bg: 'lavanda',
  }),
  banner({
    id: 'f2',
    section: 'food',
    title: 'Pediu no Food, ganhou pontos',
    body: 'Cada pedido vira pontos para trocar por desconto.',
    cta: 'Ver meus pontos',
    action: 'rewards',
    bg: 'areia',
  }),
  // Banner de outra cidade não aparece.
  banner({
    id: 'x1',
    section: 'food',
    title: 'Só em outra cidade',
    cta: 'Ver',
    action: 'food',
    city_id: 'outra',
  }),
];

for (const width of [390, 320]) {
  test(`Início (${width}px): carrosséis de banners no lugar de Entregas recentes`, async ({
    context,
    page,
  }) => {
    await setup(context);
    await context.route('**/rest/v1/home_banners*', (r) => r.fulfill({ json: HOME_BANNERS }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const envios = page.getByTestId('banners-envios');
    const food = page.getByTestId('banners-food');
    await expect(envios.getByText('Precisa mandar algo agora?')).toBeVisible();
    await expect(page.getByText('Entregas recentes')).toHaveCount(0);
    await expect(food.getByText('Só em outra cidade')).toHaveCount(0);
    await page.waitForTimeout(2600);

    // Texto e ilustração lado a lado, sem sobrepor e sem rolagem lateral da página.
    const card = envios.getByRole('button', { name: /Precisa mandar algo agora/ });
    const [bCard, bTitle, bImg] = await Promise.all([
      card.boundingBox(),
      card.getByText('Precisa mandar algo agora?').boundingBox(),
      card.locator('img').boundingBox(),
    ]);
    expect(bImg!.x).toBeGreaterThanOrEqual(bTitle!.x + bTitle!.width);
    expect(bImg!.x + bImg!.width).toBeLessThanOrEqual(bCard!.x + bCard!.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await food.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `test-results/visual/inicio-banners-${width}.png`,
      fullPage: true,
    });

    // O banner do Food abre a aba Food já na categoria do banner.
    await food.getByRole('button', { name: /Aquele açaí/ }).click();
    await expect(page).toHaveURL(/\/food\?cat=A%C3%A7a%C3%AD|\/food\?cat=Açaí/);
    // Sem loja de açaí no teste: o Food mostra o aviso da categoria escolhida.
    await expect(page.getByText('Ainda não temos açaí por aqui')).toBeVisible();
  });
}

test('Banner de retirada abre a escolha do endereço de coleta', async ({ context, page }) => {
  await setup(context);
  await context.route('**/rest/v1/home_banners*', (r) => r.fulfill({ json: HOME_BANNERS }));
  await page.goto('/');
  await page
    .getByTestId('banners-envios')
    .getByRole('button', { name: /Esqueceu algo/ })
    .click();
  await expect(page).toHaveURL(/\/pedido\/endereco\?alvo=pickup/);
});

for (const width of [390, 320]) {
  for (const comPremio of [true, false]) {
    test(`Perfil (${width}px): carteira de pontos ${comPremio ? 'com' : 'sem'} prêmio disponível`, async ({
      context,
      page,
    }) => {
      await setup(context);
      // Sem prêmio: o saldo não cobre nem o prêmio mais barato (400 pts).
      const saldo = comPremio ? 2480 : 300;
      if (!comPremio)
        await context.route('**/rest/v1/rpc/my_rewards*', (r) =>
          r.fulfill({ json: rewards(saldo) }),
        );
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await page.getByRole('tab', { name: 'Perfil' }).click();
      const carteira = page.getByTestId('carteira-pontos');
      await expect(carteira.getByText('Meus pontos')).toBeVisible();
      await expect(carteira.getByText(comPremio ? '2.480' : '300', { exact: true })).toBeVisible();
      const vale = page.getByTestId('vale-premio');
      await expect(vale.getByText('Pizza grande Calabresa')).toBeVisible();
      await expect(vale.getByText('Meta: 2.600 pts')).toBeVisible();
      await expect(vale).toContainText(comPremio ? 'Faltam 120 pontos' : 'Faltam 2.300 pontos');
      await page.waitForTimeout(2600);

      // Saldo e personagem lado a lado, sem sobrepor; vale dentro do card; sem rolagem lateral.
      const [bCard, bSaldo, bArte, bVale] = await Promise.all([
        carteira.boundingBox(),
        carteira.getByText('pontos', { exact: true }).boundingBox(),
        page.getByTestId('carteira-personagem').boundingBox(),
        vale.boundingBox(),
      ]);
      expect(bArte!.x).toBeGreaterThanOrEqual(bSaldo!.x + bSaldo!.width);
      expect(bArte!.y + bArte!.height).toBeLessThanOrEqual(bVale!.y + 1);
      expect(bVale!.x + bVale!.width).toBeLessThanOrEqual(bCard!.x + bCard!.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );

      // Destaque: Resgatar quando há prêmio disponível; Indicar quando não há.
      await expect(page.getByTestId('acao-destaque')).toHaveCount(1);
      await expect(page.getByTestId('acao-destaque')).toHaveAttribute(
        'aria-label',
        comPremio ? 'Resgatar' : 'Indicar',
      );
      await carteira.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: `test-results/visual/perfil-carteira-${comPremio ? 'com' : 'sem'}-${width}.png`,
      });

      // Os quatro atalhos.
      for (const [nome, url] of [
        ['Ver benefícios', /\/rewards$/],
        ['Resgatar', /\/rewards\/catalogo$/],
        ['Extrato', /\/rewards\/extrato$/],
        ['Indicar', /\/rewards\/indique$/],
      ] as const) {
        await page.getByRole('button', { name: nome, exact: true }).click();
        await expect(page).toHaveURL(url);
        await page.goBack();
        await expect(carteira).toBeVisible();
      }
    });
  }
}

for (const width of [390, 320]) {
  test(`Enviar objeto (${width}px): tamanhos em três cards com as caixas`, async ({
    context,
    page,
  }) => {
    await setup(context);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/pedido/novo');
    const cards = ['Pequeno', 'Médio', 'Grande'].map((n) =>
      page.getByRole('radio', { name: new RegExp(`^${n},`) }),
    );
    for (const c of cards) {
      await expect(c).toBeVisible();
      await expect(c.locator('img')).toBeVisible();
    }
    // Lado a lado, na mesma linha, sem rolagem lateral.
    const boxes = await Promise.all(cards.map((c) => c.boundingBox()));
    expect(Math.abs(boxes[0]!.y - boxes[2]!.y)).toBeLessThan(2);
    expect(boxes[2]!.x + boxes[2]!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    // Nada cortado dentro do card.
    for (const c of cards) {
      for (const t of await c.locator('div[dir="auto"]').all()) {
        expect(await t.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
    }
    await cards[2]!.click();
    await expect(page.getByTestId('tamanho-selecionado')).toHaveAccessibleName(/^Grande,/);
    await expect(page.getByText('Grande', { exact: true })).toBeVisible();
    await page.waitForTimeout(400);
    await page.getByText('Tamanho', { exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/visual/enviar-tamanhos-${width}.png` });
  });
}

test('Início: Agendar abre a tela de agendamento com dia e horário', async ({ context, page }) => {
  await setup(context);
  await page.goto('/');
  await page.getByRole('button', { name: 'Agendar' }).click();
  await expect(page).toHaveURL(/\/pedido\/novo/);
  await expect(page.getByText('Agendar entrega')).toBeVisible();
  await expect(page.getByText('Quando?')).toBeVisible();
  await expect(page.getByText(/Começamos a buscar o motoboy 10 minutos antes/)).toBeVisible();
  await page.getByRole('button', { name: '15h' }).click();
  await expect(page.getByText(/, 15h\.$/)).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/inicio-agendar.png' });
  // Fora do Agendar, o pedido é "Enviar objeto", sem os horários.
  await page.goto('/pedido/novo');
  await expect(page.getByText('Enviar objeto')).toBeVisible();
  await expect(page.getByText('Quando?')).toHaveCount(0);
});

test('Início: Buscar pra mim inverte os endereços, volta à Início e Chamar motoboy abre o resumo', async ({
  context,
  page,
}) => {
  await setup(context);
  await context.route('**/rest/v1/rpc/search_places*', (r) =>
    r.fulfill({
      json: [
        {
          source: 'cidade',
          address_id: null,
          label: null,
          street: 'Rua do Comércio',
          number: null,
          district: 'Centro',
          lat: -19.95,
          lng: -44.34,
        },
      ],
    }),
  );
  await page.goto('/');
  // Buscar pra mim: a entrega é aqui (sem localização, o endereço Casa); a retirada é digitada.
  await page.getByRole('radio', { name: 'Buscar pra mim' }).click();
  const card = page.getByTestId('inicio-enderecos');
  await expect(card).toContainText('Onde vamos buscar?');
  await expect(card).toContainText('Rua das Flores, 120');
  await page.getByRole('button', { name: /^Retirada/ }).click();
  await expect(page).toHaveURL(/\/pedido\/endereco/);
  await expect(page.getByText('Onde retirar?')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(/\/$/);

  // Escolhido o endereço, volta para a Início com ele preenchido.
  await page.getByRole('button', { name: /^Retirada/ }).click();
  await page.getByText('Rua do Comércio').click();
  await page.getByLabel('Número').fill('50');
  await page.getByRole('button', { name: 'Usar este endereço' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(card).toContainText('Rua do Comércio, 50');

  // Chamar motoboy abre o resumo para conferir e procurar.
  await page.getByRole('button', { name: 'Chamar motoboy' }).click();
  await expect(page).toHaveURL(/\/pedido\/revisar/);
  await expect(page.getByText('Rua do Comércio, 50').last()).toBeVisible();
  await expect(page.getByText('Rua das Flores, 120').last()).toBeVisible();
  await expect(page.getByRole('button', { name: /Procurar motoboy/ })).toBeVisible();
  // Buscar pra mim: "Eu vou receber" já vem ligado.
  const recibo = page.getByTestId('resumo-recibo').last();
  await expect(recibo).toContainText('Juliana Silva');
  await expect(recibo).toContainText('Pix · após o aceite');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/visual/resumo-recibo.png' });
  // Quem recebe abre a folha com o nome preenchido.
  await recibo.getByRole('button', { name: 'Quem recebe' }).click();
  await expect(page.getByLabel('Nome do destinatário').last()).toHaveValue('Juliana Silva');
  await page.getByRole('button', { name: 'Pronto' }).last().click();
  // Quando: trocar para Agendar muda o botão.
  await recibo.getByRole('button', { name: /^Quando/ }).click();
  await page.getByRole('radio', { name: 'Agendar' }).last().click();
  await page.getByRole('button', { name: 'Pronto' }).last().click();
  await expect(page.getByRole('button', { name: /Agendar entrega/ })).toBeVisible();
  // Alterar leva ao tipo e tamanho, com os mesmos endereços.
  await page.getByRole('button', { name: 'Alterar pedido' }).click();
  await expect(page).toHaveURL(/\/pedido\/novo/);
  await expect(page.getByText('Rua do Comércio, 50').last()).toBeVisible();
});

test('Início: Casa (Mais serviços) e Trabalho (Ver todos) salvam o endereço e voltam', async ({
  context,
  page,
}) => {
  const calls = await setup(context);
  await context.route('**/rest/v1/addresses*', (r) =>
    r.request().method() === 'GET' ? r.fulfill({ json: [] }) : r.fallback(),
  );
  await context.route('**/rest/v1/rpc/search_places*', (r) =>
    r.fulfill({
      json: [
        {
          source: 'cidade',
          address_id: null,
          label: null,
          street: 'Av. Brasil',
          number: null,
          district: 'Centro',
          lat: -19.96,
          lng: -44.35,
        },
      ],
    }),
  );
  await page.goto('/');
  // Casa fica em Mais serviços; Trabalho, em Ver todos.
  await page.getByRole('button', { name: 'Casa', exact: true }).click();
  await expect(page).toHaveURL(/\/pedido\/endereco/);
  await expect(page.getByText('Novo endereço')).toBeVisible();
  await page.getByRole('button', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('button', { name: 'Ver todos' }).click();
  await page.getByRole('button', { name: 'Trabalho', exact: true }).click();
  await page.getByText('Av. Brasil').click();
  await page.getByLabel('Número').fill('85');
  await expect(page.getByLabel('Nome (ex.: Casa, Trabalho)')).toHaveValue('Trabalho');
  await page.getByRole('button', { name: 'Salvar endereço' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect
    .poll(() => calls.find((c) => c.path === 'addresses' && c.body)?.body)
    .toMatchObject({ label: 'Trabalho', street: 'Av. Brasil', number: '85' });
});

for (const width of [390, 320]) {
  test(`Barra inferior (${width}px): fixa no rodapé, pílula na aba ativa`, async ({
    context,
    page,
  }) => {
    await setup(context);
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const bar = page.getByRole('tablist');
    await expect(bar).toBeVisible();
    const box = (await bar.boundingBox())!;
    // Encostada no rodapé, de ponta a ponta.
    expect(Math.round(box.x)).toBe(0);
    expect(Math.round(box.width)).toBe(width);
    expect(Math.round(box.y + box.height)).toBe(844);
    // Degradê logo acima da barra: não bloqueia toques e não cobre a barra.
    const fade = (await page.getByTestId('barra-degrade').boundingBox())!;
    expect(Math.round(fade.y + fade.height)).toBe(Math.round(box.y));
    expect(
      await page.getByTestId('barra-degrade').evaluate((el) => getComputedStyle(el).pointerEvents),
    ).toBe('none');
    const names = ['Início', 'Food', 'Atividade', 'Mensagens', 'Perfil'];
    for (const n of names) {
      const tab = bar.getByRole('tab', { name: n, exact: true });
      await tab.click();
      await expect(page.getByTestId('aba-ativa')).toHaveAccessibleName(n);
      // Só a aba ativa tem pílula (as outras não desenham nada atrás do ícone).
      await expect(page.getByTestId('pilula-aba')).toHaveCount(1);
      // Nome inteiro, sem reticências.
      const label = tab.getByText(n, { exact: true });
      const fits = await label.evaluate((el) => {
        const r = document.createRange();
        r.selectNodeContents(el);
        return r.getBoundingClientRect().width <= el.getBoundingClientRect().width + 1;
      });
      expect(fits).toBe(true);
      await page.waitForTimeout(350);
      if (n === 'Início' || n === 'Perfil')
        await page.screenshot({
          path: `test-results/visual/barra-${n.toLowerCase()}-${width}.png`,
          clip: { x: 0, y: 844 - 160, width, height: 160 },
        });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}

for (const [width, name] of [
  [390, 'Juliana Silva'],
  [320, 'Maximiliana Albuquerque'],
] as const) {
  test(`Início (${width}): banner de saudação compacto com a arte à direita`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockSupabase(context, {}, (path) => {
      if (path === 'profiles') return { ...profile, full_name: name };
      return undefined;
    });
    await page.goto('/');
    const banner = page.getByTestId('inicio-boas-vindas');
    const first = name.split(' ')[0]!;
    await expect(banner).toContainText(`${first}!`);
    await expect(banner).not.toContainText('O que vamos levar?');
    const box = (await banner.boundingBox())!;
    expect(Math.round(box.width)).toBe(width - 40);
    if (width === 390) expect(Math.round(box.height)).toBe(94);
    // A arte é decorativa (sem foco nem toque) e não encosta no texto.
    const title = banner.getByRole('heading');
    const t = (await title.boundingBox())!;
    const img = banner.locator('img');
    const i = (await img.boundingBox())!;
    expect(t.x + t.width).toBeLessThanOrEqual(i.x);
    expect(t.height).toBeLessThanOrEqual(62);
    if (width === 390) {
      expect(i.width / box.width).toBeGreaterThan(0.34);
      expect(i.width / box.width).toBeLessThan(0.4);
    }
    await expect(banner.locator('[tabindex="0"]')).toHaveCount(0);
    // O seletor Enviar | Buscar fica ~19 px abaixo.
    const sw = (await page.getByRole('radiogroup').first().boundingBox())!;
    expect(Math.round(sw.y - (box.y + box.height))).toBeGreaterThanOrEqual(18);
    expect(Math.round(sw.y - (box.y + box.height))).toBeLessThanOrEqual(20);
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/inicio-saudacao-${width}.png` });
  });
}

for (const width of [390, 360]) {
  test(`Início (${width}): boas-vindas, endereços com minha localização e entrega em andamento`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    // Cliente permitiu a localização.
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: -19.95, longitude: -44.39 });
    const CID = '7a1c1d6e-0000-4000-a000-00000000c0c1';
    await mockSupabase(context, {}, (path, _body, url) => {
      if (path === 'profiles') {
        if ((url.searchParams.get('id') ?? '').includes(CID))
          return { full_name: 'Rafael Souza', phone: null, avatar_url: null };
        return profile;
      }
      if (path === 'couriers')
        return { rating_avg: 4.9, deliveries_count: 812, last_lat: null, last_lng: null };
      if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
      if (path === 'orders')
        return [
          {
            id: 'o1',
            code: 'MF-4821',
            status: 'em_transito',
            courier_id: CID,
            duration_min: 12,
            created_at: isoIn(-10),
            pickup: { street: 'Rua das Flores', number: '10', district: 'Centro', lat: 0, lng: 0 },
            dropoff: {
              street: 'Avenida Brasil',
              number: '1200',
              district: 'Jardim Europa',
              lat: 0,
              lng: 0,
            },
          },
        ];
      return undefined;
    });
    await page.goto('/');
    // Card de boas-vindas com a saudação e o primeiro nome.
    await expect(page.getByTestId('inicio-boas-vindas')).toContainText('Juliana!');
    await expect(page.getByTestId('inicio-boas-vindas')).not.toContainText('O que vamos levar?');
    // Com a localização liberada, a retirada já vem preenchida.
    await expect(page.getByTestId('inicio-enderecos')).toContainText('Minha localização atual');
    await expect(page.getByTestId('inicio-enderecos')).toContainText('Para onde vai?');
    const card = page.getByTestId('inicio-em-andamento');
    await expect(card).toContainText('Rafael está levando');
    await expect(card).toContainText('A caminho da entrega · ~12 min');
    await expect(card).toContainText('#MF-4821 · Avenida Brasil, 1200 — Jardim Europa');
    // O card fica logo abaixo do botão Chamar motoboy.
    const cardY = (await card.boundingBox())?.y ?? 0;
    const callY =
      (await page.getByRole('button', { name: 'Chamar motoboy' }).boundingBox())?.y ?? 0;
    expect(cardY).toBeGreaterThan(callY);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(width);
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/inicio-andamento-${width}.png` });
    await card.click();
    await expect(page).toHaveURL(/\/pedido\/o1/);
  });
}
