-- Permite a un ADMIN eliminar usuarios (cuenta de acceso + perfil).
-- Ejecutar una vez en Supabase > SQL Editor. Se puede repetir sin problema.
create or replace function public.eliminar_usuario(uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal puede eliminar usuarios'; end if;
  if uid = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta'; end if;
  delete from auth.users where id = uid;   -- borra también su perfil, incidencias y solicitudes (cascade)
end $$;
revoke all on function public.eliminar_usuario(uuid) from public, anon;
grant execute on function public.eliminar_usuario(uuid) to authenticated;
