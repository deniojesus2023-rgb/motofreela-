// Cliente mínimo da API (PostgREST) para testes de ponta a ponta contra um banco de TESTE local.
// Nunca aponte para produção: o script recusa qualquer URL que não seja localhost.
import { createHmac, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const API = process.env.MF_API ?? 'http://localhost:55433';
export const SECRET =
  process.env.MF_JWT_SECRET ?? 'super-secret-jwt-token-with-at-least-32-characters-long';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(API))
  throw new Error(`Só roda contra banco local: ${API}`);

const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export function token(sub, claims = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = b64({
    sub,
    role: 'authenticated',
    aud: 'authenticated',
    iat: now,
    exp: now + 3600 * 6,
    ...claims,
  });
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const sig = createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
export const ANON = (() => {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ role: 'anon', iat: 1, exp: 9999999999 });
  return `${head}.${body}.${createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url')}`;
})();

export class ApiError extends Error {
  constructor(status, body, what) {
    super(`${what}: ${status} ${body?.message ?? JSON.stringify(body)}`);
    this.status = status;
    this.body = body;
  }
}

export function as(jwt) {
  const h = (extra = {}) => ({
    Authorization: `Bearer ${jwt}`,
    'Content-Type': 'application/json',
    ...extra,
  });
  const go = async (method, path, body, extra) => {
    const r = await fetch(`${API}${path}`, {
      method,
      headers: h(extra),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const t = await r.text();
    const j = t ? JSON.parse(t) : null;
    if (!r.ok) throw new ApiError(r.status, j, `${method} ${path.split('?')[0]}`);
    return j;
  };
  return {
    rpc: (fn, args = {}) => go('POST', `/rpc/${fn}`, args),
    get: (table, q = '') => go('GET', `/${table}?${q}`),
    insert: (table, row) => go('POST', `/${table}`, row, { Prefer: 'return=representation' }),
    update: (table, q, patch) =>
      go('PATCH', `/${table}?${q}`, patch, { Prefer: 'return=representation' }),
    remove: (table, q) =>
      go('DELETE', `/${table}?${q}`, undefined, { Prefer: 'return=representation' }),
  };
}

/** SQL como superusuário, só para preparar o cenário (o que o Supabase Auth faria). */
export function sql(q) {
  return execFileSync(
    'psql',
    [
      '-h',
      'localhost',
      '-p',
      process.env.MF_PGPORT ?? '55432',
      '-U',
      'supabase_admin',
      '-d',
      'postgres',
      '-At',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      q,
    ],
    {
      env: { ...process.env, PGPASSWORD: 'postgres' },
      encoding: 'utf8',
    },
  ).trim();
}

/** Cria a conta como o login por SMS faria (auth.users → perfil via gatilho). */
export function signupUser({ phone, role = 'cliente', name }) {
  const id = randomUUID();
  sql(`insert into auth.users (id, aud, role, phone, phone_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at)
       values ('${id}', 'authenticated', 'authenticated', '${phone.replace('+', '')}', now(), '${JSON.stringify({ role, full_name: name ?? '' })}', '{}', now(), now())`);
  return id;
}
export function claimsFor(id) {
  const [role, admin] = sql(
    `select role, coalesce(admin_role::text,'') from public.profiles where id='${id}'`,
  ).split('|');
  return { user_role: role, ...(admin ? { admin_role: admin } : {}) };
}
export const login = (id) => as(token(id, claimsFor(id)));

// Relatório
const results = [];
export async function step(name, fn) {
  const t0 = performance.now();
  try {
    const v = await fn();
    results.push({ name, ok: true, ms: Math.round(performance.now() - t0) });
    console.log(
      `  ✔ ${name}${v !== undefined && v !== null && typeof v !== 'object' ? ` · ${v}` : ''}`,
    );
    return v;
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log(`  ✘ ${name}\n      ${e.message}`);
    return undefined;
  }
}
export function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function expectError(p, re) {
  try {
    await p;
  } catch (e) {
    if (re && !re.test(e.message)) throw new Error(`erro inesperado: ${e.message}`);
    return e.message.replace(/^.*?: \d+ /, '');
  }
  throw new Error('deveria ter sido recusado');
}
export function summary() {
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passos ok`);
  if (bad.length) {
    console.log('Falhas:');
    for (const b of bad) console.log(` - ${b.name}: ${b.err}`);
  }
  return bad.length;
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
