# Bug Triage, Fixes and Retest Guide
## Hammad's bug report (BUG-01 to BUG-05)

**Document type:** Defect management (phase 9)  
**Version:** 1.1  
**Prepared by:** Shah Fahad (Project Leader), for Hammad (tester)  
**Related files:** `database/4-fix-absence-notices.sql`, `assets/pages-parent.js`, `tests/absence_notice_fixes_test.sql`

| Version | Change |
|---|---|
| 1.0 | Triage of the five reported bugs; fixes for BUG-003 and BUG-004. |
| 1.1 | BUG-005 (duplicate notice when the date is edited) moved into this round and fixed. Retest rules and BUG-005 retest steps added. |

---

## 1. What was done

Hammad's report says its five findings came from **source-code review** and were not yet confirmed on the running application. Each one was therefore checked against the real code first. Three of them are now fixed and covered by automated tests. The other two are planned for the next round.

---

## 2. Bug IDs and triage

Our refactoring document already uses **BUG-001** and **BUG-002** for two other defects. To keep every ID unique, Hammad's five bugs continue from BUG-003. **Please use the new IDs everywhere** (spreadsheet, pull-request comments, retest notes).

| Hammad's ID | Use this ID | Title | Checked against the code | Suggested severity | Status |
|---|---|---|---|---|---|
| BUG-01 | **BUG-003** | Advance absence notice remains after the student is marked Present | **Confirmed.** The report only hid a notice when the student was marked *Absent*. | Medium | **Fixed**, awaiting retest |
| BUG-02 | **BUG-004** | Parent cannot withdraw an advance absence notice | **Confirmed.** Parents had an update rule but **no delete rule**, and the screen had no Withdraw button. | High | **Fixed**, awaiting retest |
| BUG-03 | **BUG-005** | Changing the date of an advance notice creates a second notice | **Confirmed.** The form saved with "insert or update by student and date", so a new date made a new row, and the database silently ignored any change of date on an existing row. | High | **Fixed**, awaiting retest |
| BUG-04 | BUG-006 | The "Present" count includes students marked Late | **Confirmed in the code.** The Late students did attend, so the fault is the **label**. | Low | Next round |
| BUG-05 | BUG-007 | Parent dashboard ignores absences older than 90 days | **Confirmed in the code.** The requirements do not say whether a limit is wanted, so this is a **decision**. | Medium, pending decision | Needs a team decision |

The severities are suggestions. Hammad, as the tester, makes the final call.

---

## 3. The three fixes

### BUG-003: stale advance notices

| | Before | After |
|---|---|---|
| Rule in `absences_report()` | A notice is hidden only if the student was marked **Absent** that day. | A notice is hidden once attendance has been taken for that day (**Present, Late or Absent**). |
| Result | A notice for a day the child attended stayed in the report. | Only genuinely outstanding notices remain. An absent day is listed once, as an absence, with its reason. |

### BUG-004: withdrawing a notice

| | Before | After |
|---|---|---|
| Database | No delete rule for parents. | New rule `reason_delete`: a parent may delete a reason for their **own child**, unless the child is **marked absent** on that date. |
| Screen | Only **Edit** or **Send reason**. | An advance notice also shows a **Withdraw** button, with a confirmation dialog. Recorded absences have no Withdraw button. |
| Safety | | If the database blocks the delete, the screen says "This notice cannot be withdrawn." and never claims success. |

### BUG-005: changing the date moves the notice

The requirement: if a parent says "my child will be absent on *this* date, not that one", the system must **move** the notice. It must not create two absences and two reasons.

| | Before | After |
|---|---|---|
| Screen | Saving an edited notice always "inserted or updated by student and date". A different date therefore inserted a **second** notice and left the first one. | If the date of an advance notice changes, the page **updates that same row**. Nothing new is inserted. |
| Database | A trigger forced the date of an existing row back to its old value, so a move was impossible. | A parent may move their own child's notice to a new date. The child can never be changed. |
| Rules for a move | | The new date must be **today or later** (or a day the child was marked absent). A notice that **explains a recorded absence** cannot be moved. Moving onto a date that **already has a notice** is refused, so a duplicate is impossible. |
| Date field | Always editable. | Editable for new notices and advance notices. **Read-only** for a day the child was already marked absent. |
| Messages | | "Notice moved to the new date", "You already have a notice for that date. Please edit that one instead.", "This notice cannot be moved." |

Administrators keep the date of a reason fixed, as before.

### Automated tests

`tests/absence_notice_fixes_test.sql` has **28 checks** (BUG-003, BUG-004 and BUG-005). They also confirm that another parent, or an administrator of another school, cannot withdraw or move someone else's notice.

| Run | Result |
|---|---|
| Without `4-fix-absence-notices.sql` | **12 of 28 FAIL**, exactly the BUG-003, BUG-004 and BUG-005 behaviours |
| With `4-fix-absence-notices.sql` | **All 28 PASS** |
| The earlier 42 school-isolation checks, with the fix applied | **All still PASS** |
| Running `4-fix-absence-notices.sql` twice | Safe |

The screen was tested in a simulated browser (15 checks). Against the **old** page, a changed date sent a new insert (`update=0, upsert=1`) and 9 checks failed, which reproduces BUG-005. Against the new page, a changed date sends one update and no insert, and all checks pass.

