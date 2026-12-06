-- =====================================================================
--  TESTS FOR BUG-003 AND BUG-004  (absence notices)
--
--  BUG-003  An advance notice must disappear from the Absence Reasons
--          report once the student has been marked Present or Late.
--  BUG-004  A parent must be able to withdraw an advance notice, but only
--          their own child's, and not the reason for a recorded absence.
--  BUG-005  Changing the date of an advance notice must MOVE it, never
--          create a second notice.
--
--  Unlike the isolation tests, this file reports ALL failures together
--  at the end (exit code non-zero if any check failed).
--
--  HOW TO RUN (plain PostgreSQL, throw-away database, from the repo folder):
--    createdb attendance_test
--    psql -d attendance_test -v ON_ERROR_STOP=1 \
--         -f tests/mock_supabase_auth.sql \
--         -f database/1-setup-database.sql \
--         -f database/3-multi-school-upgrade.sql \
--         -f database/4-fix-absence-notices.sql \
--         -f tests/absence_notice_fixes_test.sql
--  Without file 4 the checks marked (BUG-003), (BUG-004), (BUG-005) FAIL; with it all pass.
--
--  WARNING: never run on the real Supabase project (see the warning in tests/multi_school_isolation_test.sql).
-- =====================================================================
\set ON_ERROR_STOP on
create schema if not exists t;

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

create or replace function t.val(uid uuid, q text) returns text language plpgsql as $$
declare r text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  execute 'set local role authenticated';
  begin execute q into r; exception when others then r := 'ERR:' || sqlerrm; end;
  execute 'reset role';
  return r;
end $$;

create table if not exists t.results (label text, ok boolean);
truncate t.results;

create or replace function t.soft(label text, ok boolean) returns void language plpgsql as $$
begin
  insert into t.results values (label, coalesce(ok, false));
  if ok is true then raise notice 'PASS  %', label; else raise notice 'FAIL  %', label; end if;
end $$;

do $$
declare
  adm  uuid := '00000000-0000-0000-0000-0000000f1001';   -- administrator of "Notice School"
  oth  uuid := '00000000-0000-0000-0000-0000000f2001';   -- administrator of another school
  par1 uuid := '00000000-0000-0000-0000-0000000f3001';   -- parent of Kid One
  par2 uuid := '00000000-0000-0000-0000-0000000f4001';   -- parent of Kid Two
  kid1 uuid; kid2 uuid; r text;
  d0 date := public.school_today();
  d1 date := public.school_today() + 1;
  dm date := public.school_today() - 1;
  d2 date := public.school_today() + 2;
  d3 date := public.school_today() + 3;
