-- Run ONCE after 009, before deploying the attendance/reporting UI.
begin;
create table public.booking_attendance (
  booking_id uuid primary key references public.bookings(id) on delete restrict,
  attended boolean not null,
  amount_paid numeric(12,2) not null check(amount_paid between 0 and 100000),
  payment_method text not null check(payment_method in ('cash','vodafone','instapay')),
  attended_at timestamptz,
  recorded_by uuid not null,
  recorded_by_name text not null,
  updated_at timestamptz not null default now(),
  version integer not null default 1 check(version>0),
  check ((attended and attended_at is not null) or (not attended and amount_paid=0 and attended_at is null))
);
create table public.attendance_changes (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete restrict,
  old_attended boolean, new_attended boolean not null,
  old_amount numeric(12,2), new_amount numeric(12,2) not null,
  old_method text, new_method text not null,
  reason text not null check(char_length(reason) between 3 and 200),
  changed_by uuid not null, changed_by_name text not null,
  changed_at timestamptz not null default now()
);
create index attendance_changes_booking_time on public.attendance_changes(booking_id,changed_at desc);
alter table public.booking_attendance enable row level security;
alter table public.attendance_changes enable row level security;
revoke all on public.booking_attendance, public.attendance_changes from public, anon, authenticated;
grant select on public.booking_attendance, public.attendance_changes to authenticated;
create policy "staff read attendance" on public.booking_attendance for select to authenticated using(public.is_staff());
create policy "staff read attendance audit" on public.attendance_changes for select to authenticated using(public.is_staff());

create function public.record_attendance(p_booking uuid,p_attended boolean,p_amount numeric,p_method text,p_version integer,p_reason text)
returns void language plpgsql security definer set search_path=public as $$
declare
  b public.bookings%rowtype;
  a public.booking_attendance%rowtype;
  who text;
  old_version integer;
begin
  select name into who from public.staff where user_id=auth.uid();
  if who is null then raise exception 'Not staff' using errcode='42501'; end if;
  p_reason:=btrim(coalesce(p_reason,''));
  if p_attended is null or p_amount is null or p_amount<0 or p_amount>100000 or p_amount<>round(p_amount,2)
    or p_amount::text in ('NaN','Infinity','-Infinity')
    or p_method is null or p_method not in ('cash','vodafone','instapay')
    or p_version is null or p_version<0 or char_length(p_reason) not between 3 and 200
    or (not p_attended and p_amount<>0) then
      raise exception 'Invalid attendance values' using errcode='22023';
  end if;
  -- Same booking lock is used by existing cancellation/type changes; serializes all three operations.
  select * into b from public.bookings where id=p_booking for update;
  if not found or b.status<>'confirmed' then raise exception 'Inactive booking' using errcode='P0002'; end if;
  if b.slot_date+b.slot_time > now() at time zone 'Africa/Cairo' then
    raise exception 'Cannot mark a future appointment' using errcode='22023';
  end if;
  select * into a from public.booking_attendance where booking_id=p_booking;
  old_version:=coalesce(a.version,0);
  if old_version<>p_version then raise exception 'Attendance modified by another user' using errcode='40001'; end if;
  if old_version=0 and not p_attended then raise exception 'No attendance to correct' using errcode='22023'; end if;
  insert into public.booking_attendance(booking_id,attended,amount_paid,payment_method,attended_at,recorded_by,recorded_by_name,updated_at,version)
  values(p_booking,p_attended,p_amount,p_method,case when p_attended then coalesce(a.attended_at,now()) else null end,auth.uid(),who,now(),old_version+1)
  on conflict(booking_id) do update set attended=excluded.attended,amount_paid=excluded.amount_paid,payment_method=excluded.payment_method,
    attended_at=excluded.attended_at,recorded_by=excluded.recorded_by,recorded_by_name=excluded.recorded_by_name,updated_at=excluded.updated_at,version=excluded.version;
  insert into public.attendance_changes(booking_id,old_attended,new_attended,old_amount,new_amount,old_method,new_method,reason,changed_by,changed_by_name)
  values(p_booking,a.attended,p_attended,a.amount_paid,p_amount,a.payment_method,p_method,p_reason,auth.uid(),who);
end; $$;
revoke all on function public.record_attendance(uuid,boolean,numeric,text,integer,text) from public, anon;
grant execute on function public.record_attendance(uuid,boolean,numeric,text,integer,text) to authenticated;

create function public.guard_attended_booking()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if (new.status is distinct from old.status or new.visit_type is distinct from old.visit_type)
    and exists(select 1 from public.booking_attendance where booking_id=old.id and attended) then
    raise exception 'Correct attendance and payment before cancelling or changing the visit' using errcode='22023';
  end if;
  return new;
end; $$;
create trigger bookings_guard_attendance before update of status,visit_type on public.bookings
for each row execute function public.guard_attended_booking();
commit;

