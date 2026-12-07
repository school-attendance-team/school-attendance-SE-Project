-- =====================================================================
--  MULTI-SCHOOL ISOLATION TESTS
--  Proves that two schools can share one database without seeing or
--  changing each other's data, and that registration / joining works.
--  Stops with an error (non-zero exit code) as soon as one check fails.
--
--  HOW TO RUN (plain PostgreSQL, from the repository folder):
--    createdb attendance_test
--    psql -d attendance_test -v ON_ERROR_STOP=1 \
--         -f tests/mock_supabase_auth.sql \
--         -f database/1-setup-database.sql \
--         -f database/3-multi-school-upgrade.sql \
--         -f tests/multi_school_isolation_test.sql
--  Expected last line:  ALL TESTS PASSED   (exit code 0)
--
--  WARNING: use a throw-away database only. The mock file creates a fake
--  "auth" schema. NEVER run these files on your real Supabase project.
-- =====================================================================
\set ON_ERROR_STOP on
create schema if not exists t;

-- run a statement as a signed-in user -> 'OK:<rows>' or 'ERR:<message>'
create or replace function t.run(uid uuid, q text) returns text language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  execute 'set local role authenticated';
  begin
    execute q; get diagnostics n = row_count;
    execute 'reset role';
    return 'OK:' || n;
  exception when others then
    execute 'reset role';
    return 'ERR:' || sqlerrm;
  end;
end $$;

