-- =====================================================================
--  SCHOOL ATTENDANCE SYSTEM  -  DATABASE SETUP
--  Paste this WHOLE file into Supabase -> SQL Editor -> Run.
--  Run it ONCE, then run 3-multi-school-upgrade.sql right after it.
--  (Do not run it again after the upgrade - it stops itself if you do.)
--
--  (If you installed the OLD "School MSS" version before, run
--   0-reset-OLD-VERSION.sql FIRST, then this file.)
-- =====================================================================
--
--  ROLES
--  -----
--  admin    sees everything. Adds classes / teachers / students / parents,
--           gives class-incharge access, edits or deletes any attendance.
--  teacher  marks own attendance, applies for leave, marks attendance of the
--           class he/she is incharge of, sees that class's history only.
--  parent   sees ONLY own children's attendance + fills the absence reason form.
--
--  How people get a login
--  ----------------------
--  * The FIRST person who registers becomes the Administrator.
--  * The admin adds a teacher / parent WITH an email address.
--  * When that person registers with the same email, the system gives them
--    the Teacher / Parent role automatically.
--  * Anybody else who registers stays "pending" and sees nothing.
--  * Every permission below is enforced inside the database (Row Level
--    Security), not only by hiding buttons.
-- =====================================================================

-- ---- SAFETY: do not run this on a database that was already upgraded ----
do $$ begin
  if to_regclass('public.schools') is not null then
    raise exception 'This database already uses the MULTI-SCHOOL version. Running this file again would undo it. Nothing was changed.';
  end if;
end $$;

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- TABLES
-- ---------------------------------------------------------------------

create table if not exists public.settings (
  id                       int primary key default 1 check (id = 1),
  school_name              text    not null default 'My School',
  timezone                 text    not null default 'Asia/Karachi',
  working_days             int[]   not null default '{1,2,3,4,5,6}',   -- 1 = Monday ... 7 = Sunday
  staff_start_time         time    not null default '08:00',
  late_grace_minutes       int     not null default 15,
  low_attendance_threshold numeric not null default 75,
  updated_at               timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null unique,
  full_name   text,
  role        text not null default 'pending' check (role in ('admin','teacher','parent','pending')),
  created_at  timestamptz not null default now()
);

create table if not exists public.teachers (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid unique references public.profiles(id) on delete set null,
  full_name   text not null,
  email       text not null unique,
  phone       text,
  created_at  timestamptz not null default now()
);

create table if not exists public.parents (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid unique references public.profiles(id) on delete set null,
  full_name   text not null,
  email       text not null unique,
  phone       text,
  created_at  timestamptz not null default now()
);

create table if not exists public.classes (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null unique,                      -- e.g. "Grade 5 - A"
  incharge_teacher_id uuid references public.teachers(id) on delete set null,
  created_at          timestamptz not null default now()
);

create table if not exists public.students (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null,
  roll_no     text,
  class_id    uuid references public.classes(id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index if not exists uq_students_class_roll on public.students(class_id, roll_no)
  where class_id is not null and roll_no is not null;

-- which parent can see which child (one parent may have many children)
create table if not exists public.student_parents (
  student_id uuid not null references public.students(id) on delete cascade,
  parent_id  uuid not null references public.parents(id)  on delete cascade,
  primary key (student_id, parent_id)
);

create table if not exists public.student_attendance (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id   uuid not null references public.classes(id)  on delete restrict,
  att_date   date not null,
  status     text not null check (status in ('present','absent','late')),
  marked_by  uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (student_id, att_date)
);

create table if not exists public.teacher_attendance (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  att_date   date not null,
  status     text not null check (status in ('present','late','absent','leave')),
  check_in   time,
  remarks    text,
  marked_by  uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, att_date)
);

-- a teacher tells the school in advance that he/she will not attend
create table if not exists public.teacher_leaves (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  from_date  date not null,
  to_date    date not null,
  reason     text not null check (length(btrim(reason)) > 0),
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);

-- the form a parent fills when the child is (or will be) absent
create table if not exists public.absence_reasons (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.students(id) on delete cascade,
  absence_date date not null,
  reason       text not null check (length(btrim(reason)) > 0),
  submitted_by uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (student_id, absence_date)
);

create index if not exists idx_students_class    on public.students(class_id);
create index if not exists idx_st_att_class_date on public.student_attendance(class_id, att_date);
create index if not exists idx_st_att_student    on public.student_attendance(student_id, att_date);
create index if not exists idx_t_att_date        on public.teacher_attendance(att_date);
create index if not exists idx_leaves_teacher    on public.teacher_leaves(teacher_id, from_date, to_date);
create index if not exists idx_sp_parent         on public.student_parents(parent_id);

-- ---------------------------------------------------------------------
-- HELPER FUNCTIONS (who is the current user? what may they see?)
-- ---------------------------------------------------------------------

-- "today" in the SCHOOL's time zone (not the server's)
create or replace function public.school_now() returns timestamp
language sql stable security definer set search_path = public as $$
  select now() at time zone coalesce((select timezone from settings where id = 1), 'Asia/Karachi')
