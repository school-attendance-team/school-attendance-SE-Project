/* =====================================================================
   boot.js  -  starts the application and explains what went wrong when it
   cannot start.  It must be the FIRST script in index.html.

   BUG-013  Before: if a script failed to load, the page stayed on "Loading…"
            with no message.  After: a clear message names the missing file.
   BUG-010  Before: index.html and the pages used an inline script and inline
            click handlers, which a Content-Security-Policy would block.
            After: no inline scripts or handlers remain; the three buttons
            (log out, reload, print) use data-act="…" and one listener below.
   ===================================================================== */
(function () {
  "use strict";

  var failed = [];   // files (scripts) that could not be loaded

  // Script load errors do not bubble, so listen in the capture phase.
  window.addEventListener("error", function (e) {
    var t = e && e.target;
    if (t && t.tagName === "SCRIPT") {
      var src = t.getAttribute("src") || "";
      if (src && !/^(https?:)?\/\//i.test(src)) failed.push(src);   // our own relative files only
    }
  }, true);

  function showFatal(title, lines) {
    var root = document.getElementById("app") || document.body;
    root.textContent = "";
    var box = document.createElement("div");
    box.id = "boot-fatal";
    box.setAttribute("role", "alert");
    box.style.cssText = "max-width:560px;margin:12vh auto;padding:24px;font-family:system-ui,Arial,sans-serif;" +
      "border:1px solid #fca5a5;background:#fef2f2;border-radius:12px;color:#7f1d1d;line-height:1.5";
    var h = document.createElement("h2");
    h.textContent = title;
    h.style.cssText = "margin:0 0 10px;font-size:1.25rem";
    box.appendChild(h);
    lines.forEach(function (text) {
      var p = document.createElement("p");
      p.textContent = text;
      p.style.cssText = "margin:0 0 8px";
      box.appendChild(p);
    });
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "Reload the page";
    b.setAttribute("data-act", "reload");
    b.style.cssText = "margin-top:8px;padding:8px 14px;border:0;border-radius:8px;background:#b91c1c;color:#fff;cursor:pointer;font-size:1rem";
    box.appendChild(b);
    root.appendChild(box);
  }

  function fatal(err) {
    var detail = err && err.message ? String(err.message) : String(err || "unknown error");
    showFatal("The application could not start", [
      "Something went wrong while starting. Please reload the page (Ctrl+F5). If it keeps happening, tell your administrator.",
      "Technical detail: " + detail,
    ]);
  }

  function start() {
    var unique = failed.filter(function (f, i) { return failed.indexOf(f) === i; });
    if (unique.length) {
      showFatal("The application could not start", [
        "These required files could not be loaded: " + unique.join(", ") + ".",
        "Please check your internet connection and reload the page (Ctrl+F5). If it keeps happening, tell your administrator.",
      ]);
      return;
    }
    if (!window.App || typeof window.App.start !== "function") {
      showFatal("The application could not start", [
        "The main program file (assets/core.js) did not load correctly.",
        "Please reload the page (Ctrl+F5). If it keeps happening, tell your administrator.",
      ]);
      return;
    }
    try {
      var p = window.App.start();
      if (p && typeof p.catch === "function") p.catch(fatal);
    } catch (err) { fatal(err); }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();

  // Buttons that used inline click handlers before (needed for a Content-Security-Policy).
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-act]") : null;
    if (!el) return;
    var act = el.getAttribute("data-act");
    if (act === "logout") { if (window.App && typeof window.App.logout === "function") window.App.logout(); }
    else if (act === "reload") window.location.reload();
    else if (act === "print") window.print();
  });
})();
