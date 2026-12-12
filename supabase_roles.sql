-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · NIVELES DE ACCESO + REGISTRO DE ACTIVIDAD
--  Ejecutar UNA vez en Supabase > SQL Editor (se puede repetir sin problema).
--  ORDEN RECOMENDADO: 1) sube los archivos nuevos a GitHub  2) ejecuta este script
--                     3) ejecuta el bloque "PASO FINAL" con TU correo.
--
--  Niveles:
--    owner  ★ Administrador principal  (solo UNO; solo se concede desde aquí, nunca desde la web)
--    admin    Administrador            (edita; sin PIN, con botón «Modo edición»)
--    tech     Técnico                  (ve todo como un administrador, pero NO edita ni elimina)
--    user     Usuario / distribuidor   (Incidencias, Mis RMAs, Solicitar RMA)
-- ════════════════════════════════════════════════════════════════════

-- 1) ROLES ───────────────────────────────────────────────────────────
do $$ declare c record; begin
  for c in select conname from pg_constraint
           where conrelid = 'public.profiles'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%role%' loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.profiles
  add constraint profiles_role_check check (role in ('owner','admin','tech','user'));
-- Solo puede existir UN administrador principal
create unique index if not exists profiles_un_owner on public.profiles ((role)) where role = 'owner';

-- Funciones de ayuda
--   is_admin() = puede ESCRIBIR (owner + admin) · is_staff() = puede VER todo (owner + admin + tech)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles
                where id = auth.uid() and role in ('owner','admin') and status = 'approved');
$$;
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles
                where id = auth.uid() and role = 'owner' and status = 'approved');
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles
                where id = auth.uid() and role in ('owner','admin','tech') and status = 'approved');
$$;

-- 2) LECTURA PARA EL TÉCNICO (la escritura sigue siendo solo de owner/admin) ──
grant select, insert, update, delete on public.epelsa_data to authenticated;   -- necesario en proyectos nuevos de Supabase
drop policy if exists epelsa_data_staff_read on public.epelsa_data;
create policy epelsa_data_staff_read on public.epelsa_data for select to authenticated
  using (public.is_staff());

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());

drop policy if exists inc_select on public.incidencias;
create policy inc_select on public.incidencias for select to authenticated
  using (public.is_staff() or (user_id = auth.uid() and public.is_approved()));

drop policy if exists msg_select on public.incidencia_msgs;
create policy msg_select on public.incidencia_msgs for select to authenticated
  using (public.is_staff() or exists(select 1 from public.incidencias i
         where i.id = incidencia_id and i.user_id = auth.uid() and public.is_approved()));

drop policy if exists sol_select on public.rma_solicitudes;
create policy sol_select on public.rma_solicitudes for select to authenticated
  using (public.is_staff() or (user_id = auth.uid() and public.is_approved()));

-- 3) REGLAS SOBRE QUIÉN PUEDE CAMBIAR ROLES (el servidor las impone, no la web) ──
alter table public.profiles add column if not exists departamento text check (char_length(departamento) <= 60);
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;            -- SQL Editor / mantenimiento
  if old.role = 'owner' and (new.role <> old.role or new.status <> old.status) then
    raise exception 'El administrador principal no se puede modificar';
  end if;
  if new.role = 'owner' and old.role <> 'owner' then
    raise exception 'El rango de administrador principal solo se concede desde la base de datos';
  end if;
  if new.role <> old.role and (new.role = 'admin' or old.role = 'admin') and not public.is_owner() then
    raise exception 'Solo el administrador principal puede conceder o retirar el rol de administrador';
  end if;
  if old.role = 'admin' and not public.is_owner() and old.id <> auth.uid()
     and (new.status <> old.status or new.distribuidor is distinct from old.distribuidor
          or new.departamento is distinct from old.departamento) then
    raise exception 'Solo el administrador principal puede modificar a otros administradores';
  end if;
  if old.id = auth.uid() and (new.role <> old.role or new.status <> old.status) then
    raise exception 'No puedes cambiar tu propio rol o estado';
  end if;
  if new.role in ('tech','admin') and coalesce(btrim(new.departamento),'') = ''
     and (new.role is distinct from old.role or (new.status = 'approved' and old.status is distinct from 'approved')) then
    raise exception 'Elige el departamento del empleado antes de asignar el rol o aprobarlo';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_bu on public.profiles;
