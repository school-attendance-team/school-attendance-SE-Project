# Architecture and Database Design
## Teacher & Student Attendance Management System (Multi-School)

**Document type:** Architecture and Software Design  
**Version:** 1.0  
**Prepared by:** Shah Fahad (Project Leader)  
**Related documents:** `docs/SRS.md` (requirements), `database/1-setup-database.sql` and `database/3-multi-school-upgrade.sql` (database scripts)

This document answers the question *"How are we building it?"* It describes the system architecture, the physical database design (ER diagram), the way separate schools are kept apart, and two key interaction flows. The conceptual diagrams in the SRS describe **what** the system must do; this document describes **how** it is built.

---

## 1. System Architecture

The system follows a three-tier structure. It has **no separate backend server**: the browser talks directly to Supabase, and the rules of the application live inside the database (security policies, triggers and SQL functions).

```mermaid
flowchart TD
    subgraph Users["Users"]
        V["Visitor"]
        A["Administrator"]
        T["Teacher"]
        P["Parent"]
    end

    subgraph Presentation["Tier 1 - Presentation (runs in the browser)"]
        UI["Web interface: HTML, CSS and JavaScript"]
    end

    subgraph Hosting["Netlify"]
        H["Static hosting of the web files"]
    end

    subgraph Supabase["Tier 2 - Application services (Supabase)"]
        AU["Authentication: sign up, sign in, password reset"]
        API["Automatic REST API for the tables"]
        RULES["Rules inside the database: row-level security policies, triggers and SQL functions"]
    end

    subgraph Data["Tier 3 - Data (PostgreSQL)"]
        DB[("Tables: schools, profiles, teachers, parents, classes, students, attendance, leave, absence reasons")]
    end

    V --> UI
    A --> UI
    T --> UI
    P --> UI
    H -->|Delivers pages| UI
    UI -->|Sign up and sign in| AU
    UI -->|Read and write requests with the user's login token| API
    AU --> DB
    API --> RULES
    RULES --> DB
```

### 1.1 Components

| Tier | Component | Responsibility |
|---|---|---|
| Presentation | Web interface (HTML, CSS, JavaScript) | Shows the screens for each role, validates forms, sends requests, displays results and reports. |
| Hosting | Netlify | Serves the web files over HTTPS. It holds no data. |
| Application | Supabase Authentication | Registers users, signs them in, issues login tokens, sends confirmation and password-reset emails. |
| Application | Supabase REST API | Exposes the database tables and SQL functions to the web interface. |
| Application | Rules in the database | Row-level security decides which rows each user may see or change. Triggers enforce attendance rules and keep schools separate. SQL functions build the reports and dashboard figures. |
| Data | PostgreSQL | Stores all records permanently. |

### 1.2 Why there is no custom backend

The data and its access rules are enforced in the database itself. This means a rule such as "a teacher cannot edit submitted attendance" or "one school cannot read another school's data" holds even if someone bypasses the web interface and talks to the API directly. The trade-off is that business rules are written in SQL rather than in an application language, so database changes must be reviewed carefully.

---

## 2. Physical Database Design (ER Diagram)

The diagram below is taken from the real database scripts. It shows the tables after the multi-school upgrade: the `schools` table replaces the old single-row `settings` table, and every school-owned table carries a `school_id`.

