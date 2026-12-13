/* =====================================================================
   PAGE SHELL TESTS  (BUG-010 and BUG-013)
   - the page explains what went wrong when a script cannot be loaded
   - a <noscript> notice exists
   - no inline scripts and no inline click handlers remain (needed so that a
     Content-Security-Policy can be switched on later)
   - the Log out / Reload / Print buttons still work through data-act

   HOW TO RUN (needs Node.js), from the repository folder:
       cd tests
       npm install jsdom
       node page_shell_test.js
   Expected last line:  ALL PAGE SHELL CHECKS PASSED
   ===================================================================== */
const { JSDOM } = require("jsdom");
const fs = require("fs"), os = require("os"), path = require("path");
const ROOT = process.env.APP_ROOT || path.resolve(__dirname, "..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const bootJs = read("assets/boot.js");

async function shell() {   // a minimal page that behaves like index.html's body
  const dom = new JSDOM(`<!DOCTYPE html><body><div id="app"><div class="boot">Loading…</div></div></body>`,
    { url: "http://localhost/index.html", runScripts: "outside-only", pretendToBeVisual: true });
  await sleep(30);   // let jsdom fire its own page-ready event first, so it cannot fire again later
  // a real browser runs boot.js while the page is still loading; imitate that
  Object.defineProperty(dom.window.document, "readyState", { value: "loading", configurable: true });
  return dom.window;
}
const fireReady = (w) => w.document.dispatchEvent(new w.Event("DOMContentLoaded"));

(async () => {
  console.log("## static checks on the real files");
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  ok(scripts.length > 0 && scripts.every((m) => /\bsrc=/.test(m[1]) && m[2].trim() === ""), "index.html has no inline script (every <script> has a src)");
  ok(/<script src="assets\/boot\.js"><\/script>/.test(scripts[0][0]), "boot.js is the FIRST script");
  ok(/<noscript>[\s\S]*JavaScript[\s\S]*<\/noscript>/i.test(html), "index.html has a <noscript> message (BUG-013, TC-09)");
  ok(!/App\.start\(\)/.test(html), "index.html no longer calls App.start() directly");
  const files = ["index.html"].concat(fs.readdirSync(path.join(ROOT, "assets")).filter((f) => f.endsWith(".js")).map((f) => "assets/" + f));
  const handlers = [];
  files.forEach((f) => { const m = read(f).match(/\son(click|change|submit|input|load|error)\s*=/gi); if (m) handlers.push(f + " x" + m.length); });
  ok(handlers.length === 0, "no inline event handlers (onclick=, onchange=, ...) in index.html or assets/*.js" + (handlers.length ? "  FOUND: " + handlers.join(", ") : ""));
  const hdr = read("_headers");
  ["X-Frame-Options: DENY", "X-Content-Type-Options: nosniff", "Referrer-Policy:", "Permissions-Policy:"].forEach((h) =>
    ok(hdr.includes(h), "_headers enforces " + h.replace(":", "")));
  ok(/Content-Security-Policy-Report-Only:/.test(hdr) && /script-src 'self'/.test(hdr) && /connect-src 'self' https:\/\/\*\.supabase\.co/.test(hdr), "_headers has the Content-Security-Policy (report-only) allowing only this site and Supabase");

  console.log("\n## boot.js behaviour");
  let w = await shell(); w.App = { start: () => { w._started = (w._started || 0) + 1; return Promise.resolve(); } }; w.eval(bootJs); fireReady(w); await sleep(30);
  ok(w._started === 1 && !w.document.getElementById("boot-fatal"), "everything loaded: App.start() runs once and no error box is shown");

  w = await shell(); w.eval(bootJs); fireReady(w); await sleep(30);
  let box = w.document.getElementById("boot-fatal");
  ok(!!box && /core\.js/.test(box.textContent), "core.js missing (App undefined): a clear message names assets/core.js instead of 'Loading…' (TC-08)");
  ok(!/Loading…/.test(w.document.getElementById("app").textContent), "the 'Loading…' text is replaced");

  w = await shell(); w.eval(bootJs);
  const s1 = w.document.createElement("script"); s1.setAttribute("src", "assets/pages-parent.js"); w.document.head.appendChild(s1);
  s1.dispatchEvent(new w.Event("error")); w.App = { start: () => Promise.resolve() }; fireReady(w); await sleep(30);
  box = w.document.getElementById("boot-fatal");
  ok(!!box && /assets\/pages-parent\.js/.test(box.textContent), "any script that fails to load is named in the message (assets/pages-parent.js)");

  w = await shell(); w.eval(bootJs);
  const s2 = w.document.createElement("script"); s2.setAttribute("src", "https://cdn.example.com/extension.js"); w.document.head.appendChild(s2);
  s2.dispatchEvent(new w.Event("error")); w.App = { start: () => Promise.resolve() }; fireReady(w); await sleep(30);
  ok(!w.document.getElementById("boot-fatal"), "a failing script from ANOTHER site (e.g. a browser extension) does not stop the app");

  w = await shell(); w.App = { start: () => { throw new Error("config.js is not filled in"); } }; w.eval(bootJs); fireReady(w); await sleep(30);
  ok(/config\.js is not filled in/.test((w.document.getElementById("boot-fatal") || {}).textContent || ""), "App.start() throws: the error is shown, not swallowed");

  w = await shell(); w.App = { start: () => Promise.reject(new Error("database unreachable")) }; w.eval(bootJs); fireReady(w); await sleep(40);
  ok(/database unreachable/.test((w.document.getElementById("boot-fatal") || {}).textContent || ""), "App.start() rejects: the error is shown, not swallowed");

  w = await shell(); let calls = [];
  w.App = { start: () => Promise.resolve(), logout: () => calls.push("logout") }; w.print = () => calls.push("print");
  w.eval(bootJs); fireReady(w); await sleep(20);
  ["logout", "print"].forEach((a) => { const b = w.document.createElement("button"); b.setAttribute("data-act", a); b.innerHTML = "<span>x</span>"; w.document.body.appendChild(b); b.firstChild.click(); });
  ok(calls.join(",") === "logout,print", "data-act buttons work (Log out, Print), even when the inner element is clicked");

  console.log("\n## the real index.html, loaded from disk (core.js removed)");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shell-"));
  fs.cpSync(ROOT, tmp, { recursive: true, filter: (s) => !/[\\/](\.git|node_modules|database|docs|tests)([\\/]|$)/.test(s) });
  fs.rmSync(path.join(tmp, "assets", "core.js"));
  const dom = await JSDOM.fromFile(path.join(tmp, "index.html"), { runScripts: "dangerously", resources: "usable", pretendToBeVisual: true });
  await new Promise((r) => dom.window.addEventListener("load", r)); await sleep(300);
  const fatal = dom.window.document.getElementById("boot-fatal");
  ok(!!fatal && /assets\/core\.js/.test(fatal.textContent), "real page, core.js deleted: shows 'These required files could not be loaded: assets/core.js'");
  ok(!/^Loading…$/.test(dom.window.document.getElementById("app").textContent.trim()), "real page, core.js deleted: no longer stuck on 'Loading…'");

  console.log("\n" + (fails ? fails + " FAILED" : "ALL PAGE SHELL CHECKS PASSED")); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
