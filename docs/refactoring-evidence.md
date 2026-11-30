# Refactoring and Code Review Evidence
## Teacher & Student Attendance Management System (Multi-School)

**Document type:** Quality and Refactoring (phase 10)  
**Version:** 1.0  
**Prepared by:** Shah Fahad (Project Leader)  
**Date:** 30 November 2026  
**Code covered:** `database/1-setup-database.sql` (original single-school version) and `database/3-multi-school-upgrade.sql` (multi-school version)  
**Tests:** `tests/mock_supabase_auth.sql` and `tests/multi_school_isolation_test.sql`

This document follows the required pattern for each item: **before → problem identified → change applied → tests rerun → after**. It covers two refactorings and two defects that our own testing found in the new code.

---

## 1. Summary

| ID | Type | Where | Problem in one line | Result |
|---|---|---|---|---|
| R-1 | Refactoring | Settings lookups in 5 database functions | A hard-coded `settings where id = 1` row allowed only one school. | One settings row per school, found through one helper function. |
| R-2 | Refactoring | Access rules on every table | Rules said "any administrator", which is wrong once there are many schools, and repeating a fix in 27 places is error-prone. | One shared "school fence" rule per table, plus one shared cross-school check. |
| BUG-001 | Defect found by testing | `teacher_days()` | `NULL` logic skipped a security check, so another school's administrator could read a teacher's records. | Fixed with `coalesce`; a regression test now guards it. |
| BUG-002 | Defect found by testing | `check_same_school()` trigger | The trigger read a column that does not exist on most tables, so adding a class failed. | Condition split into nested checks; a test guards it. |

Both defects were found by the team's own tests **before** the multi-school upgrade script was run on the real database. The script in the repository contains the fixes.

---

## 2. R-1: Hard-coded settings row

### Before
The original script reads school settings from a table that holds exactly one row, selected by the fixed number `1`:

```sql
-- database/1-setup-database.sql, line 167  (school_now)
select now() at time zone coalesce((select timezone from settings where id = 1), 'Asia/Karachi')

-- line 378  (teacher_att_before)
select * into s from settings where id = 1;

-- line 544  (_teacher_days_raw)
select s.working_days into wd from settings s where s.id = 1;

-- line 712  (low_attendance_students)
select s.low_attendance_threshold into lim from settings s where s.id = 1;

-- line 791  (admin_dashboard)
select working_days into wd from settings where id = 1;
```

### Problems identified
- **Hard-coded value:** the "magic number" `1` appears in five places.
- **Duplicated logic:** the same lookup is written out five times.
- **Design limit:** one global row means one school, one time zone and one set of working days for everybody.

### Change applied
The single-row `settings` table became a `schools` table with one row per school. Every lookup now asks "which school is this?" through one helper, `my_school_id()`, or through the record being processed:

```sql
-- database/3-multi-school-upgrade.sql
select now() at time zone coalesce((select timezone from schools where id = public.my_school_id()), 'Asia/Karachi')

select * into s from schools where id = new.school_id;

select s.working_days into wd from schools s join teachers t on t.school_id = s.id where t.id = p_teacher_id;
```

An existing installation keeps its data: the upgrade script copies the old settings into the first school and attaches all existing records to it.

### Tests rerun
- During development the upgrade was run on a copy of the demo database. Before and after: **30 students and 720 attendance records unchanged, 1 school, every user kept their role.**
- The automated suite (section 6) then checks the new behaviour: each school has its own settings and counts (checks 13 and 14).

### After
The time zone, working days, start time and warning threshold are separate for every school, and the lookup logic no longer contains a hard-coded value.

---

## 3. R-2: Repeated, too-weak access rules

### Before
Every table had hand-written rules of this form:

```sql
-- database/1-setup-database.sql, lines 461, 473, 480 (same pattern on every table)
create policy teachers_admin on public.teachers for all using (public.is_admin()) with check (public.is_admin());
create policy classes_admin  on public.classes  for all using (public.is_admin()) with check (public.is_admin());
create policy students_admin on public.students for all using (public.is_admin()) with check (public.is_admin());
```

### Problems identified
- **Wrong once there are many schools:** `is_admin()` means "an administrator of *any* school", so an administrator could manage every school's rows.
- **Duplication:** adding "and the same school" to every rule means editing about 27 policies by hand, and missing one silently creates a data leak.
- **Several separate cross-school checks** would be needed (a student's class, a class's teacher, a parent link, attendance rows, and so on).

### Change applied
The existing role rules were left alone. Two shared rules were added and applied to the tables in a loop:

```sql
-- one "school fence" per table, generated in a loop
do $$
declare t text;
begin
  foreach t in array array['teachers','parents','classes','students','student_parents',
                           'student_attendance','teacher_attendance','teacher_leaves','absence_reasons']
  loop
    execute format('create policy school_fence on public.%I as restrictive for all
      using (school_id = (select public.my_school_id()))
      with check (school_id = (select public.my_school_id()))', t);
  end loop;
end $$;
```

A *restrictive* policy is combined with the older rules using AND, so a row is allowed only if the old role rule **and** the school fence both allow it. One trigger function, `check_same_school()`, replaces the separate cross-school checks and is attached to seven tables in the same way.

### Tests rerun
Checks 8 to 14 and 15 to 22 in the automated suite: School B sees only its own rows, and cannot insert, update, delete or rename anything of School A. **All pass.**

### After
The isolation rule exists in one place. A new school-owned table only has to be added to the list, instead of copying many rules.

---

## 4. BUG-001: `NULL` logic skipped a security check

**Severity:** High (data from another school could be read). **Found by:** isolation tests, before release.

### Before
The first version of the check in `teacher_days()` was:

```sql
if not ( p_teacher_id = public.my_teacher_id()
      or (public.is_admin() and exists (select 1 from teachers t
            where t.id = p_teacher_id and t.school_id = public.my_school_id())) )
then raise exception 'Not allowed'; end if;
```

### Problem identified
An administrator is not a teacher, so `my_teacher_id()` returns `NULL`. In SQL, `anything = NULL` is `NULL`, not `false`. Working through School B's administrator asking for a School A teacher:

| Part | Value |
|---|---|
| `p_teacher_id = my_teacher_id()` | `NULL` |
| `is_admin() and exists(...)` (not in B's school) | `false` |
| `NULL or false` | `NULL` |
| `not NULL` | `NULL` |
| `if NULL then raise ...` | **the `if` treats `NULL` as false, so no error is raised** |

The function therefore returned School A's teacher attendance to School B's administrator. In our test it returned **24 rows**.

### Change applied
Turn the `NULL` into an explicit `false` with `coalesce`:

```sql
-- database/3-multi-school-upgrade.sql
if not ( coalesce(p_teacher_id = public.my_teacher_id(), false)
      or (public.is_admin() and exists (select 1 from teachers t
            where t.id = p_teacher_id and t.school_id = public.my_school_id())) )
then raise exception 'Not allowed'; end if;
```

### Tests rerun
Regression test: *"B cannot read A's teacher records (BUG-001 regression)"*.

| Code under test | Result |
|---|---|
| BUG-001 put back | **FAIL** at that check, exit code 3 |
| Fixed code (current) | **PASS** |

### After
The function raises "Not allowed" for any teacher outside the caller's school.

**Lesson:** any security condition that can contain `NULL` must be written so that `NULL` means "no".

---

## 5. BUG-002: Trigger read a column that does not exist

**Severity:** High (a basic feature failed). **Found by:** isolation tests, before release.

### Before
```sql
-- check_same_school(), first version
if tg_table_name = 'students' and new.class_id is not null then
  ...
elsif tg_table_name = 'classes' and new.incharge_teacher_id is not null then
  ...
```

### Problem identified
The same trigger function runs on seven different tables. PL/pgSQL evaluates the whole condition, so for a `classes` row it still tried to read `new.class_id`, a column `classes` does not have. Result: `record "new" has no field "class_id"`, and **adding any class failed**.

### Change applied
Check the table name first, then read the column only inside the matching branch:

```sql
-- database/3-multi-school-upgrade.sql
if tg_table_name = 'students' then
  if new.class_id is not null and not exists (select 1 from classes
       where id = new.class_id and school_id = new.school_id) then
    raise exception 'That class belongs to another school.'; end if;
elsif tg_table_name = 'classes' then
  if new.incharge_teacher_id is not null and not exists (select 1 from teachers
       where id = new.incharge_teacher_id and school_id = new.school_id) then
    raise exception 'That teacher belongs to another school.'; end if;
...
```

### Tests rerun
Test: *"A admin can add a class"*.

| Code under test | Result |
|---|---|
| BUG-002 put back | **FAIL** at that check, exit code 3 |
| Fixed code (current) | **PASS** |

### After
Classes, students and all other tables accept valid records, and the cross-school protection still works.

---

## 6. Test evidence

The automated suite has **42 checks** covering registration, school separation, attacks from one school on another, joining a school, account protection and attendance rules.

| Run | Code under test | Result |
|---|---|---|
| 1 | Current code (fixes applied) | 42 checks **PASS**, `ALL TESTS PASSED`, exit code 0 |
| 2 | BUG-001 put back | **FAIL** at "B cannot read A's teacher records (BUG-001 regression)", exit code 3 |
| 3 | BUG-002 put back | **FAIL** at "A admin can add a class", exit code 3 |

Runs 2 and 3 show that the tests really detect the defects: a test that cannot fail proves nothing.

### How to rerun the tests
From the repository folder, on a **throw-away** PostgreSQL database:

```
createdb attendance_test
psql -d attendance_test -v ON_ERROR_STOP=1 \
     -f tests/mock_supabase_auth.sql \
     -f database/1-setup-database.sql \
     -f database/3-multi-school-upgrade.sql \
     -f tests/multi_school_isolation_test.sql
```

The last line printed should be `ALL TESTS PASSED`.

**Warning:** never run these files on the real Supabase project. `mock_supabase_auth.sql` creates a fake `auth` schema so that the scripts can run on ordinary PostgreSQL.

**Limits of these tests:** they check the database rules (the part that protects the data). They do not click through the browser interface, and the simulated login is simpler than Supabase's real authentication. The interface is checked by the demo script in `docs/mvp-checklist-and-demo.md`. The same test file can later be run automatically in the team's CI pipeline.

---

## 7. Code review record

The code and the document above are submitted through a pull request into `develop`. The reviewer's comments, the developer's replies and the final approval are kept in the **Conversation** tab of that pull request.

---

## 8. Explaining this in the viva (plain language)

- **What is refactoring?** Changing how code is organised without changing what it is meant to do, so it is easier to read, safer and less repetitive.
- **R-1:** "The first version stored one school's settings in one row and looked it up by the number 1. We made a row per school, so every school has its own time zone and working days."
- **R-2:** "Instead of fixing 27 rules one by one, we added one extra rule to every table that says: you may only touch rows from your own school."
- **BUG-001:** "In SQL, comparing something with a missing value gives 'unknown', not 'no'. Our security check treated 'unknown' as 'allowed'. We wrapped it in `coalesce` so unknown means no."
- **Why tests that fail first matter:** "We put each bug back on purpose and the tests failed, then they passed again with the fix. That proves the tests protect us."
