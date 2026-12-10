-- PRIJEDLOG sheme za fazu 2 (višekorisnički rad, katalozi u bazi). NIJE PRIMIJENJENO ni na jednom okruženju.
-- Primijeniti tek nakon odobrenja, najprije na Supabase grani (branch), ne na produkciji.

create table if not exists designer_suppliers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  name text not null,
  created_at timestamptz default now()
);

create table if not exists designer_products (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  supplier_id uuid references designer_suppliers(id),
  sku text not null,
  name text not null,
  manufacturer text,
  category text not null,
  unit text not null default 'kom',
  specs jsonb not null default '{}',
  unique (org_id, sku)
);

-- Cijene su verzionirane; nabava i rabat su interni podaci
create table if not exists designer_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references designer_products(id) on delete cascade,
  price_version text not null,
  list_price numeric(12,2),
  discount_pct numeric(5,2) check (discount_pct >= 0 and discount_pct < 100),
  net_price numeric(12,2),
  currency text not null default 'EUR',
  valid_from date,
  source text
);

create table if not exists designer_projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  created_by uuid not null,
  name text,
  status text not null default 'nacrt' check (status in ('nacrt','preliminarno','pregledao stručnjak','izdano')),
  data jsonb not null,                 -- Project bez fotografije
  rule_version text not null,
  catalog_version text not null,
  updated_at timestamptz default now()
);

-- Snimka ponude: povijesna ponuda se ne mijenja nakon novog uvoza cjenika
create table if not exists designer_quote_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references designer_projects(id) on delete cascade,
  version int not null,
  totals jsonb not null,
  lines jsonb not null,
  created_at timestamptz default now(),
  unique (project_id, version)
);

alter table designer_suppliers enable row level security;
alter table designer_products enable row level security;
alter table designer_prices enable row level security;
alter table designer_projects enable row level security;
alter table designer_quote_versions enable row level security;
-- RLS politike po org_id (članstvo u organizaciji) dodati prema postojećem modelu uloga AquaSmart Pro.
-- Investitor nikad ne smije čitati designer_prices ni interne stupce snimke ponude.
