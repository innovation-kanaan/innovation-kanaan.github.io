/* 사진 → 구글 드라이브 시험 (가짜 구글 로그인·가짜 드라이브)
   기기 A에서 찍은 사진이 드라이브에 올라가고, 기기 B는 드라이브에서 받아 보여 준다. 지우면 드라이브 휴지통으로.
   실행: (ik-app 폴더를 8125번으로 띄운 뒤) node drive.js <볼트 폴더> */
const { chromium } = require("playwright");
/* 로그인 화면은 언어부터 고른다: 시험에서는 고른 뒤 「막 고름」 표시를 지워 직원 언어 고르기 화면도 그대로 보게 */
const pickLang = async (p, l = "ko") => { if (await p.isVisible("#loginLangStep")) { await p.click(`#loginLangs button[data-lang="${l}"]`); await p.evaluate(() => localStorage.removeItem("wl-langFresh")); } };
const fs = require("fs");
const MockSB = require("./mocksb.js");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const check = (ok, msg) => { console.log((ok ? "✓ " : "✗ ") + msg); if (!ok) fails++; };
const VAULT = process.argv[2];

class MockDrive {
  constructor() { this.files = []; this.n = 0; this.calls = []; }
  handle(method, url, headers, body) {
    const u = new URL(url); this.calls.push(method + " " + u.pathname);
    const j = (status, o) => ({ status, body: JSON.stringify(o), contentType: "application/json" });
    if (headers.authorization !== "Bearer gtok") return j(401, { error: "unauth" });
    if (u.pathname === "/upload/drive/v3/files" && method === "POST") {
      const s = body.toString("latin1"), parts = s.split("--wlb");
      const meta = JSON.parse(Buffer.from(parts[1].split("\r\n\r\n")[1].replace(/\r\n$/, ""), "latin1").toString("utf8"));
      const raw = parts[2].slice(parts[2].indexOf("\r\n\r\n") + 4).replace(/\r\n$/, "");
      const f = { id: "f" + (++this.n), ...meta, bytes: Buffer.from(raw, "latin1"), trashed: false, modifiedTime: new Date().toISOString() };
      this.files.push(f); return j(200, { id: f.id });
    }
    if (u.pathname === "/drive/v3/files" && method === "POST") { const m = JSON.parse(body.toString()); const f = { id: "d" + (++this.n), ...m, trashed: false }; this.files.push(f); return j(200, { id: f.id }); }
    if (u.pathname === "/drive/v3/files" && method === "GET") {
      const q = u.searchParams.get("q"); let l = this.files.filter(f => !f.trashed);
      if (/mimeType='application\/vnd.google-apps.folder'/.test(q)) l = l.filter(f => f.mimeType === "application/vnd.google-apps.folder" && q.includes(`name='${f.name}'`));
      else l = l.filter(f => f.appProperties && f.appProperties.wl === "1");
      return j(200, { files: l.map(f => ({ id: f.id, name: f.name, description: f.description, size: String(f.bytes ? f.bytes.length : 0), modifiedTime: f.modifiedTime })) });
    }
    const m = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (m) {
      const f = this.files.find(x => x.id === decodeURIComponent(m[1])); if (!f) return j(404, {});
      if (method === "GET" && u.searchParams.get("alt") === "media") return { status: 200, body: f.bytes, contentType: "image/jpeg" };
      if (method === "PATCH") { Object.assign(f, JSON.parse(body.toString())); return j(200, { id: f.id }); }
    }
    return j(404, { error: "unmocked " + method + " " + u.pathname });
  }
}
const GIS = `window.google = { accounts: { oauth2: {
  initTokenClient: o => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: "gtok", expires_in: 3600 }), 20) }),
  hasGrantedAllScopes: () => true } } };`;

