-- MANUAL ONLY. Do not run before the owner approves this exact test-data cleanup.
-- Verified snapshot: clinic_backup_20261208_prelaunch, 8 December 2026.
-- Removes: 25 bookings, 20 booking changes, 1 attendance, 9 attendance changes,
-- 19 online booking rate-log rows, and the unused reexam visit type.
-- Keeps: Auth users, staff, app_secrets, kashf/followup pricing, functions, policies and backups.
-- Any changed/new row since the snapshot aborts the entire transaction before deletion.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
lock table public.bookings, public.booking_changes, public.booking_attendance,
  public.attendance_changes, public.online_booking_log, public.visit_types
  in share row exclusive mode;

do $guard$
declare relation_name text; changed boolean;
begin
  if (select count(*) from clinic_backup_20261208_prelaunch.bookings) <> 25
    or (select count(*) from clinic_backup_20261208_prelaunch.booking_changes) <> 20
    or (select count(*) from clinic_backup_20261208_prelaunch.booking_attendance) <> 1
    or (select count(*) from clinic_backup_20261208_prelaunch.attendance_changes) <> 9
    or (select count(*) from clinic_backup_20261208_prelaunch.online_booking_log) <> 19
    or (select count(*) from clinic_backup_20261208_prelaunch.visit_types) <> 3 then
    raise exception 'Snapshot counts differ from reviewed scope; no cleanup performed.';
  end if;
  foreach relation_name in array array['bookings','booking_changes','booking_attendance','attendance_changes','online_booking_log','visit_types'] loop
    execute format(
      'select exists ((select to_jsonb(p) from public.%1$I p except select to_jsonb(b) from clinic_backup_20261208_prelaunch.%1$I b)
        union all (select to_jsonb(b) from clinic_backup_20261208_prelaunch.%1$I b except select to_jsonb(p) from public.%1$I p))',
      relation_name) into changed;
    if changed then
      raise exception 'Table % changed since backup. Cleanup stopped; review new or edited records first.', relation_name;
    end if;
  end loop;
end;
$guard$;

delete from public.attendance_changes where id in (select id from clinic_backup_20261208_prelaunch.attendance_changes);
delete from public.booking_attendance where booking_id in (select booking_id from clinic_backup_20261208_prelaunch.booking_attendance);
delete from public.booking_changes where id in (select id from clinic_backup_20261208_prelaunch.booking_changes);
delete from public.online_booking_log where id in (select id from clinic_backup_20261208_prelaunch.online_booking_log);
delete from public.bookings where id in (select id from clinic_backup_20261208_prelaunch.bookings);
delete from public.visit_types where code='reexam';

do $verify$
begin
  if exists(select 1 from public.bookings)
    or exists(select 1 from public.booking_changes)
    or exists(select 1 from public.booking_attendance)
    or exists(select 1 from public.attendance_changes)
    or exists(select 1 from public.online_booking_log)
    or exists(select 1 from public.visit_types where code='reexam') then
    raise exception 'Cleanup verification failed; the entire transaction is rolled back.';
  end if;
  if (select count(*) from public.visit_types where (code='kashf' and price=200 and patient_can_book)
    or (code='followup' and price=100 and not patient_can_book)) <> 2 then
    raise exception 'Active visit settings differ; the entire transaction is rolled back.';
  end if;
end;
$verify$;
commit;

select (select count(*) from public.bookings) as bookings,
  (select count(*) from public.booking_changes) as booking_changes,
  (select count(*) from public.booking_attendance) as attendance,
  (select count(*) from public.attendance_changes) as attendance_changes,
  (select count(*) from public.online_booking_log) as booking_log,
  (select count(*) from public.staff) as staff,
  (select count(*) from auth.users) as auth_users;