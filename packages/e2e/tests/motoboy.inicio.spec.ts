import { expect, test, type BrowserContext } from '@playwright/test';
import { isoFrom, isoIn, middayBase, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const pickup = (lat: number, lng: number) => ({
  street: 'Rua Coronel Bento',
  number: '88',
  district: 'Centro',
  lat,
  lng,
});
const offer = (id: string, lat: number, lng: number) => ({
  id,
  response: null,
  amount: 9.5,
  distance_km: 1.2,
  expires_at: isoIn(10),
  created_at: isoIn(-1),
  order_id: `o-${id}`,
  order: {
    id: `o-${id}`,
    code: `MF-${id}`,
    type: 'express',
    status: 'buscando',
    courier_amount: 9.5,
    pickup: pickup(lat, lng),
    dropoff: pickup(lat - 0.004, lng + 0.003),
  },
  shift_id: null,
  shift: null,
});

const BASE = middayBase();
const promo = {
  id: 'k1',
  name: 'Pico do almoço',
  kind: 'desafio',
  starts_at: isoFrom(BASE, -60),
  ends_at: isoFrom(BASE, 4 * 60),
  banner_title: 'Ganhe R$ 40',
  banner_text: 'Complete 20 entregas até as 18h.',
  banner_image: null,
  rules: 'Valem entregas concluídas com o código do cliente.',
  eligible: true,
  window_end: null,
  deliveries: 7,
  rewards: [],
  bonus_now: null,
  week_earned: null,
  referrals: null,
  referred_by: null,
  config: { deliveries: 20, amount: 40 },
};

async function setup(
  context: BrowserContext,
  theme: 'claro' | 'escuro',
  opts: { online: boolean; docsPending: boolean; promos: unknown[]; offers?: boolean },
) {
  let online = opts.online;
  const calls = await mockSupabase(
    context,
    { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
    (path, body) => {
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
          couriers: { status: 'aprovado', docs_pending: opts.docsPending, online },
        };
      if (path === 'couriers') {
        if (body && typeof body.online === 'boolean') online = body.online;
        return [{ last_lat: -20.0019, last_lng: -44.4258, rating_avg: 4.9, rating_count: 12 }];
      }
      if (path === 'cities') return { name: 'Centro' };
      if (path === 'rpc/courier_dashboard')
        return {
          hoje: 148.5,
          semana: 900,
          mes: 3000,
          saldo: 300,
          entregas_hoje: 9,
          aceitas_hoje: 23,
          ofertas_abertas: 3,
          online_min: 252,
        };
      if (path === 'rpc/courier_campaigns') return opts.promos;
      if (path === 'rpc/my_referral_summary')
        return { rule: { pct: 0.2, months: 12, version: '1', release_days: 30 } };
      // Com ofertas abertas o pedido aparece no Início (testado em motoboy.fluxo.spec).
      if (path === 'order_offers')
        return opts.offers ? [offer('a', -19.998, -44.429), offer('b', -20.004, -44.422)] : [];
      return undefined;
    },
  );
  return { calls, isOnline: () => online };
}

for (const theme of ['claro', 'escuro'] as const) {
  const id = theme === 'claro' ? ['50a', '50b'] : ['50c', '50d'];
  test(`Início ${id[0]} (${theme}): mapa cheio, Buscando embaixo e sem barra de abas`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.clock.install({ time: BASE });
    const { calls } = await setup(context, theme, {
      online: true,
      docsPending: false,
      promos: [promo],
    });
    await page.goto('/');
    const toggle = page.getByRole('switch', { name: 'Disponível' });
    await expect(toggle).toBeVisible();
    await expect(page.getByText('Buscando', { exact: true })).toBeVisible();
    await expect(page.getByTestId('mapa-parceiro')).toBeVisible();
    await expect(page.getByTestId('inicio-ganhos')).toHaveText('R$ 148,50');
    await expect(page.getByRole('button', { name: 'Postos de combustível perto' })).toBeVisible();
    // Sem barra de abas e sem o painel de baixo: só a barra Buscando.
    for (const t of ['Início', 'Ofertas', 'Agenda', 'Ganhos', 'Perfil'])
      await expect(page.getByRole('tab', { name: new RegExp(`^${t}`) })).toHaveCount(0);
    await expect(page.getByText('Ganhe R$ 40')).toHaveCount(0);
    // A barra fica colada embaixo da tela.
    const bar = (await toggle.boundingBox())!;
    expect(bar.y + bar.height).toBeGreaterThan(844 - 60);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(390);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/visual/inicio-${id[0]}-${theme}.png` });

    // Olho esconde e mostra os valores.
    await page.getByRole('button', { name: 'Esconder valores' }).click();
    await expect(page.getByTestId('inicio-ganhos')).toHaveText('••••••');
    await page.getByRole('button', { name: 'Mostrar valores' }).click();
    await expect(page.getByTestId('inicio-ganhos')).toHaveText('R$ 148,50');

    // Emergência pede confirmação antes de ligar.
    await page.getByRole('button', { name: 'Emergência' }).click();
    await expect(page.getByText('Emergência na rua?')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByText('Emergência na rua?')).toHaveCount(0);

    // Um toque em Buscando fica offline; outro em Ficar online volta.
    await toggle.click();
    await expect(page.getByRole('switch', { name: 'Indisponível' })).toBeVisible();
    await expect(page.getByText('Ficar online')).toBeVisible();
    expect(calls.some((c) => c.path === 'couriers' && c.body?.online === false)).toBe(true);
    await page.getByRole('switch', { name: 'Indisponível' }).click();
    await expect(page.getByRole('switch', { name: 'Disponível' })).toBeVisible();

    // O menu do topo leva às outras telas, e elas voltam ao Início.
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.getByRole('button', { name: 'Ganhos', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Voltar ao início' })).toBeVisible();
    await page.getByRole('button', { name: 'Voltar ao início' }).click();
    await expect(page.getByText('Buscando', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await page.getByRole('button', { name: 'Promoções', exact: true }).click();
    await expect(page.locator('text=Ganhe R$ 40 >> visible=true').first()).toBeVisible();
  });

  test(`Início ${id[1]} (${theme}): offline com pendência na conta`, async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.clock.install({ time: BASE });
    await setup(context, theme, { online: false, docsPending: true, promos: [] });
    await page.goto('/');
    await expect(page.getByRole('switch', { name: 'Indisponível' })).toBeVisible();
    await expect(page.getByText('Ficar online')).toBeVisible();
    await expect(page.getByTestId('inicio-aviso')).toHaveText(/Documentação pendente na sua conta/);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/visual/inicio-${id[1]}-${theme}.png` });
    await page.getByTestId('inicio-aviso').click();
    await expect(page).toHaveURL(/documentacao/);
  });
}

