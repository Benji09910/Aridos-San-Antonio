-- =====================================================================
-- Áridos San Antonio · base de datos en Supabase
-- Pegar completo en Supabase → SQL Editor → New query → Run.
-- Se puede volver a correr sin perder datos (todo es "if not exists" / "or replace").
-- =====================================================================

-- ---------- Productos ----------
-- stock = stock base (último conteo); stock_fecha = cuándo se contó.
-- El stock actual = stock base − ventas no anuladas posteriores a stock_fecha
-- (vista productos_con_stock). Sin stock_fecha, cuentan todas las ventas.
create table if not exists public.productos (
  codigo        text primary key,
  nombre        text not null,
  detalle       text not null default '',
  marca         text not null default '',
  categoria     text not null default '',
  unidad        text not null default 'unidad',
  precio        numeric not null default 0,
  stock         numeric not null default 0,
  stock_fecha   timestamptz,
  stock_minimo  numeric not null default 0,
  alias         text not null default '',
  competencia   jsonb,
  creado        timestamptz not null default now(),
  actualizado   timestamptz not null default now()
);

-- La fecha del conteo la pone el servidor (no el reloj de cada equipo):
-- si el equipo manda una stock_fecha distinta, se reemplaza por now().
create or replace function public.productos_fechas() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.stock_fecha is not null then new.stock_fecha := now(); end if;
  elsif new.stock_fecha is distinct from old.stock_fecha then
    new.stock_fecha := now();
  end if;
  new.actualizado := now();
  return new;
end $$;

drop trigger if exists productos_fechas on public.productos;
create trigger productos_fechas before insert or update on public.productos
  for each row execute function public.productos_fechas();

-- ---------- Ventas ----------
create sequence if not exists public.ventas_numero_seq;

create table if not exists public.ventas (
  numero           text primary key default ('V-' || lpad(nextval('public.ventas_numero_seq')::text, 4, '0')),
  fecha            timestamptz not null default now(),
  cliente          text not null default '',
  cotizacion       text,
  total            numeric not null default 0,
  anulada          boolean not null default false,
  fecha_anulacion  timestamptz
);
alter sequence public.ventas_numero_seq owned by public.ventas.numero;
create index if not exists ventas_fecha_idx on public.ventas (fecha desc);

-- Una fila por producto vendido. Guarda nombre y precio del momento.
create table if not exists public.venta_items (
  id        bigint generated always as identity primary key,
  venta     text not null references public.ventas (numero) on delete cascade,
  linea     int not null,
  codigo    text not null,
  nombre    text not null,
  unidad    text not null default '',
  precio    numeric not null,
  cantidad  numeric not null
);
create index if not exists venta_items_codigo_idx on public.venta_items (codigo);
create index if not exists venta_items_venta_idx on public.venta_items (venta);

-- ---------- Cotizaciones ----------
create sequence if not exists public.cotizaciones_numero_seq;

create table if not exists public.cotizaciones (
  numero   text primary key default ('C-' || lpad(nextval('public.cotizaciones_numero_seq')::text, 4, '0')),
  fecha    timestamptz not null default now(),
  cliente  text not null default '',
  items    jsonb not null default '[]',
  total    numeric not null default 0
);
alter sequence public.cotizaciones_numero_seq owned by public.cotizaciones.numero;
create index if not exists cotizaciones_fecha_idx on public.cotizaciones (fecha desc);

-- ---------- Stock actual ----------
create or replace view public.productos_con_stock with (security_invoker = true) as
select p.*,
       round(p.stock - coalesce((
         select sum(vi.cantidad)
         from public.venta_items vi
         join public.ventas v on v.numero = vi.venta
         where vi.codigo = p.codigo
           and not v.anulada
           and (p.stock_fecha is null or v.fecha > p.stock_fecha)
       ), 0), 3) as stock_actual
from public.productos p;

-- ---------- Registrar una venta (encabezado + productos en una sola operación) ----------
create or replace function public.registrar_venta(p_items jsonb, p_cliente text default '', p_cotizacion text default null)
returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  v_numero text;
  v_fecha  timestamptz;
  v_total  numeric;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos';
  end if;

  select coalesce(sum(round((i->>'precio')::numeric * (i->>'cantidad')::numeric)), 0)
    into v_total
    from jsonb_array_elements(p_items) as i;

  insert into ventas (cliente, cotizacion, total)
  values (coalesce(btrim(p_cliente), ''), nullif(p_cotizacion, ''), v_total)
  returning numero, fecha into v_numero, v_fecha;

  insert into venta_items (venta, linea, codigo, nombre, unidad, precio, cantidad)
  select v_numero, t.ord::int, t.i->>'codigo', t.i->>'nombre', coalesce(t.i->>'unidad', ''),
         (t.i->>'precio')::numeric, round((t.i->>'cantidad')::numeric, 3)
  from jsonb_array_elements(p_items) with ordinality as t(i, ord);

  return jsonb_build_object('numero', v_numero, 'fecha', v_fecha, 'total', v_total);
end $$;

-- ---------- Seguridad: solo equipos que ingresaron la clave de la empresa ----------
-- (usuario autenticado). Sin sesión no se puede leer ni modificar nada.
alter table public.productos    enable row level security;
alter table public.ventas       enable row level security;
alter table public.venta_items  enable row level security;
alter table public.cotizaciones enable row level security;

drop policy if exists "empresa" on public.productos;
drop policy if exists "empresa" on public.ventas;
drop policy if exists "empresa" on public.venta_items;
drop policy if exists "empresa" on public.cotizaciones;
create policy "empresa" on public.productos    for all to authenticated using (true) with check (true);
create policy "empresa" on public.ventas       for all to authenticated using (true) with check (true);
create policy "empresa" on public.venta_items  for all to authenticated using (true) with check (true);
create policy "empresa" on public.cotizaciones for all to authenticated using (true) with check (true);

revoke all on public.productos, public.ventas, public.venta_items, public.cotizaciones, public.productos_con_stock from anon;
grant select, insert, update, delete on public.productos, public.ventas, public.venta_items, public.cotizaciones to authenticated;
grant select on public.productos_con_stock to authenticated;
grant usage on sequence public.ventas_numero_seq, public.cotizaciones_numero_seq to authenticated;

revoke execute on function public.registrar_venta(jsonb, text, text) from public, anon;
grant execute on function public.registrar_venta(jsonb, text, text) to authenticated;

-- ---------- Tiempo real: avisar a los demás equipos de cada cambio ----------
do $$
declare t text;
begin
  foreach t in array array['productos', 'ventas', 'venta_items', 'cotizaciones'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
