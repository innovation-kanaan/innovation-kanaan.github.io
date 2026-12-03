// 볼트 자료 색인 시험: 「자료 색인.md」의 pdf·html이 웹앱 자료 탭에 보이고, 누르면 옵시디언 링크로 열림.
// 아이폰 웹앱에서는 맥 경로 자료를 숨긴다.  쓰는 법: (dist 를 8125 에서 열어 두고) node test/vidx.js
const { chromium, devices } = require("playwright");
/* 로그인 화면은 언어부터 고른다: 시험에서는 고른 뒤 「막 고름」 표시를 지워 직원 언어 고르기 화면도 그대로 보게 */
const pickLang = async (p, l = "ko") => { if (await p.isVisible("#loginLangStep")) { await p.click(`#loginLangs button[data-lang="${l}"]`); await p.evaluate(() => localStorage.removeItem("wl-langFresh")); } };
const MockGH = require("./mockgh"), MockSB = require("./mocksb");
const BASE = process.env.BASE || "http://localhost:8125/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fails++; };
const MAIN = "0. 메인/- 0 업무일지.md", SET = "0. 메인/설정/앱 설정.md";
const FILES = {
  [MAIN]: "![[To-Do]]\n", "0. 메인/업무일지 구성품/To-Do.md": "- [ ] a\n", [SET]: "관리 안내: 끝\n처음 안내: 끝\n탭: memo,pdf\n",
  "0. 메인/자료/자료 목록.md": "## 맥\n- 맥 회의록 | /Users/me/Desktop/회의록.html\n\n## 링크\n- 위키 | https://example.com\n",
  "0. 메인/자료/자료 색인.md": "%% 자동 %%\n\n## pdf\n- 조직도 | 0. 메인/자료/pdf/조직도.pdf\n\n## html\n- 주간회의록 | 0. 메인/자료/html/회의/주간회의록.html\n",
};

(async () => {
  const browser = await chromium.launch(), errs = [];
  async function run(label, ctxOpts) {
    const gh = new MockGH(); gh.seed(FILES);
    const sb = new MockSB(); const rootId = sb.addUser("boss@x.com", { status: "active", is_root: true, can_invite: true });
    const ctx = await browser.newContext({ serviceWorkers: "block", locale: "ko-KR", ...ctxOpts });
    await sb.route(ctx);
    await ctx.route("https://api.github.com/**", async route => { const req = route.request(); const r = gh.handle(req.method(), req.url(), req.postData() ? JSON.parse(req.postData()) : null); await route.fulfill({ status: r.status, contentType: "application/json", body: r.body, headers: { "access-control-allow-origin": "*" } }); });
    await ctx.addInitScript(() => { localStorage.setItem("wl-gh", JSON.stringify({ owner: "me", repo: "worklog-data", branch: "main" })); localStorage.setItem("wl-ghtok", '"t"'); });
    const P = await ctx.newPage();
    P.on("pageerror", e => errs.push(e.message)); P.on("dialog", d => d.accept());
    await P.goto(BASE); await P.waitForSelector("#login:not([hidden])");
    sb.nextLogin = rootId; await pickLang(P); await P.click("#loginGoogle");
    await P.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500);
    if (!(await P.isHidden("#tut"))) await P.click("#tutSkip");
    const A = P.frames().find(f => f.url().includes("app.html"));
    await A.evaluate(() => showTab("pdf")); await sleep(2500);
    const txt = await A.textContent("#dList");
    check(/볼트 자료/.test(txt) && /조직도/.test(txt) && /주간회의록/.test(txt), label + "「볼트 자료」에 색인의 pdf·html이 보임");
    check(/위키/.test(txt), label + "웹 링크 자료는 보임");
    const mobile = !!ctxOpts.isMobile;
    check(/맥 회의록/.test(txt) === !mobile, label + (mobile ? "맥 경로 자료는 숨김" : "맥 경로 자료는 보임"));
    await A.evaluate(() => { window.__opened = []; vaultIdxOpen = p => __opened.push(p); });
    await A.click('[data-dvidx="0. 메인/자료/pdf/조직도.pdf"]');
    check((await A.evaluate(() => __opened)).join() === "0. 메인/자료/pdf/조직도.pdf", label + "누르면 그 볼트 경로를 옵시디언으로 엶");
    const u = await A.evaluate(() => { let got = ""; const orig = window.top; try { return `obsidian://open?vault=${encodeURIComponent(HOST.vaultName)}&file=${encodeURIComponent("0. 메인/자료/pdf/조직도.pdf")}`; } catch { return got; } });
    check(/^obsidian:\/\/open\?vault=IOS&file=0\.%20%EB/.test(u), label + "옵시디언 링크 모양: " + u.slice(0, 60));
    check(!Object.keys(gh.headFiles()).some(p => /\.(pdf|html)$/.test(p)), label + "깃허브에는 pdf·html이 없음");
    await ctx.close();
  }
  await run("[맥] ", { viewport: { width: 1300, height: 900 } });
  await run("[아이폰] ", { ...devices["iPhone 13"] });
  check(!errs.length, "스크립트 오류 없음 " + errs.join(" | "));
  await browser.close();
  console.log(fails ? `실패 ${fails}개` : "모두 통과"); process.exit(fails ? 1 : 0);
})();
