-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · CHAT v2 (conversaciones 1 a 1 entre cuentas)
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema).
--  Requiere supabase_roles.sql (is_staff, is_admin, is_approved) y supabase_departamentos.sql.
--  Reglas:
--   · Administrador y Empleado: pueden escribir a cualquier cuenta aprobada, esté en línea o no (el mensaje queda guardado).
--   · Usuario: solo puede hablar con personal (empleados/administradores) que esté EN LÍNEA; no ve su rol ni puede hablar con otros usuarios.
--   · «En línea» = la web de esa cuenta ha enviado señal en los últimos 3 minutos.
--  El chat anterior (chat_hilos / chat_msgs) queda sin usar.
-- ════════════════════════════════════════════════════════════════════

-- Presencia (todas las cuentas aprobadas envían un latido mientras tienen el portal abierto)
create table if not exists public.chat_presencia (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ts timestamptz not null default now());
alter table public.chat_presencia enable row level security;   -- sin políticas: solo vía funciones

create or replace function public.portal_latido() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved() then return; end if;
  insert into public.chat_presencia(user_id, ts) values (auth.uid(), now())
  on conflict (user_id) do update set ts = now();
end $$;
create or replace function public._en_linea(u uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from public.chat_presencia where user_id = u and ts > now() - interval '3 minutes') $$;

-- Conversaciones y mensajes
create table if not exists public.chat_conv (
  id bigint generated always as identity primary key,
  a uuid not null references auth.users(id) on delete cascade,
  b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ultimo_texto text, ultimo_autor uuid,
  a_visto_at timestamptz not null default now(),
  b_visto_at timestamptz not null default now(),
  check (a < b), unique (a, b));
create table if not exists public.chat_mensajes (
  id bigint generated always as identity primary key,
  conv_id bigint not null references public.chat_conv(id) on delete cascade,
  created_at timestamptz not null default now(),
  autor_id uuid default auth.uid(),
  texto text not null check (char_length(texto) between 1 and 4000),
  adj_path text check (char_length(adj_path) <= 400),
  adj_nombre text check (char_length(adj_nombre) <= 200),
  adj_mime text check (char_length(adj_mime) <= 150),
  adj_size bigint check (adj_size is null or adj_size between 1 and 5242880));
create index if not exists chat_mensajes_conv_idx on public.chat_mensajes(conv_id, id desc);

create or replace function public._es_personal(u uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from public.profiles where id = u and role in ('owner','admin','tech') and status = 'approved') $$;

create or replace function public.chat_msj_bi() returns trigger
language plpgsql security definer set search_path = public as $$
declare c record; otro uuid; mi_rol text;
begin
  if auth.uid() is null or not public.is_approved() then raise exception 'Cuenta no aprobada'; end if;
  select * into c from public.chat_conv where id = new.conv_id;
  if not found or auth.uid() not in (c.a, c.b) then raise exception 'Conversación no encontrada'; end if;
  otro := case when c.a = auth.uid() then c.b else c.a end;
  select role into mi_rol from public.profiles where id = auth.uid();
  if mi_rol = 'user' then
    if not public._es_personal(otro) then raise exception 'Solo puedes hablar con el personal de soporte'; end if;
    if not public._en_linea(otro) then raise exception 'Esa persona no está en línea ahora: no se puede enviar el mensaje'; end if;
  end if;
  if (select count(*) from public.chat_mensajes where autor_id = auth.uid() and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Demasiados mensajes seguidos: espera un momento';
  end if;
  if new.adj_path is not null and split_part(new.adj_path, '/', 1) <> new.conv_id::text then raise exception 'Ruta de archivo no válida'; end if;
  new.autor_id := auth.uid();
  update public.chat_conv set updated_at = now(), ultimo_texto = left(new.texto, 120), ultimo_autor = auth.uid(),
    a_visto_at = case when a = auth.uid() then now() else a_visto_at end,
    b_visto_at = case when b = auth.uid() then now() else b_visto_at end
  where id = new.conv_id;
  return new;
end $$;
drop trigger if exists chat_msj_bi_t on public.chat_mensajes;
create trigger chat_msj_bi_t before insert on public.chat_mensajes for each row execute function public.chat_msj_bi();

alter table public.chat_conv enable row level security;
alter table public.chat_mensajes enable row level security;
drop policy if exists cc_select on public.chat_conv;
drop policy if exists cm_select on public.chat_mensajes; drop policy if exists cm_insert on public.chat_mensajes;
create policy cc_select on public.chat_conv for select to authenticated using (auth.uid() in (a, b) and public.is_approved());
create policy cm_select on public.chat_mensajes for select to authenticated
  using (public.is_approved() and exists(select 1 from public.chat_conv c where c.id = conv_id and auth.uid() in (c.a, c.b)));
create policy cm_insert on public.chat_mensajes for insert to authenticated
  with check (public.is_approved() and exists(select 1 from public.chat_conv c where c.id = conv_id and auth.uid() in (c.a, c.b)));
revoke all on public.chat_conv, public.chat_mensajes from anon;
revoke all on public.chat_conv, public.chat_mensajes from authenticated;
grant select on public.chat_conv to authenticated;
grant select, insert on public.chat_mensajes to authenticated;

-- Abrir (o recuperar) la conversación con otra cuenta
create or replace function public.chat_abrir(p_otro uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare mi_rol text; cid bigint;
begin
  if auth.uid() is null or not public.is_approved() then raise exception 'Cuenta no aprobada'; end if;
  if p_otro = auth.uid() then raise exception 'No puedes chatear contigo mismo'; end if;
  if not exists(select 1 from public.profiles where id = p_otro and status = 'approved') then raise exception 'Cuenta no disponible'; end if;
  select role into mi_rol from public.profiles where id = auth.uid();
  if mi_rol = 'user' and not public._es_personal(p_otro) then raise exception 'Solo puedes hablar con el personal de soporte'; end if;
  insert into public.chat_conv(a, b) values (least(auth.uid(), p_otro), greatest(auth.uid(), p_otro)) on conflict (a, b) do nothing;
  select id into cid from public.chat_conv where a = least(auth.uid(), p_otro) and b = greatest(auth.uid(), p_otro);
  return cid;
end $$;

-- Contactos: el personal ve a todas las cuentas; el usuario SOLO al personal que está en línea (sin rol ni correo)
create or replace function public.chat_contactos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved() then return '[]'::jsonb; end if;
  if public.is_staff() then
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
        'nombre', coalesce(nullif(p.nombre, ''), split_part(p.email, '@', 1)), 'email', p.email,
        'empresa', coalesce(nullif(p.distribuidor, ''), p.empresa), 'departamento', p.departamento, 'rol', p.role,
        'en_linea', public._en_linea(p.id)) order by public._en_linea(p.id) desc, p.nombre)
      from public.profiles p where p.status = 'approved' and p.id <> auth.uid()), '[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
        'nombre', coalesce(nullif(p.nombre, ''), split_part(p.email, '@', 1)), 'departamento', p.departamento, 'en_linea', true) order by p.nombre)
      from public.profiles p where p.status = 'approved' and p.role in ('owner','admin','tech') and p.id <> auth.uid() and public._en_linea(p.id)), '[]'::jsonb);
