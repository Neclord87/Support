-- ══════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · Configuración de seguridad en Supabase
--  Ejecutar UNA VEZ en: Supabase → SQL Editor → New query → Run
--
--  ⚠ ORDEN: sube primero los archivos nuevos del portal a tu dominio.
--  Al terminar este script, las webs antiguas (que usaban la clave
--  pública sin iniciar sesión) dejarán de poder leer/escribir datos.
--  Es lo que se busca: solo administradores aprobados acceden a RMAs,
--  Calendario y Hojas de claves.
-- ══════════════════════════════════════════════════════════════════════

-- 0) TABLA DE DATOS (si el proyecto es nuevo y aún no existe) ──────────
create table if not exists public.epelsa_data (
  key   text primary key,
  value jsonb,
  ts    timestamptz default now()
);

-- 1) PERFILES ─────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text,
  nombre       text,
  empresa      text,                       -- lo que escribió el usuario al registrarse
  distribuidor text,                       -- distribuidor asignado por el admin (define sus RMAs)
  role         text not null default 'user'    check (role   in ('admin','user')),
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at   timestamptz not null default now()
);

-- Al crear una cuenta se crea su perfil: SIEMPRE usuario normal y pendiente de aprobar
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, nombre, empresa)
  values (new.id, new.email,
          left(coalesce(new.raw_user_meta_data->>'nombre',''), 120),
          left(coalesce(new.raw_user_meta_data->>'empresa',''), 160))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Funciones de ayuda (no se pueden manipular desde el navegador)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles
                where id = auth.uid() and role = 'admin' and status = 'approved');
$$;
create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles
                where id = auth.uid() and status = 'approved');
$$;
-- Clave de comparación: sin acentos, mayúsculas ni signos ("Pesajes García" = "pesajes garcia")
create or replace function public.norm_key(t text) returns text
language sql immutable as $$
  select regexp_replace(
           translate(lower(coalesce(t,'')), 'áéíóúüñàèìòùâêîôûäëïöç', 'aeiouunaeiouaeiouaeioc'),
           '[^a-z0-9]', '', 'g');
$$;

alter table public.profiles enable row level security;
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_admin_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
-- Nadie puede cambiarse a sí mismo el rol/estado: solo un administrador
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 2) DATOS INTERNOS (RMAs, calendario, claves) · SOLO ADMINISTRADORES ──
alter table public.epelsa_data enable row level security;
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='epelsa_data' loop
    execute format('drop policy %I on public.epelsa_data', p.policyname);
  end loop;
end $$;
create policy epelsa_data_admin on public.epelsa_data for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.epelsa_data from anon;
grant select, insert, update, delete on public.epelsa_data to authenticated;   -- (las políticas RLS limitan quién puede qué)

-- 3) "MIS RMAs" PARA DISTRIBUIDORES ───────────────────────────────────
--  El usuario NO lee la tabla: esta función devuelve solo SUS RMAs y solo los
--  campos permitidos (número, estado, modelo, fecha, nº serie y anotaciones).
create or replace function public.mis_rmas() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d text; blob jsonb; arr jsonb;
begin
  if not public.is_approved() then raise exception 'Cuenta no aprobada'; end if;
  select distribuidor into d from public.profiles where id = auth.uid();
  if public.norm_key(d) = '' then return '[]'::jsonb; end if;
  select value into blob from public.epelsa_data where key = 'rma_all';
  if blob is null then return '[]'::jsonb; end if;
  begin
    arr := case jsonb_typeof(blob->'epelsa_rma_data')
             when 'string' then (blob->>'epelsa_rma_data')::jsonb
             else blob->'epelsa_rma_data' end;
  exception when others then return '[]'::jsonb;
  end;
  if arr is null or jsonb_typeof(arr) <> 'array' then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id',            e->'id',
             'fecha_apertura',e->'fecha_apertura',
             'estado',        e->'estado',
             'modelo',        e->'modelo',
             'modelos',       e->'modelos',
             'cantidad',      e->'cantidad',
             'num_serie',     e->'num_serie',
             'anotaciones',   coalesce(e->'anotaciones','[]'::jsonb))
           order by e->>'fecha_apertura' desc, e->>'id' desc)
    from jsonb_array_elements(arr) e
    where public.norm_key(e->>'cliente') = public.norm_key(d)
  ), '[]'::jsonb);
