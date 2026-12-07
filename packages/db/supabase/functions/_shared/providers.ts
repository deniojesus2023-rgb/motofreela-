// MotoFreela · provedores externos atrás de flags.
// Cada provedor tem uma versão real e uma simulada; a real só liga com a flag *_LIVE=true
// e as chaves nos secrets da Edge Function. Nenhuma chave fica nos apps.

const env = (k: string) => Deno.env.get(k) ?? '';
export const FLAGS = {
  maps: env('MAPS_LIVE') === 'true' && !!env('GOOGLE_MAPS_KEY'),
  payments: env('PAYMENTS_LIVE') === 'true' && !!env('MP_ACCESS_TOKEN'),
  whatsapp:
    env('WHATSAPP_LIVE') === 'true' && !!env('WHATSAPP_TOKEN') && !!env('WHATSAPP_PHONE_ID'),
  // Push pela Expo funciona sem chave; EXPO_ACCESS_TOKEN é opcional (recomendado em produção).
  push: env('PUSH_LIVE') !== 'false',
};

export interface LatLng {
  lat: number;
  lng: number;
}

// ─── MapsProvider ───────────────────────────────────────────────────────────
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Distância de rota em km e o desenho do caminho (Google Routes API), ou linha reta × 1,3. */
export async function routeKm(
  a: LatLng,
  b: LatLng,
): Promise<{ km: number; minutes: number; source: 'google' | 'estimativa'; polyline?: string }> {
  if (FLAGS.maps) {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env('GOOGLE_MAPS_KEY'),
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: a.lat, longitude: a.lng } } },
        destination: { location: { latLng: { latitude: b.lat, longitude: b.lng } } },
        travelMode: 'TWO_WHEELER',
        languageCode: 'pt-BR',
      }),
    });
    if (res.ok) {
      const r = (await res.json()).routes?.[0];
      if (r?.distanceMeters) {
        return {
          km: Math.round(r.distanceMeters / 100) / 10,
          minutes: Math.ceil(parseInt(r.duration ?? '0', 10) / 60),
          source: 'google',
          polyline: r.polyline?.encodedPolyline,
        };
      }
    }
  }
  const km = Math.max(0.5, Math.round(haversineKm(a, b) * 1.3 * 10) / 10);
  return { km, minutes: Math.max(1, Math.ceil(km * 3)), source: 'estimativa' };
}

/** Sugestões de endereço (Google Places Autocomplete). Simulado: lista vazia (o app usa a busca local). */
export async function autocomplete(
  query: string,
  near: LatLng,
): Promise<{ description: string; place_id: string }[]> {
  if (!FLAGS.maps || query.trim().length < 3) return [];
  const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': env('GOOGLE_MAPS_KEY') },
    body: JSON.stringify({
      input: query,
      languageCode: 'pt-BR',
      regionCode: 'BR',
      locationBias: {
        circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 20000 },
      },
    }),
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.suggestions ?? []).map(
    (s: { placePrediction?: { text?: { text: string }; placeId: string } }) => ({
      description: s.placePrediction?.text?.text ?? '',
      place_id: s.placePrediction?.placeId ?? '',
    }),
  );
}

// ─── PaymentProvider (Mercado Pago Pix) ─────────────────────────────────────
export interface PixCharge {
  provider_ref: string;
  qr_code: string;
  qr_code_base64: string | null;
  expires_at: string;
  simulated: boolean;
}

