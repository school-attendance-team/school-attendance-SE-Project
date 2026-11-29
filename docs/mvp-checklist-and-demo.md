# MVP Checklist and Demo Script
## Teacher & Student Attendance Management System (Multi-School)

**Document type:** Iteration 1 / Minimum Viable Product evidence  
**Version:** 1.0  
**Prepared by:** Shah Fahad (Project Leader)  
**Related documents:** `docs/SRS.md` (requirement IDs used below), `docs/architecture.md`

---

## 1. What the MVP is

The MVP is one complete, working path through the system rather than many unfinished pages:

**Register a school → set up classes, teachers, students and parents → teacher marks attendance → parent and administrator see the result.**

Every step of this path works from start to finish on the deployed website. Features outside this path are listed honestly in the checklist below.

---

## 2. MVP Checklist

Legend: ✓ done and working · ◐ partial · ✗ not built

### 2.1 Core path (the vertical slice)

| Feature | Status | SRS requirement | Notes |
|---|---|---|---|
| Register a new school (becomes its Administrator) | ✓ | FR-41, FR-42 | "Register a school" tab on the login page. |
| Sign in | ✓ | FR-01, FR-02 | One login page for all roles; the user lands in their own school. |
| Join a school (teacher or parent registers with the email the school saved) | ✓ | FR-01, FR-04 | Matching email connects the account to the right school and role automatically. |
| Account with no school sees nothing; can wait or register a school | ✓ | FR-43 | "No school yet" screen with *Check again* and *Create my school*. |
| Add and edit classes, teachers, students, parents | ✓ | FR-05 to FR-08 | Admin screens: Classes, Teachers, Students, Parents. |
| Choose the in-charge teacher of a class | ✓ | FR-09 | On the Classes screen. |
| Link a parent to a child (one parent, several children) | ✓ | FR-10 | Parent name and email entered on the student form. |
| Teacher marks own attendance (time and Present/Late set by the system) | ✓ | FR-19 to FR-21 | "My Attendance". |
| Teacher marks class attendance for today, with *Mark all present* | ✓ | FR-24, FR-25 | Only the assigned class and only the current day. |
| Submitted attendance is locked for the teacher | ✓ | FR-26 | Only the administrator can change it. |
| Administrator corrects attendance | ✓ | FR-12, FR-13 | *Student Attendance* and *Teacher Attendance* screens. |
| Parent sees linked children's attendance and history | ✓ | FR-30 to FR-32 | "My Children" and "Attendance Progress". |
| Parent submits an absence reason (also in advance) | ✓ | FR-33, FR-34 | Visible to the administrator and the class teacher. |

### 2.2 Supporting features

| Feature | Status | SRS requirement | Notes |
|---|---|---|---|
| Teacher leave notice (reason and date range), cancel before it starts | ✓ | FR-22, FR-23 | "My Leave". |
| Administrator dashboard with alerts | ✓ | FR-15 | Unmarked classes, absences without reason, low attendance. |
| Monthly progress reports by class, student and teacher | ✓ | FR-16 | "Progress & Reports". |
| Export reports to CSV, print or save as PDF | ✓ | FR-17 | *Export CSV* and *Print* buttons. |
| Low-attendance warning threshold | ✓ | FR-37 | Set per school in Settings. |
| School settings (name, time zone, working days, start time, grace period) | ✓ | FR-18, FR-38 | Each school has its own settings. |
| Password reset | ✓ | FR-39 | "Forgot password?" on the login page. |
| Promote another user to Administrator | ✓ | FR-40 | "User Accounts"; the last administrator cannot be removed. |
| Separate data for every school | ✓ | FR-44 to FR-48, NFR-10 | Enforced by the database, tested with two schools. |
| Works on mobile screens | ◐ | NFR-06 | Responsive layout; not tested on every device. |
| Confirmation and reset emails | ◐ | FR-01, FR-39 | Depend on the Supabase email settings; the free email service is limited. |

### 2.3 Not built (known limitations)

| Feature | Status | Notes |
|---|---|---|
| Email or SMS notifications to parents | ✗ | Out of scope for version 1.0. |
| Leave approval workflow | ✗ | A leave is a notice that the administrator can view; there is no approve/reject step. |
| Bulk import of students from a file | ✗ | Records are added one at a time. |
| Platform-wide super administrator | ✗ | Each school's administrator manages only their own school. |
| Deleting or merging schools from the application | ✗ | Not available in the interface. |
| One account belonging to several schools | ✗ | A parent with children in two schools needs a separate email for each school. |
| Native mobile app | ✗ | The system is a web application. |

---

## 3. Demo Script

**Total time:** about 10 to 12 minutes. **Scenario:** a new school registers, sets itself up, takes attendance for one day, and a parent responds.

### 3.1 Before the demo (preparation)

