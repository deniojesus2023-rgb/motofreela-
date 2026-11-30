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

/** Distância de rota em km (Google Routes API) ou linha reta × 1,3. */
export async function routeKm(
  a: LatLng,
  b: LatLng,
): Promise<{ km: number; minutes: number; source: 'google' | 'estimativa' }> {
  if (FLAGS.maps) {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env('GOOGLE_MAPS_KEY'),
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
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
  opts: { sound?: string; channelId?: string } = {},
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
        ...(opts.channelId ? { channelId: opts.channelId } : {}),
      })),
    ),
  });
  return res.ok ? valid.length : 0;
}

/** Nova entrega/turno usam o alerta chamativo (arquivo no app do parceiro + canal "ofertas" no Android). */
export const pushSound = (template: string): { sound?: string; channelId?: string } =>
  template === 'nova_entrega' || template === 'nova_oportunidade_turno'
    ? { sound: 'oferta.wav', channelId: 'ofertas' }
    : {};

// ─── Textos das notificações ────────────────────────────────────────────────
const brl = (v: unknown) =>
  `R$ ${Number(v ?? 0)
    .toFixed(2)
    .replace('.', ',')}`;
export function renderNotification(
  template: string,
  p: Record<string, unknown>,
): { title: string; body: string; buttons: string[] } {
  switch (template) {
    case 'nova_entrega':
      return {
        title: 'Nova entrega perto de você',
        body: `${p.retirada} → ${p.destino}\n${String(p.distancia_km ?? '').replace('.', ',')} km · ${brl(p.valor)}\nResponda em até 30 segundos.`,
        buttons: ['Aceitar', 'Recusar', 'Ver detalhes'],
      };
    case 'nova_oportunidade_turno':
      return {
        title: 'Nova oportunidade de turno',
        body: `${p.quem} · ${p.data}, ${p.inicio} às ${p.fim}\n${p.endereco}\nVocê recebe ${brl(p.valor)}. Responda em até 10 minutos.`,
        buttons: ['Aceitar', 'Recusar', 'Ver detalhes'],
      };
    default:
      return { title: String(p.title ?? 'MotoFreela'), body: String(p.body ?? ''), buttons: [] };
  }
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
