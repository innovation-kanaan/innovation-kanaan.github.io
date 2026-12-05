#!/usr/bin/env python3
"""웹앱 묶기: src/ + 업무일지.html(원본 앱) → dist/
원본 앱은 그대로 두고, 웹앱(HOST.web)에서만 달라져야 하는 몇 곳만 바꾼다."""
import shutil, sys, time, pathlib

ROOT = pathlib.Path(__file__).parent
SRC_APP = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/project-files/업무일지앱/업무일지.html")
ICONS = pathlib.Path("/mnt/project-files/업무일지앱/웹앱 아이콘")
DIST = ROOT / "dist"

PATCHES = [
    # 드라이브에서 사진 목록을 받은 뒤에는 파일 색인을 새로 만들게
    ('window.__worklogRefresh = () => { if (!mutating) refreshIfIdle(); };',
     'window.__worklogRefresh = o => { if (o && o.index) vIndex = null; if (!mutating) refreshIfIdle(); };'),
    # 이 기기에 없는 사진은 웹앱(바깥 창)에 알려서 구글 드라이브에서 찾게
    ('    const a = vIndex.assets.get(nfc(t.split("/").pop()));\n    if (!a) continue;',
     '    const a = vIndex.assets.get(nfc(t.split("/").pop()));\n    if (!a){ try{ const H = window.__worklogHost || (parent && parent.__worklogHost); if (H && H.missingImage) H.missingImage(t); }catch{} continue; }'),
    # [글자](https://주소) 를 누를 수 있는 링크로 (옵시디언과 같은 모양)
    ('  h = h.replace(/(^|[\\s(])(https?:\\/\\/[^\\s<)]+)/g, (_, p, u) => `${p}<a href="${u}" target="_blank" rel="noopener">${u}</a>`);',
     '  h = h.replace(/\\[([^\\]]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)/g, (_, a, u) => `<a href="${u.replace(/"/g, "%22")}" target="_blank" rel="noopener">${a}</a>`);\n'
     '  h = h.replace(/(^|[\\s(])(https?:\\/\\/[^\\s<)]+)/g, (_, p, u) => `${p}<a href="${u}" target="_blank" rel="noopener">${u}</a>`);'),
    # 폰·태블릿: PC에만 있는 자료는 PC에서 열라고 안내
    ('"이 파일은 PC에만 있어서 이 기기에서는 열 수 없습니다. 경로만 보여 드립니다."',
     '"이 파일은 PC에만 있어서 휴대폰에서는 열 수 없습니다. PC의 크롬에서 열어 주세요."'),
    ('if (!D_OPENABLE.test(it.loc)) return dPathBox(it, "앱에서 열 수 없는 형식이라 경로만 보여 드립니다. 복사해서 Finder(⇧⌘G)나 탐색기에 붙여 넣으세요.");',
     'if (!D_OPENABLE.test(it.loc)) return dPathBox(it, window.showDirectoryPicker ? "앱에서 열 수 없는 형식이라 경로만 보여 드립니다. 복사해서 Finder(⇧⌘G)나 탐색기에 붙여 넣으세요." : "이 파일은 PC에서만 열 수 있습니다. PC에서 「경로 복사」를 누른 뒤 탐색기 주소창에 붙여 넣어 열어 주세요.");'),
    # 협업: 앱에서 사람(## 이름) 추가
    ('let h = `<div class="ph"><h2>${esc(titleOf("collab"))}</h2></div>`;',
     'let h = `<div class="ph"><h2>${esc(titleOf("collab"))}</h2><div class="spacer"></div>${btn("+ 사람 추가", addCollabPerson)}</div>`;'),
    ('협업 항목이 없습니다. 옵시디언에서 <code>## 이름</code> 섹션을 만들면 여기 나타납니다.',
     '협업 항목이 없습니다. 「+ 사람 추가」로 이름을 넣으면 그 사람에게 답할 일을 적을 수 있습니다.'),
    ('function addCollab(name, text){',
     'function addCollabPerson(){\n  const n = (prompt("누구에게 답할 일인가요? 이름을 넣어 주세요") || "").trim();\n  if (!n) return;\n  if (/[\\n#\\[\\]]/.test(n)){ toast("이름에 # [ ] 는 쓸 수 없습니다"); return; }\n  if (data.collab && !data.collab.missing && parseCollab(data.collab.lines).sections.some(s => s.name === n)){ toast("같은 이름이 이미 있습니다"); return; }\n  return mutate("collab", lines => { insertAfterContent(lines, fmEnd(lines), bodyEnd(lines), ["", `## ${n}`]); });\n}\nfunction addCollab(name, text){'),
    # 자료 탭 「📂 폴더 허락」 (folders.js)
    ('</body>', '<script src="folders.js"></script>\n<script src="drafts.js"></script>\n<script src="workspace.js"></script>\n</body>'),
    # 화면 번역 (i18n.js) · 언어는 바깥 화면(HOST.lang)에서 받는다
    ('<head>\n<meta charset="utf-8">',
     '<head>\n<meta charset="utf-8">\n<script src="i18n.js"></script>\n<script>window.WLI18N && WLI18N.start(document, window, () => { try { return (window.parent !== window && window.parent.__worklogHost && window.parent.__worklogHost.lang) || "ko"; } catch { return "ko"; } });</script>'),
    # 웹앱에서는 "in-obsidian" 대신 "in-web" 표시 (PDF 새 탭 버튼 등은 그대로 보이게)
    ('if (HOST) document.documentElement.classList.add("in-obsidian");',
     'if (HOST) document.documentElement.classList.add(HOST.web ? "in-web" : "in-obsidian");'),
    ('.in-obsidian #btnChange, .in-obsidian [data-hnew], .in-obsidian #pdfNewTab{display:none !important}',
     '.in-obsidian #btnChange, .in-obsidian [data-hnew], .in-obsidian #pdfNewTab{display:none !important}\n.in-web #btnChange,.in-web #btnReorg{display:none !important}\n.in-web main{padding-bottom:56px}\n.ios-app header{padding-top:52px !important}'),
    # 탭 보이기·숨기기 (앱 설정 「탭:」 줄)
    ('applyCatSettings(); applyLayoutSettings();',
     'applyCatSettings(); applyLayoutSettings(); applyTabSettings();'),
    ('function colCount(){',
     '/* 앱 설정의 「탭:」 줄 (예: 탭: memo,pdf) · 없으면 모든 탭을 보인다. 업무일지 탭은 늘 보인다 */\nfunction applyTabSettings(){\n  const v = (SETTINGS["탭"] || "").trim();\n  const on = v ? new Set(["journal", ...v.split(",").map(s => s.trim())]) : null;\n  const adm = (() => { try{ const H = window.__worklogHost || (parent && parent.__worklogHost); return !!(H && H.isManager && H.isManager()); }catch{ return false; } })();\n  document.querySelectorAll(".tabs button").forEach(b => { b.hidden = b.dataset.tab === "admin" ? !adm : b.dataset.tab === "notice" ? false : !!on && !on.has(b.dataset.tab); });\n  if ((curTab === "admin" && !adm) || (on && curTab !== "admin" && curTab !== "notice" && !on.has(curTab))) showTab("journal");\n}\nfunction colCount(){'),
    # 기본 일정 카테고리(휴일·개인 일정·생일)도 뺄 수 있게: 앱 설정에 {"id":"holi","off":true} 로 저장
    ('  const out = [];\n  for (const s of saved){\n    if (!s || !s.id || out.some(x => x.id === s.id)) continue;',
     '  const out = [], off = new Set(saved.filter(s => s && s.off && s.id !== "sched").map(s => s.id));\n  for (const s of saved){\n    if (!s || !s.id || s.off || out.some(x => x.id === s.id)) continue;'),
    ('  for (const b of CAT_BUILTIN) if (!out.some(x => x.id === b.id)) out.push({ ...b });',
     '  for (const b of CAT_BUILTIN) if (!out.some(x => x.id === b.id) && !off.has(b.id)) out.push({ ...b });'),
    (' : { id: c.id, name: c.name, type: c.type, color: c.color, cal: c.cal, list: c.list, open: c.open !== false }));\n}',
     ' : { id: c.id, name: c.name, type: c.type, color: c.color, cal: c.cal, list: c.list, open: c.open !== false }).concat(CAT_BUILTIN.filter(b => b.id !== "sched" && !list.some(c => c.id === b.id)).map(b => ({ id: b.id, off: true }))));\n}'),
    ('    ${c.builtin ? "" : `<button class="danger" data-k="del"',
     '    ${c.id === "sched" ? "" : `<button class="danger" data-k="del"'),
    ('      u.push({ key: "bday", title: "생일 목록", col: 1 });\n      for (const k of Object.keys(DLISTS)) u.push(',
     '      if (catOf("birth")) u.push({ key: "bday", title: "생일 목록", col: 1 });\n      for (const k of Object.keys(DLISTS)) if (DLISTS[k].user || catOf(k)) u.push('),
    # 「관리」 탭: 관리자에게만 보이고, 누르면 바깥 화면(웹앱)이 팀 관리를 탭 자리에 보여 준다
    ('<button data-tab="pdf">자료</button></nav>',
     '<button data-tab="pdf">자료</button><button data-tab="notice">공지</button><button data-tab="admin" hidden>관리</button></nav>'),
    ('  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));\n  if (t === "meal") renderMeal();',
     '  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));\n  try{ const H = window.__worklogHost || (parent && parent.__worklogHost); if (H && H.tabChanged) H.tabChanged(t); }catch{}\n  if (t === "meal") renderMeal();'),
    # 자료 추가 「위치」 목록: 앱이 쓰는 내부 파일(업무일지 구성품·설정·달력)은 빼고 내 자료만
    ('vaultAllPaths().then(list => { document.getElementById("dLocList").innerHTML = list.slice(0, 5000)',
     'vaultAllPaths().then(list => { document.getElementById("dLocList").innerHTML = (((window.__worklogHost || parent.__worklogHost || {}).isRoot || (() => true))() ? list : []).filter(p => !p.endsWith("/") && !/^0\\. 메인\\/(업무일지 구성품|설정|달력)\\/|^0\\. 메인\\/- 0 업무일지\\.md$/.test(p)).slice(0, 5000)'),
    # 자료: 「새 탭에서 열기」 왼쪽 「경로 열기 명령 복사」 (맥 터미널 / 윈도우 실행 창 → 파일이 있는 폴더 열기)
    ('<div class="spacer" style="flex:1"></div><button id="pdfNewTab" hidden>새 탭에서 열기</button></div>',
     '<div class="spacer" style="flex:1"></div><button id="pdfPathCmd" hidden title="복사한 명령을 붙여 넣으면 이 파일이 있는 폴더가 열립니다">경로 열기 명령 복사</button><button id="pdfNewTab" hidden>새 탭에서 열기</button></div>'),
    ('async function dOpen(it){\n  dCur = "i:" + it.loc; renderData();',
     'async function dOpen(it){\n  dCur = "i:" + it.loc; renderData();\n  { const pc = document.getElementById("pdfPathCmd"); pc.hidden = it.kind !== "pc"; pc.dataset.loc = it.kind === "pc" ? it.loc : ""; pc.textContent = "경로 열기 명령 복사"; }'),
    ('document.getElementById("pdfNewTab").onclick = e =>',
     '/* 「경로 열기 명령 복사」: 시스템 관리자(맥)는 터미널용 open -R, 다른 사람(윈도우)은 실행 창(윈도우 키 + R)용 explorer /select\n   붙여 넣고 Enter → 그 파일이 있는 폴더가 열리고 파일이 선택된 상태 */\ndocument.getElementById("pdfPathCmd").onclick = async e => {\n  const b = e.currentTarget, p = (b.dataset.loc || "").trim(); if (!p) return;\n  let mac = false; try{ const H = window.__worklogHost || (parent && parent.__worklogHost); mac = !!(H && H.isRoot && H.isRoot()); }catch{}\n  const q = s => "\'" + s.replace(/\'/g, "\'\\\\\'\'") + "\'";\n  const cmd = mac ? (p.startsWith("~/") ? "open -R ~/" + q(p.slice(2)) : "open -R " + q(p)) : \'explorer /select,"\' + p.replace(/\\//g, "\\\\") + \'"\';\n  try{ await navigator.clipboard.writeText(cmd); }catch{ prompt("복사하세요", cmd); return; }\n  b.textContent = "✓ 복사됨"; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = "경로 열기 명령 복사"; }, 2500);\n  toast(mac ? "복사했습니다. 터미널에 붙여 넣고 Enter를 누르면 Finder에서 폴더가 열립니다" : "복사했습니다. 윈도우 키 + R을 누르고 붙여 넣은 뒤 Enter를 누르면 폴더가 열립니다");\n};\ndocument.getElementById("pdfNewTab").onclick = e =>'),
]

