// Edit mode for a claude.ai artifact page.
// Open the page with #edit, click any text, type. Each change saves to the
// artifact's db at copy/<hash>, which only the owner and editors may write.
// Paste inside a <script> at the very end of <body>, after the page's own scripts
// have rendered. Set SEL and ROOT for the page; nothing else should need changing.
{
  // ---- Settings ----------------------------------------------------------
  // Elements whose text may be edited. Only ones with plain text (no child elements) are used.
  const SEL = "h1,h2,h3,h4,p,li,figcaption,label,legend,dt,dd,td,th,blockquote";
  // Container to search. Falls back to <body>.
  const ROOT = "main";
  const EDIT_HASH = "#edit";
  const COLLECTION = "copy";
  const SAVE_DELAY_MS = 700;
  const LOAD_TIMEOUT_MS = 10000;

  // ---- Text helpers ------------------------------------------------------
  const norm = s => s.replace(/\s+/g, " ").trim();
  // Like norm, but keeps the line breaks a person typed with Shift+Enter.
  const clean = s => s.split("\n").map(norm).join("\n").replace(/^\n+|\n+$/g, "");
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // ---- Editable elements -------------------------------------------------
  const root = document.querySelector(ROOT) || document.body;

  // A stable key: the nearest ancestor id, then the child-index path down to the element.
  function keyOf(el) {
    const path = [];
    let node = el;
    while (node && node !== root && !node.id) {
      path.unshift([...node.parentElement.children].indexOf(node));
      node = node.parentElement;
    }
    return `${(node && node.id) || "root"}:${path.join(".")}`;
  }

  function isEditable(el) {
    return !el.childElementCount && el.textContent.trim() && !el.closest("button,a,select,dialog,[data-no-edit]");
  }

  // orig is the text exactly as the HTML has it, used to match saved edits.
  // base is the same text with source line breaks flattened to spaces, which looks
  // identical, so the only breaks that ever show are ones a person typed.
  function collectTargets() {
    const found = [...root.querySelectorAll(SEL)].filter(isEditable);
    for (const el of found) {
      el.dataset.k = keyOf(el);
      el.dataset.orig = el.textContent;
      el.dataset.base = el.textContent.replace(/\s*\n\s*/g, " ");
      if (el.textContent !== el.dataset.base) el.textContent = el.dataset.base;
    }
    return found;
  }

  // ---- Saved edits -------------------------------------------------------
  // saved[key] = { original, text } for every edit that differs from the HTML.
  const saved = {};

  // The text an element should show: its saved edit, if that edit was made on today's HTML.
  function shownText(el) {
    const edit = saved[el.dataset.k];
    return edit && edit.original === el.dataset.orig ? edit.text : el.dataset.base;
  }

  function render(el) {
    const text = shownText(el);
    el.classList.toggle("edited", text !== el.dataset.base);
    el.classList.toggle("removed", text === "");
    el.classList.toggle("breaks", text.includes("\n"));
    if (el !== document.activeElement && el.textContent !== text) el.textContent = text;
  }

  // The edit to store for what the element now holds: null when it matches the original.
  // An empty element is stored as text "": it is hidden outside edit mode.
  // Keeps a leading or trailing space the original had, since it may separate it from its neighbour.
  function editFrom(el) {
    const original = el.dataset.orig, body = clean(el.textContent);
    if (body === norm(original)) return null;
    if (!body) return { original, text: "" };
    const pad = edge => (edge.test(original) ? " " : "");
    return { original, text: pad(/^\s/) + body + pad(/\s$/) };
  }

  // ---- Database ----------------------------------------------------------
  // One writer per key: the latest wanted value always wins, and writes never overlap.
  function createStore(db) {
    const exists = {}, writing = {}, wanted = {};

    async function writeLatest(key) {
      while (key in wanted) {
        const edit = wanted[key];
        delete wanted[key];
        const ref = db.doc(`${COLLECTION}/${hash(key)}`);
        if (edit) { await ref.set({ key, ...edit, updatedAt: new Date().toISOString() }); exists[key] = true; }
        else if (exists[key]) { await ref.delete(); exists[key] = false; }
      }
    }

    function save(key, edit) {
      wanted[key] = edit;
      if (!writing[key]) writing[key] = writeLatest(key).finally(() => { delete writing[key]; });
      return writing[key];
    }

    function subscribe(onEdits, onError) {
      db.collection(COLLECTION).onSnapshot(snap => {
        const edits = {};
        for (const doc of snap.docs) {
          const d = doc.data();
          if (d && d.key) edits[d.key] = { original: d.original, text: d.text };
        }
        for (const key of Object.keys(exists)) exists[key] = key in edits;
        for (const key of Object.keys(edits)) exists[key] = true;
        onEdits(edits, !(snap.metadata && snap.metadata.fromCache));
      }, onError);
    }

    return { save, subscribe, isWriting: key => key in writing };
  }

  function isRefusal(e) {
    return /permission|denied|forbidden|not.?found/i.test(`${e && e.code} ${e && e.message}`);
  }

  // ---- Styles ------------------------------------------------------------
  function addStyles() {
    const css = document.createElement("style");
    css.textContent = `
.editing [data-k]{cursor:text;border-radius:3px}
.editing [data-k]:hover{outline:1px dashed #3774cf;outline-offset:2px}
.editing [data-k]:focus{outline:2px solid #3774cf;outline-offset:2px}
.editing [data-k].edited{background:rgb(55 116 207 / .14)}
[data-k].breaks{white-space:pre-line}
body:not(.editing) [data-k].removed{display:none}
.editing [data-k]:empty::before{content:"Removed · type to add text";font-style:italic;opacity:.5}
#editbar{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:flex;gap:12px;align-items:center;flex-wrap:wrap;max-width:calc(100vw - 32px);background:#151513;color:#fff;border-radius:999px;padding:8px 8px 8px 18px;font:500 14px/1.3 system-ui,sans-serif;box-shadow:0 6px 24px rgb(0 0 0 / .25)}
#editbar[hidden]{display:none}
#editbar button{font:600 14px system-ui,sans-serif;border:0;border-radius:999px;padding:8px 16px;min-height:40px;cursor:pointer;background:#fff;color:#151513}
#editbar button:focus-visible{outline:2px solid #7aa6ea;outline-offset:2px}
#editbar .err{color:#ffb4b4}`;
    document.head.append(css);
  }

  // ---- Status bar --------------------------------------------------------
  function createBar(onDone) {
    const el = document.createElement("div");
    el.id = "editbar";
    el.hidden = true;
    el.innerHTML = '<span id="editmsg" aria-live="polite"></span><button type="button" id="editdone">Done</button>';
    document.body.append(el);
    const message = el.querySelector("#editmsg");
    el.querySelector("#editdone").addEventListener("click", onDone);

    let timer;
    const say = (text, isError = false) => { clearTimeout(timer); message.textContent = text; message.classList.toggle("err", isError); };
    const flash = (text, then) => { say(text); timer = setTimeout(then, 1500); };
    return { show: on => { el.hidden = !on; }, say, flash };
  }

  // ---- Arrow keys between texts -------------------------------------------
  // Is the caret on the first line (dir -1) or last line (dir 1) of el?
  function caretOnEdge(el, dir) {
    const sel = getSelection();
    if (!sel.rangeCount || !sel.isCollapsed) return false;
    const caret = sel.getRangeAt(0);
    const all = document.createRange(); all.selectNodeContents(el);
    const lines = all.getClientRects(), at = caret.getClientRects()[0];
    if (!lines.length || !at) {
      // No layout to measure (empty text, or caret after a line break): fall back to the caret's position in the text.
      const before = document.createRange(); before.setStart(el, 0); before.setEnd(caret.startContainer, caret.startOffset);
      const pos = before.toString().length;
      return dir < 0 ? pos === 0 : pos >= el.textContent.length;
    }
    const half = at.height / 2;
    return dir < 0 ? at.top <= lines[0].top + half : at.bottom >= lines[lines.length - 1].bottom - half;
  }

  // The next (dir 1) or previous (dir -1) editable text that's visible on the page.
  function neighbour(list, el, dir) {
    for (let i = list.indexOf(el) + dir; i >= 0 && i < list.length; i += dir) {
      if (list[i].getClientRects().length) return list[i];
    }
    return null;
  }

  function placeCaret(el, atEnd) {
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(!atEnd);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }

  // ---- Edit mode ---------------------------------------------------------
  const targets = collectTargets();
  const env = { hasClaude: !!(window.claude && window.claude.use), store: null, ready: false };
  let editing = false;
  addStyles();
  const bar = createBar(leaveEditMode);
  const editableMode = (() => { const d = document.createElement("div"); try { d.contentEditable = "plaintext-only"; } catch (e) {} return d.contentEditable === "plaintext-only" ? "plaintext-only" : "true"; })();

  const canEdit = () => editing && env.store && env.ready;
  const editedCount = () => plural(targets.filter(el => el.classList.contains("edited")).length, "section", "sections") + " edited";

  function idleMessage() {
    if (!env.hasClaude) return ["Open this page in claude.ai to change the text.", true];
    if (!env.ready) return ["Loading saved text…"];
    if (!env.store) return ["Sign in to claude.ai to change the text."];
    return [`Click any text to change it · ${editedCount()}`];
  }

  function setEditing(on) {
    editing = on;
    const live = canEdit();
    document.body.classList.toggle("editing", !!live);
    for (const el of targets) { if (live) el.contentEditable = editableMode; else el.removeAttribute("contenteditable"); }
    bar.show(on);
    if (on) bar.say(...idleMessage());
  }

  function leaveEditMode() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    setEditing(false);
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  }

  function commit(el) {
    const key = el.dataset.k;
    const edit = editFrom(el);
    if (edit) saved[key] = edit; else delete saved[key];
    el.classList.toggle("edited", !!edit);
    el.classList.toggle("removed", !!edit && edit.text === "");
    bar.say(`${editedCount()} · Saving…`);
    env.store.save(key, edit).then(
      () => bar.flash(`${editedCount()} · Saved`, () => { if (editing) bar.say(editedCount()); }),
      e => bar.say(isRefusal(e) ? "You can't save changes here: only the page's owner or editors can change its text." : "Couldn't save. Check your connection and type again to retry.", true),
    );
  }

  // ---- Events ------------------------------------------------------------
  function bindEvents() {
    const timers = {};
    const targetOf = e => (canEdit() && e.target.closest ? e.target.closest("[data-k]") : null);

    root.addEventListener("input", e => {
      const el = targetOf(e); if (!el) return;
      // Browsers without plaintext-only editing insert <br> or <div>: turn them back into line breaks.
      if (el.childElementCount) el.textContent = el.innerText;
      el.classList.toggle("breaks", el.textContent.includes("\n"));
      clearTimeout(timers[el.dataset.k]);
      timers[el.dataset.k] = setTimeout(() => commit(el), SAVE_DELAY_MS);
    });
    root.addEventListener("focusout", e => {
      const el = targetOf(e); if (!el) return;
      clearTimeout(timers[el.dataset.k]);
      const edit = editFrom(el);
      el.textContent = edit ? edit.text : el.dataset.base;
      if (el.textContent !== shownText(el)) commit(el); else render(el);
    });
    // Enter and Escape finish editing. Shift+Enter adds a line break.
    // Down on the last line moves to the next text, Up on the first line to the previous one.
    root.addEventListener("keydown", e => {
      const el = targetOf(e); if (!el) return;
      if (e.key === "Enter" && e.shiftKey) { el.classList.add("breaks"); return; }
      if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); el.blur(); return; }
      const dir = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!dir || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey || !caretOnEdge(el, dir)) return;
      const next = neighbour(targets, el, dir); if (!next) return;
      e.preventDefault();
      next.focus();
      placeCaret(next, dir < 0);
    });
    // Clicking a label would move focus to its input; keep the caret in the label instead.
    root.addEventListener("click", e => { if (targetOf(e) && e.target.closest("label")) e.preventDefault(); }, true);
    addEventListener("hashchange", () => setEditing(location.hash === EDIT_HASH));
  }

  // ---- Start -------------------------------------------------------------
  function applyEdits(edits) {
    for (const key of Object.keys(saved)) if (!env.store.isWriting(key)) delete saved[key];
    for (const [key, edit] of Object.entries(edits)) if (!env.store.isWriting(key)) saved[key] = edit;
    targets.forEach(render);
  }

  function markReady() {
    if (env.ready) return;
    env.ready = true;
    setEditing(editing);
  }

  async function connect() {
    if (!env.hasClaude) return;
    let db = null;
    try { db = await window.claude.use("db"); } catch (e) {}
    if (!db) { markReady(); return; }
    env.store = createStore(db);
    const failLoad = () => { if (editing) bar.say("Saved text didn't load. Reload to try again.", true); };
    const timer = setTimeout(() => { if (!env.ready) failLoad(); }, LOAD_TIMEOUT_MS);
    env.store.subscribe(
      (edits, fromServer) => { applyEdits(edits); if (fromServer) { clearTimeout(timer); markReady(); } },
      () => { clearTimeout(timer); failLoad(); },
    );
  }

  bindEvents();
  setEditing(location.hash === EDIT_HASH);
  connect();
}
