// md ↔ 표 바꾸기 시험 (브라우저 없이): node test/codec.js [볼트 폴더(선택)]
//  1) 앱이 쓰는 모양은 그대로 표로 바뀌고 다시 같은 글이 됨
//  2) 모르는 모양은 ok:false (파일로 둠) — 내용을 잃지 않음
//  3) 목록 비교(planList): 고친 것만 고침, 순서값은 꼭 필요한 것만 바꿈
//  4) 볼트 폴더를 주면 그 안의 진짜 파일로: 표로 바꾼 것은 내용 줄이 모두 같아야 함
const C = require("../src/stores/wlcodec.js");
const fs = require("fs"), path = require("path");
let fails = 0, n = 0; const check = (ok, msg) => { n++; if (!ok) { fails++; console.log("✗ " + msg); } else if (!process.env.QUIET) console.log("✓ " + msg); };
const P = C.PATHS;

check(C.kindOf(P.todo) === "todo" && C.kindOf(P.sched) === "sched" && C.kindOf(P.done) === "done" && C.kindOf(P.collab) === "collab", "목록 파일 종류");
check(C.kindOf("0. 메인/메모/회의.md") === "note" && C.kindOf("0. 메인/메모/팀/회의.md") === "note", "메모 폴더 글은 note");
check(C.kindOf("0. 메인/메모/사진.jpg") === null && C.kindOf("0. 메인/자료/html/a.html") === null && C.kindOf("0. 메인/식수/식수 계획.md") === null, "사진·html·식수는 파일로");
check(JSON.stringify(C.noteKey("0. 메인/메모/팀/회의.md")) === JSON.stringify({ folder: "0. 메인/메모/팀", title: "회의" }) && C.notePath("0. 메인/메모/팀", "회의") === "0. 메인/메모/팀/회의.md", "메모 경로 ↔ 폴더·제목");

const same = (kind, text, msg) => { const r = C.check(kind, text); check(r.ok && r.text === text, msg + (r.ok ? "" : " (" + r.why + ")")); return r; };
// 앱이 직접 쓰는 모양 (빈 시작 파일 → 추가)
same("todo", "", "빈 To-Do");
same("todo", "할 일 하나\n", "To-Do 하나");
same("todo", "할 일 하나\n\t아래 줄\n\t![[사진.jpg]]\n둘째\n", "To-Do 들여쓴 줄");
same("sched", "2026-12-04(금) 오전 7:30 회의\n2026-12-07(월) 줌 🔁매주~2027-03-31\n\t링크: https://x\n", "일정 + 반복 + 들여쓴 줄");
const s1 = C.check("sched", "2026-12-04(금) 회의\n");
check(s1.ok && s1.model.items[0].day === "2026-12-04" && s1.model.items[0].text === "회의", "일정 날짜·내용 칸으로 나뉨");
const s2 = C.check("sched", "2026-12-04 (금)  띄어 쓴 날짜\n날짜 없는 줄\n2026-02-31(화) 없는 날\n");
check(s2.ok && s2.text === "2026-12-04 (금)  띄어 쓴 날짜\n날짜 없는 줄\n2026-02-31(화) 없는 날\n" && s2.model.items.every(i => i.day === null), "모양이 다른 날짜 줄은 글 그대로 보관");
const s3 = C.check("sched", "2026-12-07(월) 줌 🔁매월\n");
check(s3.ok && s3.model.items[0].rep === "매월" && s3.model.items[0].until === null, "반복 칸");
same("done", "\n## 2026-12-03 (목)\n한 일\n\n", "완료 첫 날");
same("done", "\n## 2026-12-04 (금)\n새 일\n\t메모\n\n\n---\n## 2026-12-03 (목)\n한 일\n둘째\n\n", "완료 두 날");
const d1 = C.check("done", "\n## 2026-12-04 (금)\n\n\n---\n## 2026-12-03 (목)\n한 일\n\n");
check(d1.ok && d1.text === "\n## 2026-12-03 (목)\n한 일\n\n", "항목 없는 완료 날짜 제목은 정리됨");
check(C.check("done", "\n## 2026-12-04 (금)\n\n").ok && C.check("done", "\n## 2026-12-04 (금)\n\n").text === "", "완료 항목을 다 지우면 빈 파일");
same("collab", "", "빈 협업");
same("collab", "\n## 김 과장\n", "협업 사람만");
same("collab", "\n## 김 과장\n답할 일\n\t자세히\n\n## Rudy\n", "협업 두 사람");
same("note", "---\ntags: x\n---\n# 아무 글\r\n", "메모는 글 그대로");