# 자료 탭: 볼트 「html」 폴더 자동 목록, 옵시디언 플러그인 안에서 PDF·맥 경로 열기 (2026-12-03)
PATCHES += [
    # html 폴더 목록 변수
    (r'''let pdfFiles = [], pdfDirName = PDF_DIR, pdfUrl = null, pdfQuery = "";''',
     r'''let pdfFiles = [], pdfDirName = PDF_DIR, pdfUrl = null, pdfQuery = "";
let htmlFiles = [], htmlDirName = "html";'''),
    # 0. 메인 아래 「html」 폴더(예: 0. 메인/자료/html)의 HTML을 자동으로 읽는다
    (r'''async function loadPdfList(){
  dLoaded = dLoaded && !!dItems;
  loadDataList();
  pdfFiles = [];
  if (rootPrefix) return;''',
     r'''async function loadHtmlDir(){
  const out = [];
  try{
    const f = await findSubDir(mainDir, "html");
    if (f){
      htmlDirName = mainPrefix() + f.path;
      async function walk(d, p, depth){
        for await (const [n, h] of d.entries()){
          if (n.startsWith(".")) continue;
          if (h.kind === "directory"){ if (depth < 6) await walk(h, p + n + "/", depth + 1); }
          else if (/\.html?$/i.test(n)) out.push({ h, name: n.normalize("NFC"), folder: p.replace(/\/$/, "").normalize("NFC"), path: (p + n).normalize("NFC") });
        }
      }
      await walk(f.dir, "", 0);
      out.sort((a, b) => a.folder.localeCompare(b.folder, "ko") || a.name.localeCompare(b.name, "ko", { numeric: true }));
    }
  }catch(e){ console.warn(e); }
  htmlFiles = out;
  renderData();
}
async function loadPdfList(){
  dLoaded = dLoaded && !!dItems;
  loadDataList();
  pdfFiles = [];
  if (rootPrefix) return;
  await loadHtmlDir();'''),
    # 목록에 「📁 html 폴더 (자동)」
    (r'''  box.innerHTML = h || `<div class="empty">${filtering ?''',
     r'''  const hl = htmlFiles.filter(f => !q || f.path.toLowerCase().includes(q));
  if (hl.length){
    const closed = !filtering && !!dFold["\u0003"];
    h += `<div class="dcat auto ${closed ? "closed" : ""}" data-dcat="\u0003" style="padding-left:4px"><span class="tri">▾</span><span class="dcn">📁 html 폴더 (자동)</span><span class="cnt">${hl.length}</span></div>`;
    if (!closed) h += hl.map(f => `<div class="ditem ${dCur === "h:" + f.path ? "on" : ""}" style="padding-left:14px"><button class="dn" data-dhtml="${esc(f.path)}">🌐 ${esc(f.name.replace(/\.html?$/i, ""))}${f.folder ? `<small>${esc(f.folder)}</small>` : ""}</button></div>`).join("");
  }
  box.innerHTML = h || `<div class="empty">${filtering ?'''),
    (r'''  if ((x = g(".dcat"))){ const c = x.dataset.dcat || "\u0000";''',
     r'''  if ((x = g("[data-dhtml]"))){ const f = htmlFiles.find(p => p.path === x.dataset.dhtml); if (f){ dCur = "h:" + f.path; renderData(); document.getElementById("pdfPathCmd").hidden = true; f.h.getFile().then(file => dView(f.name, htmlDirName + "/" + f.path, file)); } return; }
  if ((x = g(".dcat"))){ const c = x.dataset.dcat || "\u0000";'''),
    # 옵시디언 플러그인 · 아이폰/아이패드: 볼트 PDF는 옵시디언 PDF 화면으로 연다 (앱 안 미리보기는 1쪽만 보일 때가 있음)
    (r'''async function dView(title, path, file){
  const e = extOf(path), type = D_MIME[e] || "application/octet-stream";''',
     r'''const IN_PLUGIN = !!(HOST && !HOST.web);
async function dView(title, path, file){
  const e = extOf(path), type = D_MIME[e] || "application/octet-stream";
  if (e === "pdf" && IN_PLUGIN && HOST.isMobile && HOST.openFile && locKind(path) === "vault"){
    const wrap = dShowWrap(title, path);
    wrap.innerHTML = `<div class="dpath"><div class="note">PDF는 옵시디언 PDF 화면(새 탭)에서 열었습니다. 여러 쪽을 넘기며 볼 수 있습니다.</div><div><button data-obspdf="1">다시 열기</button></div></div>`;
    wrap.querySelector("[data-obspdf]").onclick = () => HOST.openFile(path);
    document.getElementById("pdfNewTab").hidden = true;
    HOST.openFile(path);
    return;
  }'''),
    # 맥에서 볼트 안 파일을 맥 경로(/Users/…/iCloud~md~obsidian/Documents/볼트/…)로 적은 자료 → 플러그인에서는 볼트 파일로 연다 (아이패드·아이폰에서도 열림)
    (r'''    // PC 경로: 맥이 아니면 링크로, 맥에서는 파일 먼저''',
     r'''    if (IN_PLUGIN){ const v = vaultLocOfMacPath(it.loc); if (v) return await dOpenVault(v, it.name); }
    // PC 경로: 맥이 아니면 링크로, 맥에서는 파일 먼저'''),
    (r'''async function pcGrants(){''',
     r'''/* 터미널에서 복사한 경로의 「\ 」 같은 이스케이프를 푼다 */
const unescPath = p => /^(\/|~\/)/.test(String(p)) ? String(p).replace(/\\(.)/g, "$1") : String(p);
function vaultLocOfMacPath(loc){
  const m = unescPath(loc).match(/\/iCloud~md~obsidian\/Documents\/([^\/]+)\/(.+)$/);
  if (!m) return null;
  const vn = HOST && HOST.vaultName;
  return !vn || m[1].normalize("NFC") === String(vn).normalize("NFC") ? m[2].normalize("NFC") : null;
}
async function pcGrants(){'''),
    # 플러그인(맥 옵시디언)은 폴더 허락 없이 맥 파일을 바로 읽는다
    (r'''async function pcFile(path, ask){''',
     r'''async function pcFile(path, ask){
  if (HOST && HOST.readAbs){
    const ap = unescPath(path);
    try{
      const b = await HOST.readAbs(ap);
      return { name: ap.split(/[\\/]/).pop(), size: b.byteLength, type: "", lastModified: 0, arrayBuffer: async () => b, text: async () => new TextDecoder().decode(b) };
    }catch(e){ console.warn(e); }
  }'''),
    # 「경로 열기 명령 복사」: 플러그인을 맥에서 쓰면 터미널 명령
    (r'''mac = !!(H && H.isRoot && H.isRoot()); }catch{}''',
     r'''mac = !!(H && (H.web ? H.isRoot && H.isRoot() : D_MAC)); }catch{}'''),
    # 플러그인이 볼트에 PDF·HTML이 생기거나 지워졌다고 알려 주면 자료 탭 자동 목록을 다시 읽는다
    (r'''window.__worklogRefresh = o => { if (o && o.index) vIndex = null; if (!mutating) refreshIfIdle(); };''',
     r'''window.__worklogRefresh = o => { if (o && o.files){ if (curTab === "pdf") loadPdfList(); return; } if (o && o.index) vIndex = null; if (!mutating) refreshIfIdle(); };'''),
    # 「공지」는 웹앱(Supabase) 기능이라 옵시디언 플러그인에서는 숨긴다
    (r'''b.dataset.tab === "notice" ? false :''', r'''b.dataset.tab === "notice" ? !(HOST && HOST.web) :'''),
    (r'''  if ((curTab === "admin" && !adm) ||''', r'''  if ((curTab === "admin" && !adm) || (curTab === "notice" && !(HOST && HOST.web)) ||'''),
    # 목록 숨기기: 한 열 화면(아이패드·폰)에서 보기 칸이 첫 줄(auto)로 밀려 작아지던 문제 → 화면 높이를 다 쓴다
    (r'''#pdfFrameWrap iframe{width:100%;height:100%;border:0;background:#525659}''',
     r'''#pdfFrameWrap iframe{width:100%;height:100%;border:0;background:#525659}
#pdfView.noside{grid-template-rows:minmax(0,1fr)}
.onecol #pdfView.noside{grid-template-rows:calc(100dvh - var(--pdftop, 120px));height:auto}
@media (max-width:720px){#pdfView.noside{grid-template-rows:calc(100dvh - var(--pdftop, 120px));height:auto}}'''),
    (r'''  document.getElementById("pdfView").classList.toggle("noside", !!st.side);''',
     r'''  document.getElementById("pdfView").classList.toggle("noside", !!st.side);
  { const hd = document.querySelector("header"); document.documentElement.style.setProperty("--pdftop", ((hd ? hd.offsetHeight : 90) + 28) + "px"); }
  if (st.side && (document.documentElement.classList.contains("onecol") || innerWidth <= 720) && curTab === "pdf") setTimeout(() => document.querySelector(".pdfmain").scrollIntoView({ block: "start" }), 30);'''),
    # 플러그인 안에서는 폴더 허락이 없으니 안내 문구를 맞춘다
    (r'''    dPathBox(it, window.showDirectoryPicker ? "폴더를 허락하지 않아 열지 못했습니다.''',
     r'''    if (IN_PLUGIN) return dPathBox(it, HOST.readAbs ? "이 맥에서 파일을 찾지 못했습니다. 경로가 바뀌었는지 확인해 주세요." : "이 파일은 맥에만 있어서 이 기기에서는 열 수 없습니다. 볼트의 「0. 메인/자료」 아래 pdf·html 폴더에 넣으면 모든 기기에서 열립니다.");
    dPathBox(it, window.showDirectoryPicker ? "폴더를 허락하지 않아 열지 못했습니다.'''),
    # 터미널에서 복사한 「\ 」가 든 경로도 명령에서는 풀어서 쓴다 (작은따옴표 안에서는 \ 가 그대로 남아 실패)
    (r'''  const b = e.currentTarget, p = (b.dataset.loc || "").trim(); if (!p) return;''',
     r'''  const b = e.currentTarget, p = unescPath((b.dataset.loc || "").trim()); if (!p) return;'''),
]

