-- ════════════════════════════════════════════════════════════════════
--  INCIDENCIAS v3 · flujo de estados, turnos de respuesta, reaperturas
--  Ejecutar en Supabase → SQL Editor DESPUÉS de supabase_incidencias.sql (repetible).
--  · Estados: Pendiente (esperando a Soporte) · Por confirmar · Resuelto (final)
--  · El distribuidor solo puede escribir cuando Soporte ha respondido (y la incidencia no está cerrada)
--  · Responden y cambian estado/prioridad: técnicos, administradores y principal. Eliminar: solo el principal
--  · Categoría y nº de serie obligatorios; el distribuidor no fija la prioridad
--  · Reabrir una incidencia cerrada/resuelta crea una NUEVA incidencia enlazada
-- ════════════════════════════════════════════════════════════════════

-- 1) ESTADOS Y CATEGORÍAS ───────────────────────────────────────────
alter table public.incidencias drop constraint if exists incidencias_estado_check;
update public.incidencias set estado = case estado
  when 'Abierta' then 'Pendiente' when 'Escalada a I+D' then 'Pendiente'
  when 'En curso' then 'Por confirmar' when 'Pendiente de confirmar' then 'Por confirmar'
  when 'Resuelta' then 'Resuelto' when 'Cerrada' then 'Resuelto' else estado end;
alter table public.incidencias add constraint incidencias_estado_check
  check (estado in ('Pendiente','Por confirmar','Resuelto'));
alter table public.incidencias alter column estado set default 'Pendiente';
-- la prioridad pasa a calcularse sola por antigüedad (SLA) en la pantalla; se admite 'Crítica'
alter table public.incidencias drop constraint if exists incidencias_prioridad_check;
update public.incidencias set prioridad = 'Normal' where prioridad = 'Urgente';

update public.incidencias set categoria = case categoria
  when 'Avería de equipo' then 'Hardware' when 'Software / actualización' then 'Software'
  when 'Consulta técnica' then 'Consulta' when 'Etiquetas y plantillas' then 'Etiquetas' when 'Otro' then 'Otros'
  else categoria end
where categoria in ('Avería de equipo','Software / actualización','Consulta técnica','Etiquetas y plantillas','Otro');
alter table public.incidencias drop constraint if exists incidencias_categoria_check;
alter table public.incidencias add constraint incidencias_categoria_check
  check (categoria is null or categoria in ('Consulta','Hardware','Software','Etiquetas','Otros')) not valid;

alter table public.incidencias add column if not exists reabierta_de bigint references public.incidencias(id) on delete set null;

-- 2) PERMISOS: el personal (también técnicos) responde; solo el principal elimina ──
drop policy if exists inc_update on public.incidencias;
create policy inc_update on public.incidencias for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists inc_delete on public.incidencias;
create policy inc_delete on public.incidencias for delete to authenticated using (public.is_owner());

drop policy if exists msg_insert on public.incidencia_msgs;
create policy msg_insert on public.incidencia_msgs for insert to authenticated
  with check (public.is_staff() or (public.is_approved() and exists(select 1 from public.incidencias i
         where i.id = incidencia_id and i.user_id = auth.uid())));

drop policy if exists adj_insert on public.incidencia_adjuntos;
create policy adj_insert on public.incidencia_adjuntos for insert to authenticated
  with check (public.is_staff() or (exists(select 1 from public.incidencias i where i.id = incidencia_id and i.user_id = auth.uid() and public.is_approved())));

create or replace function public.inc_file_ok(p_name text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare iid bigint;
begin
  if split_part(p_name, '/', 1) !~ '^[0-9]{1,15}$' then return false; end if;
  iid := split_part(p_name, '/', 1)::bigint;
  if p_write then
    return public.is_staff() or exists(select 1 from public.incidencias i where i.id = iid and i.user_id = auth.uid() and public.is_approved());
  end if;
  return public.is_staff() or exists(select 1 from public.incidencias i where i.id = iid and i.user_id = auth.uid() and public.is_approved());
end $$;

-- 3) ALTA DE INCIDENCIA: validaciones y prioridad solo para el personal ──────
create or replace function public.incidencias_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if coalesce(current_setting('portal.reabrir', true), '') = '1' then   -- viene de reabrir_incidencia()
    new.estado := 'Pendiente'; return new;
  end if;
  select email, distribuidor into p from public.profiles where id = auth.uid();
  new.user_id := auth.uid();
  new.user_email := p.email;
  new.distribuidor := p.distribuidor;
  new.estado := 'Pendiente';
  new.reabierta_de := null;
  if not public.is_staff() then new.prioridad := 'Normal'; end if;
  if coalesce(new.rma_id, '') <> '' and not public.is_staff() and not public._rma_es_de(new.rma_id, p.distribuidor) then
    new.rma_id := null;
  end if;
  if btrim(coalesce(new.num_serie, '')) = '' then raise exception 'El nº de serie es obligatorio'; end if;
  if coalesce(new.categoria, '') not in ('Consulta','Hardware','Software','Etiquetas','Otros') then raise exception 'Elige una categoría'; end if;
  return new;
