// 직원 글을 표(wl_ 표)로: 옮기기 → 보이는 글 그대로 → 쓰기·두 기기·충돌·지운 것 살리기·파일로 두기
//  쓰는 법: (dist 를 8125 에서 열어 두고) node test/db.js
const { chromium } = require("playwright");
/* 로그인 화면은 언어부터 고른다: 시험에서는 고른 뒤 「막 고름」 표시를 지워 직원 언어 고르기 화면도 그대로 보게 */
const pickLang = async (p, l = "ko") => { if (await p.isVisible("#loginLangStep")) { await p.click(`#loginLangs button[data-lang="${l}"]`); await p.evaluate(() => localStorage.removeItem("wl-langFresh")); } };
const MockSB = require("./mocksb");
const BASE = process.env.BASE || "http://localhost:8125/";
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fails++; };
const D = "0. 메인/업무일지 구성품/";
const MAIN = "0. 메인/- 0 업무일지.md", SET = "0. 메인/설정/앱 설정.md", TODO = D + "To-Do.md", SCHED = D + "일정 목록.md", DONE = D + "완료 목록.md", COLLAB = D + "협업.md";
const NOTE = "0. 메인/메모/회의.md", BDAY = "0. 메인/달력/생일 목록.md", MYCAT = "0. 메인/달력/출장.md", LINKS = "0. 메인/자료/자료 목록.md";

