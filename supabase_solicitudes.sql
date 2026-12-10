-- ══════════════════════════════════════════════════════════════════════
--  ACTUALIZACIÓN · Solicitudes de RMA
--  Si ya ejecutaste supabase_setup.sql antes, ejecuta SOLO este archivo
--  (Supabase → SQL Editor → New query → pegar → Run). Es seguro repetirlo.
-- ══════════════════════════════════════════════════════════════════════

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
