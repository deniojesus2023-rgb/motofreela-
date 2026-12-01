// MotoFreela · Edge Function maps (MapsProvider)
//   POST { action: "route", from: {lat,lng}, to: {lat,lng} } → { km, minutes, source, polyline? }
//        A distância vai para public.route_cache; o servidor usa esse valor no preço.
//   POST { action: "autocomplete", query, near } → sugestões do Google Places (vazio sem MAPS_LIVE)
// Exige login (verify_jwt). Sem MAPS_LIVE, usa linha reta × 1,3.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
import { autocomplete, cors, json, routeKm, type LatLng } from '../_shared/providers.ts';

const admin = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const ok = (p: unknown): p is LatLng =>
  !!p &&
  typeof (p as LatLng).lat === 'number' &&
  typeof (p as LatLng).lng === 'number' &&
  Math.abs((p as LatLng).lat) <= 90 &&
  Math.abs((p as LatLng).lng) <= 180;
const r4 = (v: number) => Math.round(v * 10_000) / 10_000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const body = await req.json().catch(() => ({}));
  if (body.action === 'route') {
    if (!ok(body.from) || !ok(body.to)) return json({ error: 'Pontos inválidos' }, 400);
    const r = await routeKm(body.from, body.to);
    if (r.source === 'google') {
      await admin.from('route_cache').upsert({
        from_lat: r4(body.from.lat),
        from_lng: r4(body.from.lng),
        to_lat: r4(body.to.lat),
        to_lng: r4(body.to.lng),
        km: r.km,
        minutes: r.minutes,
        created_at: new Date().toISOString(),
      });
    }
    return json(r);
  }
  if (body.action === 'autocomplete') {
    return json({
      suggestions: await autocomplete(
        String(body.query ?? ''),
        ok(body.near) ? body.near : { lat: -20.0019, lng: -44.4258 },
      ),
    });
  }
  return json({ error: 'Ação desconhecida' }, 400);
});
