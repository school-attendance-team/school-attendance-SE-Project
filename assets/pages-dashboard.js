/* =====================================================================
   DASHBOARDS – one for each role
   ===================================================================== */
(function () {
  const { esc } = App;
  const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
  const statCard = (label, value, hint = "") =>
    `<div class="card stat"><div class="label">${esc(label)}</div><div class="value">${value}</div>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;

  App.page("dashboard", {
    roles: ["admin", "teacher", "parent"],
    render: async (el, p, stale) => {
      const r = App.profile.role;
      if (r === "admin") return adminDash(el, stale);
      if (r === "teacher") return teacherDash(el, stale);
      return App.pages["parent-home"].render(el, p, stale);
    },
  });

  function classTable(rows, today, canMark) {
    if (!rows.length) return `<div class="empty">No classes yet.</div>`;
    return `<div class="table-wrap"><table>
      <thead><tr><th>Class</th><th>Incharge</th><th class="num">Students</th><th>Today</th><th class="num">Present</th><th class="num">Absent</th><th class="num">No reason</th>${canMark ? "<th></th>" : ""}</tr></thead>
      <tbody>${rows.map((c) => {
        const state = c.total_students === 0 ? '<span class="badge">No students</span>'
          : c.marked === 0 ? '<span class="badge red">Not taken</span>'
          : c.marked < c.total_students ? `<span class="badge amber">Partial ${c.marked}/${c.total_students}</span>`
          : '<span class="badge green">Done</span>';
        return `<tr><td><b>${esc(c.class_name)}</b></td><td>${esc(c.incharge || "—")}</td><td class="num">${c.total_students}</td><td>${state}</td>
          <td class="num">${c.present + c.late}</td><td class="num">${c.absent}</td><td class="num">${c.reasons_missing || 0}</td>
          ${canMark ? `<td class="actions"><a class="btn btn-sm" href="#/attendance?class=${c.class_id}">${c.marked ? "Open" : "Mark attendance"}</a></td>` : ""}</tr>`;
      }).join("")}</tbody></table></div>`;
  }

  function lowTable(rows) {
    if (!rows.length) return `<div class="empty">No student is below ${App.settings.low_attendance_threshold}% this month 🎉</div>`;
    return `<div class="table-wrap"><table><thead><tr><th>Student</th><th>Class</th><th class="num">Days</th><th class="num">Attendance</th></tr></thead>
      <tbody>${rows.slice(0, 10).map((s) => `<tr><td><a href="#/progress?tab=students&class=${s.class_id}&student=${s.student_id}">${esc(s.full_name)}</a></td><td>${esc(s.class_name)}</td><td class="num">${s.total}</td><td class="num">${App.pctHtml(s.percentage)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  async function adminDash(el, stale) {
    const today = App.todayStr();
    const [st, classes, low, leaves] = await Promise.all([
      App.q(App.sb.rpc("admin_dashboard", { p_date: today })),
      App.q(App.sb.rpc("class_today", { p_date: today })),
      App.q(App.sb.rpc("low_attendance_students", { p_month: today })),
      App.q(App.sb.from("teacher_leaves").select("from_date, to_date, reason, teachers(full_name)").gte("to_date", today).order("from_date").limit(6)),
    ]);
    if (stale()) return;
    const pct = st.students_marked ? ((st.students_present / st.students_marked) * 100).toFixed(1) + "%" : "—";
    const empty = !st.classes || !st.teachers || !st.students;
    el.innerHTML = `
      <div class="page-head"><div><h1>${greeting()}, ${esc(App.firstName())}</h1><p class="muted">${App.fmtDate(today)} · Administrator</p></div></div>
      ${!st.working_day ? `<div class="notice" style="margin-bottom:14px">Today is not a working day (see Settings).</div>` : ""}
      ${st.pending_users ? `<div class="notice warn" style="margin-bottom:14px"><b>${st.pending_users}</b> registered account(s) have no role. <a href="#/users">Review →</a></div>` : ""}
      ${st.absent_no_reason ? `<div class="notice warn" style="margin-bottom:14px"><b>${st.absent_no_reason}</b> student(s) absent today without a reason from the parents. <a href="#/absences?only=missing">See list →</a></div>` : ""}
      ${empty ? `<div class="card card-pad" style="margin-bottom:18px"><h2>Getting started</h2><p class="muted small">Set up in this order:</p>
        <ol style="line-height:2;margin:0"><li><a href="#/settings">Settings</a> – school name, working days</li><li><a href="#/teachers">Teachers</a> – add each teacher with an email</li>
        <li><a href="#/classes">Classes</a> – create classes and choose the incharge teacher</li><li><a href="#/students">Students</a> – add students (and a parent email for each)</li>
        <li>Send the website link. Teachers and parents <b>register with the same email</b> you entered.</li></ol></div>` : ""}
      <div class="stats">
        ${statCard("Students", st.students, `${st.classes} classes`)}
        ${statCard("Teachers", st.teachers)}
        ${statCard("Students present today", pct, `${st.students_present} present · ${st.students_absent} absent`)}
        ${statCard("Classes not marked yet", st.classes_pending, st.working_day ? "today" : "")}
        ${statCard("Teachers present", `${st.teachers_present}`, `${st.teachers_on_leave} on leave · ${st.teachers_absent} absent${st.teachers_unmarked ? ` · <a href="#/teacher-attendance">${st.teachers_unmarked} not marked</a>` : ""}`)}
      </div>
      <div class="grid" style="grid-template-columns:1.6fr 1fr">
        <div class="card"><div class="card-head"><h2>Today by class</h2><a class="btn btn-sm" href="#/progress">Progress</a></div>${classTable(classes, today, true)}</div>
        <div class="stack">
          <div class="card"><div class="card-head"><h2>Upcoming teacher leave</h2><a class="btn btn-sm" href="#/leaves">All</a></div>
            ${leaves.length ? `<div class="table-wrap"><table><tbody>${leaves.map((l) => `<tr><td><b>${esc(l.teachers ? l.teachers.full_name : "")}</b><div class="small muted">${esc(l.reason)}</div></td>
              <td class="small">${App.fmtDate(l.from_date)}${l.to_date !== l.from_date ? " → " + App.fmtDate(l.to_date) : ""}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No leave planned.</div>`}</div>
          <div class="card"><div class="card-head"><h2>Low attendance this month</h2><span class="muted small">below ${App.settings.low_attendance_threshold}%</span></div>${lowTable(low)}</div>
        </div>
      </div>`;
  }

  async function teacherDash(el, stale) {
    const t = App.teacher, today = App.todayStr();
    if (!t) { el.innerHTML = `<div class="notice warn">Your teacher record was not found. Please contact the administrator.</div>`; return; }
    const [classes, mine, low, leaves, report] = await Promise.all([
      App.q(App.sb.rpc("class_today", { p_date: today })),
      App.q(App.sb.from("teacher_attendance").select("status, check_in").eq("teacher_id", t.id).eq("att_date", today).maybeSingle()),
      App.q(App.sb.rpc("low_attendance_students", { p_month: today })),
      App.q(App.sb.from("teacher_leaves").select("from_date, to_date, reason").eq("teacher_id", t.id).gte("to_date", today).order("from_date").limit(3)),
      App.q(App.sb.rpc("teacher_month_report", { p_month: today })),
    ]);
    if (stale()) return;
    const me = report.find((r) => r.teacher_id === t.id);
    const pending = classes.filter((c) => c.total_students > 0 && c.marked < c.total_students);
    el.innerHTML = `
      <div class="page-head"><div><h1>${greeting()}, ${esc(App.firstName())}</h1><p class="muted">${App.fmtDate(today)} · Teacher</p></div></div>
      ${mine ? `<div class="notice ok" style="margin-bottom:14px">✔ You are marked ${App.statusBadge(mine.status)} today${mine.check_in ? " at " + App.fmtTime(mine.check_in) : ""}.</div>`
        : `<div class="card card-pad" style="margin-bottom:14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div style="flex:1"><h2>You have not marked your attendance today</h2></div><a class="btn btn-primary" href="#/my-attendance">Mark my attendance</a></div>`}
      ${pending.length ? `<div class="notice warn" style="margin-bottom:14px">Student attendance is still pending for: <b>${pending.map((c) => esc(c.class_name)).join(", ")}</b>. <a href="#/attendance">Mark now →</a></div>` : ""}
      <div class="stats">
        ${statCard("My classes", classes.length)}
        ${statCard("My attendance this month", me && me.percentage !== null ? App.pctHtml(me.percentage) : "—", me ? `${me.present + me.late} present · ${me.absent} absent · ${me.on_leave} leave` : "")}
        ${statCard("Absent today", classes.reduce((a, c) => a + c.absent, 0), "in my class")}
      </div>
      <div class="grid grid-2">
        <div class="card"><div class="card-head"><h2>My class today</h2></div>${classTable(classes, today, true)}</div>
        <div class="stack">
          <div class="card"><div class="card-head"><h2>My upcoming leave</h2><a class="btn btn-sm" href="#/leave">Apply</a></div>
            ${leaves.length ? `<div class="table-wrap"><table><tbody>${leaves.map((l) => `<tr><td>${App.fmtDate(l.from_date)}${l.to_date !== l.from_date ? " → " + App.fmtDate(l.to_date) : ""}<div class="small muted">${esc(l.reason)}</div></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No leave planned.</div>`}</div>
          <div class="card"><div class="card-head"><h2>Low attendance in my class</h2></div>${lowTable(low)}</div>
        </div>
      </div>`;
  }
})();
