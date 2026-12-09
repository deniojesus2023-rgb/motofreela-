import type { BrowserContext } from '@playwright/test';

/** Chamada feita ao Supabase simulado: caminho (ex.: "rpc/food_quote" ou "restaurants") e corpo. */
export interface Call {
  path: string;
  body: Record<string, unknown> | null;
}

type Handler = (path: string, body: Record<string, unknown> | null, url: URL) => unknown;

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

/**
 * Sessão falsa + Supabase simulado. Nada sai para a rede: REST, RPC, Storage e Functions são respondidos aqui,
 * Realtime é recusado (as telas caem no recarregamento periódico).
 */
export async function mockSupabase(
  ctx: BrowserContext,
  opts: { uid?: string; mfa?: boolean; logged?: boolean; storage?: Record<string, string> },
  handler: Handler,
): Promise<Call[]> {
  const uid = opts.uid ?? '255c874d-c4e2-4466-a38d-36c9d77908dc';
  const calls: Call[] = [];
  // Os testes não usam o Google Maps de verdade (sem gastar a cota): cai no mapa desenhado.
  await ctx.route(/maps\.googleapis\.com|maps\.gstatic\.com/, (r) => r.abort());
  const claims = {
    sub: uid,
    role: 'authenticated',
    exp: 4102444800,
    ...(opts.mfa ? { aal: 'aal2', amr: [{ method: 'totp', timestamp: 1 }] } : {}),
  };
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}.sig`;
  const user = {
    id: uid,
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: '2026-11-01',
    ...(opts.mfa ? { factors: [{ id: 'f', factor_type: 'totp', status: 'verified' }] } : {}),
  };
  const session = {
    access_token: jwt,
    refresh_token: 'r',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: 4102444800,
    user,
  };
  await ctx.addInitScript(
    ([s, logged, extra]) => {
      localStorage.setItem('mf.install', 'instalado');
      localStorage.setItem('mf.intro', '1');
      if (logged) localStorage.setItem('sb-imokibfnwnkgfpeenzaf-auth-token', s as string);
      for (const [k, v] of Object.entries(extra as Record<string, string>)) {
        if (!sessionStorage.getItem(`e2e:${k}`)) {
          localStorage.setItem(k, v);
          sessionStorage.setItem(`e2e:${k}`, '1');
        }
      }
    },
    [JSON.stringify(session), opts.logged !== false, opts.storage ?? {}] as const,
  );
  await ctx.route('**/realtime/**', (r) => r.abort());
  await ctx.route('**/*.supabase.co/**', async (r) => {
    const url = new URL(r.request().url());
    if (url.pathname.endsWith('/auth/v1/user')) return r.fulfill({ json: user });
    if (url.pathname.includes('/auth/v1/factors') || url.pathname.includes('/auth/v1/'))
      return r.fulfill({ json: {} });
    if (r.request().method() === 'HEAD')
      return r.fulfill({ status: 200, headers: { 'content-range': '0-0/0' }, body: '' });
    const path = url.pathname
      .replace(/^.*\/rest\/v1\//, '')
      .replace(/^.*\/functions\/v1\//, 'fn/')
      .replace(/^.*\/storage\/v1\//, 'storage/');
    let body: Record<string, unknown> | null = null;
    try {
      body = r.request().postDataJSON() as Record<string, unknown> | null;
    } catch {
      body = null;
    }
    calls.push({ path, body });
    const one = (r.request().headers()['accept'] ?? '').includes('pgrst.object');
    let out = handler(path, body, url);
    if (out === undefined) out = path.startsWith('rpc/') || path.startsWith('fn/') ? null : [];
    if (one && Array.isArray(out)) out = out[0] ?? null;
    return r.fulfill({ json: out });
  });
  return calls;
}

export const isoIn = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

/**
 * Hoje às 14:00 de Brasília (17:00 UTC). Testes que agrupam por "Hoje" fixam o relógio
 * do navegador aqui (`context.clock.install`) para não quebrar perto da meia-noite.
 */
export function middayBase(): number {
  const d = new Date();
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 17, 0, 0);
}
export const isoFrom = (base: number, minutes: number) =>
  new Date(base + minutes * 60_000).toISOString();
