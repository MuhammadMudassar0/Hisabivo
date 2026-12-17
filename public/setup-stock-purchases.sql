-- Tracks cash a business owner has put into buying stock, separate from the
-- cost recorded per sale item. Install after 20261217_sales.sql.
begin;

create table if not exists public.ledger_stock_purchases (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.ledger_workspaces(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 business_id uuid not null, account_id uuid references public.ledger_accounts(id),
 date date not null check(date between '1900-01-01' and '9999-12-31'),
 amount_paisa bigint not null check(amount_paisa between 1 and 99999999999),
 supplier text not null default '' check(char_length(supplier)<=100),
 notes text not null default '' check(char_length(notes)<=500),
 deleted_at timestamptz, created_at timestamptz not null default now(),
 foreign key(business_id,user_id) references public.ledger_businesses(id,user_id) on delete cascade
);
create index if not exists ledger_stock_purchases_business_date on public.ledger_stock_purchases(business_id,date);
create index if not exists ledger_stock_purchases_owner_date on public.ledger_stock_purchases(user_id,date);

-- business_id is already a recognised parent key in ledger_financial_workspace_guard
-- (added by 20261217_sales.sql), so no shared-function changes are needed here.
alter table public.ledger_stock_purchases enable row level security;
revoke all on public.ledger_stock_purchases from public,anon;
grant select,insert,update on public.ledger_stock_purchases to authenticated;

drop policy if exists ledger_workspace_read on public.ledger_stock_purchases;
drop policy if exists ledger_workspace_insert on public.ledger_stock_purchases;
drop policy if exists ledger_workspace_update on public.ledger_stock_purchases;
drop policy if exists ledger_workspace_delete on public.ledger_stock_purchases;
create policy ledger_workspace_read on public.ledger_stock_purchases for select to authenticated using(public.ledger_can_read_workspace(user_id,workspace_id));
create policy ledger_workspace_insert on public.ledger_stock_purchases for insert to authenticated with check(public.ledger_can_write_owner(user_id,workspace_id));
create policy ledger_workspace_update on public.ledger_stock_purchases for update to authenticated using(public.ledger_can_write_owner(user_id,workspace_id)) with check(public.ledger_can_write_owner(user_id,workspace_id));
create policy ledger_workspace_delete on public.ledger_stock_purchases for delete to authenticated using(public.ledger_can_write_owner(user_id,workspace_id));

drop trigger if exists a_ledger_workspace_scope on public.ledger_stock_purchases;
create trigger a_ledger_workspace_scope before insert or update or delete on public.ledger_stock_purchases for each row execute function public.ledger_financial_workspace_guard();

-- Reuses the existing account-assignment guard (ownership, archived and workspace
-- checks against the row's date), same as sale payments.
drop trigger if exists ledger_account_assignment on public.ledger_stock_purchases;
create trigger ledger_account_assignment before insert or update on public.ledger_stock_purchases for each row execute function public.ledger_guard_account_assignment();

notify pgrst,'reload schema';
commit;
