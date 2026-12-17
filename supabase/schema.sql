-- =====================================================================
--  SAN CAFE  ·  QR Table Ordering System  ·  Supabase SQL
--  Indira Nagar, Neyveli
--
--  HOW TO USE
--  1. Supabase Dashboard → SQL Editor → New query
--  2. Paste this WHOLE file → Run
--  3. Safe to run again later (it will not delete your data).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. STAFF PROFILES & ROLES
--    roles: admin | chef | waiter | cashier | none (no access)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  role        text not null default 'none'
              check (role in ('none','admin','chef','waiter','cashier')),
  created_at  timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- create profiles for users that already exist
insert into public.profiles (id, email, full_name)
select id, email, split_part(email, '@', 1) from auth.users
on conflict (id) do nothing;

create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'none');
$$;

create or replace function public.has_role(p_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() = any(p_roles);
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() in ('admin','chef','waiter','cashier');
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() = 'admin';
$$;

-- ---------------------------------------------------------------------
-- 2. CAFE SETTINGS (single row)
-- ---------------------------------------------------------------------
create table if not exists public.cafe_settings (
  id               int primary key default 1 check (id = 1),
  cafe_name        text not null default 'SAN CAFE',
  tagline          text default 'Burgers · Pizza · Mojitos · Biryani',
  address          text default 'Indira Nagar, Neyveli, Tamil Nadu',
  phone            text default '+91 98765 43210',
  gstin            text default '',
  tax_percent      numeric(5,2) not null default 0 check (tax_percent >= 0 and tax_percent <= 50),
  currency_symbol  text not null default '₹',
  bill_footer      text default 'Thank you! Visit again 🙏',
  updated_at       timestamptz not null default now()
);
insert into public.cafe_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 3. MENU
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  icon            text default '🍽️',
  sort_order      int not null default 0,
  is_active       boolean not null default true,
  available_from  time,          -- e.g. 12:00 for lunch-only items (IST)
  available_to    time,          -- e.g. 16:00
  created_at      timestamptz not null default now()
);

create table if not exists public.menu_items (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references public.categories(id) on delete restrict,
  name         text not null,
  description  text default '',
  price        numeric(10,2) not null check (price >= 0),
  is_veg       boolean not null default true,
  image_url    text,
  in_stock     boolean not null default true,
  is_active    boolean not null default true,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists menu_items_category_idx on public.menu_items(category_id);

-- ---------------------------------------------------------------------
-- 4. TABLES (one QR code per table)
-- ---------------------------------------------------------------------
create table if not exists public.cafe_tables (
  id         int primary key check (id > 0),   -- table number
  label      text,
  is_active  boolean not null default true
);
insert into public.cafe_tables (id, label)
select g, 'Table ' || g from generate_series(1, 10) g
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 5. SESSIONS → ORDERS → ORDER ITEMS → BILLS
--    A session = one customer's visit at a table (one bill).
--    A session can have many orders (rounds).
-- ---------------------------------------------------------------------
create table if not exists public.table_sessions (
  id             uuid primary key default gen_random_uuid(),
  table_id       int not null references public.cafe_tables(id),
  customer_name  text not null,
  access_token   uuid not null unique default gen_random_uuid(),
  source         text not null default 'qr' check (source in ('qr','staff')),
  status         text not null default 'open' check (status in ('open','billed','closed','cancelled')),
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  closed_at      timestamptz
);
create index if not exists table_sessions_status_idx on public.table_sessions(status);

create sequence if not exists public.order_no_seq;

create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       bigint not null default nextval('public.order_no_seq'),
  session_id     uuid not null references public.table_sessions(id) on delete cascade,
  table_id       int not null references public.cafe_tables(id),
  customer_name  text not null,
  status         text not null default 'pending'
                 check (status in ('pending','preparing','ready','served','cancelled')),
  note           text default '',
  source         text not null default 'qr' check (source in ('qr','staff')),
  is_edited      boolean not null default false,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists orders_session_idx on public.orders(session_id);
create index if not exists orders_status_idx on public.orders(status);

create table if not exists public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  menu_item_id  uuid references public.menu_items(id) on delete set null,
  item_name     text not null,
  unit_price    numeric(10,2) not null,
  qty           int not null check (qty between 1 and 50),
  is_veg        boolean,
  created_at    timestamptz not null default now()
);
create index if not exists order_items_order_idx on public.order_items(order_id);

