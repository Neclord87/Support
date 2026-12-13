-- ════════════════════════════════════════════════════════════════════
--  INCIDENCIAS v4 · asignación a personal, historial y registro con estadísticas
--  Ejecutar en Supabase → SQL Editor DESPUÉS de supabase_incidencias2.sql (repetible).
--  · Cada incidencia puede asignarse a un administrador o empleado (se la «toma» o la asigna un admin)
--  · Se guarda quién la abrió el trabajo (asignó) y quién la resolvió (cerró), con fecha
--  · Historial de acciones (asignada, reasignada, liberada, cambios de estado) para el Registro de incidencias
--  · El usuario ve quién lleva su incidencia y quién la resolvió; el historial completo solo lo ve el personal
-- ════════════════════════════════════════════════════════════════════

alter table public.incidencias add column if not exists asignado_a      uuid references public.profiles(id) on delete set null;
alter table public.incidencias add column if not exists asignado_nombre text;
alter table public.incidencias add column if not exists asignado_at     timestamptz;
alter table public.incidencias add column if not exists cerrado_por     uuid references public.profiles(id) on delete set null;
alter table public.incidencias add column if not exists cerrado_nombre  text;
alter table public.incidencias add column if not exists cerrado_at      timestamptz;
create index if not exists incidencias_asig_idx on public.incidencias(asignado_a) where asignado_a is not null;

-- Historial (solo lo escribe el servidor; lo lee el personal)
create table if not exists public.incidencia_hist (
  id            bigint generated always as identity primary key,
  incidencia_id bigint not null references public.incidencias(id) on delete cascade,
  created_at    timestamptz not null default now(),
  user_id       uuid,
  nombre        text,
  accion        text not null check (accion in ('asignada','reasignada','liberada','estado')),
  detalle       text
);
create index if not exists incidencia_hist_inc_idx on public.incidencia_hist(incidencia_id, id);
alter table public.incidencia_hist enable row level security;
drop policy if exists hist_select on public.incidencia_hist;
create policy hist_select on public.incidencia_hist for select to authenticated using (public.is_staff());
revoke all on public.incidencia_hist from anon, authenticated;
grant select on public.incidencia_hist to authenticated;

create or replace function public._nombre_de(u uuid) returns text
language sql stable security definer set search_path = public as
$$ select coalesce(nullif(nombre, ''), email) from public.profiles where id = u $$;
revoke all on function public._nombre_de(uuid) from public, anon, authenticated;

-- Actualización: el servidor controla asignación y cierre (no se pueden falsificar desde la web)
create or replace function public.incidencias_before_upd() returns trigger
language plpgsql security definer set search_path = public as $$
declare yo text := public._nombre_de(auth.uid());
begin
  if public.is_staff() and not public.is_admin() then
    new.asunto := old.asunto; new.categoria := old.categoria; new.modelo := old.modelo; new.num_serie := old.num_serie;
    new.descripcion := old.descripcion; new.user_id := old.user_id; new.user_email := old.user_email;
    new.distribuidor := old.distribuidor; new.created_at := old.created_at; new.reabierta_de := old.reabierta_de;
  end if;
  if coalesce(current_setting('portal.asig', true), '') <> '1' then
    new.asignado_a := old.asignado_a; new.asignado_nombre := old.asignado_nombre; new.asignado_at := old.asignado_at;
  end if;
  new.cerrado_por := old.cerrado_por; new.cerrado_nombre := old.cerrado_nombre; new.cerrado_at := old.cerrado_at;
  if new.estado is distinct from old.estado then
    insert into public.incidencia_hist(incidencia_id, user_id, nombre, accion, detalle)
      values (new.id, auth.uid(), yo, 'estado', old.estado || ' → ' || new.estado);
    if new.estado = 'Resuelto' then
      new.cerrado_por := auth.uid(); new.cerrado_nombre := yo; new.cerrado_at := now();
      if new.asignado_a is null and public.is_staff() then          -- quien la resuelve se queda como responsable
        new.asignado_a := auth.uid(); new.asignado_nombre := yo; new.asignado_at := now();
        insert into public.incidencia_hist(incidencia_id, user_id, nombre, accion, detalle)
          values (new.id, auth.uid(), yo, 'asignada', 'Al resolverla');
      end if;
    elsif old.estado = 'Resuelto' then
      new.cerrado_por := null; new.cerrado_nombre := null; new.cerrado_at := null;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Asignar / liberar / reasignar (atómico: si dos la toman a la vez, solo una gana)
