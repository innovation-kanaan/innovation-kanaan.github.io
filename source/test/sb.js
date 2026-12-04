// Supabase판 시험: 구글 로그인 → 초대 없음 화면 → 최상위 관리자 → 깃허브에서 복사 → 쓰기·올리기 → 오프라인 대기
//  → 다른 기기 반영 → 같은 줄 충돌 → 초대·승인 → 팀원은 빈 상태, 관리자는 팀원 내용 못 봄
const { chromium } = require("playwright");
/* 로그인 화면은 언어부터 고른다: 시험에서는 고른 뒤 「막 고름」 표시를 지워 직원 언어 고르기 화면도 그대로 보게 */
const pickLang = async (p, l = "ko") => { if (await p.isVisible("#loginLangStep")) { await p.click(`#loginLangs button[data-lang="${l}"]`); await p.evaluate(() => localStorage.removeItem("wl-langFresh")); } };
const fs = require("fs"), path = require("path");
const MockGH = require("./mockgh"), MockSB = require("./mocksb");
const BASE = process.env.BASE || "http://localhost:8125/";
const OUT = process.env.OUT || "/tmp";
function seedFrom(dir) {
  const o = {};
  (function walk(d, pre) {
    for (const n of fs.readdirSync(d)) {
      if (n.startsWith(".")) continue;
      const f = path.join(d, n), st = fs.statSync(f);
      if (st.isDirectory()) walk(f, pre + n + "/");
      else if (/\.md$/i.test(n)) o[(pre + n).normalize("NFC")] = fs.readFileSync(f, "utf8");
    }
  })(dir, "");
  return o;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fails++; };

