/* =====================================================================
   PROGRESS – class / student / teacher attendance progress and history
   Admin sees everything. A teacher only gets the class he/she is incharge of
   (the database enforces this, not just the menu).
   ===================================================================== */
(function () {
  const { esc } = App;

  const monthNav = (month) => `
    <div class="month-nav">
      <button class="btn" id="m-prev" title="Previous month">‹</button>
      <label class="field">Month<input type="month" id="m" value="${month}" max="${App.monthStr()}"></label>
      <button class="btn" id="m-next" title="Next month" ${month >= App.monthStr() ? "disabled" : ""}>›</button>
    </div>`;
  const wireMonth = (root, go) => {
    root.querySelector("#m").onchange = (e) => e.target.value && go(e.target.value > App.monthStr() ? App.monthStr() : e.target.value);
    root.querySelector("#m-prev").onclick = () => go(App.addMonths(root.querySelector("#m").value, -1));
    root.querySelector("#m-next").onclick = () => go(App.addMonths(root.querySelector("#m").value, 1));
  };
  const statCard = (label, value, hint = "") =>
    `<div class="card stat"><div class="label">${esc(label)}</div><div class="value">${value}</div>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
  const pctOf = (p, l, a) => (p + l + a > 0 ? ((p + l) / (p + l + a)) * 100 : null);

  /* ----------------------------------------------------------------------
     One student's progress (used by admin, teacher AND parent)
     opts.parentMode = show the "send reason" buttons
     ---------------------------------------------------------------------- */
  App.renderStudentProgress = async (box, student, month, opts = {}) => {
    const start = `${month}-01`, end = `${month}-${String(App.daysInMonth(month)).padStart(2, "0")}`;
    const [yearRows, att, abs] = await Promise.all([
      App.q(App.sb.rpc("student_year_report", { p_student_id: student.id, p_year: Number(month.slice(0, 4)) })),
      App.q(App.sb.from("student_attendance").select("att_date, status").eq("student_id", student.id).gte("att_date", start).lte("att_date", end).order("att_date", { ascending: false })),
      App.q(App.sb.rpc("absences_report", { p_from: start, p_to: end, p_student_id: student.id })),
    ]);
    const cur = yearRows.find((r) => r.month.slice(0, 7) === month) || { present: 0, late: 0, absent: 0, percentage: null };
    const yp = yearRows.reduce((a, r) => a + r.present, 0), yl = yearRows.reduce((a, r) => a + r.late, 0), ya = yearRows.reduce((a, r) => a + r.absent, 0);
    const reasonOn = Object.fromEntries(abs.map((a) => [a.att_date, a.reason]));
    const rows = att.map((a) => ({ date: a.att_date, status: a.status }));
    abs.filter((a) => a.kind === "notice").forEach((a) => rows.push({ date: a.att_date, status: "notice" }));
    rows.sort((a, b) => b.date.localeCompare(a.date));

    const reasonCell = (r) => {
      const reason = reasonOn[r.date];
      if (r.status === "notice") return `${esc(reason)} <span class="small muted">(sent in advance)</span>`;
      if (r.status !== "absent") return '<span class="muted">—</span>';
      if (reason) return esc(reason);
      return opts.parentMode ? '<span class="badge amber">Reason needed</span>' : '<span class="badge amber">No reason yet</span>';
    };
    box.innerHTML = `
      <div class="stats">
        ${statCard(App.fmtMonth(month), App.pctHtml(cur.percentage), `${cur.present + cur.late + cur.absent} day(s) marked`)}
        ${statCard("Present", cur.present)}${statCard("Late", cur.late)}${statCard("Absent", cur.absent)}
        ${statCard("Whole year " + month.slice(0, 4), App.pctHtml(pctOf(yp, yl, ya)), `${yp + yl + ya} day(s) marked`)}
      </div>
      <div class="grid grid-2" style="grid-template-columns:1fr 1.3fr">
        <div class="card"><div class="card-head"><h2>Month by month · ${month.slice(0, 4)}</h2></div><div class="table-wrap"><table>
          <thead><tr><th>Month</th><th class="num">P</th><th class="num">L</th><th class="num">A</th><th class="num">%</th></tr></thead>
          <tbody>${yearRows.map((r) => `<tr style="${r.month.slice(0, 7) === month ? "background:var(--primary-soft)" : ""}">
            <td>${new Date(r.month + "T00:00").toLocaleDateString(undefined, { month: "short" })}</td><td class="num">${r.present}</td><td class="num">${r.late}</td><td class="num">${r.absent}</td><td class="num">${App.pctHtml(r.percentage)}</td></tr>`).join("")}</tbody></table></div></div>
        <div class="card"><div class="card-head"><h2>Daily record · ${App.fmtMonth(month)}</h2></div><div class="table-wrap">${rows.length ? `<table>
          <thead><tr><th>Date</th><th>Status</th><th>Reason for absence</th>${opts.parentMode ? "<th></th>" : ""}</tr></thead>
          <tbody>${rows.map((r) => `<tr><td>${App.fmtDate(r.date)}</td>
            <td>${r.status === "notice" ? App.statusBadge("notice", "Absence notice") : App.statusBadge(r.status)}</td><td>${reasonCell(r)}</td>
            ${opts.parentMode ? `<td class="actions">${r.status === "absent" || r.status === "notice" ? `<button class="btn btn-sm ${reasonOn[r.date] ? "" : "btn-primary"}" data-reason="${r.date}">${reasonOn[r.date] ? "Edit" : "Send reason"}</button>` : ""}</td>` : ""}</tr>`).join("")}</tbody></table>`
          : `<div class="empty">No attendance recorded in ${App.fmtMonth(month)}.</div>`}</div></div>
      </div>`;
    box.onclick = (e) => {
      const d = e.target.dataset.reason;
      if (d) App.reasonForm({ studentId: student.id, studentName: student.full_name, date: d, existing: reasonOn[d], onDone: opts.onChange || (() => App.route()) });
    };
  };

  /* ============================ PROGRESS PAGE ============================ */
  App.page("progress", {
    roles: ["admin", "teacher"],
    render: async (el, params, stale) => {
      const isAdmin = App.profile.role === "admin";
      let tab = ["classes", "students", "teachers"].includes(params.tab) ? params.tab : "classes";
      if (tab === "teachers" && !isAdmin) tab = "classes";
      let month = /^\d{4}-\d{2}$/.test(params.month || "") ? params.month : App.monthStr();
      if (month > App.monthStr()) month = App.monthStr();
      const go = (extra) => App.go("progress", { tab, month, class: params.class, student: params.student, teacher: params.teacher, ...extra });

      const tabs = [["classes", isAdmin ? "Classes" : "My class"], ["students", "Students"], ...(isAdmin ? [["teachers", "Teachers"]] : [])];
      el.innerHTML = `
        <div class="page-head"><div><h1>${isAdmin ? "Progress & reports" : "Class history"}</h1>
          <p class="muted">${isAdmin ? "Attendance progress of every class, student and teacher." : "Attendance history of the class you are incharge of."}</p></div></div>
        <div class="tabs">${tabs.map(([k, label]) => `<a href="#/progress?tab=${k}&month=${month}" class="${k === tab ? "active" : ""}">${label}</a>`).join("")}</div>
        <div id="body"></div>`;
      const body = el.querySelector("#body");

      if (tab === "classes") return classesTab(body, params, month, isAdmin, stale, go);
      if (tab === "students") return studentsTab(body, params, month, isAdmin, stale, go);
      return teachersTab(body, params, month, stale, go);
    },
  });

  /* ---------------------------- classes tab ---------------------------- */
  async function classesTab(body, params, month, isAdmin, stale, go) {
    if (params.class) return classDetail(body, params.class, month, isAdmin, stale, go);
    const rows = await App.q(App.sb.rpc("class_overview", { p_month: `${month}-01` }));
    if (stale()) return;
    const tot = rows.reduce((a, r) => ({ p: a.p + r.present, l: a.l + r.late, a: a.a + r.absent }), { p: 0, l: 0, a: 0 });
    body.innerHTML = `
      <div class="toolbar">${monthNav(month)}<div class="grow"></div>
        <button class="btn" id="csv">Export CSV</button><button class="btn" onclick="window.print()">Print</button></div>
      ${App.printHeader("Class attendance progress", App.fmtMonth(month))}
      <div class="stats">${statCard("Classes", rows.length)}${statCard("All classes · " + App.fmtMonth(month), App.pctHtml(pctOf(tot.p, tot.l, tot.a)))}${statCard("Absences", tot.a, "student-days this month")}</div>
      <div class="card"><div class="table-wrap">${rows.length ? `<table>
        <thead><tr><th>Class</th><th>Incharge teacher</th><th class="num">Students</th><th class="num">Days marked</th><th class="num">Present</th><th class="num">Late</th><th class="num">Absent</th><th style="min-width:170px">Attendance</th><th></th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td><b>${esc(r.class_name)}</b></td><td>${esc(r.incharge || "—")}</td><td class="num">${r.students}</td><td class="num">${r.days_marked}</td>
          <td class="num">${r.present}</td><td class="num">${r.late}</td><td class="num">${r.absent}</td><td>${App.pctBar(r.percentage)}</td>
          <td class="actions"><a class="btn btn-sm" href="#/progress?tab=classes&class=${r.class_id}&month=${month}">Open</a></td></tr>`).join("")}</tbody></table>`
        : `<div class="empty">${isAdmin ? "No classes yet." : "You are not the incharge of any class yet."}</div>`}</div></div>`;
    wireMonth(body, (m) => go({ month: m }));
    body.querySelector("#csv").onclick = () => App.downloadCSV(`class-progress-${month}.csv`, [
      ["Class", "Incharge", "Students", "Days marked", "Present", "Late", "Absent", "Attendance %"],
      ...rows.map((r) => [r.class_name, r.incharge, r.students, r.days_marked, r.present, r.late, r.absent, r.percentage]),
    ]);
  }

  async function classDetail(body, classId, month, isAdmin, stale, go) {
    const start = `${month}-01`, nDays = App.daysInMonth(month);
    const end = `${month}-${String(nDays).padStart(2, "0")}`;
    const [classes, report, recs] = await Promise.all([
      isAdmin ? App.loadClasses() : App.q(App.sb.rpc("my_classes")),
      App.q(App.sb.rpc("class_month_report", { p_class_id: classId, p_month: start })),
      App.fetchAll(() => App.sb.from("student_attendance").select("student_id, att_date, status").eq("class_id", classId).gte("att_date", start).lte("att_date", end).order("att_date").order("student_id")),
    ]);
    if (stale()) return;
    const cls = classes.find((c) => c.id === classId);
    if (!cls) { body.innerHTML = `<div class="notice warn">Class not found.</div>`; return; }
    const cell = {}; const markedDays = new Set();
    recs.forEach((r) => { (cell[r.student_id] = cell[r.student_id] || {})[Number(r.att_date.slice(8))] = r.status; markedDays.add(r.att_date); });
    const tp = report.reduce((a, r) => a + r.present, 0), tl = report.reduce((a, r) => a + r.late, 0), ta = report.reduce((a, r) => a + r.absent, 0);
    const letter = { present: "P", absent: "A", late: "L" };
    const dayHead = Array.from({ length: nDays }, (_, i) => {
      const d = `${month}-${String(i + 1).padStart(2, "0")}`;
      return `<th class="${App.isWorkingDay(d) ? "" : "off"}">${i + 1}</th>`;
    }).join("");

    body.innerHTML = `
      <div class="toolbar"><a class="btn" href="#/progress?tab=classes&month=${month}">← ${isAdmin ? "All classes" : "Back"}</a>${monthNav(month)}<div class="grow"></div>
        <button class="btn" id="csv">Export CSV</button><button class="btn" onclick="window.print()">Print</button></div>
      ${App.printHeader(`${cls.name} – attendance`, App.fmtMonth(month))}
      <div class="stats">${statCard(cls.name, App.pctHtml(pctOf(tp, tl, ta)), App.fmtMonth(month))}${statCard("Students", report.length)}${statCard("Days marked", markedDays.size)}${statCard("Absences", ta, "student-days")}</div>
      <div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Students</h2></div><div class="table-wrap">${report.length ? `<table>
        <thead><tr><th>Roll</th><th>Student</th><th class="num">Present</th><th class="num">Late</th><th class="num">Absent</th><th style="min-width:170px">Attendance</th><th></th></tr></thead>
        <tbody>${report.map((r) => `<tr><td>${esc(r.roll_no || "")}</td><td><b>${esc(r.full_name)}</b></td><td class="num">${r.present}</td><td class="num">${r.late}</td><td class="num">${r.absent}</td>
          <td>${App.pctBar(r.percentage)}</td><td class="actions"><a class="btn btn-sm" href="#/progress?tab=students&class=${classId}&student=${r.student_id}&month=${month}">History</a></td></tr>`).join("")}</tbody></table>`
        : `<div class="empty">No students in this class.</div>`}</div></div>
      <div class="card"><div class="card-head"><h2>Attendance register</h2><span class="small muted">P present · A absent · L late · shaded = non-working day</span></div>
        <div class="table-wrap">${report.length ? `<table class="reg"><thead><tr><th class="name">Student</th>${dayHead}</tr></thead>
          <tbody>${report.map((r) => `<tr><td class="name">${esc(r.roll_no ? r.roll_no + ". " : "")}${esc(r.full_name)}</td>${Array.from({ length: nDays }, (_, i) => {
            const st = (cell[r.student_id] || {})[i + 1];
            const d = `${month}-${String(i + 1).padStart(2, "0")}`;
            return `<td class="${st ? "c-" + st : App.isWorkingDay(d) ? "" : "off"}">${st ? letter[st] : ""}</td>`;
          }).join("")}</tr>`).join("")}</tbody></table>` : `<div class="empty">—</div>`}</div></div>`;
    wireMonth(body, (m) => go({ month: m, tab: "classes", class: classId }));
    body.querySelector("#csv").onclick = () => App.downloadCSV(`${cls.name}-${month}.csv`, [
      ["Roll", "Student", ...Array.from({ length: nDays }, (_, i) => i + 1), "Present", "Late", "Absent", "Attendance %"],
      ...report.map((r) => [r.roll_no, r.full_name, ...Array.from({ length: nDays }, (_, i) => (letter[(cell[r.student_id] || {})[i + 1]] || "")), r.present, r.late, r.absent, r.percentage]),
    ]);
  }

  /* ---------------------------- students tab ---------------------------- */
  async function studentsTab(body, params, month, isAdmin, stale, go) {
    const classes = isAdmin ? await App.loadClasses() : await App.q(App.sb.rpc("my_classes"));
    if (stale()) return;
    if (!classes.length) { body.innerHTML = `<div class="card empty">${isAdmin ? "No classes yet." : "You are not the incharge of any class yet."}</div>`; return; }
    const classId = params.class && classes.some((c) => c.id === params.class) ? params.class : classes[0].id;
    const students = (await App.q(App.sb.from("students").select("id, full_name, roll_no").eq("class_id", classId)))
      .sort((a, b) => (parseInt(a.roll_no, 10) || 1e9) - (parseInt(b.roll_no, 10) || 1e9) || a.full_name.localeCompare(b.full_name));
    if (stale()) return;
    const student = students.find((s) => s.id === params.student);

    body.innerHTML = `
      <div class="toolbar">
        <label class="field">Class<select id="cls">${App.options(classes, classId)}</select></label>
        <label class="field">Student<select id="stu">${App.options(students, student && student.id, { label: (s) => (s.roll_no ? s.roll_no + ". " : "") + s.full_name, placeholder: "— Choose a student —" })}</select></label>
        ${student ? monthNav(month) : ""}<div class="grow"></div>${student ? '<button class="btn" onclick="window.print()">Print</button>' : ""}
      </div>
      ${student ? App.printHeader(student.full_name + " – attendance", App.fmtMonth(month)) : ""}
      <div id="stu-body">${student ? "" : `<div class="card empty">Choose a student to see the full attendance history.</div>`}</div>`;
    body.querySelector("#cls").onchange = (e) => go({ tab: "students", class: e.target.value, student: undefined });
    body.querySelector("#stu").onchange = (e) => go({ tab: "students", class: classId, student: e.target.value || undefined });
    if (student) {
      wireMonth(body, (m) => go({ month: m, tab: "students", class: classId, student: student.id }));
      const box = body.querySelector("#stu-body");
      box.innerHTML = '<div class="muted">Loading…</div>';
      await App.renderStudentProgress(box, student, month);
    }
  }

  /* ---------------------------- teachers tab (admin) ---------------------------- */
  const dayCount = (a, b) => Math.round((new Date(b + "T00:00") - new Date(a + "T00:00")) / 86400000) + 1;

  async function teachersTab(body, params, month, stale, go) {
    const start = `${month}-01`;
    const rows = await App.q(App.sb.rpc("teacher_month_report", { p_month: start }));
    if (stale()) return;
    const detail = params.teacher && rows.find((r) => r.teacher_id === params.teacher);

    if (detail) {
      const end = `${month}-${String(App.daysInMonth(month)).padStart(2, "0")}`;
      const days = await App.q(App.sb.rpc("teacher_days", { p_teacher_id: detail.teacher_id, p_from: start, p_to: end }));
      if (stale()) return;
      body.innerHTML = `
        <div class="toolbar"><a class="btn" href="#/progress?tab=teachers&month=${month}">← All teachers</a>${monthNav(month)}<div class="grow"></div><button class="btn" onclick="window.print()">Print</button></div>
        ${App.printHeader(detail.full_name + " – attendance", App.fmtMonth(month))}
        <div class="stats">${statCard(detail.full_name, App.pctHtml(detail.percentage), App.fmtMonth(month))}${statCard("Present", detail.present)}${statCard("Late", detail.late)}${statCard("Absent", detail.absent)}${statCard("On leave", detail.on_leave, "not counted against the teacher")}</div>
        <div class="card"><div class="table-wrap">${days.length ? `<table><thead><tr><th>Date</th><th>Status</th><th>Check-in</th><th>Reason / note</th></tr></thead>
          <tbody>${days.map((r) => `<tr><td>${App.fmtDate(r.att_date)}</td><td>${App.statusBadge(r.status)}${r.source === "leave_notice" ? ' <span class="small muted">(leave notice)</span>' : ""}</td><td>${App.fmtTime(r.check_in)}</td><td>${esc(r.remarks || "")}</td></tr>`).join("")}</tbody></table>`
          : `<div class="empty">No records in ${App.fmtMonth(month)}.</div>`}</div></div>`;
      wireMonth(body, (m) => go({ month: m, tab: "teachers", teacher: detail.teacher_id }));
      return;
    }

    body.innerHTML = `
      <div class="toolbar">${monthNav(month)}<div class="grow"></div><button class="btn" id="csv">Export CSV</button><button class="btn" onclick="window.print()">Print</button></div>
      ${App.printHeader("Teacher attendance progress", App.fmtMonth(month))}
      <div class="card"><div class="table-wrap">${rows.length ? `<table>
        <thead><tr><th>Teacher</th><th class="num">Present</th><th class="num">Late</th><th class="num">Absent</th><th class="num">On leave</th><th style="min-width:170px">Attendance</th><th></th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td><b>${esc(r.full_name)}</b></td><td class="num">${r.present}</td><td class="num">${r.late}</td><td class="num">${r.absent}</td><td class="num">${r.on_leave}</td>
          <td>${App.pctBar(r.percentage)}</td><td class="actions"><a class="btn btn-sm" href="#/progress?tab=teachers&teacher=${r.teacher_id}&month=${month}">Details</a></td></tr>`).join("")}</tbody></table>
        <div class="small muted" style="padding:10px 14px">Attendance % = (Present + Late) ÷ (Present + Late + Absent). Approved leave days are not counted against a teacher.</div>`
        : `<div class="empty">No teachers yet.</div>`}</div></div>`;
    wireMonth(body, (m) => go({ month: m, tab: "teachers", teacher: undefined }));
    body.querySelector("#csv").onclick = () => App.downloadCSV(`teacher-progress-${month}.csv`, [
      ["Teacher", "Present", "Late", "Absent", "On leave", "Attendance %"],
      ...rows.map((r) => [r.full_name, r.present, r.late, r.absent, r.on_leave, r.percentage]),
    ]);
  }
})();