create or replace function public.incidencia_asignar(p_id bigint, p_a uuid default auth.uid()) returns void
language plpgsql security definer set search_path = public as $$
declare i record; yo uuid := auth.uid(); nm text;
begin
  if not public.is_staff() then raise exception 'Solo el personal puede asignar incidencias'; end if;
  select * into i from public.incidencias where id = p_id for update;
  if not found then raise exception 'Incidencia no encontrada'; end if;
  if i.estado = 'Resuelto' then raise exception 'La incidencia ya está resuelta'; end if;
  perform set_config('portal.asig', '1', true);
  if p_a is null then                                        -- liberar
    if i.asignado_a is null then return; end if;
    if i.asignado_a <> yo and not public.is_admin() then raise exception 'Solo quien la lleva o un administrador puede liberarla'; end if;
    update public.incidencias set asignado_a = null, asignado_nombre = null, asignado_at = null where id = p_id;
    insert into public.incidencia_hist(incidencia_id, user_id, nombre, accion, detalle)
      values (p_id, yo, public._nombre_de(yo), 'liberada', 'Estaba con ' || coalesce(i.asignado_nombre, '—'));
  else
    if not public._es_personal(p_a) then raise exception 'Solo se puede asignar a personal de soporte'; end if;
    if p_a <> yo and not public.is_admin() then raise exception 'Solo un administrador puede asignar a otra persona'; end if;
    if i.asignado_a = p_a then return; end if;
    if i.asignado_a is not null and i.asignado_a <> yo and not public.is_admin() then
      raise exception 'Ya la lleva %', coalesce(i.asignado_nombre, 'otra persona');
    end if;
    nm := public._nombre_de(p_a);
    update public.incidencias set asignado_a = p_a, asignado_nombre = nm, asignado_at = now() where id = p_id;
    insert into public.incidencia_hist(incidencia_id, user_id, nombre, accion, detalle)
      values (p_id, yo, public._nombre_de(yo), case when i.asignado_a is null then 'asignada' else 'reasignada' end,
              case when i.asignado_a is null then nm else coalesce(i.asignado_nombre, '—') || ' → ' || nm end);
  end if;
  perform set_config('portal.asig', '', true);
end $$;
revoke all on function public.incidencia_asignar(bigint, uuid) from public, anon;
grant execute on function public.incidencia_asignar(bigint, uuid) to authenticated;

-- Lista de personal para el desplegable «Asignar a…»
create or replace function public.incidencias_personal() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_staff() then coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nombre', coalesce(nullif(nombre, ''), email), 'rol', role) order by coalesce(nullif(nombre, ''), email))
    from public.profiles where role in ('owner','admin','tech') and status = 'approved'), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.incidencias_personal() from public, anon;
grant execute on function public.incidencias_personal() to authenticated;

-- Si el personal responde (mensaje visible) a una incidencia sin responsable, se la queda
create or replace function public.incmsgs_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text; ult boolean; yo text;
begin
  new.user_id := auth.uid();
  new.es_admin := public.is_staff();
  new.interna := coalesce(new.interna, false) and public.is_staff();
  yo := (select coalesce(nullif(nombre,''), email) from public.profiles where id = auth.uid());
  new.autor := yo;
  select estado into st from public.incidencias where id = new.incidencia_id;
  if not public.is_staff() then
    if st in ('Resuelto') then raise exception 'La incidencia está cerrada: reábrela para continuar'; end if;
    select m.es_admin into ult from public.incidencia_msgs m
      where m.incidencia_id = new.incidencia_id and not coalesce(m.interna, false)
      order by m.created_at desc, m.id desc limit 1;
    if ult is distinct from true then raise exception 'Debes esperar la respuesta de Soporte antes de escribir de nuevo'; end if;
    update public.incidencias set updated_at = now(), estado = 'Pendiente' where id = new.incidencia_id;
  else
    perform set_config('portal.asig', '1', true);
    update public.incidencias set updated_at = now(),
      asignado_a      = case when new.interna or asignado_a is not null or estado = 'Resuelto' then asignado_a else auth.uid() end,
      asignado_nombre = case when new.interna or asignado_a is not null or estado = 'Resuelto' then asignado_nombre else yo end,
      asignado_at     = case when new.interna or asignado_a is not null or estado = 'Resuelto' then asignado_at else now() end
    where id = new.incidencia_id;
    perform set_config('portal.asig', '', true);
    if not new.interna and exists(select 1 from public.incidencias where id = new.incidencia_id and asignado_a = auth.uid() and asignado_at > now() - interval '2 seconds') then
      insert into public.incidencia_hist(incidencia_id, user_id, nombre, accion, detalle)
        values (new.incidencia_id, auth.uid(), yo, 'asignada', 'Al responder');
    end if;
  end if;
  return new;
end $$;
