-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · AVISOS POR EMAIL + RESUMEN DEL PANEL DE INICIO
--  Ejecutar UNA vez en Supabase > SQL Editor (se puede repetir sin problema).
--  Requiere haber ejecutado antes supabase_roles.sql.
--  Después, el ★ administrador principal configura el servicio de correo desde
--  el portal: tarjeta «Avisos por email».
-- ════════════════════════════════════════════════════════════════════

create extension if not exists pg_net;      -- envío HTTP asíncrono desde la base de datos

-- 1) CONFIGURACIÓN (nadie la lee directamente: solo las funciones de abajo) ──
create table if not exists public.portal_config (
  id   int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb
);
alter table public.portal_config enable row level security;     -- sin políticas = cerrada
revoke all on public.portal_config from anon, authenticated;
insert into public.portal_config(id, data) values (1, '{}'::jsonb) on conflict (id) do nothing;

create or replace function public._cfg() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select data from public.portal_config where id = 1), '{}'::jsonb);
$$;
revoke all on function public._cfg() from public, anon, authenticated;

-- Lectura para el principal (la clave API NUNCA se devuelve)
create or replace function public.avisos_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c jsonb;
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal'; end if;
  c := public._cfg();
  return (c - 'api_key') || jsonb_build_object('tiene_clave', coalesce(c->>'api_key','') <> '');
end $$;
revoke all on function public.avisos_get() from public, anon;
grant execute on function public.avisos_get() to authenticated;

