-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · CHAT v4 · Estado de presencia (Disponible / No molestar / Invisible)
--  Ejecutar en Supabase > SQL Editor DESPUÉS de supabase_chat3.sql (se puede repetir sin problema).
--   · Disponible  → piloto verde (si el portal está abierto).
--   · No molestar → piloto rojo; las notificaciones y sonidos se silencian en tu navegador.
--   · Invisible   → los demás te ven desconectado (gris) y los usuarios no pueden escribirte.
-- ════════════════════════════════════════════════════════════════════
alter table public.chat_presencia add column if not exists estado text not null default 'auto';
alter table public.chat_presencia drop constraint if exists chat_presencia_estado_chk;
alter table public.chat_presencia add constraint chat_presencia_estado_chk check (estado in ('auto','no_molestar','invisible'));

create or replace function public.chat_estado_set(p_estado text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved() then return; end if;
  if p_estado not in ('auto','no_molestar','invisible') then raise exception 'Estado no válido'; end if;
  insert into public.chat_presencia(user_id, ts, estado) values (auth.uid(), now(), p_estado)
  on conflict (user_id) do update set estado = excluded.estado, ts = now();
end $$;

create or replace function public.chat_estado_get() returns text
language sql stable security definer set search_path = public as
$$ select coalesce((select estado from public.chat_presencia where user_id = auth.uid()), 'auto') $$;

-- «En línea» = señal reciente y no invisible
create or replace function public._en_linea(u uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from public.chat_presencia where user_id = u and ts > now() - interval '3 minutes' and estado <> 'invisible') $$;

-- Color del piloto: 'on' (verde), 'dnd' (rojo), 'off' (gris)
create or replace function public._piloto(u uuid) returns text
language sql stable security definer set search_path = public as
$$ select coalesce((select case when ts <= now() - interval '3 minutes' or estado = 'invisible' then 'off'
                                when estado = 'no_molestar' then 'dnd' else 'on' end
                    from public.chat_presencia where user_id = u), 'off') $$;

-- Contactos y conversaciones con el campo «piloto»
create or replace function public.chat_contactos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_approved() then return '[]'::jsonb; end if;
  if public.is_staff() then
    return coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
        'nombre', coalesce(nullif(p.nombre, ''), split_part(p.email, '@', 1)), 'email', p.email,
        'empresa', coalesce(nullif(p.distribuidor, ''), p.empresa), 'departamento', p.departamento, 'rol', p.role,
        'en_linea', public._en_linea(p.id), 'piloto', public._piloto(p.id)) order by public._en_linea(p.id) desc, p.nombre)
      from public.profiles p where p.status = 'approved' and p.id <> auth.uid()), '[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id,
        'nombre', coalesce(nullif(p.nombre, ''), split_part(p.email, '@', 1)), 'departamento', p.departamento, 'en_linea', true, 'piloto', public._piloto(p.id)) order by p.nombre)
      from public.profiles p where p.status = 'approved' and p.role in ('owner','admin','tech') and p.id <> auth.uid() and public._en_linea(p.id)), '[]'::jsonb);
end $$;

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
      'en_linea', public._en_linea(o.id), 'piloto', public._piloto(o.id), 'updated_at', c.updated_at, 'ultimo_texto', c.ultimo_texto,
      'mio', c.ultimo_autor = auth.uid(),
      'sin_leer', (c.ultimo_autor is not null and c.ultimo_autor <> auth.uid()
                   and c.updated_at > case when c.a = auth.uid() then c.a_visto_at else c.b_visto_at end)) as x
    from public.chat_conv c join public.profiles o on o.id = case when c.a = auth.uid() then c.b else c.a end
    where auth.uid() in (c.a, c.b)) t), '[]'::jsonb);
end $$;

revoke all on function public.chat_estado_set(text), public.chat_estado_get(), public._piloto(uuid) from public, anon;
grant execute on function public.chat_estado_set(text), public.chat_estado_get() to authenticated;
