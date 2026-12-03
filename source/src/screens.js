/* 화면 목록: 로그인한 사람이 보는 화면과, 그 화면이 쓰는 저장소(stores/ 폴더).
   - 직원: 그룹마다 관리 탭에서 고른 화면 (기본 journal = 업무일지 + Supabase)
   - 시스템 관리자 본인: 이 기기에 깃허브 저장소를 연결했으면 journal-mine (업무일지 + 깃허브)
   새 초대 방식이 생기면 여기에 화면을 하나 더 넣고, 관리 탭에서 그 그룹의 화면으로 고른다. */
(function () {
  "use strict";
  const list = {
    journal: { name: "업무일지", app: "app.html", store: "supabase" },
    /* 같은 화면, 저장만 표(wl_ 표)로. 처음 열 때 그 사람 브라우저가 자기 글을 표로 옮긴다 */
    "journal-db": { name: "업무일지 (DB)", app: "app.html", store: "db" },
    "journal-mine": { name: "업무일지 (시스템 관리자 본인 · 깃허브)", app: "app.html", store: "github", rootOnly: true },
  };
  window.WLScreens = {
    list,
    /* 관리 탭에서 그룹에 고를 수 있는 화면 */
    choices: () => Object.entries(list).filter(([, s]) => !s.rootOnly).map(([id, s]) => [id, s.name]),
    pick(profile, ghReady) {
      if (profile && profile.is_root) return ghReady ? "journal-mine" : "journal";
      const s = profile && profile.screen;
      return list[s] && !list[s].rootOnly ? s : "journal";
    },
  };
})();
