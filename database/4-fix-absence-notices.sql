-- =====================================================================
--  FIXES FOR REPORTED BUGS  (Sprint 2)
--  Run ONCE in Supabase -> SQL Editor, AFTER 1-setup-database.sql and
--  3-multi-school-upgrade.sql.  Safe to run again.  No data is deleted.
--
--  BUG-003  An advance absence notice kept showing in the Absence Reasons
--          report after the student had been marked Present or Late.
--  BUG-004  A parent could not withdraw an advance absence notice (there was
--          no delete rule for parents at all).
-- =====================================================================

-- ---------------------------------------------------------------------
-- BUG-003: advance notices disappear from the report once attendance exists
-- ---------------------------------------------------------------------
create or replace function public.absences_report(p_from date, p_to date, p_class_id uuid default null, p_student_id uuid default null)
returns table (student_id uuid, full_name text, roll_no text, class_id uuid, class_name text,
               att_date date, kind text, reason text, reason_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  return query
  select s.id, s.full_name, s.roll_no, c.id, c.name, x.d,
         case when x.is_absent then 'absent' else 'notice' end, r.reason, r.updated_at
  from (
    select a.student_id sid, a.att_date d, true as is_absent
      from student_attendance a
      where a.status = 'absent' and a.att_date between p_from and p_to and a.school_id = public.my_school_id()
    union all
    select r2.student_id, r2.absence_date, false
      from absence_reasons r2
      where r2.absence_date between p_from and p_to and r2.school_id = public.my_school_id()
       -- BUG-003: once attendance has been taken for that day (Present, Late or Absent),
       -- the advance notice is no longer "outstanding". Absent days are listed above as absences.
       and not exists (select 1 from student_attendance a2 where a2.student_id = r2.student_id
                       and a2.att_date = r2.absence_date)
  ) x
  join students s on s.id = x.sid
  left join classes c on c.id = s.class_id
  left join absence_reasons r on r.student_id = x.sid and r.absence_date = x.d
  where s.school_id = public.my_school_id()
    and public.can_see_student(s.id)
    and (p_class_id is null or s.class_id = p_class_id)
    and (p_student_id is null or s.id = p_student_id)
  order by x.d desc, s.full_name;
end $$;

-- ---------------------------------------------------------------------
-- BUG-004: a parent may withdraw an advance notice
--   Allowed    : the parent's own child, and the child is NOT marked absent on
--                that date (so a future notice, or a past notice that never
--                became an absence).
--   Not allowed: deleting the reason of a day the child was marked absent
--                (it explains a real absence; the parent can still edit it).
-- ---------------------------------------------------------------------
drop policy if exists reason_delete on public.absence_reasons;
create policy reason_delete on public.absence_reasons for delete using (
  public.parent_has_student(student_id)
  and not exists (select 1 from student_attendance a
                  where a.student_id = absence_reasons.student_id
                    and a.att_date   = absence_reasons.absence_date
                    and a.status = 'absent')
);