end $$;
revoke all on function public.mis_rmas() from public, anon;
grant execute on function public.mis_rmas() to authenticated;

-- 4) INCIDENCIAS (usuarios aprobados crean y ven las suyas; admin ve todas) ──
create table if not exists public.incidencias (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  user_email   text,
  distribuidor text,
  asunto       text not null check (char_length(asunto) between 3 and 200),
  categoria    text,
  prioridad    text not null default 'Normal' check (prioridad in ('Baja','Normal','Alta','Urgente')),
  modelo       text,
  num_serie    text,
  descripcion  text check (char_length(descripcion) <= 8000),
  estado       text not null default 'Abierta' check (estado in ('Abierta','En curso','Resuelta','Cerrada'))
);
create table if not exists public.incidencia_msgs (
  id            bigint generated always as identity primary key,
  incidencia_id bigint not null references public.incidencias(id) on delete cascade,
  created_at    timestamptz not null default now(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  autor         text,
  es_admin      boolean not null default false,
  texto         text not null check (char_length(texto) between 1 and 8000)
);

-- El servidor fija quién es el autor y el estado inicial (no se puede falsificar)
create or replace function public.incidencias_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select email, distribuidor into p from public.profiles where id = auth.uid();
  new.user_id := auth.uid();
  new.user_email := p.email;
  new.distribuidor := p.distribuidor;
  new.estado := 'Abierta';
  return new;
end $$;
drop trigger if exists incidencias_bi on public.incidencias;
create trigger incidencias_bi before insert on public.incidencias
  for each row execute function public.incidencias_before_ins();

create or replace function public.incidencias_before_upd() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists incidencias_bu on public.incidencias;
create trigger incidencias_bu before update on public.incidencias
  for each row execute function public.incidencias_before_upd();

create or replace function public.incmsgs_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.es_admin := public.is_admin();
  new.autor := (select coalesce(nullif(nombre,''), email) from public.profiles where id = auth.uid());
  update public.incidencias set updated_at = now() where id = new.incidencia_id;
  return new;
end $$;
drop trigger if exists incmsgs_bi on public.incidencia_msgs;
create trigger incmsgs_bi before insert on public.incidencia_msgs
  for each row execute function public.incmsgs_before_ins();

alter table public.incidencias enable row level security;
alter table public.incidencia_msgs enable row level security;
drop policy if exists inc_select on public.incidencias;
drop policy if exists inc_insert on public.incidencias;
drop policy if exists inc_update on public.incidencias;
drop policy if exists inc_delete on public.incidencias;
create policy inc_select on public.incidencias for select to authenticated
  using (public.is_admin() or (user_id = auth.uid() and public.is_approved()));
create policy inc_insert on public.incidencias for insert to authenticated
  with check (public.is_approved());
create policy inc_update on public.incidencias for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy inc_delete on public.incidencias for delete to authenticated
  using (public.is_admin());

drop policy if exists msg_select on public.incidencia_msgs;
drop policy if exists msg_insert on public.incidencia_msgs;
create policy msg_select on public.incidencia_msgs for select to authenticated
  using (public.is_admin() or exists(select 1 from public.incidencias i
         where i.id = incidencia_id and i.user_id = auth.uid() and public.is_approved()));
create policy msg_insert on public.incidencia_msgs for insert to authenticated
  with check (public.is_admin() or (public.is_approved() and exists(select 1 from public.incidencias i
         where i.id = incidencia_id and i.user_id = auth.uid())));

revoke all on public.profiles, public.incidencias, public.incidencia_msgs from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.incidencias to authenticated;
grant select, insert on public.incidencia_msgs to authenticated;

-- 6) SOLICITUDES DE RMA (el distribuidor solicita · el administrador aprueba) ──
create table if not exists public.rma_solicitudes (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  user_email     text,
  distribuidor   text,
  num_serie      text  not null check (char_length(btrim(num_serie)) between 1 and 600),
  modelos        jsonb not null check (jsonb_typeof(modelos) = 'array' and jsonb_array_length(modelos) between 1 and 30),
  contacto       text  check (char_length(contacto) <= 200),
  fallo          text  not null check (char_length(btrim(fallo)) between 3 and 2000),
  descripcion    text  not null check (char_length(btrim(descripcion)) between 3 and 8000),
  archivos       jsonb not null default '[]'::jsonb check (jsonb_typeof(archivos) = 'array' and jsonb_array_length(archivos) <= 3),
  estado         text  not null default 'Pendiente' check (estado in ('Pendiente','Aprobada','Rechazada')),
  motivo_rechazo text,
  rma_id         text,
  resuelta_at    timestamptz
);

