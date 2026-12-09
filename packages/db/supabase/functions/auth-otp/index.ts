// MotoFreela · Edge Function auth-otp
// Login por código de 6 dígitos no celular, para os três perfis.
//   POST { action: "send", phone }                    → gera o código (SMS real só com SMS_LIVE=true)
//   POST { action: "verify", phone, code, role? }     → confere e devolve a sessão do Supabase
//   POST { action: "delete" } + Authorization Bearer  → LGPD: anonimiza e bloqueia a conta
// Sem SMS_LIVE, só telefones de teste (private.settings.otp_test_phones) recebem `dev_code` na resposta;
// os demais são recusados até o SMS real ser ligado.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SMS_LIVE = Deno.env.get('SMS_LIVE') === 'true';
const SYNTHETIC_DOMAIN = 'telefone.motofreela.app';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

const fail = (message: string, status = 400, code = 'erro') =>
  json({ error: { code, message } }, status);

const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** "(31) 99812-4410" → "+5531998124410" */
function normalizePhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let d = input.replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.length !== 11 || d[2] !== '9' || d[0] === '0') return null;
  return `+55${d}`;
}

/** MessagingProvider: SMS real via Twilio quando SMS_LIVE=true. */
async function sendSms(to: string, body: string): Promise<void> {
  const sid = Deno.env.get('TWILIO_ACCOUNT_SID');
  const token = Deno.env.get('TWILIO_AUTH_TOKEN');
  const service = Deno.env.get('TWILIO_MESSAGE_SERVICE_SID');
  if (!sid || !token || !service) throw new Error('Twilio não configurado');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: to, MessagingServiceSid: service, Body: body }),
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}`);
}

const randomPassword = () => `${crypto.randomUUID()}${crypto.randomUUID()}`;

async function handleSend(phone: string) {
  // Sem SMS real, o código só volta na resposta para os telefones de teste (private.settings.otp_test_phones).
  // Para os demais, recusa: devolver o código deixaria qualquer um entrar na conta de outra pessoa.
  let testPhone = false;
  if (!SMS_LIVE) {
    const { data } = await admin.rpc('otp_test_phone', { p_phone: phone });
    testPhone = data === true;
    if (!testPhone)
      return fail(
        'O login por SMS ainda não está liberado. Tente mais tarde.',
        503,
        'sms_indisponivel',
      );
  }
  const { data: code, error } = await admin.rpc('otp_issue', { p_phone: phone });
  if (error) return fail(error.message, 429, 'limite');
  const { data: existing } = await admin.rpc('profile_id_by_phone', { p_phone: phone });
  if (SMS_LIVE) {
    try {
      await sendSms(phone, `Seu código MotoFreela é ${code}. Não compartilhe com ninguém.`);
    } catch (e) {
      console.error('sms', e);
      return fail('Não conseguimos enviar o SMS agora. Tente de novo.', 502, 'sms');
    }
  }
  return json({
    sent: true,
    channel: SMS_LIVE ? 'sms' : 'teste',
    existing: Boolean(existing),
    dev_code: !SMS_LIVE && testPhone ? code : undefined,
  });
}

async function handleVerify(phone: string, code: unknown, role: unknown) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code))
    return fail('Digite os 6 números.', 400, 'invalido');
  const { data: check, error } = await admin.rpc('otp_consume', { p_phone: phone, p_code: code });
  if (error) return fail('Erro ao conferir o código.', 500);
  if (check === 'invalido') return fail('Código incorreto. Tente de novo.', 400, 'invalido');
  if (check === 'expirado') return fail('Código expirado. Peça um novo.', 400, 'expirado');
  if (check === 'bloqueado')
    return fail('Muitas tentativas. Peça um novo código.', 429, 'bloqueado');

  const password = randomPassword();
  const email = `${phone.slice(1)}@${SYNTHETIC_DOMAIN}`;
  const { data: existingId } = await admin.rpc('profile_id_by_phone', { p_phone: phone });
  let isNew = false;

  if (existingId) {
    const { error: upd } = await admin.auth.admin.updateUserById(existingId as string, {
      email,
      email_confirm: true,
      password,
    });
    if (upd) return fail('Não foi possível entrar agora.', 500);
  } else {
    const r = role === 'motoboy' || role === 'empresa_membro' ? role : 'cliente';
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      password,
      user_metadata: { role: r, full_name: '' },
    });
    if (cErr || !created.user) return fail('Não foi possível criar a conta.', 500);
    const { error: aErr } = await admin.rpc('attach_phone', {
      p_user: created.user.id,
      p_phone: phone,
      p_role: r,
    });
    if (aErr) return fail('Não foi possível criar a conta.', 500);
    isNew = true;
  }

  const anon = createClient(SUPABASE_URL, ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signed, error: sErr } = await anon.auth.signInWithPassword({ email, password });
  if (sErr || !signed.session) return fail('Não foi possível entrar agora.', 500);
  return json({
    is_new: isNew,
    session: {
      access_token: signed.session.access_token,
      refresh_token: signed.session.refresh_token,
    },
  });
}

async function handleDelete(req: Request) {
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!jwt) return fail('Faça login primeiro.', 401);
  const { data: who, error } = await admin.auth.getUser(jwt);
  if (error || !who.user) return fail('Sessão inválida.', 401);
  const asUser = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${jwt}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: dErr } = await asUser.rpc('delete_my_account');
  if (dErr) return fail(dErr.message, 409, 'em_andamento');
  // LGPD: a foto de perfil fica num bucket público; apaga os arquivos da pasta da pessoa.
  const { data: files } = await admin.storage.from('avatars').list(who.user.id);
  if (files?.length)
    await admin.storage.from('avatars').remove(files.map((f) => `${who.user.id}/${f.name}`));
  await admin.auth.admin.updateUserById(who.user.id, {
    email: `excluida-${who.user.id}@${SYNTHETIC_DOMAIN}`,
    password: randomPassword(),
    ban_duration: '876000h',
    user_metadata: {},
  });
  return json({ deleted: true });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Método não permitido', 405);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail('JSON inválido');
  }
  if (body.action === 'delete') return handleDelete(req);
  const phone = normalizePhone(body.phone);
  if (!phone) return fail('Informe um celular válido com DDD.', 400, 'telefone');
  if (body.action === 'send') return handleSend(phone);
  if (body.action === 'verify') return handleVerify(phone, body.code, body.role);
  return fail('Ação desconhecida');
});