// 판 2: 앱 설정 · 기준 노트 · 자료 목록 · 달력 카테고리
check(C.kindOf("0. 메인/설정/앱 설정.md") === "app" && C.kindOf("0. 메인/- 0 업무일지.md") === "main" && C.kindOf("0. 메인/자료/자료 목록.md") === "links" && C.kindOf("0. 메인/달력/생일 목록.md") === "cat" && C.kindOf("0. 메인/달력/Ulang Tahun Saya.md") === "cat", "판 2 종류");
check(C.KIND_V.app === 2 && C.KIND_V.todo === 1 && C.LATEST === 2, "종류별 옮기기 판");
same("app", '탭: memo,pdf\n레이아웃: {"hide":["siri"]}\n일정 카테고리: [{"id":"sched"},{"id":"holi","off":true}]\n처음 안내: 아직\n', "앱 설정 (직원 시작 모양)");
same("app", "%% 업무일지 앱 설정 · 설명 %%\n탭: \n", "앱 설정 설명 줄·빈 값");
check(JSON.stringify(C.check("app", "탭: memo\n").model.pairs) === '[["탭","memo"]]', "앱 설정은 키·값으로");
same("main", "![[일정 목록|Schedule]]\n\n---\n\n![[To-Do|To-Do]]\n", "기준 노트는 글 그대로");
same("cat", "", "빈 생일 목록");
const b1 = same("cat", "01-05 김 과장 (1990)\n12-30 박 대리\n", "생일 목록");
check(b1.model.yearly === true && b1.model.items[0].year === 1990 && b1.model.items[0].text === "김 과장" && b1.model.items[1].year === null, "생일: 월·일·태어난 해·이름 칸");
const h1 = same("cat", "2026-12-25(금) 성탄절\n2027-01-01(금) 신정 🔁매년\n", "휴일 목록 (날짜 지정)");
check(h1.model.yearly === false && h1.model.items[0].year === 2026 && h1.model.items[1].text === "신정 🔁매년", "휴일: 연·월·일·내용 칸");
const L1 = "\n%% 자료 탭 목록 · 설명 %%\n\n## HTML\n- 주말근무 | 0. 메인/자료/html/주말근무.html #근무\n- 회사 | https://x.com | https://y.com/s #a #b\n\n## 회사/문서\n- 규정 | /Users/a/규정.pdf\n\n## 빈 칸\n";
const lk = C.check("links", L1);
check(lk.ok && lk.model.entries.length === 7 && lk.model.entries[2].tags.join() === "근무" && lk.model.entries[3].link === "https://y.com/s", "자료 목록: 제목·설명 줄·자료(이름·위치·공유링크·태그)" + (lk.ok ? "" : " " + lk.why));
check(lk.ok && C.check("links", lk.text).text === lk.text, "자료 목록 다시 만들어도 같음");

// 모르는 모양은 파일로 (ok:false)
for (const [k, t, why] of [
  ["todo", "---\nnoteID: x\n---\n할 일\n", "머리말 있는 To-Do"],
  ["todo", "## 제목\n할 일\n", "To-Do 안 제목"],
  ["todo", "\t혼자 들여쓴 줄\n", "앞 줄 없는 들여쓴 줄"],
  ["todo", "할 일\r\n", "CRLF"],
  ["done", "할 일\n## 2026-12-03 (목)\n", "날짜 제목 앞 항목"],
  ["done", "\n## 2026-12-03 목\n한 일\n", "요일 모양 다름"],
  ["done", "\n## 2026-12-03 (금)\n한 일\n", "요일 틀림"],
  ["collab", "[[손 과장]]\n\n## 김\n", "협업 링크"],
  ["collab", "\n## 김\n일\n---\n뒤\n", "협업 구분선"],
  ["collab", "\n## 김\n\n## 김\n", "같은 이름 두 번"],
  ["collab", "\n### 김\n", "### 제목"],
  ["app", "탭:memo\n", "앱 설정 띄어쓰기 다름"],
  ["app", "---\nnoteID: x\n---\n탭: memo\n", "앱 설정 머리말"],
  ["cat", "01-05 김\n2026-12-25(금) 성탄절\n", "카테고리 두 모양 섞임"],
  ["cat", "1-5 김\n", "생일 모양 다름"],
  ["cat", "2026-12-25 (금) 성탄절\n", "휴일 띄어 쓴 날짜"],
  ["links", "## 회사\n회사 | https://x\n", "자료 줄에 - 없음"],
  ["links", "# 회사\n", "자료 # 제목"],
  ["links", "## 회사\n- https://x\n", "자료 이름 없음"],
]) check(!C.check(k, t).ok, "파일로 둠: " + why);

