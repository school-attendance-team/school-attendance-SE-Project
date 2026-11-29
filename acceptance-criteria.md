# Acceptance Criteria

**Project:** Teacher & Student Attendance Management System (Multi-School)  
**Source:** SRS Version 2.0, 26 November 2026

The following criteria define observable outcomes for the main requirements. They are requirements acceptance conditions, not a record that testing has already been performed.

## AC-01 — School registration (FR-41, FR-42, UC-13)
- Given a visitor is on the entry screen, when they provide a school name, their name, email and password and submit valid details, then the system creates a new school.
- The registering user is assigned Administrator of that new school.
- The new school's dashboard starts with its own records and does not display another school's data.

## AC-02 — Registration by a signed-in user without a school (FR-43)
- Given a signed-in account is not connected to any school, when the user registers a school, then the system creates the school and assigns that user as its Administrator.

## AC-03 — Teacher/Parent joins a school (FR-01, FR-04, UC-14)
- Given the Administrator has created a teacher or parent record with an email address, when that person registers using the same email address, then the account is connected to that school with the matching role.
- If no matching record exists, the account remains without access to school records until a school adds the email.

## AC-04 — Role-based access (FR-02, FR-03, NFR-01)
- After sign-in, the user sees the interface and actions permitted for their assigned role.
- An unauthorized user cannot access protected functions by navigating directly to them.

## AC-05 — School data isolation (FR-44, FR-45, NFR-10)
- Given two or more registered schools, users of each school can view and manage only their own school's records.
- An Administrator of one school cannot read, change or delete another school's records.
- Data isolation is enforced by the database security rules, not only by hiding interface options.

## AC-06 — Cross-school record linking (FR-46, FR-47, FR-48)
- The system rejects attempts to place a student in another school's class or assign a teacher from another school.
- An account already connected to one school is not connected to another school merely because that other school enters the same email.
- A teacher/parent email record cannot be used in more than one school at a time.

## AC-07 — Administrator management (FR-05 to FR-18, FR-40)
- The Administrator can manage teachers, students, parents and classes within their school.
- The Administrator can assign an in-charge teacher and link parents to children.
- The Administrator can view dashboards, manage attendance, configure school settings and access reports.
- An eligible user can be promoted to Administrator, but the last Administrator cannot be removed or demoted.

## AC-08 — Student attendance by Teacher (FR-24 to FR-27)
- An in-charge Teacher can record attendance only for their assigned class and the current day.
- The Teacher can mark all students present and adjust individual statuses before submission.
- After submission, the Teacher cannot edit or delete the record; the Administrator can correct it.

## AC-09 — Teacher attendance and leave (FR-19 to FR-23, FR-28)
- A Teacher can mark their own attendance for the current day and the system records the time.
- Present/Late status follows the school's configured start time and grace period.
- A Teacher can submit a leave application with a reason and a current or future date range, subject to the stated overlap rule.

## AC-10 — Parent access and absence reasons (FR-30 to FR-34)
- A Parent can view attendance only for children linked to that Parent account.
- The Parent can view daily and monthly attendance information and submit an absence reason for a linked child.

## AC-11 — Reports and attendance summaries (FR-35 to FR-38)
- Student and teacher attendance are maintained separately.
- Relevant users can view permitted history and percentage summaries.
- Low attendance is identified using the school's configured warning threshold and dates follow the school's time zone and working days.

## AC-12 — Password reset (FR-39)
- A registered user can request a password reset through the Forgot Password function.

## AC-13 — Entry options (NFR-11, NFR-12)
- The entry screen clearly presents Sign in, Register a school and Join my school.
- A user with no school association is informed and is not shown another school's data.