end $$;

-- El técnico solo puede cambiar estado, prioridad y RMA enlazado (el resto se conserva)
create or replace function public.incidencias_before_upd() returns trigger
language plpgsql as $$
begin
  if public.is_staff() and not public.is_admin() then
    new.asunto := old.asunto; new.categoria := old.categoria; new.modelo := old.modelo; new.num_serie := old.num_serie;
    new.descripcion := old.descripcion; new.user_id := old.user_id; new.user_email := old.user_email;
    new.distribuidor := old.distribuidor; new.created_at := old.created_at; new.reabierta_de := old.reabierta_de;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 4) TURNOS DE RESPUESTA ────────────────────────────────────────────
create or replace function public.incmsgs_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text; ult boolean;
begin
  new.user_id := auth.uid();
  new.es_admin := public.is_staff();
  new.interna := coalesce(new.interna, false) and public.is_staff();
  new.autor := (select coalesce(nullif(nombre,''), email) from public.profiles where id = auth.uid());
  select estado into st from public.incidencias where id = new.incidencia_id;
  if not public.is_staff() then
    if st in ('Resuelto') then raise exception 'La incidencia está cerrada: reábrela para continuar'; end if;
    select m.es_admin into ult from public.incidencia_msgs m
      where m.incidencia_id = new.incidencia_id and not coalesce(m.interna, false)
      order by m.created_at desc, m.id desc limit 1;
    if ult is distinct from true then raise exception 'Debes esperar la respuesta de Soporte antes de escribir de nuevo'; end if;
    update public.incidencias set updated_at = now(), estado = 'Pendiente' where id = new.incidencia_id;   -- vuelve a pendiente de respuesta
  else
    update public.incidencias set updated_at = now() where id = new.incidencia_id;
  end if;
  return new;
end $$;

-- No avisar al distribuidor de cambios de estado que provoca él mismo
do $outer$
begin
  if to_regprocedure('public.av_inc_estado()') is not null then
    execute $fn$
create or replace function public.av_inc_estado() returns trigger
language plpgsql security definer set search_path = public as $b$
begin
  begin
    if new.estado is distinct from old.estado and auth.uid() is distinct from new.user_id and public._ev('inc_estado') then
      perform public._send_mail(array[new.user_email], 'Tu incidencia #' || new.id || ' ahora está: ' || new.estado,
        public._mail_html('Tu incidencia #' || new.id || ' → ' || new.estado,
          '<p><b>' || public._h(new.asunto) || '</b></p><p>Estado: ' || public._h(old.estado) || ' → <b>' || public._h(new.estado) || '</b></p>', 'Ver la incidencia'));
    end if;
  exception when others then null; end;
  return new;
end $b$;
$fn$;
  end if;
end $outer$;

-- 5) REABRIR: crea una incidencia NUEVA con el mismo modelo, nº de serie y datos ──
create or replace function public.reabrir_incidencia(p_id bigint, p_motivo text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare o record; nid bigint; ex bigint;
begin
  select * into o from public.incidencias where id = p_id;
  if not found then raise exception 'Incidencia no encontrada'; end if;
  if not (public.is_staff() or (o.user_id = auth.uid() and public.is_approved())) then raise exception 'Sin permiso'; end if;
  if o.estado not in ('Resuelto') then raise exception 'Solo se pueden reabrir incidencias resueltas'; end if;
  select id into ex from public.incidencias where reabierta_de = p_id and estado not in ('Resuelto') limit 1;
  if ex is not null then raise exception 'Ya existe una reapertura en curso: la incidencia #%', ex; end if;
  perform set_config('portal.reabrir', '1', true);
  insert into public.incidencias(user_id, user_email, distribuidor, asunto, categoria, prioridad, modelo, num_serie, descripcion, rma_id, reabierta_de)
  values (o.user_id, o.user_email, o.distribuidor, left('Reapertura de #' || o.id || ' · ' || o.asunto, 200), o.categoria, o.prioridad,
          o.modelo, o.num_serie,
          left(coalesce(nullif(btrim(p_motivo), ''), '(sin motivo indicado)') || E'\n\n— Reabierta desde la incidencia #' || o.id, 8000),
          o.rma_id, o.id)
  returning id into nid;
  perform set_config('portal.reabrir', '', true);
  return nid;
end $$;
revoke all on function public.reabrir_incidencia(bigint, text) from public, anon;
grant execute on function public.reabrir_incidencia(bigint, text) to authenticated;
