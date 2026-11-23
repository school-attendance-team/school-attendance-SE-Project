-- =====================================================================
--  MULTI-SCHOOL UPGRADE
--  Run this ONCE in Supabase -> SQL Editor, AFTER 1-setup-database.sql.
--  Safe to run again (it will not delete your data).
--
--  WHAT CHANGES
--  ------------
--  * Anybody can register a NEW SCHOOL and becomes its Administrator.
--  * Teachers / parents still join by the admin adding their email.
--  * Every school only ever sees its OWN data (enforced inside the
--    database with Row Level Security, not only by hiding buttons).
--  * If you already used the old single-school version, everything you
--    have today is moved into ONE school (your current school). Nothing
--    is lost and your current admin stays admin of that school.
--
--  A login belongs to exactly ONE school.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SCHOOLS  (replaces the old one-row "settings" table)
-- ---------------------------------------------------------------------
create table if not exists public.schools (
  id                       uuid primary key default gen_random_uuid(),
  name                     text    not null check (length(btrim(name)) > 0),
  timezone                 text    not null default 'Asia/Karachi',
  working_days             int[]   not null default '{1,2,3,4,5,6}',
  staff_start_time         time    not null default '08:00',
  late_grace_minutes       int     not null default 15,
  low_attendance_threshold numeric not null default 75,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- every table gets a school_id (filled in below for existing data)
alter table public.profiles           add column if not exists school_id uuid references public.schools(id) on delete set null;
alter table public.teachers           add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.parents            add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.classes            add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.students           add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.student_parents    add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.student_attendance add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.teacher_attendance add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.teacher_leaves     add column if not exists school_id uuid references public.schools(id) on delete cascade;
alter table public.absence_reasons    add column if not exists school_id uuid references public.schools(id) on delete cascade;

-- ---------------------------------------------------------------------
-- 2. MOVE EXISTING (single-school) DATA INTO ITS OWN SCHOOL
-- ---------------------------------------------------------------------
do $$
declare legacy uuid;
begin
  if to_regclass('public.settings') is not null then
    if exists (select 1 from public.profiles) then
      insert into public.schools (name, timezone, working_days, staff_start_time, late_grace_minutes, low_attendance_threshold)
      select school_name, timezone, working_days, staff_start_time, late_grace_minutes, low_attendance_threshold
      from public.settings where id = 1
      returning id into legacy;
      if legacy is null then
        insert into public.schools (name) values ('My School') returning id into legacy;
      end if;
      update public.profiles           set school_id = legacy where school_id is null;
      update public.teachers           set school_id = legacy where school_id is null;
      update public.parents            set school_id = legacy where school_id is null;
      update public.classes            set school_id = legacy where school_id is null;
      update public.students           set school_id = legacy where school_id is null;
      update public.student_parents    set school_id = legacy where school_id is null;
      update public.student_attendance set school_id = legacy where school_id is null;
      update public.teacher_attendance set school_id = legacy where school_id is null;
      update public.teacher_leaves     set school_id = legacy where school_id is null;
      update public.absence_reasons    set school_id = legacy where school_id is null;
    end if;
    drop table public.settings cascade;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. HELPER FUNCTIONS (which school is the current user in?)
-- ---------------------------------------------------------------------
create or replace function public.my_school_id() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from profiles where id = auth.uid()
$$;

-- admin of the user's own school (an admin without a school is not an admin)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and school_id is not null)
$$;

create or replace function public.school_now() returns timestamp
language sql stable security definer set search_path = public as $$
  select now() at time zone coalesce((select timezone from schools where id = public.my_school_id()), 'Asia/Karachi')
$$;

create or replace function public.can_see_student(p_student_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (public.is_admin() and exists (select 1 from students s where s.id = p_student_id and s.school_id = public.my_school_id()))
      or public.parent_has_student(p_student_id)
      or public.teacher_sees_student(p_student_id)
$$;

-- ---------------------------------------------------------------------
-- 4. NOT NULL + AUTOMATIC school_id  (the web app does not have to send it)
-- ---------------------------------------------------------------------
alter table public.teachers           alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.parents            alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.classes            alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.students           alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.student_parents    alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.student_attendance alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.teacher_attendance alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.teacher_leaves     alter column school_id set not null, alter column school_id set default public.my_school_id();
alter table public.absence_reasons    alter column school_id set not null, alter column school_id set default public.my_school_id();

-- class names only have to be unique INSIDE one school
alter table public.classes drop constraint if exists classes_name_key;
create unique index if not exists classes_name_school_uq on public.classes (school_id, name);

create index if not exists idx_profiles_school on public.profiles (school_id);
create index if not exists idx_teachers_school on public.teachers (school_id);
create index if not exists idx_parents_school  on public.parents  (school_id);
create index if not exists idx_classes_school  on public.classes  (school_id);
create index if not exists idx_students_school on public.students (school_id);
create index if not exists idx_st_att_school   on public.student_attendance (school_id, att_date);
create index if not exists idx_t_att_school    on public.teacher_attendance (school_id, att_date);

-- ---------------------------------------------------------------------
-- 5. DATA RULES: school settings check, no cross-school links
-- ---------------------------------------------------------------------
create or replace function public.schools_check() returns trigger
language plpgsql set search_path = public as $$
begin
  new.name := btrim(new.name);
  begin
    perform now() at time zone new.timezone;   -- fails if the time zone name is wrong
  exception when others then
    raise exception 'Unknown time zone: %', new.timezone;
  end;
  if new.working_days is null or cardinality(new.working_days) = 0 then
    raise exception 'Please choose at least one working day';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists schools_check on public.schools;
create trigger schools_check before insert or update on public.schools
  for each row execute function public.schools_check();

-- A row may only point at rows of the SAME school (e.g. a student can never be
-- put into another school's class), and can never be moved to another school.
create or replace function public.check_same_school() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.school_id is distinct from old.school_id then
    raise exception 'A record cannot be moved to another school.';
  end if;
  if tg_table_name = 'students' then
    if new.class_id is not null and not exists (select 1 from classes where id = new.class_id and school_id = new.school_id) then
      raise exception 'That class belongs to another school.'; end if;
  elsif tg_table_name = 'classes' then
    if new.incharge_teacher_id is not null and not exists (select 1 from teachers where id = new.incharge_teacher_id and school_id = new.school_id) then
      raise exception 'That teacher belongs to another school.'; end if;
  elsif tg_table_name = 'student_parents' then
    if not exists (select 1 from students where id = new.student_id and school_id = new.school_id)
       or not exists (select 1 from parents where id = new.parent_id and school_id = new.school_id) then
      raise exception 'That student or parent belongs to another school.'; end if;
  elsif tg_table_name in ('student_attendance', 'absence_reasons') then
    if not exists (select 1 from students where id = new.student_id and school_id = new.school_id) then
      raise exception 'That student belongs to another school.'; end if;
  elsif tg_table_name in ('teacher_attendance', 'teacher_leaves') then
    if not exists (select 1 from teachers where id = new.teacher_id and school_id = new.school_id) then
      raise exception 'That teacher belongs to another school.'; end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['students','classes','student_parents','student_attendance','absence_reasons','teacher_attendance','teacher_leaves']
  loop
    execute format('drop trigger if exists zz_same_school on public.%I', t);
    execute format('create trigger zz_same_school before insert or update on public.%I for each row execute function public.check_same_school()', t);
  end loop;
end $$;

-- teacher attendance: the "late" rule now uses the settings of THIS school
create or replace function public.teacher_att_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare s schools%rowtype; t time;
begin
  if new.att_date > public.school_today() then raise exception 'You cannot mark attendance for a future date.'; end if;
  if auth.uid() is not null and not public.is_admin() then
    if new.att_date <> public.school_today() then raise exception 'You can only mark your own attendance for today.'; end if;
    select * into s from schools where id = new.school_id;
    t := public.school_now()::time;
    new.check_in := date_trunc('minute', t)::time;
    new.status   := case when t > s.staff_start_time + make_interval(mins => s.late_grace_minutes) then 'late' else 'present' end;
    new.remarks  := null;
  end if;
  new.marked_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 6. REGISTRATION: new school  OR  join a school by email
-- ---------------------------------------------------------------------

-- Link a teacher / parent record to the account that uses the same email,
-- but never steal an account that already belongs to ANOTHER school.
create or replace function public.link_person_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(trim(new.email));
  new.profile_id := (select p.id from profiles p
                     where p.email = new.email and (p.school_id is null or p.school_id = new.school_id));
  return new;
end $$;

create or replace function public.link_person_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') then perform public.recompute_role(old.profile_id); end if;
  if tg_op in ('INSERT','UPDATE') then
    if new.profile_id is not null then
      update profiles set school_id = new.school_id where id = new.profile_id and school_id is null;
    end if;
    perform public.recompute_role(new.profile_id);
  end if;
  return null;
end $$;

-- Runs when somebody registers (signs up).
--   intent = 'create_school'  -> a new school is created and this person is its Administrator
--   anything else             -> the person joins the school that listed their email
--                                (teacher / parent). If none did, they wait with no school.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  e     text := lower(trim(new.email));
  fname text := coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(e, '@', 1));
  sname text := nullif(btrim(coalesce(new.raw_user_meta_data->>'school_name', '')), '');
  sid   uuid;
begin
  insert into public.profiles (id, email, full_name, role) values (new.id, e, fname, 'pending');

  if new.raw_user_meta_data->>'intent' = 'create_school' and sname is not null then
    insert into public.schools (name) values (left(sname, 120)) returning id into sid;
    update public.profiles set school_id = sid, role = 'admin' where id = new.id;
  else
    select x.school_id into sid from (
      select school_id from public.teachers where email = e and profile_id is null
      union all
      select school_id from public.parents  where email = e and profile_id is null) x limit 1;
    if sid is not null then
      update public.profiles set school_id = sid where id = new.id;
      update public.teachers set profile_id = new.id where email = e and school_id = sid and profile_id is null;
      update public.parents  set profile_id = new.id where email = e and school_id = sid and profile_id is null;
    end if;
  end if;
  return new;
end $$;

-- For somebody who already has a login but no school yet: start a school.
create or replace function public.create_school(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Please sign in first'; end if;
  if exists (select 1 from profiles where id = auth.uid() and school_id is not null) then
    raise exception 'Your account already belongs to a school';
  end if;
  if p_name is null or btrim(p_name) = '' then raise exception 'School name is required'; end if;
  insert into schools (name) values (left(btrim(p_name), 120)) returning id into sid;
  update profiles set school_id = sid, role = 'admin' where id = auth.uid();
  return sid;
end $$;

-- Admin tool: make someone admin of THIS school, or return them to their automatic role.
create or replace function public.set_user_role(p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an administrator can change roles'; end if;
  if not exists (select 1 from profiles where id = p_user_id and school_id = public.my_school_id()) then
    raise exception 'This user is not in your school';
  end if;
  if p_role not in ('admin','auto') then raise exception 'Role must be admin or auto'; end if;
  if p_role = 'admin' then
    update profiles set role = 'admin' where id = p_user_id;
  else
    if (select count(*) from profiles where role = 'admin' and school_id = public.my_school_id() and id <> p_user_id) = 0 then
      raise exception 'You cannot remove the last administrator';
    end if;
    update profiles set role = 'pending' where id = p_user_id;
    perform public.recompute_role(p_user_id);
  end if;
end $$;

-- Admin tool: give a parent access to a child (creates the parent if the email is new).
create or replace function public.link_parent(p_student_id uuid, p_name text, p_email text, p_phone text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare pid uuid; psch uuid; e text := lower(trim(p_email));
begin
  if not public.is_admin() then raise exception 'Only an administrator can do this'; end if;
  if e is null or e = '' then raise exception 'Parent email is required'; end if;
  select id, school_id into pid, psch from parents where email = e;
  if pid is not null and psch <> public.my_school_id() then
    raise exception 'This email already belongs to a parent of another school. Please use a different email.';
  end if;
  if pid is null then
    if p_name is null or btrim(p_name) = '' then raise exception 'Parent name is required for a new parent'; end if;
    insert into parents (full_name, email, phone, school_id)
    values (btrim(p_name), e, nullif(btrim(coalesce(p_phone,'')), ''), public.my_school_id()) returning id into pid;
  end if;
  insert into student_parents (student_id, parent_id, school_id) values (p_student_id, pid, public.my_school_id()) on conflict do nothing;
  return pid;
end $$;

-- ---------------------------------------------------------------------
-- 7. SECURITY: every table is fenced by school
--    A "restrictive" policy is AND-ed with all the older policies, so no
--    role (not even admin) can ever read or write another school's rows.
-- ---------------------------------------------------------------------
alter table public.schools enable row level security;
drop policy if exists schools_read  on public.schools;
drop policy if exists schools_write on public.schools;
create policy schools_read  on public.schools for select using (id = (select public.my_school_id()));
create policy schools_write on public.schools for update
  using (public.is_admin() and id = (select public.my_school_id()))
  with check (public.is_admin() and id = (select public.my_school_id()));

drop policy if exists school_fence on public.profiles;
create policy school_fence on public.profiles as restrictive for select
  using (id = auth.uid() or school_id = (select public.my_school_id()));

do $$
declare t text;
begin
  foreach t in array array['teachers','parents','classes','students','student_parents','student_attendance','teacher_attendance','teacher_leaves','absence_reasons']
  loop
    execute format('drop policy if exists school_fence on public.%I', t);
    execute format('create policy school_fence on public.%I as restrictive for all using (school_id = (select public.my_school_id())) with check (school_id = (select public.my_school_id()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 8. READ FUNCTIONS  (they bypass table security, so each one filters by school)
-- ---------------------------------------------------------------------
create or replace function public._teacher_days_raw(p_teacher_id uuid, p_from date, p_to date)
returns table (att_date date, status text, check_in time, remarks text, source text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare wd int[];
begin
  select s.working_days into wd from schools s join teachers t on t.school_id = s.id where t.id = p_teacher_id;
  wd := coalesce(wd, '{1,2,3,4,5,6}');
  return query
  select d.d, coalesce(a.status, 'leave'), a.check_in, coalesce(a.remarks, l.reason),
         case when a.id is not null then 'record' else 'leave_notice' end
  from (select g::date as d from generate_series(p_from, p_to, interval '1 day') g) d
  left join teacher_attendance a on a.teacher_id = p_teacher_id and a.att_date = d.d
  left join lateral (select tl.reason from teacher_leaves tl
                     where tl.teacher_id = p_teacher_id and d.d between tl.from_date and tl.to_date limit 1) l on true
  where a.id is not null or (l.reason is not null and extract(isodow from d.d)::int = any (wd))
  order by d.d;
end $$;

create or replace function public.teacher_days(p_teacher_id uuid, p_from date, p_to date)
returns table (att_date date, status text, check_in time, remarks text, source text)
language plpgsql stable security definer set search_path = public as $$
begin
  -- coalesce: "x = NULL" is NULL, and NULL must count as "no"
  if not ( coalesce(p_teacher_id = public.my_teacher_id(), false)
        or (public.is_admin() and exists (select 1 from teachers t where t.id = p_teacher_id and t.school_id = public.my_school_id())) )
  then raise exception 'Not allowed'; end if;
  return query select * from public._teacher_days_raw(p_teacher_id, p_from, p_to);
end $$;

create or replace function public.teacher_month_report(p_month date)
returns table (teacher_id uuid, full_name text, present int, late int, absent int, on_leave int, percentage numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  m_start date := date_trunc('month', p_month)::date;
  m_end   date := least((date_trunc('month', p_month) + interval '1 month - 1 day')::date, public.school_today());
begin
  if not (public.is_admin() or public.my_teacher_id() is not null) then raise exception 'Not allowed'; end if;
  return query
  select t.id, t.full_name,
    coalesce(x.p,0), coalesce(x.l,0), coalesce(x.ab,0), coalesce(x.lv,0),
    case when coalesce(x.p,0)+coalesce(x.l,0)+coalesce(x.ab,0) > 0
         then round(100.0 * (x.p + x.l) / (x.p + x.l + x.ab), 1) end
  from teachers t
  left join lateral (
    select (count(*) filter (where d.status = 'present'))::int p,
           (count(*) filter (where d.status = 'late'))::int    l,
           (count(*) filter (where d.status = 'absent'))::int  ab,
           (count(*) filter (where d.status = 'leave'))::int   lv
    from public._teacher_days_raw(t.id, m_start, m_end) d) x on true
  where t.school_id = public.my_school_id()
    and (public.is_admin() or t.id = public.my_teacher_id())
  order by t.full_name;
end $$;

create or replace function public.my_classes()
returns table (id uuid, name text, student_count int)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, (select count(*)::int from students s where s.class_id = c.id)
  from classes c
  where c.school_id = public.my_school_id() and (public.is_admin() or public.teacher_has_class(c.id))
  order by c.name
$$;

create or replace function public.class_today(p_date date)
returns table (class_id uuid, class_name text, incharge text, total_students int, marked int,
               present int, late int, absent int, reasons_missing int)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, te.full_name,
    (select count(*)::int from students s where s.class_id = c.id),
    count(a.id)::int,
    (count(*) filter (where a.status = 'present'))::int,
    (count(*) filter (where a.status = 'late'))::int,
    (count(*) filter (where a.status = 'absent'))::int,
    (count(*) filter (where a.status = 'absent' and not exists (
        select 1 from absence_reasons r where r.student_id = a.student_id and r.absence_date = a.att_date)))::int
  from classes c
  left join teachers te on te.id = c.incharge_teacher_id
  left join student_attendance a on a.class_id = c.id and a.att_date = p_date
  where c.school_id = public.my_school_id() and (public.is_admin() or public.teacher_has_class(c.id))
  group by c.id, c.name, te.full_name
  order by c.name
$$;

create or replace function public.class_overview(p_month date)
returns table (class_id uuid, class_name text, incharge text, students int, days_marked int,
               present int, late int, absent int, percentage numeric)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, te.full_name,
    (select count(*)::int from students s where s.class_id = c.id),
    coalesce(x.days, 0), coalesce(x.p, 0), coalesce(x.l, 0), coalesce(x.ab, 0),
    case when coalesce(x.p,0) + coalesce(x.l,0) + coalesce(x.ab,0) > 0
         then round(100.0 * (x.p + x.l) / (x.p + x.l + x.ab), 1) end
  from classes c
  left join teachers te on te.id = c.incharge_teacher_id
  left join lateral (
    select count(distinct a.att_date)::int days,
           (count(*) filter (where a.status = 'present'))::int p,
           (count(*) filter (where a.status = 'late'))::int l,
           (count(*) filter (where a.status = 'absent'))::int ab
    from student_attendance a
    where a.class_id = c.id
      and a.att_date >= date_trunc('month', p_month)::date
      and a.att_date <  (date_trunc('month', p_month) + interval '1 month')::date) x on true
  where c.school_id = public.my_school_id() and (public.is_admin() or public.teacher_has_class(c.id))
  order by c.name
$$;

create or replace function public.class_month_report(p_class_id uuid, p_month date)
returns table (student_id uuid, full_name text, roll_no text, present int, late int, absent int, total int, percentage numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  m_start date := date_trunc('month', p_month)::date;
  m_end   date := (date_trunc('month', p_month) + interval '1 month')::date;
begin
  if not ( public.teacher_has_class(p_class_id)
        or (public.is_admin() and exists (select 1 from classes c where c.id = p_class_id and c.school_id = public.my_school_id())) )
  then raise exception 'You are not allowed to see this class'; end if;
  return query
  with st as (
    select s.id, s.full_name, s.roll_no from students s where s.class_id = p_class_id
    union
    select s.id, s.full_name, s.roll_no from students s
      join student_attendance a on a.student_id = s.id
      where a.class_id = p_class_id and a.att_date >= m_start and a.att_date < m_end
  ), agg as (
    select a.student_id sid,
      (count(*) filter (where a.status = 'present'))::int p,
      (count(*) filter (where a.status = 'late'))::int l,
      (count(*) filter (where a.status = 'absent'))::int ab
    from student_attendance a
    where a.class_id = p_class_id and a.att_date >= m_start and a.att_date < m_end
    group by a.student_id
  )
  select st.id, st.full_name, st.roll_no,
    coalesce(agg.p,0), coalesce(agg.l,0), coalesce(agg.ab,0),
    coalesce(agg.p + agg.l + agg.ab, 0),
    case when coalesce(agg.p + agg.l + agg.ab, 0) > 0 then round(100.0 * (agg.p + agg.l) / (agg.p + agg.l + agg.ab), 1) end
  from st left join agg on agg.sid = st.id
  order by nullif(regexp_replace(coalesce(st.roll_no,''), '\D', '', 'g'), '')::bigint nulls last, st.roll_no, st.full_name;
end $$;

create or replace function public.low_attendance_students(p_month date)
returns table (student_id uuid, full_name text, class_id uuid, class_name text, total int, percentage numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare lim numeric;
begin
  select s.low_attendance_threshold into lim from schools s where s.id = public.my_school_id();
  return query
  with agg as (
    select a.student_id sid, a.class_id cid,
      (count(*) filter (where a.status in ('present','late')))::int ok, count(*)::int t
    from student_attendance a
    where a.school_id = public.my_school_id()
      and a.att_date >= date_trunc('month', p_month)::date
      and a.att_date <  (date_trunc('month', p_month) + interval '1 month')::date
      and (public.is_admin() or public.teacher_has_class(a.class_id))
    group by a.student_id, a.class_id)
  select s.id, s.full_name, c.id, c.name, agg.t, round(100.0 * agg.ok / agg.t, 1) pct
  from agg join students s on s.id = agg.sid join classes c on c.id = agg.cid
  where 100.0 * agg.ok / agg.t < lim
  order by pct, s.full_name;
end $$;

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
       and not exists (select 1 from student_attendance a2 where a2.student_id = r2.student_id
                       and a2.att_date = r2.absence_date and a2.status = 'absent')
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

create or replace function public.admin_dashboard(p_date date)
returns json
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public.my_school_id(); wd int[]; is_wd boolean; tp int; ta int; tl int; tu int;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  select working_days into wd from schools where id = sid;
  is_wd := extract(isodow from p_date)::int = any (wd);
  select (count(*) filter (where st in ('present','late')))::int, (count(*) filter (where st = 'absent'))::int,
         (count(*) filter (where st = 'leave'))::int, (count(*) filter (where st is null))::int
    into tp, ta, tl, tu
  from (select (select d.status from public._teacher_days_raw(te.id, p_date, p_date) d limit 1) st
        from teachers te where te.school_id = sid) q;
  if not is_wd then tu := 0; end if;
  return json_build_object(
    'working_day',      is_wd,
    'students',         (select count(*) from students where school_id = sid),
    'teachers',         (select count(*) from teachers where school_id = sid),
    'parents',          (select count(*) from parents  where school_id = sid),
    'classes',          (select count(*) from classes  where school_id = sid),
    'pending_users',    (select count(*) from profiles where role = 'pending' and school_id = sid),
    'students_marked',  (select count(*) from student_attendance where school_id = sid and att_date = p_date),
    'students_present', (select count(*) from student_attendance where school_id = sid and att_date = p_date and status in ('present','late')),
    'students_absent',  (select count(*) from student_attendance where school_id = sid and att_date = p_date and status = 'absent'),
    'absent_no_reason', (select count(*) from student_attendance a where a.school_id = sid and a.att_date = p_date and a.status = 'absent'
                          and not exists (select 1 from absence_reasons r where r.student_id = a.student_id and r.absence_date = a.att_date)),
    'classes_pending',  (select count(*) from classes c
                          where c.school_id = sid
                            and exists (select 1 from students s where s.class_id = c.id)
                            and not exists (select 1 from student_attendance a where a.class_id = c.id and a.att_date = p_date)),
    'teachers_present', tp, 'teachers_absent', ta, 'teachers_on_leave', tl, 'teachers_unmarked', tu
  );
end $$;

-- ---------------------------------------------------------------------
-- 9. PERMISSIONS FOR THE WEB APP
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;
revoke execute on function public.recompute_role(uuid)                    from authenticated;
revoke execute on function public.handle_new_user()                       from authenticated;
revoke execute on function public._teacher_days_raw(uuid, date, date)     from authenticated;
revoke execute on function public.check_same_school()                     from authenticated;
revoke execute on function public.schools_check()                         from authenticated;

-- Done!  Open the website: anybody can now register a school.
