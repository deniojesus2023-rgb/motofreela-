import { expect, test, type CDPSession } from '@playwright/test';
import { mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';

/** Arrasta com o dedo na vertical (x fixo) de y1 até y2. */
async function swipe(cdp: CDPSession, x: number, y1: number, y2: number) {
  const tp = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    });
  await tp('touchStart', y1);
  const step = y2 > y1 ? 20 : -20;
  for (let y = y1 + step; step > 0 ? y <= y2 : y >= y2; y += step) await tp('touchMove', y);
  await tp('touchEnd', y2);
}

test('Início: o painel rola com o dedo e o título puxa o painel para baixo', async ({
  context,
  page,
}) => {
  await mockSupabase(context, { uid: UID }, (path) => {
    if (path === 'profiles')
      return {
        id: UID,
        role: 'motoboy',
        admin_role: null,
        full_name: 'Rafael Faria',
        phone: '+5531990001801',
        city_id: '00000000-0000-4000-c000-000000000001',
        contact_email: null,
        theme: 'claro',
        deleted_at: null,
        cpf_masked: null,
        couriers: { status: 'aprovado', docs_pending: false, online: true },
      };
    if (path === 'couriers') return [{ last_lat: -20.0019, last_lng: -44.4258 }];
    return undefined;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Mostrar painel' }).click();
  await expect(page.getByText('Novidades')).toBeVisible();
  await page.waitForTimeout(2000);
  const painel = page.getByTestId('inicio-painel');
  const top = async () => (await painel.boundingBox())!.y;
  const cdp = await context.newCDPSession(page);

  // Arrastar o conteúdo para cima rola o painel (para ver promoções e novidades).
  const y0 = await top();
  await swipe(cdp, 200, 700, 320);
  await expect.poll(top).toBeLessThan(y0 - 150);

  // De volta ao topo, puxar o título para baixo recolhe o painel e mostra o mapa.
  await swipe(cdp, 200, 400, 700);
  await swipe(cdp, 200, 400, 700);
  await expect.poll(top).toBeGreaterThan(y0 - 5);
  const title = (await page.getByRole('heading', { name: 'Procurando entregas…' }).boundingBox())!;
  await swipe(cdp, 120, title.y + 10, title.y + 220);
  await expect(page.getByRole('button', { name: 'Mostrar painel' })).toBeVisible();
  await expect.poll(top).toBeGreaterThan(y0 + 200);
});
