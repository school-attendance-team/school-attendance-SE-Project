/* =====================================================================
   ADMIN – user accounts (roles) and school settings
   ===================================================================== */
(function () {
  const { esc } = App;

  App.page("users", {
    roles: ["admin"],
    render: async (el, params, stale) => {
      const [profiles, teachers, parents] = await Promise.all([
        App.fetchAll(() => App.sb.from("profiles").select("*").order("created_at", { ascending: false })),
        App.q(App.sb.from("teachers").select("profile_id, full_name").not("profile_id", "is", null)),
        App.q(App.sb.from("parents").select("profile_id, full_name").not("profile_id", "is", null)),
      ]);
      if (stale()) return;
      const tBy = Object.fromEntries(teachers.map((t) => [t.profile_id, t]));
      const pBy = Object.fromEntries(parents.map((t) => [t.profile_id, t]));
      let filter = params.filter || "";

      el.innerHTML = `
        <div class="page-head"><div><h1>User accounts</h1><p class="muted">Everyone who belongs to your school</p></div></div>
        <div class="notice" style="margin-bottom:16px"><b>How roles are given:</b> add the person on the <a href="#/teachers">Teachers</a> or <a href="#/parents">Parents</a> page with their email.
          When they register with that same email they automatically become Teacher or Parent. People who register with an email you have not added are <b>not part of your school</b> and see nothing of it.</div>
        <div class="toolbar"><label class="field">Show<select id="f"><option value="">All roles</option>${["admin", "teacher", "parent", "pending"].map((r) => `<option ${r === filter ? "selected" : ""}>${r}</option>`).join("")}</select></label></div>
        <div class="card"><div class="table-wrap" id="list"></div></div>`;
      const draw = () => {
        const rows = profiles.filter((p) => !filter || p.role === filter);
        el.querySelector("#list").innerHTML = rows.length ? `<table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Linked to</th><th>Registered</th><th></th></tr></thead>
          <tbody>${rows.map((p) => {
            const link = tBy[p.id] ? `Teacher: ${esc(tBy[p.id].full_name)}` : pBy[p.id] ? `Parent: ${esc(pBy[p.id].full_name)}` : '<span class="muted">—</span>';
            const self = p.id === App.profile.id;
            return `<tr><td><b>${esc(p.full_name || "")}</b>${self ? ' <span class="badge">you</span>' : ""}</td><td>${esc(p.email)}</td><td>${App.statusBadge(p.role)}</td><td>${link}</td>
              <td class="small muted">${new Date(p.created_at).toLocaleDateString()}</td>
              <td class="actions">${p.role === "admin" ? `<button class="btn btn-sm" data-auto="${p.id}">Remove admin</button>` : `<button class="btn btn-sm" data-admin="${p.id}">Make admin</button>`}</td></tr>`;
          }).join("")}</tbody></table>` : `<div class="empty">No accounts.</div>`;
      };
      draw();
      el.querySelector("#f").onchange = (e) => { filter = e.target.value; draw(); };
      el.querySelector("#list").onclick = async (e) => {
        const id = e.target.dataset.admin || e.target.dataset.auto;
        if (!id) return;
        const p = profiles.find((x) => x.id === id);
        const toAdmin = !!e.target.dataset.admin;
        const ok = await App.confirm(toAdmin
          ? `Give ${p.full_name || p.email} full administrator access? They will be able to change everything.`
          : `Remove administrator access from ${p.full_name || p.email}? They go back to Teacher / Parent / Pending automatically.`,
          { okText: toAdmin ? "Make admin" : "Remove admin", danger: !toAdmin });
        if (!ok) return;
        try {
          await App.q(App.sb.rpc("set_user_role", { p_user_id: id, p_role: toAdmin ? "admin" : "auto" }));
          App.toast("Role updated", "ok");
          if (id === App.profile.id) return App.reboot();
          App.route();
        } catch (err) { App.toast(App.errMsg(err), "err"); }
      };
    },
  });

  App.page("settings", {
    roles: ["admin"],
    render: async (el) => {
      await App.loadSettings();
      const s = App.settings;
      const wd = s.working_days || [];
      el.innerHTML = `
        <div class="page-head"><div><h1>Settings</h1><p class="muted">School details and attendance rules</p></div></div>
        <div class="card card-pad" style="max-width:640px"><form id="f" class="stack">
          <label class="field">School name<input name="school_name" value="${esc(s.school_name)}" required></label>
          <label class="field">Time zone<input name="timezone" value="${esc(s.timezone)}" required><span class="small muted" style="font-weight:400">Pakistan = Asia/Karachi. “Today” and teacher check-in times follow this time zone.</span></label>
          <div class="field">Working days<div class="days-pick">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<label><input type="checkbox" name="wd" value="${d}" ${wd.includes(d) ? "checked" : ""}> ${App.DAYS_SHORT[d]}</label>`).join("")}</div></div>
          <div class="form-grid">
            <label class="field">Teachers' start time<input type="time" name="start" value="${App.fmtTime(s.staff_start_time)}" required></label>
            <label class="field">Grace minutes<input type="number" name="grace" min="0" max="180" value="${esc(s.late_grace_minutes)}"></label>
          </div>
          <div class="small muted" style="margin-top:-6px">A teacher who marks his attendance after start time + grace minutes is recorded as <b>Late</b>.</div>
          <label class="field">Low attendance warning below (%)<input type="number" name="thr" min="1" max="100" value="${esc(s.low_attendance_threshold)}" style="max-width:120px"></label>
          <div class="notice small">Attendance % = (Present + Late) ÷ (Present + Late + Absent) × 100. Teacher leave days are not counted against a teacher.</div>
          <button class="btn btn-primary">Save settings</button>
        </form></div>`;
      el.querySelector("#f").onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target;
        const name = f.elements.school_name.value.trim(), thr = Number(f.elements.thr.value);
        const days = [...f.querySelectorAll('input[name="wd"]:checked')].map((i) => Number(i.value));
        if (!name) return App.toast("School name is required", "err");
        if (!days.length) return App.toast("Choose at least one working day", "err");
        if (!(thr > 0 && thr <= 100)) return App.toast("Threshold must be between 1 and 100", "err");
        try {
          // each school has its own settings row
          await App.q(App.sb.from("schools").update({ name, timezone: f.elements.timezone.value.trim(), working_days: days,
            staff_start_time: f.elements.start.value, late_grace_minutes: Number(f.elements.grace.value || 0), low_attendance_threshold: thr }).eq("id", App.profile.school_id));
          App.toast("Settings saved", "ok");
          App.reboot();
        } catch (err) { App.toast(App.errMsg(err), "err"); }
      };
    },
  });
})();
