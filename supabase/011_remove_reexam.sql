-- Optional final physical removal. No patient or historical financial record is deleted or reclassified.
-- If this stops, keep the old row hidden/blocked by 009 and review its references before removing it.
begin;
lock table public.bookings in share row exclusive mode;
do $$ begin
  if exists(select 1 from public.bookings where visit_type='reexam' or booked_type='reexam')
     or exists(select 1 from public.booking_changes where old_type='reexam' or new_type='reexam') then
    raise exception 'Historical reexam references exist. Removal stopped to preserve history; review before any data conversion.';
  end if;
end; $$;
delete from public.visit_types where code='reexam';
commit;

