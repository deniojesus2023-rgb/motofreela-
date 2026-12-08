import { expect, test, type BrowserContext } from '@playwright/test';
import { mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';

/** Rodada de hoje do "Bônus de hoje" (fim à meia-noite de Brasília = 23h59). */
const round = (p: Record<string, unknown> = {}) => ({
  round: '2026-12-08',
  starts: '2026-12-08T03:00:00Z',
  ends: '2026-12-09T03:00:00Z',
  open: true,
  today: true,
  opt_in: true,
  repeat: true,
  metric: 'entregas',
  goal: 15,
  activated_at: null,
  done: false,
  reward: null,
  progress: 0,
  counting: false,
  can_activate: true,
  block: null,
  activate_until: '2026-12-08T21:00:00Z',
  slots_left: 12,
  ...p,
});

const bonus = (r: Record<string, unknown>, ui: Record<string, unknown> = {}) => ({
  id: 'k9',
  name: 'Bônus de hoje',
  kind: 'desafio',
  starts_at: '2026-12-01T03:00:00Z',
  ends_at: null,
  banner_title: '15 entregas hoje = R$ 15',
  banner_text: 'Ative no app e o bônus cai na hora.',
  banner_image: null,
  rules: 'Vale de segunda a sexta.',
  eligible: true,
  window_end: null,
  deliveries: 0,
  rewards: [],
  bonus_now: null,
  week_earned: null,
  referrals: null,
  referred_by: null,
  config: {
    metric: 'entregas',
    deliveries: 15,
    amount: 15,
    opt_in: true,
    repeat_days: [1, 2, 3, 4, 5],
    pay_now: true,
  },
  ui: {
    kicker: 'Bônus de hoje',
    cta_label: 'Ativar bônus',
    active_label: 'Bônus ativado',
    confirm_title: 'Ativar o bônus de hoje?',
    confirm_text: 'Faça {meta} até {fim} e ganhe {premio}.',
    success_title: 'Bateu a meta!',
    success_text: '{premio} já está na sua carteira.',
    ...ui,
  },
  round: r,
});

async function setup(context: BrowserContext, promos: () => unknown[]) {
  return mockSupabase(context, { uid: UID }, (path) => {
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
    if (path === 'couriers')
      return [{ last_lat: -20.0019, last_lng: -44.4258, rating_avg: 4.9, rating_count: 12 }];
    if (path === 'cities') return { name: 'Centro' };
    if (path === 'rpc/courier_dashboard')
      return { hoje: 0, semana: 0, mes: 0, saldo: 0, aceitas_hoje: 0, online_min: 0 };
    if (path === 'rpc/courier_campaigns') return promos();
    if (path === 'rpc/my_referral_summary')
      return { rule: { pct: 0.2, months: 12, version: '1', release_days: 30 } };
    return undefined;
  });
}

for (const width of [390, 320]) {
  test(`Bônus de hoje (${width}): ativar no Início e acompanhar o progresso`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    let active = false;
    const calls = await setup(context, () => [
      bonus(
        active
          ? round({
              activated_at: '2026-12-08T13:00:00Z',
              counting: true,
              can_activate: false,
              progress: 3,
            })
          : round(),
      ),
    ]);
    await context.route('**/rest/v1/rpc/courier_campaign_activate', (r) => {
      active = true;
      return r.fulfill({ json: round({ activated_at: '2026-12-08T13:00:00Z', counting: true }) });
    });
    await page.goto('/');

    const card = page.getByTestId('inicio-promocao');
    await expect(card.getByText('BÔNUS DE HOJE')).toBeVisible();
    await expect(card.getByText('Meta de hoje')).toBeVisible();
    await expect(card.getByText('Hoje até 23h59')).toBeVisible();
    await expect(card.getByText('Ative até 18h00 · 12 vagas')).toBeVisible();
    const ativar = card.getByTestId('promocao-ativar');
    await expect(ativar).toHaveText(/Ativar bônus/);
    await ativar.scrollIntoViewIfNeeded();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/bonus-ativar-${width}.png` });
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(width);

    await ativar.click();
    const sheet = page.getByTestId('ativar-confirmacao');
    await expect(page.getByText('Ativar o bônus de hoje?')).toBeVisible();
    await expect(sheet.getByText('Faça 15 entregas até 23h59 e ganhe R$ 15,00.')).toBeVisible();
    await expect(sheet.getByText('Na hora, na carteira')).toBeVisible();
    await page.screenshot({ path: `test-results/visual/bonus-confirmar-${width}.png` });
    await sheet.getByTestId('ativar-confirmar').click();
    await expect
      .poll(() => calls.find((c) => c.path === 'rpc/courier_campaigns') && active)
      .toBe(true);

    const prog = card.getByTestId('rodada-progresso');
    await expect(page.getByTestId('ativar-confirmacao')).toHaveCount(0);
    await expect(prog).toBeVisible();
    await expect(prog.getByText('Bônus ativado')).toBeVisible();
    await expect(prog.getByText('3 de 15 entregas · faltam 12')).toBeVisible();
    await expect(card.getByTestId('promocao-ativar')).toHaveCount(0);
    await prog.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/visual/bonus-progresso-${width}.png` });
  });
}

test('Bônus de hoje: erro ao ativar aparece na confirmação', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(context, () => [bonus(round())]);
  await context.route('**/rest/v1/rpc/courier_campaign_activate', (r) =>
    r.fulfill({
      status: 400,
      json: { code: 'P0001', message: 'As vagas de hoje acabaram', details: null, hint: null },
    }),
  );
  await page.goto('/');
  await page.getByTestId('promocao-ativar').click();
  await page.getByTestId('ativar-confirmar').click();
  await expect(page.getByRole('alert').getByText('As vagas de hoje acabaram')).toBeVisible();
});

test('Bônus de hoje: vagas esgotadas mostram o motivo sem botão', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(context, () => [
    bonus(round({ can_activate: false, block: 'vagas', slots_left: 0 })),
  ]);
  await page.goto('/');
  await expect(page.getByTestId('rodada-bloqueio')).toHaveText('As vagas de hoje acabaram.');
  await expect(page.getByTestId('promocao-ativar')).toHaveCount(0);
});

test('Bônus de hoje: meta batida mostra a comemoração uma vez só', async ({ context, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(context, () => [
    bonus(
      round({
        activated_at: '2026-12-08T13:00:00Z',
        counting: true,
        can_activate: false,
        progress: 15,
        done: true,
        reward: { status: 'pago', amount: 15, kind: 'pix' },
      }),
    ),
  ]);
  await page.goto('/');
  const festa = page.getByTestId('comemoracao');
  await expect(festa.getByText('Bateu a meta!')).toBeVisible();
  await expect(festa.getByText('R$ 15,00 já está na sua carteira.')).toBeVisible();
  await page.screenshot({ path: 'test-results/visual/bonus-comemoracao.png' });
  await page.getByTestId('comemoracao-fechar').click();
  await expect(festa).toHaveCount(0);
  await expect(page.getByTestId('rodada-batida')).toHaveText(/Meta batida! R\$ 15,00 na carteira/);

  // Na página da promoção, a mesma rodada não comemora de novo.
  await page.getByText('15 entregas hoje = R$ 15').first().click();
  await expect(page.getByTestId('promocao-rodada')).toBeVisible();
  await expect(page.getByTestId('promocao-rodada').getByText('Vale até 23h59')).toBeVisible();
  await expect(page.getByTestId('comemoracao')).toHaveCount(0);
});
