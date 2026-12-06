/* =====================================================================
   PARENT pages + ABSENCE REASONS (all roles)
   ===================================================================== */
(function () {
  const { esc } = App;

  /** The absence reason form (parents). Works for a past absent day or an advance notice. */
  App.reasonForm = ({ studentId, studentName, date, existing, kind, onDone }) => {
    const today = App.todayStr();
    // BUG-005: the date can change only for a NEW notice or an advance notice that is being edited.
    // For a day the child was already marked absent, the date is fixed.
    const movable = !date || kind === "notice";
    App.formModal({
      title: `Absence reason · ${studentName}`,
      submitText: existing ? "Update reason" : "Send reason",
      values: { absence_date: date || today, reason: existing || "" },
      fields: [
        { name: "absence_date", label: "Date of absence", type: "date", required: true, full: true,
          help: !date ? "Choose today or a later date to inform the school in advance."
              : movable ? "Changing the date moves this notice to the new date. It does not create a second one." : "" },
        { name: "reason", label: "Reason for absence", type: "textarea", required: true, placeholder: "e.g. Fever, doctor's appointment, family function…" },
      ],
      onSubmit: async (v) => {
        if (date && movable && v.absence_date !== date) {
          // BUG-005: MOVE the existing notice to the new date (update that row), instead of inserting a second one.
          let moved;
          try {
            moved = await App.q(App.sb.from("absence_reasons").update({ absence_date: v.absence_date, reason: v.reason })
              .eq("student_id", studentId).eq("absence_date", date).select());
          } catch (err) {
            if (/duplicate key|absence_reasons_student_id_absence_date_key/i.test(App.errMsg(err)))
              throw new Error("You already have a notice for that date. Please edit that one instead.");
            throw err;
          }
          if (!moved.length) throw new Error("This notice cannot be moved.");
          App.toast("Notice moved to the new date", "ok");
        } else {
          const row = { student_id: studentId, absence_date: date || v.absence_date, reason: v.reason };
          await App.q(App.sb.from("absence_reasons").upsert(row, { onConflict: "student_id,absence_date" }));
          App.toast("Reason sent to the school", "ok");
        }
        onDone();
      },
    });
    // a day the child was already marked absent keeps its date
    if (date && !movable) { const d = document.querySelector('#modal-root input[name="absence_date"]'); if (d) d.readOnly = true; }
  };

  /* ============================ PARENT HOME ============================ */
  App.page("parent-home", {
    roles: ["parent"],
    render: async (el, params, stale) => {
      const kids = await App.q(App.sb.rpc("my_children_summary"));
      if (stale()) return;
      const h = new Date().getHours();
      const missing = kids.reduce((a, k) => a + k.reasons_missing, 0);
      el.innerHTML = `
        <div class="page-head"><div><h1>${h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"}, ${esc(App.firstName())}</h1>
          <p class="muted">${App.fmtDate(App.todayStr())} · Your children's attendance</p></div>
          ${kids.length ? '<button class="btn" id="advance">Report an absence in advance</button>' : ""}</div>
        ${missing ? `<div class="notice warn" style="margin-bottom:16px"><b>${missing}</b> absence(s) still need a reason. <a href="#/absences">Fill the form →</a></div>` : ""}
        ${kids.length ? `<div class="grid grid-2">${kids.map((k) => `
          <div class="card child-card">
            <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
              <div><h2>${esc(k.full_name)}</h2><div class="muted small">${esc(k.class_name || "No class")}${k.roll_no ? " · Roll " + esc(k.roll_no) : ""}</div></div>
              <div>${k.today_status ? App.statusBadge(k.today_status) + '<div class="small muted" style="text-align:right">today</div>' : '<span class="badge">Not marked yet</span>'}</div>
            </div>
            <div class="stats" style="margin:14px 0 10px;grid-template-columns:repeat(4,1fr)">
              <div><div class="small muted">This month</div><div style="font-size:1.3rem;font-weight:650">${App.pctHtml(k.percentage)}</div></div>
              <div><div class="small muted">Present</div><div style="font-size:1.3rem;font-weight:650">${k.present}</div></div>
              <div><div class="small muted">Late</div><div style="font-size:1.3rem;font-weight:650">${k.late}</div></div>
              <div><div class="small muted">Absent</div><div style="font-size:1.3rem;font-weight:650">${k.absent}</div></div>
            </div>
            ${k.reasons_missing ? `<div class="notice warn small" style="margin-bottom:10px">${k.reasons_missing} absence(s) need a reason.</div>` : ""}
            <a class="btn btn-primary" href="#/child?student=${k.student_id}">View attendance progress</a>
          </div>`).join("")}</div>`
          : `<div class="card empty">No child is linked to your account yet. Please ask the school administrator to link your children.</div>`}`;
      const adv = el.querySelector("#advance");
      if (adv) adv.onclick = () => pickChild(kids, (k) => App.reasonForm({ studentId: k.student_id, studentName: k.full_name, date: null, existing: null, onDone: () => App.route() }));
    },
  });

  function pickChild(kids, then) {
    if (kids.length === 1) return then(kids[0]);
    const m = App.modal({
      title: "Which child?",
      body: kids.map((k) => `<button class="btn btn-block" style="margin-bottom:8px" data-k="${k.student_id}">${esc(k.full_name)}</button>`).join(""),
    });
    m.onclick = (e) => { const id = e.target.dataset.k; if (id) { App.closeModal(); then(kids.find((k) => k.student_id === id)); } };
  }

  /* ============================ CHILD PROGRESS (parent) ============================ */
  App.page("child", {
    roles: ["parent"],
    render: async (el, params, stale) => {
      const kids = await App.q(App.sb.rpc("my_children_summary"));
      if (stale()) return;
      if (!kids.length) { el.innerHTML = `<div class="card empty">No child is linked to your account yet.</div>`; return; }
      const kid = kids.find((k) => k.student_id === params.student) || kids[0];
      let month = /^\d{4}-\d{2}$/.test(params.month || "") ? params.month : App.monthStr();
      if (month > App.monthStr()) month = App.monthStr();
      const go = (extra) => App.go("child", { student: kid.student_id, month, ...extra });

      el.innerHTML = `
        <div class="page-head"><div><h1>Attendance progress</h1><p class="muted">${esc(kid.full_name)} · ${esc(kid.class_name || "")}</p></div></div>
        <div class="toolbar">
          ${kids.length > 1 ? `<label class="field">Child<select id="kid">${App.options(kids, kid.student_id, { value: "student_id", label: "full_name" })}</select></label>` : ""}
          <div class="month-nav"><button class="btn" id="m-prev">‹</button>
            <label class="field">Month<input type="month" id="m" value="${month}" max="${App.monthStr()}"></label>
            <button class="btn" id="m-next" ${month >= App.monthStr() ? "disabled" : ""}>›</button></div>
          <div class="grow"></div>
          <button class="btn btn-primary" id="advance">Report an absence in advance</button>
        </div>
        <div id="box"><div class="muted">Loading…</div></div>`;
      const k = el.querySelector("#kid"); if (k) k.onchange = (e) => go({ student: e.target.value });
      el.querySelector("#m").onchange = (e) => e.target.value && go({ month: e.target.value > App.monthStr() ? App.monthStr() : e.target.value });
      el.querySelector("#m-prev").onclick = () => go({ month: App.addMonths(month, -1) });
      el.querySelector("#m-next").onclick = () => go({ month: App.addMonths(month, 1) });
      el.querySelector("#advance").onclick = () => App.reasonForm({ studentId: kid.student_id, studentName: kid.full_name, date: null, existing: null, onDone: () => App.route() });
      await App.renderStudentProgress(el.querySelector("#box"), { id: kid.student_id, full_name: kid.full_name }, month, { parentMode: true });
    },
  });

  /* ============================ ABSENCE REASONS (all roles) ============================ */
  App.page("absences", {
    roles: ["admin", "teacher", "parent"],
    render: async (el, params, stale) => {
      const role = App.profile.role;
      const today = App.todayStr();
      const from = /^\d{4}-\d{2}-\d{2}$/.test(params.from || "") ? params.from : App.addDays(today, -30);
      const to = /^\d{4}-\d{2}-\d{2}$/.test(params.to || "") ? params.to : App.addDays(today, 60);
      const only = params.only === "missing";
      const classId = params.class || "";
      const classes = role === "parent" ? [] : (role === "admin" ? await App.loadClasses() : await App.q(App.sb.rpc("my_classes")));
      const kids = role === "parent" ? await App.q(App.sb.rpc("my_children_summary")) : [];
      let rows = await App.q(App.sb.rpc("absences_report", { p_from: from, p_to: to, p_class_id: classId || null }));
      if (stale()) return;
      if (only) rows = rows.filter((r) => r.kind === "absent" && !r.reason);
      const go = (extra) => App.go("absences", { from, to, class: classId, only: only ? "missing" : undefined, ...extra });

      el.innerHTML = `
        <div class="page-head"><div><h1>Absence reasons</h1>
          <p class="muted">${role === "parent" ? "When your child is absent, please tell the school why. You can also inform the school in advance." : "Absent students and the reasons their parents sent."}</p></div>
          ${role === "parent" && kids.length ? '<button class="btn btn-primary" id="advance">Report an absence in advance</button>' : ""}</div>
        <div class="toolbar">
          <label class="field">From<input type="date" id="from" value="${from}"></label>
          <label class="field">To<input type="date" id="to" value="${to}"></label>
          ${classes.length > 1 || role === "admin" ? `<label class="field">Class<select id="cls">${App.options(classes, classId, { placeholder: "All classes" })}</select></label>` : ""}
          <label class="check" style="padding-bottom:9px"><input type="checkbox" id="only" ${only ? "checked" : ""}> Only absences without a reason</label>
        </div>
        <div class="card"><div class="table-wrap">${rows.length ? `<table>
          <thead><tr><th>Date</th><th>Student</th><th>Class</th><th>Type</th><th>Reason</th>${role === "parent" ? "<th></th>" : ""}</tr></thead>
          <tbody>${rows.map((r) => `<tr>
            <td>${App.fmtDate(r.att_date)}</td><td><b>${esc(r.full_name)}</b></td><td>${esc(r.class_name || "—")}</td>
            <td>${r.kind === "absent" ? App.statusBadge("absent") : App.statusBadge("notice", "Advance notice")}</td>
            <td>${r.reason ? esc(r.reason) : '<span class="badge amber">' + (role === "parent" ? "Reason needed" : "No reason yet") + "</span>"}</td>
            ${role === "parent" ? `<td class="actions"><button class="btn btn-sm ${r.reason ? "" : "btn-primary"}" data-s="${r.student_id}" data-d="${r.att_date}">${r.reason ? "Edit" : "Send reason"}</button>${r.kind === "notice" ? ` <button class="btn btn-sm btn-danger" data-w="1" data-s="${r.student_id}" data-d="${r.att_date}">Withdraw</button>` : ""}</td>` : ""}</tr>`).join("")}</tbody></table>`
          : `<div class="empty">${only ? "Every absence has a reason 🎉" : "No absences in this period."}</div>`}</div></div>`;

      el.querySelector("#from").onchange = (e) => e.target.value && go({ from: e.target.value });
      el.querySelector("#to").onchange = (e) => e.target.value && go({ to: e.target.value });
      el.querySelector("#only").onchange = (e) => go({ only: e.target.checked ? "missing" : undefined });
      const c = el.querySelector("#cls"); if (c) c.onchange = (e) => go({ class: e.target.value });
      const adv = el.querySelector("#advance");
      if (adv) adv.onclick = () => pickChild(kids, (k) => App.reasonForm({ studentId: k.student_id, studentName: k.full_name, date: null, existing: null, onDone: () => App.route() }));
      if (role === "parent") el.onclick = async (e) => {
        const s = e.target.dataset.s; if (!s) return;
        const r = rows.find((x) => x.student_id === s && x.att_date === e.target.dataset.d);
        if (e.target.dataset.w) {   // BUG-004: withdraw an advance notice
          if (!(await App.confirm(`Withdraw your advance absence notice for ${r.full_name} on ${App.fmtDate(r.att_date)}?`, { okText: "Withdraw" }))) return;
          try {
            // .select() returns the deleted rows, so a delete blocked by the database is never reported as success
            const gone = await App.q(App.sb.from("absence_reasons").delete().eq("student_id", s).eq("absence_date", r.att_date).select());
            if (!gone.length) throw new Error("This notice cannot be withdrawn.");
            App.toast("Notice withdrawn", "ok");
            App.route();
          } catch (err) { App.toast(App.errMsg(err), "err"); }
          return;
        }
        App.reasonForm({ studentId: s, studentName: r.full_name, date: r.att_date, existing: r.reason, kind: r.kind, onDone: () => App.route() });
      };
    },
  });
})();
