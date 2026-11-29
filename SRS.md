# Software Requirements Specification (SRS)
## Teacher & Student Attendance Management System (Multi-School)

**Document type:** Requirements Documentation  
**Project:** Teacher & Student Attendance Management System (Multi-School)  
**Version:** 2.0  
**Prepared by:** Seemal Aziz, Malaika Syed, Shah Fahad, Hammad Khan and Farooq  
**Group Name:** [Enter assigned group name before submission]  
**Course / Section:** Software Engineering — Section B  
**Submitted to:** Dr Syed Muhammad Junaid Hassan  
**Date:** 26 November 2026 (revision date; confirm the intended submission date)

### Revision History

| Version | Date | Description of change |
|---|---|---|
| 1.0 | 10 November 2026 | First version of the SRS for a single-school system. |
| 1.1 | November 2026 | Corrections after review against the code: password reset, administrator role management, interfaces, diagrams and traceability matrix added. |
| 2.0 | 26 November 2026 | System extended from one school to many schools. Any school can register itself; each school's data is separate. Account-creation rules rewritten (the "first registered user becomes Administrator" rule was removed). New requirements FR-41 to FR-48, NFR-10 to NFR-12, UC-13 and UC-14. |

---

## 1. Introduction

### 1.1 Purpose

This document describes the functional and non-functional requirements of the Teacher & Student Attendance Management System. It defines the services provided by the system, the users who interact with it, and the rules that control access to attendance information. It is intended for the project team, instructor, testers and other stakeholders.

### 1.2 Project Scope

The system is a web-based application for recording and monitoring school attendance. **It serves any number of independent schools on the same website.** Any person can register a new school and becomes that school's Administrator. Each school manages its own classes, teachers, students, parents and attendance, and cannot see the data of any other school.

Within a school the system supports three user roles: Administrator, Teacher and Parent. The Administrator manages school records and has overall access to that school. Teachers record their own attendance and the attendance of their assigned classes. Parents view the attendance and progress of their linked children and submit absence reasons.

The project focuses on attendance management. Examination management, fee collection, payroll and other full school-management functions are outside the current scope.

### 1.3 Intended Users

| User | Description |
|---|---|
| Visitor / School Registrant | A person who has no account yet and registers a new school. After registering, this person becomes the Administrator of the new school. |
| Administrator | Manages the school's setup, users, classes and attendance records. Each school has at least one Administrator. |
| Teacher | Marks personal attendance, applies for leave and records attendance for the assigned class. |
| Parent | Views attendance information for linked children and submits absence reasons. |

### 1.4 Definitions

- **School:** An independent institution using the system, with its own settings, users, classes and attendance records.
- **School registration:** The action of creating a new school together with its first Administrator account.
- **Data isolation:** The rule that users of one school can never view, change or delete the records of another school.
- **Attendance:** A record showing whether a student is present or absent, or whether a teacher is present, late, absent or on leave.
- **In-charge teacher:** The teacher assigned by the Administrator to manage attendance for a particular class.
- **Functional requirement:** A service or action the system must provide.
- **Non-functional requirement:** A quality or condition the system should satisfy.
- **SRS:** Software Requirements Specification.

---

## 2. Overall Description

### 2.1 Product Perspective

The system is a browser-based application. Users access it through a web browser on a computer or mobile device with an internet connection. One deployment of the application serves all registered schools; no separate installation is needed for each school. The user interface is built with HTML, CSS and JavaScript. Supabase provides database and authentication services. Netlify is the project's hosting platform; these technology and deployment choices are documented under Section 5, Constraints.

### 2.2 Product Functions

At a high level, the system provides:

1. School registration, so that any school can start using the system by itself.
2. User registration and role-based access within a school.
3. Separation of each school's data from every other school's data.
4. Management of teachers, students, parents and classes.
5. Assignment of an in-charge teacher to a class.
6. Student daily attendance recording.
7. Teacher self-attendance recording.
8. Teacher leave applications.
9. Parent access to linked children's attendance.
10. Submission and review of student absence reasons.
11. Attendance history, progress summaries and reports.
12. Administrator dashboards and attendance corrections.

### 2.3 User Classes and Access

All access described below applies **only inside the user's own school**.

