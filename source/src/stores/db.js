/* 저장소: Supabase 표 (직원용 「업무일지 (DB)」 화면)
   - 일정 목록 · To-Do · 완료 목록 · 협업 · 메모 폴더의 글은 항목마다 한 줄씩 wl_ 표에 둔다 (8-tables.sql).
     앱 화면은 지금 그대로라서, 이 저장소가 표를 md 파일처럼 만들어 보여 주고, 앱이 고친 md 는 항목으로 나눠 올린다.
   - 그 밖의 글(앱 설정·기준 노트·자료 목록 등)과 표로 못 바꾼 파일은 지금처럼 files 표.
   - 처음 열 때 이 사람의 브라우저가 자기 files 를 표로 옮긴다 (옮기기). 다시 만든 글이 원래와 다르면 그 파일은 파일로 둔다.
     files 의 원래 내용은 지우지 않는다 (백업).
   - 이 기기 사본은 IndexedDB "worklog-db". 예전 화면의 사본("worklog-sb")과 섞이지 않는다. */
(function () {
  "use strict";
  const TEXT_EXT = /\.(md|txt|csv|json|css|js|html?|svg|log|canvas|base)$/i;
  const MAX_TEXT = 3 * 1024 * 1024;
  const TABLES = ["wl_settings", "wl_schedules", "wl_tasks", "wl_done", "wl_collab_people", "wl_collab_items", "wl_categories", "wl_category_items", "wl_notes", "wl_links"];
  const LIST = { sched: { t: "wl_schedules", f: ["day", "text", "body", "rep", "until"] }, todo: { t: "wl_tasks", f: ["text", "body"], extra: { list: "todo" } }, done: { t: "wl_done", f: ["done_on", "text", "body"] } };
  const TABLE_KIND = { wl_schedules: "sched", wl_tasks: "todo", wl_done: "done", wl_collab_people: "collab", wl_collab_items: "collab" };
  const LINK_F = ["kind", "category", "title", "url", "link", "tags", "note"];
  const KIND_TABLES = { sched: ["wl_schedules"], todo: ["wl_tasks"], done: ["wl_done"], collab: ["wl_collab_people", "wl_collab_items"], note: ["wl_notes"], links: ["wl_links"], cat: ["wl_categories", "wl_category_items"], app: [], main: [] };
  window.WLStores = window.WLStores || {};
  window.WLStores.db = function (ctx) {
    const { files, persist, flushPersist, forget, metaGet, metaSet, mergeRemote, toast, sb, rpc, NFC, pMap, baseNameOf } = ctx;
    const C = window.WLCodec;
    const isLocalOnly = p => p.split("/").some(s => s.startsWith(".")) || !TEXT_EXT.test(p);
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
    const vsha = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return "t" + (h >>> 0).toString(36) + "." + s.length; };
    class Conflict extends Error { constructor() { super("conflict"); this.conflict = true; } }

    /* ── 표 사본 (이 기기) ── */
    let cache = null;
    async function loadCache() { if (!cache) { cache = (await metaGet("wl_cache")) || {}; for (const t of TABLES) cache[t] = cache[t] || {}; } return cache; }
    const saveCache = () => metaSet("wl_cache", cache);
    const settings = () => Object.values(cache.wl_settings)[0] || null;
    const mode = () => (settings() && settings().mode) || "files";
    const sdata = () => (settings() || {}).data || {};
    const asFile = () => new Set(sdata().asFile || []);
    const ver = () => mode() === "tables" ? (sdata().v || 1) : 0;      // 옮기기 판: 1 = 목록·메모, 2 = 설정·기준 노트·자료 목록·달력
    const isTable = p => { const k = C.kindOf(p); return !!k && C.KIND_V[k] <= ver() && !asFile().has(p); };
    const bySort = (a, b) => a.sort - b.sort || (a.id < b.id ? -1 : 1);
    const rowsOf = (t, pred) => Object.values(cache[t]).filter(r => !r.deleted_at && (!pred || pred(r))).sort(bySort);
    const noteRow = p => { const k = C.noteKey(p); return rowsOf("wl_notes", r => r.folder === k.folder && r.title === k.title)[0] || null; };
    const catRow = p => { const n = C.catName(p); return rowsOf("wl_categories", r => r.name === n)[0] || null; };
    const linkEntry = r => r.kind === "head" ? { cat: r.category, head: true } : r.kind === "comment" ? { cat: r.category, comment: r.note } : { cat: r.category, title: r.title, url: r.url, link: r.link || "", tags: r.tags || [] };
    const linkRow = e => e.head ? { kind: "head", category: e.cat, title: "", url: "", link: "", tags: [], note: "" } : e.comment ? { kind: "comment", category: e.cat, title: "", url: "", link: "", tags: [], note: e.comment } : { kind: "item", category: e.cat, title: e.title, url: e.url, link: e.link || "", tags: e.tags || [], note: "" };
    const pick = (o, f) => Object.fromEntries(f.map(k => [k, o[k] === undefined ? null : o[k]]));

    /* 표 → 항목 → md */
    function modelOf(kind, p) {
      if (kind === "note") { const r = noteRow(p); return r ? { body: r.body } : null; }
      if (kind === "app") return sdata().app ? { pairs: sdata().app } : null;
      if (kind === "main") return typeof sdata().main === "string" ? { body: sdata().main } : null;
      if (kind === "links") { const rs = rowsOf("wl_links"); return rs.length ? { entries: rs.map(linkEntry) } : null; }
      if (kind === "cat") {
        const c = catRow(p); if (!c) return null;
        const items = rowsOf("wl_category_items", i => i.category_id === c.id).map(i => ({ month: i.month, day: i.day, year: i.year, text: i.text }));
        return { yearly: items.length ? c.yearly : null, items };
      }
      if (kind === "collab") {
        return { people: rowsOf("wl_collab_people").map(pp => ({ name: pp.name, id: pp.id, items: rowsOf("wl_collab_items", i => i.person_id === pp.id).map(i => ({ text: i.text, body: i.body })) })) };
      }
      const L = LIST[kind];
      return { items: rowsOf(L.t, r => !L.extra || r.list === L.extra.list).map(r => pick(r, L.f)) };
    }
    const textOf = p => { const k = C.kindOf(p), m = modelOf(k, p); return m ? C.build(k, m) : null; };

    /* 표에서 만든 글을 이 기기 파일에 반영 (이 기기에서 고친 게 있으면 합침) */
    function applyVirtual(p, text) {
      const r = files.get(p);
      if (text === null) {
        if (!r || r.local) return 0;
        if (r.deleted || !r.dirty) { forget(p); return 1; }
        r.sha = null; r.base = null; persist(r); toast(`다른 기기에서 지운 글을 이 기기 내용으로 다시 만듭니다: ${baseNameOf(p)}`);
        return 0;
      }
      const sha = vsha(text);
      if (!r) { const n = { path: p, text, bin: false, sha, base: text, dirty: false, deleted: false, size: text.length, mtime: Date.now(), loaded: true }; files.set(p, n); persist(n); return 1; }
      if (r.sha === sha || r.conflict) return 0;
      if (!r.dirty) { Object.assign(r, { text, base: text, sha, bin: false, deleted: false, size: text.length, mtime: Date.now(), loaded: true }); persist(r); return 1; }
      mergeRemote(r, text, sha);
      return 1;
    }
    function tablePaths() {
      const s = new Set(Object.values(C.PATHS));
      for (const r of Object.values(cache.wl_notes)) if (!r.deleted_at) s.add(C.notePath(r.folder, r.title));
      for (const p of Object.values(C.PATHS2)) s.add(p);
      for (const r of Object.values(cache.wl_categories)) if (!r.deleted_at) s.add(C.catPath(r.name));
      for (const p of files.keys()) if (C.kindOf(p) === "note" || C.kindOf(p) === "cat") s.add(p);
      return [...s].filter(isTable);
    }

    /* ── 받기 ── */
    async function pullTables(full) {
      await loadCache();
      const cur = full ? "" : ((await metaGet("wl_cursor")) || "");
      const since = cur ? new Date(new Date(cur).getTime() - 120000).toISOString() : null;
      const res = await rpc("wl_pull", { p_since: since });
      const touched = new Set(); let setChanged = false;
      for (const t of TABLES) {
        for (const row of (res[t] || [])) {
          const old = cache[t][row.id];
          if (old && old.rev === row.rev && old.updated_at === row.updated_at) continue;
          if (t === "wl_settings") setChanged = true;
          else if (t === "wl_notes") { if (old) touched.add(C.notePath(old.folder, old.title)); touched.add(C.notePath(row.folder, row.title)); }
          else if (TABLE_KIND[t]) touched.add(C.PATHS[TABLE_KIND[t]]);
          else if (t === "wl_links") touched.add(C.PATHS2.links);
          else if (t === "wl_categories") { if (old) touched.add(C.catPath(old.name)); touched.add(C.catPath(row.name)); }
          else if (t === "wl_category_items") { for (const ci of [old && old.category_id, row.category_id]) { const c = ci && cache.wl_categories[ci]; if (c) touched.add(C.catPath(c.name)); } }
          if (row.deleted_at) delete cache[t][row.id]; else cache[t][row.id] = row;
        }
      }
      await saveCache();
      if (res.now) await metaSet("wl_cursor", res.now);
      let changed = 0;
      const list = setChanged || !cur ? tablePaths() : [...touched].filter(isTable);
      for (const p of list) changed += applyVirtual(p, textOf(p));
      return { changed, setChanged };
    }
    async function pullFiles() {
      const cursor = (await metaGet("cursor")) || "";
      const since = cursor ? new Date(new Date(cursor).getTime() - 120000).toISOString() : "";
      let changed = 0, max = cursor, offset = 0, got = 0;
      for (; ;) {
        const q = `/rest/v1/files?select=path,content,sha,updated_at,deleted_at${since ? `&updated_at=gt.${encodeURIComponent(since)}` : "&deleted_at=is.null"}&order=updated_at.asc,path.asc&limit=500&offset=${offset}`;
        const rows = await sb("GET", q);
        for (const row of rows) { if (!max || row.updated_at > max) max = row.updated_at; changed += applyFileRow(row); }
        got += rows.length; ctx.progress(got);
        if (rows.length < 500) break;
        offset += 500;
      }
      if (max) await metaSet("cursor", max);
      return changed;
    }
    function applyFileRow(row) {
      const p = NFC(row.path);
      if (isLocalOnly(p) || isTable(p)) return 0;      // 표로 옮긴 글의 files 줄은 백업이라 보지 않음
      const r = files.get(p);
      if (row.deleted_at) {
        if (!r || r.local || !r.sha) return 0;
        if (r.deleted || !r.dirty) { forget(p); return 1; }
        r.sha = null; r.base = null; persist(r); toast(`다른 기기에서 지운 파일을 이 기기 내용으로 다시 만듭니다: ${baseNameOf(p)}`);
        return 0;
      }
      const text = row.content || "";
      if (!r) { const n = { path: p, text, bin: false, sha: row.sha, base: text, dirty: false, deleted: false, size: text.length, mtime: Date.parse(row.updated_at) || Date.now(), loaded: true }; files.set(p, n); persist(n); return 1; }
      if (r.sha === row.sha || r.conflict) return 0;
      if (!r.dirty) { Object.assign(r, { text, base: text, sha: row.sha, bin: false, deleted: false, size: text.length, mtime: Date.now(), loaded: true }); persist(r); return 1; }
      mergeRemote(r, text, row.sha);
      return 1;
    }
    async function pull() {
      const t = await pullTables();
      let changed = t.changed + await pullFiles();
      if (ver() < C.LATEST) changed += await migrate();
      await flushPersist();
      return { changed };
    }

    /* ── 표에 쓰기 (판 번호로 충돌 확인) ── */
    async function insertRows(t, rows) {
      if (!rows.length) return;
      for (let i = 0; i < rows.length; i += 200) {
        const out = await sb("POST", `/rest/v1/${t}`, rows.slice(i, i + 200), { Prefer: "return=representation" });
        for (const r of out || []) cache[t][r.id] = r;
      }
    }
    async function patchRow(t, row, body) {
      const out = await sb("PATCH", `/rest/v1/${t}?id=eq.${row.id}&rev=eq.${row.rev}`, body, { Prefer: "return=representation" });
      if (!out || !out.length) throw new Conflict();
      if (out[0].deleted_at) delete cache[t][row.id]; else cache[t][row.id] = out[0];
    }
    const delRow = (t, row) => patchRow(t, row, { deleted_at: new Date().toISOString() });
    async function runPlan(t, plan, fields, extra) {
      for (const d of plan.deletes) await delRow(t, d);
      for (const u of plan.updates) await patchRow(t, u.row, u.onlySort ? { sort: u.sort } : { ...pick(u.item, fields), sort: u.sort });
      await insertRows(t, plan.inserts.map(x => ({ id: uuid(), ...pick(x.item, fields), ...(extra || {}), sort: x.sort })));
    }
    const keyOf = f => x => JSON.stringify(f.map(k => x[k] === undefined ? null : x[k]));
    async function writeModel(kind, p, m) {
      if (kind === "app" || kind === "main") {
        const s = settings(), v = kind === "app" ? m.pairs : m.body;
        if (JSON.stringify(sdata()[kind]) !== JSON.stringify(v)) await patchRow("wl_settings", s, { data: { ...sdata(), [kind]: v } });
        return;
      }
      if (kind === "links") {
        const plan = C.planList(rowsOf("wl_links"), m.entries.map(linkRow), keyOf(LINK_F));
        await runPlan("wl_links", plan, LINK_F);
        return;
      }
      if (kind === "cat") {
        let c = catRow(p);
        const name = C.catName(p);
        if (!c) { await insertRows("wl_categories", [{ id: uuid(), name, key: C.catKey(name), yearly: m.yearly === true }]); c = catRow(p); }
        else if (m.yearly !== null && c.yearly !== m.yearly) { await patchRow("wl_categories", c, { yearly: m.yearly }); c = catRow(p); }
        const f = ["month", "day", "year", "text"];
        await runPlan("wl_category_items", C.planList(rowsOf("wl_category_items", i => i.category_id === c.id), m.items, keyOf(f)), f, { category_id: c.id });
        return;
      }
      if (kind === "note") {
        const k = C.noteKey(p), r = noteRow(p);
        if (!r) await insertRows("wl_notes", [{ id: uuid(), folder: k.folder, title: k.title, body: m.body }]);
        else if (r.body !== m.body) await patchRow("wl_notes", r, { body: m.body });
        return;
      }
      if (kind === "collab") {
        const oldP = rowsOf("wl_collab_people");
        const plan = C.planList(oldP, m.people, keyOf(["name"]));
        const idOf = new Map();
        for (const k of plan.keep) idOf.set(k.index, k.row.id);
        for (const u of plan.updates) idOf.set(u.index, u.row.id);
        for (const d of plan.deletes) for (const it of rowsOf("wl_collab_items", i => i.person_id === d.id)) await delRow("wl_collab_items", it);
        for (const d of plan.deletes) await delRow("wl_collab_people", d);
        for (const u of plan.updates) await patchRow("wl_collab_people", u.row, u.onlySort ? { sort: u.sort } : { name: u.item.name, sort: u.sort });
        const ins = plan.inserts.map(x => { const id = uuid(); idOf.set(x.index, id); return { id, name: x.item.name, sort: x.sort }; });
        await insertRows("wl_collab_people", ins);
        for (let i = 0; i < m.people.length; i++) {
          const pid = idOf.get(i);
          const pl = C.planList(rowsOf("wl_collab_items", r => r.person_id === pid), m.people[i].items, keyOf(["text", "body"]));
          await runPlan("wl_collab_items", pl, ["text", "body"], { person_id: pid });
        }
        return;
      }
      const L = LIST[kind];
      const plan = C.planList(rowsOf(L.t, r => !L.extra || r.list === L.extra.list), m.items, keyOf(L.f));
      await runPlan(L.t, plan, L.f, L.extra);
    }
    async function removeAll(kind, p) {
      if (kind === "note") { const r = noteRow(p); if (r) await delRow("wl_notes", r); return; }
      if (kind === "app" || kind === "main") { if (sdata()[kind] != null) await patchRow("wl_settings", settings(), { data: { ...sdata(), [kind]: null } }); return; }
      if (kind === "links") { for (const r of rowsOf("wl_links")) await delRow("wl_links", r); return; }
      if (kind === "cat") { const c = catRow(p); if (!c) return; for (const r of rowsOf("wl_category_items", i => i.category_id === c.id)) await delRow("wl_category_items", r); await delRow("wl_categories", c); return; }
      const tabs = kind === "collab" ? ["wl_collab_items", "wl_collab_people"] : [LIST[kind].t];
      for (const t of tabs) for (const r of rowsOf(t, r => kind !== "todo" || r.list === "todo")) await delRow(t, r);
    }
    async function patchSettings(fn) {
      for (let i = 0; i < 3; i++) {
        const s = settings();
        try { await patchRow("wl_settings", s, fn(s)); await saveCache(); return; }
        catch (e) { if (!e.conflict) throw e; await pullTables(); }
      }
      throw new Error("설정을 저장하지 못했습니다. 잠시 뒤 다시 시도합니다.");
    }

    /* ── 올리기 ── */
    async function putFile(r) {
      if (r.deleted) {
        if (!r.sha) { forget(r.path); return false; }
        const res = await rpc("delete_file", { p_path: r.path, p_base: r.sha });
        if (res && res.conflict) { mergeRemote(r, res.content || "", res.sha); return false; }
        if (files.get(r.path) === r && r.deleted) forget(r.path);
        return false;
      }
      const sent = r.text || "";
      if (sent.length > MAX_TEXT) { r.local = true; persist(r); toast(`3MB가 넘는 파일은 이 기기에만 둡니다: ${baseNameOf(r.path)}`, 6000); return false; }
      const res = await rpc("put_file", { p_path: r.path, p_content: sent, p_base: r.sha });
      if (res && res.conflict) { mergeRemote(r, res.content || "", res.sha); return !!(r.dirty && !r.conflict); }
      r.sha = res.sha; r.base = sent; r.dirty = (r.text || "") !== sent || r.deleted; persist(r);
      return false;
    }
    /* 표로 못 바꾸는 모양이 되면 그 글은 파일로 (내용은 그대로) */
    async function toFile(r, kind) {
      await patchSettings(s => ({ data: { ...(s.data || {}), asFile: [...new Set([...(((s.data || {}).asFile) || []), r.path])] } }));
      const [row] = await sb("GET", `/rest/v1/files?path=eq.${encodeURIComponent(r.path)}&select=sha,deleted_at`);
      r.sha = row && !row.deleted_at ? row.sha : null;
      const again = await putFile(r);
      await removeAll(kind, r.path);
      await saveCache();
      return again;
    }
    async function pushTable(r) {
      const kind = C.kindOf(r.path), sent = r.text || "";
      try {
        if (r.deleted) { await removeAll(kind, r.path); await saveCache(); if (files.get(r.path) === r && r.deleted) forget(r.path); return false; }
        const chk = C.check(kind, sent);
        if (!chk.ok) return await toFile(r, kind);
        await writeModel(kind, r.path, chk.model);
        await saveCache();
      } catch (e) {
        if (!e.conflict) throw e;
        await saveCache();
        await pullTables();          // 다른 기기가 먼저 고침: 받아서 합친 뒤 다시 올림
        return !!(r.dirty && !r.conflict);
      }
      const now = textOf(r.path) || "";
      const same = (r.text || "") === sent;
      Object.assign(r, { sha: vsha(now), base: now, dirty: !same, size: (same ? now : r.text || "").length });
      if (same) r.text = now;
      persist(r);
      return false;
    }
    async function push() {
      await loadCache();
      let again = false;
      const list = [...files.values()].filter(r => r.dirty && !r.local && !r.conflict);
      const tab = list.filter(r => isTable(r.path)), rest = list.filter(r => !isTable(r.path));
      await pMap(rest, 4, async r => { if (await putFile(r)) again = true; });
      for (const r of tab) if (await pushTable(r)) again = true;   // 표는 하나씩 (순서값·사람 id 가 섞이지 않게)
      await flushPersist();
      return again;
    }

    /* ── 옮기기: 이 사람의 브라우저에서. 처음엔 판 1(목록·메모)+2, 이미 판 1이면 판 2만 이어서 ── */
    async function migrate() {
      const me = ctx.device ? ctx.device() : "";
      const stamp = () => new Date().toISOString();
      let s = settings();
      const cur = ver();
      if (cur >= C.LATEST) return 0;
      const run = s && s.data && s.data.migrate;
      if (run && run.status === "running" && run.device !== me && Date.now() - Date.parse(run.at) < 10 * 60000) return 0;
      try {
        if (!s) await insertRows("wl_settings", [{ id: uuid(), mode: "files", data: { migrate: { status: "running", device: me, at: stamp() } } }]);
        else await patchRow("wl_settings", s, { data: { ...(s.data || {}), migrate: { ...((s.data || {}).migrate || {}), status: "running", device: me, at: stamp() } } });
      } catch (e) { if (e.conflict || e.status === 409) { await pullTables(); return 0; } throw e; }
      const kinds = Object.keys(C.KIND_V).filter(k => C.KIND_V[k] > cur);
      const tabs = [...new Set(kinds.flatMap(k => KIND_TABLES[k]))];
      const wipe = async () => {
        for (const t of tabs) for (const r of rowsOf(t)) await delRow(t, r);
        if (kinds.includes("app") && (sdata().app != null || sdata().main != null)) await patchRow("wl_settings", settings(), { data: { ...sdata(), app: null, main: null } });
      };
      await wipe();                                   // 전에 하다 멈춘 것이 있으면 치우고 다시
      const keep = [], plans = []; let bad = 0;
      const tryOne = (kind, p, r) => {
        if (!r || r.deleted || r.local || typeof r.text !== "string") { if (kind !== "links") keep.push(p); return; }
        const chk = C.check(kind, r.text);
        if (chk.ok) plans.push([kind, p, chk]); else { keep.push(p); bad++; }
      };
      for (const kind of kinds) {
        if (C.PATHS[kind]) tryOne(kind, C.PATHS[kind], files.get(C.PATHS[kind]));
        if (C.PATHS2[kind]) tryOne(kind, C.PATHS2[kind], files.get(C.PATHS2[kind]));
      }
      for (const r of files.values()) { const k = C.kindOf(r.path); if ((k === "note" || k === "cat") && kinds.includes(k) && !r.deleted) tryOne(k, r.path, r); }
      let diff = 0;
      try {
        for (const [kind, p, chk] of plans) await writeModel(kind, p, chk.model);
        for (const t of tabs) cache[t] = {};          // 서버에서 다시 받아 한 번 더 맞춰 봄
        await pullTables(true);
        for (const [, p, chk] of plans) if ((textOf(p) || "") !== chk.text) diff++;
      } catch (e) { if (!e.conflict) throw e; diff = -1; }
      if (diff) {
        await wipe().catch(() => { });
        s = settings();
        await patchRow("wl_settings", s, { data: { ...(s.data || {}), migrate: { ...((s.data || {}).migrate || {}), status: "failed", mismatches: Math.max(diff, 0), at: stamp() } } }).catch(() => { });
        await saveCache();
        return 0;
      }
      s = settings();
      const prev = cur ? (sdata().asFile || []) : [], m0 = cur ? ((sdata().migrate || {})) : {};
      await patchRow("wl_settings", s, { mode: "tables", data: { ...(s.data || {}), v: C.LATEST, asFile: [...new Set([...prev, ...keep])], migrate: { status: "done", mismatches: (cur ? m0.mismatches || 0 : 0) + bad, moved: (cur ? m0.moved || 0 : 0) + plans.length, at: stamp() } } });
      await saveCache();
      let changed = 0;
      for (const [, p, chk] of plans) {           // 이 기기 사본: 내용은 같고 빈 줄만 정리된 글
        const r = files.get(p);
        if (r.text !== chk.text || r.dirty || r.sha !== vsha(chk.text)) { Object.assign(r, { text: chk.text, base: chk.text, sha: vsha(chk.text), dirty: false, size: chk.text.length }); persist(r); changed++; }
      }
      return changed;
    }

    /* ── 처음 상태로 되돌리기 ── */
    async function resetRemote(uid) {
      await loadCache();
      const at = new Date().toISOString();
      for (const t of TABLES) if (t !== "wl_settings") await sb("PATCH", `/rest/v1/${t}?owner=eq.${uid}&deleted_at=is.null`, { deleted_at: at }, { Prefer: "return=minimal" });
      await sb("PATCH", `/rest/v1/files?owner=eq.${uid}&deleted_at=is.null`, { deleted_at: at, updated_at: at }, { Prefer: "return=minimal" });
      const s = settings();      // 다시 시작할 때 처음 글도 표로 가게: 파일로 둘 목록 비우기
      if (s) await sb("PATCH", `/rest/v1/wl_settings?id=eq.${s.id}`, { data: { ...(s.data || {}), asFile: [], app: null, main: null } }, { Prefer: "return=minimal" });
    }

    /* ── 지운 내용 살리기 ── */
    const pathOfHist = h => {
      if (h.tbl === "wl_notes") return C.notePath(h.row.folder, h.row.title);
      if (TABLE_KIND[h.tbl]) return C.PATHS[TABLE_KIND[h.tbl]];
      if (h.tbl === "wl_links") return C.PATHS2.links;
      if (h.tbl === "wl_categories") return C.catPath(h.row.name);
      if (h.tbl === "wl_category_items") { const c = cache.wl_categories[h.row.category_id]; return c ? C.catPath(c.name) : null; }
      return null;
    };
    const hist = {
      async list() {
        await loadCache();
        const a = await sb("GET", "/rest/v1/file_history?select=id,path,size,deleted,saved_at&order=saved_at.desc&limit=1000");
        let b = [];
        try { b = await sb("GET", "/rest/v1/wl_history?select=id,tbl,item_id,row,deleted,saved_at&order=saved_at.desc&limit=1000"); } catch (e) { if (e.offline) throw e; }
        const out = (a || []).filter(r => !isTable(r.path)).map(r => ({ ...r, id: "f" + r.id }));
        for (const h of b || []) { const p = pathOfHist(h); if (p && isTable(p)) out.push({ id: "w" + h.id, path: p, size: JSON.stringify(h.row).length, deleted: h.deleted && h.tbl === "wl_notes", saved_at: h.saved_at, h }); }
        return out.sort((x, y) => x.saved_at < y.saved_at ? 1 : -1);
      },
      async content(r) {
        if (r.id[0] === "f") { const [row] = await sb("GET", `/rest/v1/file_history?id=eq.${r.id.slice(1)}&select=content`); return (row && row.content) || ""; }
        const h = r.h, kind = C.kindOf(r.path);
        if (kind === "note") return h.row.body || "";
        const saved = cache[h.tbl][h.item_id];          // 그 항목만 그때 모습으로 바꿔 넣은 글
        cache[h.tbl][h.item_id] = { ...h.row, deleted_at: null };
        if (h.tbl === "wl_collab_items" && !cache.wl_collab_people[h.row.person_id]) cache.wl_collab_people[h.row.person_id] = { id: h.row.person_id, name: "?", sort: 1e9 };
        try { return textOf(r.path) || ""; }
        finally { if (saved) cache[h.tbl][h.item_id] = saved; else delete cache[h.tbl][h.item_id]; }
      },
      async restore(r) {
        if (r.id[0] === "f") return rpc("restore_file", { p_id: +r.id.slice(1) });
        return rpc("wl_restore", { p_id: +r.id.slice(1) });
      },
    };

    return {
      id: "db",
      idbName: "worklog-db",
      where: "서버",
      label: "Supabase (표)",
      maxText: MAX_TEXT,
      isLocalOnly,
      ready: () => true,
      firstDone: async () => !!(await metaGet("cursor")),
      pull, push, resetRemote,
      hasHistory: true, hist,
      mode: () => (cache ? mode() : "files"),
      isTable: p => !!cache && isTable(p),
    };
  };
})();
