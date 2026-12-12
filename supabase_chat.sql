-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · CHAT DE AYUDA (distribuidor ↔ Soporte)
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema). Requiere supabase_roles.sql.
--  · Un único chat continuo por cuenta de distribuidor; Soporte lo cierra y queda el historial.
--  · Responden los administradores (se muestra su nombre). Los técnicos hablan con los administradores igual que un distribuidor.
--  · Solo se ven el propio usuario y los administradores.
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.chat_hilos (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  distribuidor text, user_email text, user_nombre text,
  estado       text not null default 'Sin atender' check (estado in ('Sin atender','Atendido','Cerrado')),
  updated_at   timestamptz not null default now(),
  ultimo_texto text, ultimo_es_soporte boolean not null default false,
  visto_cliente_at timestamptz not null default now()
);
alter table public.chat_hilos add column if not exists rol text;
create table if not exists public.chat_msgs (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  hilo_user  uuid not null references public.chat_hilos(user_id) on delete cascade,
  autor_id   uuid default auth.uid(),
  autor      text,
  es_soporte boolean not null default false,
  tipo       text not null default 'msg' check (tipo in ('msg','cierre')),
  texto      text not null check (char_length(texto) between 1 and 4000),
  adj_path   text check (char_length(adj_path) <= 400),
  adj_nombre text check (char_length(adj_nombre) <= 200),
  adj_mime   text check (char_length(adj_mime) <= 150),
  adj_size   bigint check (adj_size is null or adj_size between 1 and 5242880)
);
create index if not exists chat_msgs_hilo_idx on public.chat_msgs(hilo_user, id desc);

create table if not exists public.soporte_presencia (
  user_id uuid primary key references auth.users(id) on delete cascade, nombre text, ts timestamptz not null default now());
alter table public.soporte_presencia enable row level security;   -- sin políticas: solo vía funciones

create or replace function public.chat_before_ins() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select email, nombre, distribuidor, role into p from public.profiles where id = auth.uid();
  new.autor_id := auth.uid();
  new.autor := coalesce(nullif(p.nombre, ''), p.email);
  if public.is_admin() then
    new.es_soporte := true;
    if not exists(select 1 from public.chat_hilos where user_id = new.hilo_user) then raise exception 'Conversación no encontrada'; end if;
    if coalesce(current_setting('portal.chat_cierre', true), '') <> '1' then new.tipo := 'msg'; end if;
  else
    if not public.is_approved() then raise exception 'Cuenta no aprobada'; end if;
    if (select count(*) from public.chat_msgs where hilo_user = auth.uid() and created_at > now() - interval '1 minute') >= 20 then
      raise exception 'Demasiados mensajes seguidos: espera un momento';
    end if;
    new.hilo_user := auth.uid(); new.es_soporte := false; new.tipo := 'msg';
    insert into public.chat_hilos(user_id, distribuidor, user_email, user_nombre, rol)
    values (auth.uid(), p.distribuidor, p.email, p.nombre, p.role)
    on conflict (user_id) do update set distribuidor = excluded.distribuidor, user_email = excluded.user_email, user_nombre = excluded.user_nombre, rol = excluded.rol;
    if new.adj_path is not null and split_part(new.adj_path, '/', 1) <> auth.uid()::text then raise exception 'Ruta de archivo no válida'; end if;
  end if;
  update public.chat_hilos set updated_at = now(), ultimo_texto = left(new.texto, 120), ultimo_es_soporte = new.es_soporte,
    estado = case when new.tipo = 'cierre' then 'Cerrado' when new.es_soporte then 'Atendido' else 'Sin atender' end,
    visto_cliente_at = case when new.es_soporte then visto_cliente_at else now() end
  where user_id = new.hilo_user;
  return new;
end $$;
drop trigger if exists chat_bi on public.chat_msgs;
create trigger chat_bi before insert on public.chat_msgs for each row execute function public.chat_before_ins();