| Function | Administrator | Teacher | Parent |
|---|---|---|---|
| Manage classes, teachers, students and parents | Yes | No | No |
| Assign in-charge teacher to a class | Yes | No | No |
| Change school settings | Yes | No | No |
| Promote another user to Administrator | Yes | No | No |
| Mark student attendance | Any class and date | Assigned class, current day | No |
| Edit or delete student attendance | Yes | No | No |
| Mark own teacher attendance | Can manage teacher records | Own attendance, current day | No |
| Apply for teacher leave | View all leave applications | Yes | No |
| View student progress | All classes/students | Assigned class | Linked children only |
| View teacher progress | All teachers | Own record | No |
| Submit student absence reason | No (view only) | View reasons for assigned class | Linked children only |

Any visitor may register a new school and becomes the Administrator of that school. A person who is not yet part of any school has no access to any school's records.

### 2.4 Operating Environment

- Web browser on desktop, laptop, tablet or smartphone.
- Internet connection.
- Supabase database and authentication service.
- Netlify hosting service.
- Frontend technologies: HTML, CSS and JavaScript.

### 2.5 Assumptions and Dependencies

- Each school provides correct information for its teachers, students, parents and classes.
- Each teacher and parent uses the email address registered by their school's Administrator.
- A parent account is linked to the relevant child or children by the Administrator.
- Each class has an assigned in-charge teacher before that teacher records class attendance.
- A person belongs to only one school with one account.
- Depending on how the authentication service is configured, a new account may first have to be confirmed through an email link before the person can sign in.
- The application depends on internet access and the availability of its hosting and database services.
- School settings, including time zone, working days, teacher start time and grace period, are configured by each school's Administrator.

---

## 3. Functional Requirements

Functional requirements describe what the system must do. The identifiers (FR-01, FR-02, etc.) can be used when preparing use cases and test cases.

Unless stated otherwise, every requirement applies **within a single school**: for example, "all classes" in FR-11 means all classes of the Administrator's own school.

### 3.1 Authentication and User Access

- **FR-01:** The system shall allow users to register using an email address and password. A newly registered teacher or parent account shall be connected to a school when its email address matches a teacher or parent record created by that school's Administrator. An account that is not connected to any school shall have no access to any school's records.
- **FR-02:** The system shall identify a registered user and display the appropriate interface for the user's school and assigned role.
- **FR-03:** The system shall allow only authorized users to access protected system functions.
- **FR-04:** The system shall associate a teacher or parent account with the email address entered by the Administrator when creating that person's school record. The teacher or parent then registers independently using that same email address, or signs in if the account already exists.
- **FR-39:** The system shall allow a registered user to request a password reset through the Forgot Password function.

### 3.2 Administrator Requirements

- **FR-05:** The system shall allow the Administrator to add, view and edit teacher records.
- **FR-06:** The system shall allow the Administrator to add, view and edit student records.
- **FR-07:** The system shall allow the Administrator to add, view and edit parent records.
- **FR-08:** The system shall allow the Administrator to create and manage classes.
- **FR-09:** The system shall allow the Administrator to assign an in-charge teacher to a class.
- **FR-10:** The system shall allow the Administrator to link parents with their children. One parent may be linked to more than one child.
- **FR-11:** The system shall allow the Administrator to view attendance and progress information for all classes, students and teachers.
- **FR-12:** The system shall allow the Administrator to mark, edit and delete student attendance records for any class and any past or current date. Future-dated student attendance records shall not be allowed.
- **FR-13:** The system shall allow the Administrator to manage teacher attendance records, including corrections to records for any teacher and date.
- **FR-14:** The system shall allow the Administrator to view teacher leave applications and student absence reasons.
- **FR-15:** The system shall provide the Administrator with a dashboard showing attendance-related summaries and alerts, including unmarked classes, teacher attendance status, absence reasons, upcoming leave and low attendance.
- **FR-16:** The system shall allow the Administrator to view progress reports by class, student and teacher for a selected month.
- **FR-17:** The system shall support exporting report data to CSV and printing or saving reports as PDF.
- **FR-18:** The system shall allow the Administrator to configure school settings such as school name, time zone, working days, teacher start time, grace period and low-attendance warning threshold.
- **FR-40:** The system shall allow the Administrator to promote an eligible user of the same school to the Administrator role. The system shall prevent removal or demotion of the last remaining Administrator of a school.