(async () => {
  const gh = new MockGH(); gh.seed(seedFrom(process.argv[2]));
  const sb = new MockSB();
  const rootId = sb.addUser("boss@x.com", { is_root: true });   // 처음 설치: 2-make-me-root.sql 대상 (초대 없이 들어와도 지워지지 않음)
  const todoPath = Object.keys(gh.headFiles()).find(p => /업무일지 구성품\/To-Do\.md$/.test(p));
  const browser = await chromium.launch();
  const errs = [];
  async function teamTab(P) {
    if (!(await P.isHidden("#tut"))) { await P.click("#tutSkip"); }
    if (!(await P.isHidden("#menu"))) await P.click("#mClose");
    await appFrame(P).click('.tabs button[data-tab="admin"]'); await P.waitForSelector("#team:not([hidden])");
  }
  async function device(viewport = { width: 1400, height: 900 }) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport, locale: "ko-KR" });
    await sb.route(ctx);
    await ctx.route("https://api.github.com/**", async route => { const req = route.request(); const r = gh.handle(req.method(), req.url(), req.postData() ? JSON.parse(req.postData()) : null); await route.fulfill({ status: r.status, contentType: "application/json", body: r.body, headers: { "access-control-allow-origin": "*" } }); });
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    return page;
  }
  const appFrame = pg => pg.frames().find(f => f.url().includes("app.html"));

  // 1) 구글 로그인 → 초대 없이 가입 → 「초대 링크가 필요합니다」
  const A = await device();
  await A.goto(BASE); await A.waitForSelector("#login:not([hidden])");
  sb.nextLogin = rootId;
  await pickLang(A); await A.click("#loginGoogle");
  await A.waitForSelector("#gate:not([hidden])", { timeout: 15000 });
  check(/초대 링크가 필요합니다/.test(await A.textContent("#gateBody")), "초대 없이 들어오면 안내 화면");
  check(!/access_token/.test(A.url()), "주소에서 로그인 토큰을 지움");

  // 2) 2-make-me-root.sql 실행했다고 치고 「다시 확인」→ 빈 업무일지 화면
  Object.assign(sb.users.get(rootId), { status: "active", is_root: true, can_invite: true });
  await A.click("#gateRetry");
  await A.waitForSelector("#empty:not([hidden])", { timeout: 15000 });
  check(true, "최상위 관리자: 빈 업무일지 → 복사 안내");

  // 3) 깃허브에서 복사
  const ghBefore = JSON.stringify(gh.headFiles());
  await A.click("#emptyImport");
  await A.fill("#iOwner", "someone"); await A.fill("#iToken", "github_pat_TEST");
  A.once("dialog", d => d.accept());
  await A.click("#impGo");
  await A.waitForFunction(() => /끝났습니다/.test(document.querySelector("#impMsg").textContent), null, { timeout: 60000 });
  console.log("  ", await A.textContent("#impMsg"));
  const nGH = Object.keys(gh.headFiles()).length, nSB = Object.keys(sb.content(rootId)).length;
  check(nSB === nGH, `깃허브 글 파일이 모두 복사됨 ${nSB}/${nGH}`);
  check(JSON.stringify(gh.headFiles()) === ghBefore, "깃허브 쪽은 바뀌지 않음");
  check(sb.content(rootId)[todoPath] === gh.headFiles()[todoPath], "내용이 같음 (To-Do)");
  await A.click("#impClose");
  await A.waitForSelector("#app:not([hidden])", { timeout: 15000 }); await sleep(3000);
  await A.screenshot({ path: OUT + "/sb-01-loaded.png" });
  check(!!appFrame(A), "앱이 열림");
  // 대표는 관리 안내를 이미 봤다고 치기 (관리 안내는 i18n.js에서 확인)
  await A.evaluate(() => { const w = window.__wl, p = [...w.files.keys()].find(k => /(^|\/)앱 설정\.md$/.test(k) && !w.files.get(k).deleted) || "0. 메인/설정/앱 설정.md"; const r = w.files.get(p); w.vfs.writeText(p, ((r && !r.deleted && r.text) || "").replace(/\n?$/, "\n") + "관리 안내: 끝\n"); });

  // 3-1) 작성 중 자동 임시저장: 창을 연 채로 꺼져도(새로고침) 다시 열면 복원
  await appFrame(A).evaluate(() => openNewPage({})); await sleep(700);
  await appFrame(A).fill("#npTitle", "정전 시험"); await appFrame(A).fill("#npBody", "저장 버튼 누르기 전에 쓰던 글"); await sleep(900);
  const dn = await appFrame(A).evaluate(async () => (await window.__worklogDrafts.all()).length);
  check(dn === 1, "쓰는 동안 0.5초 뒤 PC(IndexedDB)에 임시저장: " + dn);
  await A.reload(); await A.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(3000);
  if (!(await A.isHidden("#tut"))) await A.click("#tutSkip");
  check(/작성하던 내용이 있습니다/.test(await appFrame(A).evaluate(() => (document.getElementById("draftBar") || {}).textContent || "")), "다시 열면 맨 위에 「…작성하던 내용이 있습니다」");
  await appFrame(A).evaluate(() => openNewPage({})); await sleep(1200);
  check(await appFrame(A).inputValue("#npBody") === "저장 버튼 누르기 전에 쓰던 글" && await appFrame(A).inputValue("#npTitle") === "정전 시험", "같은 창을 열면 쓰던 내용이 그대로 채워짐");
  check(/복원했습니다/.test(await appFrame(A).evaluate(() => document.querySelector("#newPgDlg .draftNote").textContent)), "창 안에 「…복원했습니다 [버리기]」");
  await appFrame(A).evaluate(() => document.querySelector('#newPgDlg .draftNote button').click()); await sleep(500);
  check(await appFrame(A).inputValue("#npBody") === "" && (await appFrame(A).evaluate(async () => (await window.__worklogDrafts.all()).length)) === 0, "「버리기」 → 빈 칸으로, 임시저장본 삭제");
  await appFrame(A).fill("#npBody", "닫으면 지워짐"); await sleep(800);
  await appFrame(A).evaluate(() => document.getElementById("newPgDlg").close()); await sleep(1600);
  check((await appFrame(A).evaluate(async () => (await window.__worklogDrafts.all()).length)) === 0 && !(await appFrame(A).evaluate(() => document.getElementById("draftBar"))), "창을 닫으면(저장·취소) 임시저장본 정리");
  // [보기]: 버튼으로 연 창은 다시 열어 줌 (탭도)
  await appFrame(A).evaluate(() => { showTab("memo"); }); await sleep(800);
  await appFrame(A).click("#memoNew"); await sleep(900);
  const memoDlg = await appFrame(A).evaluate(() => [...document.querySelectorAll("dialog")].filter(d => d.open).map(d => d.id).join());
  const mf = await appFrame(A).evaluate(id => [...document.getElementById(id).querySelectorAll("textarea, input:not([type=checkbox]):not([type=hidden])")].filter(e => e.id && e.offsetParent).map(e => e.id), memoDlg);
  await appFrame(A).fill("#" + mf[mf.length - 1], "메모 창에서 쓰던 글"); await sleep(900);
  await A.reload(); await A.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(3000);
  if (!(await A.isHidden("#tut"))) await A.click("#tutSkip");
  await appFrame(A).evaluate(() => showTab("journal")); await sleep(500);
  await appFrame(A).evaluate(() => document.querySelector('#draftBar button[data-k="show"]').click()); await sleep(2500);
  const rs = await appFrame(A).evaluate(id => ({ open: document.getElementById(id).open, tab: (document.querySelector(".tabs button.on") || {}).dataset.tab, bar: !document.getElementById("draftBar") || document.getElementById("draftBar").hidden }), memoDlg);
  check(rs.open && rs.tab === "memo" && rs.bar && await appFrame(A).inputValue("#" + mf[mf.length - 1]) === "메모 창에서 쓰던 글", "[보기] → 메모 탭으로 가서 쓰던 창을 다시 열고 내용을 채움: " + memoDlg + " " + JSON.stringify(rs));
  await appFrame(A).evaluate(id => document.getElementById(id).close(), memoDlg); await sleep(1600);
  check((await appFrame(A).evaluate(async () => (await window.__worklogDrafts.all()).length)) === 0, "다시 연 창을 닫으면 임시저장본 정리");
  await appFrame(A).evaluate(() => showTab("journal")); await sleep(500);

  // 4) 쓰기 → 올리기
  await appFrame(A).evaluate(() => addTodo("Supabase 시험 할 일"));
  await sleep(4500);
  check((sb.content(rootId)[todoPath] || "").includes("Supabase 시험 할 일"), "To-Do 추가가 Supabase에 올라감");
  check(/서버 저장 완료/.test(await A.textContent("#pill")), "표시: " + await A.textContent("#pill"));

  // 5) 오프라인 → 대기 → 새로고침해도 남음 → 연결되면 올라감
  sb.down = true;
  await A.evaluate(() => window.dispatchEvent(new Event("offline")));
  await appFrame(A).evaluate(() => addTodo("오프라인 할 일"));
  await sleep(4000);
  check(/대기 1건/.test(await A.textContent("#pill")), "오프라인 대기 표시: " + await A.textContent("#pill"));
  await A.reload(); await A.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500);
  check(await appFrame(A).evaluate(() => document.body.innerText.includes("오프라인 할 일")), "오프라인 중 새로고침해도 기기에 남아 있음 (로그인 유지)");
  sb.down = false;
  await A.evaluate(() => window.dispatchEvent(new Event("online")));
  await sleep(4000);
  check((sb.content(rootId)[todoPath] || "").includes("오프라인 할 일"), "연결되면 대기 내용이 올라감");

  // 6) 다른 기기(아이폰)에서 같은 계정 → 같은 내용, 거기서 고친 것이 맥에 반영
  const B = await device({ width: 390, height: 844 });
  await B.goto(BASE); await B.waitForSelector("#login:not([hidden])");
  sb.nextLogin = rootId; await pickLang(B); await B.click("#loginGoogle");
  await B.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(3000);
  check(await appFrame(B).evaluate(() => document.body.innerText.includes("오프라인 할 일")), "다른 기기에서 같은 내용이 보임");
  await appFrame(B).evaluate(() => addTodo("아이폰에서 추가"));
  await sleep(4500);
  await A.evaluate(() => window.__wl.sync()); await sleep(2500);
  check(await appFrame(A).evaluate(() => document.body.innerText.includes("아이폰에서 추가")), "아이폰 변경이 맥 화면에 반영됨");

  // 7) 같은 줄 충돌
  sb.down = true;
  await A.evaluate(TP => { const w = window.__wl; const r = w.files.get(TP); w.vfs.writeText(r.path, r.text.replace("아이폰에서 추가", "맥에서 고침")); }, todoPath);
  sb.serverEdit(rootId, todoPath, s => s.replace("아이폰에서 추가", "아이폰에서 고침"));
  sb.down = false;
  await A.evaluate(() => window.__wl.sync()); await sleep(3000);
  check(/충돌 1건/.test(await A.textContent("#pill")), "충돌 표시: " + await A.textContent("#pill"));
  await A.click("#pill"); await A.waitForSelector("#conf:not([hidden])");
  await A.screenshot({ path: OUT + "/sb-02-conflict.png" });
  await A.click("#confAll"); await A.click("#confApply"); await sleep(4000);
  const fin = sb.content(rootId)[todoPath];
  check(fin.includes("맥에서 고침") && !fin.includes("아이폰에서 고침"), "전체 선택 → 맥 내용으로 정리되어 올라감");

  // 8) 지우기 → 휴지통 (다른 기기에서도 사라짐)
  const victim = Object.keys(sb.content(rootId)).find(p => p !== todoPath && /\.md$/.test(p) && !/업무일지/.test(p));
  await A.evaluate(p => window.__wl.vfs.remove(p), victim); await sleep(4000);
  const vf = [...sb.files.values()].find(f => f.owner === rootId && f.path === victim);
  check(vf && vf.deleted_at, "지운 파일은 서버 휴지통으로: " + victim);
  await B.evaluate(() => window.__wl.sync()); await sleep(2000);
  check(await B.evaluate(p => !window.__wl.files.has(p), victim), "다른 기기에서도 사라짐");

  // 9) 초대 → 새 직원 로그인 → 승인 대기 → 관리자가 승인 → 빈 상태로 시작
  await teamTab(A);
  await A.click("#tInvite"); await A.waitForSelector("#tLink:not([hidden])");
  const link = await A.inputValue("#tLinkUrl");
  check(/\?invite=[0-9a-f]+$/.test(link), "초대 링크 만들어짐");
  const staffId = sb.addUser("staff@x.com");
  const S = await device({ width: 390, height: 844 });
  await S.goto(link); await S.waitForSelector("#login:not([hidden])");
  check(await S.isHidden("#inst"), "로그인 전에는 홈 화면 안내 없음 (언어를 고른 뒤에 나옴)");
  check(!(await S.isHidden("#loginLangStep")) && (await S.isHidden("#loginGoogle")) && (await S.isHidden("#loginInvite")), "로그인 화면: 언어 고르기가 먼저 (안내·로그인 버튼은 아직 안 보임)");
  await S.click('#loginLangs button[data-lang="en"]');
  check(!(await S.isHidden("#loginGoogle")) && !(await S.isHidden("#loginInvite")) && (await S.isHidden("#loginOnly")), "언어를 고르면 초대 안내 + 로그인 버튼 (초대 링크라 「소용없습니다」는 안 보임)");
  check(/Sign in with Google/.test(await S.textContent("#loginGoogle")) && /invite link/.test(await S.textContent("#loginInvite")), "고른 언어(영어)로 바로 바뀜");
  await S.screenshot({ path: OUT + "/sb-01b-login-en.png" });
  sb.nextLogin = staffId; await S.click("#loginGoogle");
  await S.waitForSelector("#gate:not([hidden])", { timeout: 15000 });
  const gt = await S.textContent("#gateBody");
  check(/Waiting for approval/.test(gt) && /boss/.test(gt), "직원: (고른 언어로) 승인 대기 화면에 관리자 이름: " + gt.replace(/\s+/g, " ").slice(0, 60));
  check(sb.users.get(staffId).manager_id === rootId, "직원이 초대한 관리자 밑으로 들어감");
  await A.click("#tClose"); await teamTab(A); await sleep(1500);
  check(await A.evaluate(() => document.getElementById("team").classList.contains("page")), "팀 관리는 「관리」 탭 자리에 열림");
  await A.screenshot({ path: OUT + "/sb-10-admin.png" });
  await A.screenshot({ path: OUT + "/sb-03-team.png" });
  await A.evaluate(() => document.querySelector('#tList button[data-a="approve"]').click()); await sleep(1500);
  check(sb.users.get(staffId).status === "active", "관리자가 승인");
  await S.click("#gateRetry");
  await S.waitForSelector("#inst:not([hidden])", { timeout: 15000 });
  check(await S.isHidden("#onb") && sb.users.get(staffId).lang === "en", "승인된 직원: 로그인 화면에서 고른 언어(영어)로 바로 시작 (다시 묻지 않음)");
  const instTxt = await S.textContent("#inst");
  check(/install/i.test(instTxt) && (await S.$$("#instGood li")).length === 3 && (await S.$$("#instWhy li")).length >= 1 && (await S.$$("#instTab li")).length === 2 && !(await S.isHidden("#instTabBox")),
    "언어를 고르면 (고른 언어로) 설치 권유: 좋은 점·불편한 점, PC는 브라우저 탭으로 쓸 때 좋은 점");
  check(/Good things about staying in the browser/.test(instTxt) && !/[가-힣]/.test(instTxt), "설치 안내가 영어로 번역됨");
  await S.screenshot({ path: OUT + "/sb-09-inst.png" });
  await S.click("#instSkip");
  await S.waitForSelector("#tut:not([hidden])", { timeout: 15000 });
  check(/Welcome/.test(await S.textContent("#tutBody")), "튜토리얼이 고른 언어(영어)로 시작");
  await S.screenshot({ path: OUT + "/sb-05-tut.png" });
  for (let i = 0; i < 9; i++) await S.click("#tutNext");
  check(/Last step/.test(await S.textContent("#tutBody")), "튜토리얼 10단계 (팀원은 팀 관리 장 없음)");
  await S.click("#tutNext");
  await S.waitForSelector("#set:not([hidden])");
  const opts = await S.$$eval("#setTabs input", a => a.map(i => i.dataset.tab + ":" + i.checked));
  check(opts.join() === "memo:true,pdf:true", "설정: 직원은 메모·자료만 고를 수 있음 (식수인원관리 없음): " + opts);
  await S.screenshot({ path: OUT + "/sb-06-set.png" });
  await S.uncheck('#setTabs input[data-tab="memo"]');
  await S.click("#setStart"); await sleep(4500);
  check(sb.users.get(staffId).lang === "en", "고른 언어가 프로필에 저장됨");
  check(/^탭: pdf$/m.test(sb.content(staffId)["0. 메인/설정/앱 설정.md"] || ""), "고른 탭이 내 설정 파일에 저장되어 올라감");
  const tabs = await appFrame(S).evaluate(() => [...document.querySelectorAll(".tabs button")].filter(b => !b.hidden).map(b => b.dataset.tab).join());
  check(tabs === "journal,pdf,notice", "앱 탭: 업무일지·자료(+ 늘 보이는 공지)만 보임: " + tabs);
  const siri = await appFrame(S).evaluate(() => document.body.innerText.includes("Siri"));
  check(!siri, "직원 화면에 Siri 칸 없음");
  const cats = await appFrame(S).evaluate(() => CATS.map(c => c.id).join() + "|" + !!document.getElementById("p-bday") + "|" + !!document.getElementById("p-holi"));
  check(cats === "sched|false|false", "직원은 일정 카테고리 「일정」 하나로 시작 (휴일·개인 일정·생일 칸 없음): " + cats);
  await appFrame(S).evaluate(() => openCatDlg()); await sleep(300);
  const catBtns = await appFrame(S).evaluate(() => document.getElementById("catList").innerText);
  check(!/다시 넣기|Add back/.test(catBtns) && !/Birthday|Holiday/.test(catBtns), "카테고리 창에 빼 둔 기본 카테고리 「다시 넣기」 없음");
  await appFrame(S).evaluate(() => document.getElementById("catDlg").close());
  const sc = sb.content(staffId);
  check(Object.keys(sc).length === 7 && /Schedule/.test(sc["0. 메인/- 0 업무일지.md"] || ""), "빈 업무일지 7개 파일(설정·생일 목록 포함)이 만들어져 올라감: " + Object.keys(sc).length);
  check(!Object.keys(sc).some(p => p === todoPath && sc[p]), "관리자 내용은 섞이지 않음");
  const staffTxt = await appFrame(S).evaluate(() => document.body.innerText);
  check(/Schedule/.test(staffTxt) && /Collaboration/.test(staffTxt) && !/Supabase 시험 할 일/.test(staffTxt), "빈 화면에 고른 언어의 칸 이름");
  await S.screenshot({ path: OUT + "/sb-04-staff.png" });
  await S.click("#pill");
  check(await S.isHidden("#mImport") && await S.isHidden("#mTeam"), "직원 메뉴에는 깃허브 복사·팀 관리 없음");
  check(await appFrame(S).evaluate(() => document.querySelector('.tabs button[data-tab="admin"]').hidden), "직원 화면에는 「관리」 탭 없음");
  await S.click("#mClose");
  const teamTxt = await A.textContent("#tList");
  check(/staff/.test(teamTxt) && !/To-Do/.test(teamTxt), "팀 관리에는 이름·상태만 (내용 없음)");

  const rootTabs = await appFrame(A).evaluate(() => [...document.querySelectorAll(".tabs button")].filter(b => !b.hidden).length);
  check(rootTabs === 6, "시스템 관리자 화면 탭: 원래 4개 + 「공지」「관리」");

  // 9-0) 홈 화면 앱(초대 링크 모름)에서는 로그인 뒤 초대 링크를 붙여 넣어 들어감
  if (!(await A.isHidden("#team"))) await A.click("#tClose");
  await teamTab(A);
  await A.click("#tInvite"); await A.waitForSelector("#tLink:not([hidden])"); await sleep(300);
  const link2 = await A.inputValue("#tLinkUrl"); await A.click("#tClose");
  const s2 = sb.addUser("staff2@x.com");
  const S2 = await device({ width: 390, height: 844 });
  // 없는·만료된 초대 링크로 열면: 초대 안내 대신 만료 안내
  await S2.goto("http://localhost:8125/?invite=00112233445566778899aabb"); await S2.waitForSelector("#login:not([hidden])");
  await pickLang(S2); await sleep(1000);
  check(/만료되었거나/.test(await S2.textContent("#loginMsg")) && (await S2.isHidden("#loginInvite")) && !(await S2.isHidden("#loginOnly")) && !(await S2.evaluate(() => localStorage.getItem("wl-invite"))), "없는 초대 링크로 열면 만료 안내 (초대 안내 안 보임)");
  await S2.evaluate(() => localStorage.removeItem("wl-lang"));
  await S2.goto("http://localhost:8125/"); await S2.waitForSelector("#login:not([hidden])");
  check(await S2.isHidden("#inst"), "초대 링크 없이 열면 홈 화면 안내 없음");
  await pickLang(S2);
  check(!(await S2.isHidden("#loginOnly")) && (await S2.isHidden("#loginInvite")) && /초대받은 이용자만/.test(await S2.textContent("#loginOnly")) && !/회사에서 쓰는/.test(await S2.textContent("#login")), "초대 링크 없이: 「초대받은 이용자만 사용 가능합니다」만 보임");
  await S2.screenshot({ path: OUT + "/sb-01c-login-noinvite.png" });
  // 초대 없이 로그인: 계정을 그 자리에서 지우고 로그인 화면으로 돌려보냄
  const stranger = sb.addUser("stranger@x.com");
  sb.nextLogin = stranger; await S2.click("#loginGoogle"); await sleep(2500);
  await S2.waitForSelector("#login:not([hidden])", { timeout: 15000 }); await sleep(500);
  check(!sb.users.has(stranger) && /초대받지 않은 계정/.test(await S2.textContent("#loginMsg")) && (await S2.isHidden("#gate")) && !(await S2.evaluate(() => localStorage.getItem("wl-sess"))), "초대 없이 로그인: 계정이 지워지고 안내와 함께 로그인 화면으로");
  await S2.screenshot({ path: OUT + "/sb-01d-dropped.png" });
  // 로그인 화면에서 초대 링크 붙여 넣기: 없는 링크는 거절, 살아 있는 링크는 초대 안내로
  await S2.click("#loginInvOpen"); await S2.fill("#loginInv", "00112233445566778899aabb"); await S2.click("#loginInvGo"); await sleep(800);
  check(/만료되었거나/.test(await S2.textContent("#loginMsg")) && (await S2.isHidden("#loginInvite")), "없는 초대 코드는 거절");
  await S2.fill("#loginInv", "초대: " + link2); await S2.click("#loginInvGo"); await sleep(800);
  check(!(await S2.isHidden("#loginInvite")) && (await S2.isHidden("#loginOnly")) && (await S2.isHidden("#loginInvBox")), "살아 있는 초대 링크를 붙여 넣으면 초대 안내로 바뀜");
  sb.nextLogin = s2; await S2.click("#loginGoogle"); await S2.waitForSelector("#gate:not([hidden])", { timeout: 15000 }); await sleep(800);
  check(sb.users.get(s2).manager_id === rootId && /승인을 기다리고/.test(await S2.textContent("#gateBody")), "로그인 전에 붙여 넣은 초대 링크로 들어가 승인 대기");
  // 같은 브라우저에 앞 사람(다른 계정)의 기록이 남아 있으면 로그인할 때 지움
  await S2.evaluate(async () => {
    localStorage.setItem("wl-owner", JSON.stringify("someone-else")); localStorage.setItem("wl-dtok", JSON.stringify({ t: "x", exp: 9e15 }));
    localStorage.setItem("worklog-dfold", "[1]");
    await new Promise(r => { const q = indexedDB.open("worklog-app", 1); q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => { const t = q.result.transaction("kv", "readwrite"); t.objectStore("kv").put([{ name: "남의 폴더" }], "pcGrants"); t.oncomplete = () => { q.result.close(); r(); }; }; });
  });
  await S2.reload(); await S2.waitForSelector("#gate:not([hidden])", { timeout: 15000 }); await sleep(500);
  const left2 = await S2.evaluate(async () => ({ ls: Object.keys(localStorage).filter(k => /^wl-dtok$|^worklog-/.test(k)).length, owner: JSON.parse(localStorage.getItem("wl-owner")), dbs: (await indexedDB.databases()).map(d => d.name).filter(n => n === "worklog-app").length }));
  check(left2.ls === 0 && left2.dbs === 0 && left2.owner === s2, "다른 계정이 쓰던 브라우저: 폴더 허락·드라이브 연결·화면 기록을 지움 " + JSON.stringify(left2));

  // 9-1) 옵시디언 연결 코드: 새 로그인을 코드로 보여 주고, 이 브라우저 로그인은 그대로
  const before = await A.evaluate(() => JSON.parse(localStorage.getItem("wl-sess")).refresh_token);
  A.once("dialog", d => d.accept());
  if (!(await A.isHidden("#team"))) await A.click("#tClose");
  sb.nextLogin = rootId; await A.click("#pill"); check(!(await A.isHidden("#mPlug")), "대표 메뉴에 「옵시디언 연결 코드」"); await A.click("#mPlug");
  await A.waitForSelector("#plug:not([hidden])", { timeout: 30000 });
  check((await A.inputValue("#plugCode")) === "r-" + rootId, "연결 코드가 보임");
  check(await A.evaluate(b => JSON.parse(localStorage.getItem("wl-sess")).refresh_token === b, before), "이 브라우저 로그인은 그대로");
  await A.click("#plugClose");
  await S.click("#pill"); check(await S.isHidden("#mPlug"), "직원 메뉴에는 연결 코드 없음"); await S.click("#mClose");

  // 9-1a) 내 이름 바꾸기 (메뉴)
  S.once("dialog", d => d.accept("  Staff  Kim "));
  await S.click("#pill"); await S.click("#mName"); await sleep(1200);
  check(sb.users.get(staffId).name === "Staff Kim", "메뉴 「내 이름 바꾸기」로 자기 이름을 바꿈");
  // 9-1b) 관리 탭 트리: 시스템 관리자는 전체 · 이름 바꾸기 · 겸직 표시 · 삭제 요청 → 시스템 관리자 삭제
  const rootG = sb.gm.find(m => m.user_id === rootId && m.role === "manager").group_id;
  const subG = "g-sub-test"; sb.groups.push({ id: subG, name: "현장 1조", parent_id: rootG });
  sb.gm.push({ group_id: subG, user_id: staffId, role: "manager" });
  const gone = sb.addUser("gone@x.com", { status: "disabled", manager_id: staffId }); sb.gm.push({ group_id: subG, user_id: gone, role: "member" });
  const loner = sb.addUser("loner@x.com", { status: "active" });
  const nobody = sb.addUser("nobody@x.com");   // 초대 링크 없이 로그인만 한 계정
  if (!(await A.isHidden("#team"))) await A.click("#tClose");
  await teamTab(A); await sleep(1200);
  check(await A.evaluate(() => { const b = [...document.querySelectorAll("#admNav button")]; return b.length === 1 && b[0].classList.contains("on") && getComputedStyle(document.getElementById("admNav")).display !== "none" && !document.querySelector("#team [data-admpane=team]").hidden; }), "관리 탭: 「팀 관리」 버튼이 기본으로 눌린 상태");
  let tl = await A.textContent("#tList");
  check(/전체/.test(tl) && /현장 1조/.test(tl) && (await A.$$("#tList .tkids .tkids .tnode")).length >= 1, "시스템 관리자: 「전체」 아래 트리로 팀·아래 팀이 보임");
  check(/어느 팀에도 없는 사람/.test(tl) && /loner/.test(tl), "시스템 관리자: 어느 팀에도 없는 사람도 보임");
  check(/초대 없이 로그인한 사람/.test(tl) && /nobody/.test(tl) && !(await A.$$(`#tList button[data-a="approve"][data-id="${nobody}"]`)).length && (await A.$$(`#tList button[data-a="udel"][data-id="${nobody}"]`)).length === 1, "시스템 관리자: 초대 없이 로그인한 계정은 따로 보이고 승인 없이 「삭제」만");
  await A.screenshot({ path: OUT + "/sb-11b-uninvited.png" });
  A.once("dialog", d => d.accept());
  await A.evaluate(id => document.querySelector(`#tList button[data-a="udel"][data-id="${id}"]`).click(), nobody); await sleep(1500);
  tl = await A.textContent("#tList");
  check(!sb.users.has(nobody) && !/초대 없이 로그인한 사람/.test(tl) && sb.users.has(loner) && sb.users.has(gone), "초대 없이 로그인한 계정만 지워짐 (다른 사람은 그대로)");
  sb.addUser("nobody2@x.com");
  check((await A.$$("#tList .tdual")).length >= 1 && /다른 팀/.test(tl), "겸직인 사람에 ⧉ 겸직 · 다른 팀 표시");
  A.once("dialog", d => d.accept("현장 직원"));
  await A.evaluate(id => document.querySelector(`#tList button[data-a="mren"][data-id="${id}"]`).click(), loner); await sleep(1200);
  check(sb.users.get(loner).name === "현장 직원", "관리자가 팀원 이름을 바꿈");
  await A.evaluate(() => document.querySelector('#tList button[data-a="fold"]').click()); await sleep(800);
  check(!/현장 1조/.test(await A.textContent("#tList")), "▾ 누르면 팀이 접힘");
  await A.evaluate(() => document.querySelector('#tList button[data-a="fold"]').click()); await sleep(800);
  // 팀 관리자(직원을 관리자로): 자기 팀만 보이고, 중지된 사람은 「삭제 요청」만
  sb.users.get(staffId).can_invite = true;
  await S.reload(); await S.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500);
  await teamTab(S); await sleep(1200);
  tl = await S.textContent("#tList");
  const sTeams = await S.$$eval("#tList .trow.tg b", a => a.map(x => x.textContent).join());
  check(!/nobody2|초대 없이 로그인한/.test(tl), "팀 관리자에게는 초대 없이 로그인한 계정이 안 보임");
  check(sTeams === "현장 1조" && !(await S.$$('#tList button[data-a="gtop"]')).length, "팀 관리자: 맡은 팀만 보임 (전체·다른 팀 없음)");
  check((await S.$$('#tList button[data-a="mdel"]')).length === 0 && (await S.$$('#tList button[data-a="dreq"]')).length === 1, "팀 관리자는 삭제 대신 「삭제 요청」");
  S.once("dialog", d => d.accept());
  await S.evaluate(() => document.querySelector('#tList button[data-a="dreq"]').click()); await sleep(1200);
  check(!!sb.users.get(gone).del_req && (await S.$$('#tList button[data-a="dreqx"]')).length === 1, "삭제 요청이 기록됨");
  await S.click("#tClose");
  await A.click("#tClose"); await teamTab(A); await sleep(1200);
  check(/삭제 요청 1건/.test(await A.textContent("#tList")), "시스템 관리자 화면 맨 위에 삭제 요청");
  await A.evaluate(() => document.querySelectorAll("#tList .tacts").forEach((x, i) => { if (i === 2) x.hidden = false; })); await A.screenshot({ path: OUT + "/sb-11-tree.png" });
  const dl = d => d.type() === "prompt" ? d.accept("gone") : d.accept();
  A.on("dialog", dl);
  await A.evaluate(() => document.querySelector('#tList .treq button[data-a="mdel"]').click()); await sleep(1500);
  A.off("dialog", dl);
  check(!sb.users.has(gone) && !/삭제 요청/.test(await A.textContent("#tList")), "시스템 관리자가 이름을 입력해 삭제");
  await A.click("#tClose");

  // 9-1c) 공지 탭: 첫 공지(전체·여러 언어) → 안 읽은 수 → 읽음 · 팀 관리자가 자기 팀에 공지 → 다른 팀은 못 고름
  sb.notices.push({ id: "n-old", author: rootId, title: { "*": "지난 공지" }, body: { "*": "옛날 내용" }, to_all: false, group_ids: [subG], created_at: "2026-11-01T00:00:00Z" });
  sb.notices.push({ id: "00000000-0000-0000-0000-0000000000a1", author: rootId, title: { ko: "정전·강제 종료가 나도 쓰던 내용은 남습니다", en: "Your writing survives power cuts" }, body: { ko: "업무일지는 쓰는 내용을 두 단계로 지킵니다.\n\n1. 먼저 이 기기에 저장", en: "Two steps" }, to_all: true, group_ids: [], created_at: sb.now() });
  await S.reload(); await S.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(3000);
  const badge = () => appFrame(S).evaluate(() => { const s = document.querySelector('.tabs button[data-tab="notice"] .nbadge'); return s && !s.hidden ? s.textContent : ""; });
  check(await badge() === "2", "공지 탭에 안 읽은 공지 수 (2)");
  await appFrame(S).click('.tabs button[data-tab="notice"]'); await S.waitForSelector("#notice:not([hidden])"); await sleep(1500);
  const nl = await S.evaluate(() => document.querySelector("#nList").innerText);
  check(/safe even if the power goes out/.test(nl) && /saved in two places/.test(nl) && /\[System notice\]/.test(nl) && !/boss/.test(nl.split("\n").slice(0, 3).join()) && /All/.test(nl), "첫 공지: 앱에 든 새 문구(영어) · 작성자는 [시스템 공지]");
  check((await S.$$("#nList .ndot")).length === 1, "「새 공지」 표시는 올린 지 7일 안 된 공지에만");
  check(sb.reads.has("00000000-0000-0000-0000-0000000000a1" + staffId) && await badge() === "", "열어 보면 읽음 표시 → 숫자 사라짐");
  check(!(await S.isHidden("#nNew")), "팀 관리자는 「+ 공지 쓰기」");
  await S.click("#nNew"); await sleep(1200);
  check(!(await S.$("#nAll")) && (await S.$$("#nTo .nG")).length === 1 && /현장 1조/.test(await S.textContent("#nTo")), "받는 팀은 내가 맡은 팀만 (전체는 시스템 관리자만)");
  await S.fill("#nTitle", "1조 안전 교육"); await S.fill("#nBody", "내일 9시에 모입니다.");
  await S.reload(); await S.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500);
  await appFrame(S).click('.tabs button[data-tab="notice"]'); await S.waitForSelector("#notice:not([hidden])"); await S.click("#nNew"); await sleep(1200);
  check(await S.inputValue("#nTitle") === "1조 안전 교육", "쓰던 공지는 새로고침해도 남음");
  await S.click("#nSend"); await sleep(800);
  const nm = await S.textContent("#nMsg"); check(/받는 팀을|Choose at least one team/.test(nm), "받는 팀을 안 고르면 안내: " + nm);
  await S.check("#nTo .nG"); await S.click("#nSend"); await sleep(1500);
  const sent = sb.notices.find(n => n.title["*"] === "1조 안전 교육");
  check(!!sent && sent.group_ids.join() === subG && await S.isHidden("#nForm"), "팀 관리자가 자기 팀에 공지를 보냄");
  await S.screenshot({ path: OUT + "/sb-12-notice.png" });
  await S.click("#nClose");
  check(await S.isHidden("#notice"), "닫기 → 업무일지로");
  await appFrame(A).click('.tabs button[data-tab="notice"]'); await A.waitForSelector("#notice:not([hidden])"); await sleep(1500);
  check(/1조 안전 교육/.test(await A.textContent("#nList")) && !!(await A.$("#nAll")) === false, "시스템 관리자는 아래 팀 공지도 봄");
  A.once("dialog", d => d.accept());
  await A.evaluate(() => document.querySelector('#nList button[data-a="ndel"]').click()); await sleep(1200);
  check(!sb.notices.some(n => n.title["*"] === "1조 안전 교육"), "시스템 관리자가 공지 삭제");
  await A.click("#nClose");

  // 9-1d) 자료: 「경로 열기 명령 복사」 — 시스템 관리자는 맥 터미널용, 다른 사람은 윈도우 실행 창용
  const pathCmd = async (P, loc) => appFrame(P).evaluate(async loc => {
    let got = null; navigator.clipboard.writeText = async s => { got = s; };
    showTab("pdf"); await new Promise(r => setTimeout(r, 300));
    await dOpen({ kind: "pc", loc, name: "그룹메일" }); await new Promise(r => setTimeout(r, 300));
    const b = document.getElementById("pdfPathCmd"), shown = !b.hidden; b.click(); await new Promise(r => setTimeout(r, 200));
    return { shown, got, label: b.textContent };
  }, loc);
  let pc = await pathCmd(A, "/Users/me/Documents/it's 메일.xlsx");
  check(pc.shown && pc.got === "open -R '/Users/me/Documents/it'\\''s 메일.xlsx'" && /✓/.test(pc.label), "시스템 관리자: 맥 터미널용 「open -R …」 복사 + ✓ 복사됨: " + pc.got);
  pc = await pathCmd(S, "C:/자료/메일.xlsx");
  check(pc.shown && pc.got === 'explorer /select,"C:\\자료\\메일.xlsx"', "직원: 윈도우 실행 창용 「explorer /select,…」 복사: " + pc.got);
  const vh = await appFrame(A).evaluate(async () => { await dOpen({ kind: "url", loc: "about:blank", name: "x" }).catch(() => { }); return document.getElementById("pdfPathCmd").hidden; });
  check(vh, "PC 파일이 아닌 자료에는 버튼이 안 보임");
  await appFrame(A).evaluate(() => showTab("journal")); await appFrame(S).evaluate(() => showTab("journal"));

  // 9-2) 처음 상태로 되돌리기 (직원, 영어): 확인 → 「reset」 입력 → 언어 고르기부터
  const nBefore = Object.keys(sb.content(staffId)).length, hBefore = sb.hist.filter(h => h.owner === staffId && h.deleted).length;
  const dlg = d => d.type() === "prompt" ? d.accept("reset") : d.accept();
  S.on("dialog", dlg);
  await S.click("#pill"); check(/Reset to the start/.test(await S.textContent("#mReset")), "메뉴에 「처음 상태로 되돌리기」(번역됨)");
  await S.click("#mReset");
  await S.waitForSelector("#onb:not([hidden])", { timeout: 20000 });
  S.off("dialog", dlg);
  check(nBefore > 0 && Object.keys(sb.content(staffId)).length === 0, "서버의 내 파일이 모두 지운 표시로: " + nBefore + " → 0");
  check(sb.hist.filter(h => h.owner === staffId && h.deleted).length - hBefore === nBefore, "지운 파일은 모두 「지운 내용 살리기」에 남음");
  check(Object.keys(sb.content(rootId)).length > 5, "다른 사람(대표) 파일은 그대로");
  await S.click('#onbLangs button[data-lang="ko"]');
  await S.waitForSelector("#inst:not([hidden])", { timeout: 15000 });
  await S.click("#instDone"); await S.waitForSelector("#instAfter:not([hidden])");
  check(/아이콘으로 열어/.test(await S.textContent("#instAfter")), "「추가했어요」 → 아이콘으로 열라는 안내");
  await sleep(3000);
  check(/^처음 안내: 아직$/m.test(sb.content(staffId)["0. 메인/설정/앱 설정.md"] || ""), "사용법을 아직 안 봤다는 표시가 올라감 (홈 화면 앱에서 이어서 보여 줌)");
  const S3 = await device({ width: 390, height: 844 });
  await S3.goto("http://localhost:8125/"); await S3.waitForSelector("#login:not([hidden])");
  sb.nextLogin = staffId; await pickLang(S3); await S3.click("#loginGoogle");
  await S3.waitForSelector("#tut:not([hidden])", { timeout: 20000 });
  check(true, "다른 창(홈 화면 앱)에서 로그인하면 사용법부터");
  await S.click("#instGo"); await S.waitForSelector("#tut:not([hidden])", { timeout: 15000 });
  await sleep(3000);
  check(/일정 목록/.test(sb.content(staffId)["0. 메인/- 0 업무일지.md"] || ""), "다시 고른 언어(한국어)로 빈 업무일지가 새로 만들어짐");

  // 10) 로그인 시간이 지나면 자동으로 갱신
  await A.evaluate(() => { const s = JSON.parse(localStorage.getItem("wl-sess")); s.expires_at = 0; localStorage.setItem("wl-sess", JSON.stringify(s)); });
  await A.reload(); await A.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2000);
  await appFrame(A).evaluate(() => addTodo("갱신 뒤 할 일")); await sleep(4500);
  check((sb.content(rootId)[todoPath] || "").includes("갱신 뒤 할 일") && sb.calls.includes("POST /auth/v1/token"), "만료된 로그인은 자동 갱신 후 저장");

  console.log("오류", errs.filter(e => !/favicon/.test(e)).slice(0, 10));
  console.log(fails ? `실패 ${fails}개` : "모두 통과");
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