// planList
const rows = (...a) => a.map((t, i) => ({ id: "r" + i, text: t, sort: i + 1 }));
const key = x => x.text;
let p = C.planList(rows("a", "b", "c"), [{ text: "a" }, { text: "b" }, { text: "c" }], key);
check(p.keep.length === 3 && !p.updates.length && !p.inserts.length && !p.deletes.length, "그대로면 아무것도 안 보냄");
p = C.planList(rows("a", "b", "c"), [{ text: "a" }, { text: "B" }, { text: "c" }], key);
check(p.updates.length === 1 && p.updates[0].row.id === "r1" && p.updates[0].sort === 2 && !p.inserts.length && !p.deletes.length, "고친 한 줄은 그 행만 고침 (id 유지)");
p = C.planList(rows("a", "b"), [{ text: "새" }, { text: "a" }, { text: "b" }], key);
check(p.inserts.length === 1 && p.inserts[0].sort < 1 && !p.updates.length, "맨 앞에 추가: 다른 행 순서값은 그대로");
p = C.planList(rows("a", "b"), [{ text: "a" }, { text: "새" }, { text: "b" }], key);
check(p.inserts.length === 1 && p.inserts[0].sort > 1 && p.inserts[0].sort < 2 && !p.updates.length, "가운데 추가: 사이 값");
p = C.planList(rows("a", "b", "c"), [{ text: "a" }, { text: "c" }], key);
check(p.deletes.length === 1 && p.deletes[0].id === "r1" && !p.updates.length, "지운 한 줄");
p = C.planList(rows("a", "b", "c"), [{ text: "c" }, { text: "a" }, { text: "b" }], key);
check(p.deletes.length + p.inserts.length + p.updates.length >= 1 && new Set([...p.keep.map(x => x.index), ...p.updates.map(x => x.index), ...p.inserts.map(x => x.index)]).size === 3, "순서 바꿈도 처리");
const all = [...p.keep.map(x => [x.index, x.row.sort]), ...p.updates.map(x => [x.index, x.sort]), ...p.inserts.map(x => [x.index, x.sort])].sort((a, b) => a[0] - b[0]).map(x => x[1]);
check(all.every((s, i) => !i || s > all[i - 1]), "순서값이 새 순서대로 오름");

// 진짜 볼트 파일 (내용은 출력하지 않고 결과만)
const dir = process.argv[2];
if (dir) {
  let conv = 0, kept = 0;
  (function walk(d, pre) {
    for (const nm of fs.readdirSync(d)) {
      if (nm.startsWith(".")) continue;
      const f = path.join(d, nm), st = fs.statSync(f);
      if (st.isDirectory()) { walk(f, pre + nm + "/"); continue; }
      const rel = (pre + nm).normalize("NFC"), kind = C.kindOf(rel);
      if (!kind) continue;
      const text = fs.readFileSync(f, "utf8"), r = C.check(kind, text);
      if (r.ok) {
        conv++;
        const lines = s => s.split("\n").filter(l => l.trim() && l.trim() !== "---");
        const a = lines(text), b = lines(r.text);
        const drop = new Set((r.model.emptyHeads || []));
        const a2 = a.filter(l => !drop.has(l));
        check(a2.length === b.length && a2.every((l, i) => l === b[i]), "볼트: 내용 줄 같음 " + rel);
      } else { kept++; if (!process.env.QUIET) console.log("· 파일로 둠 (" + r.why + "): " + rel); }
    }
  })(dir, "");
  console.log(`볼트: 표로 ${conv}개, 파일로 ${kept}개`);
}
console.log(fails ? `실패 ${fails}/${n}` : `모두 통과 ${n}`);
process.exit(fails ? 1 : 0);
