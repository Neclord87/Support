-- ════════════════════════════════════════════════════════════════════
--  CHAT v3 · borrar conversaciones (libera espacio) y notas de voz
--  Ejecutar en Supabase → SQL Editor DESPUÉS de supabase_chat2.sql (repetible).
--  · Cualquiera de los dos participantes puede borrar la conversación COMPLETA
--    (mensajes + archivos adjuntos + notas de voz). Se borra para ambos.
-- ════════════════════════════════════════════════════════════════════

-- 1) Borrar la conversación: mensajes en cascada
create or replace function public.chat_borrar(p_conv bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved() then raise exception 'Cuenta no aprobada'; end if;
  if not exists(select 1 from public.chat_conv where id = p_conv and auth.uid() in (a, b)) then
    raise exception 'Conversación no encontrada';
  end if;
  delete from public.chat_conv where id = p_conv;       -- chat_mensajes se borra en cascada
end $$;
revoke all on function public.chat_borrar(bigint) from public, anon;
grant execute on function public.chat_borrar(bigint) to authenticated;

-- 2) Los participantes pueden borrar los archivos de SU conversación (antes solo el principal)
drop policy if exists chat_files_delete on storage.objects;
create policy chat_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat' and public.is_approved() and case when split_part(name, '/', 1) ~ '^[0-9]+$' then
    exists(select 1 from public.chat_conv c where c.id = split_part(name, '/', 1)::bigint and auth.uid() in (c.a, c.b)) else false end);
