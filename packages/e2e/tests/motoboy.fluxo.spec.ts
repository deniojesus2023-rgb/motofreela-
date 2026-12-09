import { expect, test, type BrowserContext } from '@playwright/test';
import { isoFrom, middayBase, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const BASE = middayBase();
const iso = (m: number) => isoFrom(BASE, m);
const A = (street: string, number: string, district: string, lat: number, lng: number) => ({
  street,
  number,
  district,
  lat,
  lng,
  city: 'Itaúna',
  state: 'MG',
});

const order = (id: string, code: string, status: string, amount: number, accepted: number) => ({
  id,
  code,
  type: 'express',
  status,
  courier_id: UID,
  courier_amount: amount,
  price_total: amount + 4,
  distance_km: 3.2,
  duration_min: 14,
  category: 'documentos',
  size: 'P',
  payment_method: 'pix',
  campaign_bonus: 0,
  notes: null,
  recipient_name: 'Juliana S.',
  recipient_phone: '+5531990002222',
  cancel_reason: null,
  company_id: null,
  accepted_at: iso(accepted),
  pickup: A('R. Coronel Bento', '88', 'Centro', -20.0019, -44.4258),
  dropoff: A('Av. Brasil', '1.420', 'Jardim', -20.012, -44.43),
});

const offerOf = (id: string, orderId: string, amount: number) => ({
  id,
  response: null,
  amount,
  distance_km: 1.2,
  expires_at: iso(0.45),
  created_at: iso(-0.1),
  order_id: orderId,
  order: { ...order(orderId, 'MF-48230', 'buscando', amount, 0), courier_id: null },
  shift_id: null,
  shift: null,
});

const bonus = {
  id: 'b1',
  name: 'Chuva',
  kind: 'bonus_entrega',
  starts_at: iso(-60),
  ends_at: iso(102),
  banner_title: 'Chuva: + R$ 3 por entrega',
  banner_text: null,
  banner_image: null,
  rules: null,
  eligible: true,
  window_end: null,
  deliveries: 0,
  rewards: [],
  bonus_now: 'chuva',
  week_earned: null,
  referrals: null,
  referred_by: null,
  config: { amount: 3, triggers: { rain: true } },
};

function profile(theme: string) {
  return {
    id: UID,
    role: 'motoboy',
    admin_role: null,
    full_name: 'Rafael Faria',
    phone: '+5531990001801',
    city_id: '00000000-0000-4000-c000-000000000001',
    contact_email: null,
    theme,
    deleted_at: null,
    cpf_masked: null,
    couriers: { status: 'aprovado', docs_pending: false, online: true },
  };
}

async function setup(
  context: BrowserContext,
  theme: string,
  opts: { active: ReturnType<typeof order>[]; offers: ReturnType<typeof offerOf>[] },
) {
  const state = { offers: opts.offers, active: opts.active };
  const calls = await mockSupabase(
    context,
    { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
    (path, body, url) => {
      if (path === 'profiles') return profile(theme);
      if (path === 'couriers')
        return [{ last_lat: -20.0019, last_lng: -44.4258, rating_avg: 4.9, rating_count: 12 }];
      if (path === 'cities') return { name: 'Itaúna' };
      if (path === 'rpc/courier_dashboard')
        return { hoje: 120, semana: 0, mes: 0, saldo: 0, entregas_hoje: 6, ofertas_abertas: 1 };
      if (path === 'rpc/courier_campaigns') return [bonus];
      if (path === 'rpc/demand_zones')
        return [
          { lat: -19.997, lng: -44.423, pedidos: 7 },
          { lat: -20.006, lng: -44.431, pedidos: 3 },
        ];
      if (path === 'order_offers') return state.offers;
      if (path === 'rpc/respond_offer') {
        const f = state.offers.find((x) => x.id === body?.p_offer_id);
        state.offers = state.offers.filter((x) => x.id !== body?.p_offer_id);
        if (f && body?.p_accept)
          state.active = [...state.active, { ...f.order, status: 'aceita', courier_id: UID }];
        return { id: body?.p_offer_id };
      }
      if (path === 'orders') {
        const idf = url.searchParams.get('id');
        if (idf) {
          const one = state.active.find((o) => idf.includes(o.id));
          return one ? [one] : [];
        }
        return state.active;
      }
      if (path === 'rpc/order_customers')
        return state.active.map((o) => ({
          order_id: o.id,
          name: 'Juliana S.',
          avatar_url: null,
          company: null,
        }));
      if (path === 'fn/maps') return { minutes: 4, distance_km: 0.9, path: [] };
      return undefined;
    },
  );
  return { calls, state };
}

for (const theme of ['claro', 'escuro'] as const) {
  test(`Início (${theme}): áreas com pedidos, selo do bônus e pedido novo no painel`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.clock.install({ time: BASE });
    const { calls } = await setup(context, theme, {
      active: [],
      offers: [offerOf('f1', 'o9', 18.4)],
    });
    await page.goto('/');
    await expect(page.getByText('Muitos pedidos')).toBeVisible();
    await expect(page.getByText('Movimento')).toBeVisible();
    await expect(page.getByTestId('inicio-bonus')).toContainText('Bônus de chuva · termina em');
    await expect(page.getByTestId('inicio-bonus')).toContainText(/1:4[12]:\d\d/);

    const sheet = page.getByTestId('oferta-inicio');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('NOVO PEDIDO')).toBeVisible();
    await expect(sheet.getByText('18,40')).toBeVisible();
    // 18,40 em 1,2 km + 3,2 km.
    await expect(sheet.getByText(/R\$\s?4,18\/km · R\$ 61\/h/)).toBeVisible();
    await expect(sheet.getByText('Retirada')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/visual/inicio-oferta-${theme}.png` });

    await sheet.getByRole('button', { name: 'Aceitar' }).click();
    await expect(page).toHaveURL(/\/entrega\/o9/);
    expect(calls.find((c) => c.path === 'rpc/respond_offer')?.body).toEqual({
      p_offer_id: 'f1',
      p_accept: true,
    });
  });

  test(`Entrega (${theme}): próximo pedido no fim, fila e ir para o próximo`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.clock.install({ time: BASE });
    const { state } = await setup(context, theme, {
      active: [order('o1', 'MF-48211', 'em_transito', 18.4, -20)],
      offers: [offerOf('f2', 'o2', 12.8)],
    });
    await page.goto('/entrega/o1');
    const next = page.getByTestId('proximo-pedido');
    await expect(next).toBeVisible();
    await expect(next.getByText('PRÓXIMO PEDIDO')).toBeVisible();
    await expect(next.getByText('R$ 12,80')).toBeVisible();
    await expect(next.getByText('Começa depois que você finalizar esta entrega')).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/visual/entrega-proximo-${theme}.png` });

    await next.getByRole('button', { name: 'Aceitar' }).click();
    await expect(next).toHaveCount(0);
    await expect(page.getByText('Próximo na fila · R$ 12,80')).toBeVisible();
    await expect(page.getByTestId('fila-proximo')).toContainText('Depois:');
    await page.screenshot({ path: `test-results/visual/entrega-fila-${theme}.png` });

    // Entrega atual concluída: o botão leva direto ao próximo pedido.
    state.active = [{ ...state.active[0]!, status: 'entregue' }, ...state.active.slice(1)];
    await page.reload();
    await expect(page.getByText('Entrega concluída!')).toBeVisible();
    await page.getByRole('button', { name: 'Ir para o próximo pedido' }).click();
    await expect(page).toHaveURL(/\/entrega\/o2/);
  });
}
