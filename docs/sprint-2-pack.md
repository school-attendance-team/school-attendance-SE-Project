# Sprint 2 Pack
## Teacher & Student Attendance Management System (Multi-School)

**Document type:** Agile iteration evidence (phase 11)  
**Version:** 1.0  
**Prepared by:** Shah Fahad (Project Leader)  
**Sprint:** Sprint 2, November to December 2026  
**Status as of:** 30 November 2026

---

## 1. Sprint Goal

Turn the working multi-school prototype into a **documented, tested, containerised and deployed** product, with every team member contributing through reviewed pull requests.

---

## 2. Team and Roles

| Member | Role in this sprint |
|---|---|
| Shah Fahad | Project leader: repository and branch rules, architecture, MVP and demo, refactoring evidence, pull-request reviews, Supabase configuration |
| Seemal Aziz | Documentation: proposal, SRS, user stories, diagrams, wireframes, README, privacy and ethics review |
| M. Hammad | Testing: test plan, test cases, defect reports, usability test |
| M. Farooq | Testing: automated tests, CI pipeline, security and accessibility checks |
| Malaika Syed | Deployment: Dockerfile, cloud deployment, deployment guide, CHANGELOG, LICENSE, v1.0.0 release |

---

## 3. Definition of Done

A task counts as **Done** only when:

1. It is linked to a GitHub issue assigned to one person.
2. The work was done on its own branch with a meaningful name (`feature/…`, `docs/…`, `test/…`).
3. It was merged through a pull request into `develop`.
4. A teammate **other than the author** reviewed and approved the pull request.
5. Tests pass where the task has tests, and the related document is updated if behaviour changed.

---

## 4. Sprint Backlog

| ID | Task | Priority | Assignee | Status | Phase |
|---|---|---|---|---|---|
| S2-01 | One-page project proposal | High | Seemal | Done (merged into `develop`) | 2 |
| S2-02 | SRS version 2.0 (multi-school) | High | Seemal | In Progress | 3 |
| S2-03 | User stories with Given/When/Then acceptance criteria | High | Seemal | To Do | 3, 4 |
| S2-04 | Corrections to use-case, class and sequence diagrams | Medium | Seemal | To Do | 4, 5 |
| S2-05 | Wireframes for the 9 main screens | Medium | Seemal | To Do | 6 |
| S2-06 | Privacy, security and ethics review document | Medium | Seemal | To Do | 15 |
| S2-07 | Architecture document and ER diagram | High | Shah Fahad | In Review (pull request #8) | 5 |
| S2-08 | MVP checklist and demo script | High | Shah Fahad | In Review | 8 |
| S2-09 | Refactoring evidence and isolation tests | Medium | Shah Fahad | In Review | 10 |
| S2-10 | Move the repository to an organisation and protect `main` | High | Shah Fahad | Done | 7 |
| S2-11 | Test plan and manual test cases traceable to requirements | High | M. Hammad | To Do | 9 |
| S2-12 | Defect reports (including BUG-001 and BUG-002) and peer usability test | High | M. Hammad | In Progress | 9, 6 |
| S2-13 | Automated tests and GitHub Actions pipeline, including one deliberately failing run | High | M. Farooq | To Do | 12 |
| S2-14 | Security and accessibility checks | Medium | M. Farooq | To Do | 15 |
| S2-15 | Dockerfile | High | Malaika | Done (pull request #7) | 13 |
| S2-16 | Deploy to Netlify from the repository and write the deployment guide | High | Malaika | In Progress | 14 |
| S2-17 | README (project description, team, how to run, live link) | High | Seemal | To Do | 16 |
| S2-18 | CHANGELOG, LICENSE and the v1.0.0 release | High | Malaika | To Do | 16 |
| S2-19 | Add the live link to the Supabase Site URL setting | Medium | Shah Fahad | To Do (waiting for the live link) | 14 |

**Product backlog (not in this sprint):** email or SMS notifications to parents, a leave approval workflow, bulk import of students, a platform-wide super administrator.

---

## 5. Sprint Board

The same board is kept in the repository's **Projects** tab.

| BACKLOG | TO DO | IN PROGRESS | REVIEW | DONE |
|---|---|---|---|---|
| Notifications<br>Leave approval<br>Bulk import<br>Super administrator | S2-03<br>S2-04<br>S2-05<br>S2-06<br>S2-11<br>S2-13<br>S2-14<br>S2-17<br>S2-18<br>S2-19 | S2-02<br>S2-12<br>S2-16 | S2-07<br>S2-08<br>S2-09 | S2-01<br>S2-10<br>S2-15 |

---

## 6. Sprint Review

### Delivered and demonstrated
- A working **multi-school MVP**: register a school, set it up, take attendance, parent view, reports. See `docs/mvp-checklist-and-demo.md`.
- The **architecture and physical ER diagram**: `docs/architecture.md`.
- The **project proposal** and an updated **SRS** that matches the multi-school product.
- A **Dockerfile** that serves the application.
- **Quality evidence:** two real defects found by testing before release, fixed, and guarded by an automated test suite of 42 checks: `docs/refactoring-evidence.md`.
- A **repository organised for teamwork**: organisation account, `develop` and protected `main` branches, one issue per task.

### Not finished at the review
User stories, wireframes, the test plan, the CI pipeline, the live deployment and the v1.0.0 release. They are the focus of the remaining days of the sprint.

---

## 7. Retrospective

### What went well
- The repository was set up early with a clear folder structure, a protected `main` branch and issues assigned to each member.
- Documents and diagrams are version-controlled and reviewed through pull requests, for example the proposal and the architecture document.
- Testing found two real defects (a cross-school data leak and a crash when adding a class) before they reached the real database, and a test now guards against both.
- Requirements and architecture were updated when the product changed from one school to many.

### What went badly
- The SRS and diagrams were first written for the single-school version and had to be reworked after the multi-school change.
- One pull request (#7) was merged by its own author without a review, which leaves no review evidence.
- Some branches kept GitHub's default names (`…-patch-1`) instead of meaningful names.
- The repository was owned by one personal account, so Netlify could not see it. It had to be moved to an organisation late, which delayed deployment.
- The SRS existed in two copies (Word and Markdown) that drifted apart.

### Improvements and actions

| Action | Owner |
|---|---|
| Require **one approving review** before any merge (repository rule). | Shah Fahad |
| Use branch names of the form `type/short-name`: `feature/`, `docs/`, `test/`. | Everyone |
| Treat documents as part of "Done": update the SRS in the same sprint as any change in behaviour. | Seemal, Shah Fahad |
| Keep the Markdown file in the repository as the single source of truth; export Word and PDF only at the end. | Seemal |
| Decide repository ownership and deployment accounts at the start of a project. | Shah Fahad |
