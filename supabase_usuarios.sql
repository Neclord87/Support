-- ════════════════════════════════════════════════════════════════════
--  USUARIOS: eliminar cuentas SOLO el administrador principal + datos de registro
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema).
-- ════════════════════════════════════════════════════════════════════
alter table public.profiles add column if not exists telefono text check (char_length(telefono) <= 40);
alter table public.profiles add column if not exists politica_aceptada_at timestamptz;

-- Al registrarse se guardan también el teléfono y la fecha de aceptación de la política de privacidad
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, nombre, empresa, telefono, politica_aceptada_at)
  values (new.id, new.email,
          left(coalesce(new.raw_user_meta_data->>'nombre',''), 120),
          left(coalesce(new.raw_user_meta_data->>'empresa',''), 160),
          left(coalesce(new.raw_user_meta_data->>'telefono',''), 40),
          case when coalesce(new.raw_user_meta_data->>'politica_aceptada_at','') ~ '^\d{4}-\d{2}-\d{2}T'
               then (new.raw_user_meta_data->>'politica_aceptada_at')::timestamptz end)
  on conflict (id) do nothing;
  return new;
exception when others then
  insert into public.profiles(id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;

-- Eliminar usuarios: solo el administrador principal
create or replace function public.eliminar_usuario(uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal puede eliminar usuarios'; end if;
  if uid = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta'; end if;
  delete from auth.users where id = uid;   -- borra también su perfil, incidencias y solicitudes (cascade)
end $$;
revoke all on function public.eliminar_usuario(uuid) from public, anon;
grant execute on function public.eliminar_usuario(uuid) to authenticated;
