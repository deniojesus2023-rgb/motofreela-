-- MotoFreela · Perfil profissional compartilhável: página pública /p/{slug} e eventos sem dado pessoal.

create table public.courier_public_pages (
  courier_id uuid primary key references public.couriers (profile_id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' and slug !~ '--'),
  display_name text not null check (char_length(trim(display_name)) between 2 and 60),
  services text[] not null default array['avulsa', 'turno', 'agendada']
    check (cardinality(services) >= 1 and services <@ array['avulsa', 'turno', 'agendada', 'recorrente']),
  status text not null default 'rascunho' check (status in ('rascunho', 'publicada', 'pausada')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger courier_public_pages_touch before update on public.courier_public_pages
  for each row execute function private.touch_updated_at();

/** Eventos da página (visualização, compartilhamento, leitura do QR, solicitação). Sem IP nem identificação. */
create table public.public_page_events (
  id bigint generated always as identity primary key,
  courier_id uuid not null references public.couriers (profile_id) on delete cascade,
  kind text not null check (kind in ('view', 'share', 'qr_scan', 'request')),
  session_hash text check (session_hash is null or char_length(session_hash) <= 128),
  created_at timestamptz not null default now()
);
create index public_page_events_courier_idx on public.public_page_events (courier_id, created_at desc);
create index public_page_events_dedupe_idx on public.public_page_events (courier_id, kind, session_hash, created_at desc);

alter table public.courier_public_pages enable row level security;
alter table public.public_page_events enable row level security;
-- Escrita só pelas RPCs abaixo. Leitura direta: o próprio parceiro e o admin.
create policy public_pages_read on public.courier_public_pages for select to authenticated
  using (courier_id = (select auth.uid()) or (select private.is_admin()));
create policy public_page_events_admin on public.public_page_events for select to authenticated
  using ((select private.is_admin()));

/** Endereços reservados que não podem virar link de parceiro. */
create or replace function private.slug_reserved(p_slug text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_slug = any (array['admin', 'api', 'app', 'p', 'i', 'login', 'entrar', 'cadastro', 'suporte', 'ajuda',
    'motofreela', 'parceiro', 'parceiros', 'empresa', 'empresas', 'cliente', 'termos', 'privacidade', 'indica']);
$$;

create or replace function private.normalize_slug(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(regexp_replace(lower(coalesce(p, '')), '[^a-z0-9-]+', '-', 'g'), '-{2,}', '-', 'g'));
$$;

/** O link está livre? (usado na checagem em tempo real da tela "Publicar página") */
create or replace function public.slug_available(p_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.normalize_slug(p_slug) ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'
    and not private.slug_reserved(private.normalize_slug(p_slug))
    and not exists (select 1 from public.courier_public_pages
                    where slug = private.normalize_slug(p_slug) and courier_id <> (select auth.uid()));
$$;

/** Cria ou atualiza a página do parceiro logado. Só parceiros aprovados publicam. */
create or replace function public.publish_page(
  p_slug text,
  p_display_name text,
  p_services text[],
  p_status text default 'publicada'
)
returns public.courier_public_pages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text := private.normalize_slug(p_slug);
  pg public.courier_public_pages;
begin
  if not exists (select 1 from public.couriers where profile_id = auth.uid() and status = 'aprovado') then
    raise exception 'Só parceiros aprovados publicam a página' using errcode = '42501';
  end if;
  if p_status not in ('rascunho', 'publicada', 'pausada') then
    raise exception 'Status inválido' using errcode = '22023';
  end if;
  if not public.slug_available(v_slug) then
    raise exception 'Este link não está disponível. Escolha outro.' using errcode = '23505';
  end if;
  insert into public.courier_public_pages (courier_id, slug, display_name, services, status, published_at)
  values (auth.uid(), v_slug, trim(p_display_name), p_services, p_status,
          case when p_status = 'publicada' then now() end)
  on conflict (courier_id) do update set
    slug = excluded.slug, display_name = excluded.display_name, services = excluded.services,
    status = excluded.status,
    published_at = coalesce(public.courier_public_pages.published_at, excluded.published_at)
  returning * into pg;
  return pg;
end $$;

/**
 * Dados públicos da página (sem login). Nunca devolve CPF, telefone, placa, endereço, chave Pix,
 * cidade nem localização. Rascunho/pausada: só o próprio parceiro (pré-visualização) ou o admin.
 */
create or replace function public.public_page(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pg public.courier_public_pages;
  c public.couriers;
  pr public.courier_pricing;
  v_now timestamp := now() at time zone 'America/Sao_Paulo';
  v_until time;
  v_review jsonb;
begin
  select * into pg from public.courier_public_pages where slug = private.normalize_slug(p_slug);
  if pg.courier_id is null then return null; end if;
  if pg.status <> 'publicada' and pg.courier_id is distinct from auth.uid() and not private.is_admin() then
    return null;
  end if;
  select * into c from public.couriers where profile_id = pg.courier_id;
  if c.status <> 'aprovado' and not private.is_admin() and pg.courier_id is distinct from auth.uid() then
    return null;
  end if;
  select * into pr from public.courier_pricing where courier_id = pg.courier_id;

  -- "Disponível hoje até HH:MM": faixa livre de agora na agenda (sem bloqueio nem turno marcado).
  select max(a.end_time) into v_until from public.courier_availability a
  where a.courier_id = pg.courier_id and a.kind = 'disponivel'
    and (a.date = v_now::date or (a.date is null and a.weekday = extract(dow from v_now)::int))
    and v_now::time between a.start_time and a.end_time
    and not exists (select 1 from public.courier_availability b
      where b.courier_id = pg.courier_id and b.kind = 'bloqueado'
        and (b.date = v_now::date or (b.date is null and b.weekday = extract(dow from v_now)::int))
        and v_now::time between b.start_time and b.end_time);

  -- Avaliação em destaque: 5 estrelas com comentário; quem avaliou aparece como empresa ou primeiro nome.
  select jsonb_build_object('comment', r.comment, 'stars', r.stars,
           'author', coalesce(co.trade_name, split_part(p.full_name, ' ', 1)))
  into v_review
  from public.ratings r
  join public.profiles p on p.id = r.from_profile
  left join public.orders o on o.id = r.order_id
  left join public.shifts s on s.id = r.shift_id
  left join public.companies co on co.id = coalesce(o.company_id, s.company_id)
  where r.to_profile = pg.courier_id and r.stars = 5 and nullif(trim(r.comment), '') is not null
  order by r.created_at desc limit 1;

  return jsonb_build_object(
    'courier_id', pg.courier_id,
    'slug', pg.slug,
    'name', pg.display_name,
    'status', pg.status,
    'photo', (select avatar_url from public.profiles where id = pg.courier_id),
    'verified', c.verified_at is not null or c.status = 'aprovado',
    'rating', round(c.rating_avg, 1),
    'rating_count', c.rating_count,
    'services_count', c.deliveries_count,
    'show_rate', c.show_rate,
    'years', c.years_exp,
    'bio', c.bio,
    'available_until', to_char(v_until, 'HH24:MI'),
    'radius_km', coalesce((select (value #>> '{}')::numeric from private.settings where key = 'dispatch_radius_km'), 15),
    'services', (select coalesce(jsonb_agg(x order by ord), '[]'::jsonb) from (
      select 1 ord, jsonb_build_object('id', 'avulsa', 'from', pr.min_delivery) x where 'avulsa' = any (pg.services)
      union all
      select 2, jsonb_build_object('id', 'turno', 'price', pr.shift_price, 'hours', pr.shift_hours,
        'fuel_included', pr.fuel_rule = 'incluso') where 'turno' = any (pg.services) and pr.courier_id is not null
      union all
      select 3, jsonb_build_object('id', 'agendada', 'from', pr.min_delivery) where 'agendada' = any (pg.services)
      union all
      select 4, jsonb_build_object('id', 'recorrente', 'from', pr.min_delivery) where 'recorrente' = any (pg.services)
    ) t),
    'review', v_review,
    'indexable', pg.status = 'publicada'
  );
end $$;

/**
 * Registra um evento da página. `p_session` é um hash (IP + navegador) calculado no servidor da página:
 * a mesma sessão conta uma vez a cada 30 minutos.
 */
create or replace function public.record_page_event(p_slug text, p_kind text, p_session text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_courier uuid;
begin
  if p_kind not in ('view', 'share', 'qr_scan', 'request') then return; end if;
  select courier_id into v_courier from public.courier_public_pages
  where slug = private.normalize_slug(p_slug) and status = 'publicada';
  if v_courier is null or v_courier = auth.uid() then return; end if;
  if p_session is not null and exists (
    select 1 from public.public_page_events where courier_id = v_courier and kind = p_kind
      and session_hash = left(p_session, 128) and created_at > now() - interval '30 minutes') then
    return;
  end if;
  insert into public.public_page_events (courier_id, kind, session_hash) values (v_courier, p_kind, left(p_session, 128));
end $$;

revoke all on function public.slug_available(text) from public, anon;
revoke all on function public.publish_page(text, text, text[], text) from public, anon;
revoke all on function public.public_page(text) from public;
revoke all on function public.record_page_event(text, text, text) from public;
grant execute on function public.slug_available(text) to authenticated;
grant execute on function public.publish_page(text, text, text[], text) to authenticated;
grant execute on function public.public_page(text) to anon, authenticated;
grant execute on function public.record_page_event(text, text, text) to anon, authenticated;