# 2026-12-03 볼트 자료 색인 (웹앱): 옵시디언 플러그인이 만드는 「자료 색인.md」(볼트 pdf·html 폴더 목록)를 보여 주고
# 누르면 옵시디언에서 연다 (PDF·HTML은 깃허브·Supabase에 올리지 않음). 아이패드·아이폰 웹앱은 맥 경로 자료를 숨긴다.
PATCHES += [
    (r'''let htmlFiles = [], htmlDirName = "html";''',
     r'''let htmlFiles = [], htmlDirName = "html";
let vaultIdx = [];   // 「자료 색인.md」: [{kind:"pdf"|"html", name, path}]
const WEB_MOBILE = !!(HOST && HOST.web && HOST.isMobile);'''),
    (r'''function dMatch(it){
  if (dTag && !it.tags.includes(dTag)) return false;''',
     r'''function dMatch(it){
  if (WEB_MOBILE && locKind(it.loc) === "pc") return false;   // 아이패드·아이폰: 맥에만 있는 자료는 숨김
  if (dTag && !it.tags.includes(dTag)) return false;'''),
    (r'''  htmlFiles = out;
  renderData();
}''',
     r'''  htmlFiles = out;
  await loadVaultIdx();
  renderData();
}
async function loadVaultIdx(){
  vaultIdx = [];
  if (!(HOST && HOST.web)) return;
  try{
    const f = await findDataFile("자료 색인.md", "data"); if (!f) return;
    const t = await (await (await f.dir.getFileHandle(f.name)).getFile()).text();
    let kind = "";
    for (const raw of t.split(/\r?\n/)){
      const l = raw.trim().normalize("NFC"), hm = l.match(/^##\s+(\S+)/);
      if (hm){ kind = hm[1].toLowerCase(); continue; }
      const m = l.match(/^-\s+(.+?)\s+\|\s+(.+)$/);
      if (m && (kind === "pdf" || kind === "html")) vaultIdx.push({ kind, name: m[1], path: m[2] });
    }
  }catch(e){ console.warn("자료 색인", e); }
}
function vaultIdxOpen(path){
  const v = (HOST && HOST.vaultName) || "IOS";
  const u = `obsidian://open?vault=${encodeURIComponent(v)}&file=${encodeURIComponent(path)}`;
  try{ (window.top || window).location.href = u; }catch{ location.href = u; }
}'''),
    (r'''  box.innerHTML = h || `<div class="empty">${filtering ?''',
     r'''  const shown = new Set([...pdfFiles.map(f => f.name), ...htmlFiles.map(f => f.name)]);
  const vl = vaultIdx.filter(f => !shown.has(f.path.split("/").pop()) && (!q || (f.name + " " + f.path).toLowerCase().includes(q)));
  if (vl.length){
    const closed = !filtering && !!dFold["\u0004"];
    h += `<div class="dcat auto ${closed ? "closed" : ""}" data-dcat="\u0004" style="padding-left:4px"><span class="tri">▾</span><span class="dcn">📚 볼트 자료 (옵시디언에서 열기)</span><span class="cnt">${vl.length}</span></div>`;
    if (!closed) h += vl.map(f => `<div class="ditem" style="padding-left:14px"><button class="dn" data-dvidx="${esc(f.path)}">${f.kind === "pdf" ? "📕" : "🌐"} ${esc(f.name)}<small>${esc(f.path.split("/").slice(-2, -1)[0] || "")}</small></button></div>`).join("");
  }
  box.innerHTML = h || `<div class="empty">${filtering ?'''),
    (r'''  if ((x = g("[data-dhtml]"))){''',
     r'''  if ((x = g("[data-dvidx]"))){ vaultIdxOpen(x.dataset.dvidx); return; }
  if ((x = g("[data-dhtml]"))){'''),
]


