-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · REPOSITORIO: DOCUMENTACIÓN y ACTUALIZACIONES
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema).
--  Requiere supabase_roles.sql.
--  · Ver y descargar: cualquier cuenta aprobada (los marcados «solo personal» únicamente el personal)
--  · Subir y editar fichas: administradores y principal
--  · Eliminar: SOLO el administrador principal
--  La tabla guarda los datos del fichero y su «path»; el fichero vive en el bucket privado «repositorio».
--  Para cambiar de alojamiento solo hay que copiar el bucket y mantener los mismos paths.
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.repo_items (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  seccion      text not null check (seccion in ('documentacion','actualizaciones')),
  titulo       text not null check (char_length(titulo) between 3 and 200),
  descripcion  text check (char_length(descripcion) <= 2000),
  categoria    text check (char_length(categoria) <= 60),     -- Manual, Guía, Ficha… / Firmware, Software, Driver…
  modelo       text check (char_length(modelo) <= 120),
  version      text check (char_length(version) <= 60),
  idioma       text check (char_length(idioma) <= 30),
  fecha        date not null default current_date,            -- fecha del documento / de la versión
  nombre       text not null check (char_length(nombre) between 1 and 200),
  mime         text check (char_length(mime) <= 150),
  size         bigint not null check (size > 0),
  path         text not null unique check (char_length(path) <= 400),
  solo_personal boolean not null default false,
  user_id      uuid references auth.users(id) on delete set null default auth.uid(),
  user_email   text
);
create index if not exists repo_items_sec_idx on public.repo_items(seccion, fecha desc);

create or replace function public.repo_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.user_email := (select email from public.profiles where id = auth.uid());
    if split_part(new.path, '/', 1) <> new.seccion then raise exception 'Ruta de archivo no válida'; end if;
  else  -- al editar no se puede cambiar el fichero ni la sección
    new.seccion := old.seccion; new.path := old.path; new.nombre := old.nombre;
    new.mime := old.mime; new.size := old.size; new.user_id := old.user_id;
    new.user_email := old.user_email; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists repo_bw on public.repo_items;
create trigger repo_bw before insert or update on public.repo_items
  for each row execute function public.repo_before_write();

alter table public.repo_items enable row level security;
drop policy if exists repo_select on public.repo_items;
drop policy if exists repo_insert on public.repo_items;
drop policy if exists repo_update on public.repo_items;
drop policy if exists repo_delete on public.repo_items;
create policy repo_select on public.repo_items for select to authenticated
  using (public.is_approved() and (not solo_personal or public.is_staff()));
create policy repo_insert on public.repo_items for insert to authenticated with check (public.is_admin());
create policy repo_update on public.repo_items for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy repo_delete on public.repo_items for delete to authenticated using (public.is_owner());
grant select, insert, update, delete on public.repo_items to authenticated;

-- ALMACÉN DE ARCHIVOS (Storage): bucket privado «repositorio» ──────────
insert into storage.buckets (id, name, public)
values ('repositorio', 'repositorio', false)
on conflict (id) do update set public = false;
-- (El tamaño máximo por archivo lo marca el plan de Supabase: 50 MB en Free. Ajustable en Storage › Settings.)

create or replace function public.repo_file_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as
$$ select public.is_approved() and exists(select 1 from public.repo_items i
        where i.path = p_name and (not i.solo_personal or public.is_staff())) $$;
revoke all on function public.repo_file_ok(text) from public, anon;
grant execute on function public.repo_file_ok(text) to authenticated;

drop policy if exists repo_files_select on storage.objects;
drop policy if exists repo_files_insert on storage.objects;
drop policy if exists repo_files_delete on storage.objects;
create policy repo_files_select on storage.objects for select to authenticated
  using (bucket_id = 'repositorio' and (public.repo_file_ok(name) or public.is_admin()));
create policy repo_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'repositorio' and public.is_admin() and split_part(name, '/', 1) in ('documentacion','actualizaciones'));
create policy repo_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'repositorio' and public.is_owner());
