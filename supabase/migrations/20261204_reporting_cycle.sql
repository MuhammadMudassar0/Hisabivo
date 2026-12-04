-- Apply after setup-month-closing.sql. Saved independently for each workspace.
begin;
alter table public.ledger_month_state add column if not exists cycle_start_day integer not null default 1 check(cycle_start_day between 1 and 31);

create or replace function public.ledger_cycle_start(p_month text,p_day integer) returns date language sql immutable set search_path='' as $$
 select (p_month||'-01')::date + (least(p_day,extract(day from ((p_month||'-01')::date+interval '1 month - 1 day'))::integer)-1)
$$;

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
  if public.ledger_cycle_start(p_month,s.cycle_start_day)>(now() at time zone 'Asia/Karachi')::date then raise exception 'A future month cannot be closed yet.';end if;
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

create or replace function public.ledger_set_cycle_day(p_day integer,p_version integer,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare ws uuid:=public.ledger_current_workspace();s public.ledger_month_state;day date:=(now() at time zone 'Asia/Karachi')::date;period text;action_key text:='cycle:'||p_day;
begin
 perform public.ledger_assert_workspace_owner();
 if p_day is null or p_day not between 1 and 31 or p_version is null or p_request is null then raise exception 'Choose a start day from 1 to 31.';end if;
 select * into s from public.ledger_month_state where workspace_id=ws and user_id=auth.uid() for update;
 if not found then raise exception 'Open period settings before changing your cycle.';end if;
 if s.last_request=p_request then
  if s.last_action is distinct from action_key then raise exception 'This request was already used for another period action.';end if;
  return to_jsonb(s);
 end if;
 if s.version<>p_version then raise exception 'Period settings changed. Refresh before trying again.';end if;
 if s.cycle_start_day=p_day then return to_jsonb(s);end if;
 period:=to_char(day,'YYYY-MM');
 if day<public.ledger_cycle_start(period,p_day) then period:=to_char(day-interval '1 month','YYYY-MM');end if;
 update public.ledger_month_state set cycle_start_day=p_day,open_month=period,closed_months='{}',version=version+1,last_request=p_request,last_action=action_key,updated_at=now() where workspace_id=ws returning * into s;
 return to_jsonb(s);
end $$;
revoke all on function public.ledger_cycle_start(text,integer),public.ledger_set_cycle_day(integer,integer,uuid) from public,anon;
grant execute on function public.ledger_cycle_start(text,integer),public.ledger_set_cycle_day(integer,integer,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
