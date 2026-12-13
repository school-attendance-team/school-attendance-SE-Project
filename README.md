# School Attendance System

## Project Overview & Problem Solved
The School Attendance System is a web-based Software Engineering project built to manage school attendance records cleanly and support multi-school usage. It addresses the hassle of manual or disconnected attendance tracking by providing a web interface, structured SQL database scripts, and deployment documentation in one repository.

## Main Features
- Multi-school attendance tracking and record management
- Frontend web application (`index.html`, `START-HERE.html`, `config.js`, and assets)
- Database setup and multi-school upgrade SQL scripts
- Deployment support via Netlify and Docker

## Team
**Instructor:** Dr. Syed Muhammad Junaid Hassan

| Name | Role | GitHub |
| --- | --- | --- |
| Malaika Syed | Deployment & Documentation Lead | `@shehmabaloch-blip` |
| Seemal Aziz | Requirements Engineer | Team Member |
| Shah Fahad | System Architecture & Development | Team Member |
| Hammad Khan | Testing & Quality Assurance | Team Member |
| Farooq | Testing & Quality Assurance | Team Member |

## Tech Stack
- **Frontend:** HTML, CSS, JavaScript
- **Database:** Supabase
- **Hosting & Deployment:** Netlify, Docker

## How to Run
- **Live Link:** https://school-attendance-se-project.netlify.app/
- **Local via `index.html`:** Open `index.html` in a web browser (or serve the repository folder with a local server) and check configuration values in `config.js` as needed.
- **Local via Docker:** Build and run the project image using the repository `Dockerfile` (see `docs/deployment-guide.md` for deployment details).

## Database Setup Order
Run the SQL scripts inside `database/` in this order:
1. **First:** `database/1-setup-database.sql`
2. **Second:** `database/3-multi-school-upgrade.sql`

## Documentation (`docs/`)
- [Deployment Guide](docs/deployment-guide.md)

## Known Limitations & AI Assistance
- Advanced reporting exports and automated email notifications are outside the current scope of this release.
- Parts of the project setup, documentation, and workflow steps were created with AI assistance and reviewed by the team.