```mermaid
erDiagram
    SCHOOLS ||--o{ PROFILES : "has members"
    SCHOOLS ||--o{ TEACHERS : "employs"
    SCHOOLS ||--o{ PARENTS : "records"
    SCHOOLS ||--o{ CLASSES : "organises"
    SCHOOLS ||--o{ STUDENTS : "enrols"
    SCHOOLS ||--o{ STUDENT_PARENTS : "owns"
    SCHOOLS ||--o{ STUDENT_ATTENDANCE : "owns"
    SCHOOLS ||--o{ TEACHER_ATTENDANCE : "owns"
    SCHOOLS ||--o{ TEACHER_LEAVES : "owns"
    SCHOOLS ||--o{ ABSENCE_REASONS : "owns"
    PROFILES |o--o| TEACHERS : "login linked by email"
    PROFILES |o--o| PARENTS : "login linked by email"
    TEACHERS |o--o{ CLASSES : "is in-charge of"
    CLASSES |o--o{ STUDENTS : "contains"
    STUDENTS ||--o{ STUDENT_PARENTS : "has"
    PARENTS ||--o{ STUDENT_PARENTS : "has"
    STUDENTS ||--o{ STUDENT_ATTENDANCE : "has"
    CLASSES ||--o{ STUDENT_ATTENDANCE : "records for"
    TEACHERS ||--o{ TEACHER_ATTENDANCE : "has"
    TEACHERS ||--o{ TEACHER_LEAVES : "submits"
    STUDENTS ||--o{ ABSENCE_REASONS : "has"
    PROFILES |o--o{ STUDENT_ATTENDANCE : "marked by"
    PROFILES |o--o{ TEACHER_ATTENDANCE : "marked by"
    PROFILES |o--o{ ABSENCE_REASONS : "submitted by"

    SCHOOLS {
        uuid id PK
        text name
        text timezone
        int_array working_days
        time staff_start_time
        int late_grace_minutes
        numeric low_attendance_threshold
        timestamptz created_at
        timestamptz updated_at
    }
    PROFILES {
        uuid id PK
        uuid school_id FK
        text email UK
        text full_name
        text role
        timestamptz created_at
    }
    TEACHERS {
        uuid id PK
        uuid school_id FK
        uuid profile_id FK
        text full_name
        text email UK
        text phone
        timestamptz created_at
    }
    PARENTS {
        uuid id PK
        uuid school_id FK
        uuid profile_id FK
        text full_name
        text email UK
        text phone
        timestamptz created_at
    }
    CLASSES {
        uuid id PK
        uuid school_id FK
        text name
        uuid incharge_teacher_id FK
        timestamptz created_at
    }
    STUDENTS {
        uuid id PK
        uuid school_id FK
        uuid class_id FK
        text full_name
        text roll_no
        timestamptz created_at
    }
    STUDENT_PARENTS {
        uuid student_id PK, FK
        uuid parent_id PK, FK
        uuid school_id FK
    }
    STUDENT_ATTENDANCE {
        uuid id PK
        uuid school_id FK
        uuid student_id FK
        uuid class_id FK
        date att_date
        text status
        uuid marked_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    TEACHER_ATTENDANCE {
        uuid id PK
        uuid school_id FK
        uuid teacher_id FK
        date att_date
        text status
        time check_in
        text remarks
        uuid marked_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    TEACHER_LEAVES {
        uuid id PK
        uuid school_id FK
        uuid teacher_id FK
        date from_date
        date to_date
        text reason
        timestamptz created_at
    }
    ABSENCE_REASONS {
        uuid id PK
        uuid school_id FK
        uuid student_id FK
        date absence_date
        text reason
        uuid submitted_by FK
        timestamptz created_at
        timestamptz updated_at
    }
```

### 2.1 Table dictionary

| Table | Purpose | Important rules |
|---|---|---|
| `schools` | One row per registered school, with its settings (time zone, working days, teacher start time, grace period, low-attendance threshold). | Name cannot be empty; time zone must be valid; at least one working day. |
| `profiles` | One row per login account. Holds the school the account belongs to and its role (`admin`, `teacher`, `parent` or `pending`). | Email is unique. `school_id` is empty until the account joins or creates a school. |
| `teachers` | Teacher records created by the school's Administrator. | The email links the record to the teacher's login account. Email is unique across the whole platform. |
| `parents` | Parent records created by the Administrator. | Same email rule as teachers. |
| `classes` | Classes of a school, each with an optional in-charge teacher. | Class name is unique **within a school**, so two schools can both have "Grade 5 - A". |
| `students` | Students of a school, optionally placed in a class. | A student can only be placed in a class of the same school. |
| `student_parents` | Links students and parents (many-to-many). | One parent can have several children; a child can have several parents. |
| `student_attendance` | One row per student per day: present, absent or late. | Unique per student and date. Future dates are rejected. Teachers can add rows for their own class on the current day only; only the Administrator can edit or delete. |
| `teacher_attendance` | One row per teacher per day: present, late, absent or leave. | Unique per teacher and date. A teacher's own check-in time and Present/Late status are set by the system from the school's start time and grace period. |
| `teacher_leaves` | Leave applications with a date range and a reason. | The end date cannot be before the start date; the reason cannot be empty. |
| `absence_reasons` | The reason for a student's absence, submitted by a parent. | Unique per student and date. |

