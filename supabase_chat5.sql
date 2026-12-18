-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · CHAT v5 · contador de mensajes sin leer por conversación (estilo WhatsApp)
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema). Requiere supabase_chat4.sql.
-- ════════════════════════════════════════════════════════════════════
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
      'no_leidos', (select count(*) from public.chat_mensajes m where m.conv_id = c.id and m.autor_id is distinct from auth.uid()
                    and m.created_at > case when c.a = auth.uid() then c.a_visto_at else c.b_visto_at end),
      'sin_leer', (c.ultimo_autor is not null and c.ultimo_autor <> auth.uid()
                   and c.updated_at > case when c.a = auth.uid() then c.a_visto_at else c.b_visto_at end)) as x
    from public.chat_conv c join public.profiles o on o.id = case when c.a = auth.uid() then c.b else c.a end
    where auth.uid() in (c.a, c.b)) t), '[]'::jsonb);
end $$;
