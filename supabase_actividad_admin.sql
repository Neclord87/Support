-- ════════════════════════════════════════════════════════════════════
--  REGISTRO DE ACTIVIDAD: los administradores pueden verlo y exportarlo (2.4.0)
--  Borrar entradas sigue siendo solo del administrador principal (purgar_actividad).
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema).
-- ════════════════════════════════════════════════════════════════════
drop policy if exists act_select on public.actividad;
create policy act_select on public.actividad for select to authenticated using (public.is_admin());
