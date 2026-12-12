-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · INCIDENCIAS v2: ARCHIVOS ADJUNTOS, RMA RELACIONADO Y NOTAS INTERNAS
--  Ejecutar UNA vez en Supabase > SQL Editor (se puede repetir sin problema).
--  Requiere haber ejecutado antes supabase_roles.sql.
-- ════════════════════════════════════════════════════════════════════

-- 1) COLUMNAS NUEVAS ─────────────────────────────────────────────────
alter table public.incidencias     add column if not exists rma_id  text check (char_length(rma_id) <= 40);
alter table public.incidencia_msgs add column if not exists interna boolean not null default false;

-- 2) ARCHIVOS ADJUNTOS (metadatos en tabla · el archivo en Storage, bucket privado «incidencias») ──
create table if not exists public.incidencia_adjuntos (
  id            bigint generated always as identity primary key,
  incidencia_id bigint not null references public.incidencias(id) on delete cascade,
  msg_id        bigint references public.incidencia_msgs(id) on delete cascade,
  user_id       uuid   not null default auth.uid() references auth.users(id) on delete cascade,
  nombre        text   not null check (char_length(nombre) between 1 and 200),
  mime          text   check (char_length(mime) <= 150),
  size          bigint not null check (size between 1 and 5242880),
  path          text   not null unique check (char_length(path) <= 400),
  created_at    timestamptz not null default now()
);

create or replace function public.adjuntos_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  new.user_id := auth.uid();
  if (select count(*) from public.incidencia_adjuntos where incidencia_id = new.incidencia_id) >= 60 then
    raise exception 'Esta incidencia ya tiene el máximo de archivos adjuntos';
  end if;
  if split_part(new.path, '/', 1) <> new.incidencia_id::text then
    raise exception 'Ruta de archivo no válida';
  end if;
  if new.msg_id is not null then
    select incidencia_id, interna into m from public.incidencia_msgs where id = new.msg_id;
    if m.incidencia_id is distinct from new.incidencia_id then raise exception 'Mensaje no válido'; end if;
  end if;
  return new;
end $$;
drop trigger if exists adjuntos_bi on public.incidencia_adjuntos;
create trigger adjuntos_bi before insert on public.incidencia_adjuntos
  for each row execute function public.adjuntos_before_ins();

alter table public.incidencia_adjuntos enable row level security;
drop policy if exists adj_select on public.incidencia_adjuntos;
drop policy if exists adj_insert on public.incidencia_adjuntos;
drop policy if exists adj_delete on public.incidencia_adjuntos;
-- Los adjuntos de una nota interna solo los ve el personal
-- (función SECURITY DEFINER: la RLS de incidencia_msgs ocultaría la nota y falsearía la comprobación)
create or replace function public._msg_interna(p_id bigint) returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce((select interna from public.incidencia_msgs where id = p_id), false) $$;
grant execute on function public._msg_interna(bigint) to authenticated;
create policy adj_select on public.incidencia_adjuntos for select to authenticated
  using (public.is_staff() or (
         exists(select 1 from public.incidencias i where i.id = incidencia_id and i.user_id = auth.uid() and public.is_approved())
         and (msg_id is null or not public._msg_interna(msg_id))));
create policy adj_insert on public.incidencia_adjuntos for insert to authenticated
  with check (public.is_admin() or (
         exists(select 1 from public.incidencias i where i.id = incidencia_id and i.user_id = auth.uid() and public.is_approved())));
create policy adj_delete on public.incidencia_adjuntos for delete to authenticated using (public.is_admin());
revoke all on public.incidencia_adjuntos from anon;
grant select, insert, delete on public.incidencia_adjuntos to authenticated;

-- 3) ALMACÉN DE ARCHIVOS (Storage) ──────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit)
values ('incidencias', 'incidencias', false, 5242880)
on conflict (id) do update set public = false, file_size_limit = 5242880;

-- ¿Puede el usuario leer / escribir en la carpeta de esta incidencia? (la carpeta se llama como el id)
create or replace function public.inc_file_ok(p_name text, p_write boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare iid bigint;
begin
  if split_part(p_name, '/', 1) !~ '^[0-9]{1,15}$' then return false; end if;
  iid := split_part(p_name, '/', 1)::bigint;
  if p_write then
    return public.is_admin() or exists(select 1 from public.incidencias i where i.id = iid and i.user_id = auth.uid() and public.is_approved());
  end if;
  return public.is_staff() or exists(select 1 from public.incidencias i where i.id = iid and i.user_id = auth.uid() and public.is_approved());
end $$;
revoke all on function public.inc_file_ok(text, boolean) from public, anon;
grant execute on function public.inc_file_ok(text, boolean) to authenticated;

drop policy if exists inc_files_select on storage.objects;
drop policy if exists inc_files_insert on storage.objects;
drop policy if exists inc_files_delete on storage.objects;
create policy inc_files_select on storage.objects for select to authenticated
  using (bucket_id = 'incidencias' and public.inc_file_ok(name, false));
create policy inc_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'incidencias' and public.inc_file_ok(name, true));
create policy inc_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'incidencias' and public.is_admin());

