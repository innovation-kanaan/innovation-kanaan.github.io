// 화면·저장소 분리 시험: 시스템 관리자 본인은 깃허브, 직원은 Supabase (서로 섞이지 않음)
//  쓰는 법: (dist 를 8125 에서 열어 두고) node test/gh-mine.js
const { chromium } = require("playwright");
/* 로그인 화면은 언어부터 고른다: 시험에서는 고른 뒤 「막 고름」 표시를 지워 직원 언어 고르기 화면도 그대로 보게 */
const pickLang = async (p, l = "ko") => { if (await p.isVisible("#loginLangStep")) { await p.click(`#loginLangs button[data-lang="${l}"]`); await p.evaluate(() => localStorage.removeItem("wl-langFresh")); } };
const MockGH = require("./mockgh"), MockSB = require("./mocksb");
const BASE = process.env.BASE || "http://localhost:8125/";
const OUT = process.env.OUT || "/tmp";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fails++; };
const MAIN = "0. 메인/- 0 업무일지.md", TODO = "0. 메인/업무일지 구성품/To-Do.md", SET = "0. 메인/설정/앱 설정.md";

(async () => {
  const gh = new MockGH();
  gh.seed({ [MAIN]: "![[To-Do]]\n", [TODO]: "- [ ] 깃허브 할 일\n", [SET]: "관리 안내: 끝\n처음 안내: 끝\n", "0. 메인/자료/html/회의.html": "<p>볼트에만</p>" });
  const sb = new MockSB();
  const rootId = sb.addUser("boss@x.com", { status: "active", is_root: true, can_invite: true });
  for (const [p, c] of [[MAIN, "![[To-Do]]\n"], [TODO, "- [ ] 수파베이스 할 일\n"], [SET, "관리 안내: 끝\n처음 안내: 끝\n"]]) sb.serverEdit(rootId, p, () => c);
  const sbBefore = JSON.stringify(sb.content(rootId));
  const browser = await chromium.launch();
  const errs = [];
  async function device(init) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1300, height: 900 }, locale: "ko-KR" });
    await sb.route(ctx);
    await ctx.route("https://api.github.com/**", async route => { const req = route.request(); const r = gh.handle(req.method(), req.url(), req.postData() ? JSON.parse(req.postData()) : null); await route.fulfill({ status: r.status, contentType: "application/json", body: r.body, headers: { "access-control-allow-origin": "*" } }); });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    page.on("dialog", d => d.accept());
    return page;
  }
  const appFrame = pg => pg.frames().find(f => f.url().includes("app.html"));
  const ready = async P => { await P.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500); if (!(await P.isHidden("#tut"))) await P.click("#tutSkip"); };
  const W = (P, f, a) => P.evaluate(f, a);

  // 1) 시스템 관리자: 처음엔 지금처럼 Supabase
  const A = await device(() => localStorage.setItem("wl-ghSetup", "true"));
  await A.goto(BASE); await A.waitForSelector("#login:not([hidden])");
  sb.nextLogin = rootId; await pickLang(A); await A.click("#loginGoogle"); await ready(A);
  check(await W(A, () => __wl.store().id) === "supabase", "연결 전: 시스템 관리자도 Supabase 그대로");
  check(/수파베이스 할 일/.test(await W(A, p => __wl.vfs.readText(p), TODO)), "Supabase 내용이 보임");

  // 2) 깃허브 저장소 연결 → 이 기기는 깃허브로
  await A.click("#pill"); await A.waitForSelector("#mGh");
  check(true, "메뉴에 「깃허브 저장소 연결」 (시스템 관리자만)");
  await A.click("#mGh"); await A.fill("#ghOwner", "me"); await A.fill("#ghTok", "github_pat_TEST");
  await Promise.all([A.waitForNavigation(), A.click("#ghGo")]);
  await ready(A);
  check(await W(A, () => __wl.store().id) === "github" && await W(A, () => __wl.screen()) === "journal-mine", "연결 후: 깃허브 저장소 · 본인 화면");
  const todo = await W(A, p => __wl.vfs.readText(p), TODO);
  check(/깃허브 할 일/.test(todo) && !/수파베이스/.test(todo), "깃허브 내용만 보임 (Supabase 사본과 안 섞임)");
  check(await W(A, () => __wl.files.has("0. 메인/자료/html/회의.html")), "깃허브에 이미 있는 HTML은 받아서 보여 줌 (맥 웹앱에서 「볼트에서 찾지 못했습니다」 방지)");
  check(/깃허브 저장 완료/.test(await A.textContent("#pill")), "표시: " + await A.textContent("#pill"));
  const ls = await W(A, () => localStorage.getItem("wl-ghtok"));
  check(ls === '"github_pat_TEST"' && !sb.calls.some(c => /ghtok|github_pat/.test(c)), "토큰은 이 기기에만 (Supabase로 안 보냄)");

  // 3) 쓰기 → 깃허브에 커밋, Supabase는 그대로
  await appFrame(A).evaluate(() => addTodo("깃허브로 가는 할 일")); await sleep(4500);
  check(/깃허브로 가는 할 일/.test(gh.headFiles()[TODO]), "고친 내용이 깃허브에 올라감");
  check(JSON.stringify(sb.content(rootId)) === sbBefore, "Supabase의 내 사본은 바뀌지 않음");
  await W(A, () => __wl.vfs.writeText("0. 메인/자료/html/새.html", "<p>x</p>")); await sleep(4000);
  check(!gh.headFiles()["0. 메인/자료/html/새.html"], "앱에서 만든 HTML도 깃허브에 안 올림");

  // 4) 다른 기기(깃허브)에서 고친 것 받기 · 같은 파일 동시 수정은 합치기
  gh.remoteEdit(TODO, t => t + "- [ ] 맥 옵시디언에서 쓴 할 일\n");
  await appFrame(A).evaluate(() => addTodo("이 기기에서 동시에 쓴 할 일"));
  await sleep(500); await W(A, () => __wl.sync()); await sleep(4000);
  const both = gh.headFiles()[TODO];
  check(/맥 옵시디언에서 쓴 할 일/.test(both) && /이 기기에서 동시에 쓴 할 일/.test(both), "동시에 고친 두 줄이 모두 깃허브에 남음");
  check(/맥 옵시디언에서 쓴 할 일/.test(await W(A, p => __wl.vfs.readText(p), TODO)), "다른 기기 내용이 이 기기에 반영");
  await A.screenshot({ path: OUT + "/gh-mine.png" });

  // 5) 직원: 같은 사이트, 그대로 Supabase · 깃허브 메뉴 없음
  const g1 = "11111111-1111-1111-1111-111111111111";
  sb.groups.push({ id: g1, name: "영업 1팀", parent_id: null });
  const staffId = sb.addUser("staff@x.com", { status: "active", manager_id: rootId, lang: "ko" });
  sb.gm.push({ group_id: g1, user_id: staffId, role: "member" });
  for (const [p, c] of [[MAIN, "![[To-Do]]\n"], [TODO, "- [ ] 직원 할 일\n"], [SET, "처음 안내: 끝\n"]]) sb.serverEdit(staffId, p, () => c);
  const B = await device(() => localStorage.setItem("wl-ghSetup", "true"));
  await B.goto(BASE); await B.waitForSelector("#login:not([hidden])");
  sb.nextLogin = staffId; await pickLang(B); await B.click("#loginGoogle"); await ready(B);
  check(await W(B, () => __wl.store().id) === "supabase" && await W(B, () => __wl.screen()) === "journal", "직원: Supabase · 업무일지 화면");
  check(await W(B, () => __wl.store().idbName) === "worklog-sb", "직원 기기 사본 이름은 예전 그대로 (worklog-sb)");
  await B.click("#pill"); await sleep(400);
  check(!(await B.$("#mGh")) && !(await B.$("#ghc")), "직원 메뉴에는 깃허브 연결이 없음");
  await B.click("#mClose");
  await appFrame(B).evaluate(() => addTodo("직원이 쓴 할 일")); await sleep(4500);
  check(/직원이 쓴 할 일/.test(sb.content(staffId)[TODO]) && !/직원이 쓴/.test(gh.headFiles()[TODO]), "직원 글은 Supabase로만");

  // 6) 관리 탭: 그룹마다 「보여질 화면」 (시스템 관리자만)
  await appFrame(A).click('.tabs button[data-tab="admin"]'); await A.waitForSelector("#team:not([hidden])"); await sleep(1500);
  await A.click(`#tList button[data-a="more"][data-k="${g1}"]`);
  check(!!(await A.$(`#tList button[data-a="gscr"][data-g="${g1}"]`)), "그룹 할 일에 「보여질 화면」");
  await A.click(`#tList button[data-a="gscr"][data-g="${g1}"]`);
  const opts = await A.$$eval(`#tList .mv[data-for="${g1}"] option`, os => os.map(o => o.value));
  check(opts.join() === "journal,journal-db", "고를 수 있는 화면: " + opts.join() + " (본인 전용 화면은 안 나옴)");
  await A.click(`#tList .mv[data-for="${g1}"] button[data-a="gscrGo"]`); await sleep(1200);
  check((sb.grp(g1).screen || "") === "journal", "그룹 화면이 저장됨");
  sb.grp(g1).screen = "no-such-screen";
  await B.reload(); await ready(B);
  check(await W(B, () => __wl.screen()) === "journal", "모르는 화면이면 기본 업무일지로");
  sb.screens = false;
  await appFrame(A).evaluate(() => showTab("journal")); await sleep(500);
  await appFrame(A).click('.tabs button[data-tab="admin"]'); await sleep(1500);
  check(!(await A.$('#tList button[data-a="gscr"]')), "화면 기능 SQL 전에는 버튼을 숨김");

  // 7) 연결 끊기 → 이 기기의 Supabase 사본으로 돌아감
  await appFrame(A).evaluate(() => showTab("journal")); await sleep(500);
  await A.click("#pill"); await A.click("#mGh"); await sleep(300);
  await Promise.all([A.waitForNavigation(), A.click("#ghOff")]);
  await ready(A);
  check(await W(A, () => __wl.store().id) === "supabase" && /수파베이스 할 일/.test(await W(A, p => __wl.vfs.readText(p), TODO)), "연결 끊으면 Supabase 사본 그대로");

  console.log("오류", JSON.stringify(errs));
  check(!errs.length, "스크립트 오류 없음");
  await browser.close();
  console.log(fails ? `실패 ${fails}개` : "모두 통과"); process.exit(fails ? 1 : 0);
})();
