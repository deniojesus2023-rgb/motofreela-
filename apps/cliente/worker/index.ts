/**
 * Cloudflare Worker do app cliente: gera no servidor a página pública /p/{slug} (19a) e trata o
 * link de indicação /i/{código}. Todo o resto vem dos arquivos estáticos do app (ASSETS).
 */
import { renderNotFound, renderPublicPage, type PublicPageData } from './page';

interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_KEY: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

const html = (body: string, status: number, extra: Record<string, string> = {}) =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });

async function rpc(env: Env, fn: string, args: Record<string, unknown>) {
  return fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_KEY,
      Authorization: `Bearer ${env.SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
}

/** Identificador da visita sem dado pessoal: hash de IP + navegador + dia (não sai do servidor). */
async function sessionHash(req: Request): Promise<string> {
  const ip = req.headers.get('CF-Connecting-IP') ?? req.headers.get('X-Forwarded-For') ?? '';
  const ua = req.headers.get('User-Agent') ?? '';
  const day = new Date().toISOString().slice(0, 10);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${ua}|${day}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|embed/i;

async function publicPage(req: Request, env: Env, ctx: Ctx, slug: string): Promise<Response> {
  const url = new URL(req.url);
  const r = await rpc(env, 'public_page', { p_slug: slug });
  const data = r.ok ? ((await r.json()) as PublicPageData | null) : null;
  if (!data) return html(renderNotFound(url.origin), 404, { 'X-Robots-Tag': 'noindex' });

  // Contagem: robôs e prévias de link não contam; a mesma visita conta 1x a cada 30 min (no banco).
  if (!BOT.test(req.headers.get('User-Agent') ?? '')) {
    ctx.waitUntil(
      sessionHash(req).then(async (h) => {
        await rpc(env, 'record_page_event', { p_slug: slug, p_kind: 'view', p_session: h });
        if (url.searchParams.get('src') === 'qr') {
          await rpc(env, 'record_page_event', { p_slug: slug, p_kind: 'qr_scan', p_session: h });
        }
      }),
    );
  }
  return html(renderPublicPage(data, url.origin), 200, {
    'X-Robots-Tag': data.indexable ? 'index, follow' : 'noindex, nofollow',
  });
}

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url);
    const page = /^\/p\/([a-z0-9-]{3,40})\/?$/.exec(url.pathname);
    if (page && req.method === 'GET') return publicPage(req, env, ctx, page[1]!);

    // Link de indicação: guarda o código por 30 dias e leva ao cadastro.
    const ref = /^\/i\/([A-Za-z]{2,10}-[2-9A-Za-z]{3})\/?$/.exec(url.pathname);
    if (ref) {
      const code = ref[1]!.toUpperCase();
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/?ref=${encodeURIComponent(code)}`,
          'Set-Cookie': `mf_ref=${code}; Max-Age=${30 * 86400}; Path=/; Secure; SameSite=Lax`,
          'Cache-Control': 'no-store',
        },
      });
    }
    return env.ASSETS.fetch(req);
  },
};
