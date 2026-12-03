/* 저장소: Supabase (직원용 기본)
   - files 표에 글 파일만 올린다 (3MB까지). 사진·PDF 등은 이 기기에만 둔다.
   - 이 기기 사본은 IndexedDB "worklog-sb" 에 둔다. 다른 저장소와 섞이지 않게 이름을 따로 쓴다.
   - host.js 가 넘겨주는 도구(ctx)만 쓴다. 화면·로그인·관리 기능은 여기서 다루지 않는다. */
(function () {
  "use strict";
  const TEXT_EXT = /\.(md|txt|csv|json|css|js|html?|svg|log|canvas|base)$/i;
  const MAX_TEXT = 3 * 1024 * 1024;
  window.WLStores = window.WLStores || {};
  window.WLStores.supabase = function (ctx) {
    const { files, persist, flushPersist, forget, metaGet, metaSet, mergeRemote, toast, sb, rpc, NFC, pMap, baseNameOf } = ctx;
    const isLocalOnly = p => p.split("/").some(s => s.startsWith(".")) || !TEXT_EXT.test(p);

    async function pull() {
      const cursor = (await metaGet("cursor")) || "";
      /* 거의 같은 때 저장된 줄을 놓치지 않도록 2분 겹쳐서 받는다 (같은 판은 건너뜀) */
      const since = cursor ? new Date(new Date(cursor).getTime() - 120000).toISOString() : "";
      let changed = 0, max = cursor, offset = 0, got = 0;
      for (; ;) {
        const q = `/rest/v1/files?select=path,content,sha,updated_at,deleted_at${since ? `&updated_at=gt.${encodeURIComponent(since)}` : "&deleted_at=is.null"}&order=updated_at.asc,path.asc&limit=500&offset=${offset}`;
        const rows = await sb("GET", q);
        for (const row of rows) {
          if (!max || row.updated_at > max) max = row.updated_at;
          changed += applyRow(row);
        }
        got += rows.length; ctx.progress(got);
        if (rows.length < 500) break;
        offset += 500;
      }
      await flushPersist();
      if (max) await metaSet("cursor", max);
      return { changed };
    }
    function applyRow(row) {
      const p = NFC(row.path);
      if (isLocalOnly(p)) return 0;
      const r = files.get(p);
      if (row.deleted_at) {
        if (!r || r.local || !r.sha) return 0;
        if (r.deleted || !r.dirty) { forget(p); return 1; }
        r.sha = null; r.base = null; persist(r); toast(`다른 기기에서 지운 파일을 이 기기 내용으로 다시 만듭니다: ${baseNameOf(p)}`);
        return 0;
      }
      const text = row.content || "";
      if (!r) {
        const n = { path: p, text, bin: false, sha: row.sha, base: text, dirty: false, deleted: false, size: text.length, mtime: Date.parse(row.updated_at) || Date.now(), loaded: true };
        files.set(p, n); persist(n); return 1;
      }
      if (r.sha === row.sha || r.conflict) return 0;
      if (!r.dirty) { Object.assign(r, { text, base: text, sha: row.sha, bin: false, deleted: false, size: text.length, mtime: Date.now(), loaded: true }); persist(r); return 1; }
      mergeRemote(r, text, row.sha);
      return 1;
    }
    /* 올릴 것을 올린다. 서버가 그 사이 바뀌어 합친 뒤 다시 올릴 것이 있으면 true */
    async function push() {
      let again = false;
      const list = [...files.values()].filter(r => r.dirty && !r.local && !r.conflict);
      await pMap(list, 4, async r => {
        if (r.deleted) {
          if (!r.sha) { forget(r.path); return; }
          const res = await rpc("delete_file", { p_path: r.path, p_base: r.sha });
          if (res && res.conflict) { mergeRemote(r, res.content || "", res.sha); return; }
          if (files.get(r.path) === r && r.deleted) forget(r.path);
          return;
        }
        const sent = r.text || "";
        if (sent.length > MAX_TEXT) { r.local = true; persist(r); toast(`3MB가 넘는 파일은 이 기기에만 둡니다: ${baseNameOf(r.path)}`, 6000); return; }
        const res = await rpc("put_file", { p_path: r.path, p_content: sent, p_base: r.sha });
        if (res && res.conflict) { mergeRemote(r, res.content || "", res.sha); if (r.dirty && !r.conflict) again = true; return; }
        r.sha = res.sha; r.base = sent; r.dirty = (r.text || "") !== sent || r.deleted; persist(r);
      });
      await flushPersist();
      return again;
    }
    /* 처음 상태로 되돌리기: 내 글 파일을 모두 지운 표시 (30일 동안 「지운 내용 살리기」에 남음) */
    async function resetRemote(uid) {
      const cur = Date.parse((await metaGet("cursor")) || "") || 0;
      const at = new Date(Math.max(Date.now(), cur + 1000)).toISOString();
      await sb("PATCH", `/rest/v1/files?owner=eq.${uid}&deleted_at=is.null`, { deleted_at: at, updated_at: at }, { Prefer: "return=minimal" });
    }
    return {
      id: "supabase",
      idbName: "worklog-sb",
      where: "서버",
      label: "Supabase",
      maxText: MAX_TEXT,
      isLocalOnly,
      ready: () => true,
      firstDone: async () => !!(await metaGet("cursor")),
      pull, push, resetRemote,
      hasHistory: true,
    };
  };
})();