begin
  -- ---------- set-up: one school, one class, two children, two parents ----------
  insert into auth.users (id, email, raw_user_meta_data) values
    (adm, 'admin@notice.test', '{"full_name":"Admin","intent":"create_school","school_name":"Notice School"}'),
    (oth, 'admin@other.test',  '{"full_name":"Other","intent":"create_school","school_name":"Other School"}');
  perform t.run(adm, $q$insert into classes(name) values ('C1')$q$);
  perform t.run(adm, $q$insert into students(full_name,roll_no,class_id) select n,r,c.id from classes c, (values ('Kid One','1'),('Kid Two','2')) v(n,r)$q$);
  select id into kid1 from students where full_name = 'Kid One';
  select id into kid2 from students where full_name = 'Kid Two';
  perform t.run(adm, format($q$select link_parent(%L,'Parent One','p1@notice.test')$q$, kid1));
  perform t.run(adm, format($q$select link_parent(%L,'Parent Two','p2@notice.test')$q$, kid2));
  insert into auth.users (id, email, raw_user_meta_data) values
    (par1, 'p1@notice.test', '{"full_name":"Parent One"}'),
    (par2, 'p2@notice.test', '{"full_name":"Parent Two"}');

  -- ---------- BUG-003: stale advance notices ----------
  perform t.soft('parent can send an advance notice for today',
    t.run(par1, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Dentist')$q$, kid1, d0)) = 'OK:1');
  perform t.soft('parent can send an advance notice for tomorrow',
    t.run(par1, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Wedding')$q$, kid1, d1)) = 'OK:1');
  perform t.soft('both notices are listed before attendance is taken',
    t.val(adm, format($q$select count(*)::text from absences_report(%L,%L) where kind = 'notice'$q$, d0, d1)) = '2');

  perform t.soft('admin marks Kid One Present today',
    t.run(adm, format($q$insert into student_attendance(student_id,att_date,status) values (%L,%L,'present')$q$, kid1, d0)) = 'OK:1');
  perform t.soft('(BUG-003) the notice for a day the child attended is no longer listed',
    t.val(adm, format($q$select count(*)::text from absences_report(%L,%L) where att_date = %L$q$, d0, d0, d0)) = '0');
  perform t.soft('the notice for tomorrow is still listed',
    t.val(adm, format($q$select count(*)::text from absences_report(%L,%L) where att_date = %L and kind = 'notice'$q$, d0, d1, d1)) = '1');
  perform t.soft('(BUG-003) the parent sees the same: no stale notice for today',
    t.val(par1, format($q$select count(*)::text from absences_report(%L,%L) where att_date = %L$q$, d0, d0, d0)) = '0');

  perform t.soft('admin corrects Kid One to Absent today',
    t.run(adm, format($q$update student_attendance set status='absent' where student_id=%L and att_date=%L$q$, kid1, d0)) = 'OK:1');
  perform t.soft('an absent day is listed once, as an absence, with its reason',
    t.val(adm, format($q$select count(*)::text||'/'||min(kind)||'/'||min(reason) from absences_report(%L,%L) where att_date = %L$q$, d0, d0, d0)) = '1/absent/Dentist');

  -- ---------- BUG-004: withdrawing a notice ----------
  perform t.soft('(BUG-004) parent can withdraw an advance notice for a future date',
    t.run(par1, format($q$delete from absence_reasons where student_id=%L and absence_date=%L$q$, kid1, d1)) = 'OK:1');
  perform t.soft('the withdrawn notice is gone from the report',
    t.val(adm, format($q$select count(*)::text from absences_report(%L,%L) where att_date = %L$q$, d0, d1, d1)) = '0');
  perform t.soft('parent cannot delete the reason of a day the child was marked absent',
    t.run(par1, format($q$delete from absence_reasons where student_id=%L and absence_date=%L$q$, kid1, d0)) = 'OK:0');

  perform t.run(adm, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Old notice')$q$, kid1, dm));
  perform t.soft('(BUG-004) parent can withdraw a past notice when the child was not marked absent that day',
    t.run(par1, format($q$delete from absence_reasons where student_id=%L and absence_date=%L$q$, kid1, dm)) = 'OK:1');

  perform t.run(adm, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Sick')$q$, kid1, dm));
  perform t.run(adm, format($q$insert into student_attendance(student_id,att_date,status) values (%L,%L,'absent')$q$, kid1, dm));
  perform t.soft('parent cannot delete the reason of a past day the child was marked absent',
    t.run(par1, format($q$delete from absence_reasons where student_id=%L and absence_date=%L$q$, kid1, dm)) = 'OK:0');


  -- ---------- BUG-005: moving a notice instead of duplicating it (Kid Two / Parent Two) ----------
  perform t.soft('parent sends an advance notice for tomorrow (Kid Two)',
    t.run(par2, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Wedding')$q$, kid2, d1)) = 'OK:1');
  perform t.soft('(BUG-005) parent moves the notice to another date',
    t.run(par2, format($q$update absence_reasons set absence_date=%L, reason='Wedding moved' where student_id=%L and absence_date=%L$q$, d2, kid2, d1)) = 'OK:1');
  perform t.soft('(BUG-005) afterwards there is exactly ONE notice, on the new date, with the new reason',
    (select count(*)::text || '/' || min(absence_date::text) || '/' || min(reason) from absence_reasons where student_id = kid2)
      = '1/' || d2::text || '/Wedding moved');
  perform t.soft('(BUG-005) the report lists the moved notice once, on the new date only',
    t.val(adm, format($q$select count(*)::text||'/'||min(att_date::text) from absences_report(%L,%L) where student_id=%L$q$, d0, d3, kid2)) = '1/' || d2::text);
  perform t.soft('a notice cannot be moved to a past date',
    left(t.run(par2, format($q$update absence_reasons set absence_date=%L where student_id=%L and absence_date=%L$q$, dm, kid2, d2)), 3) = 'ERR');

  perform t.run(par2, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Second')$q$, kid2, d3));
  perform t.soft('a notice cannot be moved onto a date that already has a notice (no duplicate)',
    left(t.run(par2, format($q$update absence_reasons set absence_date=%L where student_id=%L and absence_date=%L$q$, d3, kid2, d2)), 3) = 'ERR');
  perform t.soft('still exactly two notices after the refused move',
    (select count(*) from absence_reasons where student_id = kid2) = 2);
  perform t.run(par2, format($q$delete from absence_reasons where student_id=%L and absence_date=%L$q$, kid2, d3));

  perform t.soft('another parent cannot move this notice',
    t.run(par1, format($q$update absence_reasons set absence_date=%L where student_id=%L and absence_date=%L$q$, d3, kid2, d2)) = 'OK:0');
  r := t.run(par2, format($q$update absence_reasons set student_id=%L where student_id=%L and absence_date=%L$q$, kid1, kid2, d2));
  perform t.soft('the child of a notice can never be changed',
    r = 'OK:1'
    and (select count(*) from absence_reasons where student_id = kid1 and absence_date = d2) = 0
    and (select count(*) from absence_reasons where student_id = kid2 and absence_date = d2) = 1);
  r := t.run(adm, format($q$update absence_reasons set absence_date=%L, reason='Admin edit' where student_id=%L and absence_date=%L$q$, d3, kid2, d2));
  perform t.soft('an administrator editing a reason keeps its date fixed',
    r = 'OK:1'
    and (select count(*) from absence_reasons where student_id = kid2 and absence_date = d2 and reason = 'Admin edit') = 1
    and (select count(*) from absence_reasons where student_id = kid2 and absence_date = d3) = 0);

  perform t.run(par2, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Fever')$q$, kid2, d0));
  perform t.run(adm,  format($q$insert into student_attendance(student_id,att_date,status) values (%L,%L,'absent')$q$, kid2, d0));
  perform t.soft('a reason that explains a recorded absence cannot be moved to another date',
    left(t.run(par2, format($q$update absence_reasons set absence_date=%L where student_id=%L and absence_date=%L$q$, d1, kid2, d0)), 3) = 'ERR');

  -- ---------- who must NOT be able to delete ----------
  perform t.run(par1, format($q$insert into absence_reasons(student_id,absence_date,reason) values (%L,%L,'Trip')$q$, kid1, d1));
  perform t.soft('another parent cannot withdraw someone else''s notice',
    t.run(par2, format($q$delete from absence_reasons where student_id=%L and absence_date=%L$q$, kid1, d1)) = 'OK:0');
  perform t.soft('an administrator of another school cannot delete it either',
    t.run(oth, format($q$delete from absence_reasons where student_id=%L and absence_date=%L$q$, kid1, d1)) = 'OK:0');
  perform t.soft('the notice is still there after those attempts',
    (select count(*) from absence_reasons where student_id = kid1 and absence_date = d1) = 1);
end $$;

do $$
declare bad int; total int;
begin
  select count(*) filter (where not ok), count(*) into bad, total from t.results;
  if bad > 0 then raise exception '% of % checks FAILED', bad, total; end if;
  raise notice 'ALL % TESTS PASSED', total;
end $$;
