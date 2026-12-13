# Section 12 — Automated Testing & CI

## 1. Workflow Configuration
- **Repository:** `school-attendance-team/school-attendance-SE-Project`
- **Test Branch:** `shehmabaloch-blip-patch-5` (Pull Request #27 kept unmerged so `main` remains protected)
- **CI Workflow:** GitHub Actions workflow under `.github/workflows` running automated build/check verification on pushes/pull requests.

## 2. Deliberately Failed Run Evidence
- **Run ID / Link:** `49147314270` (`https://github.com/school-attendance-team/school-attendance-SE-Project/actions/runs/49147314270`)
- **Screenshot:** <img width="1600" height="810" alt="image" src="https://github.com/user-attachments/assets/408a3640-338b-4e15-ac9d-2cddc09c9885" />


## 3. Why It Failed
- A syntax error was introduced in `config.js` (an extra `{` on `window.APP_CONFIG`) on branch `shehmabaloch-blip-patch-5` to verify that the CI pipeline catches broken code before merging into `main`.

## 4. Corrected / Passing Run Evidence
- **Fix Applied:** Removed the extra `{` in `config.js` on `shehmabaloch-blip-patch-5` and pushed the fix to trigger a fresh CI run.
- **Run ID / Link:** `49149413509` (`https://github.com/school-attendance-team/school-attendance-SE-Project/actions/runs/49149413509`)
- **Result:** Workflow passed (`Success`).
- **Screenshot:** <img width="703" height="242" alt="image" src="https://github.com/user-attachments/assets/cf1bc7b6-799c-4ed1-b1d9-784b2c5c9946" />
  
