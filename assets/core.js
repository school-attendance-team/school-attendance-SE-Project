/* =====================================================================
   CORE: database connection, login, menu, page router and small helpers
   ===================================================================== */
(function () {
  const App = (window.App = {
    sb: null,          // Supabase client (the connection to the database)
    session: null,
    profile: null,     // { id, email, full_name, role }
    teacher: null,     // teacher record if the user is a teacher
    parent: null,      // parent record if the user is a parent
    settings: { school_name: "My School", timezone: "Asia/Karachi", working_days: [1, 2, 3, 4, 5, 6], staff_start_time: "08:00", late_grace_minutes: 15, low_attendance_threshold: 75 },
    pages: {},
  });
  const DEFAULT_SETTINGS = { ...App.settings };   // used when nobody is signed in

  /* ------------------------------ helpers ------------------------------ */
  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  App.esc = esc;

  const pad = (n) => String(n).padStart(2, "0");
  // "today" is always the date in the SCHOOL's time zone (Settings), not the computer's.
  const fmtIn = (opts) => new Intl.DateTimeFormat("en-CA", { timeZone: App.settings.timezone || "Asia/Karachi", ...opts });
  App.todayStr = () => fmtIn({ year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  App.nowTime = () => fmtIn({ hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).replace("24:", "00:");
  App.monthStr = () => App.todayStr().slice(0, 7);
  App.dowOf = (s) => { const [y, m, d] = s.split("-").map(Number); const w = new Date(y, m - 1, d).getDay(); return w === 0 ? 7 : w; }; // 1=Mon … 7=Sun
  App.isWorkingDay = (s) => (App.settings.working_days || [1, 2, 3, 4, 5, 6]).includes(App.dowOf(s));
  App.addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
  App.addMonths = (m, k) => { const [y, mo] = m.split("-").map(Number); const t = new Date(y, mo - 1 + k, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; };
  App.daysInMonth = (m) => { const [y, mo] = m.split("-").map(Number); return new Date(y, mo, 0).getDate(); };
  App.firstName = () => (App.profile && (App.profile.full_name || "").split(" ")[0]) || "";
  App.DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  App.DAYS_SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  App.fmtTime = (t) => (t ? String(t).slice(0, 5) : "");
  App.fmtDate = (s) => {
    if (!s) return "";
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  };
  App.fmtMonth = (s) => {
    const [y, m] = s.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  };
  App.pctHtml = (p) => {
    if (p === null || p === undefined) return '<span class="muted">—</span>';
    const n = Number(p);
    const cls = n >= 90 ? "good" : n >= App.settings.low_attendance_threshold ? "mid" : "bad";
    return `<span class="pct ${cls}">${n.toFixed(1)}%</span>`;
  };
  App.statusBadge = (s, label) => {
    const map = { present: "green", absent: "red", late: "amber", leave: "violet", notice: "blue", admin: "violet", teacher: "blue", parent: "green", pending: "amber" };
    const text = label || (s === "leave" ? "On leave" : s ? s[0].toUpperCase() + s.slice(1) : "");
    return `<span class="badge ${map[s] || ""}">${esc(text)}</span>`;
  };
  App.pctBar = (p) => {
    if (p === null || p === undefined) return '<span class="muted">—</span>';
    const n = Math.max(0, Math.min(100, Number(p)));
    const col = n >= 90 ? "var(--green)" : n >= App.settings.low_attendance_threshold ? "var(--amber)" : "var(--red)";
    return `<div style="display:flex;align-items:center;gap:8px">${App.pctHtml(p)}<div class="bar" style="flex:1"><span style="width:${n}%;background:${col}"></span></div></div>`;
  };
  App.options = (list, selected, { value = "id", label = "name", placeholder } = {}) =>
    (placeholder !== undefined ? `<option value="">${esc(placeholder)}</option>` : "") +
    list.map((o) => `<option value="${esc(o[value])}" ${String(o[value]) === String(selected ?? "") ? "selected" : ""}>${esc(typeof label === "function" ? label(o) : o[label])}</option>`).join("");

  /** Unwraps a Supabase response and throws a friendly error if it failed. */
  App.q = async (promise) => {
    const { data, error } = await promise;
    if (error) throw error;
    return data;
  };
  App.errMsg = (e) => {
    const m = (e && (e.message || e.error_description)) || String(e);
    if (e && e.code === "23505") {
      if (/teachers_email/.test(m)) return "Another teacher already uses this email.";
      if (/parents_email/.test(m)) return "Another parent already uses this email.";
      if (/classes_name/.test(m)) return "A class with this name already exists.";
      if (/uq_students_class_roll/.test(m)) return "This roll number is already used in this class.";
      if (/student_attendance/.test(m)) return "Attendance for this student and date is already saved. Only the administrator can change it.";
      if (/teacher_attendance/.test(m)) return "Your attendance for today is already marked. Only the administrator can change it.";
      if (/absence_reasons/.test(m)) return "A reason was already sent for this day. Use the Edit button instead.";
      return "This record already exists (duplicate).";
    }
    if (e && e.code === "42501") return "You do not have permission to do this.";
    if (e && e.code === "23503") {
      if (/student_attendance_class_id/.test(m)) return "This class has attendance records, so it cannot be deleted. Remove its students (or their attendance) first.";
      return "This record is linked to other data and cannot be removed.";
    }
    if (/Failed to fetch|NetworkError/i.test(m)) return "Cannot reach the database. Check your internet connection and config.js.";
    return m;
  };

  App.toast = (msg, type = "") => {
    const t = document.createElement("div");
    t.className = "toast " + type;
    t.textContent = msg;
    document.getElementById("toast-root").appendChild(t);
    setTimeout(() => t.remove(), type === "err" ? 6000 : 3000);
  };

  /* ------------------------------ modals ------------------------------ */
  App.closeModal = () => { document.getElementById("modal-root").innerHTML = ""; };
  App.modal = ({ title, body, foot = "", size = "" }) => {
    const root = document.getElementById("modal-root");
    root.innerHTML = `
      <div class="modal-bg">
        <div class="modal ${size}" role="dialog" aria-modal="true">
          <div class="modal-head"><h2>${esc(title)}</h2><button class="x-btn" data-close aria-label="Close">×</button></div>
          <div class="modal-body">${body}</div>
          ${foot ? `<div class="modal-foot">${foot}</div>` : ""}
        </div>
      </div>`;
    root.querySelectorAll("[data-close]").forEach((b) => (b.onclick = App.closeModal));
    return root.querySelector(".modal");
  };

  App.confirm = (message, { okText = "Delete", danger = true } = {}) =>
    new Promise((resolve) => {
      const m = App.modal({
        title: "Please confirm", size: "sm",
        body: `<p style="margin:0">${esc(message)}</p>`,
        foot: `<button class="btn" data-no>Cancel</button><button class="btn ${danger ? "btn-primary" : "btn-primary"}" data-yes style="${danger ? "background:var(--red);border-color:var(--red)" : ""}">${esc(okText)}</button>`,
      });
      m.querySelector("[data-yes]").onclick = () => { App.closeModal(); resolve(true); };
      m.querySelector("[data-no]").onclick = () => { App.closeModal(); resolve(false); };
      m.querySelector("[data-close]").onclick = () => { App.closeModal(); resolve(false); };
    });

  /**
   * Form in a popup.
   * fields: [{ name, label, type: text|email|date|time|number|select|textarea|checkbox|days, options, required, full, placeholder, help }]
   */
  App.formModal = ({ title, fields, values = {}, submitText = "Save", onSubmit }) => {
    const input = (f) => {
      const v = values[f.name] ?? f.default ?? "";
      const req = f.required ? "required" : "";
      const ph = f.placeholder ? `placeholder="${esc(f.placeholder)}"` : "";
      if (f.type === "select")
        return `<select name="${f.name}" ${req}>${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
      if (f.type === "textarea") return `<textarea name="${f.name}" ${req} ${ph}>${esc(v)}</textarea>`;
      if (f.type === "checkbox") return `<label class="check"><input type="checkbox" name="${f.name}" ${v ? "checked" : ""}> ${esc(f.checkLabel || "")}</label>`;
      if (f.type === "checklist") {
        const sel = Array.isArray(v) ? v.map(String) : [];
        return `<div class="checklist">${f.options.length ? f.options.map((o) => `<label><input type="checkbox" name="${f.name}" value="${esc(o.value)}" ${sel.includes(String(o.value)) ? "checked" : ""}> ${esc(o.label)}</label>`).join("") : '<span class="muted small">Nothing to choose from yet.</span>'}</div>`;
      }
      if (f.type === "days") {
        const sel = Array.isArray(v) ? v.map(Number) : [];
        return `<div class="days-pick">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<label><input type="checkbox" name="${f.name}" value="${d}" ${sel.includes(d) ? "checked" : ""}> ${App.DAYS_SHORT[d]}</label>`).join("")}</div>`;
      }
      const val = f.type === "time" ? App.fmtTime(v) : v;
      return `<input type="${f.type || "text"}" name="${f.name}" value="${esc(val)}" ${req} ${ph} ${f.type === "number" ? 'step="any"' : ""}>`;
    };
    const m = App.modal({
      title,
      body: `<form class="form-grid" novalidate>
        ${fields.map((f) => `<label class="field ${f.full || f.type === "textarea" || f.type === "days" || f.type === "checklist" ? "full" : ""}">${esc(f.label)}${f.required ? " *" : ""}${input(f)}${f.help ? `<span class="small muted" style="font-weight:400">${esc(f.help)}</span>` : ""}</label>`).join("")}
        <div class="full form-error"></div>
        <button type="submit" hidden></button>
      </form>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-submit>${esc(submitText)}</button>`,
    });
    m.querySelector("[data-close]").onclick = App.closeModal;
    const form = m.querySelector("form");
    const btn = m.querySelector("[data-submit]");
    const submit = async (e) => {
      e && e.preventDefault();
      const out = {};
      const errBox = m.querySelector(".form-error");
      errBox.innerHTML = "";
      for (const f of fields) {
        if (f.type === "checkbox") out[f.name] = form.elements[f.name].checked;
        else if (f.type === "days") out[f.name] = [...form.querySelectorAll(`input[name="${f.name}"]:checked`)].map((i) => Number(i.value));
        else if (f.type === "checklist") out[f.name] = [...form.querySelectorAll(`input[name="${f.name}"]:checked`)].map((i) => i.value);
        else {
          const raw = form.elements[f.name].value.trim();
          out[f.name] = raw === "" ? null : raw;
        }
        const empty = out[f.name] === null || (Array.isArray(out[f.name]) && !out[f.name].length && f.type !== "checklist");
        if (f.required && empty) { errBox.innerHTML = `<div class="notice err">"${esc(f.label)}" is required.</div>`; return; }
        if (f.type === "email" && out[f.name] && !/^\S+@\S+\.\S+$/.test(out[f.name])) { errBox.innerHTML = `<div class="notice err">Please enter a valid email address.</div>`; return; }
      }
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        await onSubmit(out);
        App.closeModal();
      } catch (err) {
        errBox.innerHTML = `<div class="notice err">${esc(App.errMsg(err))}</div>`;
        btn.disabled = false; btn.textContent = submitText;
      }
    };
    form.onsubmit = submit;
    btn.onclick = submit;
    const first = form.querySelector("input,select,textarea");
    if (first) first.focus();
    return m;
  };

  /* ------------------------------ export ------------------------------ */
  App.downloadCSV = (filename, rows) => {
    const csv = rows.map((r) => r.map((c) => {
      const s = String(c ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(",")).join("\r\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename.replace(/[^\w.-]+/g, "_");
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  /** Very small CSV reader for imports (handles quotes and commas). */
  App.parseCSV = (text) => {
    const rows = []; let row = [], cell = "", q = false;
    text = text.replace(/^﻿/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ""));
  };

  App.printHeader = (title, sub = "") =>
    `<div class="print-only" style="margin-bottom:14px"><h1>${esc(App.settings.school_name)}</h1><h2 style="margin-top:6px">${esc(title)}</h2>${sub ? `<div class="muted">${esc(sub)}</div>` : ""}</div>`;

  /* ------------------------------ icons ------------------------------ */
  const I = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  App.icons = {
    home: I('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>'),
    users: I('<circle cx="9" cy="8" r="4"/><path d="M1 21c0-4 4-6 8-6s8 2 8 6"/><path d="M17 4a4 4 0 010 8M23 21c0-3-2-5-5-6"/>'),
    teacher: I('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
    classes: I('<path d="M4 19V5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M8 7h8M8 11h6"/>'),
    subjects: I('<path d="M12 2l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5M3 17l9 5 9-5"/>'),
    calendar: I('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
    check: I('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>'),
    clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>'),
    chart: I('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>'),
    key: I('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>'),
    gear: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
    parent: I('<circle cx="9" cy="7" r="3.5"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><circle cx="18" cy="10" r="2.5"/><path d="M16.5 15.3c3 .3 5.5 1.9 5.5 5.2"/>'),
    note: I('<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z"/><path d="M9 8h6M9 12h6"/>'),
    user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>'),
    menu: I('<path d="M3 6h18M3 12h18M3 18h18"/>'),
    logo: '<svg viewBox="0 0 64 64" width="22" height="22"><path d="M32 14 8 26l24 12 20-10v14h4V26L32 14zm-14 22v8c0 4 6 8 14 8s14-4 14-8v-8l-14 7-14-7z" fill="white"/></svg>',
  };

  /* ------------------------------ menus ------------------------------ */
  const MENUS = {
    admin: [
      ["dashboard", "Dashboard", "home"],
      ["#People"],
      ["classes", "Classes", "classes"],
      ["teachers", "Teachers", "teacher"],
      ["students", "Students", "users"],
      ["parents", "Parents", "parent"],
      ["#Attendance"],
      ["attendance", "Student Attendance", "check"],
      ["teacher-attendance", "Teacher Attendance", "clock"],
      ["leaves", "Teacher Leaves", "calendar"],
      ["absences", "Absence Reasons", "note"],
      ["#Progress"],
      ["progress", "Progress & Reports", "chart"],
      ["#System"],
      ["users", "User Accounts", "key"],
      ["settings", "Settings", "gear"],
    ],
    teacher: [
      ["dashboard", "Dashboard", "home"],
      ["attendance", "Mark Student Attendance", "check"],
      ["progress", "Class History", "chart"],
      ["absences", "Absence Reasons", "note"],
      ["#Me"],
      ["my-attendance", "My Attendance", "clock"],
      ["leave", "My Leave", "calendar"],
    ],
    parent: [
      ["dashboard", "My Children", "home"],
      ["child", "Attendance Progress", "chart"],
      ["absences", "Absence Reasons", "note"],
    ],
  };

  /** Register a page. roles = which roles may open it. */
  App.page = (name, def) => { App.pages[name] = def; };

  /* ------------------------------ startup ------------------------------ */
  App.start = async () => {
    const cfg = window.APP_CONFIG || {};
    if (!cfg.SUPABASE_URL || /PASTE_/.test(cfg.SUPABASE_URL) || !cfg.SUPABASE_KEY || /PASTE_/.test(cfg.SUPABASE_KEY)) {
      return renderSetupNeeded();
    }
    App.sb = window.supabase.createClient(cfg.SUPABASE_URL.trim().replace(/\/+$/, ""), cfg.SUPABASE_KEY.trim());
    // (the school's settings are loaded after sign-in, because every school has its own)

    let recovering = /type=recovery/.test(location.hash);
    App.sb.auth.onAuthStateChange((event, session) => {
      // run outside the callback (recommended by Supabase)
      setTimeout(() => {
        if (event === "PASSWORD_RECOVERY") { recovering = true; return renderAuth("newpass"); }
        if (recovering && event !== "SIGNED_OUT") return renderAuth("newpass");
        if (event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "SIGNED_OUT") {
          if ((App.session && App.session.user.id) === (session && session.user.id) && event === "SIGNED_IN" && App.profile) return;
          App.session = session;
          boot();
        }
      }, 0);
    });
    window.addEventListener("hashchange", () => { if (App.profile && App.profile.role !== "pending") route(); });
  };

  /** Loads the settings of the school the signed-in user belongs to (table "schools"). */
  async function loadSettings() {
    if (!App.profile || !App.profile.school_id) {
      App.settings = { ...DEFAULT_SETTINGS };
      document.title = "Attendance System";
      return;
    }
    try {
      const sc = await App.q(App.sb.from("schools").select("*").eq("id", App.profile.school_id).maybeSingle());
      if (sc) App.settings = { ...sc, school_name: sc.name };
    } catch (e) {
      console.warn("Could not load school settings", e);
      App.settingsError = e;
    }
    document.title = App.settings.school_name + " – Attendance";
  }
  App.loadSettings = loadSettings;

  async function boot() {
    if (!App.session) { App.profile = null; App.teacher = null; App.parent = null; await loadSettings(); return renderAuth("login"); }
    const uid = App.session.user.id;
    try {
      App.profile = await App.q(App.sb.from("profiles").select("*").eq("id", uid).maybeSingle());
    } catch (e) {
      return renderFatal("Could not load your account. Did you run the database setup SQL?", e);
    }
    if (!App.profile) return renderFatal("Your account has no profile. Please make sure the database setup SQL was run BEFORE you registered, then register again with a different email.");
    App.teacher = null; App.parent = null;
    // CONDITION: signed in, but not (yet) part of any school -> offer "create a school" / "wait to be added"
    if (!App.profile.school_id) { await loadSettings(); return renderNoSchool(); }
    if (App.profile.role === "teacher") {
      App.teacher = await App.q(App.sb.from("teachers").select("*").eq("profile_id", uid).maybeSingle()).catch(() => null);
    }
    if (App.profile.role === "parent") {
      App.parent = await App.q(App.sb.from("parents").select("*").eq("profile_id", uid).maybeSingle()).catch(() => null);
    }
    await loadSettings();
    if (App.profile.role === "pending") return renderPending();
    renderShell();
    if (!location.hash || location.hash.length < 3 || /access_token|type=/.test(location.hash)) location.hash = "#/dashboard";
    route();
  }
  App.reboot = boot;

  App.here = () => (location.protocol.startsWith("http") ? location.origin + location.pathname : undefined);
  App.logout = async () => { await App.sb.auth.signOut(); location.hash = ""; };

  /* ------------------------------ shell & router ------------------------------ */
  function renderShell() {
    const role = App.profile.role;
    const nav = MENUS[role].map((m) =>
      m[0].startsWith("#") ? `<div class="nav-section">${esc(m[0].slice(1))}</div>`
        : `<a href="#/${m[0]}" data-page="${m[0]}">${App.icons[m[2]]}<span>${esc(m[1])}</span></a>`).join("");
    document.getElementById("app").innerHTML = `
      <div class="shell">
        <aside class="sidebar">
          <div class="brand"><div class="brand-logo">${App.icons.logo}</div>
            <div><div class="brand-name">${esc(App.settings.school_name)}</div><div class="brand-sub">Attendance System</div></div></div>
          <nav class="nav">${nav}</nav>
          <div class="sidebar-foot">
            <div class="who">${esc(App.profile.full_name || App.profile.email)}</div>
            <div class="role-pill">${esc(role)}</div><br>
            <button class="btn btn-sm" id="logout-btn" style="background:transparent;color:#fff;border-color:rgba(255,255,255,.25)">Log out</button>
          </div>
        </aside>
        <div class="main">
          <div class="topbar"><button class="btn btn-sm" id="menu-btn" aria-label="Menu">${App.icons.menu.replace("<svg", '<svg width="18" height="18"')}</button><strong>${esc(App.settings.school_name)}</strong></div>
          <main class="content" id="content"></main>
        </div>
      </div>`;
    document.getElementById("logout-btn").onclick = App.logout;
    const shell = document.querySelector(".shell");
    document.getElementById("menu-btn").onclick = () => shell.classList.toggle("nav-open");
    shell.addEventListener("click", (e) => {
      if (shell.classList.contains("nav-open") && (e.target.closest(".nav a") || !e.target.closest(".sidebar,#menu-btn"))) shell.classList.remove("nav-open");
    });
  }

  App.params = () => {
    const [, query = ""] = location.hash.split("?");
    return Object.fromEntries(new URLSearchParams(query));
  };
  App.go = (page, params) => {
    const qs = params ? "?" + new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== "")).toString() : "";
    const target = `#/${page}${qs}`;
    if (location.hash === target) route(); else location.hash = target;
  };

  let routeToken = 0;
  async function route() {
    const name = (location.hash.replace(/^#\/?/, "").split("?")[0] || "dashboard");
    const def = App.pages[name];
    const el = document.getElementById("content");
    if (!el) return;
    document.querySelectorAll(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.page === name));
    if (!def || !def.roles.includes(App.profile.role)) {
      el.innerHTML = `<div class="card card-pad"><h2>Page not available</h2><p class="muted">This page does not exist or your role cannot open it.</p><a class="btn" href="#/dashboard">Go to dashboard</a></div>`;
      return;
    }
    const token = ++routeToken;
    el.onclick = null; el.onchange = null; el.oninput = null;   // never keep handlers from the previous page
    el.innerHTML = `<div class="muted">Loading…</div>`;
    try {
      await def.render(el, App.params(), () => token !== routeToken);
    } catch (e) {
      console.error(e);
      if (token === routeToken) el.innerHTML = `<div class="notice err">Something went wrong: ${esc(App.errMsg(e))}</div>`;
    }
    window.scrollTo(0, 0);
  }
  App.route = route;

  /* ------------------------------ screens ------------------------------ */
  function renderSetupNeeded() {
    document.getElementById("app").innerHTML = `
      <div class="card setup-box">
        <h1>Almost ready! 👋</h1>
        <p>The app is not connected to a database yet. Do this once:</p>
        <ol>
          <li>Create a free project on <b>supabase.com</b>.</li>
          <li>In Supabase open <b>SQL Editor</b>, paste the file <code>database/1-setup-database.sql</code> and click <b>Run</b>.</li>
          <li>In Supabase open <b>Project Settings → API Keys</b> and copy the <b>Project URL</b> and the <b>publishable (anon) key</b>.</li>
          <li>Open the file <code>config.js</code> (in this folder) with Notepad, paste both values, save.</li>
          <li>Refresh this page.</li>
        </ol>
        <p class="muted">Full step-by-step instructions are in <b>START-HERE.html</b>.</p>
      </div>`;
  }

  function renderFatal(msg, e) {
    document.getElementById("app").innerHTML = `
      <div class="card setup-box"><h1>Problem</h1><div class="notice err" style="margin:14px 0">${esc(msg)}${e ? "<br><small>" + esc(App.errMsg(e)) + "</small>" : ""}</div>
      <button class="btn" onclick="App.logout()">Log out</button> <button class="btn" onclick="location.reload()">Try again</button></div>`;
  }

  function renderPending() {
    document.getElementById("app").innerHTML = `
      <div class="card setup-box">
        <h1>Account waiting for access</h1>
        <p>Hello <b>${esc(App.profile.full_name || "")}</b>, you are registered as <code>${esc(App.profile.email)}</code>.</p>
        <div class="notice warn" style="margin:14px 0">Your account is in <b>${esc(App.settings.school_name)}</b> but does not have a role yet. Please ask the school administrator to add you as a
        <b>Teacher</b> or <b>Parent</b> using exactly this email address. Your dashboard will then appear automatically.</div>
        <button class="btn btn-primary" id="pend-refresh">Check again</button> <button class="btn" onclick="App.logout()">Log out</button>
      </div>`;
    document.getElementById("pend-refresh").onclick = boot;
  }

  /** Signed in, but this account is not part of a school yet. */
  function renderNoSchool() {
    document.getElementById("app").innerHTML = `
      <div class="card setup-box">
        <h1>Welcome, ${esc(App.profile.full_name || "")} 👋</h1>
        <p>Your account <code>${esc(App.profile.email)}</code> is not part of a school yet. What would you like to do?</p>
        <div class="choice-grid">
          <div class="choice">
            <h3>I am a teacher or parent</h3>
            <p class="muted small">Ask your school's administrator to add you with <b>exactly this email address</b>. Then press the button – your dashboard appears.</p>
            <button class="btn btn-primary" id="ns-refresh">Check again</button>
          </div>
          <div class="choice">
            <h3>I want to register a school</h3>
            <form id="ns-form" class="stack" novalidate>
              <label class="field">School name<input name="school_name" required maxlength="120" autocomplete="organization"></label>
              <button class="btn btn-primary" type="submit">Create my school</button>
              <div class="ns-msg"></div>
            </form>
          </div>
        </div>
        <div style="margin-top:18px"><button class="btn" onclick="App.logout()">Log out</button></div>
      </div>`;
    document.getElementById("ns-refresh").onclick = boot;
    const f = document.getElementById("ns-form");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const name = f.elements.school_name.value.trim();
      const msg = f.querySelector(".ns-msg");
      if (!name) { msg.innerHTML = `<div class="notice err">Please enter the school name.</div>`; return; }
      const btn = f.querySelector("button"); btn.disabled = true;
      try {
        await App.q(App.sb.rpc("create_school", { p_name: name }));
        App.toast("School created", "ok");
        boot();
      } catch (err) {
        msg.innerHTML = `<div class="notice err">${esc(App.errMsg(err))}</div>`;
        btn.disabled = false;
      }
    };
  }

  /**
   * Login page. mode =
   *   login   - sign in (everybody: admins, teachers, parents)
   *   school  - REGISTER A NEW SCHOOL (creates the school + its administrator)
   *   join    - create an account for a teacher / parent whose school already added them
   *   forgot / newpass - password reset
   */
  function renderAuth(mode) {
    const titles = { login: "Welcome back", school: "Register your school", join: "Join your school", forgot: "Reset password", newpass: "Choose a new password" };
    const subs = {
      login: "Sign in to your school's attendance system.",
      school: "Create a new school. You become its Administrator.",
      join: "For teachers and parents whose school has already added them.",
    };
    const tabMode = ["login", "school", "join"].includes(mode);
    const tabs = tabMode ? `<div class="auth-tabs">${[["login", "Sign in"], ["school", "Register a school"], ["join", "Join my school"]]
      .map(([m, t]) => `<button type="button" data-mode="${m}" class="${m === mode ? "active" : ""}">${t}</button>`).join("")}</div>` : "";
    const pass = (autoc) => `<label class="field">Password (min. 6 characters)<input type="password" name="password" required minlength="6" autocomplete="${autoc}"></label>`;
    let form = "";
    if (mode === "login") form = `
      <label class="field">Email<input type="email" name="email" required autocomplete="email"></label>
      <label class="field">Password<input type="password" name="password" required autocomplete="current-password"></label>
      <button class="btn btn-primary btn-block" type="submit">Sign in</button>
      <div class="small muted"><a href="#" data-mode="forgot">Forgot password?</a></div>
      <div class="notice small">New here? <a href="#" data-mode="school"><b>Register your school</b></a>. Already added by your school as a teacher or parent? <a href="#" data-mode="join"><b>Create your account</b></a>.</div>`;
    if (mode === "school") form = `
      <label class="field">School name<input name="school_name" required maxlength="120" autocomplete="organization"></label>
      <label class="field">Your full name<input name="full_name" required autocomplete="name"></label>
      <label class="field">Your email<input type="email" name="email" required autocomplete="email"></label>
      ${pass("new-password")}
      <button class="btn btn-primary btn-block" type="submit">Create school &amp; account</button>
      <div class="notice small">You will be the <b>Administrator</b> of this school and can then add classes, teachers, students and parents. Every school's data is completely private.</div>
      <div class="small muted">Already registered? <a href="#" data-mode="login">Sign in</a></div>`;
    if (mode === "join") form = `
      <label class="field">Your full name<input name="full_name" required autocomplete="name"></label>
      <label class="field">Email<input type="email" name="email" required autocomplete="email"></label>
      ${pass("new-password")}
      <button class="btn btn-primary btn-block" type="submit">Create account</button>
      <div class="notice small">Use the <b>same email</b> your school saved for you – you will then land in your school automatically. If your school has not added you yet, you can still register and sign in later once they have.</div>
      <div class="small muted">Already registered? <a href="#" data-mode="login">Sign in</a></div>`;
    if (mode === "forgot") form = `
      <label class="field">Email<input type="email" name="email" required></label>
      <button class="btn btn-primary btn-block" type="submit">Send reset link</button>
      <div class="small muted"><a href="#" data-mode="login">Back to sign in</a></div>`;
    if (mode === "newpass") form = `
      <label class="field">New password<input type="password" name="password" required minlength="6" autocomplete="new-password"></label>
      <button class="btn btn-primary btn-block" type="submit">Save new password</button>`;

    document.getElementById("app").innerHTML = `
      <div class="auth-wrap">
        <div class="auth-side">
          <div style="display:flex;align-items:center;gap:10px"><div class="brand-logo">${App.icons.logo}</div><b>Attendance System</b></div>
          <div>
            <h1>Attendance for every school</h1>
            <ul><li>Register your school in a minute – no setup by us</li><li>Class incharge teachers mark daily student attendance</li><li>Teachers mark their own attendance and apply for leave</li><li>Parents follow their children's attendance and send absence reasons</li><li>Each school only ever sees its own data</li></ul>
          </div>
          <div class="small" style="opacity:.6">© ${new Date().getFullYear()} Attendance System</div>
        </div>
        <div class="auth-form">
          <div class="auth-card">
            ${tabs}
            <h2>${titles[mode]}</h2>
            <div class="muted small">${esc(subs[mode] || "")}</div>
            <form novalidate>${form}<div class="auth-msg"></div></form>
          </div>
        </div>
      </div>`;
    const f = document.querySelector(".auth-card form");
    const msg = f.querySelector(".auth-msg");
    document.querySelectorAll("[data-mode]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); renderAuth(a.dataset.mode); }));
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const btn = f.querySelector("button[type=submit]");
      const show = (html, cls = "err") => (msg.innerHTML = `<div class="notice ${cls}">${html}</div>`);
      if (v.email !== undefined && !/^\S+@\S+\.\S+$/.test(v.email.trim())) return show("Please enter a valid email.");
      if (v.password !== undefined && v.password.length < 6) return show("Password must be at least 6 characters.");
      if ((mode === "school" || mode === "join") && !v.full_name.trim()) return show("Please enter your name.");
      if (mode === "school" && !v.school_name.trim()) return show("Please enter the name of your school.");
      btn.disabled = true;
      try {
        if (mode === "login") {
          const { error } = await App.sb.auth.signInWithPassword({ email: v.email.trim(), password: v.password });
          if (error) throw error;
        } else if (mode === "school" || mode === "join") {
          // intent tells the database what to do: create a new school, or join the school that listed this email
          const meta = mode === "school"
            ? { full_name: v.full_name.trim(), intent: "create_school", school_name: v.school_name.trim() }
            : { full_name: v.full_name.trim(), intent: "join" };
          const { data, error } = await App.sb.auth.signUp({
            email: v.email.trim(), password: v.password,
            options: { data: meta, emailRedirectTo: App.here() },
          });
          if (error) throw error;
          if (data.user && data.user.identities && data.user.identities.length === 0) throw new Error("User already registered");
          if (!data.session) {
            show(mode === "school"
              ? "Your school was created! Please open the confirmation email we sent you, click the link, then sign in here."
              : "Account created! Please open the confirmation email we sent you, click the link, then sign in here.", "ok");
            btn.disabled = false;
          }
        } else if (mode === "forgot") {
          const { error } = await App.sb.auth.resetPasswordForEmail(v.email.trim(), { redirectTo: App.here() });
          if (error) throw error;
          show("If this email is registered, a reset link has been sent. Check your inbox.", "ok");
          btn.disabled = false;
        } else if (mode === "newpass") {
          const { error } = await App.sb.auth.updateUser({ password: v.password });
          if (error) throw error;
          history.replaceState(null, "", location.pathname + "#/dashboard");
          App.toast("Password changed", "ok");
          location.reload();
        }
      } catch (err) {
        let m = App.errMsg(err);
        if (/Invalid login credentials/i.test(m)) m = "Wrong email or password.";
        if (/Email not confirmed/i.test(m)) m = "Please confirm your email first (check your inbox), or turn off email confirmation in Supabase.";
        if (/already registered/i.test(m)) m = "This email already has an account. Please sign in.";
        if (/Database error saving new user/i.test(m)) m = "Registration failed on the database side. Make sure BOTH database files (1-setup-database.sql and 3-multi-school-upgrade.sql) were run.";
        show(esc(m));
        btn.disabled = false;
      }
    };
  }
})();
