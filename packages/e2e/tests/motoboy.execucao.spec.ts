import { expect, test, type Page } from '@playwright/test';
import { mockSupabase } from './mock';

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

/** Arrasta o botão do deslizar até o fim. */
async function slide(page: Page) {
  const knob = page.getByTestId('exec-deslizar-botao');
  const box = (await knob.boundingBox())!;
  const y = box.y + box.height / 2;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let dx = 20; dx <= 340; dx += 20) await page.mouse.move(x + dx, y);
  await page.mouse.up();
}

for (const theme of ['claro', 'escuro'] as const) {
  test(`Execução da entrega 44 (${theme}): etapas, código e concluída`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let status = 'aceita';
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
            couriers: { status: 'aprovado', docs_pending: false, online: true },
          };
        if (path === 'rpc/courier_dashboard')
          return {
            hoje: 166.9,
            semana: 0,
            mes: 0,
            saldo: 0,
            entregas_hoje: 9,
            ofertas_abertas: 0,
          };
        if (path === 'orders')
          return [
            {
              id: 'o1',
              code: 'MF-48211',
              type: 'express',
              status,
              courier_id: UID,
              courier_amount: 18.4,
              price_total: 22,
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
              pickup: A('R. Coronel Bento', '88', 'Centro', -20.0019, -44.4258),
              dropoff: A('Av. Brasil', '1.420', 'Jardim', -20.012, -44.43),
            },
          ];
        if (path === 'rpc/order_customers')
          return [{ order_id: 'o1', name: 'Juliana S.', avatar_url: null, company: null }];
        if (path === 'fn/maps') return { minutes: 8, distance_km: 2.4, path: [] };
        if (path === 'rpc/transition_order') {
          status = String(body?.p_to);
          return null;
        }
        if (path === 'rpc/verify_security_code') return { ok: body?.p_code === '4812' };
        if (path === 'proof_of_delivery') return null;
        return undefined;
      },
    );

    // 44a/44b · Etapa 1
    await page.goto('/entrega/o1');
    await expect(page.getByText('A caminho da retirada')).toBeVisible();
    await expect(page.getByText('ETAPA 1 DE 5')).toBeVisible();
    await expect(page.getByText('R. Coronel Bento, 88', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Navegar' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'SOS' })).toBeVisible();
    await expect(page.getByRole('progressbar', { name: 'Etapa 1 de 5' })).toBeVisible();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/parceiro-44-etapa1-${theme}.png` });

    // Só confirma ao chegar no fim: um arrasto curto não muda a etapa.
    const knob = page.getByTestId('exec-deslizar-botao');
    const b = (await knob.boundingBox())!;
    await page.mouse.move(b.x + 20, b.y + 20);
    await page.mouse.down();
    await page.mouse.move(b.x + 120, b.y + 20);
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect(calls.some((c) => c.path === 'rpc/transition_order')).toBe(false);

    await slide(page);
    await expect(page.getByText('Confira e colete')).toBeVisible();
    await slide(page);
    await expect(page.getByText('Leve até o destino')).toBeVisible();
    await slide(page); // Cheguei no destino

    // 44c/44d · Código
    await expect(page.getByText('Código do cliente')).toBeVisible();
    await expect(page.getByText('ETAPA 4 DE 5 · JULIANA S.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Confirmar entrega/ })).toBeDisabled();
    await page.getByRole('button', { name: '4', exact: true }).click();
    await page.getByRole('button', { name: '8', exact: true }).click();
    await page.screenshot({ path: `test-results/visual/parceiro-44-codigo-${theme}.png` });
    await page.getByRole('button', { name: '1', exact: true }).click();
    await page.getByRole('button', { name: '2', exact: true }).click();
    await expect(page.getByText('Código 4812 confirmado.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Confirmar entrega/ })).toBeEnabled();
    await slide(page);

    // 44e/44f · Concluída
    await expect(page.getByText('ENTREGA CONCLUÍDA')).toBeVisible();
    await expect(page.getByTestId('ganho-entrega')).toHaveAccessibleName(/R\$ 18,40/);
    for (const t of ['MF-48211', '3,2 km', '14 min'])
      await expect(page.getByText(t, { exact: true })).toBeVisible();
    await expect(page.getByText('Você ganhou', { exact: true })).toBeVisible();
    await expect(page.getByText('R$ 166,90')).toBeVisible();
    expect(calls.some((c) => c.path === 'proof_of_delivery')).toBe(true);
    await page.screenshot({ path: `test-results/visual/parceiro-44-concluida-${theme}.png` });
  });
}
