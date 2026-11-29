# Use-Case Descriptions

**Project:** Teacher & Student Attendance Management System (Multi-School)  
**Source:** SRS Version 2.0, 26 November 2026

## UC-13 — Register a School

| Field | Description |
|---|---|
| Primary actor | Visitor / School Registrant; also a signed-in user who is not connected to a school |
| Goal | Create a new school and become its Administrator |
| Preconditions | The person is on the system entry screen, or is signed in with an account that belongs to no school. |
| Trigger | The person selects **Register a school**. |
| Main success flow | 1. The system displays the school-registration form. 2. The person enters the school name, their own name, email address and password. 3. The person submits the form. 4. The system validates the information. 5. The system creates a new school with default settings. 6. The system creates/associates the registrant's account and assigns it the Administrator role for that school. 7. The system opens that school's Administrator dashboard. |
| Alternate / exception flows | A1. If required information is missing or invalid, the system displays an error and asks the person to correct it. A2. If account creation or school creation fails, the system displays a failure message and does not show a success state. A3. If a signed-in user already belongs to a school, they are not eligible to register another school using that account under the one-school-per-account rule. |
| Postconditions | A new school exists; the registrant is its Administrator; the school starts with its own separate data and default settings. |
| Related requirements | FR-41, FR-42, FR-43, FR-44, NFR-11, NFR-12 |

## UC-14 — Join a School

| Field | Description |
|---|---|
| Primary actor | Teacher or Parent |
| Goal | Connect an account to the school record created for that person by the school's Administrator |
| Preconditions | The person has an email address entered in a Teacher or Parent record by a school's Administrator. |
| Trigger | The person selects **Join my school** and starts registration, or signs in with an existing account. |
| Main success flow | 1. The system displays the join/register form. 2. The person enters the email address saved by the school and the required account credentials. 3. The system checks for a matching teacher or parent record. 4. The system verifies that the account is not already connected to a different school. 5. The system connects the account to the matching school and role. 6. The system opens the appropriate role-based interface. |
| Alternate / exception flows | A1. If no matching school record exists, the account remains without school access and the system explains that the person must wait until a school adds the email or register their own school. A2. If the account already belongs to another school, the system does not transfer or connect it to this school. A3. If the email is associated with conflicting records or the role cannot be determined, the system rejects the connection and displays an explanatory message. |
| Postconditions | On success, the account belongs to one school and has the matching Teacher or Parent role. On failure/no match, it has no access to that school's records. |
| Related requirements | FR-01, FR-04, FR-44, FR-47, FR-48, NFR-10, NFR-12 |

## Other Main Use Cases (summary from the SRS)

| ID | Use case | Primary actor | Outcome |
|---|---|---|---|
| UC-01 | Sign in / Create Account | Administrator, Teacher, Parent | User enters the correct school and role-based interface, or remains without school access if not connected. |
| UC-02 | Manage School Records | Administrator | School's classes, teachers, students and parents are maintained. |
| UC-03 | Assign Class Teacher | Administrator | An in-charge teacher is assigned to a class in the same school. |
| UC-04 | Mark Student Attendance | Teacher | Attendance is recorded for the assigned class for the current day. |
| UC-05 | Correct Student Attendance | Administrator | An attendance record is corrected or deleted by an authorized Administrator. |
| UC-06 | Mark Teacher Attendance | Teacher | Teacher's own current-day attendance and time are recorded. |
| UC-07 | Apply for Leave | Teacher | A leave application with reason and date range is submitted. |
| UC-08 | View Attendance Progress | Administrator, Teacher, Parent | Each role views only the attendance information permitted to it. |
| UC-09 | Submit Absence Reason | Parent | An absence reason is submitted for a linked child. |
| UC-10 | Generate / Export Reports | Administrator | Attendance reports are viewed, exported or printed. |
| UC-11 | Reset Password | Administrator, Teacher, Parent | User requests a password reset. |
| UC-12 | Manage Administrator Roles | Administrator | Eligible same-school user is promoted while the last Administrator is protected. |
