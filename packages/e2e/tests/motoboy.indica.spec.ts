import { expect, test } from '@playwright/test';
import { isoFrom, middayBase, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const BASE = middayBase();
const camp = (id: string, extra: Record<string, unknown>) => ({
  id,
  name: 'Campanha',
  kind: 'desafio',
  starts_at: isoFrom(BASE, -7 * 24 * 60),
  ends_at: isoFrom(BASE, 14 * 24 * 60),
  banner_title: 'Campanha',
  banner_text: null,
  banner_image: null,
  rules: null,
  eligible: true,
  window_end: null,
  deliveries: 0,
  rewards: [],
  bonus_now: null,
  week_earned: null,
  referrals: null,
  referred_by: null,
  config: {},
  ...extra,
});
const campaigns = [
  camp('k1', {
    name: 'Boas-vindas',
    kind: 'boas_vindas',
    banner_title: '30 entregas, + R$ 60',
    banner_text: 'Ganhe nas suas primeiras entregas.',
    rules: 'Valem entregas concluídas no período. O prêmio cai em até 2 dias.',
    deliveries: 22,
    config: {
      tiers: [
        { deliveries: 15, amount: 25, prize: 'R$ 25 na carteira' },
        { deliveries: 30, amount: 60, prize: 'Bag MotoFreela' },
      ],
    },
    rewards: [
      {
        tier: 0,
        kind: 'pix',
        amount: 25,
        prize: null,
        status: 'pago',
        release_at: isoFrom(BASE, -24 * 60),
        related: null,
      },
    ],
  }),
  camp('k2', {
    name: 'Chuva no Centro',
    kind: 'bonus_entrega',
    banner_title: '+ R$ 3 por entrega',
    banner_text: 'Enquanto chover no Centro.',
    bonus_now: 'chuva',
    config: { amount: 3 },
  }),
];

const profile = (theme: string) => ({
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
});

for (const theme of ['claro', 'escuro'] as const) {
  test(`Indica e Promoções 48 (${theme})`, async ({ context, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await context.clock.install({ time: BASE });
    await mockSupabase(
      context,
      { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
      (path) => {
        if (path === 'profiles') return profile(theme);
        if (path === 'rpc/my_referral_code') return { code: 'RAFA42', active: true };
        if (path === 'rpc/my_referral_summary')
          return {
            code: { code: 'RAFA42', active: true },
            month: new Date(BASE).toISOString().slice(0, 10),
            month_amount: 128.4,
            accumulated: 612.9,
            pending: 21.8,
            total: 5,
            active: 3,
            rule: {
              version: '1.2',
              pct: 0.05,
              months: 12,
              release_days: 30,
              published_at: isoFrom(BASE, -60 * 24 * 60),
            },
          };
        if (path === 'rpc/courier_campaigns') return campaigns;
        if (path === 'rpc/courier_referral_status') return { can_claim: false };
        return undefined;
      },
    );

    // 48a · Indica
    await page.goto('/indica');
    await expect(page.getByText('Ganhe indicando')).toBeVisible();
    await expect(page.getByTestId('indica-mes')).toContainText('128,40');
    await expect(page.getByText('RAFA42', { exact: true })).toBeVisible();
    await expect(page.getByText('3 de 5')).toBeVisible();
    await expect(page.getByText('Promoções ativas')).toBeVisible();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `test-results/visual/parceiro-48a-${theme}.png` });

    // 48c · Promoções: bônus ao vivo primeiro.
    await page.getByText('Promoções ativas').click();
    await expect(page.getByText(/VALENDO AGORA/)).toBeVisible();
    await expect(page.getByText(/22 de 30 entregas/)).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/visual/parceiro-48c-${theme}.png` });

    // 48e · Detalhe
    await page.getByText('30 entregas, + R$ 60').click();
    await expect(page.getByText('Suas entregas na campanha')).toBeVisible();
    await expect(page.getByText('15 entregas')).toBeVisible();
    await expect(page.getByText('Pago', { exact: true })).toBeVisible();
    await expect(page.getByText(/Valem entregas concluídas/)).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `test-results/visual/parceiro-48e-${theme}.png` });
  });
}