alter table public.chat_hilos enable row level security;
alter table public.chat_msgs  enable row level security;
drop policy if exists chh_select on public.chat_hilos; drop policy if exists chh_delete on public.chat_hilos;
drop policy if exists chm_select on public.chat_msgs;  drop policy if exists chm_insert on public.chat_msgs;
create policy chh_select on public.chat_hilos for select to authenticated using (public.is_admin() or (user_id = auth.uid() and public.is_approved()));
create policy chh_delete on public.chat_hilos for delete to authenticated using (public.is_owner());
create policy chm_select on public.chat_msgs for select to authenticated using (public.is_admin() or (hilo_user = auth.uid() and public.is_approved()));
create policy chm_insert on public.chat_msgs for insert to authenticated with check (public.is_admin() or (hilo_user = auth.uid() and public.is_approved()));
revoke all on public.chat_hilos, public.chat_msgs from anon;
grant select, delete on public.chat_hilos to authenticated;
grant select, insert on public.chat_msgs to authenticated;

-- Cerrar la conversación (personal)
create or replace function public.chat_cerrar(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  if not public.is_admin() then raise exception 'Sin permiso'; end if;
  select coalesce(nullif(nombre, ''), email) into n from public.profiles where id = auth.uid();
  perform set_config('portal.chat_cierre', '1', true);
  insert into public.chat_msgs(hilo_user, tipo, texto) values (p_user, 'cierre', 'Conversación cerrada por ' || n);
  perform set_config('portal.chat_cierre', '', true);
end $$;
-- El distribuidor ha visto los mensajes
create or replace function public.chat_marcar_visto() returns void
language sql security definer set search_path = public as
$$ update public.chat_hilos set visto_cliente_at = now() where user_id = auth.uid() $$;
-- Mensajes de Soporte sin leer (distribuidor)
create or replace function public.chat_nuevas() returns integer
language sql stable security definer set search_path = public as
$$ select count(*)::int from public.chat_msgs m join public.chat_hilos h on h.user_id = m.hilo_user
   where m.hilo_user = auth.uid() and m.es_soporte and m.tipo = 'msg' and m.created_at > h.visto_cliente_at and public.is_approved() $$;
-- Presencia del personal: «Soporte en línea»
create or replace function public.soporte_latido() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return; end if;
  insert into public.soporte_presencia(user_id, nombre, ts)
  values (auth.uid(), (select coalesce(nullif(nombre, ''), email) from public.profiles where id = auth.uid()), now())
  on conflict (user_id) do update set ts = now(), nombre = excluded.nombre;
end $$;
create or replace function public.soporte_en_linea() returns jsonb
language sql stable security definer set search_path = public as
$$ select case when public.is_approved() then coalesce((select jsonb_agg(split_part(nombre, ' ', 1) order by nombre) from public.soporte_presencia where ts > now() - interval '3 minutes'), '[]'::jsonb) else '[]'::jsonb end $$;
revoke all on function public.chat_cerrar(uuid), public.chat_marcar_visto(), public.chat_nuevas(), public.soporte_latido(), public.soporte_en_linea() from public, anon;
grant execute on function public.chat_cerrar(uuid), public.chat_marcar_visto(), public.chat_nuevas(), public.soporte_latido(), public.soporte_en_linea() to authenticated;

-- ADJUNTOS: bucket privado «chat» (carpeta = id del distribuidor)
insert into storage.buckets (id, name, public, file_size_limit) values ('chat', 'chat', false, 5242880)
on conflict (id) do update set public = false, file_size_limit = 5242880;
drop policy if exists chat_files_select on storage.objects; drop policy if exists chat_files_insert on storage.objects; drop policy if exists chat_files_delete on storage.objects;
create policy chat_files_select on storage.objects for select to authenticated
  using (bucket_id = 'chat' and (public.is_admin() or (split_part(name, '/', 1) = auth.uid()::text and public.is_approved())));
create policy chat_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and (public.is_admin() or (split_part(name, '/', 1) = auth.uid()::text and public.is_approved())));
create policy chat_files_delete on storage.objects for delete to authenticated using (bucket_id = 'chat' and public.is_owner());
