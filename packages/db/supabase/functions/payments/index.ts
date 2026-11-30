// MotoFreela · Edge Function payments (PaymentProvider)
//   POST { action: "pix", order_id } (com login) → QR Code Pix do pedido.
//        Sem PAYMENTS_LIVE: cobrança simulada (o banco já aprova o Pix na criação do pedido).
//   POST ?action=webhook (Mercado Pago) → consulta o pagamento e marca o pedido como pago.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
import { cors, createPixCharge, fetchPayment, FLAGS, json } from '../_shared/providers.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);

  if (url.searchParams.get('action') === 'webhook') {
    const body = await req.json().catch(() => ({}));
    const id = String(body?.data?.id ?? url.searchParams.get('data.id') ?? '');
    const p = id ? await fetchPayment(id) : null;
    if (p?.external_reference && p.status === 'approved') {
      await admin.rpc('confirm_payment', { p_order_id: p.external_reference, p_provider_ref: id });
    }
    return json({ received: true });
  }

  const auth = req.headers.get('Authorization') ?? '';
  const user = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: u } = await user.auth.getUser();
  if (!u?.user) return json({ error: 'Entre na sua conta' }, 401);
  const body = await req.json().catch(() => ({}));
  if (body.action !== 'pix' || typeof body.order_id !== 'string')
    return json({ error: 'Ação desconhecida' }, 400);

  // RLS do usuário: só acha o pedido se for dele.
  const { data: o } = await user
    .from('orders')
    .select('id, code, price_total, payment_status, payment_method')
    .eq('id', body.order_id)
    .maybeSingle();
  if (!o) return json({ error: 'Pedido não encontrado' }, 404);
  if (o.payment_status === 'pago') return json({ paid: true, simulated: !FLAGS.payments });
  const charge = await createPixCharge({
    orderId: o.id,
    code: o.code,
    amount: Number(o.price_total),
    payerEmail: u.user.email ?? 'cliente@motofreela.app',
  });
  return json({ paid: false, ...charge });
});
