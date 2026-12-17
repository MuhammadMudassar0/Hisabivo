-- Adds a "manager" team role scoped to one business: they can add customers,
-- record sales (without seeing cost/profit) and log stock purchases for that
-- business only. No access to payments, balances, other businesses, or the
-- owner's profile. Install after 20261218_stock_purchases.sql.
begin;

alter table public.ledger_team_members add column if not exists business_id uuid references public.ledger_businesses(id) on delete cascade;
alter table public.ledger_team_invites add column if not exists business_id uuid references public.ledger_businesses(id) on delete cascade;

do $$
declare c record;
begin
 for c in select conname from pg_constraint where conrelid='public.ledger_team_members'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%role%' loop
  execute format('alter table public.ledger_team_members drop constraint %I',c.conname);
 end loop;
 for c in select conname from pg_constraint where conrelid='public.ledger_team_invites'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%role%' loop
  execute format('alter table public.ledger_team_invites drop constraint %I',c.conname);
 end loop;
 for c in select conname from pg_constraint where conrelid='public.ledger_team_members'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%business_id%' loop
  execute format('alter table public.ledger_team_members drop constraint %I',c.conname);
 end loop;
 for c in select conname from pg_constraint where conrelid='public.ledger_team_invites'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%business_id%' loop
  execute format('alter table public.ledger_team_invites drop constraint %I',c.conname);
 end loop;
end $$;
alter table public.ledger_team_members add constraint ledger_team_members_role_check check(role in ('accountant','staff','manager'));
alter table public.ledger_team_invites add constraint ledger_team_invites_role_check check(role in ('accountant','staff','manager'));
alter table public.ledger_team_members add constraint ledger_team_members_manager_business check((role='manager')=(business_id is not null));
alter table public.ledger_team_invites add constraint ledger_team_invites_manager_business check((role='manager')=(business_id is not null));

-- A manager may only insert (never edit or delete) into these three tables,
-- scoped to their own assigned business. Every other table, and every other
-- role, keeps the exact owner-only behaviour from before.
create or replace function public.ledger_financial_workspace_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb;prior jsonb;owner uuid;ws uuid;parent_ws uuid;candidate uuid;key text;relation text;manager_business uuid;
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
 if auth.uid() is not null and not public.ledger_can_write_owner(owner,ws) then
  select business_id into manager_business from public.ledger_team_members where workspace_id=ws and user_id=auth.uid() and role='manager';
  if tg_op='INSERT' and manager_business is not null and (
    (tg_table_name in ('ledger_customers','ledger_sales','ledger_stock_purchases') and (r->>'business_id')::uuid=manager_business)
    or (tg_table_name='ledger_sale_items' and exists(select 1 from public.ledger_sales s where s.id=(r->>'sale_id')::uuid and s.business_id=manager_business and s.user_id=owner))
  ) then
   null; -- a manager may add (never edit or delete) records for their one assigned business
  else
   raise exception 'This change is outside your selected owner workspace.' using errcode='42501';
  end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;

-- ledger_list_workspaces now also reports a manager's assigned business.
create or replace function public.ledger_list_workspaces() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'owner_id',w.owner_id,'name',w.name,'kind',w.kind,'role',case when w.owner_id=auth.uid() then 'owner' else m.role end,'is_default',w.is_default,'business_id',m.business_id,'business_name',b.name) order by w.is_default desc,w.created_at,w.id),'[]'::jsonb)
 from public.ledger_workspaces w left join public.ledger_team_members m on m.workspace_id=w.id and m.user_id=auth.uid()
 left join public.ledger_businesses b on b.id=m.business_id
 where auth.uid() is not null and (w.owner_id=auth.uid() or m.user_id=auth.uid())
$$;

