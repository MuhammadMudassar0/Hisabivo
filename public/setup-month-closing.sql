-- Apply after setup-workspaces.sql. Month closing stores review status, not new money movements.
begin;
create table if not exists public.ledger_month_state (
 workspace_id uuid primary key references public.ledger_workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 open_month text not null check(open_month ~ '^([0-9]{4})-(0[1-9]|1[0-2])$' and open_month between '1900-01' and '9998-12'),
 closed_months text[] not null default '{}',
 version integer not null default 0 check(version>=0),
 last_request uuid,
 last_action text,
 updated_at timestamptz not null default now()
);
alter table public.ledger_month_state enable row level security;
revoke all on public.ledger_month_state from public,anon,authenticated;
grant select on public.ledger_month_state to authenticated;
drop policy if exists ledger_month_read on public.ledger_month_state;
create policy ledger_month_read on public.ledger_month_state for select to authenticated using(public.ledger_can_read_workspace(user_id,workspace_id));

create or replace function public.ledger_load_month(p_initial_month text) returns jsonb language plpgsql security definer set search_path='' as $$
declare ws uuid:=public.ledger_current_workspace();s public.ledger_month_state;current_month text:=to_char(now() at time zone 'Asia/Karachi','YYYY-MM');
begin
 perform public.ledger_assert_workspace_owner();
 if p_initial_month is null or p_initial_month !~ '^([0-9]{4})-(0[1-9]|1[0-2])$' or p_initial_month not between '1900-01' and current_month then raise exception 'Choose a valid opening month.';end if;
 insert into public.ledger_month_state(workspace_id,user_id,open_month) values(ws,auth.uid(),p_initial_month) on conflict(workspace_id) do nothing;
 select * into strict s from public.ledger_month_state where workspace_id=ws and user_id=auth.uid();
 return to_jsonb(s);
end $$;

create or replace function public.ledger_change_month(p_month text,p_action text,p_version integer,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare ws uuid:=public.ledger_current_workspace();s public.ledger_month_state;next_month text;previous_month text;current_month text:=to_char(now() at time zone 'Asia/Karachi','YYYY-MM');action_key text:=p_action||':'||p_month;
begin
 perform public.ledger_assert_workspace_owner();
 if p_request is null or p_version is null or p_month is null or p_month !~ '^([0-9]{4})-(0[1-9]|1[0-2])$' or p_month not between '1900-01' and '9998-12' or p_action is null or p_action not in ('close','reopen') then raise exception 'Choose a valid month action.';end if;
 select * into s from public.ledger_month_state where workspace_id=ws and user_id=auth.uid() for update;
 if not found then raise exception 'Open month settings before closing a month.';end if;
 if s.last_request=p_request then
  if s.last_action is distinct from action_key then raise exception 'This request was already used for another month action.';end if;
  return to_jsonb(s);
 end if;
 if s.version<>p_version then raise exception 'Month settings changed. Refresh before trying again.';end if;
 if p_action='close' then
  if p_month<>s.open_month then raise exception 'Only the open month can be closed.';end if;
  if p_month>current_month then raise exception 'A future month cannot be closed yet.';end if;
  next_month:=to_char(to_date(p_month||'-01','YYYY-MM-DD')+interval '1 month','YYYY-MM');
  if next_month>'9998-12' then raise exception 'The next month is outside the supported date range.';end if;
  update public.ledger_month_state set open_month=next_month,closed_months=array_append(closed_months,p_month),version=version+1,last_request=p_request,last_action=action_key,updated_at=now() where workspace_id=ws returning * into s;
 else
  previous_month:=to_char(to_date(s.open_month||'-01','YYYY-MM-DD')-interval '1 month','YYYY-MM');
  if p_month<>previous_month or not(p_month=any(s.closed_months)) then raise exception 'Only the most recently closed month can be reopened.';end if;
  update public.ledger_month_state set open_month=p_month,closed_months=array_remove(closed_months,p_month),version=version+1,last_request=p_request,last_action=action_key,updated_at=now() where workspace_id=ws returning * into s;
 end if;
 return to_jsonb(s);
end $$;
revoke all on function public.ledger_load_month(text),public.ledger_change_month(text,text,integer,uuid) from public,anon;
grant execute on function public.ledger_load_month(text),public.ledger_change_month(text,text,integer,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
