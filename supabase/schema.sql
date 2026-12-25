-- Alinutz Service - Schema Supabase (Postgres + RLS + Storage)
-- Rulează acest script în Supabase SQL Editor o singură dată.

create extension if not exists pgcrypto;

-- Funcție pentru actualizarea automată a câmpului updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Administratori autorizați (pentru dashboard /admin)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "admin_users_self_select" on public.admin_users;
create policy "admin_users_self_select"
  on public.admin_users
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Produse "De vânzare" (afișate pe site-ul public)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default 'Telefon',
  condition text not null default 'Refurbished',
  price_lei numeric(10, 2) not null check (price_lei >= 0),
  warranty text not null default '6 luni garanție',
  specs text not null default '',
  description text not null default '',
  image_url text not null default '',
  status text not null default 'available' check (status in ('available', 'reserved', 'sold', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_status_created on public.products (status, created_at desc);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

alter table public.products enable row level security;

drop policy if exists "products_public_select" on public.products;
create policy "products_public_select"
  on public.products
  for select
  to anon, authenticated
  using (status in ('available', 'reserved', 'sold'));

drop policy if exists "products_admin_all" on public.products;
create policy "products_admin_all"
  on public.products
  for all
  to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

-- 3. Piese & Stoc intern (doar pentru Alinutz)
create table if not exists public.parts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand text not null default '',
  compatible_model text not null default '',
  supplier text not null default '',
  buy_price_lei numeric(10, 2) not null default 0 check (buy_price_lei >= 0),
  install_price_lei numeric(10, 2) not null default 0 check (install_price_lei >= 0),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  min_stock integer not null default 2 check (min_stock >= 0),
  image_url text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_parts_stock on public.parts (stock_qty, min_stock);

drop trigger if exists trg_parts_updated_at on public.parts;
create trigger trg_parts_updated_at
  before update on public.parts
  for each row execute function public.set_updated_at();

alter table public.parts enable row level security;

drop policy if exists "parts_admin_all" on public.parts;
create policy "parts_admin_all"
  on public.parts
  for all
  to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

-- 3b. Recepție piese din emailuri furnizori (în așteptare până confirmă Alinutz)
create table if not exists public.part_intakes (
  id uuid primary key default gen_random_uuid(),
  supplier text not null default '',
  email_subject text not null default '',
  email_from text not null default '',
  items jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'ignored')),
  created_at timestamptz not null default now()
);

alter table public.part_intakes enable row level security;

drop policy if exists "part_intakes_admin_all" on public.part_intakes;
create policy "part_intakes_admin_all"
  on public.part_intakes
  for all
  to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

-- 4. Clienți (doar pentru Alinutz)
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text not null default '',
  device_history text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_clients_phone on public.clients (phone);

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

alter table public.clients enable row level security;

drop policy if exists "clients_admin_all" on public.clients;
create policy "clients_admin_all"
  on public.clients
  for all
  to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

-- 5. Comenzi de pe site (doar pentru Alinutz; inserarea publică se face prin Vercel API cu service_role)
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  product_id uuid references public.products(id) on delete set null,
  product_title text not null,
  product_price_lei numeric(10, 2) check (product_price_lei is null or product_price_lei >= 0),
  client_id uuid references public.clients(id) on delete set null,
  client_name text not null,
  client_phone text not null,
  client_email text not null,
  delivery_method text not null default 'Ridicare din service',
  notes text not null default '',
  status text not null default 'noua' check (status in ('noua', 'contactat', 'in_lucru', 'finalizata', 'anulata')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_created on public.orders (created_at desc);
create index if not exists idx_orders_status on public.orders (status);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

drop policy if exists "orders_admin_all" on public.orders;
create policy "orders_admin_all"
  on public.orders
  for all
  to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));

-- Permisiuni explicite Data API pentru anon, authenticated și service_role (RLS controlează rândurile)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
grant select, insert, update, delete on public.parts, public.part_intakes, public.clients, public.orders to authenticated;
grant select on public.admin_users to authenticated;

-- 6. Bucket Storage pentru pozele produselor "De vânzare"
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "product_images_public_read" on storage.objects;
create policy "product_images_public_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'product-images');

drop policy if exists "product_images_admin_write" on storage.objects;
create policy "product_images_admin_write"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
  );

drop policy if exists "product_images_admin_update" on storage.objects;
create policy "product_images_admin_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
  );

drop policy if exists "product_images_admin_delete" on storage.objects;
create policy "product_images_admin_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid()))
  );
