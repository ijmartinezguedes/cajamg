-- SOLO si algo falla: deja la base como estaba antes (acceso público, sin contraseña).
drop policy if exists "caja: usuarios habilitados" on public.movimientos;
drop policy if exists "caja: usuarios habilitados" on public.pendientes;
drop policy if exists "caja: usuarios habilitados" on public.proveedores;
drop policy if exists "cargas: usuarios habilitados" on public.cargas;
drop policy if exists "cargas: usuarios habilitados" on public.cargas_relaciones;
create policy "allow all" on public.movimientos for all using (true) with check (true);
create policy "allow all" on public.pendientes for all using (true) with check (true);
create policy "allow all" on public.proveedores for all using (true) with check (true);
create policy "acceso cargas" on public.cargas for all to anon, authenticated using (true) with check (true);
create policy "acceso cargas_relaciones" on public.cargas_relaciones for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.movimientos, public.pendientes, public.proveedores, public.cargas, public.cargas_relaciones to anon, authenticated;
notify pgrst, 'reload schema';