### 3.3 Teacher Requirements

- **FR-19:** The system shall allow a Teacher to mark their own attendance for the current day.
- **FR-20:** The system shall record the time when a Teacher marks their own attendance.
- **FR-21:** The system shall determine whether a Teacher is Present or Late using the configured start time and grace period.
- **FR-22:** The system shall allow a Teacher to submit a leave application with a reason and date range, starting from the current date or a future date.
- **FR-23:** The system shall allow a Teacher to cancel a leave application before its first leave date begins, where permitted by the application rules.
- **FR-24:** The system shall allow an in-charge Teacher to record attendance for students in their assigned class for the current day.
- **FR-25:** The system shall allow a Teacher to mark all students present and then change individual students' statuses where necessary before submission.
- **FR-26:** The system shall lock a submitted student attendance record against Teacher editing; only the Administrator may correct it.
- **FR-27:** The system shall allow a Teacher to view attendance history and progress for their assigned class only.
- **FR-28:** The system shall allow a Teacher to view their own attendance progress.
- **FR-29:** The system shall allow a Teacher to view absence reasons submitted for students in their assigned class.

### 3.4 Parent Requirements

- **FR-30:** The system shall allow a Parent to view attendance information only for children linked to that Parent account.
- **FR-31:** The system shall show each linked child's current attendance status and attendance summaries.
- **FR-32:** The system shall allow a Parent to view a child's monthly attendance progress and daily attendance history.
- **FR-33:** The system shall allow a Parent to submit an absence reason when a linked child is absent.
- **FR-34:** The system shall allow a Parent to submit an absence reason in advance, where supported by the application.

### 3.5 Attendance and Reporting Rules

- **FR-35:** The system shall maintain attendance records for students and teachers separately.
- **FR-36:** The system shall provide attendance history and percentage summaries for relevant users.
- **FR-37:** The system shall identify attendance below the configured warning threshold.
- **FR-38:** The system shall use the school-configured time zone and working days when processing attendance-related dates and summaries.

### 3.6 School Registration and Multi-School Rules

- **FR-41:** The system shall allow any visitor to register a new school by entering the school name, their own name, an email address and a password.
- **FR-42:** When a school is registered, the system shall create the school with default settings and assign the registering user as that school's Administrator. The Administrator may change the settings later (FR-18).
- **FR-43:** The system shall allow a signed-in user who is not connected to any school to register a new school and become its Administrator.
- **FR-44:** The system shall ensure that each user account belongs to at most one school.
- **FR-45:** The system shall keep every school's settings, classes, teachers, students, parents, attendance records, leave applications and absence reasons separate from those of all other schools. A class name shall be unique within a school but may be used again by another school.
- **FR-46:** The system shall reject any attempt to link records that belong to different schools, for example placing a student in another school's class or assigning another school's teacher as in-charge teacher.
- **FR-47:** The system shall not connect an account that already belongs to one school to a different school merely because an Administrator of that other school entered the same email address.
- **FR-48:** The system shall allow an email address to be used for a teacher or parent record in only one school at a time.

---

## 4. Non-Functional Requirements

The following requirements describe expected quality characteristics of the system. They should be verified during testing where possible.

- **NFR-01 — Security:** The system shall restrict access to information and actions according to the user's role.
- **NFR-02 — Data Privacy:** Parents shall only be able to view information for children linked to their accounts. Teachers shall only access the attendance information for their assigned class and their own teacher record, as applicable.
- **NFR-03 — Data Integrity:** The system shall store attendance records consistently and prevent unauthorized users from changing submitted records.
- **NFR-04 — Usability:** The interface shall provide clear navigation and understandable labels for administrators, teachers and parents.
- **NFR-05 — Availability:** The system shall be accessible through a web browser when the hosting service, database service and user's internet connection are available.
- **NFR-06 — Compatibility:** The system should work on commonly used modern web browsers and adapt to desktop and mobile screen sizes.
- **NFR-07 — Performance:** Common actions, such as opening dashboards and viewing attendance records, should complete within a reasonable time under normal network and service conditions.
- **NFR-08 — Maintainability:** The project source code and database setup scripts should be organized so that authorized developers can update and maintain the application.
- **NFR-09 — Reliability:** The system should provide clear feedback when an operation succeeds or fails and should not report an attendance submission as successful if it was not saved.
- **NFR-10 — Data Isolation:** The system shall prevent users of one school from viewing, changing or deleting the records of any other school, including Administrators. This restriction shall be enforced by the database itself and not only by hiding options in the user interface.
- **NFR-11 — Self-Service Onboarding:** A new school should be able to start using the system immediately after registering, without any change to, or reinstallation of, the application.
- **NFR-12 — Entry Clarity:** The first screen shall clearly separate the three ways of entering the system: Sign in, Register a school, and Join my school (for teachers and parents).

