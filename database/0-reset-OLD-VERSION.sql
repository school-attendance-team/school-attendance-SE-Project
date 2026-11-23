-- =====================================================================
--  ONLY RUN THIS if you already installed the OLD "School MSS" version
--  in the same Supabase project. It deletes the old tables and ALL their
--  data (login accounts are kept). Then run 1-setup-database.sql.
--
--  New project / nothing installed yet?  Skip this file.
-- =====================================================================
-- ---- SAFETY: do not run this on a database that was already upgraded ----
do $$ begin
  if to_regclass('public.schools') is not null then
    raise exception 'This database already uses the MULTI-SCHOOL version. Running this file again would undo it. Nothing was changed.';
  end if;
end $$;

drop table if exists public.absence_reasons    cascade;
drop table if exists public.teacher_leaves     cascade;
drop table if exists public.student_parents    cascade;
drop table if exists public.student_attendance cascade;
drop table if exists public.teacher_attendance cascade;
drop table if exists public.timetable          cascade;
drop table if exists public.students           cascade;
drop table if exists public.subjects           cascade;
drop table if exists public.classes            cascade;
drop table if exists public.parents            cascade;
drop table if exists public.teachers           cascade;
drop table if exists public.profiles           cascade;
drop table if exists public.settings           cascade;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f'
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute 'drop function if exists ' || f.sig || ' cascade';
  end loop;
end $$;
