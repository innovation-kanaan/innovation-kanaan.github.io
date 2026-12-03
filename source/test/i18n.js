/* 번역 시험: 5개 언어마다 직원 흐름(로그인 → 승인 대기 → 언어 → 튜토리얼 → 설정 → 앱)을 돌며
   화면(숨은 창 포함)과 confirm/alert/prompt 에 한글이 남는지 본다. 사용자가 쓴 글은 한글 그대로여야 한다.
   실행: (ik-app 폴더를 8125번으로 띄운 뒤) node i18n.js */
const { chromium } = require("playwright");
/* 로그인 화면은 언어부터 고른다: 시험에서는 고른 뒤 「막 고름」 표시를 지워 직원 언어 고르기 화면도 그대로 보게 */
const pickLang = async (p, l = "ko") => { if (await p.isVisible("#loginLangStep")) { await p.click(`#loginLangs button[data-lang="${l}"]`); await p.evaluate(() => localStorage.removeItem("wl-langFresh")); } };
const MockSB = require("./mocksb.js");
const I = require("../src/i18n.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fails++; };

/* 1) 사전: 모든 문구가 5개 언어 다 있고, 번역 안에 한글이 없어야 (실제 파일·폴더 이름은 예외) */
const NAMES = /0\. 메인|0-0\. 업무일지\/- 0 업무일지\.md|\.업무일지-백업|내일 = |한국어/g;
const H = /[가-힣]/;
let dictBad = [];
for (const [k, v] of Object.entries(I._D)) {
  if (!Array.isArray(v) || v.length !== 5) { dictBad.push(k); continue; }
  v.forEach((x, i) => { if (!x || H.test(x.replace(NAMES, ""))) dictBad.push(I.LANGS[i] + ": " + k); });
}
for (const [re, arr] of I._P) if (Array.isArray(arr)) arr.forEach((x, i) => { if (H.test(x.replace(NAMES, ""))) dictBad.push(I.LANGS[i] + ": " + re); });
for (const [k, v] of Object.entries(I._PFX)) v.forEach((x, i) => { if (!x || H.test(x)) dictBad.push(I.LANGS[i] + ": " + k); });
check(!dictBad.length, "사전: 모든 문구 5개 언어, 번역에 한글 없음 " + dictBad.slice(0, 5).join(" / "));

/* 화면에서 한글 모으기 (사용자 글 .body·식수 탭·언어 고르기 안내는 뺌) */
const grab = () => {
  const out = [], H = /[가-힣]/;
  const skip = el => el.closest("script,style,#mealView,#mealDlg,.body,.utext,#onbLangs,#onb .note,.tev,.dn,.memoitem,.pname a,.dcn,textarea,.wtab .nm,.wcrumb,.wmd,h1.wt,.wprops>span:nth-child(even),.wkv b,.wkv code,.wsec[title],.ol[data-oln],.ol[data-oopen],.wfold .nm,#wsPal .t");
  const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode, t = n.nodeValue.trim(); if (t && H.test(t) && n.parentElement && !skip(n.parentElement)) out.push(t); }
  for (const el of document.querySelectorAll("[title],[placeholder],[aria-label]")) {
    if (skip(el)) continue;
    for (const a of ["title", "placeholder", "aria-label"]) { const v = el.getAttribute(a); if (v && H.test(v)) out.push("@" + a + " " + v); }
  }
  if (H.test(document.title)) out.push("<title> " + document.title);
  return out;
};
const USER = /영업 1팀 A조|영업 1팀|본부|회의 내용|둘째 줄|예전 줄|보고서 쓰기|김 과장님께 확인|본사 회의|이 과장|주간 보고|보고/g; // 시험에서 사용자가 쓴 글
const clean = arr => [...new Set(arr)].filter(t => H.test(t.slice(t.indexOf(": ") + 2).replace(NAMES, "").replace(USER, "")));