While writing the tests, two mistakes in the first drafts were caught and corrected before delivery: a delete rule that wrongly allowed deleting the reason for today's recorded absence, and a test that read its own result in the same statement.

---

## 4. How to apply the fixes (project leader)

1. **Merge** the pull request.
2. **Database:** in Supabase, open **SQL Editor → New query**, paste `database/4-fix-absence-notices.sql`, and click **Run**. It replaces one report function and one trigger function and adds one rule. It does not change or delete any data. **Until it is run, the fixes do not work on the live site.**
3. **Website:** let Netlify redeploy (or redeploy by hand) so that the new `assets/pages-parent.js` is live.
4. Tell Hammad when steps 1 to 3 are done.

---

## 5. Retest rules (important)

1. **A retest counts only on a deployed version that contains the fix:** the pull request merged, `4-fix-absence-notices.sql` run in Supabase, and the website redeployed. A retest on an older version proves nothing about the fix.
2. **Use the new IDs** (BUG-003, BUG-004, BUG-005) and write down the **link or commit** that was tested.
3. **One bug, one result.** Write the exact steps and the actual result. Take a screenshot at every step marked 📷.
4. If a result belongs to a different bug (for example the Present/Late label, BUG-006), record it against that bug and do not mix it with these three.

---

## 6. Retest steps (Hammad)

Use a school with a class, an in-charge teacher, a student and a linked parent.

### Retest BUG-003: stale advance notice

1. **Parent:** open **Absence Reasons → Report an absence in advance**. Choose the child, **today's date**, reason `Dentist`, and **Send reason**.
2. **Parent:** the row appears with the badge **Advance notice**. 📷
3. **Teacher (in-charge):** open **Mark Student Attendance**, mark that child **Present**, and **Submit attendance**.
4. **Parent:** reload **Absence Reasons**. 📷 **Expected:** the notice for today is **no longer listed**.
5. **Administrator:** open **Absence Reasons** for the same dates. 📷 **Expected:** it is not listed there either.
6. **Also check:** a notice for **tomorrow** is still listed. If the teacher marks the child **Absent** instead of Present, the day appears **once**, as an absence, with the reason `Dentist`.

### Retest BUG-004: withdrawing a notice

1. **Parent:** send an advance notice for **tomorrow**.
2. The row shows **Edit** and a red **Withdraw** button. 📷
3. Click **Withdraw**. **Expected:** a confirmation dialog appears and nothing is deleted yet.
4. Click **Cancel**. **Expected:** the notice is still there.
5. Click **Withdraw** again and confirm. **Expected:** **Notice withdrawn** appears and the row disappears. 📷
6. **Negative check:** for a day the child was marked **Absent**, the row has **no Withdraw button**, and **Edit** still works. 📷

### Retest BUG-005: changing the date moves the notice

1. **Parent:** send an advance notice for **tomorrow**, reason `Wedding`. 📷
2. Click **Edit** on that notice. **Expected:** the dialog says that changing the date moves the notice, and the date can be changed.
3. Change the date to **the day after tomorrow** and click **Update reason**. **Expected:** **Notice moved to the new date**.
4. Look at the list. 📷 **Expected: exactly ONE notice**, on the new date, with the same reason. The old date has **no** notice. This is the main check.
5. **Administrator:** open **Absence Reasons**. 📷 **Expected:** one notice, on the new date only.
6. **Negative checks:**
   - Create a second notice for another future date, then edit the first one and choose that same date. **Expected:** the message "You already have a notice for that date. Please edit that one instead." and nothing changes.
   - Edit a notice and choose **yesterday**. **Expected:** it is refused with a message.
   - For a day the child was marked **Absent**, click **Edit**. **Expected:** the date field is **read-only**. 📷

### What to record in the spreadsheet

| Field | BUG-003 | BUG-004 | BUG-005 |
|---|---|---|---|
| Status | Open → **Fixed** → **Retest** → **Closed** if every step passes, or back to **Open** if any step fails | same | same |
| Fixed in | pull request number | pull request number | pull request number |
| Retested by, date, link tested | your name, the date, the link | same | same |
| Evidence | the screenshots above | the screenshots above | the screenshots above |

If a step fails, write the actual result and attach a screenshot in **Evidence / Notes**, set the status back to **Open**, and tell the project leader.

---

## 7. Running the automated tests

On a **throw-away** PostgreSQL database, from the repository folder:

```
createdb attendance_test
psql -d attendance_test -v ON_ERROR_STOP=1 \
     -f tests/mock_supabase_auth.sql \
     -f database/1-setup-database.sql \
     -f database/3-multi-school-upgrade.sql \
     -f database/4-fix-absence-notices.sql \
     -f tests/absence_notice_fixes_test.sql
```

The last line should read `ALL 28 TESTS PASSED`. **Never run these files on the real Supabase project.**

---

## 8. Next round

- **BUG-006:** relabel the column "Present (incl. late)" or add a separate Late column.
- **BUG-007:** the team decides whether the 90-day limit is wanted. If yes, state it in the SRS and the user guide. If no, remove the limit.