# 자료 탭: 꾹 누르기·오른쪽 클릭 메뉴 (메모 탭과 같은 메뉴), 목록에서 빼기 전 목록 사본 백업
PATCHES += [
    (r'''.ctxmenu button{display:block;width:100%;text-align:left;border:none;background:none;padding:9px 12px;border-radius:6px}''',
     r'''.ctxmenu button{display:block;width:100%;text-align:left;border:none;background:none;padding:9px 12px;border-radius:6px}
.ctxmenu button:disabled{opacity:.55;cursor:default}
.ctxmenu .dmcats{max-height:50vh;overflow:auto}
#dList .ditem,#dList .dcat{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'''),
    (r'''function dDelete(it){
  if (!confirm(`「${it.name}」을(를) 목록에서 뺄까요?\n실제 파일이나 링크는 그대로 둡니다.`)) return;''',
     r'''async function dDelete(it){
  if (!confirm(`「${it.name}」을(를) 목록에서 뺄까요?\n실제 파일이나 링크는 그대로 둡니다.\n(오늘자 백업 폴더에 목록 사본이 남습니다)`)) return;
  try{   // 지우기 전 목록 사본 (30일 보관)
    const f = await findDataFile(DATA_LIST_NAME, "data");
    if (f){ files["data:list"] = f; await backupOnce("data:list", await (await (await f.dir.getFileHandle(f.name)).getFile()).text()); }
  }catch(e){ console.warn(e); }'''),
    (r'''document.getElementById("dList").addEventListener("dragend", () => { dDrag = null; document.querySelectorAll(".dcat.drop").forEach(x => x.classList.remove("drop")); });''',
     r'''document.getElementById("dList").addEventListener("dragend", () => { dDrag = null; document.querySelectorAll(".dcat.drop").forEach(x => x.classList.remove("drop")); });
/* 자료 꾹 누르기 / 오른쪽 클릭 메뉴 (메모 탭과 같은 메뉴 틀 #memoMenu 를 같이 씀) */
function dMenuAt(html, x, y){
  const menu = document.getElementById("memoMenu");
  menu.innerHTML = html; menu.hidden = false;
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + "px";
}
function dMoveMenu(it, x, y){
  const cats = [""].concat(allCats());
  dMenuAt(`<div class="cmt">「${esc(it.name)}」 옮길 카테고리</div>
    <button data-act="${act(() => showDataMenu(it, x, y))}">← 뒤로</button>
    <div class="dmcats">${cats.map(c => `<button ${c === it.cat ? "disabled" : ""} data-act="${act(() => { hideMemoMenu(); dMove(it, c); })}">${c === it.cat ? "✓ " : ""}${c ? esc(c.split("/").map((_, k, a) => k === a.length - 1 ? a[k] : "　").join("")) : "미분류"}</button>`).join("")}</div>
    <button data-act="${act(() => { hideMemoMenu(); const nm = normCat((prompt("새 카테고리 이름 (하위는 「업무/양식」처럼 / 로 구분)") || "").replace(/#/g, "")); if (nm) dMove(it, nm); })}">+ 새 카테고리 만들어 옮기기…</button>`, x, y);
}
function showDataMenu(it, x, y){
  const B = (label, fn, cls) => `<button ${cls ? `class="${cls}"` : ""} data-act="${act(() => { hideMemoMenu(); fn(); })}">${label}</button>`;
  let h = `<div class="cmt">${esc(it.name)}</div>` + B("↗ 열기", () => dOpen(it));
  if (it.kind === "pc" || it.kind === "vault" || it.kind === "url") h += B(it.kind === "url" ? "⧉ 주소 복사" : "⧉ 경로 복사", () => dCopy(it.loc, it.kind === "url" ? "주소" : "경로"));
  if (it.kind === "vault" || it.kind === "note") h += B("🗀 들어 있는 폴더 보기", () => dLocate(it));
  h += B("✎ 이름 · 위치 · 태그 편집", () => dOpenDlg(it));
  h += `<button data-act="${act(() => dMoveMenu(it, x, y))}">📂 카테고리 옮기기 ›</button>`;
  h += B("🗑 목록에서 빼기", () => dDelete(it), "danger");
  dMenuAt(h, x, y);
}
function showAutoMenu(key, x, y){   // pdf·html 폴더(자동) · 볼트 자료: 열기와 경로 복사만
  const B = (label, fn) => `<button data-act="${act(() => { hideMemoMenu(); fn(); })}">${label}</button>`;
  const a = { ...key.dataset }, attr = a.dpdf != null ? "data-dpdf" : a.dhtml != null ? "data-dhtml" : "data-dvidx";
  const reopen = () => { const el = [...document.querySelectorAll("#dList [" + attr + "]")].find(x => x.getAttribute(attr) === key.getAttribute(attr)); if (el) el.click(); };
  const path = a.dpdf ? pdfDirName + "/" + a.dpdf : a.dhtml ? htmlDirName + "/" + a.dhtml : a.dvidx;
  dMenuAt(`<div class="cmt">${esc(path.split("/").pop())}</div>` + B("↗ 열기", reopen) + B("⧉ 경로 복사", () => dCopy(path)), x, y);
}
function showCatMenu(cat, x, y){
  const B = (label, fn, cls) => `<button ${cls ? `class="${cls}"` : ""} data-act="${act(() => { hideMemoMenu(); fn(); })}">${label}</button>`;
  dMenuAt(`<div class="cmt">${esc(cat)}</div>` + B("＋ 여기에 자료 추가", () => dOpenDlg(null, cat)) + B("＋ 하위 카테고리 만들기", () => dAddCat(cat)) + B("✎ 이름 바꾸기", () => dRenameCat(cat)) + B("🗑 카테고리 지우기", () => dDeleteCat(cat), "danger"), x, y);
}
function dMenuFor(t, x, y){
  const r = t.closest("[data-di]");
  if (r){ const it = dItems[+r.dataset.di]; if (it){ showDataMenu(it, x, y); return true; } }
  const a = t.closest("[data-dpdf],[data-dhtml],[data-dvidx]");
  if (a){ showAutoMenu(a, x, y); return true; }
  const c = t.closest(".dcat:not(.auto)");
  if (c && c.dataset.dcat){ showCatMenu(c.dataset.dcat, x, y); return true; }
  return false;
}
{
  const list = document.getElementById("dList");
  const touchy = () => matchMedia("(hover: none)").matches;
  let timer = null, startX = 0, startY = 0, longFired = false;
  list.addEventListener("pointerdown", e => {
    longFired = false;
    if (e.pointerType === "mouse") return;
    const t = e.target; if (!t.closest("[data-di],[data-dpdf],[data-dhtml],[data-dvidx],.dcat:not(.auto)")) return;
    startX = e.clientX; startY = e.clientY;
    clearTimeout(timer);
    timer = setTimeout(() => { if (dMenuFor(t, startX, startY)){ longFired = true; if (navigator.vibrate) try{ navigator.vibrate(10); }catch{} } }, 550);
  });
  const cancel = () => clearTimeout(timer);
  list.addEventListener("pointerup", cancel);
  list.addEventListener("pointercancel", cancel);
  list.addEventListener("pointermove", e => { if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) cancel(); });
  list.addEventListener("contextmenu", e => {
    if (!dMenuFor(e.target, e.clientX, e.clientY)) return;
    e.preventDefault(); clearTimeout(timer); longFired = true;
  });
  /* 꾹 눌러 메뉴를 띄운 뒤 손을 뗄 때 생기는 클릭은 열기로 이어지지 않게 */
  list.addEventListener("click", e => { if (longFired){ longFired = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  /* 터치 기기: 끌기 대신 꾹 누르기 메뉴를 쓰므로 목록 항목을 끌 수 없게 */
  new MutationObserver(() => { if (touchy()) list.querySelectorAll('[draggable="true"]').forEach(x => x.setAttribute("draggable", "false")); }).observe(list, { childList: true });
}'''),
]