-- El servidor fija quién solicita, su distribuidor y el estado inicial (no se puede falsificar)
create or replace function public.solicitudes_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select email, distribuidor into p from public.profiles where id = auth.uid();
  if public.norm_key(p.distribuidor) = '' then
    raise exception 'Tu cuenta aún no tiene un distribuidor asignado. Contacta con Soporte.';
  end if;
  new.user_id := auth.uid();
  new.user_email := p.email;
  new.distribuidor := p.distribuidor;
  new.estado := 'Pendiente';
  new.motivo_rechazo := null; new.rma_id := null; new.resuelta_at := null;
  return new;
end $$;
drop trigger if exists solicitudes_bi on public.rma_solicitudes;
create trigger solicitudes_bi before insert on public.rma_solicitudes
  for each row execute function public.solicitudes_before_ins();

create or replace function public.solicitudes_before_upd() returns trigger
language plpgsql as $$
begin
  if old.estado = 'Pendiente' and new.estado <> 'Pendiente' then new.resuelta_at := now(); end if;
  return new;
end $$;
drop trigger if exists solicitudes_bu on public.rma_solicitudes;
create trigger solicitudes_bu before update on public.rma_solicitudes
  for each row execute function public.solicitudes_before_upd();

alter table public.rma_solicitudes enable row level security;
drop policy if exists sol_select on public.rma_solicitudes;
drop policy if exists sol_insert on public.rma_solicitudes;
drop policy if exists sol_update on public.rma_solicitudes;
drop policy if exists sol_delete on public.rma_solicitudes;
create policy sol_select on public.rma_solicitudes for select to authenticated
  using (public.is_admin() or (user_id = auth.uid() and public.is_approved()));
create policy sol_insert on public.rma_solicitudes for insert to authenticated
  with check (public.is_approved());
create policy sol_update on public.rma_solicitudes for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy sol_delete on public.rma_solicitudes for delete to authenticated
  using (public.is_admin());
revoke all on public.rma_solicitudes from anon;
grant select, insert, update, delete on public.rma_solicitudes to authenticated;

-- Lista de modelos del catálogo (solo nombres) para el desplegable del formulario
create or replace function public.catalogo_modelos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare blob jsonb; cat jsonb;
begin
  if not public.is_approved() then raise exception 'Cuenta no aprobada'; end if;
  select value into blob from public.epelsa_data where key = 'rma_all';
  if blob is null then return '[]'::jsonb; end if;
  begin
    cat := case jsonb_typeof(blob->'epelsa_rma_catalog')
             when 'string' then (blob->>'epelsa_rma_catalog')::jsonb
             else blob->'epelsa_rma_catalog' end;
  exception when others then return '[]'::jsonb;
  end;
  if cat is null or jsonb_typeof(cat->'modelos') <> 'array' then return '[]'::jsonb; end if;
  return cat->'modelos';
end $$;
revoke all on function public.catalogo_modelos() from public, anon;
grant execute on function public.catalogo_modelos() to authenticated;

-- 5) TU CUENTA DE ADMINISTRADOR ───────────────────────────────────────
--  a) Abre el portal y regístrate con tu correo (y confirma el email si te lo pide).
--  b) Cambia el correo de abajo por el tuyo y ejecuta SOLO estas líneas:
--
-- update public.profiles set role = 'admin', status = 'approved'
--  where email = 'TU_CORREO@EJEMPLO.COM';
--
--  A partir de ahí apruebas al resto desde el portal → Usuarios.
create or replace function public.eliminar_usuario(uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede eliminar usuarios'; end if;
  if uid = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta'; end if;
  delete from auth.users where id = uid;   -- borra también su perfil, incidencias y solicitudes (cascade)
end $$;
revoke all on function public.eliminar_usuario(uuid) from public, anon;
grant execute on function public.eliminar_usuario(uuid) to authenticated;
