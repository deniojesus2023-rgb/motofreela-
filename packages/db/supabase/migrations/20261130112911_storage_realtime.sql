-- MotoFreela · 0005 · Storage e Realtime

-- ─── Buckets ────────────────────────────────────────────────────────────────
-- documentos: CNH, CRLV e selfie. Privado; leitura só por URL assinada.
-- comprovantes: foto da entrega. Privado.
-- avatars: foto de perfil. Público.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('documentos', 'documentos', false, 8388608, array['image/jpeg', 'image/png', 'image/heic', 'application/pdf']),
  ('comprovantes', 'comprovantes', false, 8388608, array['image/jpeg', 'image/png', 'image/heic']),
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Caminho: documentos/{courier_id}/{arquivo}
create policy documentos_owner_rw on storage.objects for all to authenticated
  using (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'documentos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy documentos_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'documentos' and (select private.has_admin_role('operacao', 'suporte')));

-- Caminho: comprovantes/{order_id}/{arquivo}
create policy comprovantes_courier_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'comprovantes' and exists (
    select 1 from public.orders o
    where o.id::text = (storage.foldername(name))[1] and o.courier_id = (select auth.uid()) and o.status = 'em_transito'
  )
);
create policy comprovantes_read on storage.objects for select to authenticated using (
  bucket_id = 'comprovantes' and exists (
    select 1 from public.orders o where o.id::text = (storage.foldername(name))[1] and private.can_see_order(o.id)
  )
);

-- Caminho: avatars/{user_id}/{arquivo}
create policy avatars_owner_write on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ─── Realtime (respeita RLS) ────────────────────────────────────────────────
alter publication supabase_realtime add table
  public.orders, public.order_events, public.order_offers, public.shifts,
  public.messages, public.couriers, public.notifications;

-- Envia a linha antiga completa nos updates (útil para animar mudanças de status).
alter table public.orders replica identity full;
alter table public.couriers replica identity full;
