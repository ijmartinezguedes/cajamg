-- Sistema Integral MG · acceso solo con usuario y contraseña
-- Cada usuario tiene en auth.users.raw_app_meta_data -> 'modulos' la lista de módulos
-- que puede usar: "caja" (movimientos, pendientes, proveedores) y/o "cargas".
-- Esa lista la cambia solo un administrador, nunca el propio usuario.

create or replace function public.tiene_modulo(m text)
returns boolean language sql stable set search_path = '' as $$
  select coalesce((auth.jwt() -> 'app_metadata' -> 'modulos') ? m, false)
$$;

-- Funciones para la sincronización de mail a Pendientes (GitHub Actions, con la clave pública).
-- Solo permiten preguntar si ya existe un pendiente igual y agregar uno nuevo; no leen ni cambian datos.
create or replace function public.mail_pendiente_existe(p_acreedor text, p_monto numeric)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pendientes where acreedor ilike p_acreedor and monto = p_monto)
$$;

create or replace function public.mail_crear_pendiente(p_fila jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_fila->>'id', '') not like 'pend_mail_%' then
    raise exception 'id inválido';
  end if;
  insert into public.pendientes (id, acreedor, moneda, monto, vto, pagado, cargado_por, origen, remitente,
                                 archivo_name, archivo_type, archivo_data, created_at)
  values (p_fila->>'id', p_fila->>'acreedor', p_fila->>'moneda', (p_fila->>'monto')::numeric, p_fila->>'vto',
          false, coalesce(p_fila->>'cargado_por', 'Automático (mail)'), coalesce(p_fila->>'origen', 'email'),
          p_fila->>'remitente', p_fila->>'archivo_name', p_fila->>'archivo_type', p_fila->>'archivo_data', now())
  on conflict (id) do nothing;
  return true;
end $$;

revoke all on function public.mail_pendiente_existe(text, numeric) from public;
revoke all on function public.mail_crear_pendiente(jsonb) from public;
grant execute on function public.mail_pendiente_existe(text, numeric) to anon, authenticated, service_role;
grant execute on function public.mail_crear_pendiente(jsonb) to anon, authenticated, service_role;
grant execute on function public.tiene_modulo(text) to authenticated;

-- Caja
drop policy if exists "allow all" on public.movimientos;
drop policy if exists "allow all" on public.pendientes;
drop policy if exists "allow all" on public.proveedores;
drop policy if exists "caja: usuarios habilitados" on public.movimientos;
drop policy if exists "caja: usuarios habilitados" on public.pendientes;
drop policy if exists "caja: usuarios habilitados" on public.proveedores;
create policy "caja: usuarios habilitados" on public.movimientos for all to authenticated
  using (public.tiene_modulo('caja')) with check (public.tiene_modulo('caja'));
create policy "caja: usuarios habilitados" on public.pendientes for all to authenticated
  using (public.tiene_modulo('caja')) with check (public.tiene_modulo('caja'));
create policy "caja: usuarios habilitados" on public.proveedores for all to authenticated
  using (public.tiene_modulo('caja')) with check (public.tiene_modulo('caja'));

-- Cargas
drop policy if exists "acceso cargas" on public.cargas;
drop policy if exists "acceso cargas_relaciones" on public.cargas_relaciones;
drop policy if exists "cargas: usuarios habilitados" on public.cargas;
drop policy if exists "cargas: usuarios habilitados" on public.cargas_relaciones;
create policy "cargas: usuarios habilitados" on public.cargas for all to authenticated
  using (public.tiene_modulo('cargas')) with check (public.tiene_modulo('cargas'));
create policy "cargas: usuarios habilitados" on public.cargas_relaciones for all to authenticated
  using (public.tiene_modulo('cargas')) with check (public.tiene_modulo('cargas'));

revoke all on public.movimientos, public.pendientes, public.proveedores, public.cargas, public.cargas_relaciones from anon;
grant select, insert, update, delete on public.movimientos, public.pendientes, public.proveedores, public.cargas, public.cargas_relaciones to authenticated;

notify pgrst, 'reload schema';
