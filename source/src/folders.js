/* 자료 탭: 「📂 폴더 허락」 — 내 컴퓨터 폴더를 한 번 허락하면 그 안의 파일 전체를 이름으로 검색
   - 크롬(맥·윈도우)에서만. 폴더 목록은 이 기기 브라우저에만 저장되고 서버로 가지 않는다.
   - 미리보기 가능한 파일(PDF·사진·동영상·HTML·글)은 앱 안에서 열고, 엑셀·한글 등은 전체 경로를 복사해
     탐색기 주소창(또는 Win+R)에 붙여 넣어 바로 연다. 전체 경로는 허락할 때 한 번 붙여 넣은 폴더 경로로 만든다.
   app.html 의 전역(renderData, dQuery, dTag, dView, dShowWrap, pcGrants, kvGet, kvSet, D_OPENABLE …)을 쓴다. */
(function () {
  if (!window.showDirectoryPicker) return;
  const MAX = 40000, SHOW = 60;
  let index = null, indexing = null, readErr = "";
  const SKIP = /^(\.|node_modules$|\$RECYCLE\.BIN$|System Volume Information$|AppData$|Library$)/;

  async function grants() { return (await pcGrants()).filter(g => g && g.h); }
  async function walk(g, out) {
    const st = [[g.h, []]];
    while (st.length && out.length < MAX) {
      const [d, rel] = st.pop();
      try {
        for await (const [name, h] of d.entries()) {
          if (SKIP.test(name)) continue;
          if (h.kind === "directory") { if (rel.length < 12) st.push([h, rel.concat(name)]); }
          else out.push({ g, rel: rel.concat(name), name, low: name.normalize("NFC").toLowerCase() });
          if (out.length >= MAX) break;
        }
      } catch { }
    }
  }
  async function build(ask) {
    const list = [], gs = await grants(); readErr = "";
    for (const g of gs) {
      let p = await g.h.queryPermission({ mode: "read" });
      if (p !== "granted" && ask) { try { p = await g.h.requestPermission({ mode: "read" }); } catch { } }
      if (p === "granted") await walk(g, list); else readErr = "폴더를 다시 허락해야 검색할 수 있습니다. 「📂 폴더 허락」을 눌러 주세요.";
    }
    index = list; indexing = null; renderData();
  }
  function ensure(ask) { if (!index && !indexing) indexing = build(ask); return indexing; }

  const sepOf = b => (b && b.includes("\\") ? "\\" : "/");
  const fullPath = r => r.g.base ? r.g.base.replace(/[\\/]+$/, "") + sepOf(r.g.base) + r.rel.join(sepOf(r.g.base)) : null;
  const shown = () => {
    const q = (typeof dQuery === "string" ? dQuery : "").trim().toLowerCase();
    if (q.length < 2 || !index) return [];
    const ws = q.split(/\s+/).filter(w => !w.startsWith("#"));
    if (!ws.length) return [];
    return index.filter(r => ws.every(w => r.low.includes(w) || r.rel.join("/").toLowerCase().includes(w))).slice(0, SHOW);
  };
  let last = [];

  /* 목록 그리기: 원래 목록 아래에 「📂 허락한 폴더에서 찾음」 */
  const orig = renderData;
  renderData = function () {
    orig.apply(this, arguments);
    const box = document.getElementById("dList"); if (!box) return;
    const q = (typeof dQuery === "string" ? dQuery : "").trim();
    if (q.length < 2 || q.startsWith("#")) return;
    grants().then(gs => {
      if (!gs.length || (typeof dQuery === "string" ? dQuery : "").trim() !== q) return;
      if (!index) { ensure(false); }
      last = shown();
      const old = box.querySelector(".dfs"); if (old) old.remove();
      const el = document.createElement("div"); el.className = "dfs";
      const head = `<div class="dcat auto" style="padding-left:4px"><span class="tri">▾</span><span class="dcn">📂 허락한 폴더에서 찾음</span><span class="cnt">${last.length ? last.length + (last.length >= SHOW ? "+" : "") : ""}</span></div>`;
      const body = !index ? `<div class="empty">폴더를 읽는 중…</div>`
        : readErr && !index.length ? `<div class="empty">${esc(readErr)}</div>`
        : !last.length ? `<div class="empty">허락한 폴더에 맞는 파일이 없습니다.</div>`
        : last.map((r, i) => `<div class="ditem" style="padding-left:14px"><button class="dn" data-dfs="${i}" title="${esc(r.rel.join("/"))}">${dIcon({ kind: "pc", loc: r.name })} ${esc(r.name)}<small>${esc(r.g.name + "/" + r.rel.slice(0, -1).join("/"))}</small></button></div>`).join("");
      el.innerHTML = head + body;
      const emp = box.querySelector(":scope > .empty"); if (emp && emp.textContent && !box.querySelector(".ditem")) emp.remove();
      box.appendChild(el);
    });
  };

  async function fileOf(r) {
    let d = r.g.h;
    for (const s of r.rel.slice(0, -1)) d = await d.getDirectoryHandle(s);
    return await (await d.getFileHandle(r.rel[r.rel.length - 1])).getFile();
  }
  function pathBox(r, note) {
    const full = fullPath(r), folder = full ? full.replace(/[\\/][^\\/]*$/, "") : null;
    const wrap = dShowWrap(r.name, r.g.name + "/" + r.rel.join("/"));
    wrap.innerHTML = `<div class="dpath"><div class="note">${esc(note)}</div><code>${esc(full || r.g.name + "/" + r.rel.join("/"))}</code><div>`
      + (full ? `<button data-fp="1">경로 복사</button> <button data-fp="2">폴더 경로 복사</button> <button data-fp="3">자료에 등록</button>` : `<button data-fp="4">폴더 경로 넣기</button>`) + `</div></div>`;
    const on = (k, f) => { const b = wrap.querySelector(`[data-fp="${k}"]`); if (b) b.onclick = f; };
    on(1, () => dCopy(full));
    on(2, () => dCopy(folder, "폴더 경로"));
    on(3, async () => { await dSaveItem(null, "", r.name.replace(/\.[^.]+$/, ""), full, [], ""); toast("자료에 등록했습니다"); });
    on(4, async () => { if (await askBase(r.g)) pathBox(r, note); });
    document.getElementById("pdfNewTab").hidden = true;
  }
  async function askBase(g) {
    const v = (prompt(`「${g.name}」 폴더의 전체 경로를 붙여 넣어 주세요.\n윈도우: 탐색기에서 그 폴더를 열고 주소창을 눌러 복사 (예: C:\\Users\\이름\\Documents\\${g.name})\n맥: Finder에서 폴더를 고르고 ⌥⌘C`, g.base || "") || "").trim().replace(/^"|"$/g, "");
    if (!v) return false;
    if (!/^([A-Za-z]:[\\/]|\\\\|\/)/.test(v)) { toast("C:\\… 나 /Users/… 처럼 전체 경로를 넣어 주세요"); return false; }
    const list = await pcGrants(); const it = list.find(x => x.name === g.name && x.h === g.h) || list.find(x => x.name === g.name);
    if (it) { it.base = v; g.base = v; await kvSet("pcGrants", list); }
    return true;
  }
  async function open(r) {
    try {
      if (D_OPENABLE.test(r.name)) return dView(r.name, r.g.name + "/" + r.rel.join("/"), await fileOf(r));
      pathBox(r, "앱에서 미리 볼 수 없는 형식입니다. 「경로 복사」를 누른 뒤 탐색기 주소창(또는 Win+R)에 붙여 넣고 Enter를 누르면 바로 열립니다.");
    } catch (e) { toast("열지 못했습니다: " + e.message); }
  }
  document.getElementById("dList").addEventListener("click", ev => {
    const b = ev.target.closest("[data-dfs]"); if (!b) return;
    ev.stopPropagation(); const r = last[+b.dataset.dfs]; if (r) open(r);
  }, true);

  /* 「📂 폴더 허락」 버튼 */
  async function grant() {
    let h; try { h = await window.showDirectoryPicker({ id: "worklog-pc", mode: "read" }); } catch { return; }
    const list = (await pcGrants()).filter(g => g.name !== h.name);
    const g = { name: h.name, h }; list.push(g); await kvSet("pcGrants", list);
    await askBase(g);
    index = null; toast(`「${h.name}」 폴더를 허락했습니다. 검색 칸에 파일 이름을 넣어 보세요`);
    ensure(true);
  }
  async function manage() {
    const gs = await grants();
    if (!gs.length) return grant();
    const names = gs.map((g, i) => `${i + 1}. ${g.name}${g.base ? "  (" + g.base + ")" : ""}`).join("\n");
    const v = (prompt(`허락한 폴더:\n${names}\n\n새 폴더를 더하려면 비워 두고 확인, 빼려면 번호를 넣어 주세요.`, "") ?? null);
    if (v === null) return;
    if (!v.trim()) return grant();
    const n = +v.trim(); if (!(n >= 1 && n <= gs.length)) return;
    const list = (await pcGrants()).filter(g => !(g.name === gs[n - 1].name && g.h === gs[n - 1].h));
    await kvSet("pcGrants", list); index = null; renderData(); toast("폴더를 목록에서 뺐습니다");
  }
  const bar = document.querySelector("#pdfView .pdfh");
  if (bar) {
    const b = document.createElement("button"); b.id = "dFolderBtn"; b.textContent = "📂 폴더 허락";
    b.title = "내 컴퓨터 폴더를 한 번 허락하면 그 안의 파일 전체를 이름으로 검색합니다 (이 컴퓨터의 크롬에서만)";
    b.onclick = manage;
    const cat = document.getElementById("dCatBtn"); (cat ? cat.after(b) : bar.appendChild(b));
  }
  const rl = document.getElementById("pdfReload");
  if (rl) rl.addEventListener("click", () => { index = null; ensure(true); });
  document.getElementById("pdfSearch").addEventListener("input", () => { if (!index) ensure(true); });
})();