end $$;

-- Mis conversaciones (con datos de la otra persona; el usuario no ve el rol ni el correo del personal)
create or replace function public.chat_conversaciones() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st boolean := public.is_staff();
begin
  if auth.uid() is null or not public.is_approved() then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x order by (x->>'updated_at') desc) from (
    select jsonb_build_object('id', c.id, 'otro', o.id,
      'nombre', coalesce(nullif(o.nombre, ''), split_part(o.email, '@', 1)),
      'departamento', o.departamento,
      'email', case when st then o.email end, 'rol', case when st then o.role end,
      'empresa', case when st then coalesce(nullif(o.distribuidor, ''), o.empresa) end,
      'en_linea', public._en_linea(o.id), 'updated_at', c.updated_at, 'ultimo_texto', c.ultimo_texto,
      'mio', c.ultimo_autor = auth.uid(),
      'sin_leer', (c.ultimo_autor is not null and c.ultimo_autor <> auth.uid()
                   and c.updated_at > case when c.a = auth.uid() then c.a_visto_at else c.b_visto_at end)) as x
    from public.chat_conv c join public.profiles o on o.id = case when c.a = auth.uid() then c.b else c.a end
    where auth.uid() in (c.a, c.b)) t), '[]'::jsonb);
end $$;

create or replace function public.chat_marcar_visto(p_conv bigint) returns void
language sql security definer set search_path = public as
$$ update public.chat_conv set a_visto_at = case when a = auth.uid() then now() else a_visto_at end,
                               b_visto_at = case when b = auth.uid() then now() else b_visto_at end
   where id = p_conv and auth.uid() in (a, b) $$;

-- Nº de conversaciones con mensajes sin leer (insignia del botón de ayuda y avisos de la portada)
create or replace function public.chat_nuevas() returns integer
language sql stable security definer set search_path = public as
$$ select count(*)::int from public.chat_conv c
   where auth.uid() in (c.a, c.b) and public.is_approved() and c.ultimo_autor is not null and c.ultimo_autor <> auth.uid()
     and c.updated_at > case when c.a = auth.uid() then c.a_visto_at else c.b_visto_at end $$;

revoke all on function public.portal_latido(), public._en_linea(uuid), public._es_personal(uuid), public.chat_abrir(uuid), public.chat_contactos(),
  public.chat_conversaciones(), public.chat_marcar_visto(bigint), public.chat_nuevas() from public, anon;
grant execute on function public.portal_latido(), public.chat_abrir(uuid), public.chat_contactos(),
  public.chat_conversaciones(), public.chat_marcar_visto(bigint), public.chat_nuevas() to authenticated;

-- ADJUNTOS: bucket privado «chat»; carpeta = id de la conversación (solo la ven sus dos participantes)
insert into storage.buckets (id, name, public, file_size_limit) values ('chat', 'chat', false, 5242880)
on conflict (id) do update set public = false, file_size_limit = 5242880;
drop policy if exists chat_files_select on storage.objects; drop policy if exists chat_files_insert on storage.objects; drop policy if exists chat_files_delete on storage.objects;
create policy chat_files_select on storage.objects for select to authenticated
  using (bucket_id = 'chat' and public.is_approved() and case when split_part(name, '/', 1) ~ '^[0-9]+$' then
    exists(select 1 from public.chat_conv c where c.id = split_part(name, '/', 1)::bigint and auth.uid() in (c.a, c.b)) else false end);
create policy chat_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.is_approved() and case when split_part(name, '/', 1) ~ '^[0-9]+$' then
    exists(select 1 from public.chat_conv c where c.id = split_part(name, '/', 1)::bigint and auth.uid() in (c.a, c.b)) else false end);
create policy chat_files_delete on storage.objects for delete to authenticated using (bucket_id = 'chat' and public.is_owner());
