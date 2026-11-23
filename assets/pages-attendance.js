/* =====================================================================
   ATTENDANCE – mark students, mark teachers, my attendance, leave notices
   ===================================================================== */
(function () {
  const { esc } = App;

  const STUDENT_STATUSES = [["present", "P", "Present"], ["absent", "A", "Absent"], ["late", "L", "Late"]];
  const TEACHER_STATUSES = [["present", "P", "Present"], ["late", "L", "Late"], ["absent", "A", "Absent"], ["leave", "LV", "On leave"]];

  const markGroup = (statuses, current, key, locked) =>
    `<div class="mark-group ${locked ? "locked" : ""}" data-key="${key}">${statuses.map(([v, short, long]) =>
      `<button type="button" class="${v} ${current === v ? "on" : ""}" data-v="${v}" title="${long}">${short}</button>`).join("")}</div>`;

  const byRoll = (a, b) => {
    const na = parseInt(a.roll_no, 10), nb = parseInt(b.roll_no, 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return String(a.roll_no || "~").localeCompare(String(b.roll_no || "~")) || a.full_name.localeCompare(b.full_name);
  };

  function chipsHtml(marks, keys, statuses) {
    const vals = keys.map((k) => marks[k]).filter(Boolean);
    const colors = { present: "green", absent: "red", late: "amber", leave: "violet" };
    const unmarked = keys.length - vals.length;
    return statuses.map(([v, , long]) => `<span class="badge ${colors[v]}">${long}: ${vals.filter((x) => x === v).length}</span>`).join("") +
      (unmarked ? `<span class="badge">Not marked: ${unmarked}</span>` : "");
  }
  const paintGroups = (root, marks) =>
    root.querySelectorAll(".mark-group").forEach((g) => g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.v === marks[g.dataset.key])));

  /* ============================ MARK STUDENT ATTENDANCE ============================ */
  App.page("attendance", {
    roles: ["admin", "teacher"],
    render: async (el, params, stale) => {
      const isAdmin = App.profile.role === "admin";
      const classes = isAdmin ? await App.loadClasses() : await App.q(App.sb.rpc("my_classes"));
      if (stale()) return;
      const today = App.todayStr();
      const classId = params.class && classes.some((c) => c.id === params.class) ? params.class : (classes[0] && classes[0].id);
      const date = isAdmin && params.date && params.date <= today ? params.date : today;

      el.innerHTML = `
        <div class="page-head"><div><h1>Student attendance</h1>
          <p class="muted">${isAdmin ? "As administrator you can mark, correct or delete attendance for any past day." : "Mark every student of your class, then submit. After submitting, only the administrator can change it."}</p></div></div>
        <div class="toolbar">
          <label class="field">Class<select id="cls">${App.options(classes, classId)}</select></label>
          ${isAdmin ? `<label class="field">Date<input type="date" id="date" value="${date}" max="${today}"></label>`
            : `<div class="field">Date<div style="padding:8px 0;color:var(--text)"><b>${App.fmtDate(today)}</b></div></div>`}
          <div class="grow"></div>
          <button class="btn" id="allp">Mark all present</button>
          ${isAdmin ? `<button class="btn btn-danger" id="delday">Delete this day</button>` : ""}
        </div>
        <div id="sheet"></div>`;

      const sheet = el.querySelector("#sheet");
      if (!classes.length) {
        sheet.innerHTML = `<div class="card empty">${isAdmin ? 'No classes yet. <a href="#/classes">Add a class →</a>' : "You are not the incharge of any class yet. Please ask the administrator to give you a class."}</div>`;
        el.querySelector("#allp").disabled = true;
        return;
      }
      el.querySelector("#cls").onchange = (e) => App.go("attendance", { class: e.target.value, date: isAdmin ? el.querySelector("#date").value : undefined });
      if (isAdmin) el.querySelector("#date").onchange = (e) => {
        if (!e.target.value || e.target.value > today) { App.toast("Please choose today or an earlier date", "err"); e.target.value = date; return; }
        App.go("attendance", { class: classId, date: e.target.value });
      };

      const students = (await App.q(App.sb.from("students").select("id, full_name, roll_no").eq("class_id", classId))).sort(byRoll);
      const ids = students.map((s) => s.id);
      const [existing, reasons] = ids.length ? await Promise.all([
        App.q(App.sb.from("student_attendance").select("student_id, status").eq("class_id", classId).eq("att_date", date)),
        App.q(App.sb.from("absence_reasons").select("student_id, reason").eq("absence_date", date).in("student_id", ids)),
      ]) : [[], []];
      if (stale()) return;
      const cls = classes.find((c) => c.id === classId);
      const saved = {}; existing.forEach((a) => (saved[a.student_id] = a.status));
      const marks = { ...saved };
      const reasonOf = Object.fromEntries(reasons.map((r) => [r.student_id, r.reason]));

      if (!students.length) {
        sheet.innerHTML = `<div class="card empty">No students in ${esc(cls.name)} yet.${isAdmin ? ' <a href="#/students?class=' + classId + '">Add students →</a>' : ""}</div>`;
        el.querySelector("#allp").disabled = true;
        if (isAdmin) el.querySelector("#delday").disabled = true;
        return;
      }

      const locked = (id) => !isAdmin && !!saved[id];
      const allDone = !isAdmin && students.every((s) => saved[s.id]);
      if (allDone) el.querySelector("#allp").disabled = true;

      sheet.innerHTML = `
        ${allDone ? `<div class="notice ok" style="margin-bottom:12px">✔ Attendance for today is submitted. Only the administrator can change it now.</div>`
          : !isAdmin && existing.length ? `<div class="notice warn" style="margin-bottom:12px">Some students were already saved and are locked. Mark the remaining students and submit.</div>` : ""}
        ${isAdmin && existing.length ? `<div class="notice" style="margin-bottom:12px">Attendance for this day is already saved. You can correct it below.</div>` : ""}
        ${!App.isWorkingDay(date) ? `<div class="notice warn" style="margin-bottom:12px">Note: ${App.fmtDate(date)} is not a working day in Settings.</div>` : ""}
        <div class="card">
          <div class="card-head"><h2>${esc(cls.name)} · ${App.fmtDate(date)}</h2><div class="summary-chips" id="chips"></div></div>
          <div class="table-wrap"><table>
            <thead><tr><th style="width:70px">Roll</th><th>Student</th><th>Attendance</th><th>Parent's reason</th>${isAdmin ? "<th></th>" : ""}</tr></thead>
            <tbody>${students.map((s) => `<tr>
              <td>${esc(s.roll_no || "")}</td><td><b>${esc(s.full_name)}</b></td>
              <td>${markGroup(STUDENT_STATUSES, marks[s.id], s.id, locked(s.id))}</td>
              <td class="small">${reasonOf[s.id] ? esc(reasonOf[s.id]) : '<span class="muted">—</span>'}</td>
              ${isAdmin ? `<td class="actions">${saved[s.id] ? `<button class="btn btn-sm btn-danger" data-clear="${s.id}">Clear</button>` : ""}</td>` : ""}</tr>`).join("")}
            </tbody></table></div>
          ${allDone ? "" : `<div class="sticky-save"><span class="small muted">P = Present · A = Absent · L = Late</span>
            <button class="btn btn-primary" id="save">${isAdmin ? "Save changes" : "Submit attendance"}</button></div>`}
        </div>`;

      const chips = () => (el.querySelector("#chips").innerHTML = chipsHtml(marks, ids, STUDENT_STATUSES));
      chips();
      sheet.onclick = async (e) => {
        const b = e.target.closest(".mark-group button");
        if (b) {
          const g = b.parentElement;
          if (g.classList.contains("locked")) return;
          marks[g.dataset.key] = b.dataset.v;
          g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
          chips();
          return;
        }
        const clr = e.target.dataset.clear;
        if (clr && (await App.confirm("Clear this student's attendance for this day? It will become “not marked”."))) {
          try {
            await App.q(App.sb.from("student_attendance").delete().eq("student_id", clr).eq("att_date", date));
            App.toast("Cleared", "ok"); App.route();
          } catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
      el.querySelector("#allp").onclick = () => {
        students.forEach((s) => { if (!locked(s.id) && !marks[s.id]) marks[s.id] = "present"; });
        paintGroups(sheet, marks); chips();
        App.toast("Unmarked students set to Present — now change the absent / late ones");
      };

      const saveBtn = el.querySelector("#save");
      if (saveBtn) saveBtn.onclick = async () => {
        let rows;
        if (isAdmin) {
          rows = students.filter((s) => marks[s.id] && marks[s.id] !== saved[s.id]).map((s) => ({ student_id: s.id, att_date: date, status: marks[s.id] }));
          if (!rows.length) return App.toast("Nothing has changed");
        } else {
          const open = students.filter((s) => !saved[s.id]);
          const missing = open.filter((s) => !marks[s.id]);
          if (missing.length) return App.toast(`Please mark every student — ${missing.length} not marked yet`, "err");
          if (!(await App.confirm(`Submit attendance of ${open.length} student(s) for today? You will not be able to change it afterwards — only the administrator can.`, { okText: "Submit", danger: false }))) return;
          rows = open.map((s) => ({ student_id: s.id, att_date: date, status: marks[s.id] }));
        }
        saveBtn.disabled = true; saveBtn.textContent = "Saving…";
        try {
          if (isAdmin) await App.q(App.sb.from("student_attendance").upsert(rows, { onConflict: "student_id,att_date" }));
          else await App.q(App.sb.from("student_attendance").insert(rows));
          App.toast(`Attendance saved for ${rows.length} student(s)`, "ok");
          App.route();
        } catch (err) {
          App.toast(App.errMsg(err), "err");
          saveBtn.disabled = false; saveBtn.textContent = isAdmin ? "Save changes" : "Submit attendance";
        }
      };
      if (isAdmin) el.querySelector("#delday").onclick = async () => {
        if (!existing.length) return App.toast("Nothing saved for this day");
        if (!(await App.confirm(`Delete ALL attendance of ${cls.name} on ${App.fmtDate(date)}? This cannot be undone.`))) return;
        try {
          await App.q(App.sb.from("student_attendance").delete().eq("class_id", classId).eq("att_date", date));
          App.toast("Deleted", "ok"); App.route();
        } catch (err) { App.toast(App.errMsg(err), "err"); }
      };
    },
  });

  /* ============================ TEACHER ATTENDANCE (admin) ============================ */
  App.page("teacher-attendance", {
    roles: ["admin"],
    render: async (el, params, stale) => {
      const today = App.todayStr();
      const date = params.date && params.date <= today ? params.date : today;
      const [teachers, records, leaves] = await Promise.all([
        App.loadTeachers(),
        App.q(App.sb.from("teacher_attendance").select("*").eq("att_date", date)),
        App.q(App.sb.from("teacher_leaves").select("teacher_id, reason").lte("from_date", date).gte("to_date", date)),
      ]);
      if (stale()) return;
      const rec = Object.fromEntries(records.map((r) => [r.teacher_id, r]));
      const leaveOf = Object.fromEntries(leaves.map((l) => [l.teacher_id, l.reason]));
      const marks = Object.fromEntries(records.map((r) => [r.teacher_id, r.status]));
      const tids = teachers.map((t) => t.id);
      const dirty = new Set();
      const workday = App.isWorkingDay(date);

      el.innerHTML = `
        <div class="page-head"><div><h1>Teacher attendance</h1><p class="muted">Teachers mark themselves present each day. You can correct, add or delete any record here.</p></div>
          <a class="btn" href="#/progress?tab=teachers">Teacher progress</a></div>
        <div class="toolbar">
          <label class="field">Date<input type="date" id="date" value="${date}" max="${today}"></label>
          <div class="grow"></div>
          <button class="btn" id="absent-rest">Mark all “not marked” as absent</button>
        </div>
        ${!workday ? `<div class="notice warn" style="margin-bottom:12px">${App.fmtDate(date)} is not a working day in Settings.</div>` : ""}
        ${!teachers.length ? `<div class="card empty">No teachers yet. <a href="#/teachers">Add teachers →</a></div>` : `
        <div class="card" id="sheet">
          <div class="card-head"><h2>${App.fmtDate(date)}</h2><div class="summary-chips" id="chips"></div></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Teacher</th><th>Status</th><th>Check-in</th><th>Note</th><th></th></tr></thead>
            <tbody>${teachers.map((t) => {
              const r = rec[t.id] || {};
              const note = r.status ? "" : leaveOf[t.id] ? `<span class="badge violet">Leave notice</span> <span class="small">${esc(leaveOf[t.id])}</span>`
                : workday ? '<span class="badge amber">Not marked</span>' : "";
              return `<tr><td><b>${esc(t.full_name)}</b></td>
                <td>${markGroup(TEACHER_STATUSES, marks[t.id], t.id)}</td>
                <td><input type="time" data-in="${t.id}" value="${App.fmtTime(r.check_in)}"></td>
                <td class="small" data-note="${t.id}">${note}</td>
                <td class="actions">${r.status ? `<button class="btn btn-sm btn-danger" data-clear="${t.id}">Delete</button>` : ""}</td></tr>`;
            }).join("")}</tbody></table></div>
          <div class="sticky-save"><span class="small muted">P = Present · L = Late · A = Absent · LV = On leave</span><button class="btn btn-primary" id="save">Save changes</button></div>
        </div>`}`;

      el.querySelector("#date").onchange = (e) => {
        if (!e.target.value || e.target.value > today) { App.toast("Future dates are not allowed", "err"); e.target.value = date; return; }
        App.go("teacher-attendance", { date: e.target.value });
      };
      if (!teachers.length) { el.querySelector("#absent-rest").disabled = true; return; }
      const sheet = el.querySelector("#sheet");
      const chips = () => (el.querySelector("#chips").innerHTML = chipsHtml(marks, tids, TEACHER_STATUSES));
      chips();
      sheet.onclick = async (e) => {
        const b = e.target.closest(".mark-group button");
        if (b) {
          const g = b.parentElement, id = g.dataset.key;
          marks[id] = b.dataset.v; dirty.add(id);
          g.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
          chips();
          return;
        }
        const clr = e.target.dataset.clear;
        if (clr && (await App.confirm("Delete this teacher's attendance record for this day?"))) {
          try { await App.q(App.sb.from("teacher_attendance").delete().eq("teacher_id", clr).eq("att_date", date)); App.toast("Deleted", "ok"); App.route(); }
          catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
      sheet.addEventListener("input", (e) => { if (e.target.dataset.in && marks[e.target.dataset.in]) dirty.add(e.target.dataset.in); });
      el.querySelector("#absent-rest").onclick = () => {
        let n = 0;
        teachers.forEach((t) => { if (!marks[t.id] && !leaveOf[t.id]) { marks[t.id] = "absent"; dirty.add(t.id); n++; } });
        paintGroups(sheet, marks); chips();
        App.toast(n ? `${n} teacher(s) set to Absent — press Save changes` : "Nobody to mark");
      };
      el.querySelector("#save").onclick = async () => {
        const rows = [...dirty].filter((id) => marks[id]).map((id) => ({
          teacher_id: id, att_date: date, status: marks[id], check_in: sheet.querySelector(`[data-in="${id}"]`).value || null,
        }));
        if (!rows.length) return App.toast("Nothing has changed");
        const btn = el.querySelector("#save"); btn.disabled = true;
        try {
          await App.q(App.sb.from("teacher_attendance").upsert(rows, { onConflict: "teacher_id,att_date" }));
          App.toast(`Saved for ${rows.length} teacher(s)`, "ok"); App.route();
        } catch (err) { App.toast(App.errMsg(err), "err"); btn.disabled = false; }
      };
    },
  });

  /* ============================ MY ATTENDANCE (teacher) ============================ */
  App.page("my-attendance", {
    roles: ["teacher"],
    render: async (el, params, stale) => {
      const t = App.teacher;
      if (!t) { el.innerHTML = `<div class="notice warn">Your teacher record was not found. Please contact the administrator.</div>`; return; }
      const today = App.todayStr();
      let month = /^\d{4}-\d{2}$/.test(params.month || "") ? params.month : App.monthStr();
      if (month > App.monthStr()) month = App.monthStr();
      const start = `${month}-01`, end = `${month}-${String(App.daysInMonth(month)).padStart(2, "0")}`;
      const [summary, days, todayRec, todayLeave] = await Promise.all([
        App.q(App.sb.rpc("teacher_month_report", { p_month: start })),
        App.q(App.sb.rpc("teacher_days", { p_teacher_id: t.id, p_from: start, p_to: end })),
        App.q(App.sb.from("teacher_attendance").select("*").eq("teacher_id", t.id).eq("att_date", today).maybeSingle()),
        App.q(App.sb.from("teacher_leaves").select("reason").eq("teacher_id", t.id).lte("from_date", today).gte("to_date", today).limit(1)),
      ]);
      if (stale()) return;
      const me = summary.find((x) => x.teacher_id === t.id) || { present: 0, late: 0, absent: 0, on_leave: 0, percentage: null };
      const s = App.settings;
      const lateAfter = (() => { const [h, m] = String(s.staff_start_time).slice(0, 5).split(":").map(Number); const x = h * 60 + m + Number(s.late_grace_minutes || 0); return `${String(Math.floor(x / 60) % 24).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; })();

      const todayCard = todayRec
        ? `<div class="notice ok"><b>Today:</b> ${App.statusBadge(todayRec.status)} ${todayRec.check_in ? "at " + App.fmtTime(todayRec.check_in) : ""} — your attendance is recorded. Only the administrator can change it.</div>`
        : `<div class="card card-pad" style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
            <div style="flex:1;min-width:220px"><h2>Today · ${App.fmtDate(today)}</h2>
              <p class="muted small" style="margin:6px 0 0">${todayLeave.length ? `You have a leave notice for today (“${esc(todayLeave[0].reason)}”). If you came to school anyway, you can still mark yourself present.<br>` : ""}
              The time is taken from the school clock. After <b>${lateAfter}</b> you are recorded as <b>Late</b>.${App.isWorkingDay(today) ? "" : "<br><b>Today is not a working day.</b>"}</p></div>
            <button class="btn btn-primary big-btn" id="mark">✔ Mark me present</button></div>`;

      el.innerHTML = `
        <div class="page-head"><div><h1>My attendance</h1><p class="muted">Mark yourself present each day. If you cannot come, apply for leave in advance.</p></div>
          <a class="btn" href="#/leave">Apply for leave</a></div>
        <div style="margin-bottom:18px">${todayCard}</div>
        <div class="toolbar"><label class="field">Month<input type="month" id="m" value="${month}" max="${App.monthStr()}"></label></div>
        <div class="stats">
          <div class="card stat"><div class="label">Attendance</div><div class="value">${App.pctHtml(me.percentage)}</div><div class="hint">leave days are not counted against you</div></div>
          <div class="card stat"><div class="label">Present</div><div class="value">${me.present}</div></div>
          <div class="card stat"><div class="label">Late</div><div class="value">${me.late}</div></div>
          <div class="card stat"><div class="label">Absent</div><div class="value">${me.absent}</div></div>
          <div class="card stat"><div class="label">On leave</div><div class="value">${me.on_leave}</div></div>
        </div>
        <div class="card"><div class="table-wrap">${days.length ? `<table><thead><tr><th>Date</th><th>Status</th><th>Check-in</th><th>Note</th></tr></thead>
          <tbody>${days.map((r) => `<tr><td>${App.fmtDate(r.att_date)}</td><td>${App.statusBadge(r.status)}${r.source === "leave_notice" ? ' <span class="small muted">(leave notice)</span>' : ""}</td><td>${App.fmtTime(r.check_in)}</td><td class="small">${esc(r.remarks || "")}</td></tr>`).join("")}</tbody></table>`
          : `<div class="empty">No attendance recorded for ${App.fmtMonth(month)}.</div>`}</div></div>`;

      el.querySelector("#m").onchange = (e) => e.target.value && App.go("my-attendance", { month: e.target.value });
      const mark = el.querySelector("#mark");
      if (mark) mark.onclick = async () => {
        mark.disabled = true;
        try {
          await App.q(App.sb.from("teacher_attendance").insert({ teacher_id: t.id, att_date: today, status: "present" }));
          App.toast("Attendance marked", "ok"); App.route();
        } catch (err) { App.toast(App.errMsg(err), "err"); mark.disabled = false; }
      };
    },
  });

  /* ============================ MY LEAVE (teacher) ============================ */
  const dayCount = (a, b) => Math.round((new Date(b + "T00:00") - new Date(a + "T00:00")) / 86400000) + 1;
  const leaveState = (l, today) => l.to_date < today ? ["Past", ""] : l.from_date > today ? ["Upcoming", "blue"] : ["Now", "violet"];

  App.page("leave", {
    roles: ["teacher"],
    render: async (el, params, stale) => {
      const t = App.teacher;
      if (!t) { el.innerHTML = `<div class="notice warn">Your teacher record was not found.</div>`; return; }
      const leaves = await App.q(App.sb.from("teacher_leaves").select("*").eq("teacher_id", t.id).order("from_date", { ascending: false }));
      if (stale()) return;
      const today = App.todayStr();

      el.innerHTML = `
        <div class="page-head"><div><h1>My leave</h1><p class="muted">If you will not be at school, tell the administrator <b>in advance</b> and give the reason.</p></div>
          <button class="btn btn-primary" id="apply">+ Apply for leave</button></div>
        <div class="notice" style="margin-bottom:16px">You can apply for today or any later date (even the day before). The administrator sees your reason. You can cancel a leave until its first day starts.</div>
        <div class="card"><div class="table-wrap">${leaves.length ? `<table>
          <thead><tr><th>From</th><th>To</th><th class="num">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
          <tbody>${leaves.map((l) => { const [txt, cls] = leaveState(l, today); return `<tr>
            <td>${App.fmtDate(l.from_date)}</td><td>${App.fmtDate(l.to_date)}</td><td class="num">${dayCount(l.from_date, l.to_date)}</td>
            <td>${esc(l.reason)}</td><td><span class="badge ${cls}">${txt}</span></td>
            <td class="actions">${l.from_date > today ? `<button class="btn btn-sm btn-danger" data-cancel="${l.id}">Cancel</button>` : ""}</td></tr>`; }).join("")}</tbody></table>`
          : `<div class="empty">You have not applied for any leave.</div>`}</div></div>`;

      el.querySelector("#apply").onclick = () => App.formModal({
        title: "Apply for leave", submitText: "Send leave notice",
        values: { from_date: App.addDays(today, 1), to_date: App.addDays(today, 1) },
        fields: [
          { name: "from_date", label: "First day of leave", type: "date", required: true },
          { name: "to_date", label: "Last day of leave", type: "date", required: true },
          { name: "reason", label: "Reason", type: "textarea", required: true, placeholder: "Why will you not attend?" },
        ],
        onSubmit: async (v) => {
          if (v.from_date < today) throw new Error("The leave must start today or a later date.");
          if (v.to_date < v.from_date) throw new Error("The last day cannot be before the first day.");
          await App.q(App.sb.from("teacher_leaves").insert({ teacher_id: t.id, from_date: v.from_date, to_date: v.to_date, reason: v.reason }));
          App.toast("Leave notice sent", "ok"); App.route();
        },
      });
      el.onclick = async (e) => {
        const id = e.target.dataset.cancel;
        if (id && (await App.confirm("Cancel this leave notice?", { okText: "Cancel leave" }))) {
          try { await App.q(App.sb.from("teacher_leaves").delete().eq("id", id)); App.toast("Leave cancelled", "ok"); App.route(); }
          catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
    },
  });

  /* ============================ TEACHER LEAVES (admin) ============================ */
  App.page("leaves", {
    roles: ["admin"],
    render: async (el, params, stale) => {
      const rows = await App.fetchAll(() => App.sb.from("teacher_leaves").select("*, teachers(full_name)").order("from_date", { ascending: false }));
      if (stale()) return;
      const today = App.todayStr();
      let show = params.show || "current";

      el.innerHTML = `
        <div class="page-head"><div><h1>Teacher leaves</h1><p class="muted">Leave notices sent by teachers, with their reasons.</p></div></div>
        <div class="toolbar"><label class="field">Show<select id="f"><option value="current">Upcoming & current</option><option value="past">Past</option><option value="all">All</option></select></label></div>
        <div class="card"><div class="table-wrap" id="list"></div></div>`;
      el.querySelector("#f").value = show;
      const draw = () => {
        const list = rows.filter((l) => show === "all" || (show === "past" ? l.to_date < today : l.to_date >= today))
          .sort((a, b) => show === "past" ? b.from_date.localeCompare(a.from_date) : a.from_date.localeCompare(b.from_date));
        el.querySelector("#list").innerHTML = list.length ? `<table>
          <thead><tr><th>Teacher</th><th>From</th><th>To</th><th class="num">Days</th><th>Reason</th><th>Status</th><th></th></tr></thead>
          <tbody>${list.map((l) => { const [txt, cls] = leaveState(l, today); return `<tr>
            <td><b>${esc(l.teachers ? l.teachers.full_name : "—")}</b></td><td>${App.fmtDate(l.from_date)}</td><td>${App.fmtDate(l.to_date)}</td>
            <td class="num">${dayCount(l.from_date, l.to_date)}</td><td>${esc(l.reason)}</td><td><span class="badge ${cls}">${txt}</span></td>
            <td class="actions"><button class="btn btn-sm btn-danger" data-del="${l.id}">Delete</button></td></tr>`; }).join("")}</tbody></table>`
          : `<div class="empty">No leave notices here.</div>`;
      };
      draw();
      el.querySelector("#f").onchange = (e) => { show = e.target.value; draw(); };
      el.querySelector("#list").onclick = async (e) => {
        const id = e.target.dataset.del;
        if (id && (await App.confirm("Delete this leave notice?"))) {
          try { await App.q(App.sb.from("teacher_leaves").delete().eq("id", id)); App.toast("Deleted", "ok"); App.route(); }
          catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
    },
  });
})();
