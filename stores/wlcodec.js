/* 업무일지 md 파일 ↔ 표 항목 바꾸기 (stores/db.js 가 씀, node 시험에서도 씀)
   - 일정 목록 · To-Do · 완료 목록 · 협업 · 메모 폴더의 글만 표로 바꾼다. 나머지는 지금처럼 파일.
   - 약속: 내용 줄은 한 글자도 바뀌지 않는다. 바뀔 수 있는 것은 빈 줄 수, 구분선(---),
     항목이 하나도 없는 완료 날짜 제목뿐이다. 그것도 안 맞으면(check 가 ok:false) 그 파일은 파일로 둔다. */
(function (root) {
  "use strict";
  const DIR = "0. 메인/업무일지 구성품/";
  const PATHS = { sched: DIR + "일정 목록.md", todo: DIR + "To-Do.md", done: DIR + "완료 목록.md", collab: DIR + "협업.md" };
  /* 두 번째로 표에 넣은 글 (옮기기 판 2): 앱 설정·기준 노트·자료 목록·달력 카테고리(생일·휴일·개인 일정·직접 만든 것) */
  const PATHS2 = { app: "0. 메인/설정/앱 설정.md", main: "0. 메인/- 0 업무일지.md", links: "0. 메인/자료/자료 목록.md" };
  const CAT_DIR = "0. 메인/달력";
  const CAT_RE = /^0\. 메인\/달력\/([^/]+)\.md$/;
  const CAT_KEYS = { "생일 목록": "birth", "휴일 목록": "holi", "개인 일정": "pers" };
  const KIND_V = { sched: 1, todo: 1, done: 1, collab: 1, note: 1, app: 2, main: 2, links: 2, cat: 2 };
  const LATEST = 2;
  const NOTE_RE = /^0\. 메인\/메모\/(?:(.+)\/)?([^/]+)\.md$/;
  const WD = ["일", "월", "화", "수", "목", "금", "토"];
  const SCHED_RE = /^(\d{4})-(\d{2})-(\d{2})\s*\((.)\)\s*(.*)$/;
  const DONE_RE = /^##\s+(\d{4}-\d{2}-\d{2})/;
  const REP_RE = /\s*🔁\s*(매주|매월|매년)(?:\s*~\s*(\d{4}-\d{2}-\d{2}))?\s*$/;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  const isBlank = l => l.trim() === "";
  const isRule = l => l.trim() === "---";
  const isHeading = l => /^#{1,6}\s/.test(l);
  const isIndented = l => /^[\t ]/.test(l) && l.trim() !== "";
  const validDate = s => {
    if (!DATE_RE.test(s || "")) return false;
    const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
    return d.getFullYear() === +s.slice(0, 4) && d.getMonth() === +s.slice(5, 7) - 1 && d.getDate() === +s.slice(8, 10);
  };
  const wdOf = s => WD[new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)).getDay()];
  function splitRep(s) { const m = s.match(REP_RE); return m ? { rest: s.slice(0, m.index), rep: m[1], until: m[2] || "" } : { rest: s, rep: "", until: "" }; }
  function withRep(s, rep, until) { s = splitRep(s).rest.trimEnd(); return rep ? `${s} 🔁${rep}${until ? "~" + until : ""}` : s; }

  /* 어느 표에 들어가는 파일인가 */
  function kindOf(path) {
    for (const k in PATHS) if (PATHS[k] === path) return k;
    for (const k in PATHS2) if (PATHS2[k] === path) return k;
    if (CAT_RE.test(path) && !path.split("/").some(s => s.startsWith("."))) return "cat";
    const m = path.match(NOTE_RE);
    if (m && !path.split("/").some(s => s.startsWith("."))) return "note";
    return null;
  }
  const catPath = name => CAT_DIR + "/" + name + ".md";
  const catName = path => path.match(CAT_RE)[1];
  const catKey = name => CAT_KEYS[name] || null;
  function notePath(folder, title) { return (folder ? folder + "/" : "") + title + ".md"; }
  function noteKey(path) { const i = path.lastIndexOf("/"); return { folder: path.slice(0, i), title: path.slice(i + 1).replace(/\.md$/, "") }; }

  /* 한 줄 + 바로 아래 들여쓴 줄들 = 항목 하나. 모르는 줄이 있으면 null */
  function blocks(lines, i, end, stop) {
    const out = [];
    while (i < end) {
      const l = lines[i];
      if (stop && stop(l)) break;
      if (isBlank(l) || isRule(l)) { i++; continue; }
      if (isHeading(l) || isIndented(l)) return { bad: true };
      let j = i + 1;
      while (j < end && isIndented(lines[j])) j++;
      out.push({ text: l, body: lines.slice(i + 1, j).join("\n") });
      i = j;
    }
    return { items: out, next: i };
  }
  const blockLines = it => it.body ? [it.text, ...it.body.split("\n")] : [it.text];

  function schedItem(b) {
    const m = b.text.match(SCHED_RE);
    if (m) {
      const day = `${m[1]}-${m[2]}-${m[3]}`, sp = splitRep(m[5]);
      if (validDate(day) && (!sp.until || validDate(sp.until))) {
        const it = { day, text: sp.rest.trimEnd(), body: b.body, rep: sp.rep || null, until: sp.until || null };
        if (schedHead(it) === b.text) return it;
      }
    }
    return { day: null, text: b.text, body: b.body, rep: null, until: null };   // 날짜 모양이 달라도 글 그대로 보관
  }
  function schedHead(it) {
    if (!it.day) return it.text;
    return withRep(`${it.day}(${wdOf(it.day)}) ${it.text}`.trimEnd(), it.rep, it.until);
  }

  /* md → 항목 (못 바꾸면 null) */
  function parse(kind, text) {
    if (typeof text !== "string") return null;
    if (kind === "note" || kind === "main") return { body: text };
    if (text.includes("\r")) return null;
    if (kind === "app") return parseApp(text);
    if (kind === "cat") return parseCat(text);
    if (kind === "links") return parseLinks(text);
    const lines = text.split("\n");
    if (lines[0] === "---") return null;                       // 머리말(frontmatter)은 파일로 둠
    if (kind === "todo" || kind === "sched") {
      const r = blocks(lines, 0, lines.length);
      if (r.bad) return null;
      return { items: kind === "sched" ? r.items.map(schedItem) : r.items };
    }
    if (kind === "done") {
      const items = [], empty = [];
      let i = 0;
      while (i < lines.length && (isBlank(lines[i]) || isRule(lines[i]))) i++;
      while (i < lines.length) {
        const h = lines[i], m = h.match(DONE_RE);
        if (!m || !validDate(m[1]) || h !== `## ${m[1]} (${wdOf(m[1])})`) return null;
        const r = blocks(lines, i + 1, lines.length, l => isHeading(l));
        if (r.bad) return null;
        if (!r.items.length) empty.push(h);
        for (const it of r.items) items.push({ done_on: m[1], text: it.text, body: it.body });
        i = r.next;
      }
      return { items, emptyHeads: empty };
    }
    if (kind === "collab") {
      if (lines.some(isRule)) return null;
      const people = [];
      let i = 0;
      while (i < lines.length && isBlank(lines[i])) i++;
      while (i < lines.length) {
        const h = lines[i];
        if (!/^##\s/.test(h)) return null;
        const name = h.replace(/^##\s+/, "").trim();
        if (!name || h !== "## " + name || people.some(p => p.name === name)) return null;
        const r = blocks(lines, i + 1, lines.length, l => isHeading(l));
        if (r.bad) return null;
        people.push({ name, items: r.items });
        i = r.next;
      }
      return { people };
    }
    return null;
  }

  /* 앱 설정: "키: 값" 한 줄씩 */
  function parseApp(text) {
    const pairs = [];
    for (const l of text.split("\n")) {
      if (isBlank(l)) continue;
      if (/^%%.*%%$/.test(l)) { pairs.push(["", l]); continue; }      // 설명 줄
      const m = l.match(/^([^:#%]+?): (.*)$/);
      if (!m || l !== `${m[1]}: ${m[2]}`) return null;
      pairs.push([m[1], m[2]]);
    }
    return { pairs };
  }
  /* 달력 카테고리: 매년 반복 "MM-DD 내용 (YYYY)" 또는 날짜 지정 "YYYY-MM-DD(요일) 내용" — 한 파일에 한 가지 */
  const pad2 = n => String(n).padStart(2, "0");
  function catLine(it, yearly) {
    if (yearly) return `${pad2(it.month)}-${pad2(it.day)} ${it.text}${it.year ? ` (${it.year})` : ""}`;
    const ds = `${String(it.year).padStart(4, "0")}-${pad2(it.month)}-${pad2(it.day)}`;
    return `${ds}(${wdOf(ds)}) ${it.text}`.trimEnd();
  }
  function parseCat(text) {
    const items = []; let yearly = null;
    for (const l of text.split("\n")) {
      if (isBlank(l)) continue;
      let it = null, y = null, m;
      if ((m = l.match(/^(\d{4})-(\d{2})-(\d{2})\((.)\)(?: (.*))?$/)) && validDate(`${m[1]}-${m[2]}-${m[3]}`)) { it = { month: +m[2], day: +m[3], year: +m[1], text: m[5] || "" }; y = false; }
      else if ((m = l.match(/^(\d{2})-(\d{2}) (.+)$/)) && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31) {
        const ym = m[3].match(/^(.*) \((\d{4})\)$/);
        it = ym && +ym[2] >= 1 ? { month: +m[1], day: +m[2], year: +ym[2], text: ym[1] } : { month: +m[1], day: +m[2], year: null, text: m[3] };
        y = true;
      }
      if (!it || (yearly !== null && yearly !== y) || catLine(it, y) !== l) return null;
      yearly = y; items.push(it);
    }
    return { yearly, items };
  }
  /* 자료 목록: "## 카테고리/하위" 제목 아래 "- 이름 | 위치 | 공유링크 #태그" (앱이 쓰는 모양 그대로일 때만) */
  const normCat = c => (c || "").split("/").map(s => s.trim()).filter(Boolean).join("/");
  const linkLine = it => `- ${it.title} | ${it.url}${it.link ? " | " + it.link : ""}${(it.tags || []).map(t => " #" + t).join("")}`;
  function parseLinks(text) {
    const entries = []; let cat = "";
    for (const l of text.split("\n")) {
      if (isBlank(l)) continue;
      if (l !== l.normalize("NFC")) return null;
      if (/^%%.*%%$/.test(l)) { entries.push({ cat, comment: l }); continue; }   // 설명 줄
      if (isHeading(l)) {
        const m = l.match(/^## (.+)$/); if (!m) return null;
        cat = normCat(m[1]);
        if (!cat || l !== "## " + cat) return null;
        entries.push({ cat, head: true });
        continue;
      }
      if (!l.startsWith("- ")) return null;
      const tags = [];
      let t = l.slice(2).replace(/(^|\s)#([^\s#|]+)/g, (_, p, g) => { tags.push(g); return p; }).trim();
      const k = t.indexOf(" | "); if (k < 0) return null;
      let rest = t.slice(k + 3).trim(), link = "";
      const k2 = rest.lastIndexOf(" | ");
      if (k2 >= 0 && /^https?:\/\/\S+$/i.test(rest.slice(k2 + 3).trim())) { link = rest.slice(k2 + 3).trim(); rest = rest.slice(0, k2).trim(); }
      const it = { cat, title: t.slice(0, k).trim(), url: rest, link, tags };
      if (!it.title || !it.url || /^["']|["']$/.test(it.url) || linkLine(it) !== l) return null;
      entries.push(it);
    }
    return { entries };
  }

  /* 항목 → md (앱이 쓰는 모양과 같게) */
  function build(kind, m) {
    if (kind === "note" || kind === "main") return m.body;
    if (kind === "app") return m.pairs.length ? m.pairs.map(([k, v]) => k ? `${k}: ${v}` : v).join("\n") + "\n" : "";
    if (kind === "cat") return m.items.length ? m.items.map(it => catLine(it, m.yearly)).join("\n") + "\n" : "";
    if (kind === "links") {
      if (!m.entries.length) return "";
      const L = [];
      for (const e of m.entries) { if (e.head) { if (L.length) L.push(""); L.push("## " + e.cat); } else if (e.comment) { L.push(e.comment, ""); } else L.push(linkLine(e)); }
      return L.join("\n") + "\n";
    }
    if (kind === "todo" || kind === "sched") {
      if (!m.items.length) return "";
      const L = [];
      for (const it of m.items) L.push(...blockLines(kind === "sched" ? { text: schedHead(it), body: it.body } : it));
      return L.join("\n") + "\n";
    }
    if (kind === "done") {
      if (!m.items.length) return "";
      const L = [""];
      let cur = null;
      for (const it of m.items) {
        if (it.done_on !== cur) { if (cur !== null) L.push("", "", "---"); L.push(`## ${it.done_on} (${wdOf(it.done_on)})`); cur = it.done_on; }
        L.push(...blockLines(it));
      }
      L.push("", "");
      return L.join("\n");
    }
    if (kind === "collab") {
      if (!m.people.length) return "";
      const L = [];
      for (const p of m.people) { L.push("", "## " + p.name); for (const it of p.items) L.push(...blockLines(it)); }
      L.push("");
      return L.join("\n");
    }
    return null;
  }

  const strip = m => JSON.stringify(m, (k, v) => k === "emptyHeads" ? undefined : v);
  function contentLines(text, skip) {
    const sk = new Set(skip || []);
    return text.split("\n").filter(l => !isBlank(l) && !isRule(l) && !sk.has(l));
  }
  /* 표로 바꿔도 되는지: 다시 만든 글의 내용 줄이 원래와 똑같아야 함 */
  function check(kind, text) {
    const m = parse(kind, text);
    if (!m) return { ok: false, why: "모르는 모양" };
    const out = build(kind, m);
    const m2 = parse(kind, out);
    if (!m2 || strip(m2) !== strip(m)) return { ok: false, why: "다시 읽은 항목이 다름" };
    const a = contentLines(text, m.emptyHeads), b = contentLines(out);
    if (a.length !== b.length || a.some((l, i) => l !== b[i])) return { ok: false, why: "내용 줄이 다름" };
    return { ok: true, model: m, text: out };
  }

  /* 순서 있는 목록 비교: 그대로 둔 것·고친 것·새것·지운 것 + 순서값(sort) */
  function planList(old, now, keyOf) {
    const n = old.length, k = now.length;
    const A = old.map(keyOf), B = now.map(keyOf);
    const L = Array.from({ length: n + 1 }, () => new Int32Array(k + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const pairs = [];                 // [oldIndex|null, newIndex|null, same]
    let i = 0, j = 0;
    const gapO = [], gapN = [];
    const flush = () => { while (gapO.length && gapN.length) pairs.push([gapO.shift(), gapN.shift(), false]); while (gapO.length) pairs.push([gapO.shift(), null, false]); while (gapN.length) pairs.push([null, gapN.shift(), false]); };
    while (i < n || j < k) {
      if (i < n && j < k && A[i] === B[j]) { flush(); pairs.push([i, j, true]); i++; j++; }
      else if (j >= k || (i < n && L[i + 1][j] >= L[i][j + 1])) gapO.push(i++);
      else gapN.push(j++);
    }
    flush();
    // 새 목록 순서대로 예전 sort 를 늘어놓고, 비는 곳(새것)은 사이 값으로
    const oldOf = new Array(k).fill(null), same = new Array(k).fill(false);
    const deletes = [];
    for (const [o, w, s] of pairs) { if (w === null) deletes.push(old[o]); else { oldOf[w] = o; same[w] = s; } }
    const sorts = oldOf.map(o => o === null ? null : old[o].sort);
    let mono = true, last = -Infinity;
    for (const s of sorts) if (s !== null) { if (!(s > last)) { mono = false; break; } last = s; }
    const target = new Array(k);
    if (!mono) for (let w = 0; w < k; w++) target[w] = w + 1;
    else {
      let w = 0;
      while (w < k) {
        if (sorts[w] !== null) { target[w] = sorts[w]; w++; continue; }
        let e = w; while (e < k && sorts[e] === null) e++;
        const a = w > 0 ? target[w - 1] : null, b = e < k ? sorts[e] : null, cnt = e - w;
        for (let t = 0; t < cnt; t++) target[w + t] = a === null && b === null ? t + 1 : a === null ? b - (cnt - t) : b === null ? a + t + 1 : a + (b - a) * (t + 1) / (cnt + 1);
        w = e;
      }
    }
    const keep = [], updates = [], inserts = [];
    for (let w = 0; w < k; w++) {
      const o = oldOf[w];
      if (o === null) inserts.push({ item: now[w], sort: target[w], index: w });
      else if (same[w] && old[o].sort === target[w]) keep.push({ row: old[o], index: w });
      else updates.push({ row: old[o], item: now[w], sort: target[w], index: w, onlySort: same[w] });
    }
    return { keep, updates, inserts, deletes };
  }

  const API = { PATHS, PATHS2, CAT_DIR, KIND_V, LATEST, catPath, catName, catKey, kindOf, notePath, noteKey, parse, build, check, planList, wdOf, validDate };
  if (typeof module === "object" && module.exports) module.exports = API; else root.WLCodec = API;
})(typeof window !== "undefined" ? window : globalThis);