create trigger profiles_guard_bu before update on public.profiles
  for each row execute function public.profiles_guard();

-- Eliminar usuarios: nunca al principal; a un administrador solo el principal
create or replace function public.eliminar_usuario(uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare r text;
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal puede eliminar usuarios'; end if;
  if uid = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta'; end if;
  select role into r from public.profiles where id = uid;
  if r = 'owner' then raise exception 'El administrador principal no se puede eliminar'; end if;
  if r = 'admin' and not public.is_owner() then
    raise exception 'Solo el administrador principal puede eliminar a un administrador';
  end if;
  delete from auth.users where id = uid;   -- borra también su perfil, incidencias y solicitudes (cascade)
end $$;
revoke all on function public.eliminar_usuario(uuid) from public, anon;
grant execute on function public.eliminar_usuario(uuid) to authenticated;

-- 4) REGISTRO DE ACTIVIDAD (solo lo ve el administrador principal) ─────
create table if not exists public.actividad (
  id         bigint generated always as identity primary key,
  ts         timestamptz not null default now(),
  user_id    uuid,
  user_email text,
  user_role  text,
  app        text not null,
  accion     text not null,
  detalle    jsonb
);
create index if not exists actividad_ts on public.actividad (ts desc);
alter table public.actividad enable row level security;
drop policy if exists act_select on public.actividad;
create policy act_select on public.actividad for select to authenticated using (public.is_owner());
revoke all on public.actividad from anon, authenticated;
grant select on public.actividad to authenticated;     -- (RLS: solo el principal ve filas)

