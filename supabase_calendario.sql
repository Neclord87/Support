-- ════════════════════════════════════════════════════════════════════
--  CALENDARIO · peticiones de vacaciones / asuntos propios con aprobación
--  Ejecutar en Supabase → SQL Editor (se puede repetir sin riesgo).
--  Requiere haber ejecutado antes supabase_setup.sql, supabase_roles.sql y supabase_avisos.sql
--  Quién puede qué:
--    · Personal (propietario, admin, técnico): crea peticiones y las ve.
--    · Administradores (admin / propietario): aprueban o rechazan.
-- ════════════════════════════════════════════════════════════════════
create table if not exists public.cal_peticiones (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid(),
  user_email   text,
  nombre       text,
  tipo         text not null check (tipo in ('vacaciones','asunto','medica')),
  inicio       date not null,
  fin          date not null,
  horas        numeric check (horas is null or (horas > 0 and horas <= 24)),
  notas        text check (char_length(notas) <= 500),
  estado       text not null default 'Pendiente' check (estado in ('Pendiente','Aprobada','Rechazada')),
  motivo       text check (char_length(motivo) <= 300),
  created_at   timestamptz not null default now(),
  resuelta_at  timestamptz,
  resuelta_por text
);
create index if not exists cal_peticiones_estado_idx on public.cal_peticiones(estado, created_at desc);

create or replace function public.cal_pet_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select email, nombre into p from public.profiles where id = auth.uid();
  new.user_id := auth.uid();
  new.user_email := p.email;
  new.nombre := coalesce(nullif(trim(coalesce(new.nombre, '')), ''), nullif(p.nombre, ''), p.email);
  new.estado := 'Pendiente'; new.motivo := null; new.resuelta_at := null; new.resuelta_por := null;
  new.created_at := now();
  if new.fin < new.inicio then raise exception 'La fecha fin no puede ser anterior al inicio'; end if;
  if new.tipo <> 'vacaciones' then new.fin := new.inicio; end if;
  if new.tipo <> 'vacaciones' and new.horas is null then new.horas := 1; end if;
  if new.tipo = 'vacaciones' then new.horas := null; end if;
  return new;
end $$;
drop trigger if exists cal_pet_bi on public.cal_peticiones;
create trigger cal_pet_bi before insert on public.cal_peticiones for each row execute function public.cal_pet_before_ins();

-- Al resolver: solo cambian estado y motivo; se anota quién y cuándo
create or replace function public.cal_pet_before_upd() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.estado <> 'Pendiente' then raise exception 'Esta petición ya está resuelta'; end if;
  new.user_id := old.user_id; new.user_email := old.user_email; new.nombre := old.nombre;
  new.tipo := old.tipo; new.inicio := old.inicio; new.fin := old.fin; new.horas := old.horas;
  new.notas := old.notas; new.created_at := old.created_at;
  new.resuelta_at := now();
  new.resuelta_por := (select coalesce(nullif(nombre, ''), email) from public.profiles where id = auth.uid());
  return new;
end $$;
drop trigger if exists cal_pet_bu on public.cal_peticiones;
create trigger cal_pet_bu before update on public.cal_peticiones for each row execute function public.cal_pet_before_upd();

alter table public.cal_peticiones enable row level security;
drop policy if exists calpet_select on public.cal_peticiones;
drop policy if exists calpet_insert on public.cal_peticiones;
drop policy if exists calpet_update on public.cal_peticiones;
drop policy if exists calpet_delete on public.cal_peticiones;
create policy calpet_select on public.cal_peticiones for select to authenticated using (public.is_staff());
create policy calpet_insert on public.cal_peticiones for insert to authenticated with check (public.is_staff());
create policy calpet_update on public.cal_peticiones for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy calpet_delete on public.cal_peticiones for delete to authenticated
  using (public.is_admin() or (user_id = auth.uid() and estado = 'Pendiente'));
revoke all on public.cal_peticiones from anon;
grant select, insert, update, delete on public.cal_peticiones to authenticated;

-- Resumen del panel de inicio (añade las peticiones del calendario)
create or replace function public.resumen_portal() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare arr jsonb; ab int := 0; ob int := 0; ce int := 0; viejos int := 0; tot int := 0; e jsonb; f date;
begin
  if not public.is_staff() then raise exception 'Sin permiso'; end if;
  arr := public._unwrap((select value from public.epelsa_data where key = 'rma_all') -> 'epelsa_rma_data');
  if arr is not null and jsonb_typeof(arr) = 'array' then
    for e in select * from jsonb_array_elements(arr) loop
      tot := tot + 1;
      case e->>'estado' when 'Abierto' then ab := ab + 1; when 'En observación' then ob := ob + 1; when 'Cerrado' then ce := ce + 1; else null; end case;
      if (e->>'estado') is distinct from 'Cerrado' then
        begin f := (e->>'fecha_apertura')::date; if f < current_date - 30 then viejos := viejos + 1; end if;
        exception when others then null; end;
      end if;
    end loop;
  end if;
  return jsonb_build_object(
    'rmas_total', tot, 'rmas_abiertos', ab, 'rmas_observacion', ob, 'rmas_cerrados', ce, 'rmas_antiguos', viejos,
    'inc_sin_responder', (select count(*) from public.incidencias where estado = 'Abierta'),
    'inc_en_curso',      (select count(*) from public.incidencias where estado = 'En curso'),
    'solicitudes',       (select count(*) from public.rma_solicitudes where estado = 'Pendiente'),
    'cuentas',           (select count(*) from public.profiles where status = 'pending'),
    'cal_pendientes',    (select count(*) from public.cal_peticiones where estado = 'Pendiente'),
    'cal_vacaciones',    (select count(*) from public.cal_peticiones where estado = 'Pendiente' and tipo = 'vacaciones'));
end $$;
revoke all on function public.resumen_portal() from public, anon;
grant execute on function public.resumen_portal() to authenticated;