create sequence if not exists public.bill_no_seq;

create table if not exists public.bills (
  id              uuid primary key default gen_random_uuid(),
  bill_no         text not null unique default ('SAN-' || lpad(nextval('public.bill_no_seq')::text, 5, '0')),
  session_id      uuid not null unique references public.table_sessions(id) on delete cascade,
  table_id        int not null,
  customer_name   text not null,
  items           jsonb not null default '[]',
  subtotal        numeric(10,2) not null default 0,
  discount        numeric(10,2) not null default 0,
  tax_percent     numeric(5,2) not null default 0,
  tax_amount      numeric(10,2) not null default 0,
  round_off       numeric(10,2) not null default 0,
  total           numeric(10,2) not null default 0,
  payment_status  text not null default 'unpaid' check (payment_status in ('unpaid','paid')),
  payment_method  text check (payment_method in ('cash','upi','card')),
  generated_by    uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now(),
  paid_at         timestamptz
);
create index if not exists bills_created_idx on public.bills(created_at);

-- updated_at helper
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists trg_menu_items_touch on public.menu_items;
create trigger trg_menu_items_touch before update on public.menu_items
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_orders_touch on public.orders;
create trigger trg_orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY
--    Customers (no login) can only READ the menu. Everything they
--    write goes through the secure functions in section 7.
-- ---------------------------------------------------------------------
alter table public.profiles        enable row level security;
alter table public.cafe_settings   enable row level security;
alter table public.categories      enable row level security;
alter table public.menu_items      enable row level security;
alter table public.cafe_tables     enable row level security;
alter table public.table_sessions  enable row level security;
alter table public.orders          enable row level security;
alter table public.order_items     enable row level security;
alter table public.bills           enable row level security;

-- profiles
drop policy if exists "profiles read"   on public.profiles;
drop policy if exists "profiles admin"  on public.profiles;
create policy "profiles read"  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profiles admin" on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- settings
drop policy if exists "settings read"  on public.cafe_settings;
drop policy if exists "settings admin" on public.cafe_settings;
create policy "settings read"  on public.cafe_settings for select to anon, authenticated using (true);
create policy "settings admin" on public.cafe_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- categories
drop policy if exists "categories read"  on public.categories;
drop policy if exists "categories admin" on public.categories;
create policy "categories read"  on public.categories for select to anon, authenticated
  using (is_active or public.is_staff());
create policy "categories admin" on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- menu items
drop policy if exists "menu read"  on public.menu_items;
drop policy if exists "menu admin" on public.menu_items;
create policy "menu read"  on public.menu_items for select to anon, authenticated
  using (is_active or public.is_staff());
create policy "menu admin" on public.menu_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- tables
drop policy if exists "tables read"  on public.cafe_tables;
drop policy if exists "tables admin" on public.cafe_tables;
create policy "tables read"  on public.cafe_tables for select to anon, authenticated using (true);
create policy "tables admin" on public.cafe_tables for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- sessions / orders / items / bills: staff can read, writes only via functions
drop policy if exists "sessions staff read" on public.table_sessions;
create policy "sessions staff read" on public.table_sessions for select to authenticated
  using (public.is_staff());

drop policy if exists "orders staff read" on public.orders;
create policy "orders staff read" on public.orders for select to authenticated
  using (public.is_staff());

drop policy if exists "order items staff read" on public.order_items;
create policy "order items staff read" on public.order_items for select to authenticated
  using (public.is_staff());

drop policy if exists "bills staff read" on public.bills;
create policy "bills staff read" on public.bills for select to authenticated
  using (public.is_staff());

