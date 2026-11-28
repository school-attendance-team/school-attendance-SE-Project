# Project Proposal: School Attendance Management System

## Problem Statement
Many schools still record student attendance manually or use disconnected records. This can take teachers' time, make attendance tracking difficult, and increase the chance of missing or inaccurate records. Administrators may also find it difficult to review attendance across classes, while parents may not receive timely information about their children's attendance. A further challenge is keeping each school's records private when multiple schools use the same online system.

## Proposed Solution
The proposed School Attendance Management System is a web-based, multi-school application for recording and monitoring student and teacher attendance. Any school can register on the website and manage its own users, classes and attendance records. The system will provide role-based access for Administrators, Teachers and Parents, while keeping each school's information separate from all other schools.

## Target Users
- **Administrators:** Set up their school, manage teachers, students, parents and classes, assign class teachers, review attendance and generate reports.
- **Teachers:** Mark their own attendance, record attendance for their assigned class, apply for leave and view relevant attendance history.
- **Parents:** View attendance information for their linked children and submit reasons for absences.

## Major Features
- School self-registration, with the registering user becoming that school's Administrator.
- Secure sign-in, account registration and password reset.
- Role-based access for Administrators, Teachers and Parents.
- Separate school records and data isolation between schools.
- Management of classes, teachers, students and parent-child links.
- Student attendance recording by an assigned class teacher.
- Teacher self-attendance and leave applications.
- Parent access to linked children's attendance and absence-reason submission.
- Attendance history, progress summaries, dashboards and report export/printing.
- School-specific settings, including time zone, working days and attendance thresholds.

## Expected Outcome
The system is expected to make attendance recording and monitoring more organized and efficient. It should help administrators review attendance and prepare reports, allow teachers to manage daily attendance more easily, and give parents visibility into their linked children's attendance. Multi-school support and database-enforced data isolation are intended to let independent schools use one application without exposing one school's records to another.

**Proposed Technologies:** HTML, CSS and JavaScript for the web interface; Supabase for authentication and database services; and Netlify for hosting.