export async function createPixCharge(input: {
  orderId: string;
  code: string;
  amount: number;
  payerEmail: string;
}): Promise<PixCharge> {
  const expires = new Date(Date.now() + 30 * 60_000).toISOString();
  if (!FLAGS.payments) {
    return {
      provider_ref: `mock-${input.orderId}`,
      qr_code: `00020126MOTOFREELA-${input.code}-SIMULADO`,
      qr_code_base64: null,
      expires_at: expires,
      simulated: true,
    };
  }
  const res = await fetch('https://api.mercadopago.com/v1/payments', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('MP_ACCESS_TOKEN')}`,
      'Content-Type': 'application/json',
      'X-Idempotency-Key': input.orderId,
    },
    body: JSON.stringify({
      transaction_amount: input.amount,
      description: `MotoFreela ${input.code}`,
      payment_method_id: 'pix',
      external_reference: input.orderId,
      date_of_expiration: expires,
      payer: { email: input.payerEmail },
      notification_url: `${env('SUPABASE_URL')}/functions/v1/payments?action=webhook`,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message ?? 'Falha ao gerar o Pix');
  const tx = data.point_of_interaction?.transaction_data ?? {};
  return {
    provider_ref: String(data.id),
    qr_code: tx.qr_code ?? '',
    qr_code_base64: tx.qr_code_base64 ?? null,
    expires_at: expires,
    simulated: false,
  };
}

/** Consulta o pagamento no Mercado Pago (o webhook só avisa o id; a verdade vem desta consulta). */
export async function fetchPayment(
  id: string,
): Promise<{ status: string; external_reference: string | null } | null> {
  if (!FLAGS.payments) return null;
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${env('MP_ACCESS_TOKEN')}` },
  });
  if (!res.ok) return null;
  const d = await res.json();
  return { status: d.status, external_reference: d.external_reference ?? null };
}

