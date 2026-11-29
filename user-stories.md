# User Stories

**Project:** Teacher & Student Attendance Management System (Multi-School)  
**Source:** SRS Version 2.0, 26 November 2026

These stories express the requirements from the perspective of the system's users. They preserve the multi-school rule: each account and all its records are limited to one school.

## Visitor / School Registrant

- **US-01 — Register a school:** As a visitor, I want to register my school with its name and my account details so that the school can start using the system.
- **US-02 — Become the school's Administrator:** As the person registering a school, I want to become its Administrator automatically so that I can configure and manage that school's records.
- **US-03 — Register while signed in without a school:** As a signed-in user who is not connected to a school, I want to register a school so that I can become its Administrator.

## Administrator

- **US-04 — Manage school records:** As an Administrator, I want to add and update teachers, students, parents and classes so that my school's information stays organised.
- **US-05 — Assign class responsibility:** As an Administrator, I want to assign an in-charge teacher to each class so that the correct teacher can record class attendance.
- **US-06 — Link parents and children:** As an Administrator, I want to link parents to their children so that parents can see only the correct children's attendance.
- **US-07 — Review and correct attendance:** As an Administrator, I want to view and correct attendance records so that mistakes can be fixed.
- **US-08 — Manage school settings:** As an Administrator, I want to configure the school's time zone, working days, start time, grace period and warning threshold so that attendance rules match my school.
- **US-09 — View and export reports:** As an Administrator, I want to view attendance summaries and export or print reports so that I can monitor attendance.
- **US-10 — Manage Administrator access:** As an Administrator, I want to promote an eligible user from my school so that administrative responsibility can be shared while at least one Administrator remains.

## Teacher

- **US-11 — Mark own attendance:** As a Teacher, I want to mark my attendance for the current day so that my presence or lateness is recorded.
- **US-12 — Apply for leave:** As a Teacher, I want to submit a leave request with dates and a reason so that the Administrator can review it.
- **US-13 — Record class attendance:** As an in-charge Teacher, I want to record attendance for students in my assigned class for the current day so that student attendance is up to date.
- **US-14 — View class progress:** As a Teacher, I want to view attendance history and progress for my assigned class and my own attendance so that I can monitor attendance.

## Parent

- **US-15 — View linked children:** As a Parent, I want to view attendance for children linked to my account so that I can follow their attendance.
- **US-16 — Submit an absence reason:** As a Parent, I want to submit an absence reason for a linked child so that the school is informed.

## Cross-School Access and Security

- **US-17 — Keep school data separate:** As a user, I want to access only my own school's records so that other schools' information remains private.
- **US-18 — Prevent cross-school links:** As an Administrator, I want the system to reject links between records from different schools so that school data remains correctly separated.
- **US-19 — Join a school using a registered email:** As a Teacher or Parent, I want to register using the email address already entered by my school so that my account joins the correct school with the correct role.
- **US-20 — Wait when not yet added:** As a Teacher or Parent whose email has not yet been added by a school, I want to remain without school-data access until the school adds me so that access is not granted incorrectly.

## General Account Access

- **US-21 — Sign in securely:** As a registered user, I want to sign in and see the interface for my assigned role and school so that I can use permitted functions.
- **US-22 — Reset password:** As a registered user, I want to request a password reset so that I can regain access if I forget my password.
