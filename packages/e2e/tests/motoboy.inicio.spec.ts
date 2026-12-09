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

  test(`Início ${id[0]} (${theme}): disponível com promoção e ganhos`, async ({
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
    // Online: abre com o mapa em tela cheia e o painel recolhido.
    await expect(page.getByRole('button', { name: 'Mostrar painel' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Postos de combustível perto' })).toBeVisible();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/visual/inicio-${id[0]}-mapa-${theme}.png` });
    await page.getByRole('button', { name: 'Mostrar painel' }).click();

    const toggle = page.getByRole('switch', { name: 'Disponível' });
    await expect(toggle).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Procurando entregas…' })).toBeVisible();
    await expect(page.getByTestId('mapa-parceiro')).toBeVisible();
    await expect(page.getByText('Promoção', { exact: true })).toBeVisible();
    await expect(page.getByText('Ganhe R$ 40')).toBeVisible();
    await expect(page.getByText('Conclua')).toBeVisible();
    await expect(page.getByText('7 de 20')).toBeVisible();
    await expect(page.getByText('Termina às 18:00')).toBeVisible();
    await expect(page.getByText('Centro', { exact: true })).toBeVisible();
    await expect(page.getByText('Novidades')).toHaveCount(0);
    await expect(page.getByTestId('inicio-ganhos')).toHaveText('R$ 148,50');
    await expect(page.getByTestId('inicio-aceitas')).toHaveText('23');
    // Barra: Início, Ofertas, Agenda, Ganhos, Perfil.
    for (const t of ['Início', 'Ofertas', 'Agenda', 'Ganhos', 'Perfil'])
      await expect(page.getByRole('tab', { name: new RegExp(`^${t}`) })).toBeVisible();
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(390);
    await page.waitForTimeout(3500);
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

    // Um toque troca o estado e a faixa de aviso.
    await toggle.click();
    await expect(page.getByRole('switch', { name: 'Indisponível' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Você está offline' })).toBeVisible();
    expect(calls.some((c) => c.path === 'couriers' && c.body?.online === false)).toBe(true);
    await page.getByRole('switch', { name: 'Indisponível' }).click();
    await expect(page.getByRole('switch', { name: 'Disponível' })).toBeVisible();

    // A promoção pode ser ocultada e mostrada de novo.
    await page.getByRole('button', { name: 'Ocultar promoção' }).click();
    await expect(page.getByTestId('inicio-promocao')).toHaveCount(0);
    await expect(page.getByText('oculta', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Mostrar promoção' }).click();
    await expect(page.getByTestId('inicio-promocao')).toBeVisible();

    // A alça recolhe o painel para mostrar o mapa inteiro e volta com outro toque.
    const painel = page.getByTestId('inicio-painel');
    const top0 = (await painel.boundingBox())!.y;
    await page.getByRole('button', { name: 'Recolher painel e ver o mapa' }).click();
    await expect
      .poll(async () => (await painel.boundingBox())!.y, { timeout: 4000 })
      .toBeGreaterThan(top0 + 200);
    await expect(page.getByRole('heading', { name: 'Procurando entregas…' })).toBeInViewport();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/visual/inicio-${id[0]}-recolhido-${theme}.png` });
    await page.getByRole('button', { name: 'Mostrar painel' }).click();
    await expect
      .poll(async () => (await painel.boundingBox())!.y, { timeout: 4000 })
      .toBeLessThan(top0 + 5);

    // A promoção leva ao detalhe com o regulamento.
    await page.getByTestId('inicio-promocao').click();
    await expect(
      page.getByText('Valem entregas concluídas com o código do cliente.'),
    ).toBeVisible();
  });

  test(`Início ${id[1]} (${theme}): indisponível, pendência e Novidades`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.clock.install({ time: BASE });
    await setup(context, theme, { online: false, docsPending: true, promos: [] });
    await page.goto('/');
    await expect(page.getByRole('switch', { name: 'Indisponível' })).toBeVisible();
    await expect(page.getByTestId('inicio-aviso')).toHaveText(/Documentação pendente na sua conta/);
    await expect(page.getByText('Novidades')).toBeVisible();
    await expect(page.getByText('INDICA')).toBeVisible();
    await expect(page.getByText('20%')).toBeVisible();
    await expect(page.getByText('Promoção', { exact: true })).toHaveCount(0);
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/inicio-${id[1]}-${theme}.png` });
    await page.getByTestId('inicio-aviso').click();
    await expect(page).toHaveURL(/documentacao/);
  });
}
