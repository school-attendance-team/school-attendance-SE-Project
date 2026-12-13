# Bug Triage, Fixes and Retest Guide
## Farooq's bug report (BUG-01 to BUG-07) and test cases TC-01 to TC-11

**Document type:** Defect management (phase 9)  
**Version:** 1.0  
**Prepared by:** Shah Fahad (Project Leader), for Farooq (tester)  
**Related files:** `_headers`, `index.html`, `assets/boot.js`, `assets/core.js`, `assets/pages-progress.js`, `tests/page_shell_test.js`

---

## 1. What was done

All seven bugs stay in the bug register. None is removed. Each one was checked against the real repository, and the result is an honest status for each:

- **2 bugs are fixed** in code this round (BUG-010 and BUG-013).
- **2 bugs are Supabase settings** that the team must apply (BUG-008 and BUG-009).
- **1 is not a code defect** (BUG-011): the claim does not reproduce, and the fault is a wrong sentence in the setup guide.
- **1 is partly inaccurate** (BUG-012): the warning already exists, and the rest is a design change request.
- **1 is Farooq's own task** (BUG-014): the automated tests now exist, and only the GitHub Actions workflow is missing.

---

## 2. Bug IDs and triage

Hammad's bugs use BUG-003 to BUG-007, and BUG-001 and BUG-002 belong to the refactoring document. Farooq's seven bugs therefore continue from **BUG-008**. Please use the new IDs everywhere.

| Farooq's ID | Use this ID | Title | Checked against the repository | Suggested severity | Status |
|---|---|---|---|---|---|
| BUG-01 | **BUG-008** | Email confirmation off allows hijacking of teacher/parent accounts | **Confirmed.** Step 4 of `START-HERE.html` tells people to turn "Confirm email" **off**. Anyone who knows an email the school added can register with it and get that account's data. | High | **Open: team action** (section 5) |
| BUG-02 | **BUG-009** | Open school registration has no abuse protection | **Confirmed.** There is no CAPTCHA and no extra rate limit. | Medium | **Open: team action** (section 5) |
| BUG-03 | **BUG-010** | No Content-Security-Policy or security headers | **Confirmed.** There was no `_headers` file. | Medium | **Fixed**, awaiting retest |
| BUG-04 | **BUG-011** | Accounts created before database setup become orphaned | **Does not reproduce.** `1-setup-database.sql` creates a profile for every existing account. Tested on a real database: 2 accounts registered before any SQL ran, then files 1 and 3 run: **2 profiles, 0 orphaned accounts.** The setup guide's troubleshooting row wrongly told people to register again, and that sentence is the real fault. | Low (documentation) | **Open: documentation correction** |
| BUG-05 | **BUG-012** | Deleting students silently deletes attendance history | **Partly inaccurate.** The delete dialog already says that all attendance records and absence reasons will be deleted too and that it cannot be undone. What remains is a design choice: hard delete or archive. | Low to Medium | **Reclassified: change request**, not fixed |
| BUG-06 | **BUG-013** | No handling when a script fails to load | **Confirmed.** `index.html` ended with a bare `App.start()` and no `<noscript>` message. | Medium | **Fixed**, awaiting retest |
| BUG-07 | **BUG-014** | No automated testing setup; tests would run on the live database | **Out of date.** Automated tests now exist in `tests/` and run on a **throw-away** PostgreSQL database, never on Supabase. The missing piece is the GitHub Actions workflow. | Medium | **In progress: Farooq's task** (S2-13) |

The severities are suggestions. Farooq, as the tester, makes the final call.

---

## 3. The two fixes

### BUG-013: a clear message when the app cannot start

| | Before | After |
|---|---|---|
| Starting the app | `index.html` ended with `<script>App.start();</script>`. If a script was missing, `App` was undefined and the page stayed on "Loading…". | A new first script, `assets/boot.js`, starts the app. If any required file fails to load, the page shows **"The application could not start. These required files could not be loaded: assets/core.js."** |
| Errors while starting | An error in `App.start()` was lost. | The error text is shown in the same message. |
| JavaScript turned off | Nothing was shown. | A `<noscript>` message says that JavaScript is needed. |
| A failing script from another site (for example a browser extension) | | Ignored; it does not stop the app. |

### BUG-010: security headers

| | Before | After |
|---|---|---|
| Headers | None. | A new `_headers` file (Netlify reads it from the root of the published folder). |
| Enforced now | | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, location, payment, USB off). These cannot break the application. |
| Content-Security-Policy | | Added in **report-only** mode: the browser blocks nothing and only lists problems in the console. It allows this site and `https://*.supabase.co` and nothing else. |

**Why the policy is report-only first.** A policy that blocks inline code would have silently broken the application. The code contained one inline script and **9 inline `onclick` handlers** (the Log out and Try again buttons and every **Print** button). They are now replaced by one `data-act` mechanism in `boot.js`, so the policy *can* be enforced. Because a real browser has not yet confirmed that nothing else is blocked, the policy is only reported at first. Once the console shows no violations on every screen, it is switched to enforced (section 6, step 5).

The Docker container (nginx) does not read `_headers`. These headers apply to the Netlify deployment only.

### Tests

| Check | Result |
|---|---|
| `tests/page_shell_test.js`, 20 checks: no inline script or handler, `boot.js` first, `<noscript>` present, headers present, every failure scenario shows a message, buttons still work, and the real `index.html` loaded from disk with `core.js` deleted | **All 20 pass** |
| The old `index.html` with `core.js` deleted | Shows only **"Loading…"** with no message (the bug reproduced) |
| The earlier parent-page tests (Withdraw and move-a-notice, 25 checks) against the updated files | **All still pass** |

These tests run in a simulated browser. They do not enforce a Content-Security-Policy, which is why Farooq's retest in a real browser matters.

