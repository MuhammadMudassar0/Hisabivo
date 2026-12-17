-- Business registration, customers, and multi-item sales with cost/profit tracking.
-- Install after setup-workspaces.sql. A sale never touches cash by itself; only a
-- recorded payment does, mirroring how Udhar keeps principal separate from repayment.
begin;

create table if not exists public.ledger_businesses (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.ledger_workspaces(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 name text not null check(char_length(trim(name)) between 1 and 100),
 notes text not null default '' check(char_length(notes)<=500),
 archived boolean not null default false, created_at timestamptz not null default now(), unique(id,user_id)
);
create unique index if not exists ledger_businesses_workspace_name on public.ledger_businesses(workspace_id,lower(trim(name)));

create table if not exists public.ledger_customers (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.ledger_workspaces(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, business_id uuid not null,
 name text not null check(char_length(trim(name)) between 1 and 100),
 phone text not null default '' check(char_length(phone)<=30),
 notes text not null default '' check(char_length(notes)<=500),
 archived boolean not null default false, created_at timestamptz not null default now(), unique(id,user_id),
 foreign key(business_id,user_id) references public.ledger_businesses(id,user_id) on delete cascade
);
create index if not exists ledger_customers_business on public.ledger_customers(business_id);

create table if not exists public.ledger_sales (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.ledger_workspaces(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 business_id uuid not null, customer_id uuid not null,
 date date not null check(date between '1900-01-01' and '9999-12-31'),
 payment_method text not null check(payment_method in ('Cash','Bank transfer','Debit / credit card','Easypaisa','JazzCash')),
 notes text not null default '' check(char_length(notes)<=500),
 deleted_at timestamptz, created_at timestamptz not null default now(), unique(id,user_id),
 foreign key(business_id,user_id) references public.ledger_businesses(id,user_id),
 foreign key(customer_id,user_id) references public.ledger_customers(id,user_id)
);
create index if not exists ledger_sales_business_date on public.ledger_sales(business_id,date);
create index if not exists ledger_sales_customer on public.ledger_sales(customer_id);

create table if not exists public.ledger_sale_items (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.ledger_workspaces(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, sale_id uuid not null,
 name text not null check(char_length(trim(name)) between 1 and 100),
 quantity integer not null check(quantity between 1 and 1000000),
 cost_price_paisa bigint not null check(cost_price_paisa between 0 and 99999999999),
 sale_price_paisa bigint not null check(sale_price_paisa between 0 and 99999999999),
 created_at timestamptz not null default now(),
 foreign key(sale_id,user_id) references public.ledger_sales(id,user_id) on delete cascade
);
create index if not exists ledger_sale_items_sale on public.ledger_sale_items(sale_id);

create table if not exists public.ledger_sale_payments (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.ledger_workspaces(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, sale_id uuid not null,
 account_id uuid references public.ledger_accounts(id),
 amount_paisa bigint not null check(amount_paisa between 1 and 99999999999),
 date date not null check(date between '1900-01-01' and '9999-12-31'),
 payment_method text not null check(payment_method in ('Cash','Bank transfer','Debit / credit card','Easypaisa','JazzCash')),
 notes text not null default '' check(char_length(notes)<=500),
 deleted_at timestamptz, created_at timestamptz not null default now(),
 foreign key(sale_id,user_id) references public.ledger_sales(id,user_id) on delete cascade
);
create index if not exists ledger_sale_payments_sale on public.ledger_sale_payments(sale_id);
create index if not exists ledger_sale_payments_owner_date on public.ledger_sale_payments(user_id,date);

-- Extend the shared workspace helpers so the generic guard recognises these
-- new relations too. Existing tables and keys are untouched.
create or replace function public.ledger_parent_workspace(p_table text,p_id uuid,p_owner uuid) returns uuid language plpgsql stable security definer set search_path='' as $$
declare result uuid;
begin
 if p_table not in ('ledger_transactions','ledger_schedules','ledger_loans','ledger_employees','ledger_accounts','ledger_salary_advances','ledger_businesses','ledger_customers','ledger_sales') then raise exception 'Unsupported parent relation.';end if;
 execute format('select workspace_id from public.%I where id=$1 and user_id=$2',p_table) into result using p_id,p_owner;
 if result is null then raise exception 'The related record is unavailable in this workspace.' using errcode='42501';end if;
 return result;
end $$;

create or replace function public.ledger_financial_workspace_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb;prior jsonb;owner uuid;ws uuid;parent_ws uuid;candidate uuid;key text;relation text;
begin
 r:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 owner:=(r->>'user_id')::uuid;ws:=(r->>'workspace_id')::uuid;
 if tg_op='DELETE' and not exists(select 1 from auth.users where id=owner) then return old;end if;
 if tg_op='UPDATE' then
  prior:=to_jsonb(old);
  if owner is distinct from (prior->>'user_id')::uuid or ws is distinct from (prior->>'workspace_id')::uuid then raise exception 'A financial record cannot be moved between owners or workspaces.' using errcode='42501';end if;
 end if;
 -- Related records must belong to the same owner AND workspace. Derive child
 -- scope from its parent, including unattended recurring/payroll preparation.
 if tg_op<>'DELETE' then
  foreach key in array array['expense_id','entry_id','transaction_id','schedule_id','loan_id','employee_id','advance_id','account_id','from_account_id','to_account_id','business_id','customer_id','sale_id'] loop
   if nullif(r->>key,'') is null then continue;end if;
   relation:=case key when 'schedule_id' then 'ledger_schedules' when 'loan_id' then 'ledger_loans' when 'employee_id' then 'ledger_employees' when 'advance_id' then 'ledger_salary_advances' when 'account_id' then 'ledger_accounts' when 'from_account_id' then 'ledger_accounts' when 'to_account_id' then 'ledger_accounts' when 'business_id' then 'ledger_businesses' when 'customer_id' then 'ledger_customers' when 'sale_id' then 'ledger_sales' else 'ledger_transactions' end;
   if to_regclass('public.'||relation) is null then raise exception 'Install the related feature before using this record.';end if;
   candidate:=public.ledger_parent_workspace(relation,(r->>key)::uuid,owner);
   if parent_ws is not null and parent_ws<>candidate then raise exception 'Related records must belong to the same workspace.' using errcode='42501';end if;
   parent_ws:=candidate;
  end loop;
  if ws is null then
   ws:=parent_ws;
   if ws is null and auth.uid() is not null then ws:=public.ledger_current_workspace();end if;
   if ws is null then select id into ws from public.ledger_workspaces where owner_id=owner and is_default;end if;
  end if;
  if parent_ws is not null and parent_ws<>ws then raise exception 'The related record belongs to a different workspace.' using errcode='42501';end if;
  if ws is null or not exists(select 1 from public.ledger_workspaces where id=ws and owner_id=owner) then raise exception 'This workspace does not belong to the record owner.' using errcode='42501';end if;
  new.workspace_id:=ws;
  if tg_table_name='ledger_receipts' and (split_part(r->>'object_path','/',1)<>owner::text or split_part(r->>'object_path','/',2)<>ws::text or split_part(r->>'object_path','/',3)<>r->>'entry_id') then raise exception 'Receipt path must match its owner, workspace and entry.';end if;
 end if;
 if auth.uid() is not null and not public.ledger_can_write_owner(owner,ws) then raise exception 'This change is outside your selected owner workspace.' using errcode='42501';end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;

alter table public.ledger_businesses enable row level security;
alter table public.ledger_customers enable row level security;
alter table public.ledger_sales enable row level security;
alter table public.ledger_sale_items enable row level security;
alter table public.ledger_sale_payments enable row level security;
revoke all on public.ledger_businesses,public.ledger_customers,public.ledger_sales,public.ledger_sale_items,public.ledger_sale_payments from public,anon;
grant select,insert,update on public.ledger_businesses,public.ledger_customers to authenticated;
grant select on public.ledger_sales,public.ledger_sale_items to authenticated;
grant select,insert,update on public.ledger_sale_payments to authenticated;

do $$declare t text;begin
 foreach t in array array['ledger_businesses','ledger_customers','ledger_sales','ledger_sale_items','ledger_sale_payments'] loop
  execute format('drop policy if exists ledger_workspace_read on public.%I',t);
  execute format('drop policy if exists ledger_workspace_insert on public.%I',t);
  execute format('drop policy if exists ledger_workspace_update on public.%I',t);
  execute format('drop policy if exists ledger_workspace_delete on public.%I',t);
  execute format('create policy ledger_workspace_read on public.%I for select to authenticated using(public.ledger_can_read_workspace(user_id,workspace_id))',t);
  execute format('create policy ledger_workspace_insert on public.%I for insert to authenticated with check(public.ledger_can_write_owner(user_id,workspace_id))',t);
  execute format('create policy ledger_workspace_update on public.%I for update to authenticated using(public.ledger_can_write_owner(user_id,workspace_id)) with check(public.ledger_can_write_owner(user_id,workspace_id))',t);
  execute format('create policy ledger_workspace_delete on public.%I for delete to authenticated using(public.ledger_can_write_owner(user_id,workspace_id))',t);
  execute format('drop trigger if exists a_ledger_workspace_scope on public.%I',t);
  execute format('create trigger a_ledger_workspace_scope before insert or update or delete on public.%I for each row execute function public.ledger_financial_workspace_guard()',t);
 end loop;
end $$;

-- Reuse the existing account-assignment guard (account ownership, archived and
-- workspace checks) for payments received against a sale.
drop trigger if exists ledger_account_assignment on public.ledger_sale_payments;
create trigger ledger_account_assignment before insert or update on public.ledger_sale_payments for each row execute function public.ledger_guard_account_assignment();

-- A shared parent-row lock serializes payment writes with each other and with
-- the sale's own item replacement inside ledger_save_sale.
create or replace function public.ledger_check_sale_payment() returns trigger language plpgsql security invoker set search_path='' as $$
declare parent public.ledger_sales%rowtype;already_paid numeric;total numeric;
begin
 if tg_op='UPDATE' and (new.id is distinct from old.id or new.user_id is distinct from old.user_id or new.sale_id is distinct from old.sale_id) then
  raise exception 'A payment cannot be moved to another sale or owner.' using errcode='23514';
 end if;
 select * into parent from public.ledger_sales where id=new.sale_id and user_id=new.user_id for update;
 if not found or parent.deleted_at is not null then raise exception 'This sale is unavailable to your account.' using errcode='23503';end if;
 if new.date<parent.date then raise exception 'A payment cannot be dated before the sale.' using errcode='23514';end if;
 select coalesce(sum(quantity::bigint*sale_price_paisa),0) into total from public.ledger_sale_items where sale_id=parent.id;
 select coalesce(sum(amount_paisa),0) into already_paid from public.ledger_sale_payments where sale_id=parent.id and user_id=parent.user_id and id<>new.id;
 if already_paid+new.amount_paisa>total then raise exception 'This payment is more than the remaining amount owed. Refresh and try again.' using errcode='23514';end if;
 return new;
end $$;
revoke all on function public.ledger_check_sale_payment() from public,anon;
grant execute on function public.ledger_check_sale_payment() to authenticated;
drop trigger if exists ledger_sale_payment_guard on public.ledger_sale_payments;
create trigger ledger_sale_payment_guard before insert or update on public.ledger_sale_payments for each row execute function public.ledger_check_sale_payment();

-- Creates or atomically replaces a sale and every one of its line items.
-- Only this function and ledger_delete_sale may write ledger_sales/ledger_sale_items.
create or replace function public.ledger_save_sale(p_id uuid,p_business uuid,p_customer uuid,p_date date,p_payment_method text,p_notes text,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner uuid:=auth.uid();ws uuid:=public.ledger_current_workspace();v_sale_id uuid;item record;computed_total numeric:=0;item_count int;already_paid numeric;earliest_payment date;result jsonb;existing public.ledger_sales%rowtype;
begin
 perform public.ledger_assert_workspace_owner();
 if p_date is null or p_date<'1900-01-01' or p_date>'9999-12-31' then raise exception 'Choose a valid date.';end if;
 if p_payment_method is null or p_payment_method not in ('Cash','Bank transfer','Debit / credit card','Easypaisa','JazzCash') then raise exception 'Choose a payment method.';end if;
 if p_notes is null then p_notes:='';end if;
 if length(p_notes)>500 then raise exception 'Notes must be 500 characters or fewer.';end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Add at least one item.';end if;
 select count(*) into item_count from jsonb_array_elements(p_items);
 if item_count<1 or item_count>100 then raise exception 'Add between 1 and 100 items.';end if;
 for item in select * from jsonb_to_recordset(p_items) as x(name text,quantity integer,cost_price_paisa bigint,sale_price_paisa bigint) loop
  if item.name is null or length(trim(item.name))<1 or length(trim(item.name))>100 then raise exception 'Enter an item name with 1-100 characters.';end if;
  if item.quantity is null or item.quantity<1 or item.quantity>1000000 then raise exception 'Enter a quantity of at least 1.';end if;
  if item.cost_price_paisa is null or item.cost_price_paisa<0 or item.cost_price_paisa>99999999999 then raise exception 'Enter a valid cost price.';end if;
  if item.sale_price_paisa is null or item.sale_price_paisa<0 or item.sale_price_paisa>99999999999 then raise exception 'Enter a valid sale price.';end if;
  computed_total:=computed_total+item.quantity::numeric*item.sale_price_paisa;
 end loop;
 if computed_total<=0 or computed_total>99999999999 then raise exception 'The sale total must be between Rs 0.01 and Rs 999,999,999.99.';end if;
 if not exists(select 1 from public.ledger_businesses where id=p_business and user_id=owner and workspace_id=ws) then raise exception 'Choose a business from this workspace.' using errcode='42501';end if;
 if not exists(select 1 from public.ledger_customers where id=p_customer and user_id=owner and workspace_id=ws and business_id=p_business) then raise exception 'Choose a customer that belongs to this business.' using errcode='42501';end if;
 if p_id is null then
  insert into public.ledger_sales(user_id,business_id,customer_id,date,payment_method,notes) values(owner,p_business,p_customer,p_date,p_payment_method,trim(p_notes)) returning id into v_sale_id;
 else
  select * into existing from public.ledger_sales where id=p_id and user_id=owner and workspace_id=ws for update;
  if not found or existing.deleted_at is not null then raise exception 'This sale is unavailable in your workspace.' using errcode='42501';end if;
  select coalesce(sum(amount_paisa),0) into already_paid from public.ledger_sale_payments where sale_id=p_id;
  if already_paid>computed_total then raise exception 'The sale total cannot be less than the amount already paid.';end if;
  select min(date) into earliest_payment from public.ledger_sale_payments where sale_id=p_id;
  if earliest_payment is not null and p_date>earliest_payment then raise exception 'The sale date cannot be after a recorded payment.';end if;
  delete from public.ledger_sale_items where sale_id=p_id;
  update public.ledger_sales set business_id=p_business,customer_id=p_customer,date=p_date,payment_method=p_payment_method,notes=trim(p_notes) where id=p_id;
  v_sale_id:=p_id;
 end if;
 insert into public.ledger_sale_items(user_id,sale_id,name,quantity,cost_price_paisa,sale_price_paisa)
  select owner,v_sale_id,trim(x.name),x.quantity,x.cost_price_paisa,x.sale_price_paisa from jsonb_to_recordset(p_items) as x(name text,quantity integer,cost_price_paisa bigint,sale_price_paisa bigint);
 select jsonb_build_object('id',s.id,'business_id',s.business_id,'customer_id',s.customer_id,'date',s.date,'payment_method',s.payment_method,'notes',s.notes,'created_at',s.created_at,
   'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'quantity',i.quantity,'cost_price_paisa',i.cost_price_paisa,'sale_price_paisa',i.sale_price_paisa) order by i.created_at) from public.ledger_sale_items i where i.sale_id=s.id),'[]'::jsonb))
  into result from public.ledger_sales s where s.id=v_sale_id;
 return result;
end $$;
revoke all on function public.ledger_save_sale(uuid,uuid,uuid,date,text,text,jsonb) from public,anon;
grant execute on function public.ledger_save_sale(uuid,uuid,uuid,date,text,text,jsonb) to authenticated;

create or replace function public.ledger_delete_sale(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare ws uuid:=public.ledger_current_workspace();owner uuid:=auth.uid();
begin
 perform public.ledger_assert_workspace_owner();
 update public.ledger_sales set deleted_at=now() where id=p_id and user_id=owner and workspace_id=ws and deleted_at is null;
 if not found then raise exception 'This sale is unavailable in your workspace.' using errcode='42501';end if;
end $$;
revoke all on function public.ledger_delete_sale(uuid) from public,anon;
grant execute on function public.ledger_delete_sale(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