test('Início: com o GPS liberado o mapa usa a posição real e manda ao ficar online', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -19.9905, longitude: -44.4312, accuracy: 5 });
  const { calls } = await setup(context, 'claro', { online: true, docsPending: false, promos: [] });
  await page.goto('/');
  await expect(page.getByText('Buscando', { exact: true })).toBeVisible();
  await expect(page.getByTestId('inicio-aviso')).toHaveCount(0);
  // A posição ao vivo é enviada a cada 10 s enquanto online.
  await expect
    .poll(
      () =>
        calls.find((c) => c.path === 'couriers' && c.body?.last_lat === -19.9905)?.body?.last_lng,
      { timeout: 15_000 },
    )
    .toBe(-44.4312);
  // Andou: a posição nova chega pelo acompanhamento do GPS e é enviada também.
  await context.setGeolocation({ latitude: -19.9871, longitude: -44.4288, accuracy: 5 });
  await expect
    .poll(
      () =>
        calls.find((c) => c.path === 'couriers' && c.body?.last_lat === -19.9871)?.body?.last_lng,
      { timeout: 15_000 },
    )
    .toBe(-44.4288);
});

test('Início: sem permissão de localização aparece o aviso para permitir', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await context.clearPermissions();
  await setup(context, 'claro', { online: true, docsPending: false, promos: [] });
  await page.goto('/');
  await expect(page.getByTestId('inicio-aviso')).toHaveText(
    /Permita a localização para ver onde você está/,
  );
});
