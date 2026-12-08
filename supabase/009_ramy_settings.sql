-- Run ONCE after 008. Backup first. Historical booking prices are deliberately unchanged.
begin;
-- Private snapshots of only the configuration changed by this migration.
create schema if not exists clinic_backup_20261125;
revoke all on schema clinic_backup_20261125 from public, anon, authenticated;
create table if not exists clinic_backup_20261125.visit_types_before_ramy as select * from public.visit_types;
create table if not exists clinic_backup_20261125.function_definitions as
select p.oid::regprocedure::text as signature, pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('is_valid_slot','set_booking_pricing');
alter table clinic_backup_20261125.visit_types_before_ramy enable row level security;
alter table clinic_backup_20261125.function_definitions enable row level security;
revoke all on clinic_backup_20261125.visit_types_before_ramy, clinic_backup_20261125.function_definitions from public, anon, authenticated;
update public.visit_types set name_ar='كشف', price=200, patient_can_book=true where code='kashf';
update public.visit_types set name_ar='متابعة', price=100, patient_can_book=false where code='followup';
update public.visit_types set patient_can_book=false where code not in ('kashf','followup');
do $$ begin
  if (select count(*) from public.visit_types where code in ('kashf','followup')) <> 2 then
    raise exception 'Missing visit types; check existing schema before applying';
  end if;
end; $$;
create or replace function public.is_valid_slot(d date,t time)
returns boolean language sql stable set search_path=public as $$
  with c as(select now() at time zone 'Africa/Cairo' as ts)
  select d >= (select ts::date from c) and d < (select ts::date from c)+14
    and extract(dow from d)<>5
    and t between time '16:00' and time '20:30'
    and extract(minute from t) in (0,30) and extract(second from t)=0
    and (d>(select ts::date from c) or t>(select ts::time from c));
$$;
create or replace function public.set_booking_pricing()
returns trigger language plpgsql security definer set search_path=public as $$
declare vt public.visit_types%rowtype;
begin
  if new.visit_type not in ('kashf','followup') then
    raise exception 'Visit type unavailable' using errcode='23514';
  end if;
  select * into vt from public.visit_types where code=new.visit_type;
  if not found then raise exception 'Invalid type' using errcode='23514'; end if;
  new.price:=vt.price; new.duration_min:=vt.duration_min;
  if tg_op='INSERT' then new.booked_type:=new.visit_type; end if;
  return new;
end; $$;
-- No duration invented: retain the existing internal duration; slot starts are 30 minutes apart.
-- Review future bookings outside the new schedule; do not cancel or move them automatically.
select id,slot_date,slot_time from public.bookings
where status='confirmed' and slot_date >= (now() at time zone 'Africa/Cairo')::date
  and (slot_time>time '20:30' or slot_time<time '16:00' or extract(dow from slot_date)=5);
commit;

