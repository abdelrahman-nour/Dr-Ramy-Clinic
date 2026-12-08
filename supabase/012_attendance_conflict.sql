-- Run after 010. Deterministic version conflicts must not trigger PostgREST retries.
-- This changes only the error code; attendance locks, version checks and permissions stay intact.
begin;
set local lock_timeout = '5s';
create schema if not exists clinic_backup_20261208;
revoke all on schema clinic_backup_20261208 from public, anon, authenticated;
create table if not exists clinic_backup_20261208.attendance_conflict_function_before_fix as
select pg_get_functiondef('public.record_attendance(uuid,boolean,numeric,text,integer,text)'::regprocedure) as definition;
alter table clinic_backup_20261208.attendance_conflict_function_before_fix enable row level security;
revoke all on clinic_backup_20261208.attendance_conflict_function_before_fix from public, anon, authenticated;
do $fix$
declare definition text;
begin
  definition := pg_get_functiondef('public.record_attendance(uuid,boolean,numeric,text,integer,text)'::regprocedure);
  if position('errcode=''PT409''' in definition) > 0 then return; end if;
  if position('errcode=''40001''' in definition) = 0 then
    raise exception 'Expected attendance conflict guard not found; review the current function before applying.';
  end if;
  execute replace(definition, 'errcode=''40001''', 'errcode=''PT409''');
end;
$fix$;
commit;
-- Inspect any pre-existing looping RPC sessions separately before stopping specific backends.