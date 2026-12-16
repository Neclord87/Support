-- ════════════════════════════════════════════════════════════════════
--  PORTAL DE SOPORTE · RMAs v2 · Estado «En observación» pasa a llamarse «En revisión»
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema).
--  Actualiza el contador del panel de inicio para que cuente ambos nombres.
-- ════════════════════════════════════════════════════════════════════
do $$
declare d text;
begin
  select pg_get_functiondef('public.resumen_portal()'::regprocedure) into d;
  if d like '%''En revisión''%' then return; end if;
  d := replace(d, 'when ''En observación'' then', 'when ''En observación'' then ob := ob + 1; when ''En revisión'' then');
  execute d;
end $$;