(async () => {
  const sb = new MockSB();
  const rootId = sb.addUser("boss@x.com", { status: "active", is_root: true, can_invite: true });
  const g1 = "11111111-1111-1111-1111-111111111111", g2 = "22222222-2222-2222-2222-222222222222";
  sb.groups.push({ id: g1, name: "시험 팀", parent_id: null, screen: "journal" }, { id: g2, name: "다른 팀", parent_id: null, screen: "journal" });
  const S = sb.addUser("s@x.com", { status: "active", manager_id: rootId, lang: "ko" });
  const T = sb.addUser("t@x.com", { status: "active", manager_id: rootId, lang: "id" });
  sb.gm.push({ group_id: g1, user_id: S, role: "member" }, { group_id: g1, user_id: T, role: "member" });
  const seed = {
    [MAIN]: "![[일정 목록|일정 목록]]\n\n---\n\n![[To-Do|To-Do]]\n\n---\n\n![[협업|협업]]\n\n---\n\n![[완료 목록|완료 목록]]\n",
    [SET]: '탭: memo,pdf\n일정 카테고리: [{"id":"sched"},{"id":"birth"},{"id":"cat_x","name":"출장","type":"date","color":"#a78bfa","cal":true,"list":true}]\n처음 안내: 끝\n관리 안내: 끝\n',
    [TODO]: "할 일 하나\n\t아래 줄\n둘째 할 일\n",
    [SCHED]: "2026-12-10(목) 오후 2시 회의\n2026-12-14(월) 주간 회의 🔁매주\n",
    [DONE]: "\n## 2026-12-03 (목)\n한 일\n\n",
    [COLLAB]: "\n## 김 과장\n답할 일\n",
    [NOTE]: "# 회의\n메모 본문 ![[사진.jpg]]\n",
    [BDAY]: "01-05 김 과장 (1990)\n12-30 박 대리\n",
    [MYCAT]: "2026-12-21(월) 자카르타 출장\n",
    [LINKS]: "\n%% 자료 탭 목록 · 설명 %%\n\n## 회사\n- 규정 | https://x.com/a.pdf #규정\n",
  };
  for (const [p, c] of Object.entries(seed)) sb.serverEdit(S, p, () => c);
  for (const [p, c] of Object.entries({ ...seed, [TODO]: "---\nnoteID: x\n---\nTugas satu\n" })) sb.serverEdit(T, p, () => c);
  const filesBefore = JSON.stringify(sb.content(S));

  const browser = await chromium.launch();
  const errs = [];
  async function device() {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1300, height: 900 }, locale: "ko-KR" });
    await sb.route(ctx);
    const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    page.on("dialog", d => d.accept(d.type() === "prompt" ? "" : undefined));
    return page;
  }
  const appFrame = pg => pg.frames().find(f => f.url().includes("app.html"));
  const ready = async P => { await P.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500); if (!(await P.isHidden("#tut"))) await P.click("#tutSkip"); };
  const W = (P, f, a) => P.evaluate(f, a);
  const read = (P, p) => W(P, p => __wl.vfs.readText(p).catch(() => null), p);
  const texts = async P => { const o = {}; for (const p of Object.keys(seed)) o[p] = await read(P, p); return o; };
  const strip = t => t == null ? t : t.split("\n").filter(l => l.trim() && l.trim() !== "---").join("\n");
  const rows = (t, uid) => [...((sb.wl[t] || new Map()).values())].filter(r => r.owner === uid && !r.deleted_at);
  const syncNow = async P => { await W(P, () => __wl.sync()); await sleep(300); await W(P, () => __wl.sync()); await sleep(300); };
  const login = async (P, uid) => { await P.goto(BASE); await P.waitForSelector("#login:not([hidden])"); sb.nextLogin = uid; await pickLang(P); await P.click("#loginGoogle"); await ready(P); };

  // 1) 지금 화면(업무일지)에서 본 글
  const A = await device();
  await login(A, S);
  check(await W(A, () => __wl.store().id) === "supabase", "처음: 지금처럼 Supabase 파일");
  const before = await texts(A);
  check(before[TODO] === seed[TODO] && before[NOTE] === seed[NOTE], "앱에 원래 글이 보임");

  // 2) 그룹 화면을 「업무일지 (DB)」로 → 다시 열면 옮기기
  sb.grp(g1).screen = "journal-db";
  await A.reload(); await ready(A); await sleep(1500);
  check(await W(A, () => __wl.store().id) === "db" && await W(A, () => __wl.screen()) === "journal-db", "새 화면: 표 저장소");
  check(await W(A, () => __wl.store().idbName) === "worklog-db", "이 기기 사본은 따로 (worklog-db)");
  check(await W(A, () => __wl.store().mode()) === "tables", "옮기기 끝 (표 모드)");
  const after = await texts(A);
  for (const p of Object.keys(seed)) check(p === LINKS ? strip(after[p]) === strip(before[p]) : after[p] === before[p], "옮긴 뒤에도 글이 똑같음" + (p === LINKS ? " (빈 줄만 정리)" : "") + ": " + p.split("/").pop());
  const st = rows("wl_settings", S)[0];
  check(st && st.data.migrate.status === "done" && st.data.migrate.mismatches === 0 && st.data.migrate.moved === 10 && st.data.v === 2, "옮기기 상태: 끝, 판 2, 다른 곳 0, 옮긴 글 10개 (" + JSON.stringify(st && st.data.migrate) + ")");
  check(st.data.app && st.data.app[0][0] === "탭" && st.data.app[0][1] === "memo,pdf" && st.data.main === seed[MAIN], "앱 설정은 키·값, 기준 노트는 글 그대로 (설정 줄에)");
  const cats = rows("wl_categories", S);
  check(cats.length === 2 && cats.find(c => c.name === "생일 목록").key === "birth" && cats.find(c => c.name === "생일 목록").yearly && !cats.find(c => c.name === "출장").yearly, "달력 카테고리: 생일(매년)·출장(날짜 지정)");
  const bi = rows("wl_category_items", S).filter(i => i.category_id === cats.find(c => c.name === "생일 목록").id);
  check(bi.length === 2 && bi.some(i => i.month === 1 && i.day === 5 && i.year === 1990 && i.text === "김 과장"), "생일: 월·일·태어난 해·이름 칸");
  const lk = rows("wl_links", S).sort((a, b) => a.sort - b.sort);
  check(lk.length === 3 && lk[0].kind === "comment" && lk[1].kind === "head" && lk[2].title === "규정" && lk[2].tags.join() === "규정", "자료 목록: 설명·제목·자료(태그) 줄");
  check(rows("wl_tasks", S).length === 2 && rows("wl_tasks", S)[0].body === "\t아래 줄", "To-Do 2줄 (들여쓴 줄은 body)");
  const sch = rows("wl_schedules", S).sort((a, b) => a.sort - b.sort);
  check(sch.length === 2 && sch[0].day === "2026-12-10" && sch[0].text === "오후 2시 회의" && sch[1].rep === "매주", "일정: 날짜·내용·반복 칸");
  check(rows("wl_done", S).length === 1 && rows("wl_done", S)[0].done_on === "2026-12-03", "완료: 날짜 칸");
  check(rows("wl_collab_people", S).length === 1 && rows("wl_collab_items", S).length === 1, "협업: 사람·일");
  check(rows("wl_notes", S).length === 1 && rows("wl_notes", S)[0].title === "회의" && rows("wl_notes", S)[0].body === seed[NOTE], "메모: 제목·본문 그대로");
  check(JSON.stringify(sb.content(S)) === filesBefore, "files 원래 내용은 그대로 (백업)");
  check(!rows("wl_tasks", rootId).length && !rows("wl_tasks", T).length, "다른 사람 표에는 안 섞임");

  // 판 2 글도 앱에서 쓰면 표로
  await W(A, async p => { const t = await __wl.vfs.readText(p); await __wl.vfs.writeText(p, t + "07-07 새 생일\n"); }, BDAY); await sleep(4500);
  check(rows("wl_category_items", S).some(i => i.text === "새 생일" && i.month === 7), "생일 추가 → 표");
  await W(A, () => __wl.vfs.writeText("0. 메인/달력/회사 행사.md", "2026-12-24(목) 송년회\n")); await sleep(4500);
  check(rows("wl_categories", S).some(c => c.name === "회사 행사") && rows("wl_category_items", S).some(i => i.text === "송년회" && i.year === 2026), "새 카테고리 파일 → 표");
  await W(A, async p => { const t = await __wl.vfs.readText(p); await __wl.vfs.writeText(p, t.replace("처음 안내: 끝", "처음 안내: 끝\n언어 메모: 시험")); }, SET); await sleep(4500);
  check(rows("wl_settings", S)[0].data.app.some(([k, v]) => k === "언어 메모" && v === "시험"), "앱 설정 바꾸면 설정 줄에");
  check(JSON.stringify(sb.content(S)) === filesBefore, "files 는 여전히 그대로");

  // 3) 앱에서 쓰기 → 표에 한 줄씩
  await appFrame(A).evaluate(() => addTodo("새 할 일")); await sleep(4500);
  check(rows("wl_tasks", S).some(r => r.text === "새 할 일"), "추가한 할 일이 표에 한 줄로");
  check(sb.content(S)[TODO] === seed[TODO], "files 의 To-Do 는 안 바뀜");
  const patchesBefore = sb.wlPatches || 0;
  await appFrame(A).evaluate(() => addTodo("또 하나")); await sleep(4500);
  check((sb.wlPatches || 0) === patchesBefore, "끝에 추가할 때 다른 줄은 안 고침");
  await appFrame(A).evaluate(() => addDone("오늘 한 일")); await sleep(4500);
  check(rows("wl_done", S).length === 2, "완료 추가: " + rows("wl_done", S).map(r => r.done_on).join(","));
  const doneText = await read(A, DONE);
  check(/오늘 한 일/.test(doneText) && /한 일/.test(doneText), "완료 목록 글에 두 날 모두");

  // 4) 두 번째 기기: 표에서 같은 글을 만듦
  const B = await device();
  await login(B, S);
  check(await W(B, () => __wl.store().id) === "db", "다른 기기도 표 저장소");
  for (const p of [TODO, SCHED, DONE, COLLAB, NOTE, MAIN, SET, BDAY, MYCAT, LINKS, "0. 메인/달력/회사 행사.md"]) check(await read(B, p) === await read(A, p), "두 기기 글이 같음: " + p.split("/").pop());

  // 5) 두 기기가 다른 항목을 동시에 → 충돌 없이 합쳐짐
  await appFrame(A).evaluate(() => addSched("2026-12-20", "A 기기 일정"));
  await appFrame(B).evaluate(() => addCollab("김 과장", "B 기기 답할 일"));
  await sleep(4500); await syncNow(A); await syncNow(B); await syncNow(A);
  check(await read(A, SCHED) === await read(B, SCHED) && /A 기기 일정/.test(await read(B, SCHED)), "A의 일정이 B에도");
  check(await read(A, COLLAB) === await read(B, COLLAB) && /B 기기 답할 일/.test(await read(A, COLLAB)), "B의 협업이 A에도");
  // 같은 파일, 다른 줄: A 는 맨 앞 할 일 고침, B 는 새 할 일 추가 (B 는 아직 A 것을 못 받은 채로)
  sb.down = true;
  await W(B, async p => { const t = await __wl.vfs.readText(p); await __wl.vfs.writeText(p, t + "B 오프라인 할 일\n"); }, TODO);
  sb.down = false;
  await W(A, async p => { const t = await __wl.vfs.readText(p); await __wl.vfs.writeText(p, t.replace("둘째 할 일", "둘째 할 일 (고침)")); }, TODO);
  await syncNow(A); await syncNow(B); await syncNow(A);
  const ta = await read(A, TODO), tb = await read(B, TODO);
  check(ta === tb && /둘째 할 일 \(고침\)/.test(ta) && /B 오프라인 할 일/.test(ta), "같은 To-Do의 다른 줄: 둘 다 살아서 합쳐짐");
  check(!(await W(A, () => __wl.state.conflicts.length)) && !(await W(B, () => __wl.state.conflicts.length)), "충돌 창 없음");
  check(rows("wl_tasks", S).filter(r => /둘째 할 일/.test(r.text)).length === 1, "고친 줄은 한 줄로 남음 (중복 없음)");

  // 같은 줄을 두 기기가 다르게 고침 → 판 번호로 잡혀서 고르기 창 (어느 쪽도 사라지지 않음)
  await syncNow(B);
  sb.down = true;
  await W(B, async p => { const t = await __wl.vfs.readText(p); await __wl.vfs.writeText(p, t.replace("할 일 하나\n", "할 일 하나 (B)\n")); }, TODO);
  sb.down = false;
  await W(A, async p => { const t = await __wl.vfs.readText(p); await __wl.vfs.writeText(p, t.replace("할 일 하나\n", "할 일 하나 (A)\n")); }, TODO);
  await syncNow(A); await syncNow(B);
  const cB = await W(B, () => __wl.state.conflicts.map(c => c.path));
  check(cB.length === 1 && cB[0] === TODO, "같은 줄 충돌은 B 기기에 고르기 창");
  check(rows("wl_tasks", S).some(r => r.text === "할 일 하나 (A)") && /할 일 하나 \(B\)/.test(await read(B, TODO)), "A 것은 서버에, B 것은 B 기기에 남음");
  await W(B, () => { __wl.state.conflicts.length = 0; for (const r of __wl.files.values()) if (r.conflict) r.conflict = false; });
  await W(B, async p => { const t = await __wl.vfs.readText(p); await __wl.vfs.writeText(p, t.replace("할 일 하나 (B)\n", "할 일 하나 (A)\n")); }, TODO);
  await syncNow(B); await syncNow(A); await syncNow(B);
  check(await read(A, TODO) === await read(B, TODO), "고른 뒤 두 기기 같아짐");

  // 6) 지우고 살리기
  await appFrame(A).evaluate(() => { const L = data.todo.lines; const b = lineBlocks(L, 0, L.length).find(x => x.head === "또 하나"); return mutate("todo", lines => replaceRaw(lines, b.raw, "")); });
  await sleep(4500);
  check(!rows("wl_tasks", S).some(r => r.text === "또 하나") && sb.wlh.some(h => h.owner === S && h.deleted && h.row.text === "또 하나"), "지운 할 일은 보관함에");
  const hl = await W(A, () => __wl.store().hist.list().then(l => l.map(r => ({ id: r.id, path: r.path }))));
  const h1 = hl.find(r => r.path.endsWith("To-Do.md") && r.id[0] === "w");
  check(!!h1, "「지운 내용 살리기」 목록에 To-Do");
  const hc = await W(A, id => __wl.store().hist.list().then(l => __wl.store().hist.content(l.find(r => r.id === id))), h1.id);
  check(/또 하나/.test(hc), "그때 내용 미리 보기에 지운 줄이 있음");
  await W(A, id => __wl.store().hist.list().then(l => __wl.store().hist.restore(l.find(r => r.id === id))), h1.id);
  await syncNow(A); await syncNow(B);
  check(/또 하나/.test(await read(A, TODO)) && /또 하나/.test(await read(B, TODO)), "살린 할 일이 두 기기에 다시 보임");

  // 7) 표로 못 바꾸는 모양이 되면 그 글만 파일로 (내용 그대로)
  const odd = "## 제목 있는 To-Do\n할 일\n";
  await W(A, ([p, t]) => __wl.vfs.writeText(p, t), [TODO, odd]); await sleep(4500); await syncNow(A);
  check(sb.content(S)[TODO] === odd && !rows("wl_tasks", S).length, "To-Do 는 파일로 저장, 표 줄은 지운 표시");
  check(rows("wl_settings", S)[0].data.asFile.includes(TODO), "설정에 「파일로 둠」 기록");
  await syncNow(B);
  check(await read(B, TODO) === odd, "다른 기기도 파일 내용 그대로");
  await appFrame(B).evaluate(() => addTodo("파일로 둔 뒤 추가")); await sleep(4500);
  check(/파일로 둔 뒤 추가/.test(sb.content(S)[TODO]), "그 뒤 고친 것도 파일로 저장");

  // 8) 새 메모 → 표, 메모 지우기 → 표에서 지운 표시
  await W(A, () => __wl.vfs.writeText("0. 메인/메모/새 메모.md", "새 메모 본문\n")); await sleep(4500);
  check(rows("wl_notes", S).some(r => r.title === "새 메모" && r.body === "새 메모 본문\n") && !sb.content(S)["0. 메인/메모/새 메모.md"], "새 메모는 표에만");
  await syncNow(B);
  check(await read(B, "0. 메인/메모/새 메모.md") === "새 메모 본문\n", "다른 기기에도 새 메모");

  // 9) 머리말 있는 To-Do 를 가진 직원: To-Do 만 파일로 남고 나머지는 표로
  const C2 = await device();
  await login(C2, T);
  check(await W(C2, () => __wl.store().mode()) === "tables", "두 번째 직원도 옮기기 끝");
  check(await read(C2, TODO) === "---\nnoteID: x\n---\nTugas satu\n", "머리말 있는 To-Do 는 글 그대로");
  const st2 = rows("wl_settings", T)[0];
  check(st2.data.asFile.includes(TODO) && st2.data.migrate.mismatches === 1, "옮기기 상태: 파일로 둔 것 1개");
  check(!rows("wl_tasks", T).length && rows("wl_schedules", T).length === 2, "To-Do 는 표에 없고 일정은 표에");

  // 10) 이미 판 1로 옮긴 직원 → 다시 열면 판 2만 이어서 옮김 (판 1 표는 그대로)
  const U = sb.addUser("u@x.com", { status: "active", manager_id: rootId, lang: "vi" });
  sb.gm.push({ group_id: g1, user_id: U, role: "member" });
  for (const [p, c] of Object.entries({ ...seed, [TODO]: "예전 백업 할 일\n" })) sb.serverEdit(U, p, () => c);
  const put = (t, row) => { sb.wl[t] = sb.wl[t] || new Map(); sb.wl[t].set(row.id, { owner: U, rev: 1, updated_at: sb.now(), deleted_at: null, sort: 1, ...row }); };
  put("wl_settings", { id: "aaaaaaaa-0000-4000-8000-000000000001", mode: "tables", data: { asFile: [SCHED, DONE, COLLAB, NOTE], migrate: { status: "done", mismatches: 0, moved: 1 } } });
  put("wl_tasks", { id: "aaaaaaaa-0000-4000-8000-000000000002", list: "todo", text: "표에 있는 할 일", body: "" });
  const E = await device();
  await login(E, U); await sleep(1500);
  const su = rows("wl_settings", U)[0];
  check(su.data.v === 2 && su.data.migrate.status === "done" && su.data.migrate.moved === 1 + 5, "판 1 → 2 이어서 옮김 (" + JSON.stringify(su.data.migrate) + ")");
  check(await read(E, TODO) === "표에 있는 할 일\n" && rows("wl_tasks", U).length === 1, "판 1 표(To-Do)는 그대로, files 백업은 안 봄");
  check(await read(E, BDAY) === seed[BDAY] && await read(E, SET) === seed[SET] && strip(await read(E, LINKS)) === strip(seed[LINKS]), "판 2 글도 그대로 보임");
  check(rows("wl_category_items", U).length === 3 && rows("wl_links", U).length === 3, "판 2 표가 채워짐");

  // 11) 시스템 관리자: 옮기기 상태만, 내용은 못 봄
  check(!rows("wl_tasks", rootId).length, "시스템 관리자 표는 비어 있음 (직원 내용 없음)");

  console.log("오류", JSON.stringify(errs));
  check(!errs.length, "스크립트 오류 없음");
  await browser.close();
  console.log(fails ? `실패 ${fails}개` : "모두 통과"); process.exit(fails ? 1 : 0);
})();