-- Escritura interna (nunca falla la operación original si el registro falla)
create or replace function public._audit(p_app text, p_accion text, p_det jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select email, role into p from public.profiles where id = auth.uid();
  insert into public.actividad(user_id, user_email, user_role, app, accion, detalle)
  values (auth.uid(), case when auth.uid() is null then 'sistema' else p.email end, p.role,
          left(p_app, 60), left(p_accion, 240), p_det);
exception when others then null;
end $$;
revoke all on function public._audit(text, text, jsonb) from public, anon, authenticated;

-- Eventos que envía la web (activar modo edición, exportaciones…)
create or replace function public.log_actividad(p_app text, p_accion text, p_detalle jsonb default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return; end if;
  perform public._audit(p_app, p_accion,
          case when p_detalle is not null and length(p_detalle::text) <= 4000 then p_detalle end);
end $$;
revoke all on function public.log_actividad(text, text, jsonb) from public, anon;
grant execute on function public.log_actividad(text, text, jsonb) to authenticated;

-- El principal puede borrar entradas antiguas (mínimo 30 días)
create or replace function public.purgar_actividad(dias int) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal'; end if;
  if dias < 30 then raise exception 'Mínimo 30 días'; end if;
  delete from public.actividad where ts < now() - make_interval(days => dias);
  get diagnostics n = row_count;
  perform public._audit('Registro', 'Registro purgado (más de ' || dias || ' días)', jsonb_build_object('filas', n));
  return n;
end $$;
revoke all on function public.purgar_actividad(int) from public, anon;
grant execute on function public.purgar_actividad(int) to authenticated;

-- 5) DETECCIÓN AUTOMÁTICA DE CAMBIOS EN LOS DATOS ────────────────────
create or replace function public._unwrap(v jsonb) returns jsonb
language plpgsql immutable as $$
begin
  if v is null then return null; end if;
  if jsonb_typeof(v) = 'string' then return (v #>> '{}')::jsonb; end if;
  return v;
exception when others then return null;
end $$;

-- Texto corto para identificar un registro (sin datos sensibles como contraseñas)
create or replace function public._lbl(e jsonb) returns text
language sql immutable as $$
  select left(coalesce(string_agg(x.v, ' · ' order by x.o), ''), 140) from (
    select o, e->>k as v
    from unnest(array['id','ID_Orden','cliente','Nombre','nombre','name','modelo','title','titulo','date','fecha','tipo','type','user','estado'])
         with ordinality as t(k, o)
    where jsonb_typeof(e->k) in ('string','number') and coalesce(e->>k,'') <> ''
    order by o limit 3
  ) x;
$$;

-- Compara dos listas de registros (por su campo identificador) y anota lo creado/modificado/eliminado
create or replace function public._audit_diff(p_app text, p_obj text, p_old jsonb, p_new jsonb, p_idk text) returns void
language plpgsql security definer set search_path = public as $$
declare r record; campos text[]; n int := 0; tot int := 0; lim int := 20; det jsonb;
begin
  if p_new is null or jsonb_typeof(p_new) <> 'array' then return; end if;
  if p_old is null or jsonb_typeof(p_old) <> 'array' then p_old := '[]'::jsonb; end if;
  for r in
    select coalesce(nw.id, od.id) as id, nw.e as ne, od.e as oe
    from (select e->>p_idk as id, e from jsonb_array_elements(p_new) e) nw
    full join (select e->>p_idk as id, e from jsonb_array_elements(p_old) e) od on nw.id = od.id
    where nw.e is distinct from od.e
  loop
    tot := tot + 1;
    if n >= lim then continue; end if;
    n := n + 1;
    if r.oe is null then
      perform public._audit(p_app, p_obj || ' creado', jsonb_build_object('id', r.id, 'resumen', public._lbl(r.ne)));
    elsif r.ne is null then
      perform public._audit(p_app, p_obj || ' eliminado', jsonb_build_object('id', r.id, 'resumen', public._lbl(r.oe)));
    else
      select array_agg(k order by k) into campos from (
        select key as k from jsonb_each(r.ne)
        union select key from jsonb_each(r.oe)) f
      where (r.ne -> k) is distinct from (r.oe -> k);
      det := jsonb_build_object('id', r.id, 'resumen', public._lbl(r.ne), 'campos', to_jsonb(coalesce(campos, '{}')));
      if (r.ne->>'estado') is distinct from (r.oe->>'estado') then
        det := det || jsonb_build_object('estado', jsonb_build_object('de', r.oe->>'estado', 'a', r.ne->>'estado'));
      end if;
      perform public._audit(p_app, p_obj || ' modificado', det);
    end if;
  end loop;
  if tot > n then
    perform public._audit(p_app, '… y ' || (tot - n) || ' cambios más en ' || lower(p_obj), null);
  end if;
end $$;
revoke all on function public._audit_diff(text, text, jsonb, jsonb, text) from public, anon, authenticated;

create or replace function public.epelsa_data_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare ov jsonb; nv jsonb; k text; t text;
begin
  begin
    ov := case when tg_op = 'UPDATE' then old.value else null end;
    nv := new.value;
    if ov is not distinct from nv then return new; end if;
    if new.key = 'rma_all' and jsonb_typeof(nv) = 'object' then
      perform public._audit_diff('RMAs', 'RMA', public._unwrap(ov -> 'epelsa_rma_data'), public._unwrap(nv -> 'epelsa_rma_data'), 'id');
      if (ov -> 'epelsa_rma_catalog') is distinct from (nv -> 'epelsa_rma_catalog') then
        perform public._audit('RMAs', 'Catálogo de distribuidores/modelos modificado', null);
      end if;
    elsif new.key = 'epelsa_cal_events' then
      perform public._audit_diff('Calendario', 'Solicitud/evento', public._unwrap(ov), public._unwrap(nv), 'id');
    elsif new.key = 'epelsa_cal_users' then
      perform public._audit_diff('Calendario', 'Empleado', public._unwrap(ov), public._unwrap(nv), 'id');
    elsif new.key = 'epelsa_cal_holidays' then
      perform public._audit_diff('Calendario', 'Festivo', public._unwrap(ov), public._unwrap(nv), 'id');
    elsif new.key = 'algo_all' and jsonb_typeof(nv) = 'object' then
      for t in select key from jsonb_each(nv) where jsonb_typeof(value) = 'array' loop
        perform public._audit_diff('Passwords', 'Registro ' || t, ov -> t, nv -> t, 'ID_Orden');
      end loop;
    elsif new.key like '%pin%' then
      null;
    else
      perform public._audit('Datos', 'Clave «' || new.key || '» modificada', null);
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists epelsa_data_audit_t on public.epelsa_data;
create trigger epelsa_data_audit_t after insert or update on public.epelsa_data
  for each row execute function public.epelsa_data_audit();

-- Usuarios: cambios de rol / estado / distribuidor y eliminaciones
create or replace function public.profiles_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare ch jsonb := '{}'::jsonb;
begin
  begin
    if tg_op = 'UPDATE' then
      if auth.uid() is null or auth.uid() = old.id and new.role = old.role and new.status = old.status then return new; end if;
      if new.role is distinct from old.role then ch := ch || jsonb_build_object('rol', jsonb_build_object('de', old.role, 'a', new.role)); end if;
      if new.status is distinct from old.status then ch := ch || jsonb_build_object('estado', jsonb_build_object('de', old.status, 'a', new.status)); end if;
      if new.distribuidor is distinct from old.distribuidor then ch := ch || jsonb_build_object('distribuidor', jsonb_build_object('de', old.distribuidor, 'a', new.distribuidor)); end if;
      if ch <> '{}'::jsonb then
        perform public._audit('Usuarios', 'Usuario modificado', jsonb_build_object('usuario', new.email, 'cambios', ch));
      end if;
    elsif tg_op = 'DELETE' then
      perform public._audit('Usuarios', 'Usuario eliminado', jsonb_build_object('usuario', old.email, 'rol', old.role));
    end if;
  exception when others then null;
  end;
  return coalesce(new, old);
end $$;
drop trigger if exists profiles_audit_t on public.profiles;
create trigger profiles_audit_t after update or delete on public.profiles
  for each row execute function public.profiles_audit();

-- Incidencias: cambios de estado y eliminaciones (hechos por el personal)
create or replace function public.incidencias_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'UPDATE' and new.estado is distinct from old.estado then
      perform public._audit('Incidencias', 'Estado de incidencia cambiado',
        jsonb_build_object('id', new.id, 'asunto', new.asunto, 'estado', jsonb_build_object('de', old.estado, 'a', new.estado)));
    elsif tg_op = 'DELETE' then
      perform public._audit('Incidencias', 'Incidencia eliminada', jsonb_build_object('id', old.id, 'asunto', old.asunto, 'usuario', old.user_email));
    end if;
  exception when others then null;
  end;
  return coalesce(new, old);
end $$;
drop trigger if exists incidencias_audit_t on public.incidencias;
create trigger incidencias_audit_t after update or delete on public.incidencias
  for each row execute function public.incidencias_audit();

-- Solicitudes de RMA: aprobadas / rechazadas
create or replace function public.solicitudes_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.estado is distinct from old.estado then
      perform public._audit('Solicitudes RMA', 'Solicitud ' || lower(new.estado),
        jsonb_build_object('id', new.id, 'distribuidor', new.distribuidor, 'rma', new.rma_id, 'motivo_rechazo', new.motivo_rechazo));
    end if;
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists solicitudes_audit_t on public.rma_solicitudes;
create trigger solicitudes_audit_t after update on public.rma_solicitudes
  for each row execute function public.solicitudes_audit();

-- 6) LIMPIEZA: los PIN ya no se usan (y no deben quedar legibles para el técnico) ──
delete from public.epelsa_data where key in ('epelsa_cal_pin', 'algo_pin');
update public.epelsa_data set value = value - 'epelsa_rma_pin' where key = 'rma_all' and value ? 'epelsa_rma_pin';

-- ════════════════════════════════════════════════════════════════════
--  PASO FINAL · ejecuta SOLO este bloque aparte, cambiando el correo por el TUYO.
--  Te convierte en ★ Administrador principal (solo puede haber uno).
-- ════════════════════════════════════════════════════════════════════
-- update public.profiles set role = 'owner', status = 'approved' where email = 'tu_correo@ejemplo.com';
--
--  Para crear un Técnico (o cualquier nivel) normalmente se hace desde la web (Usuarios).
--  Para traspasar el rango principal a otra persona en el futuro:
--    update public.profiles set role = 'admin' where role = 'owner';
--    update public.profiles set role = 'owner' where email = 'nuevo@ejemplo.com';
