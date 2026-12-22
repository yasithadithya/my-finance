-- V3: spending categories with monthly budgets, and savings goals.
-- Run once in Supabase: SQL Editor → paste → Run. It adds to what's there and
-- changes no existing amounts. Payments recorded before this stay uncategorised.

-- ---------------------------------------------------------------- categories
create table categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  icon        text not null default 'tag',   -- a key of CATEGORY_ICONS in src/lib/categoryLook.ts
  color       text not null default 'gray',  -- a key of CATEGORY_COLORS there
  budget      numeric(12,2) check (budget > 0),  -- limit for each month; null = no budget
  hidden      boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);

alter table transactions     add column category_id uuid references categories(id) on delete set null;
alter table recurring_items  add column category_id uuid references categories(id) on delete set null;
-- Only for plans added by hand; a converted purchase uses the purchase's category.
alter table instalment_plans add column category_id uuid references categories(id) on delete set null;
create index transactions_category_idx on transactions (category_id);

-- ---------------------------------------------------------------- savings goals
-- The account's whole balance is the goal's progress, so an account has one goal at most.
create table goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name           text not null,
  account_id     uuid not null unique references accounts(id) on delete cascade,
  target_amount  numeric(12,2) not null check (target_amount > 0),
  target_date    date,
  -- Where the account stood when the goal began: the starting point for "on track".
  start_date     date not null default current_date,
  start_amount   numeric(12,2) not null default 0,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------- row-level security
alter table categories enable row level security;
create policy categories_owner on categories
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
alter table goals enable row level security;
create policy goals_owner on goals
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------- starter categories
insert into categories (user_id, name, icon, color, sort_order)
select u.id, c.name, c.icon, c.color, c.sort_order
from auth.users u
cross join (values
  ('Food',          'food',   'orange', 1),
  ('Groceries',     'cart',   'green',  2),
  ('Transport',     'bus',    'blue',   3),
  ('Bills',         'bolt',   'yellow', 4),
  ('Subscriptions', 'play',   'purple', 5),
  ('Shopping',      'bag',    'pink',   6),
  ('Health',        'heart',  'red',    7),
  ('Fun',           'ticket', 'indigo', 8),
  ('Family',        'people', 'teal',   9),
  ('Other',         'tag',    'gray',   10)
) as c(name, icon, color, sort_order);
