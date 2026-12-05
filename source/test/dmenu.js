// 자료 탭 꾹 누르기 · 오른쪽 클릭 메뉴 시험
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
  "0. 메인/자료/자료 색인.md": "%% 자동 %%\n\n## pdf\n- 조직도 | 0. 메인/자료/pdf/조직도.pdf\n- 회의록 | 0. 메인/자료/pdf/회의록.pdf\n",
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
  const LIST = "0. 메인/자료/자료 목록.md";
  const waitFor = async (fn, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(300); } return false; };
  {
    const L = "[맥] ", { gh, ctx, P, A } = await start(L, { viewport: { width: 1400, height: 900 } });
    await A.evaluate(() => showTab("pdf")); await sleep(2500);
    await A.click('#dList [data-dopen]:has-text("위키")', { button: "right" }); await sleep(300);
    check(await A.isVisible("#memoMenu"), L + "자료 오른쪽 클릭 → 메뉴");
    const txt = await A.textContent("#memoMenu");
    check(/열기/.test(txt) && /카테고리 옮기기/.test(txt) && /목록에서 빼기/.test(txt) && /주소 복사/.test(txt), L + "메뉴 항목: " + txt.replace(/\s+/g, " "));
    await P.screenshot({ path: OUT + "/dmenu-mac.png" });
    await A.click('#memoMenu button:has-text("카테고리 옮기기")'); await sleep(300);
    await A.click('#memoMenu .dmcats button:has-text("양식")'); 
    check(await waitFor(() => /## 업무\/양식\n- 업무일지 기준[^\n]*\n- 위키/.test(headText(gh, LIST))), L + "카테고리 옮기기 → 깃허브 목록 반영");
    await sleep(1500);
    await A.click('#dList [data-dopen]:has-text("맥 엑셀")', { button: "right" }); await sleep(300);
    await A.click('#memoMenu button:has-text("목록에서 빼기")');
    check(await waitFor(() => !/맥 엑셀/.test(headText(gh, LIST))), L + "목록에서 빼기 → 반영");
    const bk = await A.evaluate(async () => { try { const d = await (await rootHandle.getDirectoryHandle(BACKUP_DIR)).getDirectoryHandle(ymd(new Date())); for await (const [n, h] of d.entries()) if (/자료 목록/.test(n)) return await (await h.getFile()).text(); } catch (e) { return "ERR " + e.message; } return ""; });
    check(/맥 엑셀/.test(bk), L + "지우기 전 목록 사본이 백업 폴더에 남음");
    await sleep(1000);
    await A.click('#dList .dcat[data-dcat="업무"] .dcn', { button: "right" }); await sleep(300);
    check(/하위 카테고리/.test(await A.textContent("#memoMenu")), L + "카테고리 오른쪽 클릭 → 카테고리 메뉴");
    await P.keyboard.press("Escape");
    await A.click('#dList [data-dopen]:has-text("업무일지 기준")'); await sleep(800);
    check(await A.evaluate(() => (dCur || "").startsWith("i:")), L + "오른쪽 클릭 뒤 왼쪽 클릭은 그대로 열기");
    await ctx.close();
  }
  {
    const L = "[아이폰] ", { gh, ctx, P, A } = await start(L, { ...devices["iPhone 13"] });
    await A.evaluate(() => showTab("pdf")); await sleep(2500);
    const dr = await A.evaluate(() => [...document.querySelectorAll("#dList [data-di]")].map(x => x.getAttribute("draggable")).join());
    check(!/true/.test(dr), L + "터치 기기에선 끌기 꺼짐 " + dr);
    const b = await A.locator('#dList [data-dopen]:has-text("위키")').boundingBox();
    const cdp = await ctx.newCDPSession(P);
    const pt = [{ x: b.x + 30, y: b.y + b.height / 2 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt });
    await sleep(800);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(400);
    check(await A.isVisible("#memoMenu"), L + "꾹 누르기 → 메뉴");
    check(await A.evaluate(() => !(dCur || "").includes("example")), L + "꾹 누른 뒤 손 떼도 열리지 않음");
    await P.screenshot({ path: OUT + "/dmenu-iphone.png" });
    await A.click('#memoMenu button:has-text("목록에서 빼기")');
    check(await waitFor(() => !/위키/.test(headText(gh, LIST))), L + "목록에서 빼기 → 반영");
    await ctx.close();
  }
  {
    const L = "[볼트 자료] ", { gh, ctx, P, A } = await start(L, { viewport: { width: 1400, height: 900 } });
    /* 이 기기(브라우저)에 남은 pdf 사본: 볼트에서는 지워져 색인에 없음 */
    await A.evaluate(async () => { let d = rootHandle; for (const n of ["0. 메인", "자료", "pdf"]) d = await d.getDirectoryHandle(n, { create: true }); for (const n of ["옛 조직도.pdf", "조직도.pdf"]) { const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write("%PDF-1.4"); await w.close(); } });
    await A.evaluate(() => showTab("pdf")); await sleep(3000);
    let dl = await A.textContent("#dList");
    check(await A.evaluate(() => pdfFiles.some(f => f.name === "옛 조직도.pdf")), L + "남은 사본은 앱에 있음 (시험 전제)");
    check(!/옛 조직도/.test(dl), L + "볼트에서 지운 파일(색인에 없음)은 안 보임");
    check(/조직도/.test(dl) && /회의록/.test(dl), L + "색인에 있는 파일은 보임");
    await A.click('#dList [data-dvidx]:has-text("회의록")', { button: "right" }); await sleep(300);
    check(/목록에서 숨기기/.test(await A.textContent("#memoMenu")), L + "볼트 자료 오른쪽 클릭 → 숨기기 메뉴");
    await A.click('#memoMenu button:has-text("목록에서 숨기기")'); await sleep(500);
    check(!/회의록/.test(await A.textContent("#dList")), L + "숨기면 목록에서 빠짐");
    check(await waitFor(() => /자료 숨김: \["0\. 메인\/자료\/pdf\/회의록\.pdf"\]/.test(headText(gh, SET))), L + "숨김은 앱 설정에 저장");
    await A.click('#dList .dcat.auto .dcn >> nth=0', { button: "right" }); await sleep(300);
    await A.click('#memoMenu button:has-text("다시 보이기")'); await sleep(500);
    check(/회의록/.test(await A.textContent("#dList")), L + "숨긴 자료 다시 보이기");
    await ctx.close();
  }
  check(!errs.length, "스크립트 오류 없음 " + errs.join(" | "));
  await browser.close();
  console.log(fails ? `실패 ${fails}개` : "모두 통과"); process.exit(fails ? 1 : 0);
})();
