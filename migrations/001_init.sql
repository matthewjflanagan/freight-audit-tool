create table if not exists clients (
  id text primary key,
  owner_sub text not null,
  name text not null,
  industry text not null default '',
  city text not null default '',
  contact_name text not null default '',
  contact_email text not null default '',
  notes text not null default '',
  retainer boolean not null default false,
  is_sample boolean not null default false,
  sample_key text,
  created_at timestamptz not null default now()
);

create index if not exists clients_owner_idx on clients (owner_sub);

create table if not exists contracts (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  carrier text not null,
  mode text not null,
  dim_divisor numeric,
  fuel_basis text not null default 'percent',
  contracted_fuel_pct numeric,
  fuel_cap_pct numeric,
  fak_class numeric,
  notes text not null default '',
  unique (client_id, carrier)
);

create table if not exists service_terms (
  id text primary key,
  contract_id text not null references contracts(id) on delete cascade,
  service text not null,
  discount_pct numeric not null,
  minimum_charge numeric,
  unique (contract_id, service)
);

create table if not exists accessorial_terms (
  id text primary key,
  contract_id text not null references contracts(id) on delete cascade,
  code text not null,
  label text not null,
  contracted_price numeric,
  allowed boolean not null default true,
  unique (contract_id, code)
);

create table if not exists benchmarks (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  carrier text not null,
  service text not null default '',
  zone text not null default '',
  origin_prefix text not null default '',
  dest_prefix text not null default '',
  weight_min numeric not null default 0,
  weight_max numeric not null default 99999,
  target_rate numeric not null,
  label text not null default ''
);

create table if not exists column_mappings (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  carrier text not null,
  mapping jsonb not null,
  updated_at timestamptz not null default now(),
  unique (client_id, carrier)
);

create table if not exists audit_settings (
  client_id text primary key references clients(id) on delete cascade,
  thresholds jsonb not null
);

create table if not exists imports (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  carrier text not null,
  period text not null,
  filename text not null,
  row_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists imports_client_period_idx on imports (client_id, period);

create table if not exists shipments (
  id text primary key,
  import_id text not null references imports(id) on delete cascade,
  client_id text not null references clients(id) on delete cascade,
  carrier text not null,
  period text not null,
  tracking_or_pro text not null,
  ship_date text,
  delivery_date text,
  promised_date text,
  origin_zip text,
  dest_zip text,
  zone text,
  service text,
  weight_actual numeric,
  weight_billed numeric,
  length_in numeric,
  width_in numeric,
  height_in numeric,
  freight_class numeric,
  base_charge numeric,
  discount_amount numeric,
  fuel_charge numeric,
  total_charge numeric not null default 0,
  guaranteed boolean not null default false,
  residential boolean not null default false
);

create index if not exists shipments_client_period_idx on shipments (client_id, period);
create index if not exists shipments_tracking_idx on shipments (client_id, tracking_or_pro);

create table if not exists shipment_charges (
  id text primary key,
  shipment_id text not null references shipments(id) on delete cascade,
  kind text not null,
  code text not null,
  description text not null,
  amount numeric not null
);

create index if not exists shipment_charges_shipment_idx on shipment_charges (shipment_id);

create table if not exists audit_runs (
  id text primary key,
  client_id text not null references clients(id) on delete cascade,
  period text not null,
  thresholds jsonb not null,
  shipment_count integer not null default 0,
  total_spend numeric not null default 0,
  recoverable numeric not null default 0,
  go_forward numeric not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists audit_runs_client_period_idx on audit_runs (client_id, period, created_at desc);

create table if not exists findings (
  id text primary key,
  audit_run_id text not null references audit_runs(id) on delete cascade,
  client_id text not null,
  shipment_id text,
  rule_id text not null,
  category text not null,
  savings_type text not null,
  tracking_or_pro text,
  carrier text,
  title text not null,
  rule_text text not null,
  evidence jsonb not null,
  billed_amount numeric,
  expected_amount numeric,
  impact numeric not null
);

create index if not exists findings_run_idx on findings (audit_run_id);
