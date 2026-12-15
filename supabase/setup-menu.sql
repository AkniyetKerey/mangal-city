-- Mangal City — Supabase Schema (Menu Categories, Items, Settings & Storage)
-- Run this ONCE in Supabase -> SQL Editor -> New Query

begin;

-- 1. Categories table
create table if not exists public.menu_categories (
  id text primary key,
  name_ru text not null check (char_length(name_ru) between 1 and 80),
  name_kz text not null check (char_length(name_kz) between 1 and 80),
  image_url text not null default 'assets/img/combo-platter.jpg',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Menu items table
create table if not exists public.menu_items (
  id text primary key,
  category_id text not null references public.menu_categories(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 140),
  description text not null default '' check (char_length(description) <= 1000),
  price integer not null check (price >= 0),
  unit text not null default '' check (char_length(unit) <= 60),
  image_url text not null default 'assets/img/shashlik-lamb.jpg',
  variants jsonb not null default '[]'::jsonb check (jsonb_typeof(variants) = 'array'),
  is_hit boolean not null default false,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- 3. Restaurant settings (single row id = 1)
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  whatsapp_phone text not null default '77761121005',
  phone_primary text not null default '+7 776 112 1005',
  phone_secondary text not null default '+7 778 127 7136',
  address_ru text not null default '27-й микрорайон, 71',
  address_kz text not null default '27-ші шағын аудан, 71',
  hours text not null default '11:00 – 23:00',
  delivery_threshold integer not null default 5000,
  delivery_fee_standard integer not null default 800,
  delivery_fee_discounted integer not null default 500,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (1) on conflict (id) do nothing;

-- Indexes for fast ordered queries
create index if not exists menu_categories_order_idx on public.menu_categories (sort_order asc, id asc);
create index if not exists menu_items_order_idx on public.menu_items (category_id, sort_order asc, id asc);

-- Row Level Security: only service_role (our Vercel serverless API) writes;
-- public reads go through /api/menu (or optionally anon read)
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.site_settings enable row level security;

revoke all on table public.menu_categories from public, anon, authenticated, service_role;
revoke all on table public.menu_items from public, anon, authenticated, service_role;
revoke all on table public.site_settings from public, anon, authenticated, service_role;

grant select, insert, update, delete on table public.menu_categories to service_role;
grant select, insert, update, delete on table public.menu_items to service_role;
grant select, insert, update on table public.site_settings to service_role;

-- Public Storage bucket for dish photos uploaded from /admin
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images',
  'menu-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