(async () => {
  const b = await chromium.launch();
  for (const L of I.LANGS) {
    const sb = new MockSB();
    const lead = sb.addUser("lead@x.com", { status: "active" });
    const id = sb.addUser("s-" + L + "@x.com", { status: "pending", manager_id: lead, can_invite: true });
    const m1 = sb.addUser("m-" + L + "@x.com", { status: "pending", manager_id: id }); // 이 직원 아래 → 팀 관리 보임
    const a1 = sb.addUser("a-" + L + "@x.com", { status: "active", manager_id: id });
    const b1 = sb.addUser("b-" + L + "@x.com", { status: "active", manager_id: id });
    // 소그룹: 본부(lead) → 영업 1팀(이 직원이 관리자) → A조. a는 두 그룹(겸직)
    sb.groups.push({ id: "g0" + L, name: "본부", parent_id: null }, { id: "g1" + L, name: "영업 1팀", parent_id: "g0" + L }, { id: "g2" + L, name: "영업 1팀 A조", parent_id: "g1" + L });
    sb.gm.push({ group_id: "g0" + L, user_id: lead, role: "manager" }, { group_id: "g1" + L, user_id: id, role: "manager" }, { group_id: "g1" + L, user_id: m1, role: "member" },
      { group_id: "g1" + L, user_id: a1, role: "member" }, { group_id: "g2" + L, user_id: a1, role: "member" }, { group_id: "g2" + L, user_id: b1, role: "manager" });
    sb.keep(id, "메모/회의.md", "회의 내용\n둘째 줄", true); sb.keep(id, "0. 메인/- 0 업무일지.md", "예전 줄", false);
    const left = new Set(), dlg = [];
    for (const vp of [{ width: 1400, height: 900 }, { width: 390, height: 844 }]) {
      const ctx = await b.newContext({ serviceWorkers: "block", viewport: vp, locale: L === "zh" ? "zh-CN" : L });
      await sb.route(ctx);
      const p = await ctx.newPage();
      p.on("dialog", d => { dlg.push(d.message()); d.dismiss().catch(() => { }); });
      const host = async () => (await p.evaluate(grab)).forEach(x => left.add("바깥: " + x));
      await p.goto("http://localhost:8125/"); await p.waitForSelector("#login:not([hidden])");
      await host();
      sb.nextLogin = id; await pickLang(p, L); await p.click("#loginGoogle");
      if (vp.width > 1000) {
        await p.waitForSelector("#gate:not([hidden])"); await host();
        sb.users.get(id).status = "active";
        await p.click("#gateRetry");
        await p.waitForSelector("#onb:not([hidden])"); await host();
        await p.click(`#onbLangs button[data-lang="${L}"]`);
        await p.waitForSelector("#inst:not([hidden])"); await host();
        await p.click("#instSkip");
        await p.waitForSelector("#tut:not([hidden])");
        let n = 0;
        while (n++ < 20) { await host(); if (!(await p.isHidden("#set"))) break; await p.click("#tutNext"); await sleep(100); }
        check(n === 11, `${L}: 튜토리얼 10장`);
        await p.waitForSelector("#set:not([hidden])"); await host();
        await p.click("#setStart");
        await p.waitForSelector("#tut:not([hidden])"); n = 0;
        while (n++ < 20) { await host(); if (await p.isHidden("#tut")) break; await p.click("#tutNext"); await sleep(100); }
        check(n === 6, `${L}: 관리자는 이어서 관리 안내 5장`);
      }
      await p.waitForSelector("#app:not([hidden])"); await sleep(2500);
      let f = p.frames().find(f => f.url().includes("app.html"));
      if (vp.width > 1000) {
        // 사용자 글은 한글 그대로 남아야 한다
        await p.evaluate(() => { const v = window.__wl.vfs; v.writeText("0. 메인/업무일지 구성품/To-Do.md", "- 보고서 쓰기\n\t- 김 과장님께 확인\n"); v.writeText("0. 메인/업무일지 구성품/일정 목록.md", "- 2026-12-01 본사 회의\n"); });
        await f.evaluate(() => document.getElementById("btnReload") && document.getElementById("btnReload").click()); await sleep(2000);
        f = p.frames().find(f => f.url().includes("app.html"));
        const txt = await f.evaluate(() => document.body.innerText);
        check(txt.includes("보고서 쓰기") && txt.includes("본사 회의"), `${L}: 사용자가 쓴 글은 그대로`);
        // 할 일 하나를 완료로 → 완료 목록(오늘)·알림 문구도 본다
        await f.evaluate(() => { const c = document.querySelector(".item .check"); if (c) c.click(); }); await sleep(1500);
        const done = await f.evaluate(() => document.body.innerText);
        check(done.includes("보고서 쓰기"), `${L}: 완료로 옮긴 글도 그대로`);
      }
      const app = async tag => (await f.evaluate(grab)).forEach(x => left.add(tag + ": " + x));
      for (const tab of ["journal", "memo", "pdf"]) { await f.evaluate(t => showTab(t), tab); await sleep(1200); await app("앱 " + tab); }
      await f.evaluate(() => showTab("journal")); await sleep(500);
      if (vp.width > 1000) {
        // 창 열기: 레이아웃 · 일정 카테고리 · 새 페이지 · 일정 편집 · 메모 폴더
        await f.evaluate(() => document.getElementById("btnLayout").click()); await sleep(500); await app("레이아웃 창");
        await f.evaluate(() => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); openCatDlg(); }); await sleep(500); await app("카테고리 창");
        await f.evaluate(() => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); openNewPage({}); }); await sleep(800); await app("새 페이지 창");
        await f.evaluate(() => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); const b = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === ({ en: "+ Add", zh: "+ 添加", ja: "+ 追加", vi: "+ Thêm", id: "+ Tambah" })[document.documentElement.dataset.l || "en"] || /^\+ /.test(b.textContent.trim())); if (b) b.click(); }); await sleep(600); await app("일정 추가 창");
        await f.evaluate(() => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); const e = [...document.querySelectorAll(".acts button")][1]; if (e) e.click(); }); await sleep(600); await app("편집 창");
        await f.evaluate(() => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); showTab("memo"); const b = document.getElementById("memoDirBtn"); if (b) b.click(); }); await sleep(800); await app("메모 폴더 창");
        await f.evaluate(() => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); showTab("pdf"); const b = document.getElementById("dAddBtn"); if (b) b.click(); }); await sleep(800); await app("자료 추가 창");
        check(await f.evaluate(() => [...document.querySelectorAll("#dLocList option")].every(o => !o.value.endsWith("/") && !/업무일지 구성품|설정\/|달력\/|- 0 업무일지/.test(o.value))), `${L}: 자료 추가 「위치」 목록에 앱 내부 파일 없음`);
        await f.evaluate(() => { document.querySelectorAll("dialog[open]").forEach(d => d.close()); showTab("journal"); const c = document.querySelector(".item .acts button.danger"); if (c) c.click(); }); await sleep(500);
        // 협업 「+ 사람 추가」 (확인 창에 이름 넣기)
        p.removeAllListeners("dialog"); p.once("dialog", d => { dlg.push(d.message()); d.accept("이 과장"); });
        await f.evaluate(() => { const b = document.querySelector("#p-collab .ph button"); b.click(); }); await sleep(1500);
        p.on("dialog", d => { dlg.push(d.message()); d.dismiss().catch(() => { }); });
        check(/이 과장/.test(await f.evaluate(() => document.getElementById("p-collab").innerText)), `${L}: 협업에 사람 추가됨`);
        await app("협업 사람 추가 뒤");
        // 자료: 허락한 폴더 검색 (가짜 폴더)
        await f.evaluate(() => {
          const file = (n, t) => ({ kind: "file", name: n, getFile: async () => new File([t], n) });
          const sub = { kind: "directory", name: "보고", entries: async function* () { yield ["주간 보고.xlsx", file("주간 보고.xlsx", "x")]; yield ["주간 보고.pdf", file("주간 보고.pdf", "%PDF")]; }, getFileHandle: async n => file(n, "x") };
          const root = { kind: "directory", name: "Docs", queryPermission: async () => "granted", requestPermission: async () => "granted", entries: async function* () { yield ["보고", sub]; }, getDirectoryHandle: async () => sub };
          window.pcGrants = async () => [{ name: "Docs", h: root, base: "C:\\Users\\kim\\Docs" }];
          showTab("pdf"); const s = document.getElementById("pdfSearch"); s.value = "주간"; s.dispatchEvent(new Event("input"));
        }); await sleep(1200);
        await f.evaluate(() => { const s = document.getElementById("pdfSearch"); s.dispatchEvent(new Event("input")); }); await sleep(800);
        const fs = await f.evaluate(() => document.querySelectorAll("#dList [data-dfs]").length);
        check(fs === 2, `${L}: 허락한 폴더에서 파일 2개 찾음 (${fs})`);
        await f.evaluate(() => [...document.querySelectorAll("#dList [data-dfs]")].find(b => /xlsx/.test(b.textContent)).click()); await sleep(600);
        const code = await f.evaluate(() => (document.querySelector("#pdfFrameWrap code") || {}).textContent || "");
        check(code === "C:\\Users\\kim\\Docs\\보고\\주간 보고.xlsx", `${L}: 엑셀은 윈도우 전체 경로 표시 (${code})`);
        await app("자료 폴더 검색");
        await f.evaluate(() => { const s = document.getElementById("pdfSearch"); s.value = ""; s.dispatchEvent(new Event("input")); showTab("journal"); });
        // 바깥 메뉴 · 팀 관리 · 기기 이름 · 로그아웃 확인
        await p.click("#pill"); await sleep(300); await host(); await p.click("#mClose");
        check(!(await f.evaluate(() => document.querySelector('.tabs button[data-tab="admin"]').hidden)), `${L}: 초대 권한이 있으면 「관리」 탭 보임`);
        await f.click('.tabs button[data-tab="admin"]'); await p.waitForSelector("#team:not([hidden])"); await sleep(1200); await host(); await app("관리 탭");
        check((await p.$$("#tList .tnode")).length === 2, `${L}: 팀 관리에 내가 맡은 그룹 2개 (영업 1팀, 그 아래 A조)`);
        for (const a of ["mmove", "gadd", "gmove"]) { await p.evaluate(a => { const b = document.querySelector(`#tList button[data-a="${a}"]`); if (b) b.click(); }, a); await sleep(300); await host(); }
        check((await p.$$('#tList button[data-a="gmove"]')).length === 1, `${L}: 윗그룹을 맡은 곳(A조)만 「그룹 옮기기」`);
        await p.click("#tClose"); await p.click("#pill"); await p.click("#mHist"); await p.waitForSelector("#hist:not([hidden])"); await sleep(800); await host();
        check((await p.$$("#hList .hunk")).length === 2, `${L}: 지운 내용 살리기에 파일 2개`);
        await p.click("#hList button[data-h]"); await sleep(600); await host();
        check(/회의 내용|예전 줄/.test(await p.textContent("#hList pre")), `${L}: 그때 내용이 보임`);
        await p.click("#hClose");
        await p.click("#pill"); await p.click("#mSettings"); await sleep(300); await host();
        await p.evaluate(() => document.querySelectorAll(".layer").forEach(l => { if (l.id !== "app") l.hidden = true; }));
        await p.click("#pill"); await p.click("#mLogout"); await sleep(500);
      }
      await ctx.close();
    }
    const rest = clean([...left]);
    check(!rest.length, `${L}: 화면에 남은 한글 없음` + (rest.length ? "\n   " + rest.slice(0, 40).join("\n   ") : ""));
    const dl = dlg.filter(m => H.test(m.replace(NAMES, "").replace(USER, "")));
    check(dlg.length > 0 && !dl.length, `${L}: 확인 창 ${dlg.length}개 번역됨` + (dl.length ? "\n   " + dl.join("\n   ") : ""));
  }
  await b.close();
  console.log(fails ? `실패 ${fails}개` : "모두 통과");
  process.exit(fails ? 1 : 0);
})();