// ─── MessagingProvider (WhatsApp Cloud API) ─────────────────────────────────
export async function sendWhatsApp(
  toE164: string,
  text: string,
  buttons: string[] = [],
): Promise<{ ok: boolean; ref?: string; error?: string }> {
  if (!FLAGS.whatsapp) return { ok: false, error: 'simulado' };
  const to = toE164.replace(/\D/g, '');
  const body =
    buttons.length > 0
      ? {
          messaging_product: 'whatsapp',
          to,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: text.slice(0, 1024) },
            action: {
              buttons: buttons
                .slice(0, 3)
                .map((b, i) => ({ type: 'reply', reply: { id: `b${i}`, title: b.slice(0, 20) } })),
            },
          },
        }
      : { messaging_product: 'whatsapp', to, type: 'text', text: { body: text.slice(0, 4096) } };
  const res = await fetch(`https://graph.facebook.com/v21.0/${env('WHATSAPP_PHONE_ID')}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return res.ok
    ? { ok: true, ref: data.messages?.[0]?.id }
    : { ok: false, error: data?.error?.message ?? 'falha' };
}

// ─── PushProvider (Expo) ────────────────────────────────────────────────────
export async function sendPush(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown> = {},
  opts: { sound?: string; channelId?: string; ttl?: number } = {},
): Promise<number> {
  const valid = tokens.filter(
    (t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['),
  );
  if (!FLAGS.push || !valid.length) return 0;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (env('EXPO_ACCESS_TOKEN')) headers.Authorization = `Bearer ${env('EXPO_ACCESS_TOKEN')}`;
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers,
    body: JSON.stringify(
      valid.map((to) => ({
        to,
        title,
        body,
        data,
        sound: opts.sound ?? 'default',
        priority: 'high',
        ...(opts.ttl ? { ttl: opts.ttl } : {}),
        ...(opts.channelId ? { channelId: opts.channelId } : {}),
      })),
    ),
  });
  return res.ok ? valid.length : 0;
}

/** Nova entrega/turno usam o alerta chamativo (arquivo no app do parceiro + canal "ofertas" no Android). */
export const pushSound = (
  template: string,
): { sound?: string; channelId?: string; ttl?: number } =>
  template === 'nova_entrega' || template === 'nova_oportunidade_turno'
    ? { sound: 'oferta.wav', channelId: 'ofertas', ttl: pushTtl(template) }
    : {};

/**
 * Validade do push em segundos: se o celular não receber nesse tempo, o aviso é descartado.
 * A oferta de entrega vence em 30 s, então não adianta chegar depois de 1 minuto;
 * a de turno fica aberta mais tempo. Os demais avisos valem 30 minutos.
 */
export const pushTtl = (template: string): number =>
  template === 'nova_entrega' ? 60 : template === 'nova_oportunidade_turno' ? 10 * 60 : 30 * 60;

// ─── Textos das notificações ────────────────────────────────────────────────
const brl = (v: unknown) =>
  `R$ ${Number(v ?? 0)
    .toFixed(2)
    .replace('.', ',')}`;
export function renderNotification(
  template: string,
  p: Record<string, unknown>,
): { title: string; body: string; buttons: string[]; url?: string } {
  const url = typeof p.url === 'string' ? p.url : undefined;
  const t = (title: string, body: string, buttons: string[] = []) => ({
    title,
    body,
    buttons,
    url,
  });
  switch (template) {
    case 'nova_entrega':
      return {
        ...t(
          'Nova entrega perto de você',
          `${p.retirada} → ${p.destino}\n${String(p.distancia_km ?? '').replace('.', ',')} km · ${brl(p.valor)}\nResponda em até 30 segundos.`,
          ['Aceitar', 'Recusar', 'Ver detalhes'],
        ),
        url: '/oportunidades',
      };
    case 'nova_oportunidade_turno':
      return {
        ...t(
          'Nova oportunidade de turno',
          `${p.quem} · ${p.data}, ${p.inicio} às ${p.fim}\n${p.endereco}\nVocê recebe ${brl(p.valor)}. Responda em até 10 minutos.`,
          ['Aceitar', 'Recusar', 'Ver detalhes'],
        ),
        url: '/oportunidades',
      };
    case 'pedido_aceito':
      return t(`${p.motoboy} aceitou seu pedido`, `${p.code} · ele está indo para a retirada.`);
    case 'pedido_coletado':
      return t('Objeto coletado', `${p.code} · já está com o motoboy.`);
    case 'pedido_a_caminho':
      return t('Saiu para entrega', `${p.code} · tenha o código de 4 números em mãos.`);
    case 'pedido_entregue':
      return t('Entrega concluída', `${p.code} · toque para ver o comprovante e avaliar.`);
    case 'pedido_sem_profissionais':
      return t('Ninguém aceitou ainda', `${p.code} · aumente o valor ou tente de novo.`);
    case 'pedido_cancelado':
      return t('Pedido cancelado', `${p.code}${p.motivo ? ` · ${p.motivo}` : ''}`);
    case 'pedido_cancelado_parceiro':
      return t('O cliente cancelou a entrega', `${p.code}${p.motivo ? ` · ${p.motivo}` : ''}`);
    case 'agendada_buscando':
      return t('Sua entrega agendada começou', `${p.code} · estamos chamando um motoboy.`);
    case 'turno_confirmado':
      return t(`${p.quem} aceitou o turno`, `${p.data} · ${p.horario}. O horário está reservado.`);
    case 'turno_recusado':
      return t(
        `${p.quem} não pode nesse horário`,
        `${p.data} · ${p.horario}. Escolha outro profissional.`,
      );
    case 'mensagem':
      return t(`Mensagem de ${p.de}`, String(p.texto ?? ''));
    case 'suporte_resposta':
      return t('Resposta do suporte', `${p.assunto}: ${p.texto}`);
    default:
      return t(String(p.title ?? 'MotoFreela'), String(p.body ?? ''));
  }
}

// ─── Web Push (navegador / app instalado na tela inicial) ───────────────────
// Chaves VAPID no Vault (public.push_vapid_keys, só service role).
// deno-lint-ignore no-explicit-any
let webpushLib: any = null;
export async function sendWebPush(
  // deno-lint-ignore no-explicit-any
  admin: any,
  subs: { id: string; token: string }[],
  payload: { title: string; body: string; url?: string; tag?: string; urgent?: boolean },
  ttl = 30 * 60,
): Promise<number> {
  if (!FLAGS.push || !subs.length) return 0;
  if (!webpushLib) {
    const { data: keys } = await admin.rpc('push_vapid_keys');
    if (!keys?.public || !keys?.private) return 0;
    webpushLib = (await import('npm:web-push@3.6.7')).default;
    webpushLib.setVapidDetails(
      keys.subject ?? 'mailto:suporte@motofreela.app',
      keys.public,
      keys.private,
    );
  }
  let sent = 0;
  for (const s of subs) {
    try {
      await webpushLib.sendNotification(JSON.parse(s.token), JSON.stringify(payload), {
        TTL: ttl,
        urgency: payload.urgent ? 'high' : 'normal',
      });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      // Inscrição vencida ou cancelada: remove.
      if (code === 404 || code === 410) await admin.from('push_tokens').delete().eq('id', s.id);
    }
  }
  return sent;
}

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