-- run a query as a signed-in user and return its single value as text
create or replace function t.val(uid uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  execute 'set local role authenticated';
  begin execute q into r; exception when others then r := 'ERR:' || sqlerrm; end;
  execute 'reset role';
  return r;
end $$;

create or replace function t.check(label text, ok boolean) returns void language plpgsql as $$
begin
  if ok is true then raise notice 'PASS  %', label;
  else raise exception 'FAIL  %', label;
  end if;
end $$;

do $$
declare
  a    uuid := '00000000-0000-0000-0000-00000000a001';   -- owner of School A
  b    uuid := '00000000-0000-0000-0000-00000000b001';   -- owner of School B
  gina uuid := '00000000-0000-0000-0000-00000000c001';   -- teacher of School A
  par  uuid := '00000000-0000-0000-0000-00000000d001';   -- parent of School A
  nob  uuid := '00000000-0000-0000-0000-00000000e001';   -- registered, no school
  sa uuid; sb uuid; a_class uuid; a_teacher uuid; a_student uuid;
begin
  ------------------------------------------------------------------
  -- 1. Registering a school
  ------------------------------------------------------------------
  insert into auth.users (id, email, raw_user_meta_data) values
    (a, 'owner@a.test', '{"full_name":"A Owner","intent":"create_school","school_name":"School A"}'),
    (b, 'owner@b.test', '{"full_name":"B Owner","intent":"create_school","school_name":"School B"}');
  select school_id into sa from profiles where id = a;
  select school_id into sb from profiles where id = b;
  perform t.check('registering a school creates the school and makes the user its admin',
    sa is not null and sb is not null and sa <> sb and (select role from profiles where id = a) = 'admin');

  ------------------------------------------------------------------
  -- 2. Each admin builds their own school
  ------------------------------------------------------------------
  perform t.check('A admin can add a class',   t.run(a, $q$insert into classes(name) values ('Grade 5')$q$) = 'OK:1');
  perform t.check('A admin can add a teacher', t.run(a, $q$insert into teachers(full_name,email) values ('Gina','gina@a.test')$q$) = 'OK:1');
  perform t.check('A admin can add students',  t.run(a, $q$insert into students(full_name,roll_no,class_id) select n,r,c.id from classes c, (values ('Gus','1'),('Gwen','2')) v(n,r)$q$) = 'OK:2');
  perform t.check('B admin can reuse the same class name in another school', t.run(b, $q$insert into classes(name) values ('Grade 5')$q$) = 'OK:1');
  perform t.check('the same class name twice in ONE school is rejected', left(t.run(a, $q$insert into classes(name) values ('Grade 5')$q$), 3) = 'ERR');
  perform t.check('B admin adds a student of their own', t.run(b, $q$insert into students(full_name) values ('Bea')$q$) = 'OK:1');

  ------------------------------------------------------------------
  -- 3. Each school sees only its own data
  ------------------------------------------------------------------
  perform t.check('B sees only its own student (not A''s two)',  t.val(b, 'select count(*)::text from students') = '1');
  perform t.check('B sees only its own class',                   t.val(b, 'select count(*)::text from classes')  = '1');
  perform t.check('B sees no teachers (A has one)',              t.val(b, 'select count(*)::text from teachers') = '0');
  perform t.check('B sees only its own profile',                 t.val(b, 'select count(*)::text from profiles') = '1');
  perform t.check('B sees only its own school',                  t.val(b, 'select count(*)::text from schools')  = '1');
  perform t.check('A dashboard counts only A''s students',       t.val(a, $q$select admin_dashboard(current_date)->>'students'$q$) = '2');
  perform t.check('B dashboard counts only B''s students',       t.val(b, $q$select admin_dashboard(current_date)->>'students'$q$) = '1');

  ------------------------------------------------------------------
  -- 4. Attacks from school B against school A
  ------------------------------------------------------------------
  select id into a_class   from classes  where school_id = sa;
  select id into a_teacher from teachers where school_id = sa;
  select id into a_student from students where school_id = sa limit 1;

  perform t.check('B cannot put a student into A''s class',      left(t.run(b, format($q$insert into students(full_name,class_id) values ('X',%L)$q$, a_class)), 3) = 'ERR');
  perform t.check('B cannot insert a row claiming to be School A', left(t.run(b, format($q$insert into students(full_name,school_id) values ('X',%L)$q$, sa)), 3) = 'ERR');
  perform t.check('B cannot update A''s students',               t.run(b, $q$update students set full_name = 'HACKED' where full_name in ('Gus','Gwen')$q$) = 'OK:0');
  perform t.check('B cannot delete A''s students',               t.run(b, $q$delete from students where full_name in ('Gus','Gwen')$q$) = 'OK:0');
  perform t.check('B cannot rename School A',                    t.run(b, format($q$update schools set name = 'HACKED' where id = %L$q$, sa)) = 'OK:0');
  perform t.check('B cannot read A''s teacher records (BUG-001 regression)', left(t.run(b, format($q$select * from teacher_days(%L, current_date-30, current_date)$q$, a_teacher)), 3) = 'ERR');
  perform t.check('B cannot read A''s class report',             left(t.run(b, format($q$select * from class_month_report(%L, current_date)$q$, a_class)), 3) = 'ERR');
  perform t.check('B cannot remove A''s administrator',          left(t.run(b, format($q$select set_user_role(%L, 'auto')$q$, a)), 3) = 'ERR');

  ------------------------------------------------------------------
  -- 5. Joining a school, and account protection
  ------------------------------------------------------------------
  perform t.check('A admin links a parent to a child', t.run(a, format($q$select link_parent(%L,'Mrs Parent','parent@a.test')$q$, a_student)) = 'OK:1');
  perform t.check('B cannot use A''s parent email', left(t.run(b, $q$select link_parent((select id from students limit 1),'X','parent@a.test')$q$), 3) = 'ERR');

  insert into auth.users (id, email, raw_user_meta_data) values (gina, 'gina@a.test',   '{"full_name":"Gina"}');
  insert into auth.users (id, email, raw_user_meta_data) values (par,  'parent@a.test', '{"full_name":"Parent"}');
  insert into auth.users (id, email, raw_user_meta_data) values (nob,  'nobody@x.test', '{"full_name":"Nobody"}');
  perform t.check('a listed teacher joins School A automatically as teacher',
    (select role from profiles where id = gina) = 'teacher' and (select school_id from profiles where id = gina) = sa);
  perform t.check('a listed parent joins School A automatically as parent',
    (select role from profiles where id = par) = 'parent' and (select school_id from profiles where id = par) = sa);
  perform t.check('an unlisted person belongs to no school', (select school_id from profiles where id = nob) is null);
  perform t.check('a person with no school sees no students',  t.val(nob, 'select count(*)::text from students') = '0');
  perform t.check('a person with no school sees no schools',   t.val(nob, 'select count(*)::text from schools')  = '0');
  perform t.check('a person with no school cannot open the admin dashboard', left(t.run(nob, 'select admin_dashboard(current_date)'), 3) = 'ERR');

  perform t.check('A listing B''s admin email as a teacher is allowed...', t.run(a, $q$insert into teachers(full_name,email) values ('Fake','owner@b.test')$q$) = 'OK:1');
  perform t.check('...but B''s admin account is NOT taken over',
    (select role from profiles where id = b) = 'admin' and (select school_id from profiles where id = b) = sb
    and (select profile_id from teachers where email = 'owner@b.test') is null);

  perform t.check('a person with no school can start their own school', t.val(nob, $q$select (create_school('N School') is not null)::text$q$) = 'true');
  perform t.check('creating a second school with the same account is refused', left(t.run(nob, $q$select create_school('Again')$q$), 3) = 'ERR');
  perform t.check('the last administrator of a school cannot be demoted', left(t.run(a, format($q$select set_user_role(%L,'auto')$q$, a)), 3) = 'ERR');

  ------------------------------------------------------------------
  -- 6. Attendance rules inside a school
  ------------------------------------------------------------------
  perform t.check('A admin makes Gina the in-charge teacher', t.run(a, $q$update classes set incharge_teacher_id = (select id from teachers where email = 'gina@a.test')$q$) = 'OK:1');
  perform t.check('the in-charge teacher can submit today''s attendance', t.run(gina, $q$insert into student_attendance(student_id,att_date,status) select id, public.school_today(), 'present' from students$q$) = 'OK:2');
  perform t.check('a teacher cannot change a submitted record',  t.run(gina, $q$update student_attendance set status = 'absent'$q$) = 'OK:0');
  perform t.check('a teacher cannot delete a submitted record',  t.run(gina, $q$delete from student_attendance$q$) = 'OK:0');
  perform t.check('the admin can correct the record',            t.run(a, $q$update student_attendance set status = 'absent' where student_id = (select id from students where full_name = 'Gus')$q$) = 'OK:1');
  perform t.check('School B cannot see School A''s attendance',  t.val(b, 'select count(*)::text from student_attendance') = '0');
  perform t.check('the parent sees exactly their own child',     t.val(par, 'select count(*)::text from my_children_summary()') = '1');

  raise notice 'ALL TESTS PASSED';
end $$;
