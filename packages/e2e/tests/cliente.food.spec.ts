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
  // Início: abertas primeiro, fechadas no fim em cinza com o horário de abertura.
  await expect(page.getByRole('button', { name: /^Burger Lab, Lanches/ })).toBeVisible();
  await expect(page.getByText('Abre às 18h · Agendar')).toBeVisible();
  await expect(page.getByText('Últimas lojas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir Açaí da Serra' })).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/visual/food-lista.png' });
  // "Ver mais" mostra o Pedir de novo.
  await page.getByRole('button', { name: 'Ver mais' }).click();
  await expect(page.getByRole('button', { name: 'Pedir de novo em Açaí da Serra' })).toBeVisible();
  await page.getByText('Abre às 18h · Agendar').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/visual/food-lojas.png' });
  // Ordenar abre a folha com as opções.
  await page.getByRole('button', { name: 'Ordenar' }).click();
  await page.getByRole('radio', { name: 'Nota' }).click();
  await expect(page.getByRole('button', { name: 'Nota' })).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/food-filtros.png' });
  // Só as categorias que existem no banco aparecem na grade.
  for (const c of ['Tudo', 'Açaí', 'Lanches'])
    await expect(page.getByRole('button', { name: c, exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Doces', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/visual/food-categorias.png' });
  // Categoria Açaí mostra só a loja fechada.
  await page.getByRole('button', { name: 'Açaí', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Burger Lab, Lanches/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Tudo', exact: true }).click();
  // Busca por prato.
  await page.getByLabel('Buscar em Food').fill('smash');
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

const LIME_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAACAAAAASCAIAAAC1qksFAAAAH0lEQVR4nGM4/cuCpohh1IJRC0YtGLVg1IJRC+hhAQCxv3l9Qtql0gAAAABJRU5ErkJggg==';

for (const width of [390, 320]) {
  test(`Cardápio no modelo novo (${width}): banners, categorias em ícones, populares e Ver todos`, async ({
    context,
    page,
  }) => {
    // Tela alta para a captura mostrar o cardápio inteiro.
    await page.setViewportSize({ width, height: 2000 });
    const burgers = [1, 2, 3, 4, 5].map((n) => ({
      ...dish(`b${n}`, `Burger ${n}`, 20 + n),
      category_id: 'c2',
      ...(n === 2 ? { promo_price: 18, price: 24, menu_option_groups: [] } : {}),
    }));
    await mockSupabase(context, {}, (path, _body, url) => {
      if (path === 'profiles') return profile;
      if (path === 'cities') return { id: profile.city_id, name: 'Juatuba', uf: 'MG' };
      if (path === 'restaurants') return store;
      if (path === 'menu_categories')
        return [
          { id: 'c1', name: 'Combos', position: 1 },
          { id: 'c2', name: 'Burgers', position: 2 },
          { id: 'c3', name: 'Bebidas', position: 3 },
        ];
      if (path === 'menu_items' && url.searchParams.get('restaurant_id'))
        return [...items, ...burgers, { ...dish('d1', 'Refrigerante lata', 6), category_id: 'c3' }];
      if (path === 'restaurant_banners')
        return [
          { id: 'a1', slot: 'topo', image_path: 'r1/banner-a.jpg', item_id: 'i1', sort: 0 },
          { id: 'a2', slot: 'topo', image_path: 'r1/banner-b.jpg', item_id: 'i2', sort: 1 },
          { id: 'bb', slot: 'rodape', image_path: 'r1/banner-c.jpg', item_id: 'b1', sort: 0 },
        ];
      return undefined;
    });
    await context.route('**/storage/v1/object/public/**', (r) =>
      r.fulfill({ contentType: 'image/png', body: Buffer.from(LIME_PNG, 'base64') }),
    );
    await page.goto('/food/burger-lab');
    const menu = page.getByTestId('cardapio');
    await expect(menu.getByText('Burger Lab').first()).toBeVisible();
    // Topo compacto: horário e tempo na mesma linha.
    await expect(page.getByTestId('cardapio-status')).toContainText('min');
    // Banners A (carrossel) e B (faixa) abrem o produto.
    await expect(page.getByRole('link', { name: 'Abrir Smash Burger' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Abrir Burger 1' })).toBeVisible();
    // Categorias em ícones, começando em Todos.
    await expect(page.getByTestId('categoria-ativa')).toHaveAccessibleName('Todos');
    for (const c of ['Combos', 'Burgers', 'Bebidas'])
      await expect(page.getByRole('button', { name: c, exact: true })).toBeVisible();
    // Populares em faixa e selo de promoção.
    await expect(
      page.getByTestId('cardapio-populares').getByText('MAIS PEDIDO').first(),
    ).toBeVisible();
    await expect(menu.getByText('-25%')).toBeVisible();
    // Burgers mostra 4 e "Ver todos" abre a categoria inteira.
    await expect(menu.getByText('Burger 5')).toHaveCount(0);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(width);
    await page.waitForTimeout(3500);
    await page.screenshot({
      path: `test-results/visual/food-cardapio-novo-${width}.png`,
      fullPage: true,
    });
    await page.getByRole('button', { name: 'Ver todos: Burgers' }).click();
    await expect(page.getByTestId('categoria-ativa')).toHaveAccessibleName('Burgers');
    await expect(menu.getByText('Burger 5')).toBeVisible();
    await expect(menu.getByText('Refrigerante lata')).toHaveCount(0);

    // Filtro: menor preço e só promoções.
    await page.getByRole('button', { name: 'Todos', exact: true }).click();
    await page.getByRole('button', { name: 'Filtros' }).click();
    await page.getByRole('checkbox', { name: /Só produtos em promoção/ }).click();
    await page.getByRole('button', { name: 'Ver resultados' }).click();
    await expect(menu.getByText('Burger 2')).toBeVisible();
    await expect(menu.getByText('Burger 1')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Filtros (ligados)' })).toBeVisible();

    // Adicionar pelo + mostra o contador na sacola do topo.
    await page.getByRole('button', { name: 'Adicionar Burger 2' }).click();
    await expect(page.getByRole('button', { name: 'Sacola, 1 item', exact: true })).toBeVisible();
  });
}