drop function if exists public.ledger_invite_workspace(uuid,text,text);
create or replace function public.ledger_invite_workspace(p_workspace uuid,p_email text,p_role text,p_business uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare invited_email text:=lower(trim(p_email));invitation public.ledger_team_invites%rowtype;
begin
 if not public.ledger_can_write_owner(auth.uid(),p_workspace) then raise exception 'Only the selected workspace owner can invite members.' using errcode='42501';end if;
 if p_role not in ('accountant','staff','manager') then raise exception 'Choose accountant, staff or manager access.';end if;
 if p_role='manager' then
  if p_business is null or not exists(select 1 from public.ledger_businesses where id=p_business and workspace_id=p_workspace) then raise exception 'Choose a business in this workspace for the manager.';end if;
 else
  p_business:=null;
 end if;
 -- No auth.users lookup here: the same pending invitation is returned whether
 -- the address is registered or not. No email is sent by this operation.
 update public.ledger_team_invites set cancelled_at=now() where workspace_id=p_workspace and lower(ledger_team_invites.email)=invited_email and accepted_by is null and cancelled_at is null;
 insert into public.ledger_team_invites(workspace_id,email,role,business_id) values(p_workspace,invited_email,p_role,p_business) returning * into invitation;
 return to_jsonb(invitation);
end $$;

create or replace function public.ledger_accept_workspace_invite(p_token uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare invitation public.ledger_team_invites%rowtype;email text:=public.ledger_verified_actor_email();owner uuid;
begin
 if email is null then raise exception 'Sign in with the verified email address that was invited.' using errcode='42501';end if;
 select * into invitation from public.ledger_team_invites where token=p_token for update;
 if not found or lower(invitation.email)<>email then raise exception 'This invitation is unavailable for your account.' using errcode='42501';end if;
 if invitation.accepted_by is not null then
  if invitation.accepted_by=auth.uid() and exists(select 1 from public.ledger_team_members where workspace_id=invitation.workspace_id and user_id=auth.uid()) then return invitation.workspace_id;end if;
  raise exception 'This invitation was already used or access has been removed.' using errcode='42501';
 end if;
 if invitation.cancelled_at is not null or invitation.expires_at<=now() then raise exception 'This invitation has expired or been cancelled.';end if;
 select owner_id into owner from public.ledger_workspaces where id=invitation.workspace_id;
 if owner=auth.uid() then raise exception 'You already own this workspace.';end if;
 insert into public.ledger_team_members(workspace_id,user_id,email,role,business_id) values(invitation.workspace_id,auth.uid(),email,invitation.role,invitation.business_id)
 on conflict(workspace_id,user_id) do update set email=excluded.email,role=excluded.role,business_id=excluded.business_id;
 update public.ledger_team_invites set accepted_by=auth.uid() where id=invitation.id;
 return invitation.workspace_id;
end $$;

drop function if exists public.ledger_change_workspace_member(uuid,uuid,text);
create or replace function public.ledger_change_workspace_member(p_workspace uuid,p_user uuid,p_role text,p_business uuid default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.ledger_can_write_owner(auth.uid(),p_workspace) then raise exception 'Only the workspace owner can change access.' using errcode='42501';end if;
 if p_role not in ('accountant','staff','manager') then raise exception 'Choose accountant, staff or manager access.';end if;
 if p_role='manager' then
  if p_business is null or not exists(select 1 from public.ledger_businesses where id=p_business and workspace_id=p_workspace) then raise exception 'Choose a business in this workspace for the manager.';end if;
 else
  p_business:=null;
 end if;
 update public.ledger_team_members set role=p_role,business_id=p_business where workspace_id=p_workspace and user_id=p_user;
 if not found then raise exception 'This member is no longer in the workspace.';end if;
end $$;

revoke all on function public.ledger_invite_workspace(uuid,text,text,uuid),public.ledger_change_workspace_member(uuid,uuid,text,uuid) from public,anon;
grant execute on function public.ledger_invite_workspace(uuid,text,text,uuid),public.ledger_change_workspace_member(uuid,uuid,text,uuid) to authenticated;

-- A manager's own scope: the workspace owner, and the one business they may add to.
create or replace function public.ledger_manager_scope(p_workspace uuid) returns table(owner_id uuid,business_id uuid) language sql stable security definer set search_path='' as $$
 select w.owner_id,m.business_id from public.ledger_workspaces w join public.ledger_team_members m on m.workspace_id=w.id
 where w.id=p_workspace and m.user_id=auth.uid() and m.role='manager' and p_workspace=public.ledger_current_workspace()
$$;

create or replace function public.ledger_manager_list_customers(p_workspace uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare scope_owner uuid;scope_business uuid;
begin
 select owner_id,business_id into scope_owner,scope_business from public.ledger_manager_scope(p_workspace);
 if scope_owner is null then raise exception 'Manager access is unavailable for this workspace.' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'phone',c.phone,'archived',c.archived) order by c.name) from public.ledger_customers c where c.business_id=scope_business and c.user_id=scope_owner),'[]'::jsonb);
end $$;

create or replace function public.ledger_manager_add_customer(p_workspace uuid,p_name text,p_phone text,p_notes text) returns jsonb language plpgsql security definer set search_path='' as $$
declare scope_owner uuid;scope_business uuid;result public.ledger_customers%rowtype;
begin
 select owner_id,business_id into scope_owner,scope_business from public.ledger_manager_scope(p_workspace);
 if scope_owner is null then raise exception 'Manager access is unavailable for this workspace.' using errcode='42501';end if;
 if p_name is null or length(trim(p_name))<1 or length(trim(p_name))>100 then raise exception 'Enter a customer name with 1-100 characters.';end if;
 if p_phone is null then p_phone:='';end if;
 if length(p_phone)>30 then raise exception 'Enter a phone number with 30 characters or fewer.';end if;
 if p_notes is null then p_notes:='';end if;
 if length(p_notes)>500 then raise exception 'Notes must be 500 characters or fewer.';end if;
 insert into public.ledger_customers(user_id,business_id,name,phone,notes,archived) values(scope_owner,scope_business,trim(p_name),trim(p_phone),trim(p_notes),false) returning * into result;
 return jsonb_build_object('id',result.id,'name',result.name,'phone',result.phone,'archived',result.archived);
