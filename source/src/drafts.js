/* 작성 중 자동 임시저장 (정전·강제 종료 대비)
   앱(app.html) 안의 입력 창(<dialog>)에 쓰는 동안 0.5초마다, 칸을 옮기거나 창을 내릴 때는 바로
   이 기기의 IndexedDB(worklog-drafts)에 적어 둔다. 창을 닫으면(저장·취소) 지운다.
   함께 적는 것: 입력값 · 칸 안 스크롤 · 열린 탭 · 화면 스크롤 · 그 창을 연 버튼(누른 순서)
   다시 열었을 때 남아 있으면 맨 위에 안내 → [보기]를 누르면 같은 탭·스크롤로 가서 그 창을 다시 열고 쓰던 내용을 채운다. */
(() => {
  const DBN = "worklog-drafts";
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DBN, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("d");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction("d", mode), s = t.objectStore("d"); let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); }); };
  const put = (k, v) => tx("readwrite", s => s.put(v, k)).catch(() => { });
  const del = k => tx("readwrite", s => s.delete(k)).catch(() => { });
  const all = () => tx("readonly", s => s.getAll()).catch(() => []);
  const get = k => tx("readonly", s => s.get(k)).catch(() => null);
  const H = () => { try { return window.__worklogHost || (parent && parent.__worklogHost) || null; } catch { return null; } };
  const uid = () => { const h = H(); return (h && h.uid && h.uid()) || ""; };
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const fields = dlg => [...dlg.querySelectorAll("textarea, input, select")].filter(e => e.id && !/^(hidden|file|color|checkbox|radio|button|submit)$/.test(e.type || ""));
  const snap = dlg => { const o = {}; for (const e of fields(dlg)) o[e.id] = e.value; return o; };
  const titleOf = dlg => ((dlg.querySelector("h2,h3,[id$=Title]") || {}).textContent || "").trim();
  const live = new Map();   // 열린 창 → {key, orig, title, open, page, tab}
  const keyOf = (dlg, orig) => uid() + "|" + dlg.id + "|" + titleOf(dlg) + "|" + hash(JSON.stringify(orig));
  const changed = (a, b) => Object.keys(a).some(k => (a[k] || "") !== (b[k] || ""));
  const when = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}시 ${p(d.getMinutes())}분`; };
  const curTabName = () => ((document.querySelector(".tabs button.on") || {}).dataset || {}).tab || "";

  /* 화면 스크롤: 문서 전체 + id가 있는 스크롤 영역 (창·안내 바 제외) */
  function pageScroll() {
    const o = { _doc: (document.scrollingElement || document.documentElement).scrollTop };
    document.querySelectorAll("[id]").forEach(e => { if (e.scrollTop > 0 && !e.closest("dialog") && e.id !== "draftBar") o[e.id] = e.scrollTop; });
    return o;
  }
  function setPageScroll(o) {
    if (!o) return;
    for (const [k, v] of Object.entries(o)) { const e = k === "_doc" ? (document.scrollingElement || document.documentElement) : document.getElementById(k); if (e) e.scrollTop = v; }
  }

  /* 창을 연 버튼 기억: 창이 열리기 직전에 누른 것(최대 3번, 8초 안) */
  let trail = [];
  function pathOf(el) {
    const p = [];
    while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) {
      if (el.id) { p.unshift("#" + el.id); return p; }
      const par = el.parentElement; if (!par) break;
      p.unshift([...par.children].indexOf(el)); el = par;
    }
    return p;
  }
  function findEl(s) {
    let root = document.body, rest = s.path;
    if (typeof rest[0] === "string") { root = document.getElementById(rest[0].slice(1)); rest = rest.slice(1); }
    let el = root; for (const i of rest) { el = el && el.children[i]; }
    const same = e => e && ((e.textContent || "").trim().slice(0, 60) === s.txt);
    if (same(el)) return el;
    /* 화면이 다시 그려져 자리가 바뀌었으면: 같은 영역에서 같은 글자의 같은 종류 요소 */
    if (root && s.tag) { const c = [...root.querySelectorAll(s.tag)].find(same); if (c) return c; }
    return null;
  }
  const remember = e => {
    const t = e.target; if (!(t instanceof Element) || t.closest("dialog") || t.closest("#draftBar")) return;
    const el = t.closest("button, a, [data-act], [onclick], li, td, label") || t;
    const now = Date.now();
    trail = trail.filter(x => now - x.t < 8000).slice(-2);
    trail.push({ t: now, type: e.type, path: pathOf(el), tag: el.tagName.toLowerCase(), txt: (el.textContent || "").trim().slice(0, 60) });
  };
  document.addEventListener("click", remember, true);
  document.addEventListener("contextmenu", remember, true);

  async function save(dlg) {
    const c = live.get(dlg); if (!c) return;
    const v = snap(dlg);
    if (!changed(v, c.orig)) { del(c.key); return; }
    const sc = {}; for (const e of fields(dlg)) if (e.scrollTop) sc[e.id] = e.scrollTop;
    await put(c.key, { key: c.key, uid: uid(), dlg: dlg.id, title: c.title, values: v, orig: c.orig, scroll: sc, tab: c.tab, page: c.page, open: c.open, at: Date.now() });
    const h = H(); if (h && h.draftSaved) h.draftSaved();
  }
  const timers = new Map();
  const soon = dlg => { clearTimeout(timers.get(dlg)); timers.set(dlg, setTimeout(() => save(dlg), 500)); };
  const saveAll = () => { for (const d of live.keys()) { clearTimeout(timers.get(d)); save(d); } };

  function note(dlg, html) {
    let n = dlg.querySelector(".draftNote");
    if (!n) { n = document.createElement("div"); n.className = "draftNote"; n.style.cssText = "background:#3b3357;border:1px solid #8b7cf6;border-radius:8px;padding:6px 10px;margin:0 0 8px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"; dlg.prepend(n); }
    n.innerHTML = html; n.hidden = false; return n;
  }
  function fill(dlg, d) {
    for (const e of fields(dlg)) if (e.id in d.values) { e.value = d.values[e.id]; e.dispatchEvent(new Event("input", { bubbles: true })); if (d.scroll && d.scroll[e.id]) e.scrollTop = d.scroll[e.id]; }
  }
  let resuming = null;   // [보기]로 다시 여는 중인 임시저장본
  async function opened(dlg) {
    const meta = { open: trail.slice(), page: pageScroll(), tab: curTabName() };
    await sleep(400);   // 앱이 칸을 채울 시간
    if (!dlg.open) return;
    const orig = snap(dlg), key = keyOf(dlg, orig), title = titleOf(dlg);
    let d = await get(key);
    const r = resuming;
    if (r && r.dlg === dlg.id) {
      resuming = null;
      if (!d || !changed(d.values, orig)) { d = r; if (r.key !== key) del(r.key); }   // 날짜 등이 달라 열쇠가 바뀌었으면 새 열쇠로 옮김
      if (r.open && r.open.length) meta.open = r.open;
      if (r.page) meta.page = r.page;
    }
    live.set(dlg, { key, orig, title, ...meta });
    const old = dlg.querySelector(".draftNote"); if (old) old.hidden = true;
    if (!d || !changed(d.values, orig)) return;
    fill(dlg, d);
    save(dlg);
    const n = note(dlg, `<span>${esc(when(d.at))}에 작성하던 내용을 복원했습니다</span><button type="button" data-draft="drop">버리기</button>`);
    n.querySelector("button").onclick = () => { for (const e of fields(dlg)) if (e.id in orig) { e.value = orig[e.id]; e.dispatchEvent(new Event("input", { bubbles: true })); } del(key); n.hidden = true; banner(); };
  }
  function closed(dlg) {
    const c = live.get(dlg); live.delete(dlg); clearTimeout(timers.get(dlg));
    if (c) setTimeout(() => { del(c.key).then(banner); }, 1000);   // 저장한 내용이 기기에 들어갈 시간을 두고 지움
  }

  /* [보기]: 같은 탭·스크롤로 가서, 그 창을 열었던 버튼을 다시 눌러 창을 열고 채운다 */
  async function resume(d) {
    const dlg = document.getElementById(d.dlg);
    if (!dlg) return false;
    if (dlg.open) return true;
    try { if (d.tab && typeof window.showTab === "function" && d.tab !== curTabName()) window.showTab(d.tab); } catch { }
    await sleep(300);
    setPageScroll(d.page);
    resuming = d;
    for (const s of d.open || []) {
      const el = findEl(s); if (!el) break;
      if (s.type === "contextmenu") { const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); }
      else el.click();
      await sleep(350);
      if (dlg.open) break;
    }
    if (!dlg.open) { resuming = null; return false; }
    setTimeout(() => setPageScroll(d.page), 50);
    return true;
  }

  /* 창이 열리고 닫히는 것 지켜보기 */
  const watch = dlg => {
    if (dlg.__draftWatch) return; dlg.__draftWatch = true;
    new MutationObserver(() => { if (dlg.open && !live.has(dlg)) opened(dlg); else if (!dlg.open && live.has(dlg)) closed(dlg); }).observe(dlg, { attributes: true, attributeFilter: ["open"] });
    dlg.addEventListener("input", e => { if (live.has(dlg) && e.isTrusted) soon(dlg); });
    dlg.addEventListener("change", e => { if (live.has(dlg) && e.isTrusted) save(dlg); });
    dlg.addEventListener("focusout", () => { if (live.has(dlg)) save(dlg); });
  };
  const scan = () => document.querySelectorAll("dialog").forEach(watch);
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveAll(); });
  window.addEventListener("pagehide", saveAll);
  window.addEventListener("beforeunload", saveAll);

  /* 다시 열었을 때: 남은 임시저장본 안내 */
  let bar = null;
  async function banner() {
    const me = uid(), list = (await all()).filter(d => d && d.uid === me).sort((a, b) => b.at - a.at);
    const openNow = new Set([...live.values()].map(c => c.key));
    const rest = list.filter(d => !openNow.has(d.key));
    if (!rest.length) { if (bar) bar.remove(); bar = null; return; }
    if (!bar) { bar = document.createElement("div"); bar.id = "draftBar"; bar.style.cssText = "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9999;background:#3b3357;color:#fff;border:1px solid #8b7cf6;border-radius:10px;padding:8px 12px;font-size:13px;max-width:min(560px,calc(100vw - 24px));box-shadow:0 4px 18px rgba(0,0,0,.4)"; document.body.appendChild(bar); }
    bar.innerHTML = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>${esc(when(rest[0].at))}에 작성하던 내용이 있습니다</span><button type="button" data-k="show">보기</button><button type="button" data-k="drop">버리기</button>${rest.length > 1 ? `<button type="button" data-k="more">목록</button>` : ""}</div>
      <p data-k="fail" hidden style="margin:6px 0 0;color:#ffd27a"></p>
      <div data-k="list" hidden style="margin-top:8px;max-height:50vh;overflow:auto">${rest.map((d, i) => `<div style="border-top:1px solid #8b7cf6;padding:6px 0"><b>${esc(d.title || d.dlg)}</b> <span style="opacity:.7">${esc(when(d.at))}</span><pre style="white-space:pre-wrap;margin:4px 0;font-size:12px;max-height:120px;overflow:auto">${esc(Object.values(d.values).filter(Boolean).join("\n").slice(0, 2000))}</pre><button type="button" data-k="open" data-i="${i}">열기</button> <button type="button" data-k="copy" data-i="${i}">복사</button> <button type="button" data-k="one" data-i="${i}">버리기</button></div>`).join("")}</div>`;
    const listEl = bar.querySelector('[data-k="list"]'), fail = bar.querySelector('[data-k="fail"]');
    const go = async d => {
      fail.hidden = true;
      if (await resume(d)) { if (bar) bar.hidden = true; return; }
      /* 자동으로 못 열면: 어느 창인지 알려 주고 내용을 보여 줌 (복사해서 옮길 수 있게) */
      fail.textContent = "이 창은 자동으로 열지 못했습니다. 같은 창을 직접 열면 채워집니다."; fail.hidden = false; listEl.hidden = false;
    };
    bar.onclick = async e => {
      const b = e.target.closest("button[data-k]"); if (!b) return;
      const k = b.dataset.k, d = rest[+b.dataset.i];
      if (k === "show") go(rest[0]);
      if (k === "open") go(d);
      if (k === "more") listEl.hidden = !listEl.hidden;
      if (k === "drop") { if (!confirm("작성하던 내용을 모두 버릴까요?")) return; for (const x of rest) await del(x.key); banner(); }
      if (k === "one") { await del(d.key); banner(); }
      if (k === "copy") { try { await navigator.clipboard.writeText(Object.values(d.values).filter(Boolean).join("\n")); b.textContent = "✓"; } catch { } }
    };
    bar.hidden = false;
  }
  setTimeout(banner, 1500);
  window.__worklogDrafts = { saveAll, banner, all, resume };
})();