# 자료 탭: 볼트에서 지운 pdf·html 은 남은 사본이 있어도 숨김(색인 기준), 자동 자료 「목록에서 숨기기」
PATCHES += [
    (r'''let vaultIdx = [];   // 「자료 색인.md」: [{kind:"pdf"|"html", name, path}]''',
     r'''let vaultIdx = [];   // 「자료 색인.md」: [{kind:"pdf"|"html", name, path}]
let vaultIdxBase = "";   // 색인이 있으면 그 폴더 (볼트가 원본: 색인에 없는 pdf·html 폴더 파일은 볼트에서 지워진 것)
/* 숨긴 자동 자료 (pdf·html 폴더 · 볼트 자료) — 앱 설정 「자료 숨김」 줄에 전체 경로 목록 */
const dHidden = () => { try{ const a = JSON.parse(SETTINGS["자료 숨김"] || "[]"); return new Set(Array.isArray(a) ? a : []); }catch{ return new Set(); } };
async function dSetHidden(set){
  const v = JSON.stringify([...set]);
  SETTINGS["자료 숨김"] = v;
  renderData();
  try{ await writeSetting("자료 숨김", v); setStatus("자료 숨김 저장 " + timeNow()); }catch(e){ toast("설정을 저장하지 못했습니다: " + e.message); }
}
/* 볼트에서 지운 파일은 웹앱에 남은 사본이 있어도 보이지 않게 */
function dGoneFromVault(full){
  if (!vaultIdxBase || !(HOST && HOST.web)) return false;
  if (!(full.startsWith(vaultIdxBase + "pdf/") || full.startsWith(vaultIdxBase + "html/"))) return false;
  return !vaultIdx.some(v => v.path === full);
}'''),
    (r'''  const pl = pdfFiles.filter(f => !q || f.path.toLowerCase().includes(q));''',
     r'''  const hid = dHidden(), keep = full => !hid.has(full) && !dGoneFromVault(full);
  const pl = pdfFiles.filter(f => keep(pdfDirName + "/" + f.path) && (!q || f.path.toLowerCase().includes(q)));'''),
    (r'''  const hl = htmlFiles.filter(f => !q || f.path.toLowerCase().includes(q));''',
     r'''  const hl = htmlFiles.filter(f => keep(htmlDirName + "/" + f.path) && (!q || f.path.toLowerCase().includes(q)));'''),
    (r'''  const shown = new Set([...pdfFiles.map(f => f.name), ...htmlFiles.map(f => f.name)]);
  const vl = vaultIdx.filter(f => !shown.has(f.path.split("/").pop()) && (!q || (f.name + " " + f.path).toLowerCase().includes(q)));''',
     r'''  const shown = new Set([...pl.map(f => f.name), ...hl.map(f => f.name)]);
  const vl = vaultIdx.filter(f => !hid.has(f.path) && !shown.has(f.path.split("/").pop()) && (!q || (f.name + " " + f.path).toLowerCase().includes(q)));'''),
    (r'''  vaultIdx = [];''',
     r'''  vaultIdx = []; vaultIdxBase = "";'''),
    (r'''    const f = await findDataFile("자료 색인.md", "data"); if (!f) return;''',
     r'''    const f = await findDataFile("자료 색인.md", "data"); if (!f) return;
    vaultIdxBase = f.path.replace(/[^/]*$/, "").normalize("NFC");'''),
    (r'''  dMenuAt(`<div class="cmt">${esc(path.split("/").pop())}</div>` + B("↗ 열기", reopen) + B("⧉ 경로 복사", () => dCopy(path)), x, y);''',
     r'''  dMenuAt(`<div class="cmt">${esc(path.split("/").pop())}</div>` + B("↗ 열기", reopen) + B("⧉ 경로 복사", () => dCopy(path)) + B("🙈 목록에서 숨기기", () => { const h = dHidden(); h.add(path); dSetHidden(h); }), x, y);
}
function showAutoCatMenu(x, y){
  const h = dHidden();
  const B = (label, fn) => `<button data-act="${act(() => { hideMemoMenu(); fn(); })}">${label}</button>`;
  dMenuAt(`<div class="cmt">자동 목록 · 숨긴 자료 ${h.size}개</div>` + (h.size ? B("👁 숨긴 자료 모두 다시 보이기", () => dSetHidden(new Set())) : "") + B("↻ 다시 읽기", () => loadPdfList()), x, y);'''),
    (r'''  if (c && c.dataset.dcat){ showCatMenu(c.dataset.dcat, x, y); return true; }''',
     r'''  if (c && c.dataset.dcat){ showCatMenu(c.dataset.dcat, x, y); return true; }
  if (t.closest(".dcat.auto")){ showAutoCatMenu(x, y); return true; }'''),
    (r'''    const t = e.target; if (!t.closest("[data-di],[data-dpdf],[data-dhtml],[data-dvidx],.dcat:not(.auto)")) return;''',
     r'''    const t = e.target; if (!t.closest("[data-di],[data-dpdf],[data-dhtml],[data-dvidx],.dcat")) return;'''),
]

def main():
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(ROOT / "src", DIST)
    (DIST / "icons").mkdir(exist_ok=True)
    for n in ["icon-180.png", "icon-192.png", "icon-512.png", "icon-1024.png", "icon.svg"]:
        shutil.copy(ICONS / n, DIST / "icons" / n)
    app = SRC_APP.read_text(encoding="utf-8")
    for old, new in PATCHES:
        n = app.count(old)
        if n != 1:
            sys.exit(f"패치 위치를 찾지 못함({n}): {old[:70]}")
        app = app.replace(old, new)
    (DIST / "app.html").write_text(app, encoding="utf-8")
    ver = time.strftime("%Y%m%d%H%M%S")
    (DIST / "version.js").write_text(f'self.WL_VERSION = "{ver}";\n', encoding="utf-8")
    (DIST / ".nojekyll").write_text("")
    print("built", ver, "from", SRC_APP)

main()
