-- =====================================================================
--  OPTIONAL DEMO DATA  -  only if you want to try the system with
--  example classes, teachers, students, parents and 4 weeks of attendance.
--  Run it AFTER 1-setup-database.sql and 3-multi-school-upgrade.sql.
--  Skip it for your real school.
--
--  >>> STEP 1: change the email on the line marked  <<< EDIT >>>  below to the
--      email of the administrator of the school that should get the demo data.
--      Load the demo into ONE school only (the demo emails exist only once).
--
--  To try a role, register on the website with one of these emails:
--    teacher : ali.raza@demo.school   (incharge of Grade 5 - A)
--    parent  : parent1@demo.school    (sees one child)
--  To delete the demo data later run the "REMOVE DEMO DATA" block at the bottom.
-- =====================================================================

create temp table _demo as
  select school_id as id from public.profiles
  where email = lower('YOUR-ADMIN-EMAIL@example.com') and role = 'admin' and school_id is not null;  -- <<< EDIT >>>
do $$ begin
  if (select count(*) from _demo) <> 1 then
    raise exception 'No school administrator found with that email. Edit the email near the top of this file.';
  end if;
end $$;

insert into public.teachers (school_id, full_name, email, phone)
select (select id from _demo), v.* from (values
  ('Ali Raza',     'ali.raza@demo.school',     '0300-1111111'),
  ('Sara Ahmed',   'sara.ahmed@demo.school',   '0300-2222222'),
  ('Usman Tariq',  'usman.tariq@demo.school',  '0300-3333333')) v(a,b,c)
on conflict (email) do nothing;

insert into public.classes (school_id, name, incharge_teacher_id)
select (select id from _demo), v.name, (select id from public.teachers where email = v.em and school_id = (select id from _demo))
from (values ('Grade 5 - A','ali.raza@demo.school'), ('Grade 5 - B','sara.ahmed@demo.school'), ('Grade 6 - A','usman.tariq@demo.school')) as v(name, em)
on conflict (school_id, name) do nothing;

-- 10 students per class
insert into public.students (school_id, full_name, roll_no, class_id)
select (select id from _demo), x.fn || ' ' || x.ln, r::text, c.id
from (select id, row_number() over (order by name) rn from public.classes
      where school_id = (select id from _demo) and name in ('Grade 5 - A','Grade 5 - B','Grade 6 - A')) c
cross join generate_series(1, 10) r
cross join lateral (select
  (array['Ahmed','Fatima','Bilal','Zainab','Hassan','Maryam','Omar','Hira','Saad','Amna'])[r] fn,
  (array['Khan','Ali','Hussain','Butt','Qureshi','Chaudhry','Siddiqui','Mirza','Javed','Iqbal'])[((r + c.rn::int) % 10) + 1] ln) x
where not exists (select 1 from public.students s where s.class_id = c.id);

-- one parent per student:  parent1@demo.school, parent2@demo.school ...
with s as (
  select st.id, st.full_name, row_number() over (order by c.name, st.roll_no::int) n
  from public.students st join public.classes c on c.id = st.class_id
  where c.school_id = (select id from _demo) and c.name in ('Grade 5 - A','Grade 5 - B','Grade 6 - A'))
insert into public.parents (school_id, full_name, email, phone)
select (select id from _demo), 'Parent of ' || s.full_name, 'parent' || s.n || '@demo.school', '0321-' || lpad(s.n::text, 7, '0') from s
on conflict (email) do nothing;

with s as (
  select st.id, row_number() over (order by c.name, st.roll_no::int) n
  from public.students st join public.classes c on c.id = st.class_id
  where c.school_id = (select id from _demo) and c.name in ('Grade 5 - A','Grade 5 - B','Grade 6 - A'))
insert into public.student_parents (school_id, student_id, parent_id)
select (select id from _demo), s.id, p.id from s join public.parents p on p.email = 'parent' || s.n || '@demo.school'
on conflict do nothing;

-- 4 weeks of student attendance (working days only, before today)
insert into public.student_attendance (school_id, student_id, att_date, status)
select st.school_id, st.id, d::date,
  case when abs(hashtext(st.id::text || d::text)) % 100 < 8  then 'absent'
       when abs(hashtext(st.id::text || d::text)) % 100 < 14 then 'late' else 'present' end
from public.students st
join public.classes c on c.id = st.class_id and c.name in ('Grade 5 - A','Grade 5 - B','Grade 6 - A')
cross join generate_series(public.school_today() - 28, public.school_today() - 1, interval '1 day') d
where (select working_days from public.schools where id = (select id from _demo)) @> array[extract(isodow from d)::int]
  and st.school_id = (select id from _demo)
on conflict (student_id, att_date) do nothing;

-- parents explained about half of the absences
insert into public.absence_reasons (school_id, student_id, absence_date, reason)
select a.school_id, a.student_id, a.att_date,
  (array['Fever','Doctor appointment','Family function','Stomach ache','Out of town'])[1 + abs(hashtext(a.id::text)) % 5]
from public.student_attendance a
join public.students st on st.id = a.student_id
join public.classes c on c.id = st.class_id and c.name in ('Grade 5 - A','Grade 5 - B','Grade 6 - A')
where a.school_id = (select id from _demo) and a.status = 'absent' and abs(hashtext(a.id::text)) % 2 = 0
on conflict (student_id, absence_date) do nothing;

-- teacher attendance for the same weeks
insert into public.teacher_attendance (school_id, teacher_id, att_date, status, check_in)
select t.school_id, t.id, d::date,
  case when abs(hashtext(t.id::text || d::text)) % 100 < 5  then 'absent'
       when abs(hashtext(t.id::text || d::text)) % 100 < 15 then 'late' else 'present' end,
  case when abs(hashtext(t.id::text || d::text)) % 100 >= 5 then time '07:50' + (abs(hashtext(d::text || t.id::text)) % 40) * interval '1 minute' end
from public.teachers t
cross join generate_series(public.school_today() - 28, public.school_today() - 1, interval '1 day') d
where t.school_id = (select id from _demo) and t.email like '%@demo.school'
  and (select working_days from public.schools where id = (select id from _demo)) @> array[extract(isodow from d)::int]
on conflict (teacher_id, att_date) do nothing;

-- one upcoming leave notice
insert into public.teacher_leaves (school_id, teacher_id, from_date, to_date, reason)
select school_id, id, public.school_today() + 1, public.school_today() + 2, 'Family wedding'
from public.teachers where email = 'ali.raza@demo.school' and school_id = (select id from _demo)
and not exists (select 1 from public.teacher_leaves l where l.teacher_id = teachers.id);

-- =====================================================================
--  REMOVE DEMO DATA  (select the lines below and run them)
-- =====================================================================
-- (use the same admin email as above)
-- delete from public.students where class_id in (select id from public.classes where name in ('Grade 5 - A','Grade 5 - B','Grade 6 - A') and school_id = (select school_id from public.profiles where email = lower('YOUR-ADMIN-EMAIL@example.com')));
-- delete from public.classes  where name in ('Grade 5 - A','Grade 5 - B','Grade 6 - A') and school_id = (select school_id from public.profiles where email = lower('YOUR-ADMIN-EMAIL@example.com'));
-- delete from public.parents  where email like '%@demo.school';
-- delete from public.teachers where email like '%@demo.school';
