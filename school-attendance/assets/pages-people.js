/* =====================================================================
   PEOPLE (administrator only) – classes, teachers, students, parents
   ===================================================================== */
(function () {
  const { esc } = App;

  /** Loads all rows (Supabase returns max 1000 rows per request). */
  App.fetchAll = async (build) => {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const rows = await App.q(build().range(from, from + 999));
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  };
  App.loadClasses = () => App.q(App.sb.from("classes").select("id, name, incharge_teacher_id").order("name"));
  App.loadTeachers = () => App.q(App.sb.from("teachers").select("*").order("full_name"));

  const loginBadge = (row) =>
    row.profile_id ? '<span class="badge green">Can log in</span>'
      : '<span class="badge amber" title="They must register on the website with this email">Not registered yet</span>';

  const clean = (v) => { const o = {}; for (const k in v) o[k] = v[k] === "" ? null : v[k]; return o; };
  const studentLabel = (s) => `${s.full_name}${s.classes ? " · " + s.classes.name : ""}${s.roll_no ? " · #" + s.roll_no : ""}`;

  /* ============================ CLASSES ============================ */
  App.page("classes", {
    roles: ["admin"],
    render: async (el, params, stale) => {
      const [classes, teachers, students] = await Promise.all([
        App.loadClasses(), App.loadTeachers(),
        App.fetchAll(() => App.sb.from("students").select("id, class_id")),
      ]);
      if (stale()) return;
      const tBy = Object.fromEntries(teachers.map((t) => [t.id, t]));
      const count = {};
      students.forEach((s) => { if (s.class_id) count[s.class_id] = (count[s.class_id] || 0) + 1; });

      el.innerHTML = `
        <div class="page-head"><div><h1>Classes</h1><p class="muted">Create classes and choose the <b>incharge teacher</b> of each class. Only the incharge can mark that class's attendance.</p></div>
          <button class="btn btn-primary" id="add">+ Add class</button></div>
        <div class="card"><div class="table-wrap">${classes.length ? `<table>
          <thead><tr><th>Class</th><th>Incharge teacher</th><th class="num">Students</th><th></th></tr></thead>
          <tbody>${classes.map((c) => `<tr>
            <td><b>${esc(c.name)}</b></td>
            <td>${c.incharge_teacher_id && tBy[c.incharge_teacher_id] ? esc(tBy[c.incharge_teacher_id].full_name) : '<span class="badge amber">No incharge yet</span>'}</td>
            <td class="num">${count[c.id] || 0}</td>
            <td class="actions"><a class="btn btn-sm" href="#/progress?tab=classes&class=${c.id}">Progress</a>
              <a class="btn btn-sm" href="#/students?class=${c.id}">Students</a>
              <button class="btn btn-sm" data-edit="${c.id}">Edit</button>
              <button class="btn btn-sm btn-danger" data-del="${c.id}">Delete</button></td></tr>`).join("")}</tbody></table>`
          : `<div class="empty">No classes yet. Click “+ Add class”.</div>`}</div></div>`;

      const fields = () => [
        { name: "name", label: "Class name", required: true, placeholder: "e.g. Grade 5 - A", full: true },
        { name: "incharge_teacher_id", label: "Incharge teacher", type: "select", full: true,
          options: [{ value: "", label: "— Nobody yet —" }, ...teachers.map((t) => ({ value: t.id, label: t.full_name }))],
          help: "This teacher gets access to mark attendance of this class and see its history." },
      ];
      el.querySelector("#add").onclick = () => App.formModal({
        title: "Add class", fields: fields(),
        onSubmit: async (v) => { await App.q(App.sb.from("classes").insert(clean(v))); App.toast("Class added", "ok"); App.route(); },
      });
      el.onclick = async (e) => {
        const id = e.target.dataset.edit || e.target.dataset.del;
        if (!id) return;
        const c = classes.find((x) => x.id === id);
        if (e.target.dataset.edit) {
          App.formModal({
            title: "Edit class", fields: fields(), values: c,
            onSubmit: async (v) => { await App.q(App.sb.from("classes").update(clean(v)).eq("id", id)); App.toast("Saved", "ok"); App.route(); },
          });
        } else if (await App.confirm(`Delete class “${c.name}”? Its students stay in the system but will have no class. (A class that already has attendance records cannot be deleted.)`)) {
          try { await App.q(App.sb.from("classes").delete().eq("id", id)); App.toast("Deleted", "ok"); App.route(); }
          catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
    },
  });

  /* ============================ TEACHERS ============================ */
  App.page("teachers", {
    roles: ["admin"],
    render: async (el, params, stale) => {
      const [teachers, classes] = await Promise.all([App.loadTeachers(), App.loadClasses()]);
      if (stale()) return;
      const inchargeOf = (tid) => classes.filter((c) => c.incharge_teacher_id === tid).map((c) => c.name);

      el.innerHTML = `
        <div class="page-head"><div><h1>Teachers</h1><p class="muted">${teachers.length} teacher${teachers.length === 1 ? "" : "s"}. A teacher logs in with the email you enter here.</p></div>
          <button class="btn btn-primary" id="add">+ Add teacher</button></div>
        <div class="card"><div class="table-wrap">${teachers.length ? `<table>
          <thead><tr><th>Name</th><th>Email / login</th><th>Phone</th><th>Incharge of</th><th></th></tr></thead>
          <tbody>${teachers.map((t) => {
            const cl = inchargeOf(t.id);
            return `<tr><td><b>${esc(t.full_name)}</b></td>
              <td>${esc(t.email)}<div>${loginBadge(t)}</div></td><td>${esc(t.phone || "")}</td>
              <td>${cl.length ? cl.map((n) => `<span class="badge blue">${esc(n)}</span>`).join(" ") : '<span class="muted">—</span>'}</td>
              <td class="actions"><a class="btn btn-sm" href="#/progress?tab=teachers&teacher=${t.id}">Progress</a>
                <button class="btn btn-sm" data-edit="${t.id}">Edit</button>
                <button class="btn btn-sm btn-danger" data-del="${t.id}">Delete</button></td></tr>`;
          }).join("")}</tbody></table>` : `<div class="empty">No teachers yet. Click “+ Add teacher”.</div>`}</div></div>`;

      const fields = [
        { name: "full_name", label: "Full name", required: true },
        { name: "email", label: "Login email", type: "email", required: true, help: "The teacher registers on the website with this email." },
        { name: "phone", label: "Phone" },
      ];
      el.querySelector("#add").onclick = () => App.formModal({
        title: "Add teacher", fields,
        onSubmit: async (v) => { await App.q(App.sb.from("teachers").insert(clean(v))); App.toast("Teacher added", "ok"); App.route(); },
      });
      el.onclick = async (e) => {
        const id = e.target.dataset.edit || e.target.dataset.del;
        if (!id) return;
        const t = teachers.find((x) => x.id === id);
        if (e.target.dataset.edit) {
          App.formModal({
            title: "Edit teacher", fields, values: t,
            onSubmit: async (v) => { await App.q(App.sb.from("teachers").update(clean(v)).eq("id", id)); App.toast("Saved", "ok"); App.route(); },
          });
        } else if (await App.confirm(`Delete teacher ${t.full_name}? Their attendance records and leave notices will be deleted too, and the classes they are incharge of will have no incharge. This cannot be undone.`)) {
          try { await App.q(App.sb.from("teachers").delete().eq("id", id)); App.toast("Teacher deleted", "ok"); App.route(); }
          catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
    },
  });

  /* ============================ STUDENTS ============================ */
  App.page("students", {
    roles: ["admin"],
    render: async (el, params, stale) => {
      const [classes, students, links] = await Promise.all([
        App.loadClasses(),
        App.fetchAll(() => App.sb.from("students").select("*, classes(name)").order("full_name")),
        App.fetchAll(() => App.sb.from("student_parents").select("student_id, parents(id, full_name, email, profile_id)")),
      ]);
      if (stale()) return;
      const parentsOf = {};
      links.forEach((l) => { if (l.parents) (parentsOf[l.student_id] = parentsOf[l.student_id] || []).push(l.parents); });
      const state = { cls: params.class || "", search: "" };

      el.innerHTML = `
        <div class="page-head"><div><h1>Students</h1><p class="muted">${students.length} student${students.length === 1 ? "" : "s"}</p></div>
          <button class="btn btn-primary" id="add">+ Add student</button></div>
        <div class="toolbar">
          <label class="field">Class<select id="f-class">${App.options(classes, state.cls, { placeholder: "All classes" })}</select></label>
          <label class="field grow">Search<input id="f-search" placeholder="Name, roll no, parent…"></label>
        </div>
        <div class="card"><div class="table-wrap" id="list"></div></div>`;

      const filtered = () => students.filter((s) =>
        (!state.cls || s.class_id === state.cls) &&
        (!state.search || [s.full_name, s.roll_no, ...(parentsOf[s.id] || []).map((p) => p.full_name + " " + p.email)].join(" ").toLowerCase().includes(state.search)));

      const draw = () => {
        const rows = filtered();
        el.querySelector("#list").innerHTML = rows.length ? `<table>
          <thead><tr><th>Roll</th><th>Name</th><th>Class</th><th>Parent access</th><th></th></tr></thead>
          <tbody>${rows.map((s) => {
            const ps = parentsOf[s.id] || [];
            return `<tr><td>${esc(s.roll_no || "")}</td><td><b>${esc(s.full_name)}</b></td>
              <td>${s.classes ? esc(s.classes.name) : '<span class="badge amber">No class</span>'}</td>
              <td>${ps.length ? ps.map((p) => `${esc(p.full_name)} ${p.profile_id ? "" : '<span class="badge amber" title="Not registered yet">pending</span>'}`).join("<br>") : '<span class="badge">No parent linked</span>'}</td>
              <td class="actions"><a class="btn btn-sm" href="#/progress?tab=students&class=${s.class_id || ""}&student=${s.id}">Progress</a>
                <button class="btn btn-sm" data-parent="${s.id}">+ Parent</button>
                <button class="btn btn-sm" data-edit="${s.id}">Edit</button>
                <button class="btn btn-sm btn-danger" data-del="${s.id}">Delete</button></td></tr>`;
          }).join("")}</tbody></table>`
          : `<div class="empty">No students found. ${students.length ? "Try changing the filter." : "Click “+ Add student”."}</div>`;
      };
      draw();
      el.querySelector("#f-class").onchange = (e) => { state.cls = e.target.value; draw(); };
      el.querySelector("#f-search").oninput = (e) => { state.search = e.target.value.trim().toLowerCase(); draw(); };

      const classOpts = [{ value: "", label: "— No class —" }, ...classes.map((c) => ({ value: c.id, label: c.name }))];
      const baseFields = [
        { name: "full_name", label: "Student name", required: true, full: true },
        { name: "roll_no", label: "Roll number" },
        { name: "class_id", label: "Class", type: "select", options: classOpts },
      ];
      const parentFields = [
        { name: "parent_name", label: "Parent name" },
        { name: "parent_email", label: "Parent login email", type: "email", help: "The parent registers with this email to see the child's attendance." },
        { name: "parent_phone", label: "Parent phone" },
      ];
      const linkParent = (studentId, v) => App.q(App.sb.rpc("link_parent", {
        p_student_id: studentId, p_name: v.parent_name, p_email: v.parent_email, p_phone: v.parent_phone }));

      el.querySelector("#add").onclick = () => App.formModal({
        title: "Add student", fields: [...baseFields, ...parentFields], values: { class_id: state.cls },
        onSubmit: async (v) => {
          if (v.parent_email && !v.parent_name) throw new Error("Please enter the parent's name too (or clear the parent email).");
          const row = await App.q(App.sb.from("students").insert(clean({ full_name: v.full_name, roll_no: v.roll_no, class_id: v.class_id })).select("id").single());
          if (v.parent_email) {
            try { await linkParent(row.id, v); }
            catch (err) { App.toast("Student added, but the parent could not be linked: " + App.errMsg(err), "err"); return App.route(); }
          }
          App.toast("Student added", "ok"); App.route();
        },
      });

      el.querySelector("#list").onclick = async (e) => {
        const id = e.target.dataset.edit || e.target.dataset.del || e.target.dataset.parent;
        if (!id) return;
        const s = students.find((x) => x.id === id);
        if (e.target.dataset.edit) {
          App.formModal({
            title: "Edit student", fields: baseFields, values: s,
            onSubmit: async (v) => { await App.q(App.sb.from("students").update(clean(v)).eq("id", id)); App.toast("Saved", "ok"); App.route(); },
          });
        } else if (e.target.dataset.parent) {
          App.formModal({
            title: `Give a parent access to ${s.full_name}`, fields: parentFields.map((f) => ({ ...f, required: f.name !== "parent_phone" })),
            submitText: "Give access",
            onSubmit: async (v) => { await linkParent(id, v); App.toast("Parent linked", "ok"); App.route(); },
          });
        } else if (await App.confirm(`Delete student ${s.full_name}? All of their attendance records and absence reasons will be deleted too. This cannot be undone.`)) {
          try { await App.q(App.sb.from("students").delete().eq("id", id)); App.toast("Student deleted", "ok"); App.route(); }
          catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
    },
  });

  /* ============================ PARENTS ============================ */
  App.page("parents", {
    roles: ["admin"],
    render: async (el, params, stale) => {
      const [parents, students, links] = await Promise.all([
        App.fetchAll(() => App.sb.from("parents").select("*").order("full_name")),
        App.fetchAll(() => App.sb.from("students").select("id, full_name, roll_no, classes(name)").order("full_name")),
        App.fetchAll(() => App.sb.from("student_parents").select("student_id, parent_id")),
      ]);
      if (stale()) return;
      const sBy = Object.fromEntries(students.map((s) => [s.id, s]));
      const kids = (pid) => links.filter((l) => l.parent_id === pid).map((l) => l.student_id);

      el.innerHTML = `
        <div class="page-head"><div><h1>Parents</h1><p class="muted">A parent can only see the children you link here.</p></div>
          <button class="btn btn-primary" id="add">+ Add parent</button></div>
        <div class="card"><div class="table-wrap">${parents.length ? `<table>
          <thead><tr><th>Name</th><th>Email / login</th><th>Phone</th><th>Children</th><th></th></tr></thead>
          <tbody>${parents.map((p) => {
            const ks = kids(p.id);
            return `<tr><td><b>${esc(p.full_name)}</b></td><td>${esc(p.email)}<div>${loginBadge(p)}</div></td><td>${esc(p.phone || "")}</td>
              <td>${ks.length ? ks.map((id) => sBy[id] ? `<div>${esc(sBy[id].full_name)} <span class="muted small">${sBy[id].classes ? esc(sBy[id].classes.name) : ""}</span></div>` : "").join("") : '<span class="badge amber">No child linked</span>'}</td>
              <td class="actions"><button class="btn btn-sm" data-edit="${p.id}">Edit</button><button class="btn btn-sm btn-danger" data-del="${p.id}">Delete</button></td></tr>`;
          }).join("")}</tbody></table>` : `<div class="empty">No parents yet. Click “+ Add parent”, or add a parent while adding a student.</div>`}</div></div>`;

      const fields = () => [
        { name: "full_name", label: "Full name", required: true },
        { name: "email", label: "Login email", type: "email", required: true, help: "The parent registers with this email." },
        { name: "phone", label: "Phone" },
        { name: "children", label: "Children this parent can see", type: "checklist", options: students.map((s) => ({ value: s.id, label: studentLabel(s) })) },
      ];
      const syncChildren = async (parentId, wanted, current) => {
        const add = wanted.filter((id) => !current.includes(id));
        const remove = current.filter((id) => !wanted.includes(id));
        if (add.length) await App.q(App.sb.from("student_parents").insert(add.map((student_id) => ({ student_id, parent_id: parentId }))));
        if (remove.length) await App.q(App.sb.from("student_parents").delete().eq("parent_id", parentId).in("student_id", remove));
      };

      el.querySelector("#add").onclick = () => App.formModal({
        title: "Add parent", fields: fields(),
        onSubmit: async (v) => {
          const { children, ...rest } = v;
          const row = await App.q(App.sb.from("parents").insert(clean(rest)).select("id").single());
          await syncChildren(row.id, children, []);
          App.toast("Parent added", "ok"); App.route();
        },
      });
      el.onclick = async (e) => {
        const id = e.target.dataset.edit || e.target.dataset.del;
        if (!id) return;
        const p = parents.find((x) => x.id === id);
        if (e.target.dataset.edit) {
          const current = kids(id);
          App.formModal({
            title: "Edit parent", fields: fields(), values: { ...p, children: current },
            onSubmit: async (v) => {
              const { children, ...rest } = v;
              await App.q(App.sb.from("parents").update(clean(rest)).eq("id", id));
              await syncChildren(id, children, current);
              App.toast("Saved", "ok"); App.route();
            },
          });
        } else if (await App.confirm(`Delete parent ${p.full_name}? They will lose access to their children's records. The students themselves are not deleted.`)) {
          try { await App.q(App.sb.from("parents").delete().eq("id", id)); App.toast("Parent deleted", "ok"); App.route(); }
          catch (err) { App.toast(App.errMsg(err), "err"); }
        }
      };
    },
  });
})();
