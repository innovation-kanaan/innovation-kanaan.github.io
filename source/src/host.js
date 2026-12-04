/* 업무일지 웹앱 — 입구 (로그인·관리·공지·사진은 여기, 글 저장은 stores/ 폴더, 화면 목록은 screens.js)
   - 기기 안(IndexedDB)에 사본을 두고, 고친 내용은 먼저 기기에 저장한 뒤 저장소로 올린다.
   - 저장소: 직원 = Supabase(stores/supabase.js), 시스템 관리자 본인 = 깃허브(stores/github.js). 이 기기 사본도 따로 둔다.
   - 업무일지 앱(app.html)은 옵시디언 플러그인 때와 같은 방식(window.__worklogHost)으로 파일을 읽고 쓴다.
   - 로그인은 구글 계정만. 승인은 바로 위 관리자가 한다. 글만 올리고, 사진·파일은 이 기기에만 둔다. */
(function () {
  "use strict";
  const SB_URL = "https://tidzulhmfcsupzxoxicd.supabase.co";
  const SB_KEY = "sb_publishable_1zNQWX35yKqDx7MU3r3D9Q_ugZFWkI7";
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const NFC = p => String(p).normalize("NFC");
  const TEXT_EXT = /\.(md|txt|csv|json|css|js|html?|svg|log|canvas|base)$/i;
  /* 이 기기에만 두는 파일은 저장소마다 다르다 (stores/*.js). 저장소를 고르기 전에는 Supabase 규칙 */
  let store = null, screenId = "journal";
  const isLocalOnly = p => store ? store.isLocalOnly(p) : (p.split("/").some(s => s.startsWith(".")) || !TEXT_EXT.test(p));
  const MAX_TEXT = 3 * 1024 * 1024;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const deviceDefault = /iPhone/.test(navigator.userAgent) ? "아이폰" : isIOS ? "아이패드" : /Mac/.test(navigator.platform) ? "맥" : "PC";

  /* ---------------- 설정 ---------------- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem("wl-" + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("wl-" + k, JSON.stringify(v)); } catch { } },
    del(k) { try { localStorage.removeItem("wl-" + k); } catch { } },
  };
  let cfg = Object.assign({ vault: "IOS", device: deviceDefault }, LS.get("cfg", {}));
  let sess = LS.get("sess", null);       // {access_token, refresh_token, expires_at, uid, email}
  let profile = LS.get("profile", null); // 마지막으로 받은 내 프로필 (오프라인 시작용)

  /* 초대 링크로 들어오면 기억해 두었다가 로그인 뒤 쓴다 */
  (function () {
    const q = new URLSearchParams(location.search), inv = q.get("invite");
    if (inv) { LS.set("invite", inv); q.delete("invite"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); }
  })();

  /* ---------------- IndexedDB ---------------- */
  let dbp = null, IDB = "worklog-sb";   // 저장소를 고르면 그 저장소의 이름으로 (섞이지 않게)
  const IDB_ALL = ["worklog-sb", "worklog-gh", "worklog-db"];
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open(IDB, 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("files"); d.createObjectStore("meta"); d.createObjectStore("bin"); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function idb(store, mode, fn) {
    const d = await db();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store); let out;
      const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  const metaGet = k => idb("meta", "readonly", s => s.get(k));
  const metaSet = (k, v) => idb("meta", "readwrite", s => s.put(v, k));
  const binGet = k => idb("bin", "readonly", s => s.get(k));
  const binSet = (k, v) => idb("bin", "readwrite", s => s.put(v, k));

  /* 파일 기록: {path, text, bin, sha, base, dirty, deleted, size, mtime, loaded, conflict, local} */
  const files = new Map();
  const dirs = new Set();
  let saveQ = new Set(), saveT = null;
  function persist(rec) { saveQ.add(rec.path); clearTimeout(saveT); saveT = setTimeout(flushPersist, 300); }
  async function flushPersist() {
    const paths = [...saveQ]; saveQ.clear();
    if (!paths.length) return;
    await idb("files", "readwrite", s => { for (const p of paths) { const r = files.get(p); if (r) s.put(r, p); else s.delete(p); } });
  }
  async function loadLocal() {
    const all = await idb("files", "readonly", s => s.getAll());
    files.clear();
    for (const r of all || []) files.set(r.path, r);
    for (const d of (await metaGet("dirs")) || []) dirs.add(d);
  }

  /* ---------------- Supabase: 로그인 ---------------- */
  class Offline extends Error { constructor(m) { super(m || "인터넷에 연결할 수 없습니다"); this.offline = true; } }
  class AuthGone extends Error { constructor() { super("로그인이 끝났습니다. 다시 로그인해 주세요."); this.auth = true; } }
  function jwtClaims(t) {
    try { const b = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return JSON.parse(decodeURIComponent(escape(atob(b + "===".slice((b.length + 3) % 4))))); } catch { return {}; }
  }
  function setSession(at, rt, expiresIn) {
    const c = jwtClaims(at);
    sess = { access_token: at, refresh_token: rt, expires_at: Math.floor(Date.now() / 1000) + (+expiresIn || 3600), uid: c.sub, email: c.email || (sess && sess.email) || "" };
    LS.set("sess", sess);
  }
  let loginErr = "", pluginCode = "";
  (function readRedirect() {
    if (!location.hash || location.hash.length < 2) return;
    const h = new URLSearchParams(location.hash.slice(1));
    const forPlugin = LS.get("pluginLogin", 0) && sess; LS.del("pluginLogin");
    /* 「옵시디언 연결 코드」: 이 브라우저 로그인은 그대로 두고, 새로 받은 로그인을 옵시디언 전용 코드로 보여 준다 */
    if (h.get("access_token") && forPlugin) {
      if (jwtClaims(h.get("access_token")).sub === sess.uid) pluginCode = h.get("refresh_token") || "";
      else loginErr = "다른 구글 계정으로 로그인했습니다. 지금 쓰는 계정으로 다시 해 주세요.";
    }
    else if (h.get("access_token")) setSession(h.get("access_token"), h.get("refresh_token"), h.get("expires_in"));
    else if (h.get("error_description") || h.get("error")) loginErr = h.get("error_description") || h.get("error");
    else return;
    history.replaceState(null, "", location.pathname + location.search);
  })();
  function pluginLogin() {
    if (!confirm("옵시디언 플러그인 전용 연결 코드를 만듭니다.\n구글 로그인 화면이 한 번 더 나오면 지금 쓰는 계정을 고르세요. 이 브라우저의 로그인은 그대로 둡니다.")) return;
    LS.set("pluginLogin", 1); googleLogin();
  }
  function showPluginCode() {
    hideLayers(); $("#plugCode").value = pluginCode; $("#plug").hidden = false; pluginCode = "";
  }
  function googleLogin() {
    const back = location.origin + location.pathname;
    location.href = `${SB_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`;
  }
  let refreshing = null;
  async function refreshSession() {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      let r;
      try {
        r = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: sess.refresh_token }) });
      } catch { throw new Offline(); }
      if (!r.ok) {
        if (r.status >= 500) throw new Error("로그인 서버 오류 " + r.status);
        sess = null; LS.del("sess"); throw new AuthGone();
      }
      const j = await r.json(); setSession(j.access_token, j.refresh_token, j.expires_in);
    })();
    try { await refreshing; } finally { refreshing = null; }
  }
  async function accessToken() {
    if (!sess) throw new AuthGone();
    if (sess.expires_at * 1000 - 60000 < Date.now()) await refreshSession();
    return sess.access_token;
  }
  async function sb(method, path, body, extra = {}, retried) {
    const tok = await accessToken();
    let r;
    try {
      r = await fetch(SB_URL + path, {
        method, cache: "no-store",
        headers: { apikey: SB_KEY, Authorization: "Bearer " + tok, ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...extra },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch { throw new Offline(); }
    if (r.status === 401 && !retried) { await refreshSession(); return sb(method, path, body, extra, true); }
    const txt = await r.text();
    let data = null; try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
    if (!r.ok) {
      const msg = (data && (data.message || data.error_description || data.error)) || txt || "";
      const e = new Error(`서버 오류 ${r.status}: ${msg}`); e.status = r.status; e.msg = msg;
      if (r.status === 401) { sess = null; LS.del("sess"); throw new AuthGone(); }
      throw e;
    }
    return data;
  }
  const rpc = (name, args) => sb("POST", "/rest/v1/rpc/" + name, args || {});
  async function loadProfile() {
    const rows = await sb("GET", `/rest/v1/profiles?id=eq.${sess.uid}&select=*`);
    profile = rows && rows[0] || null;
    /* 직원은 속한 그룹의 화면 (관리 탭에서 고름). 아직 화면 기능 SQL 전이면 기본 화면 */
    if (profile && !profile.is_root && profile.status === "active") { try { profile.screen = await rpc("my_screen"); } catch (e) { if (e.offline) throw e; } }
    LS.set("profile", profile);
    try { I18N.refresh(); } catch { }
    return profile;
  }

  /* ---------------- 상태 표시 ---------------- */
  const state = { online: navigator.onLine, syncing: false, error: "", lastSync: LS.get("lastSync", 0), conflicts: [], ready: false };
  function pending() { let n = 0; for (const r of files.values()) if (r.dirty && !r.local) n++; return n; }
  function renderPill() {
    const el = $("#pill"); if (!el) return;
    const n = pending(), c = state.conflicts.length;
    const W = store ? store.where : "서버";
    let cls = "ok", txt = `${W} 저장 완료 ✓`;
    if (c) { cls = "warn"; txt = `충돌 ${c}건 · 눌러서 고르기`; }
    else if (state.syncing) { cls = "busy"; txt = "동기화 중…"; }
    else if (!state.online || state.error === "offline") { cls = "off"; txt = n ? `오프라인 · PC에 저장됨 ✓ · 대기 ${n}건` : "오프라인"; }
    else if (state.error) { cls = "err"; txt = n ? `동기화 오류 · PC에 저장됨 ✓ · 대기 ${n}건` : "동기화 오류"; }
    else if (n) { cls = "busy"; txt = `PC에 저장됨 ✓ · ${W} 전송 대기 ${n}건`; }
    el.className = "pill " + cls; el.textContent = txt;
    el.title = state.error && state.error !== "offline" ? state.error : (state.lastSync ? "마지막 동기화 " + new Date(state.lastSync).toLocaleString() : "");
  }
  function toast(msg, ms = 3500) { const t = $("#htoast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, ms); }

  /* ---------------- 파일 읽기/쓰기 (앱이 부름) ---------------- */
  const vfs = {
    stat(p) {
      p = NFC(p);
      const r = files.get(p);
      if (r && !r.deleted) return { type: "file", size: r.size || 0, mtime: r.mtime || 0 };
      if (!p || dirs.has(p)) return { type: "folder" };
      const pre = p + "/";
      for (const [k, v] of files) if (!v.deleted && k.startsWith(pre)) return { type: "folder" };
      return null;
    },
    list(dir) {
      dir = NFC(dir); const pre = dir ? dir + "/" : ""; const fo = new Set(), fi = new Set();
      for (const [k, v] of files) {
        if (v.deleted || !k.startsWith(pre)) continue;
        const rest = k.slice(pre.length), i = rest.indexOf("/");
        if (i < 0) fi.add(rest); else fo.add(rest.slice(0, i));
      }
      for (const d of dirs) if (d.startsWith(pre)) { const rest = d.slice(pre.length); if (rest) fo.add(rest.split("/")[0]); }
      return { folders: [...fo], files: [...fi] };
    },
    async readText(p) {
      p = NFC(p); const r = files.get(p);
      if (!r || r.deleted) throw domErr("NotFoundError", "파일 없음: " + p);
      if (r.text != null) return r.text;
      if (r.bin) return utf8.decode(await vfs.readBin(p));
      return "";
    },
    async readBin(p) {
      p = NFC(p); const r = files.get(p);
      if (!r || r.deleted) throw domErr("NotFoundError", "파일 없음: " + p);
      if (r.text != null && !r.bin) return new TextEncoder().encode(r.text);
      const key = r.sha || ("local:" + p);
      const b = (await binGet("local:" + p)) || (await binGet(key));
      if (b) return b;
      if (r.drive && driveReady()) {
        if (driveValid()) { try { return await driveDownload(p); } catch (e) { if (!e.needDrive) throw e; } }
        drive.need.add(p); renderDrive(); throw domErr("NotReadableError", "드라이브 연결 필요: " + p);
      }
      return new Uint8Array(0);
    },
    writeText(p, text) {
      p = NFC(p);
      let r = files.get(p);
      if (!r) { r = { path: p, text: null, bin: false, sha: null, base: null, dirty: false, deleted: false, size: 0, mtime: 0, loaded: true }; files.set(p, r); }
      if (!r.deleted && r.text === text && !r.bin) return;
      r.text = text; r.bin = false; r.deleted = false; r.size = text.length; r.mtime = Date.now(); r.loaded = true;
      r.local = isLocalOnly(p);
      r.dirty = r.local ? false : (r.sha ? text !== r.base : true);
      persist(r); renderPill(); scheduleSync();
    },
    async writeBin(p, bytes) {
      p = NFC(p);
      let r = files.get(p) || { path: p, sha: null, base: null };
      Object.assign(r, { text: null, bin: true, deleted: false, size: bytes.length, mtime: Date.now(), loaded: true, local: isLocalOnly(p), dirty: !isLocalOnly(p) });
      files.set(p, r); await binSet("local:" + p, bytes); r.newBin = true; delete r.drive;
      persist(r); renderPill(); scheduleSync();
      if (driveReady() && IMG.test(p) && !p.split("/").some(s => s.startsWith("."))) { drive.q.add(p); driveSave(); renderDrive(); setTimeout(drivePump, 50); }
    },
    remove(p, recursive) {
      p = NFC(p);
      const hit = [];
      const r = files.get(p); if (r && !r.deleted) hit.push(r);
      if (recursive) for (const [k, v] of files) if (k.startsWith(p + "/") && !v.deleted) hit.push(v);
      for (const d of [...dirs]) if (d === p || d.startsWith(p + "/")) dirs.delete(d);
      metaSet("dirs", [...dirs]);
      for (const x of hit) {
        if (x.drive) { drive.del.add(x.drive); drive.q.delete(x.path); driveSave(); setTimeout(drivePump, 50); }
        if (!x.sha || x.local) files.delete(x.path), saveQ.add(x.path);
        else { x.deleted = true; x.dirty = true; x.text = null; }
        persist(x);
      }
      renderPill(); scheduleSync();
    },
    mkdir(p) { p = NFC(p); if (p) { dirs.add(p); metaSet("dirs", [...dirs]); } },
  };
  function domErr(name, msg) { const e = new Error(msg || name); e.name = name; return e; }
  const baseName = p => p.split("/").pop();

  class FileH {
    constructor(path) { this.kind = "file"; this._p = path; this.name = baseName(path); }
    async getFile() {
      const p = this._p, st = vfs.stat(p) || {};
      return {
        name: this.name, size: st.size || 0, lastModified: st.mtime || 0, type: "",
        text: () => vfs.readText(p),
        arrayBuffer: async () => { const u = await vfs.readBin(p); return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength); },
      };
    }
    async createWritable() {
      const p = this._p; let parts = [], bin = false;
      return {
        write: async d => {
          // 앱은 iframe 안이라 Blob·ArrayBuffer가 다른 창 것: instanceof 대신 모양으로 구분
          const tag = Object.prototype.toString.call(d);
          const isBlob = !!d && typeof d === "object" && typeof d.arrayBuffer === "function" && typeof d.size === "number";
          if (d && typeof d === "object" && "data" in d && !isBlob) { d = d.data; }
          const tag2 = Object.prototype.toString.call(d), isBlob2 = !!d && typeof d === "object" && typeof d.arrayBuffer === "function" && typeof d.size === "number";
          if (typeof d === "string") parts.push(d);
          else if (isBlob2) { bin = true; parts.push(new Uint8Array(await d.arrayBuffer())); }
          else if (tag2 === "[object ArrayBuffer]") { bin = true; parts.push(new Uint8Array(d)); }
          else if (ArrayBuffer.isView(d) || (d && d.buffer && typeof d.byteLength === "number")) { bin = true; parts.push(new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); }
          else if (d != null) throw new Error("알 수 없는 쓰기 형식: " + tag);
        },
        close: async () => {
          if (!bin) return vfs.writeText(p, parts.join(""));
          const enc = new TextEncoder(), chunks = parts.map(x => typeof x === "string" ? enc.encode(x) : x);
          const out = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0)); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
          if (!TEXT_EXT.test(p)) return vfs.writeBin(p, out);
          return vfs.writeText(p, utf8.decode(out));
        },
        abort: async () => { parts = []; },
      };
    }
    async queryPermission() { return "granted"; }
    async requestPermission() { return "granted"; }
    async isSameEntry(o) { return !!o && o._p === this._p; }
  }
  class DirH {
    constructor(path, name) { this.kind = "directory"; this._p = path; this.name = name || baseName(path); }
    _c(n) { return NFC(this._p ? this._p + "/" + n : n); }
    async getDirectoryHandle(n, o = {}) {
      const p = this._c(n), st = vfs.stat(p);
      if (st && st.type === "folder") return new DirH(p);
      if (st) throw domErr("TypeMismatchError");
      if (o.create) { vfs.mkdir(p); return new DirH(p); }
      throw domErr("NotFoundError", "폴더 없음: " + p);
    }
    async getFileHandle(n, o = {}) {
      const p = this._c(n), st = vfs.stat(p);
      if (st && st.type === "file") return new FileH(p);
      if (st) throw domErr("TypeMismatchError");
      if (o.create) { vfs.writeText(p, ""); return new FileH(p); }
      throw domErr("NotFoundError", "파일 없음: " + p);
    }
    async *entries() {
      const l = vfs.list(this._p);
      for (const f of l.folders) yield [f, new DirH(this._c(f))];
      for (const f of l.files) yield [f, new FileH(this._c(f))];
    }
    async *keys() { for await (const [n] of this.entries()) yield n; }
    async *values() { for await (const [, h] of this.entries()) yield h; }
    [Symbol.asyncIterator]() { return this.entries(); }
    async removeEntry(n, o = {}) {
      const p = this._c(n), st = vfs.stat(p);
      if (!st) throw domErr("NotFoundError");
      vfs.remove(p, st.type === "folder" ? !!o.recursive || true : false);
    }
    async resolve(h) { if (!h || !h._p.startsWith(this._p)) return null; return h._p.slice(this._p ? this._p.length + 1 : 0).split("/"); }
    async queryPermission() { return "granted"; }
    async requestPermission() { return "granted"; }
    async isSameEntry(o) { return !!o && o._p === this._p; }
  }

  /* ---------------- 동기화 ---------------- */
  const utf8 = new TextDecoder("utf-8");
  let syncT = null, syncAgain = false;
  function scheduleSync(ms = 2500) { clearTimeout(syncT); syncT = setTimeout(() => sync(), ms); }
  async function pMap(list, n, fn) { let i = 0; const run = async () => { while (i < list.length) { const k = i++; await fn(list[k], k); } }; await Promise.all(Array.from({ length: Math.min(n, list.length) }, run)); }
  const baseNameOf = p => p.split("/").pop();

  /* 서버 내용(remote, sha)과 이 기기의 변경을 합친다. 같은 줄이 둘 다 바뀌었으면 고르기 창으로 */
  function mergeRemote(r, remote, sha) {
    if (r.deleted) {
      if (remote === (r.base || "")) { r.sha = sha; persist(r); return; }
      addConflict({ kind: "deledit", path: r.path, remote, sha });
      return;
    }
    const base = (r.base == null ? "" : r.base).split("\n"), local = (r.text || "").split("\n"), rem = remote.split("\n");
    const m = WLDiff.merge3(base, local, rem);
    if (m.conflicts.length) { addConflict({ kind: "text", path: r.path, remote, sha, lines: m.lines, conflicts: m.conflicts }); return; }
    const merged = m.lines.join("\n");
    r.text = merged; r.base = remote; r.sha = sha; r.dirty = merged !== remote; r.size = merged.length; r.mtime = Date.now(); persist(r);
  }

  let progressCb = null;
  function addConflict(c) {
    const r = files.get(c.path); if (r) { r.conflict = true; persist(r); }
    state.conflicts = state.conflicts.filter(x => x.path !== c.path).concat(c);
    metaSet("conflicts", state.conflicts);
  }

  /* 저장소(stores/*.js)에 넘겨주는 도구 */
  function forget(p) { files.delete(p); persist({ path: p }); }
  const storeCtx = () => ({
    files, persist, flushPersist, forget, metaGet, metaSet, mergeRemote, addConflict, toast, sb, rpc, NFC, pMap, baseNameOf, LS, Offline,
    progress: (n, total) => { if (progressCb) progressCb(n, total); },
    refreshApp: () => refreshApp(), device: () => cfg.device,
  });
  /* 프로필을 받은 뒤 화면과 저장소를 고른다. 이 기기 사본(IndexedDB)도 저장소마다 따로 */
  function chooseScreen() {
    const ghReady = !!(window.WLStores && WLStores.githubConfigured && WLStores.githubConfigured());
    screenId = WLScreens.pick(profile, ghReady);
    const sc = WLScreens.list[screenId];
    const nextIdb = WLStores[sc.store](storeCtx());
    if (store && store.idbName !== nextIdb.idbName) { try { if (dbp) dbp.then(d => d.close()); } catch { } dbp = null; }
    store = nextIdb; IDB = store.idbName;
    return sc;
  }

  async function sync(opts = {}) {
    if (!sess || !profile || profile.status !== "active" || !store || !store.ready()) return;
    if (state.syncing) { syncAgain = true; return; }
    state.syncing = true; state.error = ""; renderPill();
    try {
      const res = await store.pull();
      for (let i = 0; i < 3 && await store.push(); i++);
      if (driveValid()) drivePump();
      state.online = true; state.lastSync = Date.now(); LS.set("lastSync", state.lastSync);
      if (res.changed && state.ready) refreshApp();
      if (state.conflicts.length && state.ready) refreshApp();
      if (opts.loud) toast("동기화했습니다");
    } catch (e) {
      console.warn("sync", e);
      if (e.offline) { state.error = "offline"; state.online = false; }
      else if (e.auth) { state.error = e.message; showLogin(e.message); }
      else { state.error = e.message; if (opts.loud || e.status === 401) toast(e.message, 6000); }
    } finally {
      state.syncing = false; renderPill();
      if (syncAgain) { syncAgain = false; scheduleSync(500); }
    }
  }
  function refreshApp(o) { try { const w = $("#app").contentWindow; if (w && w.__worklogRefresh) w.__worklogRefresh(o); } catch { } }

  /* ---------------- 충돌 고르기 창 ---------------- */
  function openConflicts() {
    if (!state.conflicts.length) return;
    const box = $("#conf .body");
    box.innerHTML = state.conflicts.map((c, ci) => {
      const name = esc(c.path);
      if (c.kind === "deledit") return `<section data-ci="${ci}"><h3>${name}</h3><p class="note">이 기기에서는 지웠는데, 다른 곳에서 내용이 바뀌었습니다. 서버 쪽 파일은 그대로 둡니다.</p><label class="row del"><input type="checkbox" data-k="delfile"> 그래도 이 파일 지우기</label></section>`;
      if (c.kind === "bin") return `<section data-ci="${ci}"><h3>${name}</h3><p class="note">사진·파일이 양쪽에서 바뀌었습니다. 서버 쪽을 그대로 둡니다.</p><label class="row add"><input type="checkbox" data-k="keepbin"> 이 기기의 파일로 바꾸기</label></section>`;
      return `<section data-ci="${ci}"><h3>${name}</h3>` + c.conflicts.map((k, ki) => `
        <div class="hunk"><div class="remote">${k.remote.map(l => `<div>${esc(l) || "&nbsp;"}</div>`).join("") || '<div class="muted">(서버 쪽은 비어 있음)</div>'}</div>
        ${k.add.map((l, j) => `<label class="row add"><input type="checkbox" data-k="add" data-ki="${ki}" data-j="${j}"> <b>살리기</b> ${esc(l) || "(빈 줄)"}</label>`).join("")}
        ${k.del.map((l, j) => `<label class="row del"><input type="checkbox" data-k="del" data-ki="${ki}" data-j="${j}"> <b>지우기</b> ${esc(l) || "(빈 줄)"}</label>`).join("")}
        </div>`).join("") + `</section>`;
    }).join("");
    $("#conf").hidden = false;
  }
  function applyConflicts() {
    const secs = [...document.querySelectorAll("#conf section")];
    for (const sec of secs) {
      const c = state.conflicts[+sec.dataset.ci], r = files.get(c.path);
      const on = sel => [...sec.querySelectorAll(sel)];
      if (c.kind === "deledit") {
        const del = on('[data-k="delfile"]')[0].checked;
        if (r) { if (del) { r.deleted = true; r.dirty = true; } else { r.deleted = false; r.text = r.base = c.remote; r.dirty = false; } r.sha = c.sha; r.conflict = false; persist(r); }
      } else if (c.kind === "bin") {
        const keep = on('[data-k="keepbin"]')[0].checked;
        if (r) { r.sha = c.sha; r.dirty = keep; r.conflict = false; persist(r); }
      } else {
        const pick = c.conflicts.map(k => ({ add: k.add.map(() => false), del: k.del.map(() => false) }));
        for (const i of on("input:checked")) pick[+i.dataset.ki][i.dataset.k][+i.dataset.j] = true;
        const text = WLDiff.resolveConflicts(c.lines, c.conflicts, pick).join("\n");
        if (r) { r.text = text; r.base = c.remote; r.sha = c.sha; r.dirty = text !== c.remote; r.deleted = false; r.conflict = false; r.mtime = Date.now(); persist(r); }
      }
    }
    state.conflicts = []; metaSet("conflicts", []);
    $("#conf").hidden = true; renderPill(); refreshApp(); scheduleSync(300);
    toast("고른 내용으로 정리했습니다");
  }

  /* ---------------- 가져오기: 맥 크롬 볼트 / 깃허브 (글 파일만 복사, 원본은 그대로) ---------------- */
  const canVault = !!window.showDirectoryPicker && !isIOS;
  async function pickVault() {
    let h = await metaGet("vaultHandle");
    if (h) {
      try { if ((await h.queryPermission({ mode: "readwrite" })) === "granted" || (await h.requestPermission({ mode: "readwrite" })) === "granted") return h; } catch { }
    }
    h = await window.showDirectoryPicker({ id: "worklog-vault", mode: "readwrite" });
    await metaSet("vaultHandle", h);
    return h;
  }
  async function walkVault(dir, pre, out) {
    for await (const [n, h] of dir.entries()) {
      if (n.startsWith(".")) continue;
      const p = pre + n;
      if (h.kind === "directory") await walkVault(h, p + "/", out); else out.push([NFC(p), h]);
    }
    return out;
  }
  /* 같은 내용이면 건너뛰고, 다르거나 없으면 이 기기에 쓰고 올린다 */
  function importText(p, t) {
    const r = files.get(p);
    if (r && !r.deleted && r.text === t) return false;
    vfs.writeText(p, t); return true;
  }
  async function vaultUpload() {
    const root = await pickVault();
    toast("볼트 파일 목록을 읽는 중…", 60000);
    const all = (await walkVault(root, "", [])).filter(([p]) => !isLocalOnly(p));
    if (!confirm(`볼트 "${root.name}"의 글 파일 ${all.length}개를 ${store.label}(으)로 복사합니다.\n같은 이름의 파일은 볼트 내용으로 바뀝니다. 사진·PDF${store.id === "github" ? "·HTML" : ""}은 복사하지 않습니다.\n\n계속할까요?`)) { $("#htoast").hidden = true; return; }
    let n = 0, i = 0;
    for (const [p, h] of all) { const f = await h.getFile(); if (f.size <= store.maxText && importText(p, await f.text())) n++; if (++i % 25 === 0) toast(`읽는 중 ${i}/${all.length}`, 60000); }
    await flushPersist(); await sync();
    toast(`볼트에서 ${n}개를 복사했습니다`, 6000);
    reloadApp();
  }
  async function vaultBackup() {
    if (pending()) await sync();
    const root = await pickVault();
    toast("볼트와 비교하는 중…", 60000);
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    let wrote = 0, same = 0; const fail = [];
    const getDir = async (base, parts, create) => { let d = base; for (const x of parts) d = await d.getDirectoryHandle(x, { create }); return d; };
    const list = [...files.values()].filter(r => !r.deleted && !r.local && !r.conflict);
    let i = 0;
    for (const r of list) {
      i++; if (i % 25 === 0) toast(`볼트와 비교하는 중 ${i}/${list.length}`, 60000);
      try {
        const parts = r.path.split("/"), name = parts.pop();
        const newBytes = new TextEncoder().encode(r.text || "");
        let dir = null, old = null;
        try { dir = await getDir(root, parts, false); old = await (await dir.getFileHandle(name)).getFile(); } catch { }
        if (old && old.size === newBytes.length) {
          const ob = new Uint8Array(await old.arrayBuffer());
          if (ob.every((v, k) => v === newBytes[k])) { same++; continue; }
        }
        if (old) {
          const bdir = await getDir(root, [".업무일지-백업", today, ...parts], true);
          const w0 = await (await bdir.getFileHandle(name, { create: true })).createWritable(); await w0.write(await old.arrayBuffer()); await w0.close();
        }
        if (!dir) dir = await getDir(root, parts, true);
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(newBytes); await w.close();
        wrote++;
      } catch (e) { console.warn(r.path, e); fail.push(r.path); }
    }
    toast(`볼트로 백업: ${wrote}개 바꿈 · ${same}개 같음${fail.length ? ` · 실패 ${fail.length}개` : ""}${wrote ? " · 원래 파일은 .업무일지-백업에 보관" : ""}`, 8000);
  }
  async function githubImport(owner, repo, tok) {
    const gh = async p => {
      let r; try { r = await fetch("https://api.github.com" + p, { cache: "no-store", headers: { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json" } }); } catch { throw new Offline(); }
      if (!r.ok) { const e = new Error(r.status === 401 ? "토큰이 맞지 않거나 만료되었습니다." : r.status === 404 ? "저장소를 찾지 못했습니다. 아이디·저장소 이름과 토큰 권한을 확인해 주세요." : "깃허브 오류 " + r.status); throw e; }
      return r.json();
    };
    const R = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const info = await gh(R);
    const ref = await gh(`${R}/git/ref/heads/${encodeURIComponent(info.default_branch || "main")}`);
    const c = await gh(`${R}/git/commits/${ref.object.sha}`);
    const t = await gh(`${R}/git/trees/${c.tree.sha}?recursive=1`);
    const list = t.tree.filter(e => e.type === "blob" && !isLocalOnly(NFC(e.path)) && (e.size || 0) <= MAX_TEXT);
    const msg = $("#impMsg"); let done = 0, n = 0;
    await pMap(list, 6, async e => {
      const b = await gh(`${R}/git/blobs/${e.sha}`);
      const s = atob((b.content || "").replace(/\n/g, "")), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      if (importText(NFC(e.path), utf8.decode(u))) n++;
      done++; msg.textContent = `깃허브에서 읽는 중 ${done}/${list.length}`;
    });
    await flushPersist();
    msg.textContent = `${n}개를 Supabase로 올리는 중…`;
    await sync();
    return { total: list.length, changed: n };
  }

  /* ---------------- 화면: 로그인, 승인 대기, 메뉴, 팀 관리 ---------------- */
  function hideLayers() { for (const id of ["#team", "#notice"]) if (!$(id).classList.contains("page")) $(id).hidden = true; for (const id of ["#login", "#gate", "#menu", "#imp", "#onb", "#tut", "#set", "#hist", "#plug", "#inst"]) $(id).hidden = true; if ($("#ghc")) $("#ghc").hidden = true; }
  /* 초대 링크가 살아 있는지 (로그인 전이라 공개 키로만 묻는다). true/false, 모르면 null */
  async function inviteOk(code) {
    try {
      const r = await fetch(SB_URL + "/rest/v1/rpc/invite_ok", { method: "POST", cache: "no-store", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ invite_code: code }) });
      if (!r.ok) return null;
      return (await r.json()) === true;
    } catch { return null; }
  }
  const INV_DEAD = "초대 링크가 만료되었거나 이미 쓰였습니다. 관리자에게 새 링크를 받아 주세요.";
  let invChecked = "";
  function showLogin(msg) {
    hideLayers(); $("#boot").hidden = true;
    $("#login").hidden = false;
    $("#loginMsg").textContent = msg || loginErr || "";
    const code = LS.get("invite", ""), inv = !!code;
    $("#loginInvite").hidden = !inv;
    $("#loginOnly").hidden = inv;          // 초대 링크로 온 사람에게는 「소용없습니다」 대신 초대 안내
    $("#loginInvAsk").hidden = inv;
    if (inv) $("#loginInvBox").hidden = true;
    if (inv && invChecked !== code) {       // 없는·만료된 초대 링크면 초대 안내를 지우고 알려 줌
      invChecked = code;
      inviteOk(code).then(ok => { if (ok === false && LS.get("invite", "") === code) { LS.del("invite"); showLogin(INV_DEAD); } });
    }
    const picked = !!LS.get("lang", "");   // 언어를 먼저 고르고(이 기기에 기억) 그다음 안내·로그인 버튼
    $("#loginLangStep").hidden = picked;
    $("#loginStep").hidden = !picked;
  }
  async function loginInvite() {
    const c = inviteFromText($("#loginInv").value);
    if (!c) { toast("초대 링크나 코드를 그대로 붙여 넣어 주세요", 5000); return; }
    const ok = await inviteOk(c);
    if (ok === false) { $("#loginMsg").textContent = INV_DEAD; return; }
    LS.set("invite", c); invChecked = c; $("#loginInv").value = "";
    showLogin("");
  }
  function pickLoginLang(l) {
    LS.set("lang", l); LS.set("langFresh", true);
    try { I18N.refresh(); } catch { }
    showLogin($("#loginMsg").textContent);
  }
  /* 언어를 고른 뒤: 홈 화면에 추가(PC는 앱 설치)를 권한다. 좋은 점·안 하면 불편한 점, PC는 브라우저 탭으로 쓸 때 좋은 점도 */
  const isStandalone = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const isAndroid = /Android/i.test(navigator.userAgent);
  const isPhone = isIOS || isAndroid;
  let installEv = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEv = e; const b = $("#instNow"); if (b) b.hidden = false; });
  const li = a => a.map(x => `<li>${esc(x)}</li>`).join("");
  function showInstall() {
    hideLayers(); $("#boot").hidden = true;
    $("#instTitle").textContent = isPhone ? "홈 화면에 추가하기를 권합니다" : "앱으로 설치하기를 권합니다";
    $("#instHow").textContent = isIOS
      ? (/CriOS/.test(navigator.userAgent) ? "크롬 주소창 오른쪽의 공유 버튼(⬆) → 「홈 화면에 추가」 → 「추가」" : "아래쪽(아이패드는 위쪽) 공유 버튼(⬆) → 「홈 화면에 추가」 → 「추가」")
      : isAndroid ? "크롬 오른쪽 위 메뉴(⋮) → 「홈 화면에 추가」 또는 「앱 설치」 → 「설치」"
      : "크롬 주소창 오른쪽의 설치 아이콘(⊕), 또는 메뉴(⋮) → 「저장 및 공유」 → 「앱 설치」";
    $("#instGood").innerHTML = li(isPhone
      ? ["홈 화면 아이콘을 누르면 앱처럼 바로 열립니다.", "주소창 없이 화면 전체를 씁니다.", "인터넷이 약한 곳에서도 더 빨리, 안정적으로 열립니다."]
      : ["바탕화면·작업 표시줄(맥은 Dock)의 아이콘으로 바로 열립니다.", "다른 탭에 섞이지 않고 따로 된 창으로 열립니다.", "인터넷이 약한 곳에서도 더 빨리, 안정적으로 열립니다."]);
    $("#instWhy").innerHTML = li(isPhone
      ? ["브라우저 탭으로 열려서 주소창 때문에 화면이 좁고, 탭을 닫으면 다시 찾기 번거롭습니다."].concat(isIOS ? ["아이폰·아이패드는 홈 화면 앱과 브라우저가 저장 공간을 따로 씁니다. 나중에 추가하면 로그인과 이 기기에 저장된 내용을 처음부터 다시 받아야 합니다."] : [])
      : ["여러 탭 사이에 섞여서, 탭을 닫으면 다시 찾기 번거롭습니다."]);
    $("#instTabBox").hidden = isPhone;
    $("#instTab").innerHTML = li(["메일·자료 같은 다른 탭과 나란히 두고, 탭으로 빠르게 오갈 수 있습니다.", "PC는 설치한 앱과 브라우저가 같은 로그인과 내용을 쓰므로, 나중에 설치해도 그대로 이어집니다."]);
    $("#instAfterIOS").hidden = !isIOS;
    $("#instNow").hidden = !installEv;
    $("#instAfter").hidden = true; $("#instMain").hidden = false;
    $("#inst").hidden = false;
  }
  async function installNow() {
    if (!installEv) return;
    installEv.prompt();
    try { const r = await installEv.userChoice; if (r && r.outcome === "accepted") installDone(); } catch { }
    installEv = null; $("#instNow").hidden = true;
  }
  function installDone() { $("#instMain").hidden = true; $("#instAfter").hidden = false; }
  function installSkip() { $("#inst").hidden = true; openTutorial(); }
  /* 홈 화면 앱(아이폰)은 초대 링크를 모르므로: 승인 대기 전 화면에서 초대 링크·코드를 붙여 넣게 */
  function inviteFromText(s) { s = String(s || "").trim(); const m = s.match(/[?&]invite=([0-9a-f]{8,})/i) || s.match(/^([0-9a-f]{16,})$/i); return m ? m[1] : ""; }
  async function pasteInvite() {
    const c = inviteFromText($("#gateInv").value);
    if (!c) { toast("초대 링크나 코드를 그대로 붙여 넣어 주세요", 5000); return; }
    LS.set("invite", c); await gate();
  }
  async function showGate() {
    hideLayers(); $("#boot").hidden = true;
    const p = profile || {};
    let html = "";
    if (p.status === "disabled") html = `<h2>사용이 중지된 계정입니다</h2><p class="note">관리자에게 문의해 주세요.</p>`;
    else if (p.manager_id) {
      let mgr = "";
      try { const rows = await sb("GET", `/rest/v1/profiles?id=eq.${p.manager_id}&select=name,email`); mgr = rows[0] ? (rows[0].name || rows[0].email) : ""; } catch { }
      html = `<h2>승인을 기다리고 있습니다</h2><p class="note">${mgr ? `<b>${esc(mgr)}</b>님이` : "관리자가"} 승인하면 바로 쓸 수 있습니다. 승인된 뒤 「다시 확인」을 눌러 주세요.</p>`;
    } else html = `<h2>초대 링크가 필요합니다</h2><p class="note">관리자에게 받은 초대 링크나 코드를 아래에 붙여 넣어 주세요.</p><input type="text" id="gateInv" placeholder="초대 링크 또는 코드" autocomplete="off"><div class="btns" style="margin-top:8px"><button class="pri" type="button" id="gateInvGo">확인</button></div>`;
    $("#gateBody").innerHTML = html + `<p class="muted">${esc(sess && sess.email || p.email || "")}</p>`;
    const gi = $("#gateInvGo"); if (gi) gi.onclick = pasteInvite;
    $("#gate").hidden = false;
  }
  /* 이 브라우저에 남은 다른 사람의 기록 지우기: 사본·폴더 허락·드라이브 연결·화면 상태 (기기 이름과 지금 로그인은 남김) */
  async function wipeLocal(keep = ["sess", "cfg", "invite", "owner", "lang", "langFresh"]) {
    try { for (const k of Object.keys(localStorage)) if ((k.startsWith("wl-") && !keep.includes(k.slice(3))) || k.startsWith("worklog-")) localStorage.removeItem(k); } catch { }
    try { if (dbp) { const d = await dbp; d.close(); dbp = null; } } catch { dbp = null; }
    const del = n => new Promise(res => { try { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch { res(); } });
    for (const n of IDB_ALL) await del(n);
    await del("worklog-app"); await del("worklog-drafts");
    files.clear(); dirs.clear(); drive.tok = null; drive.q.clear(); drive.del.clear();
    profile = null; state.lastSync = 0;
  }
  async function gate() {
    $("#boot").hidden = false; $("#bootMsg").textContent = "로그인 확인 중…";
    if (sess) { const o = LS.get("owner", null); if (o && o !== sess.uid) await wipeLocal(); LS.set("owner", sess.uid); }
    try {
      await loadProfile();
      const inv = LS.get("invite", "");
      if (profile && profile.status === "pending" && !profile.manager_id && inv && !profile.is_root) {
        try { await rpc("claim_invite", { invite_code: inv }); } catch (e) { toast(/invalid/.test(e.msg || "") ? "초대 링크가 만료되었거나 이미 쓰였습니다" : "초대 링크 확인 실패: " + e.message, 6000); }
        LS.del("invite"); await loadProfile();
      }
      /* 초대 없이 처음 로그인한 계정: 그 자리에서 지우고 로그인 화면으로 돌려보냄 (서버가 다시 확인) */
      if (profile && profile.status === "pending" && !profile.manager_id && !profile.is_root) {
        let dropped = false;
        try { dropped = await rpc("drop_me_if_uninvited"); } catch (e) { if (e.offline) throw e; }
        if (dropped === true) {
          sess = null; LS.del("sess"); LS.del("profile"); await wipeLocal(["cfg", "lang"]);
          return showLogin("초대받지 않은 계정이라 로그인할 수 없습니다. 관리자에게 받은 초대 링크로 다시 열어 주세요.");
        }
      }
    } catch (e) {
      if (e.auth) return showLogin(e.message);
      if (!e.offline || !profile) { $("#bootMsg").textContent = e.offline ? "처음 로그인은 인터넷이 필요합니다." : e.message; return; }
    }
    if (!profile) { $("#bootMsg").textContent = "계정 정보를 만들지 못했습니다. 잠시 뒤 다시 열어 주세요."; return; }
    if (profile.status !== "active") return showGate();
    await start();
    if (pluginCode) showPluginCode();
  }
  async function draftCount() {
    try { const d = $("#app") && $("#app").contentWindow && $("#app").contentWindow.__worklogDrafts; if (d) { d.saveAll(); return (await d.all()).length; } } catch { }
    return 0;
  }
  async function logout() {
    $("#menu").hidden = true;
    try { await sync(); } catch { }
    const n = pending(), dn = await draftCount();
    let keep = false;
    if (n || dn) {
      if (!confirm("서버에 아직 못 보낸 변경이나 작성하던 내용이 이 기기에 있습니다.\n\n확인: 이 기기에서 모두 지우고 로그아웃 (공용 PC라면 이쪽)\n취소: 다음 질문으로")) {
        if (!confirm("이 기기에 남겨 두고 로그아웃할까요?\n같은 계정으로 다시 로그인하면 이어서 보냅니다. 다른 사람이 로그인하면 그때 지워집니다.")) return;
        keep = true;
      }
    } else if (!confirm("이 기기에서 로그아웃하고 저장된 사본을 지울까요?")) return;
    try { await fetch(`${SB_URL}/auth/v1/logout`, { method: "POST", headers: { apikey: SB_KEY, Authorization: "Bearer " + (sess && sess.access_token) } }); } catch { }
    if (keep) { LS.del("sess"); sess = null; } else { sess = null; await wipeLocal(["cfg"]); }
    location.reload();
  }
  /* 처음 상태로 되돌리기: 내 글 파일을 모두 지운 표시(30일 동안 「지운 내용 살리기」에 남음) → 이 기기 사본 비우기 → 다시 열기 */
  async function resetAll() {
    $("#menu").hidden = true;
    if (!confirm("내 업무일지를 초대받고 처음 들어온 상태로 되돌립니다.\n\n내 글 파일이 모두 지워지고(30일 동안 「지운 내용 살리기」에서 하나씩 살릴 수 있습니다), 언어 고르기부터 다시 시작합니다. 다른 기기도 같이 비워집니다. 드라이브의 사진은 그대로 둡니다.\n\n계속할까요?")) return;
    const w = (prompt("정말 되돌리려면 「초기화」라고 입력해 주세요") || "").trim();
    if (w !== "초기화" && !(window.WLI18N && w === WLI18N.tr("초기화"))) { toast("입력이 맞지 않아 취소했습니다"); return; }
    try { await sync(); } catch { }
    if (!store.resetRemote) { toast("이 저장소에서는 처음 상태로 되돌리기를 쓸 수 없습니다"); return; }
    try {
      await store.resetRemote(sess.uid);
    } catch (e) { toast(e.offline ? "인터넷이 연결된 뒤 다시 해 주세요" : "되돌리지 못했습니다: " + e.message, 8000); return; }
    for (const k of ["lastSync", "driveQ", "driveDel", "driveFolder"]) LS.del(k);
    try { const d = await db(); d.close(); } catch { }
    await new Promise(res => { const r = indexedDB.deleteDatabase(store.idbName); r.onsuccess = r.onerror = r.onblocked = () => res(); });
    location.reload();
  }
  const isManager = () => profile && (profile.is_root || profile.can_invite);
  function openMenu() {
    if (state.conflicts.length) return openConflicts();
    $("#mInfo").innerHTML = `<div><b>${esc(profile && (profile.name || profile.email) || "")}</b> · ${esc(cfg.device)}</div>
      <div>${state.lastSync ? "마지막 동기화 " + esc(new Date(state.lastSync).toLocaleString()) : "아직 동기화 전"} · 대기 ${pending()}건</div>
      ${state.error && state.error !== "offline" ? `<div class="err">${esc(state.error)}</div>` : ""}`;
    const root = !!(profile && profile.is_root);
    $("#mPlug").hidden = !root;
    const gh = store && store.id === "github";
    $("#mVault").hidden = !(canVault && root); $("#mUpload").hidden = !(canVault && root); $("#mImport").hidden = !root || gh;
    $("#mHist").hidden = !!(store && !store.hasHistory); $("#mReset").hidden = !!(store && !store.resetRemote);
    addGhMenu();
    $("#mTeam").hidden = true;
    $("#mSettings").textContent = root ? "기기 이름·볼트 이름" : "기기 이름";
    $("#menu").hidden = false;
  }
  /* 내 이름 (관리 화면·승인 대기 화면에 보이는 이름) */
  async function editMyName() {
    const n = (prompt("내 이름 (관리자와 팀 화면에 보입니다)", (profile && profile.name) || "") || "").trim().replace(/\s+/g, " ");
    if (!n || n === (profile && profile.name)) return;
    if (n.length > 60) { toast("이름이 너무 깁니다"); return; }
    try { await sb("PATCH", `/rest/v1/profiles?id=eq.${sess.uid}`, { name: n }); profile.name = n; LS.set("profile", profile); toast("이름을 바꿨습니다"); }
    catch (e) { toast(e.offline ? "인터넷에 연결된 뒤 다시 해 주세요" : e.message, 6000); }
  }
  function editSettings() {
    const d = prompt("이 기기 이름", cfg.device); if (d == null) return;
    let v = cfg.vault;
    if (profile && profile.is_root) { v = prompt("옵시디언 볼트 이름 (옵시디언에서 열기용)", cfg.vault); if (v == null) return; }
    cfg.device = d.trim() || deviceDefault; cfg.vault = String(v || "").trim() || "IOS"; LS.set("cfg", cfg);
    toast("저장했습니다");
  }

  /* ---------------- 깃허브 저장소 연결 (시스템 관리자 본인) ----------------
     연결하면 이 기기는 깃허브 저장소를 쓰고, 이 기기의 Supabase 사본은 그대로 남는다(섞이지 않음).
     2026-12-03 내 글을 깃허브로 옮김(2단계) → 메뉴에 보인다. */
  const GH_SETUP = LS.get("ghSetup", true) !== false;
  /* 직원 화면에는 없어야 하므로(번역 대상도 아님) 시스템 관리자가 처음 열 때 만든다 */
  function ghLayer() {
    if ($("#ghc")) return;
    document.body.insertAdjacentHTML("beforeend", `<div id="ghc" class="layer" hidden>
  <div class="card">
    <h2>깃허브 저장소 연결</h2>
    <p class="note">내 업무일지 글을 깃허브 비공개 저장소에 저장합니다. 사진은 구글 드라이브, PDF·HTML은 옵시디언 볼트에 그대로 둡니다. 토큰은 이 기기에만 저장됩니다.</p>
    <form id="ghcForm" autocomplete="off">
      <label class="f" for="ghOwner">깃허브 아이디</label><input type="text" id="ghOwner">
      <label class="f" for="ghRepo">저장소 이름</label><input type="text" id="ghRepo" placeholder="worklog-data">
      <label class="f" for="ghTok">토큰 (이 저장소 Contents 읽기·쓰기, 기간 1년)</label><input type="password" id="ghTok">
      <div id="ghMsg" class="err" style="margin-top:10px"></div>
      <div class="btns"><button class="pri" type="submit" id="ghGo">연결</button><button type="button" id="ghOff" hidden>연결 끊기</button><button type="button" id="ghClose">닫기</button></div>
    </form>
  </div>
</div>`);
    $("#ghcForm").addEventListener("submit", ghConnect);
    $("#ghOff").onclick = ghDisconnect;
    $("#ghClose").onclick = () => $("#ghc").hidden = true;
  }
  function addGhMenu() {
    if ($("#mGh") || !(profile && profile.is_root && GH_SETUP)) return;
    $("#mImport").insertAdjacentHTML("afterend", '<button id="mGh" type="button">깃허브 저장소 연결</button>');
    $("#mGh").onclick = openGh;
  }
  function openGh() {
    hideLayers(); ghLayer();
    const c = LS.get("gh", null) || {};
    $("#ghOwner").value = c.owner || ""; $("#ghRepo").value = c.repo || "worklog-data"; $("#ghTok").value = "";
    $("#ghMsg").textContent = ""; $("#ghOff").hidden = !(store && store.id === "github");
    $("#ghc").hidden = false;
  }
  async function ghConnect(ev) {
    ev.preventDefault();
    const owner = $("#ghOwner").value.trim(), repo = $("#ghRepo").value.trim() || "worklog-data", tok = $("#ghTok").value.trim();
    if (!owner || !tok) { $("#ghMsg").textContent = "깃허브 아이디와 토큰을 넣어 주세요."; return; }
    if (owner.includes("@")) { $("#ghMsg").textContent = "메일 주소가 아니라 깃허브 아이디(github.com/ 뒤의 이름)를 넣어 주세요."; return; }
    $("#ghGo").disabled = true; $("#ghMsg").textContent = "확인하는 중…";
    try {
      if (pending()) await sync();
      const probe = WLStores.github(storeCtx());
      await probe.check({ owner, repo, branch: "" }, tok);
      $("#ghMsg").textContent = "";
      if (!confirm(`이 기기를 깃허브 저장소 ${owner}/${repo} 로 바꿉니다.\n이 기기의 Supabase 사본은 지우지 않고 그대로 둡니다.\n\n계속할까요?`)) { LS.del("gh"); LS.del("ghtok"); return; }
      location.reload();
    } catch (e) { $("#ghMsg").textContent = e.offline ? "인터넷 연결을 확인해 주세요." : e.message; }
    finally { $("#ghGo").disabled = false; $("#ghTok").value = ""; }
  }
  function ghDisconnect() {
    if (pending() && !confirm("깃허브로 아직 못 보낸 변경이 있습니다. 그래도 연결을 끊을까요? (이 기기 깃허브 사본에는 남습니다)")) return;
    if (!confirm("이 기기의 깃허브 연결을 끊고 Supabase 저장소로 돌아갈까요?")) return;
    LS.del("gh"); LS.del("ghtok"); LS.del("ghtokExp"); location.reload();
  }

  /* ---------------- 팀 관리: 소그룹 (한 사람이 여러 그룹을 맡을 수 있음 = 겸직) ---------------- */
  let groups = [], people = [];
  const gById = id => groups.find(g => g.id === id);
  const gUnder = (x, top) => { let c = gById(x), n = 0; while (c && n++ < 60) { if (c.id === top) return true; c = gById(c.parent_id); } return false; };
  function inline(key, html) {
    const box = document.querySelector(`#tList .mv[data-for="${key}"]`); if (!box) return;
    box.innerHTML = box.innerHTML ? "" : html;
  }
  const pick = (label, opts, go, key, extra = "") => opts.length
    ? `<div style="margin-top:8px"><label class="muted">${esc(label)}</label><select style="width:100%;margin-top:4px">${opts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join("")}</select>${extra}<div class="btns" style="margin-top:6px"><button class="pri" data-a="${go}" data-k="${key}">확인</button><button data-a="close" data-k="${key}">취소</button></div></div>`
    : `<p class="muted">고를 수 있는 곳이 없습니다.</p>`;
  /* 관리 탭: 앱의 탭 줄 아래를 팀 관리 화면으로 덮는다 */
  function teamTop() { try { const f = $("#app"), n = f.contentDocument.querySelector(".tabs"); return Math.max(0, f.getBoundingClientRect().top + n.getBoundingClientRect().bottom + 4); } catch { return 56; } }
  function tabChanged(t) {
    const el = $("#team"), nl = $("#notice");
    if (t === "admin" && isManager()) { const first = document.querySelector("#admNav button"); document.querySelectorAll("#admNav button").forEach(x => x.classList.toggle("on", x === first)); document.querySelectorAll("#team [data-admpane]").forEach(x => x.hidden = x.dataset.admpane !== first.dataset.adm); openTeam(true); }
    else if (el.classList.contains("page")) { el.classList.remove("page"); el.hidden = true; }
    if (t === "notice") openNotice();
    else if (nl.classList.contains("page")) { nl.classList.remove("page"); nl.hidden = true; }
  }
  /* ---------------- 공지 탭 ----------------
     공지는 Supabase의 notices 표에만 있다 (옵시디언·파일 동기화와 무관).
     받는 사람: 전체 공지 · 내가 쓴 공지 · 내가 속한 팀이나 그 위 팀이 받는 공지 */
  let notices = [], noticeSeen = new Set();
  const SEED_NOTICE = { id: "00000000-0000-0000-0000-0000000000a1", title: {"ko": "정전이 나도 쓰던 글은 남아요", "en": "Your writing is safe even if the power goes out", "zh": "即使停电，正在写的内容也不会丢失", "ja": "停電しても、書いていた内容は残ります", "vi": "Mất điện thì nội dung đang viết vẫn còn", "id": "Tulisan Anda tetap aman meski listrik padam"}, body: {"ko": "쓰는 글은 두 곳에 저장됩니다.\n\n1. 내 기기: 쓰는 동안 계속 자동으로 저장돼요.\n2. 서버: 인터넷이 되면 자동으로 올라가요. 인터넷이 끊겨도 기다렸다가 다시 보내요.\n\nPC가 갑자기 꺼졌다면\n같은 PC, 같은 브라우저로 다시 열면 \"작성하던 내용이 있습니다\"가 나와요. 같은 창을 열면 쓰던 글이 다시 채워져요.\n\n오른쪽 아래 표시\n- \"PC에 저장됨 ✓\": 내 기기에 안전하게 있어요. 곧 서버로 올라가요.\n- \"서버 저장 완료 ✓\": 다른 기기에서도 볼 수 있어요.\n\n공용 PC에서는 다 쓴 뒤 꼭 로그아웃하세요.", "en": "What you write is saved in two places.\n\n1. Your device: it saves automatically while you type.\n2. The server: it uploads automatically when you're online. If the internet is down, it waits and sends again later.\n\nIf your PC shuts down suddenly\nOpen the app again on the same PC and browser. You'll see \"You have unsaved writing from …\". Open the same window and your text is filled back in.\n\nThe status at the bottom right\n- \"Saved on this PC ✓\": it is safe on your device and will go to the server soon.\n- \"Saved to server ✓\": you can see it on your other devices too.\n\nOn a shared PC, always sign out when you're done.", "zh": "你写的内容会保存在两个地方。\n\n1. 你的设备：输入时会一直自动保存。\n2. 服务器：联网时自动上传。断网时会等待，之后再发送。\n\n如果电脑突然关机\n用同一台电脑、同一个浏览器重新打开，会看到\"有……正在写的内容\"。打开同一个窗口，内容会重新填回。\n\n右下角的状态\n- \"已保存在本机 ✓\"：已安全保存在你的设备上，很快会上传到服务器。\n- \"已保存到服务器 ✓\"：在其他设备上也能看到。\n\n在公用电脑上，用完后一定要退出登录。", "ja": "書いた内容は2か所に保存されます。\n\n1. 自分の端末：入力している間、自動で保存されます。\n2. サーバー：インターネットにつながると自動で送られます。切れていても、待ってからもう一度送ります。\n\nPCが突然切れたら\n同じPC・同じブラウザでもう一度開くと「…に書いていた内容があります」と出ます。同じウィンドウを開くと、書いていた内容が戻ります。\n\n右下の表示\n- 「PCに保存済み ✓」：自分の端末に安全にあります。まもなくサーバーへ送られます。\n- 「サーバーに保存済み ✓」：ほかの端末でも見られます。\n\n共用PCでは、使い終わったら必ずログアウトしてください。", "vi": "Nội dung bạn viết được lưu ở hai nơi.\n\n1. Thiết bị của bạn: tự động lưu trong lúc bạn gõ.\n2. Máy chủ: tự động gửi lên khi có mạng. Nếu mất mạng, sẽ chờ rồi gửi lại sau.\n\nNếu máy tính tắt đột ngột\nMở lại trên cùng máy tính, cùng trình duyệt. Bạn sẽ thấy \"Có nội dung đang viết lúc …\". Mở lại đúng cửa sổ đó, nội dung sẽ được điền lại.\n\nTrạng thái ở góc dưới bên phải\n- \"Đã lưu trên máy ✓\": đã an toàn trên thiết bị, sắp được gửi lên máy chủ.\n- \"Đã lưu lên máy chủ ✓\": xem được cả trên thiết bị khác.\n\nTrên máy dùng chung, hãy luôn đăng xuất khi dùng xong.", "id": "Tulisan Anda disimpan di dua tempat.\n\n1. Perangkat Anda: tersimpan otomatis selama Anda mengetik.\n2. Server: terkirim otomatis saat ada internet. Jika internet putus, tulisan menunggu lalu dikirim lagi nanti.\n\nJika PC mati mendadak\nBuka lagi di PC dan browser yang sama. Akan muncul \"Ada tulisan yang belum disimpan dari …\". Buka jendela yang sama, tulisan Anda terisi kembali.\n\nStatus di kanan bawah\n- \"Tersimpan di PC ✓\": aman di perangkat Anda dan segera dikirim ke server.\n- \"Tersimpan di server ✓\": bisa dilihat juga di perangkat lain.\n\nDi PC bersama, selalu keluar (logout) setelah selesai."} };
  const pickL = o => { if (!o || typeof o !== "object") return String(o || ""); const l = curLang(); return o[l] || o.ko || o["*"] || Object.values(o)[0] || ""; };
  const nDate = t => { try { const l = curLang(); return new Date(t).toLocaleString(l === "zh" ? "zh-CN" : l, { dateStyle: "medium", timeStyle: "short" }); } catch { return String(t).slice(0, 16); } };
  const nUnread = () => notices.filter(n => !n.is_read).length;
  function noticeBadge() {
    try {
      const b = $("#app").contentDocument.querySelector('.tabs button[data-tab="notice"]'); if (!b) return;
      let s = b.querySelector(".nbadge");
      if (!s) { s = b.ownerDocument.createElement("span"); s.className = "nbadge"; s.style.cssText = "display:inline-block;min-width:16px;padding:0 4px;margin-left:4px;border-radius:9px;background:#e5484d;color:#fff;font-size:11px;line-height:16px;text-align:center"; b.appendChild(s); }
      const n = nUnread(); s.textContent = n > 99 ? "99+" : String(n); s.hidden = !n;
    } catch { }
  }
  const noticeErr = e => /my_notices|post_notice|delete_notice|read_notices|Could not find the function/.test(e.message) ? "Supabase에 6번 SQL(공지)을 먼저 실행해 주세요."
    : /no target/.test(e.message) ? "받는 팀을 하나 이상 골라 주세요." : /empty/.test(e.message) ? "제목과 내용을 넣어 주세요."
    : /no permission/.test(e.message) ? "이 팀에는 공지를 보낼 권한이 없습니다." : e.message;
  async function loadNotices() {
    if (!sess || !profile || profile.status !== "active") return;
    try { notices = (await rpc("my_notices")) || []; }
    catch (e) { if (!$("#notice").hidden) $("#nList").innerHTML = `<p class="err">${esc(noticeErr(e))}</p>`; return; }
    noticeBadge();
    if (!$("#notice").hidden) { drawNotices(); markNoticesRead(); }
  }
  loadNotices.at = 0;
  function drawNotices() {
    const box = $("#nList");
    if (!notices.length) { box.innerHTML = '<p class="muted">아직 공지가 없습니다.</p>'; return; }
    box.innerHTML = notices.map(n => {
      const isNew = Date.now() - Date.parse(n.created_at) < 7 * 864e5;   /* 「새 공지」는 올린 뒤 만 7일까지 */
      const src = n.id === SEED_NOTICE.id ? SEED_NOTICE : n;   /* 첫 공지는 앱에 든 최신 문구로 */
      const to = n.to_all ? '<span>전체</span>' : `<span class="utext">${esc((n.group_names || []).join(", "))}</span>`;
      return `<div class="ncard${isNew ? " unread" : ""}">
        <div class="nhead"><b class="utext">${esc(pickL(src.title))}</b>${isNew ? '<span class="ndot">새 공지</span>' : ""}</div>
        <div class="nmeta">${n.to_all ? "<span>[시스템 공지]</span>" : `<span class="utext">${esc(n.author_name || "")}</span>`} · <span class="utext">${esc(nDate(n.created_at))}</span> · <span>받는 곳:</span> ${to}</div>
        <div class="nbody utext">${esc(pickL(src.body))}</div>
        ${n.can_delete ? `<div class="btns" style="margin-top:8px"><button type="button" class="danger" data-a="ndel" data-id="${esc(n.id)}">삭제</button></div>` : ""}
      </div>`;
    }).join("");
  }
  async function markNoticesRead() {
    const ids = notices.filter(n => !n.is_read).map(n => n.id); if (!ids.length) return;
    try { await rpc("read_notices", { p_ids: ids }); for (const n of notices) if (ids.includes(n.id)) { n.is_read = true; noticeSeen.add(n.id); } noticeBadge(); } catch { }
  }
  async function openNotice() {
    hideLayers(); const el = $("#notice"); el.classList.add("page"); el.style.setProperty("--tt", teamTop() + "px"); el.hidden = false;
    $("#nNew").hidden = !isManager() || !$("#nForm").hidden;
    if (!notices.length) $("#nList").innerHTML = '<p class="muted">불러오는 중…</p>'; else drawNotices();
    await loadNotices();
    if (notices.length) { drawNotices(); markNoticesRead(); }
  }
  function closeNotice() {
    const el = $("#notice");
    if (el.classList.contains("page")) { try { $("#app").contentWindow.showTab("journal"); } catch { } }
    el.classList.remove("page"); el.hidden = true;
  }
  async function noticeCompose() {
    $("#nForm").hidden = false; $("#nNew").hidden = true; $("#nMsg").textContent = "";
    const d = LS.get("noticeDraft", null); if (d) { $("#nTitle").value = d.t || ""; $("#nBody").value = d.b || ""; }
    const box = $("#nTo"); box.innerHTML = '<p class="muted">불러오는 중…</p>';
    let gs = []; try { gs = (await rpc("my_groups")) || []; } catch (e) { box.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
    const root = !!profile.is_root, byId = new Map(gs.map(g => [g.id, g]));
    const depth = g => { let n = 0, c = g; while (c && c.parent_id && byId.has(c.parent_id) && n < 20) { c = byId.get(c.parent_id); n++; } return n; };
    const order = []; const walk = (pid, lv) => gs.filter(g => (g.parent_id && byId.has(g.parent_id) ? g.parent_id : null) === pid).forEach(g => { order.push([g, lv]); walk(g.id, lv + 1); }); walk(null, 0);
    for (const g of gs) if (!order.some(o => o[0] === g)) order.push([g, depth(g)]);
    const sel = new Set((d && d.g) || []);
    box.innerHTML = (root ? `<label><input type="checkbox" id="nAll"${d && d.all ? " checked" : ""}> <b>전체</b></label><br>` : "")
      + (order.length ? order.map(([g, lv]) => `<label style="margin-left:${lv * 14}px"><input type="checkbox" class="nG" value="${esc(g.id)}"${sel.has(g.id) ? " checked" : ""}> <span class="utext">${esc(g.name)}</span></label>`).join("") : '<p class="muted">내가 맡은 팀이 없습니다.</p>');
  }
  function noticeKeep() {
    const g = [...document.querySelectorAll("#nTo .nG:checked")].map(i => i.value), all = !!($("#nAll") && $("#nAll").checked);
    LS.set("noticeDraft", { t: $("#nTitle").value, b: $("#nBody").value, g, all });
  }
  function noticeCancel(ask = true) {
    if (ask && ($("#nTitle").value.trim() || $("#nBody").value.trim()) && !confirm("쓰던 공지를 지울까요?")) return;
    LS.del("noticeDraft"); $("#nTitle").value = ""; $("#nBody").value = ""; $("#nForm").hidden = true; $("#nNew").hidden = !isManager();
  }
  async function noticeSend() {
    const title = $("#nTitle").value.trim(), body = $("#nBody").value.replace(/\s+$/, "");
    const all = !!($("#nAll") && $("#nAll").checked), g = [...document.querySelectorAll("#nTo .nG:checked")].map(i => i.value);
    const msg = $("#nMsg"); msg.textContent = "";
    if (!title || !body.trim()) { msg.textContent = "제목과 내용을 넣어 주세요."; return; }
    if (!all && !g.length) { msg.textContent = "받는 팀을 하나 이상 골라 주세요."; return; }
    const btn = $("#nSend"); btn.disabled = true;
    try { await rpc("post_notice", { p_title: title, p_body: body, p_groups: all ? [] : g, p_all: all }); noticeCancel(false); toast("공지를 보냈습니다"); await loadNotices(); drawNotices(); }
    catch (e) { msg.textContent = noticeErr(e); }
    finally { btn.disabled = false; }
  }
  function closeTeam() {
    const el = $("#team");
    if (el.classList.contains("page")) { try { $("#app").contentWindow.showTab("journal"); } catch { } }
    el.classList.remove("page"); el.hidden = true;
  }
  /* 관리 탭: 접고 펴는 트리. 시스템 관리자는 전체(+ 소속 없는 사람·삭제 요청), 팀 관리자는 맡은 팀과 그 아래만 */
  const teamClosed = new Set(LS.get("teamClosed", []));
  let loose = [], uninv = [], screensOk = false;
  const screenName = id => (WLScreens.list[id] && WLScreens.list[id].name) || id;
  async function openTeam(page = $("#team").classList.contains("page")) {
    hideLayers(); const el = $("#team"); el.classList.toggle("page", !!page);
    if (page) el.style.setProperty("--tt", teamTop() + "px");
    el.hidden = false;
    $("#tInvite").hidden = !isManager(); $("#tLink").hidden = true;
    const box = $("#tList"); if (!box.children.length) box.innerHTML = '<p class="muted">불러오는 중…</p>';
    try {
      const root = !!profile.is_root;
      const [gs, ts, ls, us] = await Promise.all([rpc("my_groups"), rpc("team_status"), root ? rpc("loose_people").catch(() => []) : [], root ? rpc("uninvited_people").catch(() => []) : []]);
      groups = gs || []; people = (ts || []).filter(p => p.status !== "disabled"); loose = ls || []; uninv = us || [];
      /* 그룹마다 보여질 화면 (시스템 관리자만 바꿈). 화면 기능 SQL 전이면 버튼을 숨긴다 */
      screensOk = false;
      if (root) { try { const sc = await rpc("group_screens"); for (const x of sc || []) { const g = gById(x.id); if (g) g.screen = x.screen; } screensOk = true; } catch (e) { if (e.offline) throw e; } }
      const me = sess.uid;
      const st = { pending: "승인 대기", active: "사용 중", disabled: "중지됨" };
      const count = new Map(); for (const g of groups) for (const m of g.members) count.set(m.id, (count.get(m.id) || 0) + 1);
      const kids = new Map();
      for (const g of groups) { const k = gById(g.parent_id) ? g.parent_id : "top"; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(g); }
      const acts = (key, b) => b.length ? `<div class="tacts btns" data-for="${key}" hidden>${b.join("")}</div>` : "";
      const more = (key, b) => b.length ? `<button class="tmore" data-a="more" data-k="${key}" title="할 일 보기">⋯</button>` : "";
      const personActs = (m, g) => {
        const b = [], gid = g ? g.id : "";
        if (m.id === me) return b;
        if (m.status === "pending") b.push(`<button class="pri" data-a="approve" data-id="${m.id}">승인</button>`);
        b.push(`<button data-a="mren" data-id="${m.id}">이름 바꾸기</button>`);
        if (g && m.role === "member") b.push(`<button data-a="mmove" data-g="${gid}" data-id="${m.id}">옮기기</button>`);
        if (!g && root && groups.length) b.push(`<button data-a="lput" data-id="${m.id}">팀에 넣기</button>`);
        if (g && g.can_admin) b.push(m.role === "member" ? `<button data-a="role" data-v="manager" data-g="${gid}" data-id="${m.id}">관리자로</button>` : `<button data-a="role" data-v="member" data-g="${gid}" data-id="${m.id}">팀원으로</button>`);
        if (g && (count.get(m.id) || 0) > 1 && (m.role === "member" || g.can_admin)) b.push(`<button data-a="role" data-v="" data-g="${gid}" data-id="${m.id}">이 팀에서 빼기</button>`);
        if (m.status === "active") b.push(`<button data-a="disable" data-id="${m.id}">중지</button>`);
        if (m.status === "disabled") {
          b.push(`<button data-a="enable" data-id="${m.id}">다시 열기</button>`);
          if (root) b.push(`<button class="danger" data-a="mdel" data-id="${m.id}">삭제</button>`);
          else b.push(m.del_req ? `<button data-a="dreqx" data-id="${m.id}">삭제 요청 취소</button>` : `<button data-a="dreq" data-id="${m.id}">삭제 요청</button>`);
        }
        return b;
      };
      const personRow = (m, g) => {
        const key = (g ? g.id : "loose") + ":" + m.id;
        const tag = [g ? (m.role === "manager" ? "관리자" : "팀원") : "", st[m.status] || m.status].filter(Boolean);
        if (m.del_req) tag.push("삭제 요청됨");
        const others = (m.others || []).map(o => o.name + (o.role === "manager" ? " ★" : ""));
        const dual = others.length || (count.get(m.id) || 0) > 1;
        const last = g ? (m.last_saved ? "마지막 저장 " + new Date(m.last_saved).toLocaleString() : "마지막 저장 기록 없음") : "";
        const b = personActs(m, g);
        return `<div class="trow"><span class="tdot">${m.role === "manager" ? "★" : "•"}</span><b class="utext">${esc(m.name || "")}</b><span class="muted">${tag.map(esc).join(" · ")}</span>${dual ? `<span class="tdual" title="${esc(others.join(", "))}">⧉ 겸직</span>` : ""}${more(key, b)}</div>`
          + `<div class="tsub muted">${last ? `<span>${esc(last)}</span>` : ""}${others.length ? `${last ? " · " : ""}<span>다른 팀:</span> <span class="utext">${esc(others.join(", "))}</span>` : ""}</div>`
          + acts(key, b) + `<div class="mv" data-for="${key}"></div>`;
      };
      const html = [];
      const draw = g => {
        const sub = kids.get(g.id) || [], open = !teamClosed.has(g.id);
        const gb = [`<button data-a="ginv" data-g="${g.id}">초대 링크</button>`, `<button data-a="gadd" data-g="${g.id}">사람 넣기</button>`, `<button data-a="gsub" data-g="${g.id}">아래 팀 만들기</button>`, `<button data-a="gren" data-g="${g.id}">팀 이름 바꾸기</button>`];
        if (g.can_admin) gb.push(`<button data-a="gmove" data-g="${g.id}">팀 옮기기</button>`);
        if (g.can_admin && !g.members.length && !sub.length) gb.push(`<button data-a="gdel" data-g="${g.id}">팀 지우기</button>`);
        if (root && screensOk) gb.push(`<button data-a="gscr" data-g="${g.id}">보여질 화면</button>`);
        const mgr = g.members.filter(m => m.role === "manager").map(m => m.name);
        html.push(`<div class="tnode"><div class="trow tg"><button class="tw" data-a="fold" data-g="${g.id}">${open ? "▾" : "▸"}</button><span>👥</span><b class="utext">${esc(g.name)}</b><span class="muted">· ${g.members.length}명</span>${root && screensOk && g.screen && g.screen !== "journal" ? `<span class="tdual">🖥 ${esc(screenName(g.screen))}</span>` : ""}${mgr.length ? `<span class="muted">·</span><span class="muted">관리자:</span><span class="muted utext">${esc(mgr.join(", "))}</span>` : ""}${more(g.id, gb)}</div>${acts(g.id, gb)}<div class="mv" data-for="${g.id}"></div>`);
        if (open) {
          html.push(`<div class="tkids">`);
          html.push(g.members.map(m => personRow(m, g)).join("") || '<p class="muted tsub">아직 아무도 없습니다.</p>');
          for (const c of sub) draw(c);
          html.push(`</div>`);
        }
        html.push(`</div>`);
      };
      if (root) {
        const seen = new Set(), reqs = [];
        for (const g of groups) for (const m of g.members) if (m.del_req && !seen.has(m.id)) { seen.add(m.id); reqs.push(m); }
        for (const m of loose) if (m.del_req && !seen.has(m.id)) { seen.add(m.id); reqs.push(m); }
        if (reqs.length) html.push(`<div class="hunk treq"><b>🗑 삭제 요청 ${reqs.length}건</b>${reqs.map(m => `<div class="trow"><b class="utext">${esc(m.name || "")}</b><span class="muted">${esc(st[m.status] || m.status)}</span><button class="danger tmore" data-a="mdel" data-id="${m.id}">삭제</button></div>`).join("")}</div>`);
        html.push(`<div class="trow tg"><span>🏢</span><b>전체</b><span class="muted">시스템 관리자만 보입니다</span><button class="tmore" data-a="gtop">+ 맨 위 팀</button></div><div class="tkids">`);
      }
      for (const g of kids.get("top") || []) draw(g);
      if (root && uninv.length) html.push(`<div class="tnode"><div class="trow tg"><span>🚪</span><b>초대 없이 로그인한 사람</b><span class="muted">· ${uninv.length}명 · 아무 자료도 볼 수 없는 상태</span></div><div class="tkids">${uninv.map(m => `<div class="trow"><span class="tdot">•</span><b class="utext">${esc(m.name || "")}</b><span class="muted utext">${esc(m.email || "")}</span><button class="danger tmore" data-a="udel" data-id="${m.id}">삭제</button></div><div class="tsub muted">가입 ${esc(new Date(m.created_at).toLocaleDateString())}${m.last_sign_in ? " · 마지막 로그인 " + esc(new Date(m.last_sign_in).toLocaleDateString()) : ""}</div>`).join("")}</div></div>`);
      if (root && loose.length) html.push(`<div class="tnode"><div class="trow tg"><span>❔</span><b>어느 팀에도 없는 사람</b><span class="muted">· ${loose.length}명</span></div><div class="tkids">${loose.map(m => personRow(m, null)).join("")}</div></div>`);
      if (root) html.push(`</div>`);
      box.innerHTML = groups.length || root ? html.join("") : `<p class="muted">아직 맡은 팀이 없습니다.</p>`;
    } catch (e) { box.innerHTML = `<p class="err">${esc(/my_groups/.test(e.message) ? "Supabase에 4번 SQL(소그룹)을 먼저 실행해 주세요." : e.message)}</p>`; }
  }
  async function teamAction(ev) {
    const b = ev.target.closest("button[data-a]"); if (!b) return;
    const a = b.dataset.a, id = b.dataset.id, g = b.dataset.g, k = b.dataset.k;
    const sel = () => document.querySelector(`#tList .mv[data-for="${k}"] select`);
    const name = p => (p.name || "").trim();
    try {
      if (a === "more") { const x = document.querySelector(`#tList .tacts[data-for="${k}"]`); if (x) x.hidden = !x.hidden; return; }
      if (a === "fold") { if (teamClosed.has(g)) teamClosed.delete(g); else teamClosed.add(g); LS.set("teamClosed", [...teamClosed]); return openTeam(); }
      if (a === "close") { const m = document.querySelector(`#tList .mv[data-for="${k}"]`); if (m) m.innerHTML = ""; return; }
      if (a === "ginv") return makeInvite(g);
      if (a === "gadd") {
        const gr = gById(g), have = new Set(gr.members.map(m => m.id));
        const opts = people.filter(p => !have.has(p.id)).map(p => [p.id, (p.name || p.id.slice(0, 8)) + (p.status === "pending" ? " (승인 대기)" : "")]).sort((x, y) => x[1].localeCompare(y[1]));
        const role = `<select class="role" style="width:100%;margin-top:6px"><option value="member">팀원으로</option>${gr.can_admin ? '<option value="manager">관리자로 (겸직 가능)</option>' : ""}</select>`;
        return inline(g, pick("누구를 넣을까요? (다른 그룹에 있어도 그대로 두고 여기에도 들어갑니다)", opts, "gaddGo", g, role));
      }
      if (a === "gaddGo") { const r = document.querySelector(`#tList .mv[data-for="${k}"] select.role`).value; await rpc("set_group_role", { g: k, member: sel().value, p_role: r }); toast("넣었습니다"); }
      if (a === "mmove") {
        const opts = groups.filter(x => x.id !== g && !x.members.some(m => m.id === id)).map(x => [x.id, x.name]);
        return inline(g + ":" + id, pick("어느 그룹으로 옮길까요?", opts, "mmoveGo", g + ":" + id));
      }
      if (a === "mmoveGo") { const [from, mem] = k.split(":"); await rpc("move_member", { member: mem, from_group: from, to_group: sel().value }); toast("옮겼습니다"); }
      if (a === "gmove") {
        const cur = gById(g).parent_id;
        const opts = groups.filter(x => x.id !== g && x.id !== cur && !gUnder(x.id, g)).map(x => [x.id, x.name + " 아래로"]);
        if (profile.is_root && cur) opts.unshift(["", "맨 위로"]);
        return inline(g, pick("이 그룹을 어디 아래로 옮길까요?", opts, "gmoveGo", g));
      }
      if (a === "gmoveGo") { await rpc("move_group", { g: k, new_parent: sel().value || null }); toast("옮겼습니다"); }
      if (a === "gsub" || a === "gtop") {
        const n = (prompt("새 그룹 이름 (예: 영업 1팀)") || "").trim(); if (!n) return;
        await rpc("create_group", { p_name: n, p_parent: a === "gsub" ? g : null });
        toast("그룹을 만들었습니다. 「사람 넣기」로 관리자를 정해 주세요", 5000);
      }
      if (a === "mren") {
        const cur = [...groups.flatMap(x => x.members), ...loose].find(m => m.id === id);
        const n = (prompt("관리 화면에 보일 이름", cur ? cur.name : "") || "").trim(); if (!n) return;
        await rpc("set_member_name", { member: id, p_name: n }); toast("이름을 바꿨습니다");
      }
      if (a === "lput") return inline("loose:" + id, pick("어느 팀에 넣을까요?", groups.map(x => [x.id, x.name]), "lputGo", "loose:" + id));
      if (a === "lputGo") { await rpc("set_group_role", { g: sel().value, member: k.split(":")[1], p_role: "member" }); toast("넣었습니다"); }
      if (a === "dreq") { if (!confirm("시스템 관리자에게 이 사람의 삭제를 요청할까요?\n삭제되면 계정과 업무일지 자료가 모두 지워집니다.")) return; await rpc("request_delete", { member: id, p_on: true }); toast("삭제를 요청했습니다"); }
      if (a === "dreqx") await rpc("request_delete", { member: id, p_on: false });
      if (a === "mdel") {
        const cur = [...groups.flatMap(x => x.members), ...loose].find(m => m.id === id), nm = (cur && cur.name || "").trim();
        if (!confirm(`「${nm}」의 계정과 업무일지 자료를 모두 지웁니다. 되돌릴 수 없습니다.\n\n계속할까요?`)) return;
        const w = (prompt("정말 지우려면 이 사람의 이름을 그대로 입력해 주세요", "") || "").trim();
        if (w !== nm) { toast("이름이 맞지 않아 취소했습니다"); return; }
        await rpc("delete_member", { member: id }); toast("삭제했습니다");
      }
      if (a === "udel") {
        const cur = uninv.find(m => m.id === id);
        if (!confirm(`초대 없이 로그인한 「${cur ? cur.name : ""}」 계정을 지울까요?\n이 사람의 자료는 없습니다. 나중에 초대 링크를 받으면 다시 가입할 수 있습니다.`)) return;
        await rpc("delete_uninvited", { member: id }); toast("삭제했습니다");
      }
      if (a === "gscr") {
        const cur = gById(g).screen || "journal";
        const opts = WLScreens.choices().map(([id, n]) => [id, n + (id === cur ? " (지금)" : "")]);
        return inline(g, pick("이 그룹 사람들이 볼 화면 (초대 링크로 들어온 사람도 이 화면을 봅니다)", opts, "gscrGo", g));
      }
      if (a === "gscrGo") { await rpc("set_group_screen", { g: k, p_screen: sel().value }); toast("화면을 바꿨습니다. 그 사람들이 다음에 열 때부터 적용됩니다", 5000); }
      if (a === "gren") { const n = (prompt("팀 이름", gById(g).name) || "").trim(); if (!n) return; await rpc("rename_group", { g, p_name: n }); }
      if (a === "gdel") { if (!confirm("빈 그룹을 지울까요?")) return; await rpc("delete_group", { g }); }
      if (a === "role") {
        const v = b.dataset.v || null;
        if (!v && !confirm("이 팀에서만 뺄까요? 다른 팀에는 그대로 남습니다.")) return;
        await rpc("set_group_role", { g, member: id, p_role: v });
      }
      if (a === "approve") await rpc("approve_member", { member: id });
      if (a === "disable") { if (!confirm("이 사람의 사용을 중지할까요? 기록은 그대로 남습니다.")) return; await rpc("set_member_status", { member: id, new_status: "disabled" }); }
      if (a === "enable") await rpc("set_member_status", { member: id, new_status: "active" });
      openTeam();
    } catch (e) {
      const m = e.message || "";
      toast(e.offline ? "인터넷에 연결된 뒤 다시 해 주세요" : /loop/.test(m) ? "자기 아래 그룹 밑으로는 옮길 수 없습니다" : /last group/.test(m) ? "마지막 그룹에서는 뺄 수 없습니다. 「옮기기」를 써 주세요" : /not empty/.test(m) ? "사람이나 아래 팀이 있으면 지울 수 없습니다" : /stop first/.test(m) ? "먼저 「중지」해 주세요" : /not uninvited/.test(m) ? "이미 초대로 들어온 사람이라 여기서는 지울 수 없습니다" : /Could not find the function|does not exist/.test(m) ? "Supabase에 5번 SQL(관리 탭 트리)을 먼저 실행해 주세요" : /permission/.test(m) ? "이 일을 할 권한이 없습니다" : m, 6000);
    }
  }
  async function makeInvite(g) {
    try {
      const code = await rpc("create_invite", typeof g === "string" ? { p_group: g } : {});
      const url = location.origin + location.pathname + "?invite=" + code;
      $("#tLinkUrl").value = url; $("#tLink").hidden = false;
      const gr = typeof g === "string" && groups.find(x => x.id === g);
      $("#tLinkG").textContent = gr ? `「${gr.name}」에 팀원으로 들어오는 링크입니다.` : "";
      $("#tLink").scrollIntoView({ block: "nearest" });
      try { await navigator.clipboard.writeText(url); toast("초대 링크를 복사했습니다 (14일 동안, 한 사람만)"); } catch { }
    } catch (e) { toast(e.offline ? "인터넷에 연결된 뒤 다시 해 주세요" : e.message, 6000); }
  }

  /* ---------------- 지운 내용 살리기: 서버가 30일 동안 남겨 둔 예전 내용 (나만 봄) ---------------- */
  let histRows = [];
  async function openHist() {
    hideLayers(); $("#hist").hidden = false; $("#hQ").value = "";
    $("#hList").innerHTML = '<p class="muted">불러오는 중…</p>';
    try {
      histRows = store && store.hist ? await store.hist.list() : await sb("GET", "/rest/v1/file_history?select=id,path,size,deleted,saved_at&order=saved_at.desc&limit=1000"); histRows = (histRows || []).filter(r => !/(^|\/)앱 설정\.md$/.test(r.path)); // 앱 설정은 안 보여 줌
      drawHist();
    } catch (e) { $("#hList").innerHTML = `<p class="err">${esc(e.offline ? "인터넷에 연결된 뒤 다시 열어 주세요." : /file_history/.test(e.message) ? "Supabase에 4번 SQL을 먼저 실행해 주세요." : e.message)}</p>`; }
  }
  function drawHist() {
    const q = $("#hQ").value.trim().toLowerCase();
    const by = new Map();
    for (const r of histRows) { if (q && !r.path.toLowerCase().includes(q)) continue; if (!by.has(r.path)) by.set(r.path, []); by.get(r.path).push(r); }
    const kb = n => n < 1024 ? n + "B" : (n / 1024).toFixed(1) + "KB";
    const html = [];
    for (const [p, rs] of by) {
      const cur = files.get(p), gone = !cur || cur.deleted;
      const i = p.lastIndexOf("/");
      html.push(`<div class="hunk"><div><b class="utext">${esc(p.slice(i + 1).replace(/\.md$/, ""))}</b> <span class="muted utext">${esc(p.slice(0, i))}</span>${gone ? ' <span class="err">· 지금은 없는 파일</span>' : ""}</div><div class="btns" style="margin-top:6px">${rs.slice(0, 30).map(r => `<button data-h="${r.id}">${esc(new Date(r.saved_at).toLocaleString([], { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }))} · ${kb(r.size)}${r.deleted ? " · 지울 때" : ""}</button>`).join("")}</div><div class="mv" data-for="${esc(p)}"></div></div>`);
    }
    $("#hList").innerHTML = html.length ? html.join("") : `<p class="muted">${q ? "맞는 파일이 없습니다." : "아직 보관된 내용이 없습니다. 줄을 지우거나 파일을 지우면 여기에 30일 동안 남습니다."}</p>`;
  }
  async function histClick(ev) {
    const b = ev.target.closest("button"); if (!b) return;
    const box = b.closest(".hunk").querySelector(".mv");
    try {
      if (b.dataset.h) {
        const r = histRows.find(x => String(x.id) === b.dataset.h);
        let old;
        if (store && store.hist) old = await store.hist.content(r);
        else { const [row] = await sb("GET", `/rest/v1/file_history?id=eq.${r.id}&select=content`); old = (row && row.content) || ""; }
        const cur = files.get(r.path); let now = "";
        try { if (cur && !cur.deleted) now = await vfs.readText(r.path); } catch { }
        const have = new Set(now.split("\n"));
        const lines = old.split("\n"), miss = lines.filter(l => l.trim() && !have.has(l));
        box.dataset.id = r.id; box._miss = miss;
        box.innerHTML = `<p class="muted" style="margin:8px 0 4px">${miss.length ? `지금 파일에 없는 줄 ${miss.length}개 (초록색)` : "지금 파일과 다른 줄이 없습니다."}</p>`
          + `<pre class="out" style="max-height:300px;overflow:auto;white-space:pre-wrap;word-break:break-word;background:#1f1e23;border-radius:6px;padding:8px;font-size:13px;margin:0">${lines.map(l => l.trim() && !have.has(l) ? `<span style="background:#1f4d2e">${esc(l)}</span>` : esc(l)).join("\n")}</pre>`
          + `<div class="btns" style="margin-top:6px"><button class="pri" data-r="1">이 때 내용으로 되돌리기</button>${miss.length ? '<button data-c="1">없는 줄만 복사</button>' : ""}<button data-x="1">닫기</button></div>`;
        return;
      }
      if (b.dataset.x) { box.innerHTML = ""; return; }
      if (b.dataset.c) { await navigator.clipboard.writeText(box._miss.join("\n")); toast("복사했습니다. 원하는 곳에 붙여 넣어 주세요"); return; }
      if (b.dataset.r) {
        if (!confirm("이 때 내용으로 되돌릴까요?\n지금 내용도 이 목록에 남아서 다시 되돌릴 수 있습니다.")) return;
        if (pending()) await sync();
        if (store && store.hist) await store.hist.restore(histRows.find(x => String(x.id) === box.dataset.id));
        else await rpc("restore_file", { p_id: +box.dataset.id });
        await sync(); refreshApp();
        toast("되돌렸습니다"); openHist();
      }
    } catch (e) { toast(e.offline ? "인터넷에 연결된 뒤 다시 해 주세요" : e.message, 6000); }
  }

  /* ---------------- 사진 → 각자 구글 드라이브 「업무일지 사진」 폴더 ----------------
     권한은 drive.file: 이 앱이 만든 파일만 보고 쓴다 (드라이브의 다른 파일은 못 봄).
     새로 찍은 사진은 이 기기에 두고 드라이브에도 올린다. 다른 기기에서는 드라이브 목록으로 자리만 만들고, 볼 때 내려받는다.
     구글 접근 열쇠는 1시간짜리라, 끝나면 「📷 드라이브」 버튼을 한 번 눌러 다시 받는다 (팝업은 누를 때만 열 수 있음). */
  const GOOGLE_CLIENT_ID = window.WL_GOOGLE_CLIENT_ID || "153049267750-n5m26jd6gr4grsimbdt4do8vtlm5mr21.apps.googleusercontent.com";
  const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
  const DRIVE_FOLDERS = { ko: "업무일지 사진", en: "Worklog photos", zh: "工作日志照片", ja: "業務日誌の写真", vi: "Ảnh nhật ký công việc", id: "Foto jurnal kerja" };
  const IMG = /\.(jpe?g|png|gif|webp|heic|heif)$/i;
  const drive = { tok: LS.get("dtok", null), q: new Set(LS.get("driveQ", [])), del: new Set(LS.get("driveDel", [])), need: new Set(), want: false, busy: false, listedAt: 0 };
  const driveReady = () => !!GOOGLE_CLIENT_ID;
  const driveValid = () => !!(drive.tok && drive.tok.exp > Date.now() + 60000);
  const driveSave = () => { LS.set("driveQ", [...drive.q]); LS.set("driveDel", [...drive.del]); };
  let gisP = null;
  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return gisP || (gisP = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = res; s.onerror = () => { gisP = null; rej(new Offline()); }; document.head.appendChild(s); }));
  }
  /* 버튼을 눌렀을 때만 부른다 */
  async function driveConnect() {
    await loadGis();
    await new Promise((res, rej) => {
      const c = google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID, scope: DRIVE_SCOPE, hint: (sess && sess.email) || undefined,
        callback: r => {
          if (r.error || !r.access_token) return rej(new Error(r.error_description || r.error || "구글 드라이브 연결이 취소되었습니다"));
          if (google.accounts.oauth2.hasGrantedAllScopes && !google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) return rej(new Error("드라이브 권한에 체크해 주세요"));
          drive.tok = { t: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 }; LS.set("dtok", drive.tok); LS.set("driveOk", true); res();
        },
        error_callback: e => rej(new Error(e && e.type === "popup_closed" ? "구글 드라이브 연결이 취소되었습니다" : "팝업이 막혔습니다. 팝업을 허용한 뒤 다시 눌러 주세요")),
      });
      c.requestAccessToken({ prompt: LS.get("driveOk", false) ? "" : "consent" });
    });
  }
  async function gfetch(url, opt = {}) {
    if (!driveValid()) { const e = new Error("드라이브 연결 필요"); e.needDrive = true; throw e; }
    let r;
    try { r = await fetch(url, { ...opt, headers: { ...(opt.headers || {}), Authorization: "Bearer " + drive.tok.t } }); } catch { throw new Offline(); }
    if (r.status === 401) { drive.tok = null; LS.del("dtok"); const e = new Error("드라이브 연결 필요"); e.needDrive = true; throw e; }
    if (!r.ok) throw new Error("구글 드라이브 " + r.status);
    return r;
  }
  async function driveFolder() {
    let id = LS.get("driveFolder", "");
    if (id) return id;
    const DRIVE_FOLDER = DRIVE_FOLDERS[(profile && profile.lang) || "ko"] || DRIVE_FOLDERS.ko;
    const q = encodeURIComponent(`name='${DRIVE_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const l = await (await gfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`)).json();
    id = l.files && l.files[0] && l.files[0].id;
    if (!id) id = (await (await gfetch("https://www.googleapis.com/drive/v3/files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: DRIVE_FOLDER, mimeType: "application/vnd.google-apps.folder" }) })).json()).id;
    LS.set("driveFolder", id); return id;
  }
  async function driveUpload(p) {
    const r = files.get(p); if (!r || r.deleted || r.drive) return;
    const bytes = await binGet("local:" + p); if (!bytes) return;
    const meta = { name: baseName(p), parents: [await driveFolder()], description: p, appProperties: { wl: "1" } };
    const type = /\.png$/i.test(p) ? "image/png" : /\.gif$/i.test(p) ? "image/gif" : /\.webp$/i.test(p) ? "image/webp" : /\.hei[cf]$/i.test(p) ? "image/heic" : "image/jpeg";
    const body = new Blob([`--wlb\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--wlb\r\nContent-Type: ${type}\r\n\r\n`, bytes, "\r\n--wlb--"]);
    const res = await (await gfetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": "multipart/related; boundary=wlb" }, body })).json();
    r.drive = res.id; persist(r);
  }
  /* 드라이브에 있는 사진 목록으로 이 기기에 자리 만들기 (내용은 볼 때 받음) */
  async function driveList() {
    let page = "", n = 0;
    const q = encodeURIComponent("appProperties has { key='wl' and value='1' } and trashed=false");
    do {
      const l = await (await gfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,description,size,modifiedTime)&pageSize=1000${page ? "&pageToken=" + page : ""}`)).json();
      for (const f of l.files || []) {
        const p = NFC(f.description || ""); if (!p || !IMG.test(p) || drive.del.has(f.id)) continue;
        const r = files.get(p);
        if (!r || r.deleted) { files.set(p, { path: p, text: null, bin: true, local: true, drive: f.id, sha: null, base: null, dirty: false, deleted: false, size: +f.size || 0, mtime: Date.parse(f.modifiedTime) || 0, loaded: false }); persist(files.get(p)); n++; }
        else if (!r.drive) { r.drive = f.id; persist(r); }
      }
      page = l.nextPageToken || "";
    } while (page);
    drive.listedAt = Date.now();
    return n;
  }
  async function driveDownload(p) {
    const r = files.get(p);
    const u = new Uint8Array(await (await gfetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(r.drive)}?alt=media`)).arrayBuffer());
    await binSet("local:" + p, u); r.loaded = true; persist(r);
    return u;
  }
  /* 올릴 것 올리고, 지운 것 휴지통으로, 목록 받고, 보려던 사진 받기 */
  async function drivePump() {
    if (!driveReady() || !driveValid() || drive.busy) return renderDrive();
    drive.busy = true; let changed = 0;
    try {
      for (const p of [...drive.q]) { await driveUpload(p); drive.q.delete(p); driveSave(); }
      for (const id of [...drive.del]) { try { await gfetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) }); } catch (e) { if (e.needDrive || e.offline) throw e; } drive.del.delete(id); driveSave(); }
      if (Date.now() - drive.listedAt > (drive.want ? 60000 : 10 * 60000)) changed += await driveList();
      drive.want = false;
      for (const p of [...drive.need]) { if (files.get(p) && files.get(p).drive) { await driveDownload(p); changed++; } drive.need.delete(p); }
    } catch (e) { if (!e.needDrive && !e.offline) console.warn("drive", e); }
    finally { drive.busy = false; renderDrive(); }
    if (changed && state.ready) refreshApp({ index: true });
  }
  function renderDrive() {
    const b = $("#driveBtn"); if (!b) return;
    const n = drive.q.size, show = driveReady() && !driveValid() && (n || drive.need.size || drive.want) && state.ready;
    b.hidden = !show;
    if (show) b.textContent = n ? `📷 드라이브에 사진 올리기 (${n}장)` : "📷 드라이브 사진 보기";
  }
  async function driveClick() {
    try { await driveConnect(); toast("구글 드라이브에 연결했습니다"); drive.listedAt = 0; await drivePump(); }
    catch (e) { toast(e.offline ? "인터넷에 연결된 뒤 다시 해 주세요" : e.message, 6000); }
  }

  /* ---------------- 시작 ---------------- */
  let appLoaded = false;
  function reloadApp() { appLoaded = false; loadApp(); }
  function loadApp() {
    if (appLoaded) return; appLoaded = true;
    window.__worklogHost = {
      web: true,
      isManager: () => isManager(),
      uid: () => (sess && sess.uid) || "",
      isRoot: () => !!(profile && profile.is_root),
      tabChanged,
      get lang() { return (profile && profile.lang) || "ko"; },
      root: new DirH("", cfg.vault || "IOS"),
      vaultName: cfg.vault || "IOS",
      isMobile: isIOS,
      openLink: t => { if (t) location.href = `obsidian://open?vault=${encodeURIComponent(cfg.vault)}&file=${encodeURIComponent(String(t).replace(/\.md$/i, ""))}`; },
      openFile: async p => {
        p = NFC(p);
        if (/\.md$/i.test(p)) { location.href = `obsidian://open?vault=${encodeURIComponent(cfg.vault)}&file=${encodeURIComponent(p.replace(/\.md$/i, ""))}`; return; }
        const w = window.open("", "_blank");
        try {
          const u = await vfs.readBin(p);
          const type = /\.pdf$/i.test(p) ? "application/pdf" : /\.png$/i.test(p) ? "image/png" : /\.jpe?g$/i.test(p) ? "image/jpeg" : /\.html?$/i.test(p) ? "text/html;charset=utf-8" : "application/octet-stream";
          const url = URL.createObjectURL(new Blob([u], { type }));
          if (w) w.location.href = url; else location.href = url;
        } catch (e) { if (w) w.close(); toast("열지 못했습니다: " + e.message); }
      },
      reorganize: null,
      readAbs: null,
      /* 일지에 있는 사진이 이 기기에 없음 → 드라이브에서 찾아 보기 */
      missingImage: () => { if (!driveReady() || drive.want) return; drive.want = true; if (driveValid()) drivePump(); else renderDrive(); },
    };
    const f = $("#app");
    const iosApp = (navigator.standalone === true || matchMedia("(display-mode: standalone)").matches) && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
    if (iosApp) f.addEventListener("load", () => { try { f.contentDocument.documentElement.classList.add("ios-app"); } catch { } });
    if (!f.__nl) { f.__nl = 1; f.addEventListener("load", () => { setTimeout(() => { loadNotices.at = Date.now(); loadNotices(); }, 800); }); }
    f.src = WLScreens.list[screenId].app + "?v=" + (window.WL_VERSION || "");
    f.hidden = false;
    state.ready = true;
    try { I18N.refresh(); } catch { }
    if (driveReady()) { loadGis().catch(() => { }); if (driveValid()) drivePump(); else renderDrive(); }
  }
  /* ---------------- 튜토리얼 → 설정 (고른 언어로) ---------------- */
  const TUT = {
    ko: { next: "다음", prev: "이전", skip: "건너뛰기", go: "설정으로", steps: [
      ["업무일지에 오신 것을 환영합니다", "매일 할 일·일정·한 일을 적는 나만의 업무일지입니다. 적은 내용은 나만 볼 수 있고, 관리자도 볼 수 없습니다. 휴대폰과 PC 어디서 열어도 같은 내용이 보입니다."],
      ["할 일 (To-Do)", "해야 할 일을 적어 두세요. 다 한 일은 체크하면 오늘 날짜로 「완료 목록」에 옮겨집니다. 들여쓰기한 줄은 메모로 함께 따라갑니다."],
      ["일정", "「+ 추가」로 날짜가 있는 일정을 넣으세요. 달력에 점으로 표시되고, 다가오는 일정이 맨 위에 보입니다. 매주·매월·매년 반복도 됩니다."],
      ["협업", "다른 사람에게 답해야 할 일을 사람별로 적어 두는 곳입니다. 「+ 사람 추가」로 이름을 넣고, 그 아래 「○○에게 추가」 칸에 적으세요. 다른 사람에게 보내지지는 않고, 누구에게 무엇을 답할지 기억하기 위한 칸입니다."],
      ["메모 탭", "「+ 새 메모」로 메모를 만듭니다. 위 검색 칸에 제목·내용·#태그를 넣어 찾을 수 있습니다. 자주 여는 메모는 꾹 누르거나(PC는 오른쪽 클릭) 「즐겨찾기」에 넣으면 맨 위에 보입니다."],
      ["자료 탭", "자주 쓰는 웹 주소와 내 컴퓨터 파일을 모아 두는 곳입니다. 「+ 자료」로 이름·위치·#태그를 등록해 검색합니다. PC 크롬에서 「📂 폴더 허락」으로 폴더를 한 번 허락하면 그 안의 파일 전체를 이름으로 찾을 수 있습니다. PDF·사진·동영상은 바로 미리 보고, 엑셀 같은 파일은 「경로 복사」 후 탐색기 주소창에 붙여 넣으면 열립니다."],
      ["오른쪽 아래 메뉴", "오른쪽 아래 「동기화됨」 표시를 누르면 메뉴가 열립니다. 지금 동기화, 지운 내용 살리기, 탭 고르기, 사용법 다시 보기, 로그아웃이 있습니다. 실수로 지운 줄이나 파일은 「지운 내용 살리기」에서 30일 안에 되살릴 수 있습니다. 여러 사람이 쓰는 PC에서는 다 쓴 뒤 꼭 로그아웃하세요. 이 기기에 저장된 사본도 함께 지워집니다."],
      ["인터넷이 없어도 괜찮습니다", "적은 내용은 먼저 이 기기에 저장됩니다. 오른쪽 아래에 「대기 n건」이 보이면 아직 올리지 못한 것이고, 인터넷이 연결되면 자동으로 올라갑니다."],
      ["휴대폰에서 쓰기", "휴대폰 브라우저로 같은 주소에 들어가 같은 구글 계정으로 로그인하세요. 아이폰은 공유 버튼 → 「홈 화면에 추가」, 안드로이드는 크롬 메뉴(⋮) → 「홈 화면에 추가」를 누르면 앱처럼 열립니다."],
      ["팀 관리", "메뉴의 「팀 관리」에는 내가 맡은 그룹과 그 아래 그룹이 보입니다. 그룹마다 「초대 링크」를 만들어 보내고 들어온 사람을 승인합니다. 「아래 그룹 만들기」로 작은 팀을 만들고 「사람 넣기」로 관리자를 정합니다. 한 사람이 여러 그룹을 맡을 수 있고(겸직), 「옮기기」·「그룹 옮기기」로 조직을 바꿀 수 있습니다. 팀원의 업무일지 내용은 볼 수 없고 마지막 저장 시각만 보입니다.", "mgr"],
      ["마지막으로 설정", "쓸 탭과 화면 배치를 고르면 시작입니다. 나중에도 오른쪽 아래 표시를 눌러 언제든 바꿀 수 있습니다."]],
      setTitle: "설정", setNote: "보일 탭을 고르세요. 업무일지 탭은 늘 보입니다.", tabs: { memo: "메모", pdf: "자료 (자주 쓰는 파일·링크 모음)", meal: "식수인원관리" }, layout: "화면 배치 바꾸기", start: "시작하기" },
    en: { next: "Next", prev: "Back", skip: "Skip", go: "To settings", steps: [
      ["Welcome to your work journal", "Write your daily tasks, schedule and finished work here. Only you can read it — not even managers. You see the same journal on your phone and computer."],
      ["To-Do", "Write down what you need to do. Tick an item when it's done and it moves to \"Done\" with today's date. Indented lines go with it as notes."],
      ["Schedule", "Use \"+ Add\" to enter dated events. They show as dots on the calendar, and upcoming ones appear at the top. Weekly, monthly and yearly repeats work too."],
      ["Collaboration", "A place to note what you owe other people, person by person. Add a name with \"+ Add person\", then write under it in \"Add for …\". Nothing is sent to anyone — it just helps you remember who to reply to and about what."],
      ["Memo tab", "Create memos with \"+ New memo\". Find them by typing a title, text or #tag in the search box. Long-press a memo (right-click on a PC) and choose \"Add to favorites\" to keep it at the top."],
      ["Files tab", "Keep the web links and computer files you use often in one place. Register a name, location and #tags with \"+ File\" and search them. In Chrome on a PC, \"📂 Allow folder\" lets you allow a folder once and then find every file in it by name. PDFs, photos and videos open as a preview; for files like Excel, press \"Copy path\" and paste it into the File Explorer address bar to open them."],
      ["Menu at the bottom right", "Tap the \"Synced\" badge at the bottom right to open the menu: Sync now, Restore deleted content, Tabs, Tutorial and Sign out. Lines or files you deleted by mistake can be brought back within 30 days in \"Restore deleted content\". On a shared PC, always sign out when you're done — the copy saved on this device is deleted too."],
      ["No internet? No problem", "Everything is saved on this device first. If you see \"n waiting\" at the bottom right, it hasn't been uploaded yet; it uploads by itself when you're back online."],
      ["Using it on your phone", "Open the same address in your phone's browser and sign in with the same Google account. On iPhone tap Share → \"Add to Home Screen\"; on Android tap Chrome's menu (⋮) → \"Add to Home screen\". It then opens like an app."],
      ["Team", "\"Team\" in the menu shows the groups you manage and the groups under them. Create an \"Invite link\" for each group and approve people who join. Use \"Create subgroup\" for smaller teams and \"Add person\" to choose their manager. One person can manage several groups, and \"Move\" and \"Move group\" change the structure. You can't see team members' journals — only when they last saved.", "mgr"],
      ["Last step: settings", "Choose your tabs and layout and you're ready. You can change them any time from the button at the bottom right."]],
      setTitle: "Settings", setNote: "Choose which tabs to show. The journal tab is always shown.", tabs: { memo: "Memo", pdf: "Files (links and files you use often)", meal: "Meal count" }, layout: "Change layout", start: "Start" },
    vi: { next: "Tiếp", prev: "Quay lại", skip: "Bỏ qua", go: "Đến cài đặt", steps: [
      ["Chào mừng đến với nhật ký công việc", "Ghi việc cần làm, lịch và việc đã xong mỗi ngày. Chỉ bạn đọc được, kể cả quản lý cũng không xem được. Điện thoại và máy tính đều hiện cùng nội dung."],
      ["Việc cần làm (To-Do)", "Ghi những việc cần làm. Đánh dấu khi xong, mục đó sẽ chuyển sang \"Đã xong\" với ngày hôm nay. Dòng thụt vào sẽ đi kèm như ghi chú."],
      ["Lịch", "Bấm \"+ Thêm\" để nhập lịch có ngày. Lịch hiện thành chấm trên lịch tháng, việc sắp tới hiện ở trên cùng. Có thể lặp hằng tuần, tháng, năm."],
      ["Phối hợp", "Nơi ghi những việc cần trả lời người khác, theo từng người. Thêm tên bằng \"+ Thêm người\", rồi ghi vào ô \"Thêm cho …\" bên dưới. Không gửi cho ai cả, chỉ giúp bạn nhớ cần trả lời ai và về việc gì."],
      ["Tab Ghi chú", "Tạo ghi chú bằng \"+ Ghi chú mới\". Tìm bằng cách gõ tiêu đề, nội dung hoặc #thẻ vào ô tìm kiếm. Nhấn giữ ghi chú (máy tính thì bấm chuột phải) và chọn \"Thêm vào yêu thích\" để luôn hiện ở trên cùng."],
      ["Tab Tài liệu", "Nơi gom các địa chỉ web và tệp trên máy tính hay dùng. Đăng ký tên, vị trí và #thẻ bằng \"+ Tài liệu\" rồi tìm kiếm. Trên Chrome máy tính, \"📂 Cho phép thư mục\" cho phép một thư mục một lần, sau đó tìm được mọi tệp trong đó theo tên. PDF, ảnh, video mở xem trước ngay; tệp như Excel thì bấm \"Sao chép đường dẫn\" rồi dán vào thanh địa chỉ của File Explorer để mở."],
      ["Menu ở góc dưới bên phải", "Bấm nhãn \"Đã đồng bộ\" ở góc dưới bên phải để mở menu: Đồng bộ ngay, Khôi phục nội dung đã xóa, Chọn tab, Xem lại hướng dẫn và Đăng xuất. Dòng hoặc tệp lỡ xóa có thể lấy lại trong 30 ngày ở \"Khôi phục nội dung đã xóa\". Trên máy tính dùng chung, hãy luôn đăng xuất khi dùng xong — bản sao lưu trên thiết bị này cũng bị xóa."],
      ["Không có mạng cũng được", "Mọi thứ được lưu trên thiết bị trước. Nếu góc dưới bên phải hiện \"n mục chờ\" là chưa tải lên; khi có mạng sẽ tự tải lên."],
      ["Dùng trên điện thoại", "Mở cùng địa chỉ bằng trình duyệt điện thoại và đăng nhập cùng tài khoản Google. iPhone: bấm Chia sẻ → \"Thêm vào MH chính\"; Android: menu Chrome (⋮) → \"Thêm vào màn hình chính\". Khi đó sẽ mở như một ứng dụng."],
      ["Quản lý nhóm", "\"Quản lý nhóm\" trong menu hiện các nhóm bạn phụ trách và các nhóm bên dưới. Tạo \"Liên kết mời\" cho từng nhóm và duyệt người tham gia. Dùng \"Tạo nhóm con\" để lập nhóm nhỏ và \"Thêm người\" để chọn người quản lý. Một người có thể quản lý nhiều nhóm (kiêm nhiệm), và \"Chuyển\" hay \"Chuyển nhóm\" để đổi cơ cấu. Bạn không xem được nhật ký của thành viên, chỉ thấy lần lưu cuối.", "mgr"],
      ["Bước cuối: cài đặt", "Chọn các tab và bố cục là bắt đầu được. Có thể đổi bất cứ lúc nào bằng nút ở góc dưới bên phải."]],
      setTitle: "Cài đặt", setNote: "Chọn tab muốn hiện. Tab nhật ký luôn hiện.", tabs: { memo: "Ghi chú", pdf: "Tài liệu (tệp, liên kết hay dùng)", meal: "Suất ăn" }, layout: "Đổi bố cục", start: "Bắt đầu" },
    id: { next: "Lanjut", prev: "Kembali", skip: "Lewati", go: "Ke pengaturan", steps: [
      ["Selamat datang di jurnal kerja", "Tulis tugas harian, jadwal, dan pekerjaan yang selesai di sini. Hanya Anda yang bisa membacanya, atasan pun tidak. Isi yang sama tampil di HP dan komputer."],
      ["Tugas (To-Do)", "Tulis hal yang harus dikerjakan. Centang jika selesai, lalu pindah ke \"Selesai\" dengan tanggal hari ini. Baris yang menjorok ikut sebagai catatan."],
      ["Jadwal", "Pakai \"+ Tambah\" untuk memasukkan jadwal bertanggal. Tampil sebagai titik di kalender, dan yang terdekat ada di atas. Bisa berulang mingguan, bulanan, tahunan."],
      ["Kolaborasi", "Tempat mencatat hal yang perlu Anda balas ke orang lain, per orang. Tambahkan nama dengan \"+ Tambah orang\", lalu tulis di kolom \"Tambah untuk …\" di bawahnya. Tidak dikirim ke siapa pun, hanya membantu Anda ingat harus membalas siapa dan soal apa."],
      ["Tab Memo", "Buat memo dengan \"+ Memo baru\". Cari dengan mengetik judul, isi, atau #tag di kolom pencarian. Tekan lama memo (klik kanan di PC) lalu pilih \"Tambah ke favorit\" agar selalu di atas."],
      ["Tab Berkas", "Tempat menyimpan tautan web dan berkas komputer yang sering dipakai. Daftarkan nama, lokasi, dan #tag dengan \"+ Berkas\" lalu cari. Di Chrome PC, \"📂 Izinkan folder\" mengizinkan satu folder sekali, lalu semua berkas di dalamnya bisa dicari menurut nama. PDF, foto, dan video langsung tampil pratinjau; untuk berkas seperti Excel, tekan \"Salin jalur\" lalu tempel di bilah alamat File Explorer untuk membukanya."],
      ["Menu di kanan bawah", "Tekan tanda \"Tersinkron\" di kanan bawah untuk membuka menu: Sinkronkan sekarang, Pulihkan isi yang dihapus, Pilih tab, Lihat panduan lagi, dan Keluar. Baris atau berkas yang terhapus tidak sengaja bisa dikembalikan dalam 30 hari lewat \"Pulihkan isi yang dihapus\". Di PC yang dipakai bersama, selalu keluar setelah selesai — salinan di perangkat ini juga ikut dihapus."],
      ["Tanpa internet pun bisa", "Semua disimpan di perangkat ini dulu. Jika di kanan bawah ada \"n menunggu\", artinya belum terunggah; akan terunggah sendiri saat online."],
      ["Memakai di HP", "Buka alamat yang sama di browser HP dan masuk dengan akun Google yang sama. Di iPhone ketuk Bagikan → \"Tambah ke Layar Utama\"; di Android ketuk menu Chrome (⋮) → \"Tambahkan ke layar utama\". Setelah itu terbuka seperti aplikasi."],
      ["Kelola tim", "\"Kelola tim\" di menu menampilkan grup yang Anda kelola dan grup di bawahnya. Buat \"Tautan undangan\" untuk tiap grup dan setujui orang yang bergabung. Pakai \"Buat subgrup\" untuk tim kecil dan \"Tambah orang\" untuk menentukan manajernya. Satu orang bisa mengelola beberapa grup (rangkap jabatan), dan \"Pindahkan\" serta \"Pindahkan grup\" mengubah strukturnya. Anda tidak bisa melihat jurnal anggota tim, hanya waktu terakhir disimpan.", "mgr"],
      ["Terakhir: pengaturan", "Pilih tab dan tata letak, lalu mulai. Bisa diubah kapan saja lewat tombol di kanan bawah."]],
      setTitle: "Pengaturan", setNote: "Pilih tab yang ditampilkan. Tab jurnal selalu tampil.", tabs: { memo: "Memo", pdf: "Berkas (file dan tautan yang sering dipakai)", meal: "Jumlah makan" }, layout: "Ubah tata letak", start: "Mulai" },
    zh: { next: "下一步", prev: "上一步", skip: "跳过", go: "去设置", steps: [
      ["欢迎使用工作日志", "在这里记录每天的待办、日程和已完成的工作。只有您本人能看到，管理者也看不到。手机和电脑上显示相同内容。"],
      ["待办 (To-Do)", "写下要做的事。完成后勾选，就会以今天的日期移到「已完成」。缩进的行会作为备注一起移动。"],
      ["日程", "用「+ 添加」输入有日期的日程。日历上会显示圆点，即将到来的日程显示在最上面。也可以每周、每月、每年重复。"],
      ["协作", "按人记下需要回复别人的事情。用「+ 添加人员」加上名字，再在下面的「为 … 添加」栏里写。不会发送给任何人，只是帮您记住要回复谁、回复什么。"],
      ["备忘标签页", "用「+ 新备忘」创建备忘。在搜索栏输入标题、内容或 #标签即可查找。长按备忘（电脑上右键）选择「添加收藏」，它就会一直显示在最上面。"],
      ["资料标签页", "把常用的网址和电脑里的文件集中放在这里。用「+ 资料」登记名称、位置和 #标签后即可搜索。在电脑的 Chrome 中，用「📂 允许文件夹」允许一次文件夹后，就能按名称找到其中的所有文件。PDF、照片、视频可直接预览；Excel 等文件请点「复制路径」，粘贴到文件资源管理器的地址栏即可打开。"],
      ["右下角菜单", "点右下角的「已同步」标记即可打开菜单：立即同步、恢复已删除的内容、选择标签、重新查看使用说明、退出登录。误删的行或文件可在 30 天内通过「恢复已删除的内容」找回。在多人共用的电脑上，用完后请务必退出登录，本设备上保存的副本也会一起删除。"],
      ["没有网络也没关系", "内容会先保存在本设备上。右下角显示「等待 n 条」表示还未上传，联网后会自动上传。"],
      ["在手机上使用", "用手机浏览器打开同一地址，并用同一个 Google 账号登录。iPhone 点分享 →「添加到主屏幕」；安卓点 Chrome 菜单（⋮）→「添加到主屏幕」。之后就能像应用一样打开。"],
      ["团队管理", "菜单中的「团队管理」显示您负责的小组及其下级小组。为每个小组创建「邀请链接」发出去，并批准加入的人。用「新建下级小组」组建小团队，用「加入人员」指定负责人。一个人可以同时负责多个小组（兼职），用「移动」「移动小组」可以调整组织。您看不到团队成员的工作日志内容，只能看到最后保存时间。", "mgr"],
      ["最后：设置", "选择要显示的标签页和布局就可以开始了。之后随时可以点右下角的按钮修改。"]],
      setTitle: "设置", setNote: "选择要显示的标签页。工作日志标签页始终显示。", tabs: { memo: "备忘", pdf: "资料（常用文件和链接）", meal: "用餐人数" }, layout: "更改布局", start: "开始" },
    ja: { next: "次へ", prev: "戻る", skip: "スキップ", go: "設定へ", steps: [
      ["業務日誌へようこそ", "毎日のやること・予定・終わった仕事を書く、自分だけの業務日誌です。書いた内容は本人だけが見られ、管理者も見られません。スマホでもPCでも同じ内容が表示されます。"],
      ["やること (To-Do)", "やることを書いておきましょう。終わったらチェックすると、今日の日付で「完了」に移ります。字下げした行はメモとして一緒に移ります。"],
      ["予定", "「+ 追加」で日付のある予定を入れます。カレンダーに点で表示され、近い予定がいちばん上に出ます。毎週・毎月・毎年の繰り返しもできます。"],
      ["協業", "他の人に返事すべきことを人ごとに書いておく場所です。「+ 人を追加」で名前を入れ、その下の「… に追加」欄に書きます。誰にも送られません。誰に何を返すかを覚えておくための欄です。"],
      ["メモタブ", "「+ 新しいメモ」でメモを作ります。上の検索欄にタイトル・内容・#タグを入れると探せます。よく開くメモは長押し（PCは右クリック）して「お気に入りに追加」すると、いちばん上に表示されます。"],
      ["資料タブ", "よく使うWebアドレスやパソコンのファイルをまとめておく場所です。「+ 資料」で名前・場所・#タグを登録して検索します。PCの Chrome で「📂 フォルダを許可」からフォルダを一度許可すると、その中のファイルをすべて名前で探せます。PDF・写真・動画はすぐにプレビューでき、Excel などのファイルは「パスをコピー」してエクスプローラーのアドレスバーに貼り付けると開きます。"],
      ["右下のメニュー", "右下の「同期済み」表示を押すとメニューが開きます。今すぐ同期、消した内容を戻す、タブを選ぶ、使い方をもう一度見る、ログアウトがあります。うっかり消した行やファイルは「消した内容を戻す」で30日以内なら戻せます。複数の人が使うPCでは、使い終わったら必ずログアウトしてください。この端末に保存されたコピーも一緒に削除されます。"],
      ["ネットがなくても大丈夫", "書いた内容はまずこの端末に保存されます。右下に「n件待ち」と出ていればまだ送信前で、つながると自動で送られます。"],
      ["スマホで使う", "スマホのブラウザで同じアドレスを開き、同じ Google アカウントでログインします。iPhone は共有ボタン →「ホーム画面に追加」、Android は Chrome のメニュー（⋮）→「ホーム画面に追加」を押すと、アプリのように開けます。"],
      ["チーム管理", "メニューの「チーム管理」には自分が担当するグループとその下のグループが表示されます。グループごとに「招待リンク」を作って送り、入ってきた人を承認します。「下のグループを作る」で小さなチームを作り、「人を入れる」で管理者を決めます。一人が複数のグループを担当でき（兼務）、「移動」「グループを移動」で組織を変えられます。メンバーの業務日誌の内容は見えず、最後に保存した時刻だけが見えます。", "mgr"],
      ["最後に設定", "表示するタブと画面配置を選べば始められます。あとから右下のボタンを押していつでも変えられます。"]],
      setTitle: "設定", setNote: "表示するタブを選んでください。業務日誌タブは常に表示されます。", tabs: { memo: "メモ", pdf: "資料（よく使うファイル・リンク）", meal: "食数管理" }, layout: "画面配置を変える", start: "始める" },
  };
  const T = () => TUT[(profile && profile.lang) || "ko"] || TUT.ko;
  const ADMIN_TUT = {"ko": [["관리 탭", "관리자로 지정되면 위쪽에 「관리」 탭이 생깁니다. 내가 맡은 그룹과 그 아래 그룹, 그 안의 사람들이 보입니다. 이 설명은 「관리」 탭의 「관리 설명 보기」로 언제든 다시 볼 수 있습니다."], ["사람 초대·승인", "그룹마다 「초대 링크」를 눌러 링크를 만들고 카톡·메일로 보냅니다. 링크는 14일 동안 한 사람만 쓸 수 있습니다. 링크로 들어와 로그인한 사람은 「승인 대기」로 보이고, 「승인」을 누르면 바로 쓰기 시작합니다."], ["그룹 만들기", "「아래 그룹 만들기」로 작은 팀을 만들고, 「사람 넣기」로 팀원이나 관리자를 넣습니다. 한 사람이 여러 그룹에 들어가거나 여러 그룹을 맡을 수 있습니다(겸직). 「이름 바꾸기」·「그룹 지우기」(빈 그룹만)도 있습니다."], ["조직 바꾸기", "「옮기기」로 사람을 다른 그룹으로, 「그룹 옮기기」로 그룹을 다른 그룹 아래로 옮깁니다. 「관리자로」·「팀원으로」로 역할을 바꾸고, 「이 그룹에서 빼기」로 그 그룹에서만 뺍니다."], ["볼 수 있는 것", "팀원의 업무일지 내용은 관리자도 볼 수 없고, 마지막 저장 시각만 보입니다. 그만둔 사람은 「중지」로 막고, 다시 필요하면 「다시 열기」를 누릅니다."]], "en": [["Admin tab", "Once you're made a manager, an \"Admin\" tab appears at the top. It shows the groups you manage, the groups under them and the people in them. You can see this guide again any time with \"View admin guide\" in the Admin tab."], ["Invite and approve", "Press \"Invite link\" on a group to make a link and send it by chat or email. A link works for 14 days and for one person. People who join with it and sign in show as \"Waiting for approval\"; press \"Approve\" and they can start right away."], ["Create groups", "Use \"Create subgroup\" for smaller teams and \"Add person\" to add members or managers. One person can be in, or manage, several groups. There are also \"Rename\" and \"Delete group\" (empty groups only)."], ["Change the structure", "\"Move\" moves a person to another group, and \"Move group\" moves a group under another one. \"Make manager\" and \"Make member\" change roles, and \"Remove from this group\" takes someone out of that group only."], ["What you can see", "Managers can't see team members' journals, only when they last saved. Use \"Disable\" for people who have left, and \"Reopen\" if they need access again."]], "zh": [["管理标签", "被指定为负责人后，上方会出现「管理」标签。这里显示您负责的小组、其下级小组以及其中的人员。随时可以在「管理」标签里点「查看管理说明」再看一遍。"], ["邀请与批准", "在小组上点「邀请链接」生成链接，用聊天或邮件发出去。链接 14 天内有效，只能一个人使用。通过链接进来并登录的人会显示为「等待批准」，点「批准」后即可开始使用。"], ["新建小组", "用「新建下级小组」组建小团队，用「加入人员」加入成员或负责人。一个人可以加入或负责多个小组（兼职）。还可以「改名」和「删除小组」（仅限空小组）。"], ["调整组织", "「移动」把人移到其他小组，「移动小组」把小组移到其他小组下面。「设为负责人」「设为成员」可以改变角色，「从此小组移除」只把人从这个小组移出。"], ["能看到什么", "负责人也看不到成员的工作日志内容，只能看到最后保存时间。离职的人用「停用」，需要时再点「重新开放」。"]], "ja": [["管理タブ", "管理者に指定されると、上に「管理」タブが出ます。自分が担当するグループとその下のグループ、その中の人が見えます。この説明は「管理」タブの「管理の説明を見る」でいつでも見直せます。"], ["招待・承認", "グループごとに「招待リンク」を押してリンクを作り、チャットやメールで送ります。リンクは14日間、1人だけ使えます。リンクから入ってログインした人は「承認待ち」と表示され、「承認」を押すとすぐ使い始められます。"], ["グループを作る", "「下のグループを作る」で小さなチームを作り、「人を入れる」でメンバーや管理者を入れます。1人が複数のグループに入ったり担当したりできます（兼務）。「名前を変える」「グループを削除」（空のグループのみ）もあります。"], ["組織を変える", "「移動」で人を別のグループへ、「グループを移動」でグループを別のグループの下へ移します。「管理者に」「メンバーに」で役割を変え、「このグループから外す」でそのグループからだけ外します。"], ["見られるもの", "メンバーの業務日誌の内容は管理者にも見えず、最後に保存した時刻だけが見えます。辞めた人は「停止」で止め、必要になったら「再開」を押します。"]], "vi": [["Thẻ Quản lý", "Khi được chỉ định làm quản lý, thẻ \"Quản lý\" sẽ xuất hiện ở trên. Thẻ này hiện các nhóm bạn phụ trách, các nhóm bên dưới và người trong đó. Có thể xem lại hướng dẫn này bất cứ lúc nào bằng \"Xem hướng dẫn quản lý\" trong thẻ Quản lý."], ["Mời và duyệt", "Bấm \"Liên kết mời\" ở một nhóm để tạo liên kết rồi gửi qua chat hoặc email. Liên kết dùng được 14 ngày, cho một người. Người vào bằng liên kết và đăng nhập sẽ hiện là \"Chờ duyệt\"; bấm \"Duyệt\" là họ dùng được ngay."], ["Tạo nhóm", "Dùng \"Tạo nhóm con\" để lập nhóm nhỏ và \"Thêm người\" để thêm thành viên hoặc quản lý. Một người có thể ở hoặc phụ trách nhiều nhóm (kiêm nhiệm). Còn có \"Đổi tên\" và \"Xóa nhóm\" (chỉ nhóm trống)."], ["Đổi cơ cấu", "\"Chuyển\" đưa một người sang nhóm khác, \"Chuyển nhóm\" đưa một nhóm xuống dưới nhóm khác. \"Làm quản lý\" và \"Làm thành viên\" đổi vai trò, \"Bỏ khỏi nhóm này\" chỉ bỏ khỏi nhóm đó."], ["Những gì bạn thấy", "Quản lý cũng không xem được nhật ký của thành viên, chỉ thấy lần lưu cuối. Người đã nghỉ thì bấm \"Dừng\", khi cần lại thì bấm \"Mở lại\"."]], "id": [["Tab Kelola", "Setelah ditunjuk sebagai manajer, tab \"Kelola\" muncul di atas. Tab ini menampilkan grup yang Anda kelola, grup di bawahnya, dan orang di dalamnya. Panduan ini bisa dilihat lagi kapan saja lewat \"Lihat panduan kelola\" di tab Kelola."], ["Undang dan setujui", "Tekan \"Tautan undangan\" di sebuah grup untuk membuat tautan, lalu kirim lewat chat atau email. Tautan berlaku 14 hari untuk satu orang. Orang yang masuk lewat tautan dan login tampil sebagai \"Menunggu persetujuan\"; tekan \"Setujui\" dan mereka bisa langsung mulai."], ["Buat grup", "Pakai \"Buat subgrup\" untuk tim kecil dan \"Tambah orang\" untuk menambah anggota atau manajer. Satu orang bisa masuk atau mengelola beberapa grup (rangkap jabatan). Ada juga \"Ganti nama\" dan \"Hapus grup\" (hanya grup kosong)."], ["Ubah struktur", "\"Pindahkan\" memindahkan orang ke grup lain, \"Pindahkan grup\" memindahkan grup ke bawah grup lain. \"Jadikan manajer\" dan \"Jadikan anggota\" mengubah peran, \"Keluarkan dari grup ini\" hanya mengeluarkan dari grup itu."], ["Yang bisa dilihat", "Manajer juga tidak bisa melihat jurnal anggota, hanya waktu terakhir disimpan. Untuk orang yang sudah keluar tekan \"Hentikan\", dan \"Buka lagi\" jika perlu lagi."]]};
  const ADMIN_DONE = {"ko": "다 봤어요", "en": "Got it", "zh": "看完了", "ja": "見ました", "vi": "Đã xem xong", "id": "Selesai"};
  let tutI = 0, tutMode = "base";
  function openTutorial(mode) { tutMode = mode === "admin" ? "admin" : "base"; tutI = 0; hideLayers(); renderTut(); $("#tut").hidden = false; }
  const tutSteps = () => tutMode === "admin" ? (ADMIN_TUT[(profile && profile.lang) || "ko"] || ADMIN_TUT.ko) : T().steps.filter(x => !x[2]);
  function tutEnd() {
    if (tutMode === "admin") { $("#tut").hidden = true; if (getSetting("관리 안내") !== "끝") setSetting("관리 안내", "끝"); return; }
    openSettings();
  }
  /* 관리자로 지정되면: 일반 사용법을 본 뒤(또는 다음에 열 때) 관리 안내를 한 번 */
  function maybeAdminTut() { if (isManager() && getSetting("관리 안내") !== "끝" && hasMain()) { openTutorial("admin"); return true; } return false; }
  function renderTut() {
    const t = T(), steps = tutSteps(), s = steps[tutI], last = tutI === steps.length - 1;
    $("#tutBody").innerHTML = `<p class="muted">${tutI + 1} / ${steps.length}</p><h2>${esc(s[0])}</h2><p>${esc(s[1])}</p>`;
    $("#tutPrev").textContent = t.prev; $("#tutPrev").hidden = tutI === 0;
    $("#tutNext").textContent = last ? (tutMode === "admin" ? (ADMIN_DONE[(profile && profile.lang) || "ko"] || ADMIN_DONE.ko) : t.go) : t.next;
    $("#tutSkip").textContent = t.skip; $("#tutSkip").hidden = last;
  }
  const SET_PATH = "0. 메인/설정/앱 설정.md";
  function settingsPath() { if (files.has(SET_PATH)) return SET_PATH; const f = [...files.keys()].find(p => /(^|\/)앱 설정\.md$/.test(p) && !files.get(p).deleted); return f || SET_PATH; }
  function getSetting(key) { const r = files.get(settingsPath()); if (!r || r.deleted) return null; const m = (r.text || "").match(new RegExp("^" + key + "\\s*:\\s*(.*)$", "m")); return m ? m[1].trim() : null; }
  function setSetting(key, val) {
    const p = settingsPath(), r = files.get(p), L = r && !r.deleted ? (r.text || "").split("\n") : [];
    const i = L.findIndex(l => new RegExp("^" + key + "\\s*:").test(l));
    if (i >= 0) L[i] = `${key}: ${val}`; else { while (L.length && !L[L.length - 1].trim()) L.pop(); L.push(`${key}: ${val}`); }
    if (p.includes("/")) vfs.mkdir(p.slice(0, p.lastIndexOf("/")));
    vfs.writeText(p, L.join("\n") + "\n");
  }
  function openSettings() {
    const t = T(); hideLayers();
    const cur = getSetting("탭"); const on = cur == null ? new Set(["memo", "pdf", "meal"]) : new Set(cur.split(",").map(s => s.trim()));
    const keys = profile && profile.is_root ? ["memo", "pdf", "meal"] : ["memo", "pdf"];
    $("#setTitle").textContent = t.setTitle; $("#setNote").textContent = t.setNote;
    $("#setTabs").innerHTML = keys.map(k => `<label class="row"><input type="checkbox" data-tab="${k}" ${on.has(k) ? "checked" : ""}> ${esc(t.tabs[k])}</label>`).join("");
    $("#setLayout").textContent = t.layout; $("#setStart").textContent = t.start;
    $("#set").hidden = false;
  }
  function introDone() { if (getSetting("처음 안내") === "아직") setSetting("처음 안내", "끝"); }
  function saveTabs() {
    const v = [...document.querySelectorAll("#setTabs input:checked")].map(i => i.dataset.tab);
    if (profile && !profile.is_root && getSetting("탭") != null) { const old = getSetting("탭").split(",").map(s => s.trim()); if (old.includes("meal")) v.push("meal"); }
    if (getSetting("탭") !== v.join(",")) { setSetting("탭", v.join(",")); setTimeout(refreshApp, 400); }
  }

  /* ---------------- 직원 첫 시작: 언어 고르기 → 빈 업무일지 ---------------- */
  const STARTER_TITLES = {
    ko: ["일정 목록", "To-Do", "협업", "완료 목록"],
    en: ["Schedule", "To-Do", "Collaboration", "Done"],
    vi: ["Lịch", "Việc cần làm", "Phối hợp", "Đã xong"],
    id: ["Jadwal", "Tugas", "Kolaborasi", "Selesai"],
    zh: ["日程", "待办", "协作", "已完成"],
    ja: ["予定", "やること", "協業", "完了"],
  };
  const STARTER_FILES = ["일정 목록", "To-Do", "협업", "완료 목록"];
  function createStarter(lang) {
    const t = STARTER_TITLES[lang] || STARTER_TITLES.ko;
    const main = STARTER_FILES.map((f, i) => `![[${f}|${t[i]}]]`).join("\n\n---\n\n") + "\n";
    vfs.mkdir("0. 메인"); vfs.mkdir("0. 메인/업무일지 구성품");
    for (const f of STARTER_FILES) if (!files.has(`0. 메인/업무일지 구성품/${f}.md`)) vfs.writeText(`0. 메인/업무일지 구성품/${f}.md`, "");
    vfs.writeText("0. 메인/- 0 업무일지.md", main);
    vfs.mkdir("0. 메인/달력");
    if (!files.has("0. 메인/달력/생일 목록.md")) vfs.writeText("0. 메인/달력/생일 목록.md", "");
    vfs.mkdir("0. 메인/설정");
    if (!files.has(SET_PATH)) vfs.writeText(SET_PATH, '탭: memo,pdf\n레이아웃: {"hide":["siri"]}\n일정 카테고리: [{"id":"sched"},{"id":"holi","off":true},{"id":"pers","off":true},{"id":"birth","off":true}]\n처음 안내: 아직\n');
  }
  async function chooseLang(lang) {
    $("#onbMsg").textContent = "";
    try { await sb("PATCH", `/rest/v1/profiles?id=eq.${sess.uid}`, { lang }); profile.lang = lang; LS.set("profile", profile); }
    catch (e) { if (!e.offline) { $("#onbMsg").textContent = e.message; return; } }
    createStarter(lang);
    I18N.refresh();
    await flushPersist();
    $("#onb").hidden = true;
    sync();
    loadApp();
    if (isStandalone()) openTutorial(); else showInstall();
  }
  const hasMain = () => [...files.entries()].some(([p, r]) => !r.deleted && /(^|\/)- 0 업무일지\.md$/.test(p));
  async function start() {
    hideLayers();
    $("#boot").hidden = false; $("#bootMsg").textContent = "기기에 저장된 내용을 여는 중…";
    chooseScreen();
    await loadLocal();
    state.conflicts = (await metaGet("conflicts")) || [];
    $("#pill").hidden = false; renderPill();
    const first = !(await store.firstDone());
    const exp = store.tokenExpires ? store.tokenExpires() : 0;
    if (exp && exp - Date.now() < 14 * 864e5) setTimeout(() => toast(`깃허브 토큰이 ${new Date(exp).toLocaleDateString()}에 끝납니다. 새 토큰을 만들어 메뉴 「깃허브 저장소 연결」에 넣어 주세요.`, 10000), 3000);
    if (first) {
      $("#bootMsg").textContent = "처음 내려받는 중…";
      progressCb = n => { $("#bootMsg").textContent = `처음 내려받는 중… ${n}개`; };
      await sync();
      progressCb = null;
    } else sync();
    $("#boot").hidden = true;
    if (hasMain() && getSetting("처음 안내") === "아직") { loadApp(); openTutorial(); return; }
    if (!hasMain()) {
      if (!profile.is_root) {                                        // 직원: 빈 업무일지로 시작
        const l = LS.get("langFresh", false) && LS.get("lang", "");   // 로그인 화면에서 막 고른 언어가 있으면 다시 묻지 않음
        LS.del("langFresh");
        if (l) { chooseLang(l); return; }
        $("#onb").hidden = false; return;
      }
      $("#empty").hidden = false;                                    // 최상위 관리자: 깃허브·볼트에서 복사
      $("#emptyUpload").hidden = !canVault;
      $("#emptyImport").hidden = store.id === "github";
      return;
    }
    loadApp();
    maybeAdminTut();
  }

  function bind() {
    $("#loginGoogle").onclick = googleLogin;
    $("#loginInvOpen").onclick = ev => { ev.preventDefault(); $("#loginInvBox").hidden = false; $("#loginInv").focus(); };
    $("#loginInvGo").onclick = loginInvite;
    $("#loginLangs").addEventListener("click", ev => { const b = ev.target.closest("button[data-lang]"); if (b) pickLoginLang(b.dataset.lang); });
    $("#loginLangBack").onclick = ev => { ev.preventDefault(); LS.del("lang"); showLogin($("#loginMsg").textContent); };
    $("#gateRetry").onclick = () => gate();
    $("#instNow").onclick = installNow;
    $("#instDone").onclick = installDone;
    $("#instSkip").onclick = installSkip;
    $("#instGo").onclick = installSkip;
    $("#gateLogout").onclick = logout;
    $("#pill").addEventListener("click", openMenu);
    $("#mClose").onclick = () => $("#menu").hidden = true;
    $("#mSync").onclick = () => { $("#menu").hidden = true; sync({ loud: true }); };
    $("#mSettings").onclick = () => { $("#menu").hidden = true; editSettings(); };
    $("#mName").onclick = () => { $("#menu").hidden = true; editMyName(); };
    $("#mLogout").onclick = logout;
    $("#mTeam").onclick = openTeam;
    $("#mHist").onclick = openHist;
    $("#mPlug").onclick = pluginLogin;
    $("#mReset").onclick = () => resetAll().catch(e => toast(e.message, 8000));
    $("#driveBtn").onclick = driveClick;
    $("#plugCopy").onclick = async () => { try { await navigator.clipboard.writeText($("#plugCode").value); toast("복사했습니다. 옵시디언 설정 > 업무일지 > 연결 코드에 붙여 넣어 주세요", 6000); } catch { $("#plugCode").select(); } };
    $("#plugClose").onclick = () => { $("#plugCode").value = ""; $("#plug").hidden = true; };
    $("#hQ").addEventListener("input", drawHist);
    $("#hList").addEventListener("click", histClick);
    $("#hClose").onclick = () => $("#hist").hidden = true;
    $("#mImport").onclick = () => { hideLayers(); $("#impMsg").textContent = ""; $("#imp").hidden = false; };
    $("#mVault").onclick = () => { $("#menu").hidden = true; vaultBackup().catch(e => toast("백업 실패: " + e.message, 6000)); };
    $("#mUpload").onclick = () => { $("#menu").hidden = true; vaultUpload().catch(e => toast("복사 실패: " + e.message, 8000)); };
    $("#onbLangs").addEventListener("click", ev => { const b = ev.target.closest("button[data-lang]"); if (b) chooseLang(b.dataset.lang); });
    $("#tutNext").onclick = () => { if (tutI < tutSteps().length - 1) { tutI++; renderTut(); } else tutEnd(); };
    $("#tutPrev").onclick = () => { if (tutI > 0) { tutI--; renderTut(); } };
    $("#tutSkip").onclick = tutEnd;
    $("#setStart").onclick = () => { saveTabs(); introDone(); $("#set").hidden = true; maybeAdminTut(); };
    $("#setLayout").onclick = () => { saveTabs(); introDone(); $("#set").hidden = true; setTimeout(() => { try { $("#app").contentDocument.getElementById("btnLayout").click(); } catch { } }, 900); };
    $("#mTut").onclick = openTutorial;
    $("#mSet").onclick = openSettings;
    $("#tInvite").onclick = () => makeInvite();
    $("#tList").addEventListener("click", teamAction);
    $("#tClose").onclick = closeTeam;
    /* 관리 탭 메뉴 버튼: 누른 버튼의 칸만 보임 (기본은 팀 관리) */
    $("#admNav").addEventListener("click", e => {
      const b = e.target.closest("button[data-adm]"); if (!b) return;
      document.querySelectorAll("#admNav button").forEach(x => x.classList.toggle("on", x === b));
      document.querySelectorAll("#team [data-admpane]").forEach(x => x.hidden = x.dataset.admpane !== b.dataset.adm);
      if (b.dataset.adm === "team") openTeam();
    });
    $("#nClose").onclick = closeNotice;
    $("#nNew").onclick = noticeCompose;
    $("#nCancel").onclick = () => noticeCancel();
    $("#nSend").onclick = noticeSend;
    $("#nForm").addEventListener("input", noticeKeep);
    $("#nForm").addEventListener("change", noticeKeep);
    $("#nList").addEventListener("click", async e => {
      const b = e.target.closest('button[data-a="ndel"]'); if (!b) return;
      if (!confirm("이 공지를 삭제할까요? 받은 사람 모두에게서 사라집니다.")) return;
      try { await rpc("delete_notice", { p_id: b.dataset.id }); notices = notices.filter(n => n.id !== b.dataset.id); drawNotices(); noticeBadge(); toast("삭제했습니다"); } catch (er) { toast(noticeErr(er)); }
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - loadNotices.at > 120000) { loadNotices.at = Date.now(); loadNotices(); } });
    setInterval(() => { if (!document.hidden) loadNotices(); }, 300000);
    $("#tGuide").onclick = () => openTutorial("admin");
    window.addEventListener("resize", () => { const el = $("#team"); if (el.classList.contains("page")) el.style.setProperty("--tt", teamTop() + "px"); });
    $("#tCopy").onclick = async () => { try { await navigator.clipboard.writeText($("#tLinkUrl").value); toast("복사했습니다"); } catch { $("#tLinkUrl").select(); } };
    $("#impForm").addEventListener("submit", async ev => {
      ev.preventDefault();
      const o = $("#iOwner").value.trim(), r = $("#iRepo").value.trim() || "worklog-data", t = $("#iToken").value.trim();
      if (!o || !t) { $("#impMsg").textContent = "깃허브 아이디와 토큰을 넣어 주세요."; return; }
      if (o.includes("@")) { $("#impMsg").textContent = "메일 주소가 아니라 깃허브 아이디(github.com/ 뒤의 이름)를 넣어 주세요."; return; }
      if (!confirm("깃허브의 글 파일을 Supabase로 복사합니다. 같은 이름의 파일은 깃허브 내용으로 바뀝니다. 깃허브 쪽은 아무것도 바뀌지 않습니다.\n\n계속할까요?")) return;
      $("#impGo").disabled = true;
      try {
        const res = await githubImport(o, r, t);
        $("#iToken").value = "";
        $("#impMsg").textContent = `끝났습니다. 글 파일 ${res.total}개 중 ${res.changed}개를 복사했습니다.`;
        if (hasMain()) { if (appLoaded) refreshApp(); }
      } catch (e) { $("#impMsg").textContent = e.offline ? "인터넷 연결을 확인해 주세요." : e.message; }
      finally { $("#impGo").disabled = false; }
    });
    $("#impClose").onclick = () => { $("#imp").hidden = true; if (!hasMain()) $("#empty").hidden = false; else if (!appLoaded) loadApp(); };
    $("#emptyUpload").onclick = () => vaultUpload().then(() => { if (hasMain()) $("#empty").hidden = true; }).catch(e => toast("복사 실패: " + e.message, 8000));
    $("#emptyImport").onclick = () => { $("#empty").hidden = true; $("#impMsg").textContent = ""; $("#imp").hidden = false; };
    $("#emptyRetry").onclick = async () => { await sync({ loud: true }); if (hasMain()) { $("#empty").hidden = true; loadApp(); } };
    $("#confAll").onclick = () => document.querySelectorAll("#conf input[type=checkbox]").forEach(i => i.checked = true);
    $("#confNone").onclick = () => document.querySelectorAll("#conf input[type=checkbox]").forEach(i => i.checked = false);
    $("#confApply").onclick = applyConflicts;
    $("#confLater").onclick = () => $("#conf").hidden = true;
    window.addEventListener("online", () => { state.online = true; sync(); });
    window.addEventListener("offline", () => { state.online = false; renderPill(); });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sync(); });
    window.addEventListener("focus", () => sync());
    setInterval(() => { if (!document.hidden) sync(); }, 60000);
    window.addEventListener("beforeunload", () => { flushPersist(); });
  }

  bind();
  /* 화면 번역: 고른 언어(프로필) · 아직 고르기 전(로그인·승인 대기)에는 브라우저 언어 */
  const navLang = () => { const l = (navigator.language || "ko").slice(0, 2).toLowerCase(); return ["ko", "en", "zh", "ja", "vi", "id"].includes(l) ? l : "en"; };
  const curLang = () => profile && (state.ready || profile.is_root || (profile.lang || "ko") !== "ko") ? profile.lang || "ko" : LS.get("lang", "") || navLang();
  const I18N = window.WLI18N ? WLI18N.start(document, window, curLang) : { refresh() { } };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { });
  /* 브라우저가 저장 공간을 임의로 비우지 않게 요청 (정전·공간 부족 대비) */
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist(); }).catch(() => { }); } catch { }
  if (!sess) showLogin(); else gate();
  window.__wl = { files, vfs, sync, state, profile: () => profile, store: () => store, screen: () => screenId };
})();
