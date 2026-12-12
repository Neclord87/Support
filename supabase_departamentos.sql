-- ════════════════════════════════════════════════════════════════════
--  DEPARTAMENTOS de los empleados (técnicos/administradores) · v2.1
--  Ejecutar en Supabase > SQL Editor (se puede repetir sin problema).
-- ════════════════════════════════════════════════════════════════════
alter table public.profiles add column if not exists departamento text check (char_length(departamento) <= 60);

create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;            -- SQL Editor / mantenimiento
  if old.role = 'owner' and (new.role <> old.role or new.status <> old.status) then
    raise exception 'El administrador principal no se puede modificar';
  end if;
  if new.role = 'owner' and old.role <> 'owner' then
    raise exception 'El rango de administrador principal solo se concede desde la base de datos';
  end if;
  if new.role <> old.role and (new.role = 'admin' or old.role = 'admin') and not public.is_owner() then
    raise exception 'Solo el administrador principal puede conceder o retirar el rol de administrador';
  end if;
  if old.role = 'admin' and not public.is_owner() and old.id <> auth.uid()
     and (new.status <> old.status or new.distribuidor is distinct from old.distribuidor
          or new.departamento is distinct from old.departamento) then
    raise exception 'Solo el administrador principal puede modificar a otros administradores';
  end if;
  if old.id = auth.uid() and (new.role <> old.role or new.status <> old.status) then
    raise exception 'No puedes cambiar tu propio rol o estado';
  end if;
  -- Un empleado o administrador necesita departamento al darle el rol o al aprobarlo
  if new.role in ('tech','admin') and coalesce(btrim(new.departamento),'') = ''
     and (new.role is distinct from old.role or (new.status = 'approved' and old.status is distinct from 'approved')) then
    raise exception 'Elige el departamento del empleado antes de asignar el rol o aprobarlo';
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard_bu on public.profiles;
create trigger profiles_guard_bu before update on public.profiles
  for each row execute function public.profiles_guard();

-- Cada empleado/administrador/principal puede fijar SU propio departamento
create or replace function public.set_mi_departamento(p text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Solo el personal puede elegir departamento'; end if;
  if coalesce(btrim(p),'') = '' or char_length(p) > 60 then raise exception 'Departamento no válido'; end if;
  update public.profiles set departamento = btrim(p) where id = auth.uid();
end $$;
revoke all on function public.set_mi_departamento(text) from public, anon;
grant execute on function public.set_mi_departamento(text) to authenticated;
