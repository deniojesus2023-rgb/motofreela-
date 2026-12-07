import { expect, test } from '@playwright/test';
import { mockSupabase } from './mock';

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
const store = {
  id: 'r1',
  slug: 'burger-lab',
  name: 'Burger Lab',
  category: 'Lanches',
  description: 'Smash burgers e combos',
  logo_path: null,
  cover_path: null,
  rating_avg: 4.8,
  rating_count: 326,
  min_order: 20,
  prep_time_min: 30,
  is_demo: false,
  delivery_fee_rule: { mode: 'fixa', fixed: 5.9, free_above: 60 },
  opening_hours: [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, open: '10:00', close: '23:00' })),
  is_open: true,
};
const listing = {
  ...store,
  open_now: true,
  free_above: 60,
  delivery: { distance_km: 2.1, fee: 5.9, eta_min: 30 },
};
const store2 = {
  ...listing,
  id: 'r2',
  slug: 'acai-da-serra',
  name: 'Açaí da Serra',
  category: 'Açaí',
  open_now: false,
  opening_hours: [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, open: '18:00', close: '23:30' })),
};
const dish = (id: string, name: string, price: number, featured = false) => ({
  id,
  category_id: 'c1',
  name,
  description:
    'Pão brioche, 2 carnes smash 90g, queijo cheddar, cebola caramelizada, pickles e molho da casa.',
  photo_path: null,
  price,
  promo_price: null,
  is_available: true,
  is_featured: featured,
  position: 1,
  tags: featured ? ['Mais pedido'] : [],
  menu_option_groups: [
    {
      id: 'g1',
      name: 'Ponto da carne',
      required: true,
      min: 1,
      max: 1,
      position: 1,
      menu_options: [
        { id: 'o1', name: 'Mal passado', price_delta: 0, is_available: true, position: 1 },
        { id: 'o2', name: 'Ao ponto', price_delta: 0, is_available: true, position: 2 },
        { id: 'o3', name: 'Bem passado', price_delta: 0, is_available: true, position: 3 },
      ],
    },
    {
      id: 'g2',
      name: 'Adicionais',
      required: false,
      min: 0,
      max: 3,
      position: 2,
      menu_options: [
        { id: 'o4', name: 'Bacon', price_delta: 4, is_available: true, position: 1 },
        { id: 'o5', name: 'Queijo extra', price_delta: 3, is_available: true, position: 2 },
      ],
    },
  ],
});
const items = [
  dish('i1', 'Smash Burger', 28.9, true),
  dish('i2', 'Duplo Cheddar', 36.9, true),
  dish('i3', 'Batata rústica', 18.5),
];

test('Food no visual novo: lista, cardápio e produto', async ({ context, page }) => {
  await mockSupabase(context, {}, (path, _body, url) => {
    if (path === 'profiles') return profile;
    if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
    if (path === 'rpc/food_restaurants') return [listing, store2];
    if (path === 'menu_items' && url.searchParams.get('restaurant_id')) return items;
    if (path === 'menu_items')
      return items.map((i) => ({
        ...i,
        restaurant: {
          id: 'r1',
          slug: 'burger-lab',
          name: 'Burger Lab',
          prep_time_min: 30,
          delivery_fee_rule: { free_above: 60 },
        },
      }));
    if (path === 'rpc/food_last_orders')
      return [
        {
          id: 'p1',
          restaurant_id: 'r2',
          slug: 'acai-da-serra',
          restaurant: 'Açaí da Serra',
          logo_path: null,
          items: [
            {
              item_id: 'i9',
              name: 'Açaí + Granola',
              qty: 1,
              unit_price: 22.9,
              photo_path: null,
              options: [],
              notes: null,
            },
          ],
          total: 22.9,
        },
      ];
    if (path === 'restaurants') return store;
    if (path === 'menu_categories') return [{ id: 'c1', name: 'Mais pedidos', position: 1 }];
    return undefined;
  });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Food' }).click();
  // Abre em Restaurantes: abertas primeiro, fechadas no fim com o horário de abertura.
  await expect(page.getByRole('button', { name: /^Burger Lab, Lanches/ })).toBeVisible();
  await expect(page.getByText('Fechados agora')).toBeVisible();
  await expect(page.getByText('Abre às 18h')).toBeVisible();
  await expect(page.getByText('Destaques perto de você')).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/visual/food-lista.png' });
  await page.getByText('Fechados agora').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/visual/food-lojas.png' });
  // Filtro de entrega grátis e ordenação.
  await page.getByRole('button', { name: 'Ordenar e filtrar' }).click();
  await page.getByText('Melhor avaliado').click();
  await page.screenshot({ path: 'test-results/visual/food-filtros.png' });
  await page.getByRole('button', { name: 'Ordenar e filtrar' }).click();
  // As 6 categorias aparecem sempre, mesmo sem loja daquele tipo.
  for (const c of ['Marmita', 'Doces', 'Açaí', 'Lanches', 'Pizza'])
    await expect(page.getByRole('button', { name: c, exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/food-categorias.png' });
  await page.getByRole('button', { name: 'Doces', exact: true }).click();
  await expect(page.getByText('Ainda não temos doces por aqui')).toBeVisible();
  await page.getByRole('button', { name: 'Doces', exact: true }).click();
  // Categoria Açaí mostra só a loja fechada.
  await page.getByRole('button', { name: 'Açaí', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Burger Lab, Lanches/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Todas as categorias' }).click();
  await page.getByText('Pratos', { exact: true }).click();
  await expect(page.getByRole('button', { name: /^Smash Burger, Burger Lab/ })).toBeVisible();
  await page.goto('/food/burger-lab');
  await page.waitForTimeout(3200);
  await expect(page.getByText('Burger Lab').first()).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/visual/food-cardapio.png' });
  await page.goto('/food/burger-lab/i1');
  await page.waitForTimeout(3200);
  await expect(page.getByText('Ponto da carne').first()).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/visual/food-produto.png' });
});