---

## 3. How Separate Schools Are Kept Apart

Many schools share one database, so every school's data must stay invisible to every other school. Four layers work together:

1. **A `school_id` on every school-owned table.** When a user creates a record, the database fills in the user's own school automatically, so the web interface never has to send it.
2. **A school fence (row-level security).** Every table has a rule called `school_fence` that allows a user to touch only rows whose `school_id` equals the school of the signed-in user. It is added on top of the older role rules, so even an Administrator can only reach their own school.
3. **A cross-school check (trigger).** A trigger `check_same_school` rejects any record that points at another school's record, for example a student placed in another school's class or a teacher from another school made in-charge of a class. It also stops a record from being moved to a different school.
4. **School-aware report functions.** The SQL functions that build reports and the dashboard filter by the caller's school on every query, because they run with elevated rights and would otherwise ignore the fence.

Account protection works the same way. When an Administrator adds a teacher or parent email, the system connects it only to an account that has **no school yet** or that already belongs to **that same school**. An account that belongs to another school is never taken over.

---

## 4. Key Interaction Flows

### 4.1 Registering a school

```mermaid
sequenceDiagram
    actor V as Visitor
    participant W as Web interface
    participant A as Supabase Authentication
    participant D as Database

    V->>W: Choose "Register a school" and enter details
    W->>A: Sign up with email, password, name and school name
    A->>D: Create the login account
    D->>D: Trigger creates the new school
    D->>D: Trigger creates the profile as Administrator of that school
    D-->>A: Account created
    A-->>W: Success, or "confirm your email" message
    W-->>V: Confirmation shown
    V->>W: Sign in
    W-->>V: Dashboard of the new, empty school
```

### 4.2 A teacher marks class attendance

This replaces the earlier conceptual "Attendance Service" with the components that actually exist.

```mermaid
sequenceDiagram
    actor T as Teacher
    participant W as Web interface
    participant R as Supabase REST API
    participant D as Database rules

    T->>W: Open the assigned class
    W->>R: Request the class roster
    R->>D: Query students (login token attached)
    D-->>R: Only this teacher's class, in this teacher's school
    R-->>W: Student list
    W-->>T: Roster displayed
    T->>W: Mark Present, Absent or Late and submit
    W->>R: Send the attendance rows
    R->>D: Insert rows
    D->>D: Check: teacher is in-charge, date is today, not a future date, same school
    alt All checks pass
        D-->>R: Saved
        R-->>W: Success
        W-->>T: Confirmation. The records are now locked for the teacher
    else A check fails
        D-->>R: Error message
        R-->>W: Error
        W-->>T: Error shown, nothing is reported as saved
    end
```

---

## 5. Design Decisions and Limitations

| Decision | Reason | Consequence |
|---|---|---|
| No custom backend; rules live in the database | Fewer parts to host and secure, and rules cannot be bypassed through the API. | Business rules are written in SQL and need careful review. |
| One shared database for all schools, separated by `school_id` | New schools can register themselves with no extra setup. | Correct isolation depends on the school fence, so it must be tested whenever tables change (test case TC-09). |
| One account belongs to one school | Keeps roles and access simple. | A parent with children in two schools needs a different email for each school. |
| Teacher and parent emails are unique across the platform | An email identifies exactly one login account. | A school cannot use an email that another school has already used for a teacher or parent record. |
| Conceptual diagrams in the SRS, physical design here | The SRS describes requirements; this document describes the actual tables. | The two must be updated together when the database changes. |
