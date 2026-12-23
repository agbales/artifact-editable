// Edit mode for a claude.ai artifact page.
// Open the page with #edit, click any text, type. Each change saves to the
// artifact's db at copy/<hash>, which only the owner and editors may write.
// Paste inside a <script> at the very end of <body>, after the page's own scripts
// have rendered. Set SEL and ROOT for the page; nothing else should need changing.
{
  // Elements whose text may be edited. Only ones with plain text (no child elements) are used.
  const SEL = "h1,h2,h3,h4,p,li,figcaption,label,legend,dt,dd,td,th,blockquote";
  // Container to search. Falls back to <body>.
  const ROOT = "main";

  const root = document.querySelector(ROOT) || document.body;
  const byKey = {}, docs = {}, exists = {}, busy = {}, timers = {};
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  const norm = s => s.replace(/\s+/g, " ").trim();
  const keyOf = n => { const p = []; let c = n; while (c && c !== root && !c.id) { p.unshift([...c.parentElement.children].indexOf(c)); c = c.parentElement; } return ((c && c.id) || "root") + ":" + p.join("."); };
  for (const n of root.querySelectorAll(SEL)) {
    if (n.childElementCount || !n.textContent.trim() || n.closest("button,a,select,dialog,[data-no-edit]")) continue;
    const k = keyOf(n); n.dataset.k = k; n.dataset.orig = n.textContent; byKey[k] = n;
  }

  const css = document.createElement("style");
  css.textContent = `
.editing [data-k]{cursor:text;border-radius:3px}
.editing [data-k]:hover{outline:1px dashed #3774cf;outline-offset:2px}
.editing [data-k]:focus{outline:2px solid #3774cf;outline-offset:2px}
.editing [data-k].edited{background:rgb(55 116 207 / .14)}
#editbar{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:flex;gap:12px;align-items:center;flex-wrap:wrap;max-width:calc(100vw - 32px);background:#151513;color:#fff;border-radius:999px;padding:8px 8px 8px 18px;font:500 14px/1.3 system-ui,sans-serif;box-shadow:0 6px 24px rgb(0 0 0 / .25)}
#editbar[hidden]{display:none}
#editbar button{font:600 14px system-ui,sans-serif;border:0;border-radius:999px;padding:8px 16px;min-height:40px;cursor:pointer;background:#fff;color:#151513}
#editbar button:focus-visible{outline:2px solid #7aa6ea;outline-offset:2px}
#editbar .err{color:#ffb4b4}`;
  document.head.append(css);
  const bar = document.createElement("div");
  bar.id = "editbar"; bar.hidden = true;
  bar.innerHTML = '<span id="editmsg" aria-live="polite">Editing page text</span><button type="button" id="editdone">Done</button>';
  document.body.append(bar);
  const m = bar.querySelector("#editmsg");

  const pt = (() => { const d = document.createElement("div"); try { d.contentEditable = "plaintext-only"; return d.contentEditable === "plaintext-only" ? "plaintext-only" : "true"; } catch (e) { return "true"; } })();
  const hasClaude = !!(window.claude && window.claude.use);
  let db = null, ready = false, editing = false;
  const msg = (t, err) => { m.textContent = t; m.classList.toggle("err", !!err); };
  const count = () => { const c = Object.values(byKey).filter(n => n.classList.contains("edited")).length; return `${c} ${c === 1 ? "section" : "sections"} edited`; };
  let doneTimer;
  const show = n => {
    const d = docs[n.dataset.k];
    const t = d && d.original === n.dataset.orig ? d.text : n.dataset.orig;
    n.classList.toggle("edited", t !== n.dataset.orig);
    if (n !== document.activeElement && n.textContent !== t) n.textContent = t;
  };
  function setEdit(on) {
    editing = on;
    const live = on && db && ready;
    document.body.classList.toggle("editing", !!live);
    bar.hidden = !on;
    for (const n of Object.values(byKey)) { if (live) n.contentEditable = pt; else n.removeAttribute("contenteditable"); }
    if (on) msg(!hasClaude ? "Open this page in claude.ai to change the text." : db === null && ready ? "Sign in to claude.ai to change the text." : !ready ? "Loading saved text…" : "Click any text to change it · " + count(), !hasClaude);
  }
  async function save(n) {
    const k = n.dataset.k, orig = n.dataset.orig, ref = db.doc("copy/" + hash(k));
    const text = norm(n.textContent) === norm(orig) ? orig : n.textContent;
    docs[k] = text === orig ? undefined : { key: k, original: orig, text };
    n.classList.toggle("edited", text !== orig);
    if (busy[k]) { busy[k].again = true; return; }
    busy[k] = { again: false }; clearTimeout(doneTimer); msg(count() + " · Saving…");
    try {
      do {
        busy[k].again = false;
        const d = docs[k];
        if (d) { await ref.set({ ...d, updatedAt: new Date().toISOString() }); exists[k] = true; }
        else if (exists[k]) { await ref.delete(); exists[k] = false; }
      } while (busy[k].again);
      msg(count() + " · Saved"); clearTimeout(doneTimer); doneTimer = setTimeout(() => { if (editing) msg(count()); }, 1500);
    } catch (e) {
      msg(e && e.code === "permission_denied" ? "Only the page's owner or editors can change its text." : "Couldn't save. Check your connection and type again to retry.", true);
    } finally { delete busy[k]; }
  }
  const target = e => editing && ready && db && e.target.closest ? e.target.closest("[data-k]") : null;
  root.addEventListener("input", e => { const n = target(e); if (!n) return; clearTimeout(timers[n.dataset.k]); timers[n.dataset.k] = setTimeout(() => save(n), 700); });
  root.addEventListener("focusout", e => {
    const n = target(e); if (!n) return;
    const k = n.dataset.k; clearTimeout(timers[k]);
    if (!n.textContent.trim() || norm(n.textContent) === norm(n.dataset.orig)) n.textContent = n.dataset.orig;
    const d = docs[k];
    if (n.textContent !== (d ? d.text : n.dataset.orig)) save(n); else show(n);
  });
  root.addEventListener("click", e => { if (target(e) && e.target.closest("label")) e.preventDefault(); }, true);
  root.addEventListener("keydown", e => { const n = target(e); if (n && (e.key === "Escape" || e.key === "Enter")) { e.preventDefault(); n.blur(); } });
  bar.querySelector("#editdone").addEventListener("click", () => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); setEdit(false); try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} });
  const want = () => location.hash === "#edit";
  addEventListener("hashchange", () => setEdit(want()));
  setEdit(want());

  if (hasClaude) {
    window.claude.use("db").then(d => {
      db = d;
      if (!d) { ready = true; setEdit(editing); return; }
      const timer = setTimeout(() => { if (!ready && editing) msg("Saved text didn't load. Reload to try again.", true); }, 10000);
      d.collection("copy").onSnapshot(s => {
        const seen = {};
        for (const x of s.docs) {
          const v = x.data(); if (!v || !v.key) continue;
          seen[v.key] = 1; exists[v.key] = true;
          if (!busy[v.key]) docs[v.key] = { key: v.key, original: v.original, text: v.text };
        }
        for (const k of Object.keys(docs)) if (!seen[k] && !busy[k]) { delete docs[k]; exists[k] = false; }
        for (const n of Object.values(byKey)) show(n);
        if (!ready && (!s.metadata || !s.metadata.fromCache)) { ready = true; clearTimeout(timer); setEdit(editing); }
      }, () => { clearTimeout(timer); if (editing) msg("Saved text didn't load. Reload to try again.", true); });
    }).catch(() => { ready = true; setEdit(editing); });
  }
}