-- ---------------------------------------------------------------------
-- 7. SECURE FUNCTIONS (RPC)
-- ---------------------------------------------------------------------

-- time window check (handles windows that cross midnight)
create or replace function public._in_window(p_now time, p_from time, p_to time)
returns boolean language sql immutable as $$
  select case
    when p_from is null or p_to is null then true
    when p_from <= p_to then p_now between p_from and p_to
    else p_now >= p_from or p_now <= p_to
  end;
$$;

-- validates items against the live menu and inserts them (prices come from DB)
create or replace function public._add_order_items(p_order_id uuid, p_items jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_el    jsonb;
  v_item  public.menu_items%rowtype;
  v_cat   public.categories%rowtype;
  v_qty   int;
  v_count int := 0;
  v_now   time := (now() at time zone 'Asia/Kolkata')::time;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Please add at least one item';
  end if;
  if jsonb_array_length(p_items) > 40 then
    raise exception 'Too many different items in one order';
  end if;

  for v_el in select value from jsonb_array_elements(p_items) loop
    v_qty := coalesce((v_el->>'qty')::int, 0);
    if v_qty < 1 or v_qty > 50 then
      raise exception 'Quantity must be between 1 and 50';
    end if;

    select * into v_item from public.menu_items where id = (v_el->>'menu_item_id')::uuid;
    if not found or not v_item.is_active then
      raise exception 'An item in your order is no longer on the menu';
    end if;
    if not v_item.in_stock then
      raise exception '% is out of stock', v_item.name;
    end if;

    select * into v_cat from public.categories where id = v_item.category_id;
    if not v_cat.is_active then
      raise exception '% is not available right now', v_item.name;
    end if;
    if not public._in_window(v_now, v_cat.available_from, v_cat.available_to) then
      raise exception '% is available only from % to %', v_item.name,
        to_char(v_cat.available_from, 'HH12:MI AM'), to_char(v_cat.available_to, 'HH12:MI AM');
    end if;

    insert into public.order_items (order_id, menu_item_id, item_name, unit_price, qty, is_veg)
    values (p_order_id, v_item.id, v_item.name, v_item.price, v_qty, v_item.is_veg);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- builds the JSON the customer/staff screens use for one session
create or replace function public._session_json(p_session_id uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'session', jsonb_build_object(
        'id', s.id, 'table_id', s.table_id, 'customer_name', s.customer_name,
        'status', s.status, 'source', s.source, 'created_at', s.created_at),
    'orders', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', o.id, 'order_no', o.order_no, 'status', o.status, 'note', o.note,
          'is_edited', o.is_edited, 'source', o.source, 'created_at', o.created_at,
          'items', coalesce((
             select jsonb_agg(jsonb_build_object(
               'id', oi.id, 'menu_item_id', oi.menu_item_id, 'name', oi.item_name,
               'price', oi.unit_price, 'qty', oi.qty, 'is_veg', oi.is_veg) order by oi.created_at, oi.item_name)
             from public.order_items oi where oi.order_id = o.id), '[]'::jsonb)
        ) order by o.created_at)
        from public.orders o where o.session_id = s.id), '[]'::jsonb),
    'bill', (select to_jsonb(b) - 'generated_by' from public.bills b where b.session_id = s.id)
  )
  from public.table_sessions s where s.id = p_session_id;
$$;

-- ---------- CUSTOMER (no login) ----------