---

## 4. How to apply (project leader and Malaika)

1. **Merge** the pull request.
2. **Netlify:** if the site deploys from the repository, the new files are picked up automatically, and `_headers` must sit at the **root** of the published folder. If the site is deployed by dragging a folder, include `_headers` and the new `assets/boot.js` in that folder.
3. Do a hard refresh (**Ctrl+F5**) on the live site, then tell Farooq it is ready.

---

## 5. The bugs that need a team action

### BUG-008: confirmation emails (highest severity)

1. In Supabase, open **Authentication → Sign In / Providers → Email** and turn **Confirm email ON**. Save.
2. The built-in email sender allows very few emails per hour, so configure a **custom email provider** under **Authentication → SMTP Settings** (for example Brevo or Resend, both with free plans).
3. Change step 4 of `START-HERE.html`, which currently says to turn confirmation off.
4. Consequence: every new account needs an inbox it can open, so demo accounts must use real email addresses.
5. **Our own documents also suggest turning confirmation off for convenience** (`docs/mvp-checklist-and-demo.md`, section 3.1, and the sign-in error message in `assets/core.js`). Those must be corrected when this bug is closed.
6. Retest: TC-01 (register with an email the admin added, without proving ownership) and TC-02 (confirmation is ON).

### BUG-009: registration abuse

In Supabase, turn on **CAPTCHA** under **Authentication → Attack Protection**, and review the limits under **Authentication → Rate Limits**. CAPTCHA also needs a small change to the sign-up form, so it is planned for a later round. Until then, the risk is accepted and documented.

### BUG-011: documentation correction

Replace the troubleshooting row in `START-HERE.html` with: "You registered before running the SQL files: run `1-setup-database.sql` and then `3-multi-school-upgrade.sql`. Accounts registered earlier are given a profile automatically; the oldest one becomes the administrator." After that, TC-06 passes.

### BUG-012: delete versus archive

The warning exists today. Keeping attendance history after a student is removed means an archive (a soft delete). That is a design change, so it is recorded as a change request for the next version. Farooq should change TC-07's result to **Pass for the warning**, with a screenshot of the dialog.

### BUG-014: automated tests and CI

The tests now exist: 42 school-isolation checks, 28 absence-notice checks and the 20 page-shell checks. They run on a throw-away PostgreSQL database or in simulated browsers, and **never on the live Supabase project**. The remaining task is Farooq's: a GitHub Actions workflow that runs them on every push, with one deliberately failing run and its repair as evidence. TC-10 and TC-11 are re-run once it exists.

---

## 6. Retest steps (Farooq)

Record every result against the **new IDs** and write down the link tested. A retest counts only on a deployed version that contains the fix. Take a screenshot at every step marked 📷.

### Retest BUG-013 (TC-08 and TC-09)

Use a **local copy** of the site (not the live one), so that nothing is broken online.

1. Rename `assets/core.js` to `core-off.js`, and open `index.html`. **Expected:** a red box saying **"The application could not start"** and **"These required files could not be loaded: assets/core.js"**, and not just "Loading…". 📷 Rename the file back.
2. Rename `assets/pages-parent.js` instead and reload. **Expected:** the message names `assets/pages-parent.js`. 📷 Rename it back.
3. Turn JavaScript off (Chrome: press F12, then Ctrl+Shift+P, type "Disable JavaScript", press Enter) and reload. **Expected:** a message saying **"JavaScript is turned off"**. 📷 Turn it back on.
4. **Normal check:** with all files present, the app loads and the login page appears.

### Retest BUG-010 (TC-04 and TC-05)

1. On the **live site**, press F12 → **Network** → reload → click the first request (the page) → **Headers → Response Headers**. **Expected:** `x-frame-options: DENY`, `x-content-type-options: nosniff`, `referrer-policy: strict-origin-when-cross-origin`, `permissions-policy`, and `content-security-policy-report-only`. 📷
2. **Iframe test (TC-05):** on your computer, make a file `test.html` containing `<iframe src="LIVE-SITE-LINK" width="600" height="400"></iframe>` and open it. **Expected:** the frame stays empty, and the console says the site refused to be displayed in a frame because of `X-Frame-Options`. 📷
3. **Violation check:** keep the **Console** open and use every screen as administrator, teacher and parent: sign in and out, register, the dashboard, every list, marking attendance, reports, **Print** and **Export CSV**. **Expected:** no console message starting with **"[Report Only] Refused to…"**. Copy any that appear into the bug report.
4. **Buttons:** **Log out** (on the "no school" or "waiting for access" screen) and **Print** (on a report) both work.
5. **Enforcing the policy.** Only when step 3 shows **no violations**: in `_headers`, change `Content-Security-Policy-Report-Only` to `Content-Security-Policy`, submit it through a pull request, and redeploy. Walk through every screen again. **Expected:** everything still works, and the response header is now `content-security-policy`. 📷

### What to record in the spreadsheet

| Field | BUG-010 | BUG-013 |
|---|---|---|
| Status | Open → **Fixed** → **Retest** → **Closed** if every step passes, or back to **Open** if any step fails | same |
| Fixed in | pull request number | pull request number |
| Retested by, date, link tested | your name, the date, the link | same |
| Evidence | the screenshots above | the screenshots above |

Suggested updates to the Test Cases sheet: TC-04, TC-05, TC-08 and TC-09 are re-run after deployment. TC-07 becomes **Pass** for the existing warning, with a screenshot of the dialog. TC-06 becomes **Pass** (see BUG-011).

---

## 7. Running the automated page-shell test

On a computer with Node.js, from the repository folder:

```
cd tests
npm install jsdom
node page_shell_test.js
```

The last line should read `ALL PAGE SHELL CHECKS PASSED`.
