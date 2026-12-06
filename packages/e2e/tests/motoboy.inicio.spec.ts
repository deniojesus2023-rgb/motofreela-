import { expect, test, type Page } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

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

/** Segura o botão redondo pelo tempo dado (1 s alterna online/offline). */
async function hold(page: Page, ms = 1300) {
  const box = (await page.getByTestId('online-anel-botao').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

for (const theme of ['escuro', 'claro'] as const) {
  test(`Início do parceiro ${theme === 'escuro' ? '41a' : '41b'} (${theme}): mapa, cabeçalho, botão online e barra`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let online = true;
    let goal = 200;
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
            couriers: { status: 'aprovado', docs_pending: false, online },
          };
        if (path === 'couriers') {
          if (body && typeof body.online === 'boolean') online = body.online;
          if (body && typeof body.daily_goal === 'number') goal = body.daily_goal;
          return [
            {
              last_lat: -20.0019,
              last_lng: -44.4258,
              rating_avg: 4.9,
              rating_count: 12,
              daily_goal: goal,
            },
          ];
        }
        if (path === 'rpc/courier_dashboard')
          return {
            hoje: 1248.5,
            semana: 2000,
            mes: 5000,
            saldo: 300,
            entregas_hoje: 12,
            ofertas_abertas: 3,
            online_min: 272,
          };
        if (path === 'order_offers')
          return [
            offer('a', -19.998, -44.429),
            offer('b', -20.004, -44.422),
            offer('c', -20.006, -44.43),
          ];
        return undefined;
      },
    );
    await page.goto('/');
    await expect(page.getByText('Ganhos de hoje')).toBeVisible();
    await expect(page.getByTestId('inicio-ganhos')).toHaveText('R$ 1.248,50');
    await expect(page.getByText('12 entregas')).toBeVisible();
    await expect(page.getByTestId('inicio-tempo-online')).toHaveText('4h 32min');
    await expect(page.getByTestId('procurando-ofertas')).toBeVisible();
    await expect(page.getByTestId('mapa-parceiro')).toBeVisible();
    // Liga/desliga no centro da barra; sem a faixa "Você está online" no mapa.
    await expect(page.getByRole('switch', { name: /^Online\./ })).toBeVisible();
    await expect(page.getByText('Você está online')).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Início' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Agenda' })).toHaveCount(0);

    // Nada transborda no cabeçalho com valor de 4 dígitos.
    const card = await page.getByText('Ganhos de hoje').locator('xpath=../..').boundingBox();
    const value = await page.getByTestId('inicio-ganhos').boundingBox();
    expect(value!.x + value!.width).toBeLessThanOrEqual(card!.x + card!.width);
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(390);

    await page.waitForTimeout(3500);
    await page.screenshot({
      path: `test-results/visual/inicio-parceiro-${theme === 'escuro' ? '41a' : '41b'}.png`,
    });

    // Toque rápido não muda o estado: abre a meta do dia (R$ 1.248,50 de R$ 200 → batida).
    await hold(page, 100);
    await expect(page.getByTestId('meta-progresso')).toHaveText(/Meta de R\$\s?200,00 batida!/);
    expect(calls.some((c) => c.path === 'couriers' && c.body?.online === false)).toBe(false);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/visual/inicio-parceiro-meta-${theme}.png` });

    // Mudar a meta: R$ 500.
    await page.getByRole('button', { name: /R\$\s?500,00/ }).click();
    await expect.poll(() => goal).toBe(500);
    await expect(page.getByTestId('meta-progresso')).toHaveCount(0);

    // Segurar 1 s pausa.
    await hold(page);
    await expect(page.getByRole('switch', { name: /^Offline\./ })).toBeVisible();
    await expect(page.getByTestId('procurando-ofertas')).toHaveCount(0);
    expect(calls.some((c) => c.path === 'couriers' && c.body?.online === false)).toBe(true);
    await page.screenshot({
      path: `test-results/visual/inicio-parceiro-offline-${theme}.png`,
    });

    // E volta a ficar online.
    await hold(page);
    await expect(page.getByRole('switch', { name: /^Online\./ })).toBeVisible();
    await expect(page.getByTestId('procurando-ofertas')).toBeVisible();

    // Fica na conta: sem nada guardado no aparelho, a meta volta do banco.
    await page.evaluate(() => localStorage.removeItem('mf.parceiro.meta'));
    await page.reload();
    await expect(page.getByRole('switch', { name: /^Online\./ })).toBeVisible();
    await page.waitForTimeout(1500);
    await hold(page, 100);
    await expect(page.getByTestId('meta-progresso')).toHaveText(/Meta de R\$\s?500,00 batida!/);
    await page.getByRole('button', { name: /R\$\s?200,00/ }).click();
    await expect.poll(() => goal).toBe(200);

    // A Agenda abre pelo Perfil e volta.
    await page.getByRole('tab', { name: 'Perfil' }).click();
    await page.getByText('Agenda', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Voltar' })).toBeVisible();
    await page.getByRole('button', { name: 'Voltar' }).click();
    await page.getByRole('tab', { name: 'Início' }).click();

    // Recentralizar responde e a barra leva às outras abas.
    await page.getByRole('button', { name: 'Centralizar no meu local' }).click();
    await page.getByRole('tab', { name: /Ganhos/ }).click();
    await expect(page.getByText('Disponível para saque')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Início' })).toBeVisible();
  });
}