---

## 5. Business Rules and Constraints

1. Within a school the system has three main roles: Administrator, Teacher and Parent. A person who has not joined a school has no role.
2. The Administrator of a school controls the creation and management of that school's users and classes.
3. A class is assigned an in-charge teacher by the Administrator.
4. A Teacher can mark attendance only for their assigned class and only for the current day.
5. Once a Teacher submits student attendance, the Teacher cannot edit or delete that submission.
6. Only the Administrator can correct or delete student attendance records.
7. A Parent can access only the children linked to their account.
8. A Teacher can apply for leave for the current date or a future date and must provide a reason. Overlapping leave applications for the same teacher are not allowed.
9. The school time zone and attendance settings are controlled through Administrator settings.
10. The system requires a working internet connection and access to the configured Supabase and Netlify services.
11. Any person may register a school and becomes the Administrator of that school only. Registering a school gives no access to any other school.
12. A teacher or parent account is connected to a school when its email address matches a record created by that school's Administrator. A newly registered account with no matching record belongs to no school and has no access to school data until a school adds that email address or the person registers their own school. An account that belongs to a school but has no role stays without access until the Administrator gives it one.
13. A user account belongs to exactly one school. An email address can be used for a teacher or parent record in only one school.
14. Only an Administrator may assign the Administrator role to another eligible user of the same school, and every school must keep at least one Administrator.
15. Class names must be unique within a school, but different schools may use the same class name.
16. Records of one school can never be linked to records of another school.

---

## 6. Main Use Cases

| Use Case ID | Use Case | Primary Actor | Brief Description |
|---|---|---|---|
| UC-01 | Sign in / Create Account | Administrator, Teacher, Parent | User registers or signs in. After sign-in the user is taken to the dashboard of their own school; a user who belongs to no school is offered the choice to wait to be added or to register a school. |
| UC-02 | Manage School Records | Administrator | Administrator manages classes, teachers, students and parents. |
| UC-03 | Assign Class Teacher | Administrator | Administrator assigns an in-charge teacher to a class. |
| UC-04 | Mark Student Attendance | Teacher | Teacher records attendance for students in the assigned class for the current day. |
| UC-05 | Correct Student Attendance | Administrator | Administrator edits or deletes a student attendance record. |
| UC-06 | Mark Teacher Attendance | Teacher | Teacher records their own attendance for the current day. |
| UC-07 | Apply for Leave | Teacher | Teacher submits a leave request with a reason and date range. |
| UC-08 | View Attendance Progress | Administrator, Teacher, Parent | User views attendance data allowed for their role. |
| UC-09 | Submit Absence Reason | Parent | Parent submits an absence reason for a linked child. |
| UC-10 | Generate / Export Reports | Administrator | Administrator views progress reports and exports or prints them. |
| UC-11 | Reset Password | Administrator, Teacher, Parent | User requests a password reset through Forgot Password. |
| UC-12 | Manage Administrator Roles | Administrator | Administrator promotes an eligible user of the same school; the last Administrator of a school cannot be removed or demoted. |
| UC-13 | Register a School | Visitor / School Registrant | Visitor enters the school name and personal details; the system creates the school and makes the visitor its Administrator. A signed-in user with no school can do the same. |
| UC-14 | Join a School | Teacher, Parent | Teacher or parent registers with the email address their school saved; the account joins that school with the matching role. If the school has not added the email yet, the account waits without access until it does. |

---

## 7. Acceptance Criteria

The system will be considered to meet the core requirements when the following conditions can be demonstrated:

- A user can sign in and is shown the correct role-based interface for their own school.
- A visitor can register a new school and is shown that school's Administrator dashboard, which starts empty.
- A teacher or parent whose email address was added by a school joins that school with the correct role after registering.
- A signed-in user who belongs to no school sees no school data and is offered only the choice to wait to be added or to register a school.
- The Administrator can create and manage classes, teachers, students and parents.
- The Administrator can assign an in-charge teacher and link a parent to their child or children.
- A Teacher can mark their own attendance and record attendance for their assigned class for the current day.
- A Teacher cannot edit a submitted student attendance record.
- The Administrator can correct attendance records.
- A Parent can view only their linked children's attendance and submit an absence reason.
- Attendance history and progress summaries are displayed to the appropriate roles.
- With two or more schools in the system, users of each school see only their own school's records, and an Administrator of one school cannot read, change or delete another school's data.
- An attempt to link records from different schools (for example a student into another school's class) is rejected.
- Unauthorized access to restricted records and actions is blocked.

---

## 8. Out of Scope

The current project does not specify or promise the following features:

- Examination, grading or result management.
- Fee collection and financial accounting.
- Teacher payroll or salary management.
- Transport, library or inventory management.
- Biometric or fingerprint attendance hardware integration.
- A platform-wide administrator who manages all schools.
- Deleting, merging or transferring schools from within the application.
- One account belonging to several schools (a parent with children in two schools needs a separate email address for each school).

---

## 9. External Interface Requirements

### 9.1 User Interface

- The system shall provide role-appropriate screens for Administrators, Teachers and Parents.
- The login page shall offer three clearly separated options: Sign in, Register a school and Join my school.
- A signed-in user who belongs to no school shall see a screen that explains the situation and offers to check again for being added by a school, or to register a school.
- The interface shall be accessible through a modern desktop or mobile web browser.
- Forms shall provide clear labels and feedback for successful or unsuccessful operations.

### 9.2 Hardware Interface

- No dedicated hardware interface is required.
- Users access the system using a computer, tablet or smartphone with a supported web browser and internet connectivity.

### 9.3 Software Interface

- The frontend uses HTML, CSS and JavaScript.
- Supabase provides authentication, the database and the row-level security rules that separate schools from each other.
- Netlify is used to host and deploy the web application.

### 9.4 Communication Interface

- The application requires an internet connection to communicate with its hosting and database services.
- Communication with the hosted application and backend services shall use the secure communication methods supported by those services.

---

## 10. System Models

### 10.1 Context Diagram

The following context diagram shows the system boundary and the main information exchanged with each user and external service.

```mermaid
flowchart TD
    V["Visitor / School Registrant"] -->|Register a school or join a school| S["Attendance Management System"]
    A["Administrator"] -->|Manage school users, classes, settings and attendance| S
    S -->|Dashboards, records and reports| A
    T["Teacher"] -->|Self attendance, class attendance and leave requests| S
    S -->|Class records, history and leave status| T
    P["Parent"] -->|View requests and submit absence reasons| S
    S -->|Linked children attendance and summaries| P
    S <-->|Authentication and data storage| D["Supabase Authentication and Database"]
    N["Netlify Hosting"] -->|Serves the web application| S
```

### 10.2 Conceptual Entity Relationship Diagram

This is a conceptual model of the main information entities described by the requirements. Every school-owned entity belongs to exactly one SCHOOL. It is not a substitute for the exact physical database schema.

```mermaid
erDiagram
    SCHOOL ||--o{ ADMINISTRATOR : "is administered by"
    SCHOOL ||--o{ TEACHER : "employs"
    SCHOOL ||--o{ STUDENT : "enrols"
    SCHOOL ||--o{ PARENT : "records"
    SCHOOL ||--o{ CLASS : "organises"
    ADMINISTRATOR ||--o{ TEACHER : "manages"
    ADMINISTRATOR ||--o{ STUDENT : "manages"
    ADMINISTRATOR ||--o{ PARENT : "manages"
    CLASS ||--o{ STUDENT : "contains"
    TEACHER ||--o{ CLASS : "is in-charge of"
    PARENT }o--o{ STUDENT : "is linked to"
    STUDENT ||--o{ STUDENT_ATTENDANCE : "has"
    CLASS ||--o{ STUDENT_ATTENDANCE : "records for"
    TEACHER ||--o{ TEACHER_ATTENDANCE : "has"
    TEACHER ||--o{ LEAVE_APPLICATION : "submits"
    STUDENT ||--o{ ABSENCE_REASON : "has"
    PARENT ||--o{ ABSENCE_REASON : "submits"
```

### 10.3 Registration and Sign-in Flow

This flow shows how the system decides what a person sees: registering a school, joining a school, or signing in.

```mermaid
flowchart TD
    A["Visitor opens the website"] --> B{"Choose an option"}
    B -->|Register a school| C["Enter school name, own name, email and password"]
    C --> D["System creates the school and makes the user its Administrator"]
    D --> K["Open the dashboard of that school"]
    B -->|Join my school| E["Teacher or parent registers with the email saved by the school"]
    E --> F{"Email already added by a school?"}
    F -->|Yes| G["Account joins that school with the matching role"]
    G --> K
    F -->|No| L["Account belongs to no school yet"]
    B -->|Sign in| I["Enter email and password"]
    I --> J{"Account belongs to a school?"}
    J -->|No| L
    L --> M["Screen offers: wait to be added, or register a school"]
    J -->|Yes| R{"Role assigned?"}
    R -->|Yes| K
    R -->|No| W["Waiting screen until the Administrator assigns a role"]
```

---

## 11. Requirements Traceability Matrix

The following matrix links functional requirement groups to the relevant use cases and suggested verification tests. User-story identifiers will be added to this matrix once the user-story document is finalised.

| Requirement(s) | Use Case(s) | Test Case(s) |
|---|---|---|
| FR-01 to FR-04, FR-39 | UC-01, UC-11, UC-14 | TC-01: Register, sign in, account matching to a school, no-school account without access, and password reset. |
| FR-05 to FR-10, FR-40 | UC-02, UC-03, UC-12 | TC-02: Create and update records, assign class teacher, link parent and verify Administrator role restrictions. |
| FR-11 to FR-18 | UC-02, UC-05, UC-10 | TC-03: Verify admin views, attendance corrections, dashboard, settings and report export. |
| FR-19 to FR-23, FR-28 | UC-06, UC-07, UC-08 | TC-04: Verify teacher check-in time/status, leave dates, reason, cancellation and overlapping leave restriction. |
| FR-24 to FR-27, FR-29 | UC-04, UC-08 | TC-05: Verify assigned-class/current-day restrictions, bulk mark-present, submission lock and class history. |
| FR-30 to FR-34 | UC-08, UC-09 | TC-06: Verify parent access is limited to linked children and absence reasons can be submitted. |
| FR-35 to FR-38 | UC-05, UC-08, UC-10 | TC-07: Verify separate attendance records, summaries, low-attendance threshold and school time zone/working days. |
| FR-41 to FR-43, FR-47, NFR-12 | UC-13, UC-14, UC-01 | TC-08: Register a school and become its Administrator; register without a matching school record; create a school from a no-school account; verify a user of another school is not taken over. |
| FR-44 to FR-46, FR-48, NFR-10 | All use cases | TC-09: With two schools, verify neither can see or change the other's records, duplicate class names are allowed across schools, and links between records of different schools are rejected. |

---

## 12. References

- Project source code and database scripts for the Teacher & Student Attendance Management System: GitHub repository `shahfahad763/school-attendance-SE-Project` (files `database/1-setup-database.sql` and `database/3-multi-school-upgrade.sql`).
- Project review document: *SRS Review: Teacher & Student Attendance Management System*, dated 10 November 2026 (written against the first, single-school version of the system).
- Course brief: *Semester Project: Complete Worked Example*, Software Engineering, Dr Syed Muhammad Junaid Hassan.
- Supabase documentation: https://supabase.com/docs
- Netlify documentation: https://docs.netlify.com/

---

## 13. Review and Approval

| Role | Name | Signature / Approval | Date |
|---|---|---|---|
| Prepared by | Seemal Aziz |  |  |
| Prepared by | Malaika Syed |  |  |
| Prepared by | Shah Fahad |  |  |
| Prepared by | Hammad Khan |  |  |
| Prepared by | Farooq |  |  |
| Reviewed / Approved by | Dr Syed Muhammad Junaid Hassan |  |  |