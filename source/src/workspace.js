/* 메모·자료 탭: 옵시디언처럼 (2026-12-03)
   - 왼쪽 파일 탐색기(나무) · 위 탭 줄 · 가운데 보기/편집 · 오른쪽 정보 칸
   - 메모: 창 없이 가운데에서 열고, ✎ 로 그 자리에서 편집, 자동 저장 (내용은 통째로, 형식은 그대로)
   - 빠른 찾기 ⌘K: 메모·자료를 한 칸에서
   - 좁은 화면(아이폰·좁은 아이패드): 목록은 ☰ 서랍, 닫으면 보기 화면이 전체 높이
   app.html 의 함수·변수(memos, renderMemos, dItems, renderData …)를 그대로 쓰고, 몇 개만 바꿔 끼운다.
   자료 목록 파일 형식(## 카테고리 · - 이름 | 위치 #태그)은 바꾸지 않는다. */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  if (!$("memoView") || !$("pdfView") || typeof renderMemos !== "function") return;
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  const NARROW = 760;
  const ICON_SIDE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>`;
  const ICON_MENU = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>`;
  const narrow = () => innerWidth <= NARROW;
  const hdrH = () => { const h = document.querySelector("header"); return h ? Math.round(h.getBoundingClientRect().height) : 0; };
  const setTop = () => document.documentElement.style.setProperty("--wtop", hdrH() + "px");
  addEventListener("resize", () => { setTop(); mwLayout(); dwLayout(); });

  /* ---------- 스타일 ---------- */
  const css = `
:root{--wside:#202023}
#memoView.ws{display:grid;grid-template-columns:260px minmax(0,1fr) 240px;padding:0;max-width:none;margin:0;height:calc(100dvh - var(--wtop,70px));position:relative}
#memoView.ws[hidden]{display:none !important}
#memoView.ws.noright{grid-template-columns:260px minmax(0,1fr)}
#memoView.ws.noside{grid-template-columns:minmax(0,1fr) 240px}
#memoView.ws.noside.noright{grid-template-columns:minmax(0,1fr)}
#memoView.ws.noside .wside,#memoView.ws.noright .wright{display:none}
.wside{background:var(--wside);border-right:1px solid var(--line);display:flex;flex-direction:column;min-height:0;min-width:0}
.whead{display:flex;align-items:center;gap:2px;padding:6px 6px 4px;flex-wrap:wrap}
.whead b{font-size:13px;margin:0 6px 0 4px;color:var(--muted);font-weight:600}
.ib{border:0 !important;background:none !important;color:var(--muted);border-radius:6px;min-width:30px;height:32px;padding:0 6px !important;font-size:15px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.ib:hover{background:var(--panel2) !important;color:var(--text)}
.ib.on{color:var(--accent)}
#memoDirBtn.ib{font-size:0;max-width:none}
#memoDirBtn.ib::before{content:"🗀";font-size:16px}
.wfind{margin:2px 8px 6px;display:flex}
.wfind input{flex:1;min-width:0;font-size:13px;padding:5px 8px}
#memoView.ws .memoinfo{margin:0 10px 4px;font-size:11px}
#memoView.ws #memoList{display:block;overflow:auto;flex:1;min-height:0;padding:0 6px 16px}
.wsec{font-size:11.5px;color:var(--muted);padding:10px 6px 3px;display:flex;align-items:center;gap:6px}
.wrow{display:flex !important;align-items:center;gap:6px;background:none !important;border:0 !important;border-radius:6px !important;padding:3px 8px !important;cursor:pointer;font-size:13.5px;line-height:1.5;color:var(--text);white-space:nowrap;min-width:0}
.wrow:hover{background:var(--panel2) !important}
.wrow.on{background:rgba(139,124,246,.28) !important;color:#fff}
.wrow .nm{overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}
.wrow .wdt{color:var(--muted);font-size:11px;flex:none}
.wrow .wstar{color:var(--warn);flex:none}
.wfold{display:flex;align-items:center;gap:6px;padding:3px 8px;border-radius:6px;cursor:pointer;font-size:13.5px;color:var(--text);user-select:none;white-space:nowrap}
.wfold:hover{background:var(--panel2)}
.wfold .tri{width:10px;font-size:10px;color:var(--muted);transition:transform .15s;flex:none}
.wfold.closed .tri{transform:rotate(-90deg)}
.wfold .nm{overflow:hidden;text-overflow:ellipsis;flex:1}
.wfold .n{color:var(--muted);font-size:11px}
.wres{display:block !important;white-space:normal}
.wres .sn{display:block;color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wtags{display:flex;flex-wrap:wrap;gap:4px;padding:2px 6px}
.wmain{display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--bg)}
.wtabs{display:flex;align-items:flex-end;gap:2px;padding:6px 6px 0;background:var(--wside);border-bottom:1px solid var(--line);overflow-x:auto;flex:none;min-height:36px;scrollbar-width:none}
.wtab{display:flex;align-items:center;gap:6px;padding:6px 8px 6px 12px;font-size:12.5px;color:var(--muted);border-radius:7px 7px 0 0;cursor:pointer;max-width:200px;white-space:nowrap;flex:none}
.wtab .nm{overflow:hidden;text-overflow:ellipsis}
.wtab.on{background:var(--bg);color:var(--text)}
.wtab:hover{color:var(--text)}
.wtab .x{opacity:.55;font-size:11px;border-radius:4px;padding:0 4px}
.wtab .x:hover{opacity:1;background:var(--panel2)}
.wnav{display:flex;align-items:center;gap:2px;padding:4px 8px;flex:none;min-height:40px}
.wcrumb{flex:1;text-align:center;color:var(--muted);font-size:12.5px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}
.wcrumb b{color:var(--text);font-weight:500}
.wsaved{font-size:11px;color:var(--ok);white-space:nowrap}
.wsaved.err{color:var(--danger)}
.wdoc{flex:1;overflow:auto;padding:6px clamp(16px,6%,64px) 80px;min-height:0}
.wdoc .in{max-width:760px;margin:0 auto}
.wdoc h1.wt{font-size:26px;line-height:1.25;letter-spacing:-.01em;margin:8px 0 10px;word-break:break-word}
.wprops{display:grid;grid-template-columns:70px minmax(0,1fr);gap:3px 10px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:6px 0;margin-bottom:14px;font-size:13px}
.wprops>span:nth-child(odd){color:var(--muted)}
.wmd{font-size:15px;line-height:1.7;word-break:break-word}
.wmd h2,.wmd h3,.wmd h4,.wmd h5{margin:18px 0 6px;line-height:1.35}
.wmd h2{font-size:21px}.wmd h3{font-size:18px}.wmd h4{font-size:16px}.wmd h5{font-size:15px}
.wmd p{margin:4px 0}
.wmd .li{display:flex;gap:8px;margin:2px 0}
.wmd .li .bu{color:var(--muted);flex:none;min-width:10px;text-align:right}
.wmd .li .tx{flex:1;min-width:0}
.wmd .li.done .tx{color:var(--muted);text-decoration:line-through}
.wmd .li input{margin:5px 0 0;accent-color:var(--accent);flex:none;width:15px;height:15px;cursor:pointer}
.wmd blockquote{margin:6px 0;padding:2px 12px;border-left:3px solid var(--accent);color:var(--muted)}
.wmd pre{background:var(--panel2);border-radius:6px;padding:10px;overflow:auto;font-size:13px}
.wmd hr{border:0;border-top:1px solid var(--line);margin:14px 0}
.wmd .tw{overflow-x:auto}
.wmd table{border-collapse:collapse;font-size:14px;margin:6px 0}
.wmd td,.wmd th{border:1px solid var(--line);padding:4px 8px}
.wmd .gap{height:8px}
.wed{width:100%;min-height:60vh;background:none;border:0;padding:0;color:var(--text);font:14.5px/1.75 ui-monospace,SFMono-Regular,Menlo,monospace;resize:none;outline:none;tab-size:4}
.wempty{color:var(--muted);text-align:center;padding:60px 20px;font-size:14px}
.wempty button{margin-top:12px}
.wright{background:var(--wside);border-left:1px solid var(--line);padding:6px 12px 20px;overflow:auto;font-size:13px;min-width:0}
.wright .ol{padding:2px 0;color:var(--muted);cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.wright .ol:hover{color:var(--text)}
.wbtn{display:block;width:100%;text-align:left;margin:4px 0;padding:6px 10px;font-size:13px;min-height:34px}
.wkv{color:var(--muted);font-size:12px;word-break:break-all;margin:2px 0 8px}
.wkv b{display:block;color:var(--text);font-weight:600;font-size:13.5px;margin-bottom:2px}
.wkv code{display:block;background:var(--panel2);padding:6px 8px;border-radius:6px;font-size:11.5px;margin-top:4px;overflow-wrap:anywhere}
.wscrim{display:none;position:fixed;left:0;right:0;bottom:0;top:var(--wtop,60px);background:rgba(0,0,0,.5);z-index:20}
/* 자료 탭 */
#pdfView.ws.ws{grid-template-columns:260px minmax(0,1fr) !important;gap:0 !important;padding:0 !important;height:calc(100dvh - var(--wtop,70px)) !important;grid-template-rows:minmax(0,1fr) !important}
#pdfView.ws.ws.winfo{grid-template-columns:260px minmax(0,1fr) 250px !important}
#pdfView.ws.ws.noside{grid-template-columns:minmax(0,1fr) !important}
#pdfView.ws.ws.noside.winfo{grid-template-columns:minmax(0,1fr) 250px !important}
#pdfView.ws[hidden]{display:none !important}
#pdfView.ws .pdfside{max-height:none !important;border:0;border-right:1px solid var(--line);border-radius:0;background:var(--wside);padding:0}
#pdfView.ws .pdfside>.pdfh:first-child{padding:6px 6px 4px;margin:0;gap:2px;flex-wrap:wrap}
#pdfView.ws .pdfside>.pdfh:first-child>b{font-size:13px !important;color:var(--muted);margin:0 4px}
#pdfView.ws .pdfside>.pdfh:first-child>.cnt{font-size:11px;color:var(--muted)}
#pdfView.ws .pdfside>.pdfh:last-child{display:none}
#pdfView.ws #pdfSearch{margin:2px 8px 6px;width:auto;font-size:13px;padding:5px 8px}
#pdfView.ws #dTags{padding:0 8px}
#pdfView.ws #dList{padding:0 6px 16px}
#pdfView.ws .ditem small{display:none}
#pdfView.ws .ditem .hx{display:none !important}
#pdfView.ws .ditem .dn{padding:3px 8px;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.5;border-radius:6px}
#pdfView.ws .ditem.on .dn{background:rgba(139,124,246,.28);color:#fff}
#pdfView.ws .dcat{padding:3px 4px;font-size:13.5px;font-weight:500}
#pdfView.ws .dcat .hx{visibility:hidden}
#pdfView.ws .dcat:hover .hx{visibility:visible}
@media (hover:none){#pdfView.ws .dcat .hx{visibility:visible;opacity:.6}}
#pdfView.ws .pdfmain{border:0;border-radius:0;background:var(--bg)}
#pdfView.ws .pdfbar{border-bottom:0;padding:4px 8px;gap:2px;min-height:40px}
#pdfView.ws #pdfName{flex:1;text-align:center;font-weight:500;font-size:12.5px;color:var(--muted);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#pdfView.ws .pdfbar>.spacer{display:none}
#pdfView.ws #sideToggle{order:-2}
#pdfView.ws #pdfFrameWrap{margin:0 8px 8px;border:1px solid var(--line);border-radius:8px;background:var(--panel)}
#dwInfo{display:none}
#pdfView.ws.ws.infoov.winfo{grid-template-columns:260px minmax(0,1fr) !important}
#pdfView.ws.ws.infoov.noside.winfo{grid-template-columns:minmax(0,1fr) !important}
#pdfView.ws.infoov #dwInfo{position:fixed;right:0;top:var(--wtop,60px);bottom:0;width:min(86vw,300px);z-index:21;box-shadow:-4px 0 24px rgba(0,0,0,.5)}
#pdfView.ws.infoov.winfo .wscrim{display:block}
.wclose{display:none !important;margin-left:auto}
#pdfView.winfo #dwInfo{display:block}
@media (max-width:${NARROW}px){
  #memoView.ws,#memoView.ws.noside,#memoView.ws.noright{grid-template-columns:minmax(0,1fr) !important}
  #memoView.ws .wright{display:none}
  #memoView.ws .wside,#pdfView.ws .pdfside{display:flex !important;position:fixed;left:0;top:var(--wtop,60px);bottom:0;width:min(86vw,330px);z-index:21;transform:translateX(-104%);transition:transform .2s;box-shadow:4px 0 24px rgba(0,0,0,.5)}
  #memoView.ws.drawer .wside,#pdfView.ws.drawer .pdfside{transform:none}
  #memoView.ws.drawer .wscrim,#pdfView.ws.drawer .wscrim{display:block}
  #pdfView.ws.ws,#pdfView.ws.ws.noside,#pdfView.ws.ws.winfo{grid-template-columns:minmax(0,1fr) !important}
  .wtabs{display:none}
  .wclose{display:inline-flex !important}
  .wdoc{padding:4px 16px 80px}
  #pdfView.ws #pdfFrameWrap{margin:0;border:0;border-radius:0}
}
@media (prefers-reduced-motion:reduce){.wside,.pdfside{transition:none !important}}
/* 빠른 찾기 */
#wsPal{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.45);display:flex;justify-content:center;align-items:flex-start;padding:max(8vh,16px) 12px 12px}
#wsPal[hidden]{display:none !important}
#wsPal .box{width:min(640px,100%);background:#1f1f22;border:1px solid var(--line);border-radius:12px;box-shadow:0 16px 48px rgba(0,0,0,.6);display:flex;flex-direction:column;max-height:76vh;overflow:hidden}
#wsPal input{border:0;border-bottom:1px solid var(--line);border-radius:0;background:none;font-size:16px;padding:14px 16px;outline:none}
#wsPal .res{overflow:auto;padding:6px}
#wsPal .it{display:flex;gap:10px;align-items:baseline;padding:7px 10px;border-radius:7px;cursor:pointer}
#wsPal .it.on{background:rgba(139,124,246,.28)}
#wsPal .it .ic{flex:none;width:18px;text-align:center}
#wsPal .it .t{flex:1;min-width:0}
#wsPal .it .t b{display:block;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#wsPal .it .t small{display:block;color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#wsPal .it .k{flex:none;color:var(--muted);font-size:11px}
#wsPal .whint{color:var(--muted);font-size:12px;padding:8px 14px;border-top:1px solid var(--line)}
#wsPal mark{background:rgba(242,193,78,.35);color:inherit;border-radius:2px;padding:0}
`;
  const st = document.createElement("style"); st.id = "wsStyle"; st.textContent = css; document.head.appendChild(st);

  /* ========================= 메모 ========================= */
  const MV = $("memoView");
  MV.classList.add("ws");
  const keep = ["memoNew", "memoDirBtn", "memoReload", "memoSearch", "memoInfo", "memoList"].map(id => $(id));
  MV.innerHTML = "";
  const byId = id => keep.find(x => x && x.id === id);
  const side = el("aside", "wside", `<div class="whead"><b>메모</b><span style="flex:1"></span></div><div class="wfind"></div>`);
  const head = side.firstChild, find = side.children[1];
  const newBtn = byId("memoNew"), dirBtn = byId("memoDirBtn"), reBtn = byId("memoReload"), search = byId("memoSearch");
  for (const [b, t, tip] of [[newBtn, "✎", "새 메모"], [dirBtn, "", "메모가 저장되는 폴더 바꾸기"], [reBtn, "↻", "목록 다시 읽기"]]) { b.className = "ib"; if (t) b.textContent = t; b.title = tip; }
  const sortBtn = el("button", "ib", "⇅"); sortBtn.title = "정렬: 수정한 순 / 이름 순";
  const foldBtn = el("button", "ib", "⇱"); foldBtn.title = "폴더 모두 접기/펴기";
  const palBtn = el("button", "ib", "⌕"); palBtn.title = "빠른 찾기 (⌘K)";
  const mClose = el("button", "ib wclose", "✕"); mClose.title = "목록 닫기"; mClose.onclick = () => { MW.drawer = false; mwLayout(); };
  head.append(newBtn, dirBtn, sortBtn, foldBtn, reBtn, palBtn, mClose);
  search.placeholder = "메모 거르기 · #태그"; find.append(search);
  side.append(byId("memoInfo"), byId("memoList"));
  const main = el("section", "wmain", `<div class="wtabs" id="mwTabs"></div><div class="wnav"><button class="ib" id="mwSide" title="목록 숨기기/보이기"></button><div class="wcrumb" id="mwCrumb"></div><span class="wsaved" id="mwSaved"></span><button class="ib" id="mwMode" title="편집 / 읽기 (⌘E)">✎</button><button class="ib" id="mwRightBtn" title="오른쪽 정보 칸">☰</button><button class="ib" id="mwMore" title="더보기">⋯</button></div><div class="wdoc" id="mwDoc"></div>`);
  const right = el("aside", "wright"); right.id = "mwRight";
  const scrim = el("div", "wscrim");
  MV.append(side, main, right, scrim);

  const MW = { tabs: ls.get("wl-mw-tabs", []), cur: ls.get("wl-mw-cur", null), mode: "view", orig: null, eol: "\n", dirty: false, timer: null, sort: ls.get("wl-mw-sort", "mtime"), fold: ls.get("wl-mw-fold", {}), side: ls.get("wl-mw-side", true), right: ls.get("wl-mw-right", true), drawer: false, renderSeq: 0 };
  const saveTabs = () => { ls.set("wl-mw-tabs", MW.tabs); ls.set("wl-mw-cur", MW.cur); };
  function mwLayout() {
    MV.classList.toggle("noside", !narrow() && !MW.side);
    MV.classList.toggle("noright", narrow() || !MW.right || innerWidth < 1100);
    MV.classList.toggle("drawer", narrow() && MW.drawer);
    $("mwSide").innerHTML = narrow() ? ICON_MENU : ICON_SIDE;
    $("mwRightBtn").hidden = narrow() || innerWidth < 1100;
  }
  $("mwSide").onclick = () => { if (narrow()) MW.drawer = !MW.drawer; else { MW.side = !MW.side; ls.set("wl-mw-side", MW.side); } mwLayout(); };
  $("mwRightBtn").onclick = () => { MW.right = !MW.right; ls.set("wl-mw-right", MW.right); mwLayout(); };
  scrim.onclick = () => { MW.drawer = false; mwLayout(); };
  sortBtn.onclick = () => { MW.sort = MW.sort === "mtime" ? "name" : "mtime"; ls.set("wl-mw-sort", MW.sort); toast(MW.sort === "mtime" ? "수정한 순으로 정렬" : "이름 순으로 정렬"); renderMemos(); };
  foldBtn.onclick = () => { const fs = folderSet(); const allClosed = fs.length && fs.every(f => MW.fold[f]); MW.fold = {}; if (!allClosed) fs.forEach(f => MW.fold[f] = true); ls.set("wl-mw-fold", MW.fold); renderMemos(); };
  palBtn.onclick = () => openPal();
  $("mwMode").onclick = () => setMode(MW.mode === "edit" ? "view" : "edit");
  $("mwMore").onclick = e => { const m = curMemo(); if (m) { const r = e.currentTarget.getBoundingClientRect(); showMemoMenu(m, r.right - 220, r.bottom + 4); } };

  const folderSet = () => [...new Set(memos.flatMap(m => m.folder ? m.folder.split("/").map((_, i, a) => a.slice(0, i + 1).join("/")) : []))];
  const curMemo = () => MW.cur ? memoByPath(MW.cur) : null;

  /* 왼쪽 나무 (app 의 renderMemos 를 바꿔 끼움: 꾹 누르기·오른쪽 클릭 메뉴는 그대로 .memoitem 에 붙어 있음) */
  renderMemos = function () {
    const list = $("memoList"), info = $("memoInfo");
    const q = memoQuery.trim().toLowerCase();
    const byName = (a, b) => a.title.localeCompare(b.title, "ko", { numeric: true });
    const sorter = MW.sort === "name" ? byName : (a, b) => b.mtime - a.mtime || byName(a, b);
    const row = (m, ind, extra) => `<div class="memoitem wrow ${MW.cur === m.path ? "on" : ""} ${extra ? "wres" : ""}" data-mp="${esc(m.path)}" style="padding-left:${8 + ind * 14}px !important" title="${esc(m.path)}">${extra ? `<span style="display:flex;gap:6px"><span class="nm">${m.fav ? "★ " : ""}${esc(m.title)}</span><span class="wdt">${memoDate(m.mtime)}</span></span>${extra}` : `<span class="nm">${esc(m.title)}</span>${m.fav ? `<span class="wstar">★</span>` : ""}<span class="wdt">${memoDate(m.mtime)}</span>`}</div>`;
    let h = "";
    if (q) {
      const shown = memos.filter(m => memoMatch(m, q)).sort(sorter);
      info.textContent = `찾은 메모 ${shown.length}개 / 전체 ${memos.length}개`;
      const w = q.split(/\s+/).find(x => x && !x.startsWith("#")) || "";
      h = shown.map(m => row(m, 0, `<span class="sn">${esc(snip(m, w))}</span>`)).join("");
      list.innerHTML = h || `<div class="wempty">찾는 메모가 없습니다.</div>`;
      return;
    }
    info.textContent = "";
    const favs = memos.filter(m => m.fav).sort(sorter);
    if (favs.length) h += `<div class="wsec">★ 즐겨찾기</div>` + favs.map(m => row(m, 0)).join("");
    h += `<div class="wsec" title="${esc(MEMO_DIR)}">🗀 ${esc(MEMO_DIR.split("/").pop())}</div>`;
    const draw = (prefix, ind) => {
      const subs = [...new Set(memos.filter(m => m.folder !== prefix && (prefix ? m.folder.startsWith(prefix + "/") : m.folder)).map(m => m.folder.slice(prefix ? prefix.length + 1 : 0).split("/")[0]))].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
      for (const s of subs) {
        const p = prefix ? prefix + "/" + s : s, n = memos.filter(m => m.folder === p || m.folder.startsWith(p + "/")).length, c = !!MW.fold[p];
        h += `<div class="wfold ${c ? "closed" : ""}" data-mfold="${esc(p)}" style="padding-left:${8 + ind * 14}px"><span class="tri">▾</span><span class="nm">${esc(s)}</span><span class="n">${n}</span></div>`;
        if (!c) draw(p, ind + 1);
      }
      h += memos.filter(m => m.folder === prefix).sort(sorter).map(m => row(m, ind)).join("");
    };
    draw("", 0);
    const tags = {}; memos.forEach(m => m.tags.forEach(t => tags[t] = (tags[t] || 0) + 1));
    const tk = Object.keys(tags).sort((a, b) => tags[b] - tags[a] || a.localeCompare(b, "ko"));
    if (tk.length) h += `<div class="wsec">태그</div><div class="wtags">${tk.map(t => `<span class="mtag" data-mtag="${esc(t)}">#${esc(t)} <small style="opacity:.6">${tags[t]}</small></span>`).join("")}</div>`;
    list.innerHTML = memos.length ? h : `<div class="wempty">메모가 없습니다.<br><button class="primary" data-wnew="1">+ 새 메모</button></div>`;
    // 열려 있던 메모의 내용이 바뀌었으면(다른 기기) 다시 그림
    if (MW.cur && MW.mode === "view" && curTab === "memo") renderDoc();
    else renderTabs();
  };
  function snip(m, w) {
    const b = m.body.replace(/^---[\s\S]*?---/, "");
    if (!w) return m.snippet || "";
    const i = b.toLowerCase().indexOf(w);
    if (i < 0) return m.snippet || "";
    return (i > 20 ? "…" : "") + b.slice(Math.max(0, i - 20), i + 60).replace(/\s+/g, " ");
  }
  $("memoList").addEventListener("click", e => {
    const f = e.target.closest("[data-mfold]");
    if (f) { const p = f.dataset.mfold; MW.fold[p] = !MW.fold[p]; ls.set("wl-mw-fold", MW.fold); renderMemos(); return; }
    if (e.target.closest("[data-wnew]")) newBtn.click();
  });
  /* 메모 열기: 창 대신 가운데에 */
  openMemo = function (m) { mwOpen(m.path); };
  async function mwOpen(path, mode) {
    await flush();
    if (!MW.tabs.includes(path)) MW.tabs.push(path);
    MW.cur = path; MW.mode = mode || "view"; MW.drawer = false; saveTabs(); mwLayout();
    renderMemos();
    if (curTab !== "memo") showTab("memo");
  }
  function closeTab(path) {
    const go = async () => {
      if (path === MW.cur) await flush();
      const i = MW.tabs.indexOf(path); MW.tabs = MW.tabs.filter(p => p !== path);
      if (MW.cur === path) { MW.cur = MW.tabs[Math.min(i, MW.tabs.length - 1)] || null; MW.mode = "view"; }
      saveTabs(); renderMemos(); if (!MW.cur) renderDoc();
    };
    go();
  }
  function renderTabs() {
    MW.tabs = MW.tabs.filter(p => !memos.length || memoByPath(p));
    if (MW.cur && memos.length && !memoByPath(MW.cur)) MW.cur = MW.tabs[MW.tabs.length - 1] || null;
    $("mwTabs").innerHTML = MW.tabs.map(p => { const m = memoByPath(p); return `<div class="wtab ${p === MW.cur ? "on" : ""}" data-mtab="${esc(p)}" title="${esc(p)}"><span class="nm">${esc(m ? m.title : p.split("/").pop().replace(/\.md$/i, ""))}</span><span class="x" data-mclose="${esc(p)}">✕</span></div>`; }).join("") + `<div class="wtab" data-wnew="1" title="새 메모">＋</div>`;
  }
  $("mwTabs").addEventListener("click", e => {
    const x = e.target.closest("[data-mclose]"); if (x) { e.stopPropagation(); closeTab(x.dataset.mclose); return; }
    const t = e.target.closest("[data-mtab]"); if (t) { if (t.dataset.mtab !== MW.cur) mwOpen(t.dataset.mtab); return; }
    if (e.target.closest("[data-wnew]")) newBtn.click();
  });
  $("mwTabs").addEventListener("auxclick", e => { const t = e.target.closest("[data-mtab]"); if (t && e.button === 1) closeTab(t.dataset.mtab); });

  /* 읽기 / 편집 */
  const keyOf = m => "mw:" + m.path;
  const mine = {};
  const spec = m => { const k = keyOf(m); mine[k] = files[k] = { dir: m.dir, name: m.name, path: m.path }; return k; };
  { const la = loadAll; loadAll = async function () { const r = await la.apply(this, arguments); Object.assign(files, mine); return r; }; }
  async function readMemo(m) { return await (await (await m.dir.getFileHandle(m.name)).getFile()).text(); }
  async function renderDoc() {
    renderTabs();
    const seq = ++MW.renderSeq, doc = $("mwDoc"), m = curMemo();
    $("mwMode").hidden = $("mwMore").hidden = !m;
    if (!m) {
      $("mwCrumb").textContent = ""; $("mwSaved").textContent = ""; right.innerHTML = "";
      doc.innerHTML = `<div class="wempty">${memoLoading || !memos ? "" : memos.length ? "왼쪽에서 메모를 고르세요." : "아직 메모가 없습니다."}<br><button class="primary" data-wnew="1">+ 새 메모</button> <button data-wpal="1">⌕ 빠른 찾기</button></div>`;
      return;
    }
    let text;
    try { text = await readMemo(m); } catch (e) { if (seq === MW.renderSeq) doc.innerHTML = `<div class="warnbox">메모를 읽지 못했습니다: ${esc(e.message)}</div>`; return; }
    if (seq !== MW.renderSeq) return;
    const { lines, eol } = splitLines(text); MW.eol = eol;
    const s = fmEnd(lines), e = contentEnd(lines);
    $("mwCrumb").innerHTML = `${esc(MEMO_DIR.split("/").pop())}${m.folder ? " / " + esc(m.folder.split("/").join(" / ")) : ""} / <b>${esc(m.title)}</b>`;
    $("mwMode").textContent = MW.mode === "edit" ? "📖" : "✎";
    $("mwMode").classList.toggle("on", MW.mode === "edit");
    const props = `<div class="wprops"><span>폴더</span><span>${esc(m.folder || MEMO_DIR.split("/").pop())}</span><span>수정</span><span>${esc(memoDate(m.mtime))}</span><span>태그</span><span>${m.tags.length ? m.tags.map(t => `<a class="tag" data-tag="${esc(t)}" href="#">#${esc(t)}</a>`).join(" ") : "—"}</span></div>`;
    if (MW.mode === "edit") {
      const ta0 = $("mwText");
      if (ta0 && ta0.dataset.p === m.path && MW.orig !== null) return;   // 쓰는 중에는 다시 그리지 않음
      MW.orig = lines.slice(s, e).join("\n"); MW.dirty = false;
      doc.innerHTML = `<div class="in"><h1 class="wt">${esc(m.title)}</h1>${props}<textarea class="wed" id="mwText" spellcheck="false" data-p="${esc(m.path)}"></textarea></div>`;
      const ta = $("mwText"); ta.value = MW.orig;
      const grow = () => { ta.style.height = "auto"; ta.style.height = Math.max(ta.scrollHeight + 40, innerHeight * .6) + "px"; };
      ta.addEventListener("input", () => { MW.dirty = true; $("mwSaved").textContent = "…"; $("mwSaved").className = "wsaved"; clearTimeout(MW.timer); MW.timer = setTimeout(() => flush(), 900); grow(); });
      ta.addEventListener("blur", () => flush());
      ta.addEventListener("keydown", ev => {
        if (ev.key === "Tab") { ev.preventDefault(); const a = ta.selectionStart, b = ta.selectionEnd;
          if (ev.shiftKey) { const l0 = ta.value.lastIndexOf("\n", a - 1) + 1; if (ta.value[l0] === "\t") { ta.value = ta.value.slice(0, l0) + ta.value.slice(l0 + 1); ta.setSelectionRange(Math.max(a - 1, l0), Math.max(b - 1, l0)); } }
          else ta.setRangeText("\t", a, b, "end");
          ta.dispatchEvent(new Event("input")); }
        if (ev.key === "Escape") { ev.preventDefault(); setMode("view"); }
      });
      grow(); if (!narrow()) ta.focus();
    } else {
      MW.orig = null;
      doc.innerHTML = `<div class="in" data-from="${esc(m.path)}"><h1 class="wt">${esc(m.title)}</h1>${props}<div class="wmd">${md(lines, s, e) || `<p style="color:var(--muted)">내용이 없습니다. ✎ 를 눌러 쓰세요.</p>`}</div></div>`;
      setTimeout(() => hydrateEmbeds(doc.querySelector(".wmd"), m.path), 0);
    }
    // 오른쪽: 개요 · 이 메모를 가리키는 메모 · 동작
    const hs = []; for (let i = s; i < e; i++) { const x = lines[i].match(/^(#{1,6})\s+(.+)/); if (x) hs.push([i, x[1].length, x[2]]); }
    const back = memos.filter(o => o !== m && o.body.includes("[[" + m.title)).slice(0, 30);
    right.innerHTML = `<div class="wsec" style="padding-left:0">개요</div>${hs.length ? hs.map(([i, n, t]) => `<div class="ol" data-oln="${i}" style="padding-left:${(n - 1) * 10}px">${esc(t)}</div>`).join("") : `<div class="ol">제목 없음</div>`}
      <div class="wsec" style="padding-left:0">이 메모를 가리키는 메모</div>${back.length ? back.map(o => `<div class="ol" data-oopen="${esc(o.path)}">${esc(o.title)}</div>`).join("") : `<div class="ol">없음</div>`}
      <div class="wsec" style="padding-left:0">동작</div><button class="wbtn" data-ofav="1">${m.fav ? "☆ 즐겨찾기 해제" : "★ 즐겨찾기"}</button><button class="wbtn" data-oobs="1">↗ 옵시디언에서 열기</button><button class="wbtn danger" data-odel="1">🗑 삭제</button>`;
  }
  right.addEventListener("click", e => {
    const m = curMemo(); if (!m) return;
    const o = e.target.closest("[data-oln]");
    if (o) { const t = $("mwDoc").querySelector(`[data-ln="${o.dataset.oln}"]`); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); else setMode("view"); return; }
    const op = e.target.closest("[data-oopen]"); if (op) { mwOpen(op.dataset.oopen); return; }
    if (e.target.closest("[data-ofav]")) { flush().then(() => toggleMemoFav(m)); return; }
    if (e.target.closest("[data-oobs]")) { openMemoInObsidian(m); return; }
    if (e.target.closest("[data-odel]")) { flush().then(() => deleteMemo(m)); }
  });
  $("mwDoc").addEventListener("click", e => {
    if (e.target.closest("[data-wnew]")) { newBtn.click(); return; }
    if (e.target.closest("[data-wpal]")) { openPal(); return; }
    const cb = e.target.closest("input[data-task]");
    if (cb) { e.preventDefault(); toggleTask(+cb.dataset.task); }
  });
  $("mwDoc").addEventListener("dblclick", e => { if (MW.mode === "view" && curMemo() && !e.target.closest("a,input,img,button")) setMode("edit"); });
  function setMode(mode) { if (!curMemo()) return; flush().then(() => { MW.mode = mode; MW.orig = null; renderDoc(); }); }
  /* 저장: 파일을 다시 읽어 맨 위 속성과 맨 끝 --- 는 그대로 두고 본문만 바꾼다 */
  async function flush() {
    clearTimeout(MW.timer);
    const ta = $("mwText"); if (!ta || !MW.dirty || MW.orig === null) return;
    const m = memoByPath(ta.dataset.p); if (!m) return;
    const v = ta.value.replace(/\r\n/g, "\n"), orig = MW.orig;
    MW.dirty = false;
    const sv = $("mwSaved");
    const job = queue.then(async () => {
      const key = spec(m);
      const text = await readText(key);
      const { lines, eol } = splitLines(text);
      const s = fmEnd(lines), e = contentEnd(lines);
      if (lines.slice(s, e).join("\n") !== orig && !confirm(`「${m.title}」 메모가 다른 곳에서 바뀌었습니다.\n지금 쓴 내용으로 덮어쓸까요?\n(취소하면 바뀐 내용을 다시 읽습니다. 지금 쓴 내용은 복사해 두세요)`)) return "reload";
      lines.splice(s, e - s, ...v.split("\n"));
      const out = lines.join(eol);
      if (out !== text) await writeText(key, out, text);
      Object.assign(m, memoParse(out), { mtime: Date.now() });
      return "ok";
    });
    queue = job.catch(() => {});
    try {
      const r = await job;
      if (r === "reload") { MW.orig = null; await renderDoc(); return; }
      if ($("mwText") === ta) MW.orig = v;
      sv.className = "wsaved"; sv.textContent = "저장됨 " + timeNow();
      setStatus("저장됨 " + timeNow());
    } catch (e) { MW.dirty = true; sv.className = "wsaved err"; sv.textContent = "저장 실패"; toast("저장하지 못했습니다: " + e.message); }
  }
  async function toggleTask(ln) {
    const m = curMemo(); if (!m) return;
    const job = queue.then(async () => {
      const key = spec(m), text = await readText(key), { lines, eol } = splitLines(text);
      const l = lines[ln] || "", x = l.match(/^(\s*[-*+]\s+\[)([ xX])(\].*)$/);
      if (!x) return false;
      lines[ln] = x[1] + (x[2] === " " ? "x" : " ") + x[3];
      const out = lines.join(eol); await writeText(key, out, text);
      Object.assign(m, memoParse(out), { mtime: Date.now() });
      return true;
    });
    queue = job.catch(() => {});
    try { if (!(await job)) toast("메모가 바뀌어 다시 읽었습니다"); } catch (e) { toast("저장하지 못했습니다: " + e.message); }
    renderDoc();
  }
  addEventListener("pagehide", () => { flush(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  /* 마크다운 → 화면 (줄 번호를 붙여서 체크 상자·개요가 그 줄을 찾게) */
  function md(lines, s, e) {
    let h = "", code = null, tbl = null;
    const depth = sp => (sp.match(/\t/g) || []).length + Math.floor((sp.match(/ /g) || []).length / 2);
    const flushTbl = () => { if (!tbl) return; h += `<div class="tw"><table>${tbl.map((r, k) => `<tr>${r.map(c => k === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</table></div>`; tbl = null; };
    let gap = false;
    for (let i = s; i < e; i++) {
      const l = lines[i];
      if (code !== null) { if (/^\s*```/.test(l)) { h += `<pre>${esc(code)}</pre>`; code = null; } else code += l + "\n"; continue; }
      if (/^\s*```/.test(l)) { flushTbl(); code = ""; continue; }
      if (/^\s*\|.*\|\s*$/.test(l)) { if (/^\s*\|[\s:|-]+\|\s*$/.test(l)) continue; (tbl = tbl || []).push(l.trim().slice(1, -1).split("|").map(c => c.trim())); continue; }
      flushTbl();
      if (!l.trim()) { if (!gap) h += `<div class="gap"></div>`; gap = true; continue; }
      gap = false;
      let x;
      if ((x = l.match(/^(#{1,6})\s+(.*)$/))) { const n = Math.min(5, x[1].length + 1); h += `<h${n} data-ln="${i}">${inline(x[2])}</h${n}>`; continue; }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { h += "<hr>"; continue; }
      if ((x = l.match(/^(\s*)[-*+]\s+\[([ xX])\]\s?(.*)$/))) { const d = x[2] !== " "; h += `<div class="li ${d ? "done" : ""}" data-ln="${i}" style="padding-left:${depth(x[1]) * 22}px"><input type="checkbox" data-task="${i}" ${d ? "checked" : ""}><span class="tx">${inline(x[3])}</span></div>`; continue; }
      if ((x = l.match(/^(\s*)[-*+]\s+(.*)$/))) { h += `<div class="li" data-ln="${i}" style="padding-left:${depth(x[1]) * 22}px"><span class="bu">•</span><span class="tx">${inline(x[2])}</span></div>`; continue; }
      if ((x = l.match(/^(\s*)(\d+)[.)]\s+(.*)$/))) { h += `<div class="li" data-ln="${i}" style="padding-left:${depth(x[1]) * 22}px"><span class="bu">${x[2]}.</span><span class="tx">${inline(x[3])}</span></div>`; continue; }
      if ((x = l.match(/^\s*>\s?(.*)$/))) { h += `<blockquote data-ln="${i}">${inline(x[1])}</blockquote>`; continue; }
      if ((x = l.match(/^(\s+)(\S.*)$/))) { h += `<div class="li" data-ln="${i}" style="padding-left:${depth(x[1]) * 22 + 18}px"><span class="tx">${inline(x[2])}</span></div>`; continue; }
      h += `<p data-ln="${i}">${inline(l)}</p>`;
    }
    if (code !== null) h += `<pre>${esc(code)}</pre>`;
    flushTbl();
    return h.replace(/^(<div class="gap"><\/div>)+|(<div class="gap"><\/div>)+$/g, "");
  }
  /* 메모 폴더 안의 링크·새 메모는 창 대신 가운데에 연다 */
  {
    const ops = openPageSpec;
    openPageSpec = async function (f, push) {
      const inMemo = f && f.path && (f.path === MEMO_DIR || f.path.startsWith(MEMO_DIR + "/")) && /\.md$/i.test(f.path);
      if (!inMemo || pageOpen()) return ops.apply(this, arguments);
      if (!memoByPath(f.path)) await loadMemos();
      if (!memoByPath(f.path)) return ops.apply(this, arguments);
      const m = memoByPath(f.path);
      let empty = false; try { const L = (await readMemo(m)).split(/\r?\n/); empty = L.slice(fmEnd(L), contentEnd(L)).every(x => !x.trim()); } catch {}
      return mwOpen(f.path, empty ? "edit" : "view");
    };
  }
  { const st0 = searchTag; searchTag = function (tag) { st0(tag); if (narrow()) { MW.drawer = true; mwLayout(); } }; }
  { const dm = deleteMemo; deleteMemo = async function (m) { await dm(m); if (!memoByPath(m.path)) { MW.tabs = MW.tabs.filter(p => p !== m.path); if (MW.cur === m.path) MW.cur = MW.tabs[MW.tabs.length - 1] || null; saveTabs(); renderMemos(); if (!MW.cur) renderDoc(); } }; }

  /* ========================= 자료 ========================= */
  const PV = $("pdfView");
  PV.classList.add("ws");
  const pHead = PV.querySelector(".pdfside>.pdfh");
  const addB = $("dAddBtn"), catB = $("dCatBtn"), chkB = $("dCheck"), rldB = $("pdfReload");
  for (const [b, t, tip] of [[addB, "＋", "자료 추가 (웹 주소 · 볼트 파일 · PC 경로)"], [catB, "🗀", "카테고리 만들기"], [chkB, "✓", "링크 확인: 웹 주소가 열리는지, 볼트 파일이 있는지"], [rldB, "↻", "목록 다시 읽기"]]) { b.className = "ib"; b.textContent = t; b.title = tip; }
  const dPalB = el("button", "ib", "⌕"); dPalB.title = "빠른 찾기 (⌘K)"; dPalB.onclick = () => openPal();
  const fldB = $("dFolderBtn"); if (fldB) { fldB.className = "ib"; fldB.textContent = "📂"; }
  const dClose = el("button", "ib wclose", "✕"); dClose.id = "dwClose"; dClose.title = "목록 닫기"; dClose.onclick = () => { DW.drawer = false; dwLayout(); };
  pHead.append(addB, catB, ...(fldB ? [fldB] : []), chkB, rldB, dClose);
  { const dc = new MutationObserver(() => { if (/^확인 중/.test(chkB.textContent)) return; if (chkB.textContent !== "✓") chkB.textContent = "✓"; }); dc.observe(chkB, { childList: true }); }
  $("pdfSearch").placeholder = "자료 거르기 · #태그";
  const pmain = PV.querySelector(".pdfmain"), pbar = PV.querySelector(".pdfbar");
  const dTabsEl = el("div", "wtabs"); dTabsEl.id = "dwTabs"; pmain.insertBefore(dTabsEl, pbar);
  const sideT = $("sideToggle"); sideT.className = "ib";
  const infoB = el("button", "ib", "ⓘ"); infoB.id = "dwInfoBtn"; infoB.title = "자료 정보 칸";
  pbar.append(dPalB, infoB);
  for (const id of ["pdfPathCmd", "pdfNewTab"]) $(id).style.display = "none";   // 정보 칸으로 옮김 (단추는 그대로 두고 눌러 줌)
  const info = el("aside", "wright"); info.id = "dwInfo"; PV.append(info);
  const dScrim = el("div", "wscrim"); PV.append(dScrim);
  const DW = { tabs: ls.get("wl-dw-tabs", []), info: ls.get("wl-dw-info", true), drawer: false, infoOpen: false };
  /* 목록 숨기기: 넓은 화면은 원래대로(◧), 좁은 화면은 서랍(☰) */
  { const ap = applyPdfFold; applyPdfFold = function () { ap.apply(this, arguments); sideT.innerHTML = narrow() ? ICON_MENU : ICON_SIDE; sideT.title = "목록 숨기기/보이기"; }; }
  const sideClick = sideT.onclick;
  sideT.onclick = e => { if (narrow()) { DW.drawer = !DW.drawer; dwLayout(); } else sideClick.call(sideT, e); };
  dScrim.onclick = () => { DW.drawer = false; DW.infoOpen = false; dwLayout(); };
  const infoOv = () => innerWidth < 1100;   // 좁으면 정보 칸은 오른쪽에서 덮어 나옴
  infoB.onclick = () => { if (infoOv()) { DW.infoOpen = !DW.infoOpen; DW.drawer = false; } else { DW.info = !DW.info; ls.set("wl-dw-info", DW.info); } dwLayout(); };
  function dwLayout() {
    const n = narrow();
    if (!infoOv()) DW.infoOpen = false;
    PV.classList.toggle("drawer", n && DW.drawer);
    PV.classList.toggle("winfo", infoOv() ? DW.infoOpen : DW.info);
    PV.classList.toggle("infoov", infoOv());
    if (n && !DW.drawer) PV.querySelector(".pdfside").style.removeProperty("display");
    if (n) PV.classList.remove("noside");
    else applyPdfFold();
    sideT.innerHTML = n ? ICON_MENU : ICON_SIDE;
  }
  /* 탭 키: app 의 dCur 와 같은 모양 (i:위치 · p:pdf 폴더 경로 · h:html 폴더 경로) */
  const dItemOf = key => key && key.startsWith("i:") ? dItems.find(x => x.loc === key.slice(2)) : null;
  const autoOf = key => key && key.startsWith("p:") ? pdfFiles.find(f => f.path === key.slice(2)) : key && key.startsWith("h:") ? htmlFiles.find(f => f.path === key.slice(2)) : null;
  const tabbable = key => { const it = dItemOf(key); return it ? it.kind === "vault" || it.kind === "pc" : !!autoOf(key); };
  function dLabel(key) { const it = dItemOf(key); if (it) return [dIcon(it), it.name]; const f = autoOf(key); if (f) return [key[0] === "p" ? "📕" : "🌐", f.name.replace(/\.(pdf|html?)$/i, "")]; return ["📄", key.slice(2).split("/").pop()]; }
  function dwOpen(key) {
    const it = dItemOf(key); if (it) return dOpen(it);
    const f = autoOf(key); if (!f) return;
    dCur = key; renderData();
    if (key[0] === "h") $("pdfPathCmd").hidden = true;
    f.h.getFile().then(file => dView(f.name, (key[0] === "p" ? pdfDirName : htmlDirName) + "/" + f.path, file));
  }
  function dwClose(key) {
    const i = DW.tabs.indexOf(key); DW.tabs = DW.tabs.filter(k => k !== key); ls.set("wl-dw-tabs", DW.tabs);
    if (dCur === key) {
      const nx = DW.tabs[Math.min(i, DW.tabs.length - 1)];
      if (nx) return dwOpen(nx);
      dCur = null; $("pdfName").textContent = ""; $("pdfFrameWrap").innerHTML = `<div class="wempty">왼쪽 목록에서 자료를 고르세요.</div>`; $("pdfNewTab").hidden = true; $("pdfPathCmd").hidden = true;
    }
    renderData();
  }
  function dwSync() {
    const loaded = dLoaded && dItems;
    if (dCur && tabbable(dCur) && !DW.tabs.includes(dCur)) { DW.tabs.push(dCur); ls.set("wl-dw-tabs", DW.tabs); }
    if (loaded) DW.tabs = DW.tabs.filter(k => dItemOf(k) || autoOf(k) || (k[0] !== "i" && !pdfFiles.length && !htmlFiles.length));
    dTabsEl.innerHTML = DW.tabs.map(k => { const [ic, nm] = dLabel(k); return `<div class="wtab ${k === dCur ? "on" : ""}" data-dtab="${esc(k)}" title="${esc(k.slice(2))}">${ic}<span class="nm">${esc(nm)}</span><span class="x" data-dclose="${esc(k)}">✕</span></div>`; }).join("") + `<div class="wtab" data-dadd="1" title="자료 추가">＋</div>`;
    dInfo();
    if (narrow() && dCur && DW.drawer) { DW.drawer = false; dwLayout(); }
  }
  dTabsEl.addEventListener("click", e => {
    const x = e.target.closest("[data-dclose]"); if (x) { e.stopPropagation(); dwClose(x.dataset.dclose); return; }
    const t = e.target.closest("[data-dtab]"); if (t) { if (t.dataset.dtab !== dCur) dwOpen(t.dataset.dtab); return; }
    if (e.target.closest("[data-dadd]")) dOpenDlg(null);
  });
  function dInfo() {
    const it = dItemOf(dCur), f = autoOf(dCur);
    const nt = $("pdfNewTab"), pc = $("pdfPathCmd");
    const newTab = !nt.hidden ? `<button class="wbtn" data-iact="newtab">↗ 새 탭에서 열기</button>` : "";
    let h = `<div class="wsec" style="padding-left:0">정보</div>`;
    if (it) {
      const kind = it.cloud ? "☁ " + it.cloud.label : { pc: "💻 이 맥(PC)에 있는 파일", vault: /\/$/.test(it.loc) ? "🗀 볼트 폴더" : "📄 볼트 파일", url: "🔗 웹 주소", note: "📝 볼트 노트" }[it.kind] || "";
      h += `<div class="wkv"><b>${esc(it.name)}</b>${esc(kind)}<code>${esc(it.loc)}</code></div>`;
      h += `<div class="wkv">카테고리 · ${esc(it.cat || "미분류")}</div>`;
      if (it.tags.length) h += `<div class="wtags" style="padding:0 0 8px">${it.tags.map(t => `<span class="mtag" data-itag="${esc(t)}">#${esc(t)}</span>`).join("")}</div>`;
      if (it.link) h += `<div class="wkv">다른 기기용 링크 있음</div>`;
      h += `<div class="wsec" style="padding-left:0">동작</div>${newTab}`;
      if (it.kind === "pc" && !pc.hidden) h += `<button class="wbtn" data-iact="cmd">${D_MAC || isRootWeb() ? "Finder에서 열기 명령 복사" : "폴더 열기 명령 복사"}</button>`;
      h += `<button class="wbtn" data-iact="copy">${it.kind === "url" ? "주소 복사" : "경로 복사"}</button>`;
      if (it.kind === "vault" || it.kind === "note") h += `<button class="wbtn" data-iact="loc">들어 있는 폴더 보기</button>`;
      h += `<button class="wbtn" data-iact="edit">이름 · 위치 · 태그 편집</button>`;
    } else if (f) {
      const p = (dCur[0] === "p" ? pdfDirName : htmlDirName) + "/" + f.path;
      h += `<div class="wkv"><b>${esc(f.name)}</b>볼트 ${dCur[0] === "p" ? "pdf" : "html"} 폴더 (자동)<code>${esc(p)}</code></div>`;
      h += `<div class="wsec" style="padding-left:0">동작</div>${newTab}<button class="wbtn" data-iact="copyp">경로 복사</button>`;
    } else h += `<div class="wkv">자료를 고르면 위치 · 태그 · 동작이 여기 보입니다.</div>`;
    info.innerHTML = h;
  }
  const isRootWeb = () => { try { const H = window.__worklogHost || (parent && parent.__worklogHost); return !!(H && H.web && H.isRoot && H.isRoot()); } catch { return false; } };
  info.addEventListener("click", e => {
    const tg = e.target.closest("[data-itag]"); if (tg) { dTag = tg.dataset.itag; renderData(); if (infoOv()) { DW.infoOpen = false; DW.drawer = narrow(); dwLayout(); } return; }
    const b = e.target.closest("[data-iact]"); if (!b) return;
    const it = dItemOf(dCur), f = autoOf(dCur), a = b.dataset.iact;
    if (a === "newtab") $("pdfNewTab").click();
    else if (a === "cmd") $("pdfPathCmd").click();
    else if (a === "copy" && it) dCopy(it.loc, it.kind === "url" ? "주소" : "경로");
    else if (a === "copyp" && f) dCopy((dCur[0] === "p" ? pdfDirName : htmlDirName) + "/" + f.path);
    else if (a === "loc" && it) dLocate(it);
    else if (a === "edit" && it) dOpenDlg(it);
    if (infoOv()) { DW.infoOpen = false; dwLayout(); }
  });
  /* 새 탭 단추가 보이거나 숨겨질 때(열기 끝난 뒤) 정보 칸도 맞춘다 */
  new MutationObserver(() => dInfo()).observe($("pdfNewTab"), { attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(() => dInfo()).observe($("pdfPathCmd"), { attributes: true, attributeFilter: ["hidden"] });
  { const rd = renderData; renderData = function () { const r = rd.apply(this, arguments); try { dwSync(); } catch (e) { console.warn(e); } return r; }; }
  /* 그 자료가 열렸을 때 좁은 화면이면 서랍을 닫는다 (볼트 자료·웹 주소처럼 밖에서 열리는 것 포함) */
  $("dList").addEventListener("click", e => { if (narrow() && e.target.closest("[data-dopen],[data-dpdf],[data-dhtml],[data-dvidx]")) { DW.drawer = false; dwLayout(); } });

  /* ========================= 빠른 찾기 ⌘K ========================= */
  const pal = el("div", "", `<div class="box" role="dialog" aria-label="빠른 찾기"><input id="wsPalIn" placeholder="메모 · 자료 이름이나 내용, #태그" autocomplete="off" spellcheck="false"><div class="res" id="wsPalRes"></div><div class="whint">↑↓ 고르기 · Enter 열기 · Esc 닫기</div></div>`);
  pal.id = "wsPal"; pal.hidden = true; document.body.append(pal);
  let palSel = 0, palList = [];
  async function openPal() {
    pal.hidden = false; const inp = $("wsPalIn"); inp.value = ""; palSel = 0; palRender(); inp.focus();
    const jobs = [];
    if (!memos.length && !memoLoading && rootHandle && !rootPrefix) jobs.push(loadMemos());
    if (!dLoaded && typeof loadPdfList === "function") jobs.push(loadPdfList());
    if (jobs.length) { await Promise.allSettled(jobs); if (!pal.hidden) palRender(); }
  }
  const closePal = () => { pal.hidden = true; };
  function palItems(q) {
    const ws = q.toLowerCase().split(/\s+/).filter(Boolean), out = [];
    const hit = (hay, w) => w.startsWith("#") ? hay.tags.some(t => t.toLowerCase().includes(w.slice(1))) : hay.text.includes(w);
    const score = (title, w) => ws.reduce((s, x) => s + (title.toLowerCase().includes(x.replace(/^#/, "")) ? 2 : 0), 0);
    for (const m of memos) {
      const hay = { text: (m.title + "\n" + m.folder + "\n" + m.body).toLowerCase(), tags: m.tags };
      if (ws.every(w => hit(hay, w))) out.push({ ic: "📝", t: m.title, sub: (m.folder ? m.folder + " · " : "") + (m.snippet || ""), k: "메모", s: score(m.title) + (MW.tabs.includes(m.path) ? 1 : 0), go: () => mwOpen(m.path) });
    }
    for (const it of dItems || []) {
      if (typeof WEB_MOBILE !== "undefined" && WEB_MOBILE && it.kind === "pc") continue;
      const hay = { text: (it.name + "\n" + it.loc + "\n" + it.cat).toLowerCase(), tags: it.tags };
      if (ws.every(w => hit(hay, w))) out.push({ ic: dIcon(it), t: it.name, sub: (it.cat ? it.cat + " · " : "") + it.loc, k: "자료", s: score(it.name), go: () => palGoData(() => dOpen(it)) });
    }
    for (const [arr, p, dir] of [[pdfFiles, "p:", pdfDirName], [htmlFiles, "h:", htmlDirName]]) for (const f of arr || []) {
      if (typeof dGoneFromVault === "function" && (dGoneFromVault(dir + "/" + f.path) || dHidden().has(dir + "/" + f.path))) continue;   // 볼트에서 지웠거나 숨긴 자료
      const hay = { text: (f.name + "\n" + f.path).toLowerCase(), tags: [] };
      if (ws.every(w => hit(hay, w))) out.push({ ic: p === "p:" ? "📕" : "🌐", t: f.name.replace(/\.(pdf|html?)$/i, ""), sub: dir + "/" + f.path, k: "자료", s: score(f.name), go: () => palGoData(() => dwOpen(p + f.path)) });
    }
    if (typeof vaultIdx !== "undefined") for (const f of vaultIdx || []) {
      if (typeof dHidden === "function" && dHidden().has(f.path)) continue;
      const hay = { text: (f.name + "\n" + f.path).toLowerCase(), tags: [] };
      if (ws.every(w => hit(hay, w)) && !out.some(o => o.sub.endsWith(f.path))) out.push({ ic: f.kind === "pdf" ? "📕" : "🌐", t: f.name, sub: f.path, k: "옵시디언", s: score(f.name), go: () => vaultIdxOpen(f.path) });
    }
    const here = curTab === "pdf" ? "자료" : "메모";
    out.forEach(o => { if (o.k === here) o.s += 0.5; });
    return out.sort((a, b) => b.s - a.s || a.t.localeCompare(b.t, "ko")).slice(0, 40);
  }
  function palGoData(fn) { if (curTab !== "pdf") { showTab("pdf"); setTimeout(fn, 400); } else fn(); }
  function hl(s, q) {
    let h = esc(s); const ws = q.split(/\s+/).filter(w => w && !w.startsWith("#"));
    for (const w of ws) h = h.replace(new RegExp(esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), x => `<mark>${x}</mark>`);
    return h;
  }
  function palRender() {
    const q = $("wsPalIn").value.trim();
    if (!q) {
      palList = [...MW.tabs.map(p => memoByPath(p)).filter(Boolean).map(m => ({ ic: "📝", t: m.title, sub: "열어 둔 메모", k: "메모", go: () => mwOpen(m.path) })),
        ...DW.tabs.map(k => { const [ic, nm] = dLabel(k); return { ic, t: nm, sub: "열어 둔 자료", k: "자료", go: () => palGoData(() => dwOpen(k)) }; })];
    } else palList = palItems(q);
    palSel = Math.min(palSel, Math.max(0, palList.length - 1));
    $("wsPalRes").innerHTML = palList.length ? palList.map((x, i) => `<div class="it ${i === palSel ? "on" : ""}" data-pi="${i}"><span class="ic">${x.ic}</span><span class="t"><b>${hl(x.t, q)}</b><small>${hl(x.sub, q)}</small></span><span class="k">${x.k}</span></div>`).join("") : `<div class="wempty" style="padding:24px">${q ? "찾는 것이 없습니다." : "이름이나 내용을 넣어 찾으세요."}</div>`;
    const on = $("wsPalRes").querySelector(".it.on"); if (on) on.scrollIntoView({ block: "nearest" });
  }
  function palGo(i) { const x = palList[i]; if (!x) return; closePal(); x.go(); }
  $("wsPalIn").addEventListener("input", () => { palSel = 0; palRender(); });
  $("wsPalIn").addEventListener("keydown", e => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown") { e.preventDefault(); palSel = Math.min(palSel + 1, palList.length - 1); palRender(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); palSel = Math.max(palSel - 1, 0); palRender(); }
    else if (e.key === "Enter") { e.preventDefault(); palGo(palSel); }
    else if (e.key === "Escape") { e.preventDefault(); closePal(); }
  });
  pal.addEventListener("click", e => { const it = e.target.closest("[data-pi]"); if (it) { palGo(+it.dataset.pi); return; } if (e.target === pal) closePal(); });
  document.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); pal.hidden ? openPal() : closePal(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e" && curTab === "memo" && curMemo()) { e.preventDefault(); setMode(MW.mode === "edit" ? "view" : "edit"); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s" && curTab === "memo" && $("mwText")) { e.preventDefault(); flush(); }
  });
  window.WLWorkspace = { openPal, mwOpen, flush, dwOpen, state: { MW, DW } };

  /* ---------- 탭 바꿀 때 ---------- */
  { const sh = showTab; showTab = function (t) { if (curTab === "memo" && t !== "memo") flush(); const r = sh.apply(this, arguments); setTop(); mwLayout(); dwLayout(); if (t === "memo") { if (narrow() && !MW.cur) MW.drawer = true; mwLayout(); renderDoc(); } if (t === "pdf" && narrow() && !dCur) { DW.drawer = true; dwLayout(); } return r; }; }
  function el(tag, cls, html) { const x = document.createElement(tag); if (cls) x.className = cls; if (html) x.innerHTML = html; return x; }
  setTop(); mwLayout(); dwLayout(); renderTabs(); dwSync();
})();
