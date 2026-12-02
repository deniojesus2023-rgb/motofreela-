import { expect, test } from '@playwright/test';
import { isoIn, mockSupabase } from './mock';

const UID = '23e1c1fd-717c-4466-b322-42415ff5351d';
const n = (id: string, template: string, payload: Record<string, unknown>, min: number) => ({
  id,
  template,
  payload,
  created_at: isoIn(min),
  read_at: null,
});

for (const theme of ['claro', 'escuro'] as const) {
  test(`Notificações do Parceiro (${theme}): oferta com contagem, aceitar da lista e ofertas agrupadas`, async ({
    context,
    page,
  }) => {
    const calls = await mockSupabase(
      context,
      { uid: UID, storage: { 'mf.parceiro.aparencia': theme } },
      (path) => {
        if (path === 'profiles')
          return {
            id: UID,
            role: 'motoboy',
            admin_role: null,
            full_name: 'Denis Jesus',
            phone: '+5531990001801',
            city_id: '00000000-0000-4000-c000-000000000001',
            contact_email: null,
            theme,
            deleted_at: null,
            cpf_masked: null,
            couriers: { status: 'aprovado', docs_pending: false, online: true },
          };
        if (path === 'notifications')
          return [
            n('a1', 'mensagem', { de: 'Juliana', texto: 'Chegou certinho!', url: '/chat/o7' }, -4),
            n(
              'a2',
              'mensagem',
              { de: 'Juliana', texto: 'Pode demorar uns minutos', url: '/chat/o7' },
              -6,
            ),
            n(
              'b1',
              'nova_entrega',
              { order_id: 'x1', retirada: 'Bella Pizza', destino: 'Rua A, 1', valor: 9.51 },
              -16,
            ),
            n(
              'b2',
              'nova_entrega',
              { order_id: 'x2', retirada: 'Bella Pizza', destino: 'Rua B, 2', valor: 8.28 },
              -18,
            ),
            n(
              'b3',
              'nova_entrega',
              { order_id: 'x3', retirada: 'Bella Pizza', destino: 'Rua C, 3', valor: 9.1 },
              -20,
            ),
            n(
              'c1',
              'pagamento',
              { title: 'Pix recebido · R$ 186,40', body: 'Ganhos de ontem já estão na sua conta.' },
              -40,
            ),
          ];
        if (path === 'rpc/my_pending_actions')
          return [
            {
              kind: 'oferta',
              id: 'of1',
              ref_id: 'o9',
              code: 'MF-48314',
              deadline: isoIn(2),
              started: isoIn(-0.2),
              valor: 9.51,
              km: 2.4,
              retirada: 'Bella Pizza',
              destino: 'Rua Goiás, 210',
            },
          ];
        if (path === 'rpc/notification_refs') return { orders: {}, shifts: {} };
        if (path === 'rpc/respond_offer') return { ok: true };
        return undefined;
      },
    );
    await page.goto('/notificacoes');
    await expect(page.getByText('Novo pedido #MF-48314')).toBeVisible();
    await expect(page.getByText('RETIRADA')).toBeVisible();
    await expect(page.getByText('Rua Goiás, 210')).toBeVisible();
    await expect(page.getByText(/^1:5\d$/)).toBeVisible();
    await expect(page.getByText('3 entregas perto de você')).toBeVisible();
    await expect(page.getByText('A partir de Bella Pizza · R$ 8,28 a R$ 9,51')).toBeVisible();
    await expect(page.getByText('Juliana · 2 mensagens')).toBeVisible();
    await expect(page.getByText('Pix recebido · R$ 186,40')).toBeVisible();
    await expect(page.getByText('Ver mensagens simuladas')).toBeVisible();
    await page.waitForTimeout(2600);
    await page.screenshot({
      path: `test-results/visual/notificacoes-parceiro-${theme}.png`,
      fullPage: true,
    });
    await page.getByRole('button', { name: /^Aceitar/ }).click();
    await expect
      .poll(() => calls.find((c) => c.path === 'rpc/respond_offer')?.body)
      .toMatchObject({ p_offer_id: 'of1', p_accept: true });
  });
}
