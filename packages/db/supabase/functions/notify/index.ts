// MotoFreela · Edge Function notify
// Chamada pelo banco (pg_net) a cada notificação nova. Envia push (Expo) para os aparelhos
// da pessoa e, com WHATSAPP_LIVE=true, a mensagem pelo WhatsApp Cloud API.
// Só processa notificações recentes e ainda não enviadas (chamar de novo não duplica).
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
import {
  cors,
  FLAGS,
  json,
  pushSound,
  pushTtl,
  renderNotification,
  sendPush,
  sendWebPush,
  sendWhatsApp,
} from '../_shared/providers.ts';

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { id } = await req.json().catch(() => ({ id: null }));
  if (typeof id !== 'string') return json({ error: 'id obrigatório' }, 400);

  const { data: n } = await admin.from('notifications').select('*').eq('id', id).maybeSingle();
  if (!n || n.status === 'enviada' || Date.now() - new Date(n.created_at).getTime() > 10 * 60_000) {
    return json({ skipped: true });
  }
  const msg = renderNotification(n.template, (n.payload ?? {}) as Record<string, unknown>);

  const { data: tokens } = await admin
    .from('push_tokens')
    .select('id, token, platform')
    .eq('profile_id', n.profile_id);
  const all = tokens ?? [];
  const native = await sendPush(
    all.filter((t) => t.platform !== 'web').map((t) => t.token),
    msg.title,
    msg.body,
    {
      template: n.template,
      ...(n.payload as Record<string, unknown>),
      url: msg.url,
    },
    pushSound(n.template),
  );
  const web = await sendWebPush(
    admin,
    all.filter((t) => t.platform === 'web'),
    {
      title: msg.title,
      body: msg.body,
      url: msg.url,
      tag: n.template === 'mensagem' ? `msg-${msg.url}` : n.id,
      urgent: n.template === 'nova_entrega' || n.template === 'nova_oportunidade_turno',
    },
    pushTtl(n.template),
  );
  const pushed = native + web;

  let whatsapp: { ok: boolean; ref?: string; error?: string } = { ok: false, error: 'simulado' };
  if (n.channel === 'whatsapp' && FLAGS.whatsapp) {
    const { data: p } = await admin
      .from('profiles')
      .select('phone')
      .eq('id', n.profile_id)
      .maybeSingle();
    if (p?.phone)
      whatsapp = await sendWhatsApp(p.phone, `*${msg.title}*\n${msg.body}`, msg.buttons);
  }

  const status =
    whatsapp.ok || pushed > 0
      ? 'enviada'
      : FLAGS.whatsapp && n.channel === 'whatsapp'
        ? 'falhou'
        : n.status;
  await admin
    .from('notifications')
    .update({ status, sent_at: new Date().toISOString() })
    .eq('id', id);
  return json({ pushed, whatsapp: whatsapp.ok, status });
});