create or replace function public.start_session(p_table_id int, p_customer_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_s    public.table_sessions%rowtype;
begin
  if length(v_name) < 2 or length(v_name) > 40 then
    raise exception 'Please enter your name (2 to 40 letters)';
  end if;
  if not exists (select 1 from public.cafe_tables where id = p_table_id and is_active) then
    raise exception 'This table QR is not valid. Please ask the staff.';
  end if;
  insert into public.table_sessions (table_id, customer_name, source)
  values (p_table_id, v_name, 'qr')
  returning * into v_s;
  return jsonb_build_object('session_id', v_s.id, 'token', v_s.access_token,
                            'table_id', v_s.table_id, 'customer_name', v_s.customer_name);
end $$;

create or replace function public.get_session(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from public.table_sessions where access_token = p_token;
  if v_id is null then return null; end if;
  return public._session_json(v_id);
end $$;

create or replace function public.place_order(p_token uuid, p_items jsonb, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_s public.table_sessions%rowtype;
  v_o public.orders%rowtype;
begin
  select * into v_s from public.table_sessions where access_token = p_token for update;
  if not found then
    raise exception 'Your session has expired. Please scan the table QR again.';
  end if;
  if v_s.status <> 'open' then
    raise exception 'This bill is already closed. Please start a new order.';
  end if;

  insert into public.orders (session_id, table_id, customer_name, note, source)
  values (v_s.id, v_s.table_id, v_s.customer_name, left(coalesce(p_note, ''), 300), 'qr')
  returning * into v_o;

  perform public._add_order_items(v_o.id, p_items);
  return jsonb_build_object('order_id', v_o.id, 'order_no', v_o.order_no);
end $$;

create or replace function public.update_order(p_token uuid, p_order_id uuid, p_items jsonb, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_o public.orders%rowtype;
begin
  select o.* into v_o
  from public.orders o join public.table_sessions s on s.id = o.session_id
  where o.id = p_order_id and s.access_token = p_token and s.status = 'open'
  for update of o;
  if not found then raise exception 'Order not found'; end if;
  if v_o.status <> 'pending' then
    raise exception 'The kitchen has already started this order, so it cannot be edited now. You can place a new order instead.';
  end if;

  delete from public.order_items where order_id = v_o.id;
  perform public._add_order_items(v_o.id, p_items);
  update public.orders set note = left(coalesce(p_note, ''), 300), is_edited = true where id = v_o.id;
  return jsonb_build_object('order_id', v_o.id, 'order_no', v_o.order_no);
end $$;

create or replace function public.cancel_order(p_token uuid, p_order_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_o public.orders%rowtype;
begin
  select o.* into v_o
  from public.orders o join public.table_sessions s on s.id = o.session_id
  where o.id = p_order_id and s.access_token = p_token and s.status = 'open'
  for update of o;
  if not found then raise exception 'Order not found'; end if;
  if v_o.status <> 'pending' then
    raise exception 'The kitchen has already started this order, so it cannot be cancelled. Please talk to the staff.';
  end if;
  update public.orders set status = 'cancelled' where id = v_o.id;
end $$;

-- ---------- STAFF (login required) ----------

create or replace function public.staff_get_session(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  return public._session_json(p_session_id);
end $$;

-- waiter takes an order on phone. p_session_id = add to an existing open bill (optional)
create or replace function public.staff_place_order(
  p_table_id int, p_customer_name text, p_items jsonb,
  p_note text default '', p_session_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_s    public.table_sessions%rowtype;
  v_o    public.orders%rowtype;
  v_name text := btrim(coalesce(p_customer_name, ''));
begin
  if not public.has_role(array['admin','waiter','cashier']) then
    raise exception 'Not allowed';
  end if;

  if p_session_id is not null then
    select * into v_s from public.table_sessions where id = p_session_id for update;
    if not found or v_s.status <> 'open' then
      raise exception 'That bill is already closed. Start a new customer.';
    end if;
  else
    if v_name = '' then v_name := 'Guest'; end if;
    if length(v_name) > 40 then raise exception 'Name is too long'; end if;
    if not exists (select 1 from public.cafe_tables where id = p_table_id and is_active) then
      raise exception 'Invalid table';
    end if;
    insert into public.table_sessions (table_id, customer_name, source, created_by)
    values (p_table_id, v_name, 'staff', auth.uid())
    returning * into v_s;
  end if;

  insert into public.orders (session_id, table_id, customer_name, note, source, created_by)
  values (v_s.id, v_s.table_id, v_s.customer_name, left(coalesce(p_note, ''), 300), 'staff', auth.uid())
  returning * into v_o;

  perform public._add_order_items(v_o.id, p_items);
  return jsonb_build_object('order_id', v_o.id, 'order_no', v_o.order_no, 'session_id', v_s.id);
end $$;

create or replace function public.staff_update_order(p_order_id uuid, p_items jsonb, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_o public.orders%rowtype;
begin
  if not public.has_role(array['admin','waiter','cashier']) then
    raise exception 'Not allowed';
  end if;
  select o.* into v_o
  from public.orders o join public.table_sessions s on s.id = o.session_id
  where o.id = p_order_id and s.status = 'open'
  for update of o;
  if not found then raise exception 'Order not found or bill already generated'; end if;
  if v_o.status in ('served','cancelled') then
    raise exception 'Served or cancelled orders cannot be edited';
  end if;

  delete from public.order_items where order_id = v_o.id;
  perform public._add_order_items(v_o.id, p_items);
  update public.orders set note = left(coalesce(p_note, ''), 300), is_edited = true where id = v_o.id;
  return jsonb_build_object('order_id', v_o.id, 'order_no', v_o.order_no);
end $$;

create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare v_o public.orders%rowtype; v_sess text;
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  if p_status not in ('pending','preparing','ready','served','cancelled') then
    raise exception 'Invalid status';
  end if;
  select * into v_o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  select status into v_sess from public.table_sessions where id = v_o.session_id;
  if v_sess <> 'open' then raise exception 'Bill already generated for this order'; end if;
  update public.orders set status = p_status where id = p_order_id;
end $$;

-- chef / admin: mark item in stock or out of stock (customers see it live)
create or replace function public.set_item_stock(p_item_id uuid, p_in_stock boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(array['admin','chef']) then raise exception 'Not allowed'; end if;
  update public.menu_items set in_stock = p_in_stock where id = p_item_id;
end $$;

-- cashier: mark everything delivered and create the bill automatically
create or replace function public.generate_bill(p_session_id uuid, p_discount numeric default 0)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_s        public.table_sessions%rowtype;
  v_tax_pct  numeric;
  v_items    jsonb;
  v_sub      numeric;
  v_disc     numeric;
  v_tax      numeric;
  v_raw      numeric;
  v_total    numeric;
  v_b        public.bills%rowtype;
begin
  if not public.has_role(array['admin','cashier']) then raise exception 'Not allowed'; end if;

  select * into v_s from public.table_sessions where id = p_session_id for update;
  if not found then raise exception 'Session not found'; end if;
  if v_s.status <> 'open' then raise exception 'Bill already generated'; end if;

  if not exists (select 1 from public.orders where session_id = v_s.id and status <> 'cancelled') then
    raise exception 'No orders to bill';
  end if;

  update public.orders set status = 'served'
  where session_id = v_s.id and status not in ('served','cancelled');

  select coalesce(jsonb_agg(jsonb_build_object(
           'name', t.item_name, 'price', t.unit_price, 'qty', t.q,
           'amount', t.unit_price * t.q, 'is_veg', t.is_veg) order by t.item_name), '[]'::jsonb),
         coalesce(sum(t.unit_price * t.q), 0)
    into v_items, v_sub
  from (
    select oi.item_name, oi.unit_price, bool_and(oi.is_veg) as is_veg, sum(oi.qty) as q
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.session_id = v_s.id and o.status <> 'cancelled'
    group by oi.item_name, oi.unit_price
  ) t;

  select tax_percent into v_tax_pct from public.cafe_settings where id = 1;
  v_tax_pct := 0; -- no GST on bills
  v_disc    := least(greatest(coalesce(p_discount, 0), 0), v_sub);
  v_tax     := round((v_sub - v_disc) * v_tax_pct / 100, 2);
  v_raw     := v_sub - v_disc + v_tax;
  v_total   := round(v_raw);

  insert into public.bills (session_id, table_id, customer_name, items, subtotal, discount,
                            tax_percent, tax_amount, round_off, total, generated_by)
  values (v_s.id, v_s.table_id, v_s.customer_name, v_items, v_sub, v_disc,
          v_tax_pct, v_tax, v_total - v_raw, v_total, auth.uid())
  returning * into v_b;

  update public.table_sessions set status = 'billed', closed_at = now() where id = v_s.id;
  return to_jsonb(v_b);
end $$;

create or replace function public.mark_bill_paid(p_bill_id uuid, p_method text)
returns void language plpgsql security definer set search_path = public as $$
declare v_b public.bills%rowtype;
begin
  if not public.has_role(array['admin','cashier']) then raise exception 'Not allowed'; end if;
  if p_method not in ('cash','upi','card') then raise exception 'Invalid payment method'; end if;
  update public.bills set payment_status = 'paid', payment_method = p_method, paid_at = now()
  where id = p_bill_id returning * into v_b;
  if not found then raise exception 'Bill not found'; end if;
  update public.table_sessions set status = 'closed' where id = v_b.session_id;
end $$;

-- cashier/admin: close an empty or mistaken session without billing
create or replace function public.cancel_session(p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role(array['admin','cashier']) then raise exception 'Not allowed'; end if;
  update public.orders set status = 'cancelled'
  where session_id = p_session_id and status <> 'served';
  update public.table_sessions set status = 'cancelled', closed_at = now()
  where id = p_session_id and status = 'open';
end $$;

-- function permissions
revoke all on function public._add_order_items(uuid, jsonb) from public, anon, authenticated;
revoke all on function public._session_json(uuid)          from public, anon, authenticated;
revoke all on function public.handle_new_user()             from public, anon, authenticated;

grant execute on function public.start_session(int, text)                   to anon, authenticated;
grant execute on function public.get_session(uuid)                          to anon, authenticated;
grant execute on function public.place_order(uuid, jsonb, text)             to anon, authenticated;
grant execute on function public.update_order(uuid, uuid, jsonb, text)      to anon, authenticated;
grant execute on function public.cancel_order(uuid, uuid)                   to anon, authenticated;

revoke all on function public.staff_get_session(uuid)                          from public, anon;
revoke all on function public.staff_place_order(int, text, jsonb, text, uuid)  from public, anon;
revoke all on function public.staff_update_order(uuid, jsonb, text)            from public, anon;
revoke all on function public.set_order_status(uuid, text)                     from public, anon;
revoke all on function public.set_item_stock(uuid, boolean)                    from public, anon;
revoke all on function public.generate_bill(uuid, numeric)                     from public, anon;
revoke all on function public.mark_bill_paid(uuid, text)                       from public, anon;
revoke all on function public.cancel_session(uuid)                             from public, anon;
grant execute on function public.staff_get_session(uuid)                          to authenticated;
grant execute on function public.staff_place_order(int, text, jsonb, text, uuid)  to authenticated;
grant execute on function public.staff_update_order(uuid, jsonb, text)            to authenticated;
grant execute on function public.set_order_status(uuid, text)                     to authenticated;
grant execute on function public.set_item_stock(uuid, boolean)                    to authenticated;
grant execute on function public.generate_bill(uuid, numeric)                     to authenticated;
grant execute on function public.mark_bill_paid(uuid, text)                       to authenticated;
grant execute on function public.cancel_session(uuid)                             to authenticated;

-- ---------------------------------------------------------------------
-- 8. REALTIME (live kitchen screen + live stock updates)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['orders','order_items','menu_items','categories','table_sessions','bills','cafe_settings'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 9. STARTER MENU (only added if the menu is empty)
--    Edit / add more items later from the Admin panel.
-- ---------------------------------------------------------------------
do $$
declare
  c_burger uuid; c_pizza uuid; c_mojito uuid; c_rice uuid; c_biryani uuid;
begin
  if exists (select 1 from public.categories) then return; end if;

  insert into public.categories (name, icon, sort_order) values ('Burgers', '🍔', 1) returning id into c_burger;
  insert into public.categories (name, icon, sort_order) values ('Pizza', '🍕', 2) returning id into c_pizza;
  insert into public.categories (name, icon, sort_order) values ('Mojitos', '🍹', 3) returning id into c_mojito;
  insert into public.categories (name, icon, sort_order) values ('Rice & Noodles', '🍜', 4) returning id into c_rice;
  insert into public.categories (name, icon, sort_order, available_from, available_to)
       values ('Biryani (Lunch)', '🍛', 5, '12:00', '16:00') returning id into c_biryani;

  insert into public.menu_items (category_id, name, description, price, is_veg, sort_order) values
    (c_burger,  'Classic Veg Burger',        'Crispy veg patty, lettuce, tomato & house mayo',      99,  true,  1),
    (c_burger,  'Paneer Tikka Burger',       'Tandoori paneer, onions & mint mayo',                 129, true,  2),
    (c_burger,  'Crispy Chicken Burger',     'Golden fried chicken, slaw & spicy mayo',             139, false, 3),
    (c_burger,  'Spicy Zinger Burger',       'Hot & crunchy chicken fillet with jalapeños',         159, false, 4),
    (c_burger,  'Double Chicken Cheese Burger','Two chicken patties, double cheese',                179, false, 5),

    (c_pizza,   'Margherita Pizza',          'Tomato sauce, mozzarella & basil',                    199, true,  1),
    (c_pizza,   'Farmhouse Veg Pizza',       'Capsicum, onion, tomato, mushroom & corn',            249, true,  2),
    (c_pizza,   'Paneer Tikka Pizza',        'Spiced paneer, onion & capsicum',                     269, true,  3),
    (c_pizza,   'BBQ Chicken Pizza',         'Smoky BBQ chicken & onions',                          289, false, 4),
    (c_pizza,   'Peri Peri Chicken Pizza',   'Peri peri chicken, jalapeños & cheese',               299, false, 5),

    (c_mojito,  'Classic Mint Mojito',       'Fresh mint, lime & soda',                             99,  true,  1),
    (c_mojito,  'Blue Curacao Mojito',       'Blue curacao, lime & mint',                           119, true,  2),
    (c_mojito,  'Watermelon Mojito',         'Fresh watermelon, mint & lime',                       119, true,  3),
    (c_mojito,  'Green Apple Mojito',        'Green apple, mint & soda',                            119, true,  4),
    (c_mojito,  'Strawberry Mojito',         'Strawberry crush, mint & lime',                       129, true,  5),

    (c_rice,    'Veg Fried Rice',            'Wok tossed rice with fresh vegetables',               139, true,  1),
    (c_rice,    'Egg Fried Rice',            'Fried rice with scrambled egg',                       149, false, 2),
    (c_rice,    'Chicken Fried Rice',        'Fried rice with chicken & spring onion',              169, false, 3),
    (c_rice,    'Veg Hakka Noodles',         'Classic Indo-Chinese noodles',                        139, true,  4),
    (c_rice,    'Chicken Schezwan Noodles',  'Spicy schezwan noodles with chicken',                 179, false, 5),

    (c_biryani, 'Veg Biryani',               'Dum biryani with vegetables, raita & salna',          159, true,  1),
    (c_biryani, 'Egg Biryani',               'Biryani with masala eggs, raita & salna',             169, false, 2),
    (c_biryani, 'Chicken Biryani',           'Dum chicken biryani, raita & salna',                  199, false, 3),
    (c_biryani, 'Chicken 65 Biryani',        'Biryani topped with spicy chicken 65',                219, false, 4),
    (c_biryani, 'Mutton Biryani',            'Tender mutton dum biryani, raita & salna',            279, false, 5);
end $$;

-- =====================================================================
--  DONE ✅
--  NEXT: make yourself admin. Create your user in
--  Authentication → Users → Add user, then run (with your email):
--
--    update public.profiles set role = 'admin' where email = 'you@example.com';
-- =====================================================================
