-- ============================================================================
-- BLOQUE 1 (REVISADO): ESQUEMA SEGURO, MÁQUINA DE ESTADOS, AUDITORÍA Y RLS
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. ENUMS
create type user_role as enum ('customer', 'merchant', 'driver', 'admin');
create type payment_method as enum ('cash', 'nequi_manual', 'daviplata_manual');
create type order_status as enum (
  'pending',
  'accepted',
  'preparing',
  'ready',
  'picked_up',
  'on_the_way',
  'delivered',
  'cancelled'
);
create type ticket_status as enum ('open', 'in_progress', 'resolved', 'closed');

-- 2. FUNCIONES AUXILIARES (CON search_path FIJO)
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 3. TABLAS NÚCLEO (FLUJO VERTICAL MÍNIMO)
-- ============================================================================

create table public.zones (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  base_delivery_fee integer not null check (base_delivery_fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role user_role not null default 'customer',
  full_name text not null,
  phone text,
  zone_id uuid references public.zones(id),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon;
grant execute on function public.is_admin() to authenticated;

create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  zone_id uuid not null references public.zones(id),
  name text not null,
  category text not null,
  address text not null,
  landmark text,
  phone text not null,
  commission_rate numeric(5,2) not null default 12.00 check (commission_rate >= 0 and commission_rate <= 40),
  is_open boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  name text not null,
  description text,
  price integer not null check (price >= 0),
  image_url text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique default upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  customer_id uuid not null references public.profiles(id),
  merchant_id uuid not null references public.merchants(id),
  driver_id uuid references public.profiles(id),
  zone_id uuid not null references public.zones(id),
  status order_status not null default 'pending',
  payment_method payment_method not null default 'cash',
  payment_verified boolean not null default false,
  payment_verified_by uuid references auth.users(id),
  payment_verified_at timestamptz,
  delivery_address text not null,
  delivery_landmark text not null,
  customer_notes text,
  subtotal integer not null check (subtotal >= 0),
  delivery_fee integer not null check (delivery_fee >= 0),
  merchant_commission integer not null default 0 check (merchant_commission >= 0),
  total_amount integer not null check (total_amount = subtotal + delivery_fee),
  check (
    (not payment_verified and payment_verified_by is null and payment_verified_at is null)
    or (payment_verified and payment_verified_by is not null and payment_verified_at is not null)
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  product_name text not null,
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  subtotal integer not null check (subtotal = unit_price * quantity)
);

-- Tablas de trazabilidad y auditoría
create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  old_status order_status,
  new_status order_status not null,
  changed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid not null,
  action text not null,
  actor_id uuid references auth.users(id),
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 4. PROTECCIÓN DE COLUMNAS Y AUDITORÍA AUTOMÁTICA
-- ============================================================================

create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.handle_updated_at();

create trigger trg_merchants_updated before update on public.merchants
  for each row execute function public.handle_updated_at();

create trigger trg_products_updated before update on public.products
  for each row execute function public.handle_updated_at();

create trigger trg_orders_updated before update on public.orders
  for each row execute function public.handle_updated_at();

-- Crea un perfil básico al registrarse; el cliente completa los datos después.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data->>'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Usuario'
    ),
    coalesce(
      nullif(btrim(new.phone), ''),
      nullif(btrim(new.raw_user_meta_data->>'phone'), '')
    )
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Impide que un usuario no-admin cambie campos sensibles de su perfil.
create or replace function public.protect_profile_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    if new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.zone_id is distinct from old.zone_id then
      raise exception 'No tienes permiso para cambiar campos sensibles del perfil.';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_profile_sensitive_columns() from public, anon, authenticated;

create trigger trg_protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_sensitive_columns();

create or replace function public.protect_merchant_sensitive_columns()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    if new.owner_id is distinct from old.owner_id
      or new.zone_id is distinct from old.zone_id
      or new.commission_rate is distinct from old.commission_rate
      or new.is_active is distinct from old.is_active then
      raise exception 'No tienes permiso para cambiar campos sensibles del comercio.';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_merchant_sensitive_columns() from public, anon, authenticated;

create trigger trg_protect_merchant_columns
  before update on public.merchants
  for each row execute function public.protect_merchant_sensitive_columns();

-- Registro automático de historial de estados de pedidos
create or replace function public.log_order_status_and_audit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (tg_op = 'INSERT') or (old.status is distinct from new.status) then
    insert into public.order_status_history (order_id, old_status, new_status, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status else null end, new.status, auth.uid());
  end if;

  insert into public.audit_logs (table_name, record_id, action, actor_id, old_data, new_data)
  values (
    'orders',
    new.id,
    tg_op,
    auth.uid(),
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,
    to_jsonb(new)
  );
  return new;
end;
$$;

revoke execute on function public.log_order_status_and_audit() from public, anon, authenticated;

create trigger trg_orders_audit
  after insert or update on public.orders
  for each row execute function public.log_order_status_and_audit();

-- Auditoría sobre cambios en campos sensibles del perfil.
create or replace function public.log_profile_audit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (old.role is distinct from new.role)
     or (old.is_active is distinct from new.is_active)
     or (old.zone_id is distinct from new.zone_id) then
    insert into public.audit_logs (table_name, record_id, action, actor_id, old_data, new_data)
    values ('profiles', new.id, tg_op, auth.uid(), to_jsonb(old), to_jsonb(new));
  end if;
  return new;
end;
$$;

revoke execute on function public.log_profile_audit() from public, anon, authenticated;

create trigger trg_profiles_audit
  after update on public.profiles
  for each row execute function public.log_profile_audit();

create or replace function public.log_merchant_sensitive_audit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.owner_id is distinct from new.owner_id
     or old.zone_id is distinct from new.zone_id
     or old.commission_rate is distinct from new.commission_rate
     or old.is_active is distinct from new.is_active then
    insert into public.audit_logs (table_name, record_id, action, actor_id, old_data, new_data)
    values ('merchants', new.id, tg_op, auth.uid(), to_jsonb(old), to_jsonb(new));
  end if;
  return new;
end;
$$;

revoke execute on function public.log_merchant_sensitive_audit() from public, anon, authenticated;

create trigger trg_merchants_sensitive_audit
  after update on public.merchants
  for each row execute function public.log_merchant_sensitive_audit();

-- ============================================================================
-- 5. FUNCIONES RPC SEGURAS (CREACIÓN DE PEDIDO Y TRANSICIONES DE ESTADO)
-- ============================================================================

-- Crear pedido recalculando precios en servidor
-- p_items formato esperado: [{"product_id": "uuid", "quantity": 2}, ...]
create or replace function public.create_order_secure(
  p_merchant_id uuid,
  p_payment_method payment_method,
  p_delivery_address text,
  p_delivery_landmark text,
  p_customer_notes text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_customer_id uuid := auth.uid();
  v_customer record;
  v_merchant record;
  v_zone record;
  v_item jsonb;
  v_product record;
  v_qty integer;
  v_subtotal integer := 0;
  v_commission integer := 0;
  v_order_id uuid;
begin
  if v_customer_id is null then
    raise exception 'Debes iniciar sesión para crear un pedido.';
  end if;

  select p.* into v_customer
  from public.profiles p
  where p.id = v_customer_id
    and p.role = 'customer'
    and p.is_active = true
    and nullif(btrim(p.phone), '') is not null
  for share;
  if not found then
    raise exception 'Se requiere un perfil de cliente activo con teléfono registrado.';
  end if;

  if p_items is null
     or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'El pedido debe contener al menos un producto.';
  end if;

  select * into v_merchant from public.merchants
  where id = p_merchant_id and is_active = true and is_open = true
  for share;
  if not found then
    raise exception 'El comercio no está disponible.';
  end if;

  select * into v_zone from public.zones
  where id = v_merchant.zone_id and is_active = true
  for share;
  if not found then
    raise exception 'La zona de cobertura no está activa.';
  end if;

  -- Validar ítems y calcular subtotal real desde DB
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty is null or v_qty <= 0 then
      raise exception 'Cantidad inválida en uno de los productos.';
    end if;

    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid
      and merchant_id = p_merchant_id
      and is_available = true
    for share;
    if not found then
      raise exception 'Uno de los productos no existe o no está disponible.';
    end if;

    v_subtotal := v_subtotal + (v_product.price * v_qty);
  end loop;

  v_commission := round(v_subtotal * (v_merchant.commission_rate / 100.0))::integer;

  insert into public.orders (
    customer_id, merchant_id, zone_id, status, payment_method,
    delivery_address, delivery_landmark, customer_notes,
    subtotal, delivery_fee, merchant_commission, total_amount
  ) values (
    v_customer_id, p_merchant_id, v_zone.id, 'pending', p_payment_method,
    p_delivery_address, p_delivery_landmark, p_customer_notes,
    v_subtotal, v_zone.base_delivery_fee, v_commission, v_subtotal + v_zone.base_delivery_fee
  ) returning id into v_order_id;

  -- Insertar ítems con el precio histórico real
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products
    where id = (v_item->>'product_id')::uuid
      and merchant_id = p_merchant_id;
    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, subtotal)
    values (v_order_id, v_product.id, v_product.name, v_product.price, v_qty, v_product.price * v_qty);
  end loop;

  return v_order_id;
end;
$$;

revoke execute on function public.create_order_secure(uuid, payment_method, text, text, text, jsonb) from public, anon;
grant execute on function public.create_order_secure(uuid, payment_method, text, text, text, jsonb) to authenticated;

-- Transición de estado por el comercio
create or replace function public.merchant_update_order_status(
  p_order_id uuid,
  p_new_status order_status
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
begin
  select o.* into v_order
  from public.orders o
  join public.merchants m on m.id = o.merchant_id
  join public.profiles p on p.id = m.owner_id
  where o.id = p_order_id
    and m.owner_id = auth.uid()
    and m.is_active = true
    and p.role = 'merchant'
    and p.is_active = true
  for update of o;

  if not found then
    raise exception 'Pedido no encontrado o no autorizado.';
  end if;

  if (v_order.status = 'pending' and p_new_status in ('accepted', 'cancelled'))
     or (v_order.status = 'accepted' and p_new_status in ('preparing', 'cancelled'))
     or (v_order.status = 'preparing' and p_new_status = 'ready') then
    update public.orders set status = p_new_status where id = p_order_id;
  else
    raise exception 'Transición de estado no permitida: % -> %', v_order.status, p_new_status;
  end if;
end;
$$;

revoke execute on function public.merchant_update_order_status(uuid, order_status) from public, anon;
grant execute on function public.merchant_update_order_status(uuid, order_status) to authenticated;

-- Confirma de forma auditable los pagos manuales antes de completar la entrega.
create or replace function public.verify_order_payment(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_is_authorized boolean;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para confirmar el pago.';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;
  if not found then
    raise exception 'Pedido no encontrado.';
  end if;

  if v_order.payment_method = 'cash' then
    raise exception 'La confirmación manual aplica únicamente a pagos por transferencia.';
  end if;

  if v_order.status in ('delivered', 'cancelled') then
    raise exception 'No se puede confirmar el pago de un pedido cerrado.';
  end if;

  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active = true
      and (
        p.role = 'admin'
        or (
          p.role = 'merchant'
          and exists (
            select 1 from public.merchants m
            where m.id = v_order.merchant_id
              and m.owner_id = p.id
              and m.is_active = true
          )
        )
        or (p.role = 'driver' and v_order.driver_id = p.id)
      )
  ) into v_is_authorized;

  if not v_is_authorized then
    raise exception 'No tienes permiso para confirmar este pago.';
  end if;

  if v_order.payment_verified then
    return;
  end if;

  update public.orders
  set payment_verified = true,
      payment_verified_by = auth.uid(),
      payment_verified_at = now()
  where id = p_order_id;
end;
$$;

revoke execute on function public.verify_order_payment(uuid) from public, anon;
grant execute on function public.verify_order_payment(uuid) to authenticated;

-- Reclamar y actualizar pedido por el repartidor
create or replace function public.driver_update_order_status(
  p_order_id uuid,
  p_new_status order_status
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order record;
  v_is_driver boolean;
begin
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'driver' and is_active = true
  ) into v_is_driver;

  if not v_is_driver then
    raise exception 'Solo los repartidores activos pueden ejecutar esta acción.';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Pedido no encontrado.';
  end if;

  -- Reclamar pedido listo sin asignar
  if v_order.status = 'ready' and v_order.driver_id is null and p_new_status = 'picked_up' then
    update public.orders set driver_id = auth.uid(), status = 'picked_up' where id = p_order_id;
  elsif v_order.driver_id = auth.uid() and (
    (v_order.status = 'picked_up' and p_new_status = 'on_the_way')
    or (v_order.status = 'on_the_way' and p_new_status = 'delivered')
  ) then
    if p_new_status = 'delivered'
       and v_order.payment_method <> 'cash'
       and not v_order.payment_verified then
      raise exception 'Confirma el pago manual antes de completar la entrega.';
    end if;
    update public.orders set status = p_new_status where id = p_order_id;
  else
    raise exception 'Transición de estado no permitida para el repartidor.';
  end if;
end;
$$;

revoke execute on function public.driver_update_order_status(uuid, order_status) from public, anon;
grant execute on function public.driver_update_order_status(uuid, order_status) to authenticated;

-- ============================================================================
-- 6. PRIVILEGIOS EXPLÍCITOS E INMUTABILIDAD DE AUDITORÍA
-- ============================================================================

revoke update, delete on public.audit_logs from anon, authenticated;
revoke update, delete on public.order_status_history from anon, authenticated;
revoke insert, update, delete on public.orders from anon, authenticated;
revoke insert, update, delete on public.order_items from anon, authenticated;

-- ============================================================================
-- 7. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.zones enable row level security;
alter table public.profiles enable row level security;
alter table public.merchants enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.audit_logs enable row level security;

create policy "zones_read_all" on public.zones for select using (true);
create policy "zones_admin_all" on public.zones for all using (public.is_admin());

create policy "profiles_own_select" on public.profiles for select using (auth.uid() = id or public.is_admin());
create policy "profiles_own_update" on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);
create policy "profiles_admin_update" on public.profiles for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "merchants_read_active" on public.merchants for select using (is_active = true or owner_id = auth.uid() or public.is_admin());
create policy "merchants_owner_update" on public.merchants for update
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

create policy "products_read_available" on public.products for select using (
  (
    is_available = true
    and exists (
      select 1 from public.merchants m
      where m.id = products.merchant_id
        and m.is_active = true
        and m.is_open = true
    )
  )
  or exists (select 1 from public.merchants m where m.id = products.merchant_id and m.owner_id = auth.uid())
  or public.is_admin()
);
create policy "products_owner_all" on public.products for all using (
  exists (select 1 from public.merchants m where m.id = products.merchant_id and m.owner_id = auth.uid())
  or public.is_admin()
);

create policy "orders_select_authorized" on public.orders for select using (
  customer_id = auth.uid()
  or (driver_id = auth.uid() and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'driver' and p.is_active = true
  ))
  or exists (select 1 from public.merchants m where m.id = orders.merchant_id and m.owner_id = auth.uid())
  or (status = 'ready' and driver_id is null and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'driver' and p.is_active = true
  ))
  or public.is_admin()
);

create policy "order_items_select" on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_items.order_id and (
    o.customer_id = auth.uid() or o.driver_id = auth.uid() or public.is_admin()
    or exists (select 1 from public.merchants m where m.id = o.merchant_id and m.owner_id = auth.uid())
  ))
);

create policy "order_history_select" on public.order_status_history for select using (
  exists (select 1 from public.orders o where o.id = order_status_history.order_id and (
    o.customer_id = auth.uid() or o.driver_id = auth.uid() or public.is_admin()
    or exists (select 1 from public.merchants m where m.id = o.merchant_id and m.owner_id = auth.uid())
  ))
);

create policy "audit_admin_select" on public.audit_logs for select using (public.is_admin());

-- Datos semilla iniciales
insert into public.zones (name, slug, base_delivery_fee) values
  ('Arjona (Casco Urbano)', 'arjona', 3500),
  ('Turbaco', 'turbaco', 4000),
  ('Gambote / Sincerín', 'gambote-sincerin', 8000)
on conflict (slug) do nothing;