1. Open the live website link and check that it loads.
2. Have **two browser windows** ready: one normal and one **private/incognito**, so two people can be signed in at the same time.
3. Prepare **four email addresses you can open**: administrator, teacher, parent, and a second school's administrator. Alternatively, ask the project leader to turn off *Confirm email* in Supabase so no confirmation link is needed.
4. The default working days are Monday to Saturday. If the demo falls on a day that is not a working day, tick that day in *Settings* first.
5. Keep a **backup**: screenshots or a short screen recording of the full flow, in case the internet fails.
6. Backup of the website itself: the Docker container (`docker run -p 8080:80 school-attendance`) or `index.html` opened locally.

### 3.2 Steps

**Part A: the administrator sets up a new school (window 1)**

| # | Do | Expected result |
|---|---|---|
| 1 | Open the website. Point out the three options on the login page: **Sign in**, **Register a school**, **Join my school**. | The login page with three tabs is shown. |
| 2 | Click **Register a school**. Enter school name `Green Valley School`, a name, the administrator email and a password. Click **Create school & account**. | A message says the school was created (or the dashboard opens). If email confirmation is on, confirm the email, then sign in. |
| 3 | Sign in. | The dashboard opens and the sidebar shows **Green Valley School**. It is empty. |
| 4 | Go to **Classes** and add `Grade 5 - A`. | The class appears with "No incharge". |
| 5 | Go to **Teachers** and add `Ali Raza` using the **teacher's real email**. | The teacher appears in the list. |
| 6 | Back on **Classes**, edit `Grade 5 - A` and choose `Ali Raza` as the incharge teacher. | The class now shows Ali Raza as incharge. |
| 7 | Go to **Students**. Add three students in `Grade 5 - A`. For the first one, fill in the parent's name and the **parent's real email**. | The students appear. The first child is linked to the parent. |

**Part B: the teacher marks attendance (window 2, private)**

| # | Do | Expected result |
|---|---|---|
| 8 | Open the website, click **Join my school**, and register with the **teacher's email**. | The account joins Green Valley School automatically. The teacher dashboard opens and shows only `Grade 5 - A`. |
| 9 | Open **My Attendance** and mark your own attendance for today. | Today's record appears with the time and a Present or Late status. |
| 10 | Open **Mark Student Attendance**, choose the class, click **Mark all present**, then set the **first student (the one linked to the parent)** to **Absent**. Click **Submit attendance** and confirm. | A confirmation is shown. The saved rows are now **locked**; the teacher cannot change them. |

**Part C: the parent responds (log out of window 2, register the parent)**

| # | Do | Expected result |
|---|---|---|
| 11 | Click **Join my school** and register with the **parent's email**. | The parent dashboard **My Children** opens and shows only the linked child. |
| 12 | Open **Absence Reasons** and send the reason `Fever` for today's absence. | The reason is saved against today's absence. |

**Part D: back to the administrator (window 1)**

| # | Do | Expected result |
|---|---|---|
| 13 | Open the **Dashboard** and **Absence Reasons**. | Today's attendance figures appear, and the parent's reason `Fever` is visible. |
| 14 | Open **Student Attendance**, change the absent student to present and click **Save changes**. | The administrator can correct what the teacher cannot. |
| 15 | Open **Progress & Reports**, pick the class, and click **Export CSV**. | A CSV file downloads, and **Print** gives a printable page. |

**Part E: the proof that schools are separate**

| # | Do | Expected result |
|---|---|---|
| 16 | In a new private window, register a second school, `Sunrise Academy`, with another email. | Its dashboard is **empty**. None of Green Valley's classes, students or teachers appear. |
| 17 | Explain: every record carries a school, and the database itself blocks reading or changing another school's data (see `docs/architecture.md`, section 3). | The audience sees that the isolation is built into the database, not just hidden in the screens. |

### 3.3 Likely viva questions and short answers

| Question | Answer |
|---|---|
| Why is there no separate backend server? | The browser talks to Supabase, and the rules live in the database, so they cannot be bypassed by calling the API directly. |
| How are different schools kept apart? | A `school_id` on every table, a school fence policy on each table, a trigger that rejects cross-school links, and school-aware report functions. |
| What happens if a teacher registers before the school adds their email? | The account has no school and sees nothing. When the school adds the email, the teacher presses *Check again* and the dashboard appears. |
| Why can a teacher not edit submitted attendance? | A database rule allows teachers to insert, not edit; only the administrator can correct records. |
| What can your system not do yet? | See the "Not built" table above: notifications, leave approval, bulk import, a super administrator. |

### 3.4 If something goes wrong during the demo

- **A confirmation email does not arrive:** use an account that is already confirmed, or switch to the backup recording.
- **The live site is slow or down:** run the site locally with Docker or `index.html`, which uses the same database.
- **A page shows "No school yet" unexpectedly:** the email used for registration does not match the one the administrator entered. Fix the email in the admin screen, then press *Check again*.
