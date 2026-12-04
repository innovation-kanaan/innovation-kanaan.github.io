// 가짜 Supabase: 구글 로그인 돌려보내기, 토큰 갱신, files·profiles 조회, rpc 함수들 (1-schema.sql·3-sync.sql과 같은 규칙)
const crypto = require("crypto");
const b64u = o => Buffer.from(JSON.stringify(o)).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const WL = ["wl_settings", "wl_schedules", "wl_tasks", "wl_done", "wl_collab_people", "wl_collab_items", "wl_categories", "wl_category_items", "wl_notes", "wl_links"];
class MockSB {
  constructor() { this.users = new Map(); this.files = new Map(); this.invites = new Map(); this.groups = []; this.gm = []; this.hist = []; this.notices = []; this.reads = new Set(); this.wl = {}; this.wlh = []; this.down = false; this.calls = []; this.nextLogin = null; this.t = Date.parse("2026-11-28T00:00:00Z"); }
  now() { this.t += 1000; return new Date(this.t).toISOString(); }
  addUser(email, extra = {}) { const id = crypto.randomUUID(); this.users.set(id, { id, email, name: email.split("@")[0], status: "pending", manager_id: null, can_invite: false, is_root: false, ...extra }); return id; }
  byEmail(e) { return [...this.users.values()].find(u => u.email === e); }
  jwt(id) { return [b64u({ alg: "HS256" }), b64u({ sub: id, email: this.users.get(id).email, exp: Math.floor(Date.now() / 1000) + 3600 }), "sig"].join("."); }
  uidOf(h) { const a = (h.authorization || "").replace("Bearer ", ""); try { return JSON.parse(Buffer.from(a.split(".")[1], "base64").toString()).sub; } catch { return null; } }
  isUnder(target, boss) { if (target === boss) return false; const b = this.users.get(boss); if (b && b.is_root) return true; if (this.gm.some(m => m.user_id === target && (m.role === "member" ? this.manages(m.group_id, boss) : (this.grp(m.group_id).parent_id && this.manages(this.grp(m.group_id).parent_id, boss))))) return true; let cur = this.users.get(target), n = 0; while (cur && cur.manager_id && n++ < 50) { if (cur.manager_id === boss) return true; cur = this.users.get(cur.manager_id); } return false; }
  grp(id) { return this.groups.find(g => g.id === id); }
  manages(g, u) { const me = this.users.get(u); if (me && me.is_root && me.status === "active") return true; let c = this.grp(g), n = 0; while (c && n++ < 50) { if (this.gm.some(m => m.group_id === c.id && m.user_id === u && m.role === "manager")) return true; c = this.grp(c.parent_id); } return false; }
  admins(g, u) { const me = this.users.get(u); if (me && me.is_root) return true; const x = this.grp(g); return !!(x && x.parent_id && this.manages(x.parent_id, u)); }
  ensureGroup(uid) { let m = this.gm.find(m => m.user_id === uid && m.role === "manager"); if (m) return m.group_id; const u = this.users.get(uid); const id = crypto.randomUUID(); const boss = this.gm.find(x => x.user_id === u.manager_id && x.role === "manager"); this.groups.push({ id, name: u.name + " 팀", parent_id: boss ? boss.group_id : null }); this.gm.push({ group_id: id, user_id: uid, role: "manager" }); return id; }
  uninvited(id) { const u = this.users.get(id); return !!u && u.status === "pending" && !u.manager_id && !u.is_root && !this.gm.some(m => m.user_id === id); }
  active(uid) { const u = this.users.get(uid); return u && u.status === "active"; }
  fileKey(o, p) { return o + "\u0000" + p; }
  ownFiles(uid) { return [...this.files.values()].filter(f => f.owner === uid); }
  content(uid) { const o = {}; for (const f of this.ownFiles(uid)) if (!f.deleted_at) o[f.path] = f.content; return o; }
  serverEdit(uid, path, fn) { const k = this.fileKey(uid, path), f = this.files.get(k); const c = fn(f ? f.content : ""); const t = this.now(); this.files.set(k, { owner: uid, path, content: c, sha: crypto.createHash("md5").update(c).digest("hex"), updated_at: t, deleted_at: null }); }
  keep(owner, path, content, deleted) { this.hist.push({ id: this.hist.length + 1, owner, path, content, size: content.length, deleted, saved_at: this.now() }); }
  handle(method, url, headers, body) {
    const u = new URL(url), p = u.pathname; this.calls.push(method + " " + p);
    const j = (status, data) => ({ status, body: JSON.stringify(data) });
    if (p === "/auth/v1/authorize") {
      const id = this.nextLogin; const back = u.searchParams.get("redirect_to");
      return { status: 302, headers: { location: `${back}#access_token=${this.jwt(id)}&refresh_token=r-${id}&expires_in=3600&token_type=bearer` } };
    }
    if (p === "/auth/v1/token") { const id = body.refresh_token.slice(2); return this.users.has(id) ? j(200, { access_token: this.jwt(id), refresh_token: "r-" + id, expires_in: 3600 }) : j(400, { error: "invalid_grant" }); }
    if (p === "/auth/v1/logout") return j(204, null);
    if (p === "/rest/v1/rpc/invite_ok") { const i = this.invites.get((body || {}).invite_code); this.invChecks = (this.invChecks || 0) + 1; return j(200, !!i && !i.used_by); }
    const uid = this.uidOf(headers); if (!uid || !this.users.has(uid)) return j(401, { message: "JWT expired" });
    const me = this.users.get(uid);
    if (p === "/rest/v1/profiles" && method === "PATCH") {
      const id = (u.searchParams.get("id") || "").replace("eq.", "");
      if (id !== uid) return j(200, []);
      for (const k of Object.keys(body)) { if (!["name", "lang"].includes(k)) return j(403, { message: "permission denied for table profiles" }); me[k] = body[k]; }
      return j(204, null);
    }
    if (p === "/rest/v1/profiles") {
      const id = (u.searchParams.get("id") || "").replace("eq.", "");
      const t = this.users.get(id);
      const ok = t && (id === uid || id === me.manager_id || (this.active(uid) && this.isUnder(id, uid)) || (me.is_root && me.status === "active"));
      return j(200, ok ? [t] : []);
    }
    if (p === "/rest/v1/files" && method === "PATCH") {
      if (!this.active(uid) || (u.searchParams.get("owner") || "") !== "eq." + uid) return j(204, null);
      for (const f of this.ownFiles(uid)) { if (u.searchParams.get("deleted_at") === "is.null" && f.deleted_at) continue; if (body.deleted_at && !f.deleted_at) this.keep(uid, f.path, f.content, true); Object.assign(f, body); }
      return j(204, null);
    }
    if (p === "/rest/v1/files") {
      if (!this.active(uid)) return j(200, []);
      let rows = this.ownFiles(uid);
      const gt = u.searchParams.get("updated_at"); if (gt) rows = rows.filter(r => r.updated_at > gt.replace("gt.", ""));
      if (u.searchParams.get("deleted_at") === "is.null") rows = rows.filter(r => !r.deleted_at);
      const pe = u.searchParams.get("path"); if (pe) rows = rows.filter(r => r.path === pe.replace(/^eq\./, ""));
      rows.sort((a, b) => a.updated_at < b.updated_at ? -1 : a.updated_at > b.updated_at ? 1 : a.path < b.path ? -1 : 1);
      const off = +u.searchParams.get("offset") || 0, lim = +u.searchParams.get("limit") || 1000;
      return j(200, rows.slice(off, off + lim).map(({ owner, ...r }) => r));
    }
    const wt = p.match(/^\/rest\/v1\/(wl_\w+)$/);
    if (wt && wt[1] !== "wl_history") return this.wlRest(wt[1], method, u, uid, body, headers);
    if (p === "/rest/v1/wl_history") {
      if (!this.active(uid)) return j(200, []);
      return j(200, this.wlh.filter(h => h.owner === uid).slice().reverse().map(({ owner, ...h }) => h));
    }
    if (p === "/rest/v1/file_history") {
      if (!this.active(uid)) return j(200, []);
      let rows = this.hist.filter(h => h.owner === uid);
      const id = u.searchParams.get("id"); if (id) rows = rows.filter(h => String(h.id) === id.replace("eq.", ""));
      rows = rows.slice().reverse();
      const sel = (u.searchParams.get("select") || "").split(",");
      return j(200, rows.map(r => Object.fromEntries(sel.map(k => [k, r[k]]))));
    }
    const m = p.match(/^\/rest\/v1\/rpc\/(\w+)$/); if (!m) return j(404, { message: "unmocked " + p });
    const fn = m[1], a = body || {};
    const err = msg => j(400, { message: msg });
    switch (fn) {
      case "put_file": {
        if (!this.active(uid)) return j(403, { message: "new row violates row-level security policy" });
        const k = this.fileKey(uid, a.p_path), cur = this.files.get(k), s = crypto.createHash("md5").update(a.p_content).digest("hex");
        if (cur && !cur.deleted_at && cur.sha !== a.p_base && cur.sha !== s) return j(200, { conflict: true, sha: cur.sha, content: cur.content });
        if (cur && !cur.deleted_at && cur.content.split("\n").some(l => l.trim() && !a.p_content.split("\n").includes(l))) this.keep(uid, a.p_path, cur.content, false);
        const t = this.now(); this.files.set(k, { owner: uid, path: a.p_path, content: a.p_content, sha: s, updated_at: t, deleted_at: null });
        return j(200, { ok: true, sha: s, updated_at: t });
      }
      case "delete_file": {
        const k = this.fileKey(uid, a.p_path), cur = this.files.get(k);
        if (!cur || cur.deleted_at) return j(200, { ok: true });
        if (cur.sha !== a.p_base) return j(200, { conflict: true, sha: cur.sha, content: cur.content });
        this.keep(uid, a.p_path, cur.content, true);
        const t = this.now(); cur.deleted_at = t; cur.updated_at = t; return j(200, { ok: true });
      }
      case "create_invite": { if (!(this.active(uid) && (me.can_invite || me.is_root))) return err("no permission"); const g = a.p_group || this.ensureGroup(uid); if (!this.manages(g, uid)) return err("no permission"); const c = crypto.randomBytes(8).toString("hex"); this.invites.set(c, { manager_id: uid, group_id: g, used_by: null }); return j(200, c); }
      case "claim_invite": { const i = this.invites.get(a.invite_code); if (!i || i.used_by) return err("invalid invite"); if (me.status !== "pending" || me.manager_id) return err("already placed"); me.manager_id = i.manager_id; i.used_by = uid; if (i.group_id) this.gm.push({ group_id: i.group_id, user_id: uid, role: "member" }); return j(200, null); }
      case "approve_member": { if (this.uninvited(a.member)) return err("no invite"); const t = this.users.get(a.member); if (!this.active(uid) || !t || t.status !== "pending" || !(me.is_root || this.gm.some(m => m.user_id === a.member && this.manages(m.group_id, uid)))) return err("not your pending member"); t.status = "active"; return j(200, null); }
      case "my_groups": {
        if (!this.active(uid)) return j(200, []);
        return j(200, this.groups.filter(g => this.manages(g.id, uid)).map(g => ({ ...g, can_admin: this.admins(g.id, uid), members: this.gm.filter(m => m.group_id === g.id).map(m => { const p = this.users.get(m.user_id); const fs = this.ownFiles(p.id).map(f => f.updated_at).sort(); return { id: p.id, name: p.name, role: m.role, status: p.status, can_invite: p.can_invite, last_saved: fs.length ? fs[fs.length - 1] : null, del_req: p.del_req || null, others: this.gm.filter(x => x.user_id === p.id && x.group_id !== g.id).map(x => ({ name: this.grp(x.group_id).name, role: x.role })) }; }) })));
      }
      /* 그룹별 화면 (screens 기능 SQL): this.screens=false 면 아직 SQL 전 */
      case "group_screens": { if (this.screens === false) break; if (!me.is_root) return err("no permission"); return j(200, this.groups.map(g => ({ id: g.id, screen: g.screen || "journal" }))); }
      case "set_group_screen": { if (this.screens === false) break; if (!me.is_root) return err("no permission"); if (!/^[a-z0-9-]{1,40}$/.test(a.p_screen)) return err("bad screen"); this.grp(a.g).screen = a.p_screen; return j(200, null); }
      case "my_screen": { if (this.screens === false) break; const gs = this.gm.filter(m => m.user_id === uid).map(m => this.grp(m.group_id).screen || "journal"); return j(200, !gs.length || gs.includes("journal") ? "journal" : gs.sort()[0]); }
      case "create_group": { if (a.p_parent ? !this.manages(a.p_parent, uid) : !me.is_root) return err("no permission"); const id = crypto.randomUUID(); this.groups.push({ id, name: a.p_name, parent_id: a.p_parent || null }); return j(200, id); }
      case "rename_group": { if (!this.manages(a.g, uid)) return err("no permission"); this.grp(a.g).name = a.p_name; return j(200, null); }
      case "move_group": { if (!this.admins(a.g, uid) || (a.new_parent ? !this.manages(a.new_parent, uid) : !me.is_root)) return err("no permission"); let c = this.grp(a.new_parent); while (c) { if (c.id === a.g) return err("loop"); c = this.grp(c.parent_id); } this.grp(a.g).parent_id = a.new_parent || null; return j(200, null); }
      case "delete_group": { if (!this.admins(a.g, uid)) return err("no permission"); if (this.gm.some(m => m.group_id === a.g) || this.groups.some(g => g.parent_id === a.g)) return err("not empty"); this.groups = this.groups.filter(g => g.id !== a.g); return j(200, null); }
      case "set_group_role": {
        const cur = this.gm.find(m => m.group_id === a.g && m.user_id === a.member);
        if ((a.p_role === "manager" || (cur && cur.role === "manager")) && !this.admins(a.g, uid)) return err("no permission");
        if (!this.manages(a.g, uid) || !(me.is_root || this.isUnder(a.member, uid))) return err("no permission");
        if (!a.p_role) { if (!cur) return j(200, null); if (!this.gm.some(m => m.user_id === a.member && m.group_id !== a.g)) return err("last group"); this.gm = this.gm.filter(m => m !== cur); }
        else if (cur) cur.role = a.p_role; else this.gm.push({ group_id: a.g, user_id: a.member, role: a.p_role });
        const t = this.users.get(a.member); if (!t.is_root) t.can_invite = this.gm.some(m => m.user_id === a.member && m.role === "manager"); return j(200, null);
      }
      case "restore_file": {
        const h = this.hist.find(x => x.id === a.p_id && x.owner === uid); if (!h) return err("not found");
        const k = this.fileKey(uid, h.path), cur = this.files.get(k);
        if (cur && !cur.deleted_at && cur.content !== h.content) this.keep(uid, h.path, cur.content, false);
        const t = this.now(); this.files.set(k, { owner: uid, path: h.path, content: h.content, sha: crypto.createHash("md5").update(h.content).digest("hex"), updated_at: t, deleted_at: null });
        return j(200, { ok: true });
      }
      case "set_member_status": { if (!(this.active(uid) && this.isUnder(a.member, uid))) return err("no permission"); const t = this.users.get(a.member); if (t.status !== "pending") t.status = a.new_status; if (a.new_status === "active") t.del_req = null; return j(200, null); }
      case "set_member_name": { if (!(a.p_name || "").trim()) return err("bad name"); if (!(this.active(uid) && (this.isUnder(a.member, uid) || me.is_root))) return err("no permission"); this.users.get(a.member).name = a.p_name.trim(); return j(200, null); }
      case "request_delete": { if (!(this.active(uid) && this.isUnder(a.member, uid))) return err("no permission"); const t = this.users.get(a.member); if (a.p_on && t.status !== "disabled") return err("stop first"); t.del_req = a.p_on ? this.now() : null; t.del_by = a.p_on ? uid : null; return j(200, null); }
      case "delete_member": { if (!(this.active(uid) && me.is_root) || a.member === uid) return err("no permission"); const t = this.users.get(a.member); if (!t || t.status !== "disabled") return err("stop first"); this.users.delete(a.member); this.gm = this.gm.filter(x => x.user_id !== a.member); for (const [k, f] of this.files) if (f.owner === a.member) this.files.delete(k); this.hist = this.hist.filter(h => h.owner !== a.member); return j(200, null); }
      case "my_notices": {
        if (!this.active(uid)) return j(200, []);
        const ups = new Set(); for (const x of this.gm.filter(x => x.user_id === uid)) { let c = this.grp(x.group_id), n = 0; while (c && n++ < 50) { ups.add(c.id); c = this.grp(c.parent_id); } }
        return j(200, this.notices.filter(n => n.to_all || n.author === uid || n.group_ids.some(g => ups.has(g) || this.manages(g, uid))).slice().reverse().map(n => ({ id: n.id, author_name: (this.users.get(n.author) || {}).name || "", title: n.title, body: n.body, to_all: n.to_all, group_names: n.group_ids.map(g => (this.grp(g) || {}).name).filter(Boolean), created_at: n.created_at, is_read: this.reads.has(n.id + uid), can_delete: n.author === uid || me.is_root })));
      }
      case "post_notice": {
        if (!this.active(uid)) return err("no permission");
        if (!(a.p_title || "").trim() || !(a.p_body || "").trim()) return err("empty");
        if (a.p_all && !me.is_root) return err("no permission");
        const gs = a.p_groups || []; if (!a.p_all && !gs.length) return err("no target");
        if (gs.some(g => !this.manages(g, uid))) return err("no permission");
        const id = crypto.randomUUID(); this.notices.push({ id, author: uid, title: { "*": a.p_title.trim() }, body: { "*": a.p_body }, to_all: !!a.p_all, group_ids: a.p_all ? [] : gs, created_at: this.now() }); this.reads.add(id + uid); return j(200, id);
      }
      case "delete_notice": { const n = this.notices.find(n => n.id === a.p_id); if (!this.active(uid) || !n || !(me.is_root || n.author === uid)) return err("no permission"); this.notices = this.notices.filter(x => x !== n); return j(200, null); }
      case "read_notices": { for (const id of a.p_ids || []) this.reads.add(id + uid); return j(200, null); }
      case "drop_me_if_uninvited": { if (!uid || !this.uninvited(uid)) return j(200, false); this.users.delete(uid); this.dropped = (this.dropped || 0) + 1; return j(200, true); }
      case "uninvited_people": { if (!(this.active(uid) && me.is_root)) return j(200, []); return j(200, [...this.users.values()].filter(u => this.uninvited(u.id)).map(u => ({ id: u.id, name: u.name, email: u.email || "", created_at: "2026-12-01T00:00:00Z", last_sign_in: null }))); }
      case "delete_uninvited": { if (!(this.active(uid) && me.is_root)) return err("no permission"); if (a.member === uid || !this.uninvited(a.member)) return err("not uninvited"); this.users.delete(a.member); return j(200, null); }
      case "loose_people": { if (!(this.active(uid) && me.is_root)) return j(200, []); return j(200, [...this.users.values()].filter(u => u.id !== uid && !this.gm.some(x => x.user_id === u.id) && !this.uninvited(u.id)).map(u => ({ id: u.id, name: u.name, status: u.status, del_req: u.del_req || null }))); }
      case "set_can_invite": { if (!(this.active(uid) && this.isUnder(a.member, uid))) return err("no permission"); this.users.get(a.member).can_invite = a.allow; return j(200, null); }
      case "move_member": {
        if (!(this.active(uid) && this.manages(a.from_group, uid) && this.manages(a.to_group, uid))) return err("no permission");
        const m = this.gm.find(x => x.group_id === a.from_group && x.user_id === a.member && x.role === "member"); if (!m) return err("not member");
        if (this.gm.some(x => x.group_id === a.to_group && x.user_id === a.member)) this.gm = this.gm.filter(x => x !== m); else m.group_id = a.to_group;
        return j(200, null);
      }
      case "team_status": {
        if (!this.active(uid)) return j(200, []);
        const rows = [...this.users.values()].filter(t => (this.isUnder(t.id, uid) || (me.is_root && t.id !== uid)) && !this.uninvited(t.id)).map(t => {
          const fs = this.ownFiles(t.id).map(f => f.updated_at).sort(); return { id: t.id, name: t.name, manager_id: t.manager_id, status: t.status, can_invite: t.can_invite, last_saved: fs.length ? fs[fs.length - 1] : null };
        });
        return j(200, rows);
      }
    }
    if (fn === "wl_pull") {
      if (!this.active(uid)) return err("no permission");
      const out = { now: this.now() };
      for (const t of WL) out[t] = this.wlRows(t).filter(r => r.owner === uid && (a.p_since ? r.updated_at > a.p_since : !r.deleted_at)).sort((x, y) => x.updated_at < y.updated_at ? -1 : 1).map(r => ({ ...r }));
      return j(200, out);
    }
    if (fn === "wl_restore") {
      const h = this.wlh.find(x => x.id === a.p_id && x.owner === uid); if (!h) return err("not found");
      const cur = this.wlRows(h.tbl).find(r => r.id === h.item_id);
      if (cur && !cur.deleted_at) this.wlKeep(cur, h.tbl, false);
      const row = { ...h.row, deleted_at: null, rev: cur ? cur.rev + 1 : 1, updated_at: this.now() };
      this.wl[h.tbl].set(h.item_id, row);
      return j(200, { ok: true });
    }
    return j(404, { message: "unmocked rpc " + fn });
  }
  wlRows(t) { this.wl[t] = this.wl[t] || new Map(); return [...this.wl[t].values()]; }
  wlKeep(old, t, deleted) { this.wlh.push({ id: this.wlh.length + 1, owner: old.owner, tbl: t, item_id: old.id, row: { ...old }, deleted, saved_at: this.now() }); }
  /* 8-tables.sql 과 같은 규칙: 본인만, 판 번호, 지우기는 표시만, 예전 내용 보관 */
  wlRest(t, method, u, uid, body, headers) {
    const j = (status, data) => ({ status, body: JSON.stringify(data) });
    this.wl[t] = this.wl[t] || new Map();
    if (!this.active(uid)) return method === "GET" ? j(200, []) : j(403, { message: "new row violates row-level security policy" });
    const q = k => { const v = u.searchParams.get(k); return v == null ? null : v.replace(/^(eq|is)\./, ""); };
    if (method === "GET") return j(200, this.wlRows(t).filter(r => r.owner === uid));
    if (method === "POST") {
      const list = Array.isArray(body) ? body : [body], out = [];
      for (const b of list) {
        const row = { id: b.id || crypto.randomUUID(), ...b, owner: uid, rev: 1, updated_at: this.now(), deleted_at: null };
        if (this.wl[t].has(row.id)) return j(409, { message: "duplicate key value violates unique constraint" });
        if (t === "wl_settings" && this.wlRows(t).some(r => r.owner === uid)) return j(409, { message: "duplicate key value violates unique constraint \"wl_settings_owner_key\"" });
        if (t === "wl_notes" && this.wlRows(t).some(r => r.owner === uid && !r.deleted_at && r.folder === row.folder && r.title === row.title)) return j(409, { message: "duplicate key value violates unique constraint \"wl_notes_title_uq\"" });
        out.push(row);
      }
      for (const r of out) this.wl[t].set(r.id, r);
      this.wlPosts = (this.wlPosts || 0) + out.length;
      return j(201, out.map(r => ({ ...r })));
    }
    if (method === "PATCH") {
      const id = q("id"), rev = q("rev"), own = q("owner"), del = u.searchParams.get("deleted_at");
      const out = [];
      for (const r of this.wlRows(t)) {
        if (r.owner !== uid || (id && r.id !== id) || (rev && String(r.rev) !== rev) || (own && own !== uid) || (del === "is.null" && r.deleted_at)) continue;
        if (!id && !own) continue;
        const { id: _i, owner: _o, rev: _r, updated_at: _u, ...rest } = body;
        if (!r.deleted_at) { if (rest.deleted_at) this.wlKeep(r, t, true); else if (Object.keys(rest).some(k => k !== "sort" && rest[k] !== r[k])) this.wlKeep(r, t, false); }
        Object.assign(r, rest, { rev: r.rev + 1, updated_at: this.now() });
        out.push({ ...r });
      }
      this.wlPatches = (this.wlPatches || 0) + out.length;
      return (headers.prefer || "").includes("representation") ? j(200, out) : j(204, null);
    }
    return j(405, { message: "method" });
  }
  async route(ctx) {
    await ctx.route("https://tidzulhmfcsupzxoxicd.supabase.co/**", async route => {
      if (this.down) return route.abort("internetdisconnected");
      const req = route.request();
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
      const r = this.handle(req.method(), req.url(), req.headers(), req.postData() ? JSON.parse(req.postData()) : null);
      await route.fulfill({ status: r.status, contentType: "application/json", body: r.body || "", headers: { "access-control-allow-origin": "*", ...(r.headers || {}) } });
    });
  }
}
module.exports = MockSB;
