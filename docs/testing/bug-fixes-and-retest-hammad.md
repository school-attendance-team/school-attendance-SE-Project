# Bug Triage, Fixes and Retest Guide
## Hammad's bug report (BUG-01 to BUG-05)

**Document type:** Defect management (phase 9)  
**Version:** 1.0  
**Prepared by:** Shah Fahad (Project Leader), for Hammad (tester)  
**Related files:** `database/4-fix-absence-notices.sql`, `assets/pages-parent.js`, `tests/absence_notice_fixes_test.sql`

---

## 1. What was done

Hammad's report says its five findings came from **source-code review** and are not yet confirmed on the running application. Each one was therefore checked against the real code first. Two of them were then fixed and covered by automated tests. The other three are planned for the next round.

---

## 2. Bug IDs and triage

Our refactoring document already uses **BUG-001** and **BUG-002** for two other defects. To keep every ID unique, Hammad's five bugs continue from BUG-003. Please update the IDs in the spreadsheet.

| Hammad's ID | New ID | Title | Checked against the code | Suggested severity | This round |
|---|---|---|---|---|---|
| BUG-01 | **BUG-003** | Advance absence notice remains after the student is marked Present | **Confirmed.** The report only hides a notice when the student was marked *Absent*. Reproduced by an automated test (fails before the fix). | Medium (wrong display, no data loss) | **Fixed** |
| BUG-02 | **BUG-004** | Parent cannot withdraw an advance absence notice | **Confirmed.** Parents have an update rule but **no delete rule**, and the screen has no Withdraw button. Reproduced by an automated test. | High (missing function) | **Fixed** |
| BUG-03 | BUG-005 | Changing an absence date may create a duplicate record | **Confirmed in the code.** The date stays editable and the save is keyed on student plus date, so a changed date inserts a new row. | Medium | Next round |
| BUG-04 | BUG-006 | Present count includes students marked Late | **Confirmed in the code** (`c.present + c.late` under a column called "Present"). The Late students did attend, so the fault is the **label**. | Low | Next round |
| BUG-05 | BUG-007 | Parent dashboard ignores absences older than 90 days | **Confirmed in the code** (`att_date >= school_today() - 90`). The requirements do not say whether a limit is intended, so this is a **decision**, not yet a defect. | Medium, pending decision | Needs a team decision |

The severities are suggestions. Hammad, as the tester, makes the final call.

---

## 3. The two fixes

### BUG-003: stale advance notices

| | Before | After |
|---|---|---|
| Rule in `absences_report()` | A notice is hidden only if the student was marked **Absent** that day. | A notice is hidden once attendance has been taken for that day (**Present, Late or Absent**). |
| Result | A notice for a day the child attended stayed in the report. | Only genuinely outstanding notices remain. An absent day is listed once, as an absence, together with its reason. |

### BUG-004: withdrawing a notice

| | Before | After |
|---|---|---|
| Database | No delete rule for parents. | New rule `reason_delete`: a parent may delete a reason for their **own child**, unless the child is **marked absent** on that date (that reason explains a real absence; the parent can still edit it). |
| Screen | Only **Edit** or **Send reason**. | An advance notice also shows a **Withdraw** button, with a confirmation dialog. Recorded absences have no Withdraw button. |
| Safety | | If the database blocks the delete, the screen says "This notice cannot be withdrawn." and never claims success. |

### Automated tests

`tests/absence_notice_fixes_test.sql` has 17 checks. They also confirm that another parent, or an administrator of another school, cannot withdraw someone else's notice.

| Run | Result |
|---|---|
| Without `4-fix-absence-notices.sql` | **5 of 17 FAIL**, exactly the BUG-003 and BUG-004 behaviours |
| With `4-fix-absence-notices.sql` | **All 17 PASS** |
| The earlier 42 school-isolation checks, with the fix applied | **All still PASS** |
| Running `4-fix-absence-notices.sql` twice | Safe |

While writing the tests, a first draft of the delete rule wrongly allowed a parent to delete the reason for *today* after the child had been marked absent. A test caught it and the rule was corrected before delivery.

The Withdraw button was also tested in a simulated browser: it appears only on advance notices, asks for confirmation, deletes only after confirming, and reports a blocked delete as an error.

---

## 4. How to apply the fixes (project leader)

1. **Database:** in Supabase, open **SQL Editor → New query**, paste `database/4-fix-absence-notices.sql`, and click **Run**. It replaces one function and adds one rule. It does not change or delete any data.
2. **Website:** replace `assets/pages-parent.js` in the repository, commit and push it through a pull request, and let Netlify redeploy (or redeploy by hand).
3. Tell Hammad when both are live. He retests only after that.

---

## 5. Retest steps (Hammad)

Use a school with a class, an in-charge teacher, a student and a linked parent. Take a screenshot at every step marked 📷.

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
5. Click **Withdraw** again and confirm. **Expected:** the message **Notice withdrawn** appears and the row disappears. 📷
6. **Negative check:** for a day the child was marked **Absent**, the row has **no Withdraw button**, and **Edit** still works. 📷

### What to record in the spreadsheet (use your own status legend)

| Field | BUG-003 | BUG-004 |
|---|---|---|
| Status | Open → **Fixed** → **Retest** → **Closed** if all steps pass, or reopen if any fails | same |
| Fixed in | pull request number | pull request number |
| Retested by and date | your name, the date | your name, the date |
| Evidence | the screenshots above | the screenshots above |
| Environment | browser and the live link | same |

If a step fails, write the actual result and a screenshot in **Evidence / Notes**, set the status back to **Open**, and tell the project leader.

---

## 6. Running the automated tests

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

The last line should read `ALL 17 TESTS PASSED`. **Never run these files on the real Supabase project.**

---

## 7. Next round

- **BUG-005:** make the date field read-only when editing a reason. Changing the date is then done by withdrawing the notice and sending a new one, which BUG-004 now allows.
- **BUG-006:** relabel the column "Present (incl. late)" or add a separate Late column.
- **BUG-007:** the team decides whether the 90-day limit is wanted. If yes, state it in the SRS and the user guide. If no, remove the limit.
