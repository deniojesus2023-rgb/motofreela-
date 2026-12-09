import { expect, test } from '@playwright/test';
import { isoFrom, middayBase, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const BASE = middayBase();
const at = (h: number) => isoFrom(BASE, -h * 60);
const e = (
  id: string,
  kind: string,
  amount: number,
  description: string,
  hoursAgo: number,
  extra: Record<string, unknown> = {},
) => ({
  id,
  kind,
  amount,
  description,
  created_at: at(hoursAgo),
  order_id: kind === 'ganho' && !extra.shift_id ? `o-${id}` : null,
  shift_id: null,
  order: null,
  ...extra,
});
const entries = [
  e('w1', 'ganho', 18.4, 'Entrega MF-48211 · Bella Pizza', 1, { order: { type: 'food' } }),
  e('w2', 'ganho', 12.9, 'Entrega MF-48190', 2),
  e('w3', 'ganho', 90, 'Turno · Padaria Leme', 3, { shift_id: 's1' }),
  e('w4', 'indicacao', 40, 'Comissão — Bella Pizza', 26),
  e('w5', 'ganho', 164.6, 'Entrega MF-48100', 27),
  e('w6', 'saque', -150, 'Saque Pix', 28),
  ...[2, 3, 4, 5, 6].map((d) =>
    e(`d${d}`, 'ganho', 60 + d * 12, `Entrega MF-47${d}00`, d * 24 + 2),
  ),
  e('p1', 'ganho', 400, 'Entrega MF-46000', 10 * 24),
];

for (const theme of ['claro', 'escuro'] as const) {
  test(`Ganhos 45 (${theme}): período, saque e extrato por dia`, async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.clock.install({ time: BASE });
    const calls: { path: string; body: unknown }[] = [];
    await mockSupabase(
      context,
      { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
      (path, body) => {
        if (path === 'hidden_items' || path === 'rpc/clear_history') {
          calls.push({ path, body });
          return null;
        }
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
        if (path === 'wallet_entries') return entries;
        if (path === 'pix_keys') return { key_masked: '***.482.117-**', type: 'cpf' };
        if (path === 'payouts') return [];
        if (path === 'rpc/my_pending_referral_commissions')
          return [
            {
              id: 'c1',
              company: 'Farmácia Vida',
              kind: 'comissao',
              amount: 21.8,
              release_at: isoFrom(BASE, 2 * 24 * 60),
            },
          ];
        if (path === 'rpc/my_referral_summary') return { month_amount: 128.4 };
        if (path === 'rpc/my_page_stats')
          return {
            views: 312,
            views_prev: 200,
            requests: 0,
            requests_prev: 0,
            completed: 0,
            earnings: 0,
          };
        return undefined;
      },
    );
    await page.goto('/ganhos');
    await expect(page.getByText('Últimos 7 dias')).toBeVisible();
    await expect(page.getByTestId('ganhos-barras')).toBeVisible();
    await expect(page.getByText('Disponível para saque')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Sacar R\$/ })).toBeEnabled();
    await expect(page.getByText('***.482.117-**')).toBeVisible();
    await expect(page.getByText(/R\$\s?128,40 este mês/)).toBeVisible();
    await expect(page.getByText('312 visitas')).toBeVisible();
    await expect(page.getByLabel(/^Hoje · \+ R\$\s?121,30$/)).toBeVisible();
    await expect(page.getByText('Pendente', { exact: true })).toBeVisible();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/parceiro-45-topo-${theme}.png` });

    // Hoje: só o valor do dia, sem barras.
    await page.getByRole('tab', { name: 'Hoje' }).click();
    await expect(page.getByText('Ganhos de hoje')).toBeVisible();
    await expect(page.getByTestId('ganhos-barras')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Semana' }).click();

    // Olho esconde os valores.
    await page.getByRole('button', { name: 'Esconder valores' }).click();
    await expect(page.getByText('R$ ••••').first()).toBeVisible();
    await page.getByRole('button', { name: 'Mostrar valores' }).click();

    // Filtro Indicações.
    await page.getByRole('button', { name: 'Indicações' }).click();
    await expect(page.getByText('Comissão — Bella Pizza')).toBeVisible();
    await expect(page.getByText('Entrega MF-48190')).toHaveCount(0);
    await page.getByRole('button', { name: 'Todos' }).click();
    await page.getByText('EXTRATO').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/visual/parceiro-45-extrato-${theme}.png` });

    // Selecionar e excluir um lançamento: some da lista (só para a pessoa).
    await page.getByRole('button', { name: 'Selecionar' }).click();
    await page.getByRole('checkbox', { name: /Entrega MF-48190/ }).click();
    await expect(page.getByText('1 selecionado')).toBeVisible();
    await page.screenshot({ path: `test-results/visual/parceiro-45-selecionar-${theme}.png` });
    await page.getByRole('button', { name: 'Excluir' }).first().click();
    await expect(page.getByText('Excluir 1 item?')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir' }).last().click();
    await expect(page.getByText('Entrega MF-48190')).toHaveCount(0);
    expect(calls.find((c) => c.path === 'hidden_items')?.body).toEqual([
      { kind: 'carteira', item_id: 'w2' },
    ]);
    // Limpar pede confirmação e chama a limpeza do extrato.
    await page.getByRole('button', { name: 'Limpar' }).click();
    await expect(page.getByText('Limpar o extrato?')).toBeVisible();
    await page.getByRole('button', { name: 'Limpar' }).last().click();
    await expect.poll(() => calls.some((c) => c.path === 'rpc/clear_history')).toBe(true);
  });
}
