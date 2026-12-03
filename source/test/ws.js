// 메모·자료 탭 옵시디언식 화면 시험 (workspace.js)
// 쓰는 법: (dist 를 8125 에서 열어 두고) node test/ws.js   · 사진은 OUT 폴더(기본 /tmp)에
const { chromium, devices } = require("playwright");
/* 로그인 화면은 언어부터 고른다: 시험에서는 고른 뒤 「막 고름」 표시를 지워 직원 언어 고르기 화면도 그대로 보게 */
const pickLang = async (p, l = "ko") => { if (await p.isVisible("#loginLangStep")) { await p.click(`#loginLangs button[data-lang="${l}"]`); await p.evaluate(() => localStorage.removeItem("wl-langFresh")); } };
const MockGH = require("./mockgh"), MockSB = require("./mocksb");
const BASE = process.env.BASE || "http://localhost:8125/";
const OUT = process.env.OUT || "/tmp";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fails++; };
const MAIN = "0. 메인/- 0 업무일지.md", SET = "0. 메인/설정/앱 설정.md", M = "0. 메인/메모/";
const FILES = {
  [MAIN]: "![[To-Do]]\n", "0. 메인/업무일지 구성품/To-Do.md": "- [ ] a\n", [SET]: "관리 안내: 끝\n처음 안내: 끝\n탭: memo,pdf\n",
  [M + "서버 관리.md"]: "---\n즐겨찾기: true\n---\n\n## 접속\n- 조직: 예시\n- 프로젝트: worklog\n\n## 할 일\n- [x] 초대 링크 점검\n- [ ] 백업 주기 정하기 #관리\n\n[[주간 회의]] 참고\n\n---",
  [M + "회의/주간 회의.md"]: "## 안건\n- 생산 일정\n\t- 세부 1\n1. 첫째\n2. 둘째\n> 인용\n\n| 항목 | 값 |\n|---|---|\n| 가 | 1 |\n\n[[서버 관리]] #회의\n",
  [M + "회의/본사 줌.md"]: "자동화 후보 3가지 #회의 #AI\n",
  [M + "아이디어.md"]: "엑셀 작업 정리\n",
  "0. 메인/자료/자료 목록.md": "## 업무\n- 맥 엑셀 | /Users/me/Desktop/인사.xlsx #양식\n- 위키 | https://example.com #링크\n\n## 업무/양식\n- 업무일지 기준 | 0. 메인/- 0 업무일지.md #기준\n",
  "0. 메인/자료/자료 색인.md": "%% 자동 %%\n\n## pdf\n- 조직도 | 0. 메인/자료/pdf/조직도.pdf\n",
};