end $$;

create or replace function public.ledger_manager_record_sale(p_workspace uuid,p_customer uuid,p_date date,p_payment_method text,p_notes text,p_items jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare scope_owner uuid;scope_business uuid;new_sale_id uuid;item record;computed_total numeric:=0;item_count int;
begin
 select owner_id,business_id into scope_owner,scope_business from public.ledger_manager_scope(p_workspace);
 if scope_owner is null then raise exception 'Manager access is unavailable for this workspace.' using errcode='42501';end if;
 if p_date is null or p_date<'1900-01-01' or p_date>'9999-12-31' then raise exception 'Choose a valid date.';end if;
 if p_payment_method is null or p_payment_method not in ('Cash','Bank transfer','Debit / credit card','Easypaisa','JazzCash') then raise exception 'Choose a payment method.';end if;
 if p_notes is null then p_notes:='';end if;
 if length(p_notes)>500 then raise exception 'Notes must be 500 characters or fewer.';end if;
 if not exists(select 1 from public.ledger_customers where id=p_customer and user_id=scope_owner and business_id=scope_business) then raise exception 'Choose a customer that belongs to this business.' using errcode='42501';end if;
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
 insert into public.ledger_sales(user_id,business_id,customer_id,date,payment_method,notes) values(scope_owner,scope_business,p_customer,p_date,p_payment_method,trim(p_notes)) returning id into new_sale_id;
 -- The manager enters both prices, but this RPC's result never surfaces cost or profit to them.
 insert into public.ledger_sale_items(user_id,sale_id,name,quantity,cost_price_paisa,sale_price_paisa)
  select scope_owner,new_sale_id,trim(x.name),x.quantity,x.cost_price_paisa,x.sale_price_paisa from jsonb_to_recordset(p_items) as x(name text,quantity integer,cost_price_paisa bigint,sale_price_paisa bigint);
 return jsonb_build_object('id',new_sale_id,'date',p_date,'total_paisa',computed_total,'item_count',item_count);
end $$;

create or replace function public.ledger_manager_add_stock_purchase(p_workspace uuid,p_date date,p_amount bigint,p_supplier text,p_notes text) returns jsonb language plpgsql security definer set search_path='' as $$
declare scope_owner uuid;scope_business uuid;result public.ledger_stock_purchases%rowtype;
begin
 select owner_id,business_id into scope_owner,scope_business from public.ledger_manager_scope(p_workspace);
 if scope_owner is null then raise exception 'Manager access is unavailable for this workspace.' using errcode='42501';end if;
 if p_date is null or p_date<'1900-01-01' or p_date>'9999-12-31' then raise exception 'Choose a valid date.';end if;
 if p_amount is null or p_amount<1 or p_amount>99999999999 then raise exception 'Enter a positive amount up to Rs 999,999,999.99.';end if;
 if p_supplier is null then p_supplier:='';end if;
 if length(p_supplier)>100 then raise exception 'Supplier must be 100 characters or fewer.';end if;
 if p_notes is null then p_notes:='';end if;
 if length(p_notes)>500 then raise exception 'Notes must be 500 characters or fewer.';end if;
 insert into public.ledger_stock_purchases(user_id,business_id,account_id,date,amount_paisa,supplier,notes) values(scope_owner,scope_business,null,p_date,p_amount,trim(p_supplier),trim(p_notes)) returning * into result;
 return jsonb_build_object('id',result.id,'date',result.date,'amount_paisa',result.amount_paisa,'supplier',result.supplier);
end $$;

revoke all on function public.ledger_manager_scope(uuid),public.ledger_manager_list_customers(uuid),public.ledger_manager_add_customer(uuid,text,text,text),public.ledger_manager_record_sale(uuid,uuid,date,text,text,jsonb),public.ledger_manager_add_stock_purchase(uuid,date,bigint,text,text) from public,anon;
grant execute on function public.ledger_manager_scope(uuid),public.ledger_manager_list_customers(uuid),public.ledger_manager_add_customer(uuid,text,text,text),public.ledger_manager_record_sale(uuid,uuid,date,text,text,jsonb),public.ledger_manager_add_stock_purchase(uuid,date,bigint,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
