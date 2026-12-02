import { expect, test } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const A = (street: string, number: string, district: string, lat: number, lng: number) => ({
  street,
  number,
  district,
  lat,
  lng,
});
const order = {
  id: 'o1',
  code: 'MF-9001',
  type: 'food',
  food_order_id: 'f1',
  status: 'a_caminho_retirada',
  category: 'compras',
  size: 'M',
  notes: 'Pedido Food MF-48321 · Brasa Burger · Interfone quebrado',
  recipient_name: 'Ana Paula',
  recipient_phone: '+5531999990000',
  distance_km: 2.4,
  courier_amount: 11.2,
  price_total: 13.48,
  payment_method: 'dinheiro',
  payment_status: 'pendente',
  courier_id: UID,
  customer_id: 'c1',
  created_at: isoIn(-10),
  pickup: A('Rua Coronel Bento', '88', 'Centro', -20.0019, -44.4258),
  dropoff: A('Rua das Flores', '120', 'Jardim', -20.012, -44.43),
};

for (const theme of ['claro', 'escuro'] as const) {
  test(`Entrega do Food no tema ${theme}: selo na oferta, aguardando preparo e coleta só com o pedido pronto`, async ({
    context,
    page,
  }) => {
    let food = {
      food_order_id: 'f1',
      code: 'MF-48321',
      status: 'em_preparo',
      ready_at: isoIn(8),
      restaurant: 'Brasa Burger',
      payment_method: 'dinheiro',
      total: 88.18,
      items: [
        { qty: '2', name: 'Brasa Clássico' },
        { qty: '1', name: 'Refrigerante lata' },
      ],
    };
    await mockSupabase(
      context,
      { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
      (path) => {
        if (path === 'profiles')
          return {
            id: UID,
            role: 'motoboy',
            admin_role: null,
            full_name: 'Denis Jesus',
            phone: '+5531990001801',
            city_id: '00000000-0000-4000-c000-000000000001',
            contact_email: null,
            theme,
            deleted_at: null,
            cpf_masked: null,
            couriers: { status: 'aprovado', docs_pending: false, online: true },
          };
        if (path === 'rpc/courier_dashboard')
          return { hoje: 0, semana: 0, mes: 0, saldo: 0, entregas_hoje: 0, ofertas_abertas: 1 };
        if (path === 'rpc/courier_onboarding')
          return {
            status: 'aprovado',
            dados: true,
            moto: true,
            moto_resumo: 'Honda',
            documentos: {},
            pix: true,
            precos: true,
          };
        if (path === 'courier_vehicles')
          return { model: 'Honda CG 160', year: 2020, color: 'preta', plate: 'ABC1D23' };
        if (path === 'pix_keys') return { key_masked: '123•••••89', type: 'cpf' };
        if (path === 'orders') return [order];
        if (path === 'rpc/food_for_delivery') return food;
        if (path === 'rpc/order_customers')
          return [{ order_id: 'o1', name: 'Ana P.', avatar_url: null, company: null }];
        if (path === 'fn/maps') return { minutes: 8, distance_km: 2.4, path: [] };
        if (path === 'order_offers')
          return [
            {
              id: 'of1',
              response: null,
              amount: 11.2,
              distance_km: 1.2,
              expires_at: isoIn(1),
              created_at: isoIn(0),
              order_id: 'o1',
              order: { ...order, status: 'buscando', courier_id: null },
              shift_id: null,
              shift: null,
            },
          ];
        if (path === 'wallet_entries')
          return [
            {
              id: 'w1',
              kind: 'ganho',
              amount: 11.2,
              description: 'Entrega MF-9001',
              created_at: isoIn(-60),
              order_id: 'o1',
              shift_id: null,
              order: { type: 'food' },
            },
          ];
        return undefined;
      },
    );

    await page.goto('/oportunidades');
    await expect(page.getByText('Food · Brasa Burger').first()).toBeVisible();
    await expect(page.getByText('Ana P.').first()).toBeVisible();
    await page.waitForTimeout(2500); // abertura animada do app
    await page.screenshot({ path: `test-results/visual/motoboy-oferta-${theme}.png` });

    await page.goto('/entrega/o1');
    await expect(page.getByText(/Aguardando preparo · pronto em/)).toBeVisible();
    await expect(page.getByText('Ana P.').first()).toBeVisible();
    await expect(page.getByText('2× Brasa Clássico · 1× Refrigerante lata')).toBeVisible();
    await expect(page.getByText(/receber R\$\s?88,18 na entrega/)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /Aguardando a loja marcar pronto/ }),
    ).toBeDisabled();
    await page.waitForTimeout(2500);
    await page.screenshot({
      path: `test-results/visual/motoboy-preparo-${theme}.png`,
      fullPage: true,
    });

    food = { ...food, status: 'pronto' };
    await expect(page.getByText('Pedido pronto para coletar')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Confirmar coleta' })).toBeEnabled();

    await page.goto('/ganhos');
    await expect(page.getByText('Food', { exact: true }).first()).toBeVisible();
  });
}