(async () => {
  const browser = await chromium.launch(), errs = [];
  async function start(label, ctxOpts) {
    const gh = new MockGH(); gh.seed(FILES);
    const sb = new MockSB(); const rootId = sb.addUser("boss@x.com", { status: "active", is_root: true, can_invite: true });
    const ctx = await browser.newContext({ serviceWorkers: "block", locale: "ko-KR", ...ctxOpts });
    await sb.route(ctx);
    await ctx.route("https://api.github.com/**", async route => { const req = route.request(); const r = gh.handle(req.method(), req.url(), req.postData() ? JSON.parse(req.postData()) : null); await route.fulfill({ status: r.status, contentType: "application/json", body: r.body, headers: { "access-control-allow-origin": "*" } }); });
    await ctx.addInitScript(() => { localStorage.setItem("wl-gh", JSON.stringify({ owner: "me", repo: "worklog-data", branch: "main" })); localStorage.setItem("wl-ghtok", '"t"'); });
    const P = await ctx.newPage();
    P.on("pageerror", e => errs.push(label + e.message)); P.on("dialog", d => d.accept());
    await P.goto(BASE); await P.waitForSelector("#login:not([hidden])");
    sb.nextLogin = rootId; await pickLang(P); await P.click("#loginGoogle");
    await P.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500);
    if (!(await P.isHidden("#tut"))) await P.click("#tutSkip");
    const A = P.frames().find(f => f.url().includes("app.html"));
    return { gh, ctx, P, A };
  }
  const headText = (gh, p) => gh.headFiles()[p] || "";

  /* ---- 맥 ---- */
  {
    const L = "[맥] ", { gh, ctx, P, A } = await start(L, { viewport: { width: 1400, height: 900 } });
    await A.evaluate(() => showTab("memo")); await sleep(2500);
    const tree = await A.textContent("#memoList");
    check(/즐겨찾기/.test(tree) && /회의/.test(tree) && /주간 회의/.test(tree) && /#관리/.test(tree), L + "나무: 즐겨찾기 · 폴더 · 태그");
    check(await A.isVisible(".wside") && await A.isVisible("#mwTabs") && await A.isVisible("#mwRight"), L + "왼쪽 · 탭 · 오른쪽 칸이 보임");
    await A.click('.memoitem[data-mp="0. 메인/메모/서버 관리.md"]'); await sleep(1200);
    check(!(await A.evaluate(() => document.getElementById("pageDlg").open)), L + "메모가 창 없이 가운데에 열림");
    const doc = await A.textContent("#mwDoc");
    check(/서버 관리/.test(doc) && /접속/.test(doc) && /백업 주기/.test(doc) && !/즐겨찾기: true/.test(doc), L + "본문이 통째로 보이고 속성 줄은 숨김");
    check(await A.$$eval("#mwDoc input[data-task]", x => x.length) === 2, L + "체크 상자 2개");
    check(/접속/.test(await A.textContent("#mwRight")) && /주간 회의/.test(await A.textContent("#mwRight")), L + "오른쪽: 개요 · 가리키는 메모");
    await A.click('.memoitem[data-mp="0. 메인/메모/회의/주간 회의.md"]'); await sleep(1000);
    check(await A.$$eval("#mwTabs [data-mtab]", x => x.length) === 2, L + "탭 2개");
    check(await A.$$eval("#mwDoc table td", x => x.length) === 2 && await A.$$eval("#mwDoc blockquote", x => x.length) === 1, L + "표 · 인용 표시");
    await P.screenshot({ path: OUT + "/ws-memo-mac.png" });
    // 체크 상자 누르면 파일의 그 줄만 바뀜
    await A.click('#mwTabs [data-mtab="0. 메인/메모/서버 관리.md"]'); await sleep(1000);
    await A.click("#mwDoc input[data-task]:not(:checked)"); await sleep(3500);
    check(/- \[x\] 백업 주기 정하기 #관리/.test(headText(gh, M + "서버 관리.md")), L + "체크 상자 → 파일에 [x]");
    // 편집 · 자동 저장
    await A.click("#mwMode"); await sleep(800);
    check(await A.isVisible("#mwText"), L + "✎ 로 편집");
    await A.evaluate(() => { const t = document.getElementById("mwText"); t.value = t.value + "\n- 새 줄 추가"; t.dispatchEvent(new Event("input")); });
    await sleep(4500);
    const sv = headText(gh, M + "서버 관리.md");
    check(/참고\n\n- 새 줄 추가\n---$/.test(sv) && /^---\n즐겨찾기: true\n---/.test(sv), L + "자동 저장: 맨 위 속성 · 맨 끝 --- 그대로, 본문만 바뀜");
    check(/저장됨/.test(await A.textContent("#mwSaved")), L + "「저장됨」 표시");
    await A.click("#mwMode"); await sleep(800);
    check(/새 줄 추가/.test(await A.textContent("#mwDoc")), L + "📖 로 읽기 화면에 새 줄");
    // 링크 누르면 메모 탭에서 열림
    await A.click('#mwDoc a.wl'); await sleep(1500);
    check(await A.evaluate(() => WLWorkspace.state.MW.cur) === M + "회의/주간 회의.md" && !(await A.evaluate(() => document.getElementById("pageDlg").open)), L + "[[링크]] → 그 메모를 탭으로");
    // 거르기
    await A.fill("#memoSearch", "자동화"); await sleep(400);
    check(await A.$$eval("#memoList .memoitem", x => x.length) === 1, L + "거르기: 내용으로 1개");
    await A.fill("#memoSearch", ""); await A.dispatchEvent("#memoSearch", "input"); await sleep(300);
    // 빠른 찾기
    await A.evaluate(() => WLWorkspace.openPal()); await sleep(800);
    await A.fill("#wsPalIn", "엑셀"); await sleep(300);
    const pr = await A.textContent("#wsPalRes");
    check(/아이디어/.test(pr) && /맥 엑셀/.test(pr), L + "빠른 찾기: 메모와 자료가 함께: " + pr.slice(0, 60));
    await A.fill("#wsPalIn", "엑셀 정리"); await sleep(300);
    await A.press("#wsPalIn", "Enter"); await sleep(1200);
    check(await A.evaluate(() => WLWorkspace.state.MW.cur) === M + "아이디어.md", L + "Enter 로 열기");
    // 접기
    await A.click('[data-mfold="회의"]'); await sleep(300);
    check(!(await A.$('.memoitem[data-mp="0. 메인/메모/회의/본사 줌.md"]')), L + "폴더 접기");
    // 자료 탭
    await A.evaluate(() => showTab("pdf")); await sleep(2500);
    const dl = await A.textContent("#dList");
    check(/맥 엑셀/.test(dl) && /볼트 자료/.test(dl) && /업무일지 기준/.test(dl), L + "자료 나무");
    check(await A.isVisible("#dwInfo") && await A.isVisible("#dwTabs"), L + "자료: 탭 줄 · 정보 칸");
    check(!(await A.isVisible(".ditem .hx")), L + "줄마다 있던 편집·복사 단추는 숨김");
    await A.click('#dList [data-dopen]:has-text("맥 엑셀")'); await sleep(1500);
    const inf = await A.textContent("#dwInfo");
    check(/인사\.xlsx/.test(inf) && /경로 복사/.test(inf) && /편집/.test(inf), L + "정보 칸: 위치 · 동작 — " + inf.slice(0, 80));
    check(/Finder/.test(inf), L + "맥 경로 → Finder 명령 복사");
    check(await A.$$eval("#dwTabs [data-dtab]", x => x.length) === 1, L + "연 자료가 탭으로");
    await A.click('#dwInfo [data-iact="edit"]'); await sleep(500);
    check(await A.evaluate(() => document.getElementById("dItemDlg").open), L + "정보 칸 「편집」 → 편집 창");
    await A.evaluate(() => document.getElementById("dItemDlg").close());
    await P.screenshot({ path: OUT + "/ws-data-mac.png" });
    await A.click("#sideToggle"); await sleep(400);
    check(!(await A.isVisible(".pdfside")), L + "◧ 로 목록 숨김");
    await A.click("#sideToggle"); await sleep(400);
    check(/## 업무\n- 맥 엑셀 \| \/Users\/me\/Desktop\/인사\.xlsx #양식/.test(headText(gh, "0. 메인/자료/자료 목록.md")), L + "자료 목록 파일 형식 그대로");
    await ctx.close();
  }
  /* ---- 아이폰 ---- */
  {
    const L = "[아이폰] ", { ctx, P, A } = await start(L, { ...devices["iPhone 13"] });
    await A.evaluate(() => showTab("memo")); await sleep(2500);
    check(await A.evaluate(() => document.getElementById("memoView").classList.contains("drawer")), L + "처음엔 목록 서랍이 열림");
    await P.screenshot({ path: OUT + "/ws-memo-iphone-list.png" });
    await A.click('.memoitem[data-mp="0. 메인/메모/서버 관리.md"]'); await sleep(1200);
    check(!(await A.evaluate(() => document.getElementById("memoView").classList.contains("drawer"))), L + "메모를 고르면 서랍이 닫힘");
    const box = await A.evaluate(() => { const r = document.getElementById("mwDoc").getBoundingClientRect(); return [r.left, r.width, innerWidth]; });
    check(box[0] < 2 && box[1] > box[2] - 4, L + "메모가 화면 폭 전체: " + box.join(","));
    await P.screenshot({ path: OUT + "/ws-memo-iphone.png" });
    await A.evaluate(() => showTab("pdf")); await sleep(2500);
    const dl = await A.textContent("#dList");
    check(!/맥 엑셀/.test(dl) && /볼트 자료/.test(dl), L + "자료: 맥 경로 숨김, 볼트 자료 보임");
    check(await A.evaluate(() => document.getElementById("pdfView").classList.contains("drawer")), L + "자료 처음엔 서랍 열림");
    await A.click("#dwClose"); await sleep(400);
    const fr = await A.evaluate(() => { const r = document.getElementById("pdfFrameWrap").getBoundingClientRect(); return [Math.round(r.height), innerHeight, Math.round(r.top)]; });
    check(fr[0] + fr[2] >= fr[1] - 4, L + "서랍 닫으면 보기 칸이 아래 끝까지: " + fr.join(","));
    await P.screenshot({ path: OUT + "/ws-data-iphone.png" });
    await ctx.close();
  }
  /* ---- 아이패드 (세로) ---- */
  {
    const L = "[아이패드] ", { ctx, P, A } = await start(L, { ...devices["iPad Mini"] });
    await A.evaluate(() => showTab("memo")); await sleep(2500);
    await A.click('.memoitem[data-mp="0. 메인/메모/서버 관리.md"]'); await sleep(1200);
    check(await A.isVisible(".wside"), L + "목록이 옆에 고정");
    await P.screenshot({ path: OUT + "/ws-memo-ipad.png" });
    await A.evaluate(() => showTab("pdf")); await sleep(2500);
    check(!(await A.isVisible("#dwInfo")) && await A.isVisible("#dwInfoBtn"), L + "정보 칸은 ⓘ 로 (세로 화면)");
    await A.click("#dwInfoBtn"); await sleep(400);
    check(await A.isVisible("#dwInfo"), L + "ⓘ 누르면 정보 칸이 덮어 나옴");
    await P.screenshot({ path: OUT + "/ws-data-ipad.png" });
    await ctx.close();
  }
  check(!errs.length, "스크립트 오류 없음 " + errs.join(" | "));
  await browser.close();
  console.log(fails ? `실패 ${fails}개` : "모두 통과"); process.exit(fails ? 1 : 0);
})();
