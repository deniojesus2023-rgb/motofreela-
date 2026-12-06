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

/** Arrasta o botão do deslizar até o fim do trilho. */
async function slide(page: Page) {
  const knob = page.getByTestId('deslizar-botao');
  const box = (await knob.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  for (let dx = 8; dx <= 64; dx += 8) await page.mouse.move(box.x + box.width / 2 + dx, y);
  await page.mouse.up();
}

for (const theme of ['escuro', 'claro'] as const) {
  test(`Início do parceiro ${theme === 'escuro' ? '41a' : '41b'} (${theme}): mapa, cabeçalho, deslizar e barra`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let online = true;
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
          return [{ last_lat: -20.0019, last_lng: -44.4258, rating_avg: 4.9, rating_count: 12 }];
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
    await expect(page.getByText('Você está online')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Início' })).toBeVisible();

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

    // Vidro fosco: só a camada de fundo desfoca; ícones e textos ficam fora dela (nítidos).
    const glass = page.getByTestId('barra-vidro');
    const backdrop = await glass.evaluate(
      (el) =>
        getComputedStyle(el).backdropFilter ||
        getComputedStyle(el).getPropertyValue('-webkit-backdrop-filter'),
    );
    expect(backdrop).toContain('blur');
    expect(await glass.locator('text=Ganhos').count()).toBe(0);
    const labelFilter = await page.getByRole('tab', { name: /Ganhos/ }).evaluate((el) => {
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.filter !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none'))
          return cs.filter + ' ' + cs.backdropFilter;
      }
      return 'none';
    });
    expect(labelFilter).toBe('none');

    // Mapa em movimento por baixo da barra: arrasta o desenho e fotografa a barra em 3 momentos.
    const name = theme === 'escuro' ? '41a' : '41b';
    for (const [i, dy] of [-120, 0, 140].entries()) {
      await page.evaluate((y) => {
        const map = document.querySelector('[aria-label="Mapa perto de você"]') as HTMLElement;
        map.style.transition = 'transform .4s linear';
        map.style.transform = `translate(${y / 3}px, ${y}px)`;
      }, dy);
      await page.waitForTimeout(450);
      await page.screenshot({
        path: `test-results/visual/barra-vidro-${name}-${i + 1}.png`,
        clip: { x: 0, y: 844 - 230, width: 390, height: 230 },
      });
    }
    await page.evaluate(() => {
      (document.querySelector('[aria-label="Mapa perto de você"]') as HTMLElement).style.transform =
        '';
    });

    // Deslizar pausa: o aviso some e o texto muda.
    await slide(page);
    await expect(page.getByText('Você está offline')).toBeVisible();
    await expect(page.getByText('deslize para ficar online')).toBeVisible();
    await expect(page.getByTestId('procurando-ofertas')).toHaveCount(0);
    expect(calls.some((c) => c.path === 'couriers' && c.body?.online === false)).toBe(true);

    // E volta a ficar online.
    await slide(page);
    await expect(page.getByText('Você está online')).toBeVisible();
    await expect(page.getByTestId('procurando-ofertas')).toBeVisible();

    // Recentralizar responde e a barra leva às outras abas.
    await page.getByRole('button', { name: 'Centralizar no meu local' }).click();
    await page.getByRole('tab', { name: /Ganhos/ }).click();
    await expect(page.getByText('MotoFreela Indica')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Início' })).toBeVisible();
  });
}
