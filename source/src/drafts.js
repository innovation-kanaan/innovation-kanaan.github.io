/* 작성 중 자동 임시저장 (정전·강제 종료 대비)
   앱(app.html) 안의 입력 창(<dialog>)에 쓰는 동안 0.5초마다, 칸을 옮기거나 창을 내릴 때는 바로
   이 기기의 IndexedDB(worklog-drafts)에 적어 둔다. 창을 닫으면(저장·취소) 지운다.
   다시 열었을 때 남아 있으면 맨 위에 안내 → 같은 창을 열면 자동으로 채워 넣는다. */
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

  const fields = dlg => [...dlg.querySelectorAll("textarea, input, select")].filter(e => e.id && !/^(hidden|file|color|checkbox|radio|button|submit)$/.test(e.type || ""));
  const snap = dlg => { const o = {}; for (const e of fields(dlg)) o[e.id] = e.value; return o; };
  const titleOf = dlg => ((dlg.querySelector("h2,h3,[id$=Title]") || {}).textContent || "").trim();
  const live = new Map();   // 열린 창 → {key, orig, title}
  const keyOf = (dlg, orig) => uid() + "|" + dlg.id + "|" + titleOf(dlg) + "|" + hash(JSON.stringify(orig));
  const changed = (a, b) => Object.keys(a).some(k => (a[k] || "") !== (b[k] || ""));
  const when = t => { const d = new Date(t), p = n => String(n).padStart(2, "0"); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}시 ${p(d.getMinutes())}분`; };

  async function save(dlg) {
    const c = live.get(dlg); if (!c) return;
    const v = snap(dlg);
    if (!changed(v, c.orig)) { del(c.key); return; }
    const sc = {}; for (const e of fields(dlg)) if (e.scrollTop) sc[e.id] = e.scrollTop;
    await put(c.key, { key: c.key, uid: uid(), dlg: dlg.id, title: c.title, values: v, orig: c.orig, scroll: sc, tab: ((document.querySelector(".tabs button.on") || {}).dataset || {}).tab || "", at: Date.now() });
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
  async function opened(dlg) {
    await new Promise(r => setTimeout(r, 400));   // 앱이 칸을 채울 시간
    if (!dlg.open) return;
    const orig = snap(dlg), key = keyOf(dlg, orig), title = titleOf(dlg);
    live.set(dlg, { key, orig, title });
    const old = dlg.querySelector(".draftNote"); if (old) old.hidden = true;
    const d = await get(key);
    if (!d || !changed(d.values, orig)) return;
    for (const e of fields(dlg)) if (e.id in d.values) { e.value = d.values[e.id]; e.dispatchEvent(new Event("input", { bubbles: true })); if (d.scroll && d.scroll[e.id]) e.scrollTop = d.scroll[e.id]; }
    const n = note(dlg, `<span>${esc(when(d.at))}에 작성하던 내용을 복원했습니다</span><button type="button" data-draft="drop">버리기</button>`);
    n.querySelector("button").onclick = () => { for (const e of fields(dlg)) if (e.id in orig) { e.value = orig[e.id]; e.dispatchEvent(new Event("input", { bubbles: true })); } del(key); n.hidden = true; banner(); };
  }
  function closed(dlg) {
    const c = live.get(dlg); live.delete(dlg); clearTimeout(timers.get(dlg));
    if (c) setTimeout(() => { del(c.key).then(banner); }, 1000);   // 저장한 내용이 기기에 들어갈 시간을 두고 지움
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
    if (!list.length) { if (bar) bar.remove(); bar = null; return; }
    if (!bar) { bar = document.createElement("div"); bar.id = "draftBar"; bar.style.cssText = "position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9999;background:#3b3357;color:#fff;border:1px solid #8b7cf6;border-radius:10px;padding:8px 12px;font-size:13px;max-width:min(560px,calc(100vw - 24px));box-shadow:0 4px 18px rgba(0,0,0,.4)"; document.body.appendChild(bar); }
    bar.innerHTML = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span>${esc(when(list[0].at))}에 작성하던 내용이 있습니다</span><button type="button" data-k="show">보기</button><button type="button" data-k="drop">버리기</button></div>
      <div data-k="list" hidden style="margin-top:8px;max-height:50vh;overflow:auto">${list.map((d, i) => `<div style="border-top:1px solid #8b7cf6;padding:6px 0"><b>${esc(d.title || d.dlg)}</b> <span style="opacity:.7">${esc(when(d.at))}</span><pre style="white-space:pre-wrap;margin:4px 0;font-size:12px;max-height:120px;overflow:auto">${esc(Object.values(d.values).filter(Boolean).join("\n").slice(0, 2000))}</pre><button type="button" data-k="copy" data-i="${i}">복사</button> <button type="button" data-k="one" data-i="${i}">버리기</button></div>`).join("")}<p style="opacity:.8;margin:6px 0 0">같은 창을 다시 열면 자동으로 채워집니다.</p></div>`;
    bar.onclick = async e => {
      const b = e.target.closest("button[data-k]"); if (!b) return;
      const k = b.dataset.k, d = list[+b.dataset.i];
      if (k === "show") { const l = bar.querySelector('[data-k="list"]'); l.hidden = !l.hidden; }
      if (k === "drop") { if (!confirm("작성하던 내용을 모두 버릴까요?")) return; for (const x of list) await del(x.key); banner(); }
      if (k === "one") { await del(d.key); banner(); }
      if (k === "copy") { try { await navigator.clipboard.writeText(Object.values(d.values).filter(Boolean).join("\n")); b.textContent = "✓"; } catch { } }
    };
  }
  setTimeout(banner, 1500);
  window.__worklogDrafts = { saveAll, banner, all };
})();
