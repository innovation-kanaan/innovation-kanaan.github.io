/* 저장소: 깃허브 (시스템 관리자 본인 업무일지)
   - 비공개 저장소(기본 worklog-data)에 글 파일만 올린다. HTML·PDF·사진은 올리지 않는다
     (PDF·HTML은 옵시디언 볼트에, 사진은 구글 드라이브에).
   - 이 기기 사본은 IndexedDB "worklog-gh" 에 둔다. Supabase 사본("worklog-sb")과 섞이지 않는다.
   - 토큰은 이 기기 브라우저에만 저장한다 (Supabase에 올리지 않음). */
(function () {
  "use strict";
  const TEXT_EXT = /\.(md|txt|csv|json|css|js|svg|log|canvas|base)$/i;
  const HTML_EXT = /\.html?$/i;   // html 은 깃허브에 이미 있는 것만 받아서 보여 주고, 새로 올리지는 않는다 (볼트에만)
  const MAX_TEXT = 3 * 1024 * 1024;
  window.WLStores = window.WLStores || {};
  window.WLStores.github = function (ctx) {
    const { files, persist, flushPersist, forget, metaGet, metaSet, mergeRemote, addConflict, toast, NFC, pMap, baseNameOf, LS, Offline } = ctx;
    const isLocalOnly = p => p.split("/").some(s => s.startsWith(".")) || !(TEXT_EXT.test(p) || HTML_EXT.test(p));
    const cfg = () => LS.get("gh", null);
    const token = () => LS.get("ghtok", "");
    const utf8 = new TextDecoder("utf-8");

    async function gh(method, path, body, opt = {}) {
      let r;
      try {
        r = await fetch("https://api.github.com" + path, {
          method, cache: "no-store",
          headers: { Authorization: "Bearer " + token(), Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(body ? { "Content-Type": "application/json" } : {}) },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch { throw new Offline("인터넷 또는 깃허브에 연결할 수 없습니다"); }
      const exp = r.headers.get("github-authentication-token-expiration");
      if (exp) LS.set("ghtokExp", exp);
      if (opt.ok && opt.ok.includes(r.status)) return { status: r.status, data: r.status === 204 ? null : await r.json().catch(() => null) };
      if (!r.ok) {
        let msg = ""; try { msg = (await r.json()).message || ""; } catch { }
        const e = new Error(`깃허브 오류 ${r.status}: ${msg}`); e.status = r.status;
        if (r.status === 401) e.message = "깃허브 토큰이 맞지 않거나 만료되었습니다. 메뉴의 「깃허브 저장소 연결」에서 토큰을 다시 넣어 주세요.";
        if (r.status === 404) e.message = "깃허브 저장소를 찾지 못했습니다. 아이디·저장소 이름과 토큰 권한을 확인해 주세요.";
        if (r.status === 403 && /rate limit/i.test(msg)) e.message = "깃허브 사용 한도에 잠시 걸렸습니다. 몇 분 뒤 다시 동기화합니다.";
        throw e;
      }
      const data = r.status === 204 ? null : await r.json();
      return opt.ok ? { status: r.status, data } : data;
    }
    const R = () => { const c = cfg(); return `/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`; };
    const b64ToBytes = b => { const s = atob(b.replace(/\n/g, "")); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
    const fetchText = async sha => utf8.decode(b64ToBytes((await gh("GET", `${R()}/git/blobs/${sha}`)).content || ""));

    async function getHead() {
      const c = cfg();
      const r = await gh("GET", `${R()}/git/ref/heads/${encodeURIComponent(c.branch)}`, null, { ok: [404, 409] });
      return r.status === 404 || r.status === 409 ? null : r.data.object.sha;
    }
    async function ensureBranch() {
      const c = cfg();
      if (!c.branch) { const repo = await gh("GET", R()); c.branch = repo.default_branch || "main"; LS.set("gh", c); }
      const head = await getHead();
      if (!head) throw new Error("깃허브 저장소가 비어 있습니다. 먼저 내 업무일지를 옮겨 와야 합니다.");
      return head;
    }
    async function remoteTree(commitSha) {
      const c = await gh("GET", `${R()}/git/commits/${commitSha}`);
      const t = await gh("GET", `${R()}/git/trees/${c.tree.sha}?recursive=1`);
      if (t.truncated) throw new Error("깃허브 저장소 파일이 너무 많아 한 번에 받지 못했습니다.");
      const m = new Map();
      for (const e of t.tree) if (e.type === "blob") m.set(NFC(e.path), { sha: e.sha, size: e.size || 0, raw: e.path });
      return { tree: c.tree.sha, map: m };
    }

    async function pullAt(head) {
      /* htmlv: HTML 도 받게 바뀐 뒤 한 번은 같은 커밋이어도 전체를 다시 확인한다 */
      if ((await metaGet("head")) === head && (await metaGet("htmlv")) === "1") return { changed: 0 };
      const { map } = await remoteTree(head);
      let changed = 0; const fetchList = [], mergeList = [];
      for (const [p, e] of map) {
        if (isLocalOnly(p) || e.size > MAX_TEXT) continue;
        const r = files.get(p);
        if (!r) {
          const n = { path: p, text: null, bin: false, sha: e.sha, base: null, dirty: false, deleted: false, size: e.size, mtime: Date.now(), loaded: false };
          files.set(p, n); persist(n); changed++; fetchList.push(n);
          continue;
        }
        if (r.sha === e.sha || r.conflict || r.local) continue;
        if (!r.dirty) { r.sha = e.sha; r.size = e.size; r.mtime = Date.now(); r.text = r.base = null; r.loaded = false; fetchList.push(r); persist(r); changed++; }
        else mergeList.push([r, e]);
      }
      for (const [p, r] of [...files]) {
        if (r.local || map.has(p) || !r.sha) continue;
        if (r.dirty && !r.deleted) { r.sha = null; r.base = null; persist(r); toast(`다른 기기에서 지운 파일을 이 기기 내용으로 다시 만듭니다: ${baseNameOf(p)}`); }
        else { forget(p); changed++; }
      }
      let done = 0;
      await pMap(fetchList, 8, async r => {
        const t = await fetchText(r.sha); r.text = r.base = t; r.loaded = true; r.size = t.length; persist(r);
        ctx.progress(++done, fetchList.length);
      });
      for (const [r, e] of mergeList) { mergeRemote(r, await fetchText(e.sha), e.sha); changed++; }
      await flushPersist();
      await metaSet("head", head); await metaSet("htmlv", "1");
      return { changed };
    }
    async function pull() { return pullAt(await ensureBranch()); }

    /* 바뀐 파일을 커밋 하나로 올린다. 그 사이 다른 기기가 올렸으면 받아서 합친 뒤 다시 */
    async function push() {
      /* HTML 은 올리지 않는다: 새로 만든 것은 이 기기에만 두고, 이미 깃허브에 있던 것은 올릴 변경으로 치지 않는다 */
      for (const r of files.values()) if (r.dirty && !r.local && HTML_EXT.test(r.path)) { if (r.sha) r.dirty = false; else r.local = true; persist(r); }
      for (let attempt = 0; attempt < 3; attempt++) {
        const cur = [...files.values()].filter(r => r.dirty && !r.local && !r.conflict);
        if (!cur.length) return false;
        const head = await ensureBranch();
        if ((await metaGet("head")) !== head) { const res = await pullAt(head); if (res.changed) ctx.refreshApp(); continue; }
        const c = await gh("GET", `${R()}/git/commits/${head}`);
        const entries = [];
        for (const r of cur) {
          if (r.deleted) { if (r.sha) entries.push({ path: r.path, mode: "100644", type: "blob", sha: null }); continue; }
          if ((r.text || "").length > MAX_TEXT) { r.local = true; persist(r); toast(`3MB가 넘는 파일은 이 기기에만 둡니다: ${baseNameOf(r.path)}`, 6000); continue; }
          entries.push({ path: r.path, mode: "100644", type: "blob", content: r.text || "" });
        }
        if (!entries.length) { for (const r of cur) { if (r.deleted) forget(r.path); else if (!r.local) { r.dirty = false; persist(r); } } await flushPersist(); return false; }
        const tree = await gh("POST", `${R()}/git/trees`, { base_tree: c.tree.sha, tree: entries });
        const names = cur.map(r => baseNameOf(r.path).replace(/\.md$/i, ""));
        const msg = `[${ctx.device()}] ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` 외 ${names.length - 3}개` : ""}`;
        const commit = await gh("POST", `${R()}/git/commits`, { message: msg, tree: tree.sha, parents: [head] });
        const up = await gh("PATCH", `${R()}/git/refs/heads/${encodeURIComponent(cfg().branch)}`, { sha: commit.sha, force: false }, { ok: [422, 409] });
        if (up.status === 422 || up.status === 409) continue;
        const { map } = await remoteTree(commit.sha);
        const sent = new Map(entries.map(e => [e.path, e.content]));
        for (const r of cur) {
          if (r.deleted) { forget(r.path); continue; }
          const e = map.get(r.path); if (!e || !sent.has(r.path)) continue;
          const s = sent.get(r.path);
          r.sha = e.sha; r.base = s; r.dirty = (r.text || "") !== s; persist(r);
        }
        await flushPersist();
        await metaSet("head", commit.sha);
        return false;
      }
      throw new Error("다른 기기와 동시에 올리는 중이라 잠시 뒤 다시 시도합니다.");
    }

    /* 연결 확인: 저장소가 있고 쓰기 권한이 있는지 */
    async function check(c, tok) {
      const save = [LS.get("gh", null), LS.get("ghtok", "")];
      LS.set("gh", c); LS.set("ghtok", tok);
      try {
        const repo = await gh("GET", R());
        if (repo.permissions && repo.permissions.push === false) throw new Error("이 토큰으로는 저장소에 쓸 수 없습니다. 토큰의 Contents 권한을 「Read and write」로 해 주세요.");
        if (!c.branch) { c.branch = repo.default_branch || "main"; LS.set("gh", c); }
        return repo;
      } catch (e) { LS.set("gh", save[0]); LS.set("ghtok", save[1]); throw e; }
    }
    return {
      id: "github",
      idbName: "worklog-gh",
      where: "깃허브",
      label: "깃허브",
      maxText: MAX_TEXT,
      isLocalOnly,
      ready: () => !!(cfg() && cfg().owner && token()),
      firstDone: async () => !!(await metaGet("head")),
      pull, push, check,
      tokenExpires: () => { const e = Date.parse(LS.get("ghtokExp", "") || ""); return isNaN(e) ? 0 : e; },
      hasHistory: false,
    };
  };
  window.WLStores.githubConfigured = () => { try { const c = JSON.parse(localStorage.getItem("wl-gh") || "null"); return !!(c && c.owner && JSON.parse(localStorage.getItem("wl-ghtok") || '""')); } catch { return false; } };
})();
