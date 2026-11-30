-- The admin moves one lesson of a course to another day or other hours (UC-07, 2a).
-- The date and hours are in Israel time, like the lessons that create_course makes.
-- A lesson whose class was already photographed keeps its time, so its attendance stays as it was taken.
create function public.move_lesson(p_lesson uuid, p_date date, p_start time, p_end time) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_date is null or p_start is null or p_end is null or p_end <= p_start then raise exception 'bad_hours'; end if;
  if exists (select 1 from public.attendance_rounds r where r.lesson_id = p_lesson) then raise exception 'lesson_has_attendance'; end if;
  update public.lessons
  set starts_at = (p_date + p_start) at time zone 'Asia/Jerusalem',
      ends_at = (p_date + p_end) at time zone 'Asia/Jerusalem'
  where id = p_lesson;
  if not found then raise exception 'not_found'; end if;
end
$$;
revoke execute on function public.move_lesson(uuid, date, time, time) from public, anon;
grant execute on function public.move_lesson(uuid, date, time, time) to authenticated;