(async () => {
  const sb = new MockSB(), dr = new MockDrive();
  const me = sb.addUser("boss@x.com", { status: "active", is_root: true, can_invite: true, lang: "ko" });
  const main = fs.readFileSync(VAULT + "/0. 메인/- 0 업무일지.md", "utf8");
  sb.serverEdit(me, "0. 메인/- 0 업무일지.md", () => main);
  const PHOTO = "0. 메인/사진/사진 2026-11-28 130501.jpg";
  const jpg = fs.readFileSync(require("path").join(__dirname, "../../icons/icon-192.png"));
  const b = await chromium.launch();
  const dev = async () => {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 900 }, serviceWorkers: "block", locale: "ko-KR" });
    await ctx.addInitScript(() => { window.WL_GOOGLE_CLIENT_ID = "test.apps.googleusercontent.com"; });
    await sb.route(ctx);
    await ctx.route("https://accounts.google.com/gsi/client", r => r.fulfill({ status: 200, contentType: "text/javascript", body: GIS }));
    await ctx.route("https://www.googleapis.com/**", async r => { const q = r.request(); const res = dr.handle(q.method(), q.url(), q.headers(), q.postDataBuffer() || Buffer.alloc(0)); await r.fulfill({ status: res.status, contentType: res.contentType, body: res.body, headers: { "access-control-allow-origin": "*" } }); });
    const p = await ctx.newPage(); p.on("pageerror", e => console.log("pageerror", e.message));
    await p.goto("http://localhost:8125/"); await p.waitForSelector("#login:not([hidden])");
    sb.nextLogin = me; await pickLang(p); await p.click("#loginGoogle"); await p.waitForSelector("#app:not([hidden])", { timeout: 30000 }); await sleep(2500); if (!(await p.isHidden("#tut"))) await p.click("#tutSkip");
    return p;
  };
  const A = await dev();
  check(await A.isHidden("#driveBtn"), "사진이 없으면 드라이브 버튼 없음");
  await A.evaluate(async ([p, b]) => { await window.__wl.vfs.writeBin(p, new Uint8Array(b)); window.__wl.vfs.writeText("0. 메인/업무일지 구성품/To-Do.md", "- 현장 확인\n\t![[사진 2026-11-28 130501.jpg]]\n"); }, [PHOTO, [...jpg]]);
  await sleep(500);
  check(!(await A.isHidden("#driveBtn")) && /1장/.test(await A.textContent("#driveBtn")), "새 사진 → 「드라이브에 사진 올리기 (1장)」 버튼: " + await A.textContent("#driveBtn"));
  await A.click("#driveBtn"); await sleep(1500);
  const up = dr.files.find(f => f.description === PHOTO);
  check(up && up.bytes.equals(jpg) && up.parents && dr.files.some(f => f.id === up.parents[0] && f.name === "업무일지 사진"), "드라이브 「업무일지 사진」 폴더에 원래 사진 그대로 올라감");
  check(await A.isHidden("#driveBtn"), "올린 뒤 버튼 사라짐");
  check(!Object.keys(sb.content(me)).some(p => /\.jpg$/.test(p)), "사진은 Supabase에 올라가지 않음");
  await sleep(3000);
  // 기기 B: 일지에 사진이 있는데 이 기기에 없음 → 버튼 → 드라이브에서 받아 보여 줌
  const B = await dev();
  const fB = () => B.frames().find(f => f.url().includes("app.html"));
  await sleep(1500);
  check(!(await B.isHidden("#driveBtn")) && /사진 보기/.test(await B.textContent("#driveBtn")), "다른 기기: 「드라이브 사진 보기」 버튼");
  await B.click("#driveBtn"); await sleep(3000);
  const imgs = await fB().evaluate(() => document.querySelectorAll("img.embimg").length);
  check(imgs === 1, "드라이브에서 받아 일지에 사진이 보임 (" + imgs + ")");
  const got = await B.evaluate(async p => [...(await window.__wl.vfs.readBin(p))], PHOTO);
  check(Buffer.from(got).equals(jpg), "받은 사진이 원래 사진과 같음");
  // 지우면 드라이브 휴지통으로
  await B.evaluate(p => window.__wl.vfs.remove(p), PHOTO); await sleep(1500);
  check(up.trashed === true, "앱에서 지운 사진은 드라이브 휴지통으로 (30일 동안 되살릴 수 있음)");
  await A.screenshot({ path: "/tmp/claude-0/drive-a.png" });
  await b.close();
  console.log(fails ? `실패 ${fails}개` : "모두 통과");
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
