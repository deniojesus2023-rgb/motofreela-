import { expect, test } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const A = (street: string, number: string, district: string, lat: number, lng: number) => ({
  street,
  number,
  district,
  lat,
  lng,
  city: 'Itaúna',
  state: 'MG',
});
const order = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  code: `MF-${id}`,
  type: 'express',
  status: 'buscando',
  courier_id: null,
  courier_amount: 18.4,
  distance_km: 4.6,
  duration_min: 22,
  category: 'documentos',
  size: 'P',
  payment_method: 'pix',
  campaign_bonus: 0,
  notes: null,
  company_id: null,
  pickup: A('Rua Coronel Bento', '88', 'Centro', -20.0019, -44.4258),
  dropoff: A('Rua das Flores', '120', 'Jardim', -20.012, -44.43),
  ...extra,
});
const offers = (expires = isoIn(0.5)) => [
  {
    id: 'of1',
    response: null,
    amount: 18.4,
    distance_km: 1.2,
    expires_at: expires,
    created_at: isoIn(0),
    order_id: 'o1',
    order: order('o1', { campaign_bonus: 3 }),
    shift_id: null,
    shift: null,
  },
  {
    id: 'of2',
    response: null,
    amount: 120,
    distance_km: 2.8,
    expires_at: isoIn(9),
    created_at: isoIn(0),
    order_id: null,
    order: null,
    shift_id: 's1',
    shift: {
      id: 's1',
      date: '2026-12-08',
      start_time: '18:00',
      end_time: '23:00',
      fuel_included: true,
      per_delivery_fee_included: false,
      notes: null,
      address: A('Av. Getúlio Vargas', '400', 'Centro', -20.0, -44.42),
    },
  },
];

function setup(theme: 'claro' | 'escuro', expires?: string) {
  return (path: string, _body: unknown, url: URL) => {
    if (path === 'profiles')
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
    if (path === 'couriers') return [{ last_lat: -20.0019, last_lng: -44.4258 }];
    if (path === 'rpc/courier_dashboard')
      return { hoje: 0, semana: 0, mes: 0, saldo: 0, entregas_hoje: 0, ofertas_abertas: 2 };
    if (path === 'rpc/courier_upcoming_scheduled') return [];
    if (path === 'rpc/order_customers')
      return [{ order_id: 'o1', name: 'Ana P.', avatar_url: null, company: 'Cartório Central' }];
    if (path === 'fn/maps') return { minutes: 8, distance_km: 2.4, path: [] };
    if (path === 'order_offers') {
      const id = url.searchParams.get('id')?.replace(/^eq\./, '');
      return offers(expires).filter((o) => !id || o.id === id);
    }
    if (path === 'rpc/respond_offer') return null;
    return undefined;
  };
}

for (const theme of ['escuro', 'claro'] as const) {
  test(`Ofertas 42a (${theme}): cabeçalho, chips e cartões`, async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockSupabase(
      context,
      { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
      setup(theme),
    );
    await page.goto('/oportunidades');
    await expect(page.getByText('Ofertas', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('2 perto de você')).toBeVisible();
    await expect(page.getByText('Entrega avulsa · Cartório Central')).toBeVisible();
    await expect(page.getByText(/\+ R\$\s?3,00 de bônus da campanha/)).toBeVisible();
    await expect(page.getByText('1,2 km · 22 min')).toBeVisible();
    await expect(page.getByText('Combustível incluso')).toBeVisible();
    await expect(page.getByTestId('online-pilula')).toHaveCount(0);
    // Filtro Turnos mostra só o turno.
    await page.getByRole('button', { name: /^Turnos/ }).click();
    await expect(page.getByText('Entrega avulsa · Cartório Central')).toHaveCount(0);
    await expect(page.getByText('Combustível incluso')).toBeVisible();
    await page.getByRole('button', { name: 'Todas' }).click();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/parceiro-42a-ofertas-${theme}.png` });
  });

  test(`Oferta em tela cheia 47 (${theme}): anel, valor, aceitar e resultado`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const calls = await mockSupabase(
      context,
      { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
      setup(theme),
    );
    await page.goto('/oferta/of1');
    await expect(page.getByTestId('timer-ring')).toBeVisible();
    await expect(page.getByTestId('oferta-valor')).toHaveAccessibleName(/R\$ 18,40/);
    await expect(page.getByText('Até a retirada')).toBeVisible();
    await expect(page.getByText('~22 min')).toBeVisible();
    await expect(page.getByText('Pago no app · Pix')).toBeVisible();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/parceiro-47-oferta-${theme}.png` });
    await page.getByRole('button', { name: 'Aceitar' }).click();
    await expect(page.getByText('Aceita! Siga para a retirada')).toBeVisible();
    await expect(page.getByText('MF-o1')).toBeVisible();
    expect(calls.some((c) => c.path === 'rpc/respond_offer')).toBe(true);
    await page.screenshot({ path: `test-results/visual/parceiro-47-aceita-${theme}.png` });
  });
}

test('Oferta em tela cheia 47e: tempo acabou', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockSupabase(
    context,
    { uid: UID, storage: { 'mf.parceiro.aparencia': 'escuro' } },
    setup('escuro', isoIn(0.05)),
  );
  await page.goto('/oferta/of1');
  await expect(page.getByText('O tempo acabou')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Ver outras ofertas' })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/visual/parceiro-47-expirada.png' });
});