-- 4) RMA RELACIONADO: el servidor comprueba que el RMA es del distribuidor ──
create or replace function public._rma_es_de(p_rma text, p_dist text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare arr jsonb;
begin
  arr := public._unwrap((select value from public.epelsa_data where key = 'rma_all') -> 'epelsa_rma_data');
  return exists(select 1 from jsonb_array_elements(arr) e
                where e->>'id' = p_rma and public.norm_key(e->>'cliente') = public.norm_key(p_dist)
                  and public.norm_key(p_dist) <> '');
exception when others then return false;
end $$;
revoke all on function public._rma_es_de(text, text) from public, anon, authenticated;

create or replace function public.incidencias_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select email, distribuidor into p from public.profiles where id = auth.uid();
  new.user_id := auth.uid();
  new.user_email := p.email;
  new.distribuidor := p.distribuidor;
  new.estado := 'Abierta';
  if coalesce(new.rma_id, '') <> '' and not public.is_admin() and not public._rma_es_de(new.rma_id, p.distribuidor) then
    new.rma_id := null;      -- solo puede vincular RMAs propios
  end if;
  return new;
end $$;

-- 5) NOTAS INTERNAS: mensajes que el distribuidor no ve ───────────────
create or replace function public.incmsgs_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.es_admin := public.is_admin();
  new.interna := coalesce(new.interna, false) and public.is_admin();
  new.autor := (select coalesce(nullif(nombre,''), email) from public.profiles where id = auth.uid());
  update public.incidencias set updated_at = now() where id = new.incidencia_id;
  return new;
end $$;

drop policy if exists msg_select on public.incidencia_msgs;
create policy msg_select on public.incidencia_msgs for select to authenticated
  using (public.is_staff() or (not interna and exists(select 1 from public.incidencias i
         where i.id = incidencia_id and i.user_id = auth.uid() and public.is_approved())));

-- Los avisos por email nunca se envían para notas internas (solo si ya instalaste supabase_avisos.sql)
do $outer$
begin
  if to_regprocedure('public.av_inc_msg()') is not null then
    execute $fn$
create or replace function public.av_inc_msg() returns trigger
language plpgsql security definer set search_path = public as $b$
declare i record;
begin
  begin
    if coalesce(to_jsonb(new)->>'interna', 'false') = 'true' then return new; end if;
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
end $b$;
$fn$;
  end if;
end $outer$;

-- 6) «VISTO»: respuestas de Soporte leídas por el distribuidor ──────────
--  Cuando el distribuidor abre una incidencia queda anotada la hora; las respuestas de Soporte
--  posteriores a esa hora cuentan como «nuevas». Funciona en cualquier dispositivo.
create table if not exists public.incidencia_vistas (
  incidencia_id bigint not null references public.incidencias(id) on delete cascade,
  user_id       uuid   not null,
  visto_at      timestamptz not null default now(),
  primary key (incidencia_id, user_id)
);
alter table public.incidencia_vistas enable row level security;
drop policy if exists vistas_select on public.incidencia_vistas;
create policy vistas_select on public.incidencia_vistas for select to authenticated using (user_id = auth.uid());
revoke all on public.incidencia_vistas from anon;
grant select on public.incidencia_vistas to authenticated;      -- se escribe solo con marcar_vista()

create or replace function public.marcar_vista(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.incidencias where id = p_id and user_id = auth.uid()) then return; end if;
  insert into public.incidencia_vistas(incidencia_id, user_id, visto_at) values (p_id, auth.uid(), now())
  on conflict (incidencia_id, user_id) do update set visto_at = now();
end $$;
revoke all on function public.marcar_vista(bigint) from public, anon;
grant execute on function public.marcar_vista(bigint) to authenticated;

create or replace function public.respuestas_nuevas() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int
  from public.incidencia_msgs m
  join public.incidencias i on i.id = m.incidencia_id and i.user_id = auth.uid()
  left join public.incidencia_vistas v on v.incidencia_id = i.id and v.user_id = auth.uid()
  where m.es_admin and not coalesce(m.interna, false) and m.created_at > coalesce(v.visto_at, '-infinity'::timestamptz);
$$;
revoke all on function public.respuestas_nuevas() from public, anon;
grant execute on function public.respuestas_nuevas() to authenticated;