$$;

create or replace function public.school_today() returns date
language sql stable security definer set search_path = public as $$
  select public.school_now()::date
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.my_teacher_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from teachers where profile_id = auth.uid() limit 1
$$;

create or replace function public.my_parent_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from parents where profile_id = auth.uid() limit 1
$$;

-- is the logged-in teacher the incharge of this class?
create or replace function public.teacher_has_class(p_class_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_class_id is not null and public.my_teacher_id() is not null and exists (
    select 1 from classes c where c.id = p_class_id and c.incharge_teacher_id = public.my_teacher_id())
$$;

create or replace function public.parent_has_student(p_student_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_parent_id() is not null and exists (
    select 1 from student_parents sp where sp.student_id = p_student_id and sp.parent_id = public.my_parent_id())
$$;

create or replace function public.parent_has_class(p_class_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_class_id is not null and public.my_parent_id() is not null and exists (
    select 1 from students s join student_parents sp on sp.student_id = s.id
    where s.class_id = p_class_id and sp.parent_id = public.my_parent_id())
$$;

create or replace function public.teacher_sees_student(p_student_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from students s where s.id = p_student_id and public.teacher_has_class(s.class_id))
$$;

create or replace function public.can_see_student(p_student_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.parent_has_student(p_student_id) or public.teacher_sees_student(p_student_id)
$$;

-- ---------------------------------------------------------------------
-- AUTOMATIC ROLE LINKING
-- ---------------------------------------------------------------------

-- Works out the correct role for one account (admins stay admin).
create or replace function public.recompute_role(p_profile_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cur text; nxt text;
begin
  if p_profile_id is null then return; end if;
  select role into cur from profiles where id = p_profile_id;
  if cur is null or cur = 'admin' then return; end if;
  if exists (select 1 from teachers where profile_id = p_profile_id) then nxt := 'teacher';
  elsif exists (select 1 from parents where profile_id = p_profile_id) then nxt := 'parent';
  else nxt := 'pending';
  end if;
  if nxt <> cur then update profiles set role = nxt where id = p_profile_id; end if;
end $$;

-- Teachers / parents: tidy the email and link to the account that uses it.
create or replace function public.link_person_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.email := lower(trim(new.email));
  new.profile_id := (select id from profiles where email = new.email);
  return new;
end $$;

create or replace function public.link_person_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') then perform public.recompute_role(old.profile_id); end if;
  if tg_op in ('INSERT','UPDATE') then perform public.recompute_role(new.profile_id); end if;
  return null;
end $$;

drop trigger if exists teachers_link_before on public.teachers;
create trigger teachers_link_before before insert or update on public.teachers
  for each row execute function public.link_person_before();
drop trigger if exists teachers_link_after on public.teachers;
create trigger teachers_link_after after insert or update or delete on public.teachers
  for each row execute function public.link_person_after();

drop trigger if exists parents_link_before on public.parents;
create trigger parents_link_before before insert or update on public.parents
  for each row execute function public.link_person_before();
drop trigger if exists parents_link_after on public.parents;
create trigger parents_link_after after insert or update or delete on public.parents
  for each row execute function public.link_person_after();

-- Runs when somebody registers (signs up).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare e text := lower(trim(new.email));
begin
  perform pg_advisory_xact_lock(424242);
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id, e,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(e, '@', 1)),
    case when exists (select 1 from public.profiles where role = 'admin') then 'pending' else 'admin' end
  );
  update public.teachers set profile_id = new.id where email = e;
  update public.parents  set profile_id = new.id where email = e;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Admin tool: make someone admin, or return them to their automatic role.
create or replace function public.set_user_role(p_user_id uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an administrator can change roles'; end if;
  if p_role not in ('admin','auto') then raise exception 'Role must be admin or auto'; end if;
  if p_role = 'admin' then
    update profiles set role = 'admin' where id = p_user_id;
  else
    if (select count(*) from profiles where role = 'admin' and id <> p_user_id) = 0 then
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
declare pid uuid; e text := lower(trim(p_email));
begin
  if not public.is_admin() then raise exception 'Only an administrator can do this'; end if;
  if e is null or e = '' then raise exception 'Parent email is required'; end if;
  select id into pid from parents where email = e;
  if pid is null then
    if p_name is null or btrim(p_name) = '' then raise exception 'Parent name is required for a new parent'; end if;
    insert into parents (full_name, email, phone) values (btrim(p_name), e, nullif(btrim(coalesce(p_phone,'')), '')) returning id into pid;
  end if;
  insert into student_parents (student_id, parent_id) values (p_student_id, pid) on conflict do nothing;
  return pid;
end $$;

-- ---------------------------------------------------------------------
-- DATA RULES (triggers)
-- ---------------------------------------------------------------------

create or replace function public.settings_check() returns trigger
language plpgsql set search_path = public as $$
begin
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
drop trigger if exists settings_check on public.settings;
create trigger settings_check before update on public.settings
  for each row execute function public.settings_check();

-- Student attendance: class comes from the student; no future dates;
-- a teacher can only mark TODAY.   (Admin may use any past date.)
create or replace function public.student_att_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select s.class_id into new.class_id from students s where s.id = new.student_id;
    if new.class_id is null then raise exception 'This student is not in a class yet.'; end if;
    new.created_at := now();
  end if;
  if new.att_date > public.school_today() then raise exception 'You cannot mark attendance for a future date.'; end if;
  if auth.uid() is not null and not public.is_admin() and new.att_date <> public.school_today() then
    raise exception 'Teachers can only mark attendance for today. Please ask the administrator to correct older days.';
  end if;
  new.marked_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists st_att_before on public.student_attendance;
create trigger st_att_before before insert or update on public.student_attendance
  for each row execute function public.student_att_before();

-- Teacher attendance: no future dates. A teacher marking HIMSELF gets the real
-- server time; "late" is decided automatically (start time + grace minutes).
create or replace function public.teacher_att_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare s settings%rowtype; t time;
begin
  if new.att_date > public.school_today() then raise exception 'You cannot mark attendance for a future date.'; end if;
  if auth.uid() is not null and not public.is_admin() then
    if new.att_date <> public.school_today() then raise exception 'You can only mark your own attendance for today.'; end if;
    select * into s from settings where id = 1;
    t := public.school_now()::time;
    new.check_in := date_trunc('minute', t)::time;
    new.status   := case when t > s.staff_start_time + make_interval(mins => s.late_grace_minutes) then 'late' else 'present' end;
    new.remarks  := null;
  end if;
  new.marked_by := auth.uid();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists t_att_before on public.teacher_attendance;
create trigger t_att_before before insert or update on public.teacher_attendance
  for each row execute function public.teacher_att_before();

-- Leave notice: must start today or later (past days are handled by the admin) and may not overlap.
create or replace function public.leave_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.reason := btrim(new.reason);
  if auth.uid() is not null and not public.is_admin() and new.from_date < public.school_today() then
    raise exception 'Leave must start today or a later date.';
  end if;
  if exists (select 1 from teacher_leaves l where l.teacher_id = new.teacher_id
             and l.id is distinct from new.id and l.from_date <= new.to_date and new.from_date <= l.to_date) then
    raise exception 'A leave notice already covers some of these dates.';
  end if;
  return new;
end $$;
drop trigger if exists leave_before on public.teacher_leaves;
create trigger leave_before before insert or update on public.teacher_leaves
  for each row execute function public.leave_before();

-- Absence reason: for today / a future date (advance notice) or for a day the child was marked absent.
create or replace function public.reason_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.reason := btrim(new.reason);
  if tg_op = 'UPDATE' then new.student_id := old.student_id; new.absence_date := old.absence_date; end if;
  if auth.uid() is not null and not public.is_admin() then
    if new.absence_date < public.school_today() and not exists (
         select 1 from student_attendance a where a.student_id = new.student_id
           and a.att_date = new.absence_date and a.status = 'absent') then
      raise exception 'A reason can only be added for a day your child was marked absent, or for today / a future date.';
    end if;
    new.submitted_by := auth.uid();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists reason_before on public.absence_reasons;
create trigger reason_before before insert or update on public.absence_reasons
  for each row execute function public.reason_before();

-- ---------------------------------------------------------------------
-- SECURITY (ROW LEVEL SECURITY)
-- ---------------------------------------------------------------------

alter table public.settings           enable row level security;
alter table public.profiles           enable row level security;
alter table public.teachers           enable row level security;
alter table public.parents            enable row level security;
alter table public.classes            enable row level security;
alter table public.students           enable row level security;
alter table public.student_parents    enable row level security;
alter table public.student_attendance enable row level security;
alter table public.teacher_attendance enable row level security;
alter table public.teacher_leaves     enable row level security;
alter table public.absence_reasons    enable row level security;

-- settings: everyone can read the school name, only admin can change
drop policy if exists settings_read  on public.settings;
drop policy if exists settings_write on public.settings;
create policy settings_read  on public.settings for select using (true);
create policy settings_write on public.settings for update using (public.is_admin()) with check (public.is_admin());

-- profiles: see yourself; admin sees everybody. Roles change only through functions.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (id = auth.uid() or public.is_admin());

-- teachers / parents: admin manages; each sees only their own record
drop policy if exists teachers_read  on public.teachers;
drop policy if exists teachers_admin on public.teachers;
create policy teachers_read  on public.teachers for select using (public.is_admin() or profile_id = auth.uid());
create policy teachers_admin on public.teachers for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists parents_read  on public.parents;
drop policy if exists parents_admin on public.parents;
create policy parents_read  on public.parents for select using (public.is_admin() or profile_id = auth.uid());
create policy parents_admin on public.parents for all using (public.is_admin()) with check (public.is_admin());

-- classes: admin all; a teacher sees ONLY the class(es) he/she is incharge of; a parent sees the class of own child
drop policy if exists classes_read  on public.classes;
drop policy if exists classes_admin on public.classes;
create policy classes_read  on public.classes for select using (
  public.is_admin() or public.teacher_has_class(id) or public.parent_has_class(id));
create policy classes_admin on public.classes for all using (public.is_admin()) with check (public.is_admin());

-- students: admin all; teacher = own class only; parent = own children only
drop policy if exists students_read  on public.students;
drop policy if exists students_admin on public.students;
create policy students_read  on public.students for select using (
  public.is_admin() or public.teacher_has_class(class_id) or public.parent_has_student(id));
create policy students_admin on public.students for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists sp_read  on public.student_parents;
drop policy if exists sp_admin on public.student_parents;
create policy sp_read  on public.student_parents for select using (public.is_admin() or parent_id = public.my_parent_id());
create policy sp_admin on public.student_parents for all using (public.is_admin()) with check (public.is_admin());

-- student attendance:
--   read   : admin / the class incharge / the child's parent
--   insert : admin, or the class incharge for TODAY   (a teacher cannot edit later)
--   update, delete : ADMIN ONLY
drop policy if exists st_att_read   on public.student_attendance;
drop policy if exists st_att_insert on public.student_attendance;
drop policy if exists st_att_admin  on public.student_attendance;
create policy st_att_read on public.student_attendance for select using (
  public.is_admin() or public.teacher_has_class(class_id) or public.parent_has_student(student_id));
create policy st_att_insert on public.student_attendance for insert with check (
  public.teacher_has_class(class_id) and att_date = public.school_today());
create policy st_att_admin on public.student_attendance for all using (public.is_admin()) with check (public.is_admin());

-- teacher attendance: read own (admin all); a teacher can add own record for TODAY only; edit / delete = ADMIN ONLY
drop policy if exists t_att_read   on public.teacher_attendance;
drop policy if exists t_att_insert on public.teacher_attendance;
drop policy if exists t_att_admin  on public.teacher_attendance;
create policy t_att_read   on public.teacher_attendance for select using (public.is_admin() or teacher_id = public.my_teacher_id());
create policy t_att_insert on public.teacher_attendance for insert with check (
  teacher_id = public.my_teacher_id() and att_date = public.school_today());
create policy t_att_admin  on public.teacher_attendance for all using (public.is_admin()) with check (public.is_admin());

-- leave notices: a teacher adds own and may cancel one that has not started yet
drop policy if exists leave_read   on public.teacher_leaves;
drop policy if exists leave_insert on public.teacher_leaves;
drop policy if exists leave_delete on public.teacher_leaves;
drop policy if exists leave_admin  on public.teacher_leaves;
create policy leave_read   on public.teacher_leaves for select using (public.is_admin() or teacher_id = public.my_teacher_id());
create policy leave_insert on public.teacher_leaves for insert with check (teacher_id = public.my_teacher_id());
create policy leave_delete on public.teacher_leaves for delete using (
  teacher_id = public.my_teacher_id() and from_date > public.school_today());
create policy leave_admin  on public.teacher_leaves for all using (public.is_admin()) with check (public.is_admin());

-- absence reasons: parent writes for own child; admin + class incharge can read
drop policy if exists reason_read   on public.absence_reasons;
drop policy if exists reason_insert on public.absence_reasons;
drop policy if exists reason_update on public.absence_reasons;
drop policy if exists reason_admin  on public.absence_reasons;
create policy reason_read on public.absence_reasons for select using (
  public.is_admin() or public.parent_has_student(student_id) or public.teacher_sees_student(student_id));
create policy reason_insert on public.absence_reasons for insert with check (public.parent_has_student(student_id));
create policy reason_update on public.absence_reasons for update
  using (public.parent_has_student(student_id)) with check (public.parent_has_student(student_id));
create policy reason_admin  on public.absence_reasons for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- READ FUNCTIONS USED BY THE APP (dashboards, progress reports)
-- Every function checks who is asking.
-- ---------------------------------------------------------------------

-- Teacher day-by-day status (attendance records + leave notices). INTERNAL.
create or replace function public._teacher_days_raw(p_teacher_id uuid, p_from date, p_to date)
returns table (att_date date, status text, check_in time, remarks text, source text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare wd int[];
begin
  select s.working_days into wd from settings s where s.id = 1;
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

-- One teacher, a date range  (admin: anyone, teacher: self)
create or replace function public.teacher_days(p_teacher_id uuid, p_from date, p_to date)
returns table (att_date date, status text, check_in time, remarks text, source text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_admin() or p_teacher_id = public.my_teacher_id()) then raise exception 'Not allowed'; end if;
  return query select * from public._teacher_days_raw(p_teacher_id, p_from, p_to);
end $$;

-- Teacher progress for a month. Leave days are not counted against the teacher.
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
  where public.is_admin() or t.id = public.my_teacher_id()
  order by t.full_name;
end $$;

-- Classes the logged-in teacher is incharge of (admin: all)
create or replace function public.my_classes()
returns table (id uuid, name text, student_count int)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, (select count(*)::int from students s where s.class_id = c.id)
  from classes c where public.is_admin() or public.teacher_has_class(c.id) order by c.name
$$;

-- Today's attendance state of every class (admin: all, teacher: own)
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
  where public.is_admin() or public.teacher_has_class(c.id)
  group by c.id, c.name, te.full_name
  order by c.name
$$;

-- Progress of every class for a month (admin: all, teacher: own)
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
  where public.is_admin() or public.teacher_has_class(c.id)
  order by c.name
$$;

-- One class: every student's month  (admin, or the class incharge)
create or replace function public.class_month_report(p_class_id uuid, p_month date)
returns table (student_id uuid, full_name text, roll_no text, present int, late int, absent int, total int, percentage numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  m_start date := date_trunc('month', p_month)::date;
  m_end   date := (date_trunc('month', p_month) + interval '1 month')::date;
begin
  if not (public.is_admin() or public.teacher_has_class(p_class_id)) then
    raise exception 'You are not allowed to see this class';
  end if;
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

-- One student, month by month for a year  (admin / class incharge / the child's parent)
create or replace function public.student_year_report(p_student_id uuid, p_year int)
returns table (month date, present int, late int, absent int, total int, percentage numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.can_see_student(p_student_id) then raise exception 'You are not allowed to see this student'; end if;
  return query
  with months as (select generate_series(make_date(p_year,1,1), make_date(p_year,12,1), interval '1 month')::date m),
  agg as (
    select date_trunc('month', a.att_date)::date m,
      (count(*) filter (where a.status = 'present'))::int p,
      (count(*) filter (where a.status = 'late'))::int l,
      (count(*) filter (where a.status = 'absent'))::int ab
    from student_attendance a
    where a.student_id = p_student_id and extract(year from a.att_date) = p_year
    group by 1)
  select months.m, coalesce(agg.p,0), coalesce(agg.l,0), coalesce(agg.ab,0),
    coalesce(agg.p + agg.l + agg.ab, 0),
    case when coalesce(agg.p + agg.l + agg.ab, 0) > 0 then round(100.0 * (agg.p + agg.l) / (agg.p + agg.l + agg.ab), 1) end
  from months left join agg on agg.m = months.m
  order by months.m;
end $$;

-- Students under the warning level this month (admin: all, teacher: own class)
create or replace function public.low_attendance_students(p_month date)
returns table (student_id uuid, full_name text, class_id uuid, class_name text, total int, percentage numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare lim numeric;
begin
  select s.low_attendance_threshold into lim from settings s where s.id = 1;
  return query
  with agg as (
    select a.student_id sid, a.class_id cid,
      (count(*) filter (where a.status in ('present','late')))::int ok, count(*)::int t
    from student_attendance a
    where a.att_date >= date_trunc('month', p_month)::date
      and a.att_date <  (date_trunc('month', p_month) + interval '1 month')::date
      and (public.is_admin() or public.teacher_has_class(a.class_id))
    group by a.student_id, a.class_id)
  select s.id, s.full_name, c.id, c.name, agg.t, round(100.0 * agg.ok / agg.t, 1) pct
  from agg join students s on s.id = agg.sid join classes c on c.id = agg.cid
  where 100.0 * agg.ok / agg.t < lim
  order by pct, s.full_name;
end $$;

-- Absent days + the parents' reasons (admin: all, teacher: own class, parent: own children).
-- Also lists reasons sent in advance (kind = 'notice').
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
      from student_attendance a where a.status = 'absent' and a.att_date between p_from and p_to
    union all
    select r2.student_id, r2.absence_date, false
      from absence_reasons r2 where r2.absence_date between p_from and p_to
       and not exists (select 1 from student_attendance a2 where a2.student_id = r2.student_id
                       and a2.att_date = r2.absence_date and a2.status = 'absent')
  ) x
  join students s on s.id = x.sid
  left join classes c on c.id = s.class_id
  left join absence_reasons r on r.student_id = x.sid and r.absence_date = x.d
  where public.can_see_student(s.id)
    and (p_class_id is null or s.class_id = p_class_id)
    and (p_student_id is null or s.id = p_student_id)
  order by x.d desc, s.full_name;
end $$;

-- Parent home screen: each child with this month's numbers
create or replace function public.my_children_summary()
returns table (student_id uuid, full_name text, roll_no text, class_name text, today_status text,
               present int, late int, absent int, percentage numeric, reasons_missing int)
language sql stable security definer set search_path = public as $$
  select s.id, s.full_name, s.roll_no, c.name,
    (select a.status from student_attendance a where a.student_id = s.id and a.att_date = public.school_today()),
    coalesce(m.p, 0), coalesce(m.l, 0), coalesce(m.ab, 0),
    case when coalesce(m.p,0) + coalesce(m.l,0) + coalesce(m.ab,0) > 0
         then round(100.0 * (m.p + m.l) / (m.p + m.l + m.ab), 1) end,
    (select count(*)::int from student_attendance a
       where a.student_id = s.id and a.status = 'absent' and a.att_date >= public.school_today() - 90
         and not exists (select 1 from absence_reasons r where r.student_id = a.student_id and r.absence_date = a.att_date))
  from students s
  join student_parents sp on sp.student_id = s.id and sp.parent_id = public.my_parent_id()
  left join classes c on c.id = s.class_id
  left join lateral (
    select (count(*) filter (where a.status = 'present'))::int p,
           (count(*) filter (where a.status = 'late'))::int l,
           (count(*) filter (where a.status = 'absent'))::int ab
    from student_attendance a
    where a.student_id = s.id
      and a.att_date >= date_trunc('month', public.school_today())::date
      and a.att_date <  (date_trunc('month', public.school_today()) + interval '1 month')::date) m on true
  order by s.full_name
$$;

-- Administrator dashboard numbers for one date
create or replace function public.admin_dashboard(p_date date)
returns json
language plpgsql stable security definer set search_path = public as $$
declare wd int[]; is_wd boolean; tp int; ta int; tl int; tu int;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  select working_days into wd from settings where id = 1;
  is_wd := extract(isodow from p_date)::int = any (wd);
  select (count(*) filter (where st in ('present','late')))::int, (count(*) filter (where st = 'absent'))::int,
         (count(*) filter (where st = 'leave'))::int, (count(*) filter (where st is null))::int
    into tp, ta, tl, tu
  from (select (select d.status from public._teacher_days_raw(te.id, p_date, p_date) d limit 1) st from teachers te) q;
  if not is_wd then tu := 0; end if;
  return json_build_object(
    'working_day',      is_wd,
    'students',         (select count(*) from students),
    'teachers',         (select count(*) from teachers),
    'parents',          (select count(*) from parents),
    'classes',          (select count(*) from classes),
    'pending_users',    (select count(*) from profiles where role = 'pending'),
    'students_marked',  (select count(*) from student_attendance where att_date = p_date),
    'students_present', (select count(*) from student_attendance where att_date = p_date and status in ('present','late')),
    'students_absent',  (select count(*) from student_attendance where att_date = p_date and status = 'absent'),
    'absent_no_reason', (select count(*) from student_attendance a where a.att_date = p_date and a.status = 'absent'
                          and not exists (select 1 from absence_reasons r where r.student_id = a.student_id and r.absence_date = a.att_date)),
    'classes_pending',  (select count(*) from classes c
                          where exists (select 1 from students s where s.class_id = c.id)
                            and not exists (select 1 from student_attendance a where a.class_id = c.id and a.att_date = p_date)),
    'teachers_present', tp, 'teachers_absent', ta, 'teachers_on_leave', tl, 'teachers_unmarked', tu
  );
end $$;

-- ---------------------------------------------------------------------
-- PERMISSIONS FOR THE WEB APP
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.settings to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;
revoke execute on function public.recompute_role(uuid)                      from authenticated;
revoke execute on function public.handle_new_user()                         from authenticated;
revoke execute on function public._teacher_days_raw(uuid, date, date)       from authenticated;

-- ---------------------------------------------------------------------
-- If people already registered before this script was run, give them a profile.
-- (The oldest account becomes the Administrator when there is none yet.)
-- ---------------------------------------------------------------------
do $$
begin
  insert into public.profiles (id, email, full_name, role)
  select u.id, lower(trim(u.email)),
         coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)), 'pending'
  from auth.users u
  where not exists (select 1 from public.profiles p where p.id = u.id)
  on conflict do nothing;
  if not exists (select 1 from public.profiles where role = 'admin') then
    update public.profiles set role = 'admin'
    where id = (select u.id from auth.users u join public.profiles p on p.id = u.id order by u.created_at limit 1);
  end if;
  update public.teachers t set profile_id = p.id from public.profiles p where p.email = t.email and t.profile_id is null;
  update public.parents  t set profile_id = p.id from public.profiles p where p.email = t.email and t.profile_id is null;
end $$;

-- Done!  Now open the website and register: the first account becomes Administrator.