-- Guardado: si api_key viene vacía se conserva la que ya había
create or replace function public.avisos_set(cfg jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare cur jsonb; nw jsonb;
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal'; end if;
  cur := public._cfg();
  nw := jsonb_build_object(
    'activo',        coalesce((cfg->>'activo')::boolean, (cur->>'activo')::boolean, false),
    'proveedor',     case when coalesce(cfg->>'proveedor', cur->>'proveedor') in ('brevo','resend') then coalesce(cfg->>'proveedor', cur->>'proveedor') else 'brevo' end,
    'from_email',    left(coalesce(cfg->>'from_email', cur->>'from_email', ''), 200),
    'from_name',     left(coalesce(nullif(coalesce(cfg->>'from_name', cur->>'from_name'),''), 'Soporte Grupo Epelsa'), 120),
    'portal_url',    left(coalesce(cfg->>'portal_url', cur->>'portal_url', ''), 300),
    'destinatarios', case when cfg ? 'destinatarios'
                          then coalesce((select jsonb_agg(distinct lower(btrim(x))) from jsonb_array_elements_text(cfg->'destinatarios') x
                                         where x ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'), '[]'::jsonb)
                          else coalesce(cur->'destinatarios', '[]'::jsonb) end,
    'eventos',       coalesce(cfg->'eventos', cur->'eventos', '{}'::jsonb),
    'api_key',       case when coalesce(cfg->>'api_key','') <> '' then left(cfg->>'api_key', 400) else coalesce(cur->>'api_key','') end
  );
  update public.portal_config set data = nw where id = 1;
  perform public._audit('Avisos', 'Configuración de avisos por email modificada',
          jsonb_build_object('activo', nw->'activo', 'proveedor', nw->'proveedor'));
end $$;
revoke all on function public.avisos_set(jsonb) from public, anon;
grant execute on function public.avisos_set(jsonb) to authenticated;

-- 2) ENVÍO ───────────────────────────────────────────────────────────
create or replace function public._h(t text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(replace(coalesce(t,''),'&','&amp;'),'<','&lt;'),'>','&gt;'),'"','&quot;'),'''','&#39;');
$$;

-- Plantilla sencilla y compatible con todos los clientes de correo
create or replace function public._mail_html(titulo text, cuerpo text, boton text default null) returns text
language plpgsql stable security definer set search_path = public as $$
declare url text := coalesce(public._cfg()->>'portal_url','');
begin
  return '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;color:#1e293b">'
    || '<div style="background:#1e3a8a;color:#fff;padding:14px 20px;border-radius:10px 10px 0 0;font-weight:700;font-size:15px">GRUPO EPELSA · Portal de Soporte</div>'
    || '<div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 10px 10px;font-size:14px;line-height:1.55">'
    || '<h2 style="margin:0 0 12px;font-size:18px;color:#1e3a8a">' || public._h(titulo) || '</h2>' || cuerpo
    || case when url <> '' then '<p style="margin:20px 0 4px"><a href="' || public._h(url) || '" style="background:#2563eb;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;display:inline-block">'
         || public._h(coalesce(boton,'Abrir el portal')) || '</a></p>' else '' end
    || '<p style="margin:18px 0 0;font-size:11px;color:#94a3b8">Este es un aviso automático del Portal de Soporte. No respondas a este correo.</p>'
    || '</div></div>';
end $$;
revoke all on function public._mail_html(text, text, text) from public, anon, authenticated;

create or replace function public._send_mail(p_to text[], p_subject text, p_html text, p_force boolean default false) returns bigint
language plpgsql security definer set search_path = public as $$
declare c jsonb := public._cfg(); k text := coalesce(c->>'api_key',''); fe text := coalesce(c->>'from_email',''); fn text := coalesce(nullif(c->>'from_name',''),'Soporte Grupo Epelsa');
        dest jsonb; rid bigint;
begin
  if not p_force and coalesce((c->>'activo')::boolean, false) is not true then return null; end if;
  if k = '' or fe = '' or p_to is null or cardinality(p_to) = 0 then return null; end if;
  select coalesce(jsonb_agg(distinct lower(x)), '[]'::jsonb) into dest from unnest(p_to) x where x is not null and x <> '';
  if dest = '[]'::jsonb then return null; end if;
  if c->>'proveedor' = 'resend' then
    select net.http_post(url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Content-Type', 'application/json'),
      body := jsonb_build_object('from', fn || ' <' || fe || '>', 'to', dest, 'subject', p_subject, 'html', p_html)) into rid;
  else
    select net.http_post(url := 'https://api.brevo.com/v3/smtp/email',
      headers := jsonb_build_object('api-key', k, 'Content-Type', 'application/json', 'accept', 'application/json'),
      body := jsonb_build_object('sender', jsonb_build_object('name', fn, 'email', fe),
              'to', (select jsonb_agg(jsonb_build_object('email', x)) from jsonb_array_elements_text(dest) x),
              'subject', p_subject, 'htmlContent', p_html)) into rid;
  end if;
  return rid;
exception when others then return null;
end $$;
revoke all on function public._send_mail(text[], text, text, boolean) from public, anon, authenticated;

-- ¿Está activado este tipo de aviso? (por defecto, sí)
create or replace function public._ev(p_ev text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((public._cfg() #>> array['eventos', p_ev])::boolean, true)
         and coalesce((public._cfg()->>'activo')::boolean, false);
$$;
revoke all on function public._ev(text) from public, anon, authenticated;

create or replace function public._staff_mails() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array(select jsonb_array_elements_text(coalesce(public._cfg()->'destinatarios','[]'::jsonb))), '{}');
$$;
revoke all on function public._staff_mails() from public, anon, authenticated;

-- Prueba: envía un correo de ejemplo (aunque los avisos estén desactivados)
create or replace function public.avisos_test(p_to text) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal'; end if;
  if p_to !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Correo no válido'; end if;
  return public._send_mail(array[p_to], 'Prueba de avisos · Portal de Soporte',
    public._mail_html('Los avisos por email funcionan ✔', '<p>Si lees esto, la configuración del correo es correcta. A partir de ahora recibirás los avisos del portal en esta dirección.</p>'), true);
end $$;
revoke all on function public.avisos_test(text) from public, anon;
grant execute on function public.avisos_test(text) to authenticated;

-- Estado de los últimos envíos (para diagnosticar: 200/201/202 = enviado, 4xx = error de clave/remitente)
create or replace function public.avisos_ultimos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner() then raise exception 'Solo el administrador principal'; end if;
  return coalesce((select jsonb_agg(x order by x.id desc) from (
      select id, status_code, left(coalesce(content, error_msg, ''), 300) as respuesta, created
      from net._http_response order by id desc limit 10) x), '[]'::jsonb);
exception when others then return '[]'::jsonb;
end $$;
revoke all on function public.avisos_ultimos() from public, anon;
grant execute on function public.avisos_ultimos() to authenticated;

-- 3) DISPARADORES (todos protegidos: si falla el correo, la operación original sigue) ──
-- Nueva incidencia → personal
create or replace function public.av_inc_new() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if public._ev('inc_nueva') then
      perform public._send_mail(public._staff_mails(), 'Nueva incidencia #' || new.id || ' · ' || left(new.asunto, 80),
        public._mail_html('Nueva incidencia #' || new.id,
          '<p><b>' || public._h(new.asunto) || '</b></p><p style="color:#475569">' || public._h(coalesce(new.distribuidor, new.user_email)) ||
          ' · Prioridad: <b>' || public._h(new.prioridad) || '</b>' ||
          case when coalesce(new.modelo,'') <> '' then ' · ' || public._h(new.modelo) else '' end || '</p>' ||
          '<p style="background:#f1f5f9;padding:10px 12px;border-radius:8px;white-space:pre-wrap">' || public._h(left(new.descripcion, 600)) || '</p>',
          'Ver la incidencia'));
    end if;
  exception when others then null; end;
  return new;
end $$;
drop trigger if exists av_inc_new_t on public.incidencias;
create trigger av_inc_new_t after insert on public.incidencias for each row execute function public.av_inc_new();

-- Mensaje en una incidencia: de soporte → usuario · del usuario → personal
create or replace function public.av_inc_msg() returns trigger
language plpgsql security definer set search_path = public as $$
declare i record;
begin
  begin
    select id, asunto, user_email into i from public.incidencias where id = new.incidencia_id;
    if new.es_admin then
      if public._ev('inc_respuesta_soporte') then
        perform public._send_mail(array[i.user_email], 'Respuesta a tu incidencia #' || i.id,
          public._mail_html('Soporte ha respondido a tu incidencia #' || i.id,
            '<p style="color:#475569"><b>' || public._h(i.asunto) || '</b></p><p style="background:#f1f5f9;padding:10px 12px;border-radius:8px;white-space:pre-wrap">' ||
            public._h(left(new.texto, 800)) || '</p>', 'Abrir la conversación'));
      end if;
    elsif public._ev('inc_respuesta_usuario') then
      perform public._send_mail(public._staff_mails(), 'Nueva respuesta en la incidencia #' || i.id,
        public._mail_html('Respuesta en la incidencia #' || i.id,
          '<p style="color:#475569"><b>' || public._h(i.asunto) || '</b><br>' || public._h(coalesce(new.autor, '')) || ' ha escrito:</p>' ||
          '<p style="background:#f1f5f9;padding:10px 12px;border-radius:8px;white-space:pre-wrap">' || public._h(left(new.texto, 800)) || '</p>', 'Ver la incidencia'));
    end if;
  exception when others then null; end;
  return new;
end $$;
drop trigger if exists av_inc_msg_t on public.incidencia_msgs;
create trigger av_inc_msg_t after insert on public.incidencia_msgs for each row execute function public.av_inc_msg();

-- Cambio de estado de la incidencia → usuario
create or replace function public.av_inc_estado() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if new.estado is distinct from old.estado and auth.uid() is distinct from new.user_id and public._ev('inc_estado') then
      perform public._send_mail(array[new.user_email], 'Tu incidencia #' || new.id || ' ahora está: ' || new.estado,
        public._mail_html('Tu incidencia #' || new.id || ' → ' || new.estado,
          '<p><b>' || public._h(new.asunto) || '</b></p><p>Estado: ' || public._h(old.estado) || ' → <b>' || public._h(new.estado) || '</b></p>', 'Ver la incidencia'));
    end if;
  exception when others then null; end;
  return new;
end $$;
drop trigger if exists av_inc_estado_t on public.incidencias;
create trigger av_inc_estado_t after update on public.incidencias for each row execute function public.av_inc_estado();

-- Solicitudes de RMA: nueva → personal · resuelta → distribuidor
create or replace function public.av_sol() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      if public._ev('sol_nueva') then
        perform public._send_mail(public._staff_mails(), 'Nueva solicitud de RMA · ' || coalesce(new.distribuidor, new.user_email),
          public._mail_html('Nueva solicitud de RMA',
            '<p><b>' || public._h(coalesce(new.distribuidor, new.user_email)) || '</b></p><p>Nº de serie: ' || public._h(left(new.num_serie, 200)) ||
            '</p><p>Motivo: ' || public._h(left(new.fallo, 300)) || '</p>', 'Revisar la solicitud'));
      end if;
    elsif new.estado is distinct from old.estado and public._ev('sol_resuelta') then
      perform public._send_mail(array[new.user_email], 'Tu solicitud de RMA ha sido ' || lower(new.estado),
        public._mail_html('Solicitud de RMA ' || lower(new.estado),
          case when new.estado = 'Aprobada'
               then '<p>Hemos aprobado tu solicitud' || case when coalesce(new.rma_id,'') <> '' then ' y se ha creado el RMA <b>' || public._h(new.rma_id) || '</b>' else '' end ||
                    '. Ya puedes ver su estado y descargar la etiqueta en «Mis RMAs».</p>'
               else '<p>Tu solicitud no ha sido aprobada.</p>' || case when coalesce(new.motivo_rechazo,'') <> '' then '<p style="background:#f1f5f9;padding:10px 12px;border-radius:8px">' || public._h(new.motivo_rechazo) || '</p>' else '' end end,
          'Ir a Mis RMAs'));
    end if;
  exception when others then null; end;
  return new;
end $$;
drop trigger if exists av_sol_t on public.rma_solicitudes;
create trigger av_sol_t after insert or update on public.rma_solicitudes for each row execute function public.av_sol();

-- Cuentas: nueva (pendiente) → personal · aprobada → usuario
create or replace function public.av_cuenta() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      if new.status = 'pending' and public._ev('cuenta_nueva') then
        perform public._send_mail(public._staff_mails(), 'Cuenta pendiente de aprobar · ' || new.email,
          public._mail_html('Nueva cuenta pendiente de aprobación',
            '<p><b>' || public._h(coalesce(nullif(new.nombre,''), new.email)) || '</b> (' || public._h(new.email) || ')</p><p>Empresa indicada: ' ||
            public._h(coalesce(nullif(new.empresa,''),'—')) || '</p>', 'Ir a Usuarios'));
      end if;
    elsif new.status = 'approved' and old.status is distinct from 'approved' and new.role = 'user' and public._ev('cuenta_aprobada') then
      perform public._send_mail(array[new.email], 'Tu cuenta del Portal de Soporte ya está activa',
        public._mail_html('¡Tu cuenta ha sido aprobada!',
          '<p>Ya puedes entrar al Portal de Soporte con tu correo y contraseña para crear incidencias, solicitar RMAs y consultar el estado de tus equipos.</p>', 'Entrar al portal'));
    end if;
  exception when others then null; end;
  return new;
end $$;
drop trigger if exists av_cuenta_t on public.profiles;
create trigger av_cuenta_t after insert or update on public.profiles for each row execute function public.av_cuenta();

-- Cambio de estado de un RMA → usuarios del distribuidor correspondiente
create or replace function public.av_rma_estado() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; dest text[]; n int := 0;
begin
  begin
    if new.key <> 'rma_all' or tg_op <> 'UPDATE' or not public._ev('rma_estado') then return new; end if;
    for r in
      select nw.e as ne, od.e as oe
      from (select e->>'id' as id, e from jsonb_array_elements(coalesce(public._unwrap(new.value->'epelsa_rma_data'), '[]'::jsonb)) e) nw
      join (select e->>'id' as id, e from jsonb_array_elements(coalesce(public._unwrap(old.value->'epelsa_rma_data'), '[]'::jsonb)) e) od on od.id = nw.id
      where (nw.e->>'estado') is distinct from (od.e->>'estado')
    loop
      exit when n >= 20; n := n + 1;
      select array_agg(email) into dest from public.profiles
        where status = 'approved' and role = 'user' and public.norm_key(distribuidor) <> '' and public.norm_key(distribuidor) = public.norm_key(r.ne->>'cliente');
      if dest is not null then
        perform public._send_mail(dest, 'Tu RMA ' || (r.ne->>'id') || ' ahora está: ' || (r.ne->>'estado'),
          public._mail_html('Tu RMA ' || (r.ne->>'id') || ' → ' || (r.ne->>'estado'),
            '<p>Estado: ' || public._h(r.oe->>'estado') || ' → <b>' || public._h(r.ne->>'estado') || '</b></p>' ||
            case when coalesce(r.ne->>'modelo','') <> '' then '<p>Equipo: ' || public._h(r.ne->>'modelo') || '</p>' else '' end, 'Ver mis RMAs'));
      end if;
    end loop;
  exception when others then null; end;
  return new;
end $$;
drop trigger if exists av_rma_estado_t on public.epelsa_data;
create trigger av_rma_estado_t after update on public.epelsa_data for each row execute function public.av_rma_estado();

-- 4) RESUMEN PARA EL PANEL DE INICIO (solo personal) ──────────────────
create or replace function public.resumen_portal() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare arr jsonb; ab int := 0; ob int := 0; ce int := 0; viejos int := 0; tot int := 0; e jsonb; f date; chats int := 0;
begin
  if not public.is_staff() then raise exception 'Sin permiso'; end if;
  if public.is_admin() then
    begin execute 'select count(*) from public.chat_hilos where estado = ''Sin atender''' into chats; exception when others then chats := 0; end;
  end if;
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
    'inc_sin_responder', (select count(*) from public.incidencias where estado = 'Pendiente'),
    'inc_en_curso',      (select count(*) from public.incidencias where estado = 'Por confirmar'),
    'chats_sin_atender', chats,
    'inc_total',         (select count(*) from public.incidencias),
    'cuentas_total',     (select count(*) from public.profiles where status = 'approved'),
    'solicitudes',       (select count(*) from public.rma_solicitudes where estado = 'Pendiente'),
    'cuentas',           (select count(*) from public.profiles where status = 'pending'));
end $$;
revoke all on function public.resumen_portal() from public, anon;
grant execute on function public.resumen_portal() to authenticated;
