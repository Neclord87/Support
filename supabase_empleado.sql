-- ════════════════════════════════════════════════════════════════════
--  EMPLEADO: puede abrir RMAs y generar hojas de claves (v2.5)
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema).
--  RMAs y hojas de claves viven en dos registros de epelsa_data ('rma_all' y 'algo_all');
--  la web solo deja al Empleado abrir RMAs / generar hojas, pero técnicamente el registro
--  entero es escribible por el personal.
-- ════════════════════════════════════════════════════════════════════
drop policy if exists epelsa_data_emp_ins on public.epelsa_data;
drop policy if exists epelsa_data_emp_upd on public.epelsa_data;
create policy epelsa_data_emp_ins on public.epelsa_data for insert to authenticated
  with check (public.is_staff() and key in ('rma_all','algo_all'));
create policy epelsa_data_emp_upd on public.epelsa_data for update to authenticated
  using (public.is_staff() and key in ('rma_all','algo_all'))
  with check (public.is_staff() and key in ('rma_all','algo_all'));
