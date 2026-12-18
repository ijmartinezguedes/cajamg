-- CAJA MG · Módulo Seguimiento de Cargas
-- Pegar completo en Supabase > SQL Editor > Run. Se puede correr más de una vez sin perder datos.
-- Solo crea tablas nuevas: no toca movimientos, proveedores, pendientes ni email_sync_state.

create table if not exists public.cargas (
  id               text primary key,
  ref_int          text not null default '',
  cliente          text not null,
  ref_cliente      text not null default '',
  mercaderia       text not null default '',
  shipper          text not null default '',
  modo             text not null default 'Marítimo',
  puerto           text not null default '',
  cantidad         text not null default '',
  transportista    text not null default '',
  booking          text not null default '',
  buque            text not null default '',
  contenedores     text not null default '',
  ets              date,
  trasbordo        text not null default '',
  eta              date,
  terminal         text not null default '',
  stock            text not null default '',
  devolucion       text not null default '',
  estado           text not null default '',
  canal            text not null default '',
  responsable      text not null default '',
  transporte_local text not null default '',
  agente_carga     text not null default '',
  observaciones    text not null default '',
  carpeta          text not null default '',
  tracking         text not null default '',
  checklist        jsonb not null default '{}'::jsonb,
  ejemplo          jsonb,
  updated_by       text not null default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.cargas_relaciones (
  id         text primary key,
  cliente    text not null,
  tipo       text not null default '',
  proveedor  text not null,
  contacto   text not null default '',
  obs        text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists cargas_eta_idx on public.cargas (eta);

create or replace function public.cargas_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists cargas_updated_at on public.cargas;
create trigger cargas_updated_at before update on public.cargas
  for each row execute function public.cargas_set_updated_at();

-- Mismo esquema de acceso que el resto de CAJA MG (acceso público con la clave anon).
alter table public.cargas enable row level security;
alter table public.cargas_relaciones enable row level security;

drop policy if exists "acceso cargas" on public.cargas;
create policy "acceso cargas" on public.cargas
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "acceso cargas_relaciones" on public.cargas_relaciones;
create policy "acceso cargas_relaciones" on public.cargas_relaciones
  for all to anon, authenticated using (true) with check (true);

grant select, insert, update, delete on public.cargas, public.cargas_relaciones to anon, authenticated;

notify pgrst, 'reload schema';
alter table public.cargas add column if not exists deposito text not null default '';
