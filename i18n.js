/* 화면 번역 (ko → en·zh·ja·vi·id)
   - 앱 코드는 한국어 그대로 두고, 화면에 나온 글자(텍스트·title·placeholder·aria-label)와
     confirm/alert/prompt 문구만 바꾼다. 파일 이름·파일 내용·사용자가 쓴 글은 건드리지 않는다.
   - 사전(D)에 통째로 있거나 틀(P)에 맞을 때만 바꾸므로, 사용자가 쓴 글은 그대로 남는다.
   - 순서: [en, zh, ja, vi, id] */
(function () {
  const LANGS = ["en", "zh", "ja", "vi", "id"];
  const HANGUL = /[가-힣ㄱ-ㆎ]/;

  /* ---------- 날짜 ---------- */
  const WD_KO = "일월화수목금토";
  const WD = {
    en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    zh: ["周日", "周一", "周二", "周三", "周四", "周五", "周六"],
    ja: ["日", "月", "火", "水", "木", "金", "土"],
    vi: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
    id: ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"],
  };
  const MON = {
    en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    enl: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
    idl: ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"],
  };
  const wd = (k, L) => WD[L][WD_KO.indexOf(k)];
  const ym = (y, m, L) => ({ en: `${MON.enl[m - 1]} ${y}`, zh: `${y}年${m}月`, ja: `${y}年${m}月`, vi: `Tháng ${m} năm ${y}`, id: `${MON.idl[m - 1]} ${y}` })[L];
  const md = (m, d, L) => ({ en: `${MON.en[m - 1]} ${d}`, zh: `${m}月${d}日`, ja: `${m}月${d}日`, vi: `${d}/${m}`, id: `${d} ${MON.id[m - 1]}` })[L];
  /* 글 안 어디에 있든 바꾸는 날짜 조각 */
  const G = [
    [/(\d{4})년 (\d{1,2})월/g, (L, y, m) => ym(+y, +m, L)],
    [/(\d{1,2})월 (\d{1,2})일/g, (L, m, d) => md(+m, +d, L)],
    [/(\d{1,2}\/\d{1,2})( ?)([일월화수목금토])(?![가-힣])/g, (L, a, s, w) => a + s + wd(w, L)],
    [/\(([일월화수목금토])\)/g, (L, w) => "(" + wd(w, L) + ")"],
    [/(\d+)주차/g, (L, n) => ({ en: `Week ${n}`, zh: `第${n}周`, ja: `第${n}週`, vi: `Tuần ${n}`, id: `Minggu ${n}` })[L]],
    [/(\d+)열(?![가-힣])/g, (L, n) => ({ en: `${n} col`, zh: `${n}列`, ja: `${n}列`, vi: `${n} cột`, id: `${n} kolom` })[L]],
  ];

  /* ---------- 통째로 바꾸는 문구 ---------- */
  const D = {
    // 탭·패널 이름
    "업무일지": ["Work Journal", "工作日志", "業務日誌", "Nhật ký công việc", "Jurnal Kerja"],
    "메모": ["Memo", "备忘", "メモ", "Ghi chú", "Memo"],
    "자료": ["Files", "资料", "資料", "Tài liệu", "Berkas"],
    "식수인원관리": ["Meal count", "用餐人数", "食数管理", "Suất ăn", "Jumlah makan"],
    "식수인원": ["Meal count", "用餐人数", "食数", "Suất ăn", "Jumlah makan"],
    "일정": ["Schedule", "日程", "予定", "Lịch", "Jadwal"],
    "일정 목록": ["Schedule", "日程", "予定", "Lịch", "Jadwal"],
    "협업": ["Collaboration", "协作", "協業", "Phối hợp", "Kolaborasi"],
    "구상중": ["Ideas", "构想", "構想中", "Ý tưởng", "Ide"],
    "완료 목록": ["Done", "已完成", "完了", "Đã xong", "Selesai"],
    "달력": ["Calendar", "日历", "カレンダー", "Lịch tháng", "Kalender"],
    "설정": ["Settings", "设置", "設定", "Cài đặt", "Pengaturan"],
    "앱 설정": ["App settings", "应用设置", "アプリ設定", "Cài đặt ứng dụng", "Pengaturan aplikasi"],
    "생일": ["Birthday", "生日", "誕生日", "Sinh nhật", "Ulang tahun"],
    "생일 목록": ["Birthdays", "生日列表", "誕生日リスト", "Danh sách sinh nhật", "Daftar ulang tahun"],
    "휴일": ["Holiday", "假日", "休日", "Ngày nghỉ", "Hari libur"],
    "휴일 목록": ["Holidays", "假日列表", "休日リスト", "Danh sách ngày nghỉ", "Daftar hari libur"],
    "개인 일정": ["Personal", "个人日程", "個人の予定", "Lịch cá nhân", "Jadwal pribadi"],
    "일정 카테고리": ["Schedule categories", "日程分类", "予定カテゴリー", "Danh mục lịch", "Kategori jadwal"],
    "카테고리": ["Category", "分类", "カテゴリー", "Danh mục", "Kategori"],
    "레이아웃": ["Layout", "布局", "レイアウト", "Bố cục", "Tata letak"],
    "옵시디언": ["Obsidian", "Obsidian", "Obsidian", "Obsidian", "Obsidian"],
    "볼트": ["Vault", "仓库", "保管庫", "Vault", "Vault"],
    "볼트 폴더": ["Vault folder", "仓库文件夹", "保管庫フォルダ", "Thư mục vault", "Folder vault"],
    "노트": ["Note", "笔记", "ノート", "Ghi chú", "Catatan"],
    "특별": ["Special", "特别", "特別", "Đặc biệt", "Spesial"],
    "아침": ["Breakfast", "早餐", "朝食", "Bữa sáng", "Sarapan"],
    "점심": ["Lunch", "午餐", "昼食", "Bữa trưa", "Makan siang"],
    "저녁": ["Dinner", "晚餐", "夕食", "Bữa tối", "Makan malam"],
    "인원": ["People", "人数", "人数", "Số người", "Orang"],
    "인원 요약": ["Headcount summary", "人数汇总", "人数まとめ", "Tổng số người", "Ringkasan jumlah"],
    "인원 목록": ["People list", "人员名单", "人員リスト", "Danh sách người", "Daftar orang"],
    "인원 목록 관리": ["Manage people list", "管理人员名单", "人員リストの管理", "Quản lý danh sách người", "Kelola daftar orang"],
    "인원 목록 닫기": ["Close people list", "关闭人员名单", "人員リストを閉じる", "Đóng danh sách người", "Tutup daftar orang"],
    "전달용 텍스트": ["Text to send", "发送用文本", "送信用テキスト", "Văn bản để gửi", "Teks untuk dikirim"],
    "일별 보기": ["Daily view", "按日查看", "日別表示", "Xem theo ngày", "Tampilan harian"],
    "스페셜 보기": ["Special view", "特别查看", "特別表示", "Xem đặc biệt", "Tampilan spesial"],
    "캡처용 · 아침·점심·저녁": ["For screenshots · breakfast, lunch, dinner", "截图用 · 早餐·午餐·晚餐", "キャプチャ用 · 朝食・昼食・夕食", "Để chụp màn hình · sáng, trưa, tối", "Untuk tangkapan layar · sarapan, siang, malam"],
    "캡처용 · 스페셜과 메뉴": ["For screenshots · specials and menu", "截图用 · 特别与菜单", "キャプチャ用 · 特別とメニュー", "Để chụp màn hình · đặc biệt và thực đơn", "Untuk tangkapan layar · spesial dan menu"],
    "토요일 숨기기": ["Hide Saturday", "隐藏周六", "土曜日を隠す", "Ẩn thứ Bảy", "Sembunyikan Sabtu"],
    "일요일 숨기기": ["Hide Sunday", "隐藏周日", "日曜日を隠す", "Ẩn Chủ nhật", "Sembunyikan Minggu"],
    "이번 주": ["This week", "本周", "今週", "Tuần này", "Minggu ini"],
    "주차": ["Wk", "周", "週", "Tuần", "Mgg"],
    "이번주 완료하기 →": ["Finish this week →", "完成本周 →", "今週を完了 →", "Hoàn tất tuần này →", "Selesaikan minggu ini →"],
    "앞 주 내용 복사": ["Copy previous week", "复制上一周", "前の週をコピー", "Chép tuần trước", "Salin minggu lalu"],
    "이 날 복사": ["Copy this day", "复制这一天", "この日をコピー", "Chép ngày này", "Salin hari ini"],
    "주간 전체 복사": ["Copy whole week", "复制整周", "週全体をコピー", "Chép cả tuần", "Salin seminggu"],
    "이름: 한글": ["Names: Korean", "名字：韩文", "名前：韓国語", "Tên: tiếng Hàn", "Nama: Korea"],
    "이름: Nama": ["Names: Nama", "名字：Nama", "名前：Nama", "Tên: Nama", "Nama: Nama"],
    "Spesial · 도시락 등 별도 준비": ["Special · lunch boxes etc. prepared separately", "Spesial · 便当等另行准备", "Spesial · 弁当など別途準備", "Spesial · cơm hộp v.v. chuẩn bị riêng", "Spesial · bekal dll. disiapkan terpisah"],
    "제목 (예: GOTBAG 도시락, 바이어 점심)": ["Title (e.g. GOTBAG lunch box, buyer lunch)", "标题（例：GOTBAG 便当、买家午餐）", "タイトル（例：GOTBAG 弁当、バイヤーの昼食）", "Tiêu đề (vd: cơm hộp GOTBAG, bữa trưa với khách)", "Judul (mis. bekal GOTBAG, makan siang pembeli)"],
    "메뉴 / 메모 (여러 줄 가능)\n예) 비빔밥, 잡채\n채식 2인분": ["Menu / memo (several lines OK)\ne.g. bibimbap, japchae\nvegetarian ×2", "菜单 / 备注（可多行）\n例）拌饭、杂菜\n素食 2 份", "メニュー / メモ（複数行可）\n例）ビビンバ、チャプチェ\nベジタリアン 2人分", "Thực đơn / ghi chú (nhiều dòng được)\nvd: bibimbap, japchae\nchay 2 suất", "Menu / catatan (boleh beberapa baris)\nmis. bibimbap, japchae\nvegetarian 2 porsi"],
    "메뉴": ["Menu", "菜单", "メニュー", "Thực đơn", "Menu"],
    "인원수": ["Headcount", "人数", "人数", "Số người", "Jumlah orang"],
    "스페셜 없음": ["No specials", "无特别", "特別なし", "Không có đặc biệt", "Tidak ada spesial"],
    "직원": ["Staff", "员工", "社員", "Nhân viên", "Staf"],
    "손님": ["Guest", "客人", "お客様", "Khách", "Tamu"],

    // 공통 버튼
    "편집": ["Edit", "编辑", "編集", "Sửa", "Edit"],
    "삭제": ["Delete", "删除", "削除", "Xóa", "Hapus"],
    "추가": ["Add", "添加", "追加", "Thêm", "Tambah"],
    "+ 추가": ["+ Add", "+ 添加", "+ 追加", "+ Thêm", "+ Tambah"],
    "저장": ["Save", "保存", "保存", "Lưu", "Simpan"],
    "저장 (⌘↵)": ["Save (⌘↵)", "保存 (⌘↵)", "保存 (⌘↵)", "Lưu (⌘↵)", "Simpan (⌘↵)"],
    "취소": ["Cancel", "取消", "キャンセル", "Hủy", "Batal"],
    "닫기": ["Close", "关闭", "閉じる", "Đóng", "Tutup"],
    "만들기": ["Create", "创建", "作成", "Tạo", "Buat"],
    "복사": ["Copy", "复制", "コピー", "Sao chép", "Salin"],
    "이름": ["Name", "名称", "名前", "Tên", "Nama"],
    "위치": ["Location", "位置", "場所", "Vị trí", "Lokasi"],
    "주소": ["address", "地址", "アドレス", "địa chỉ", "alamat"],
    "경로": ["path", "路径", "パス", "đường dẫn", "jalur"],
    "빼기": ["Remove", "移除", "外す", "Bỏ", "Hapus"],
    "숨김": ["Hidden", "已隐藏", "非表示", "Đã ẩn", "Tersembunyi"],
    "보이기": ["Show", "显示", "表示", "Hiện", "Tampilkan"],
    "숨기기": ["Hide", "隐藏", "隠す", "Ẩn", "Sembunyikan"],
    "보이기/숨기기": ["Show/hide", "显示/隐藏", "表示/非表示", "Hiện/ẩn", "Tampilkan/sembunyikan"],
    "위로": ["Up", "上移", "上へ", "Lên", "Naik"],
    "아래로": ["Down", "下移", "下へ", "Xuống", "Turun"],
    "오늘": ["Today", "今天", "今日", "Hôm nay", "Hari ini"],
    "내일": ["Tomorrow", "明天", "明日", "Ngày mai", "Besok"],
    "모레": ["In 2 days", "后天", "明後日", "Ngày kia", "Lusa"],
    "새로고침": ["Refresh", "刷新", "再読み込み", "Làm mới", "Muat ulang"],
    "파일 다시 읽기": ["Reload files", "重新读取文件", "ファイルを読み直す", "Đọc lại tệp", "Muat ulang berkas"],
    "다시 시도": ["Try again", "重试", "再試行", "Thử lại", "Coba lagi"],
    "불러오는 중…": ["Loading…", "加载中…", "読み込み中…", "Đang tải…", "Memuat…"],
    "여는 중…": ["Opening…", "正在打开…", "開いています…", "Đang mở…", "Membuka…"],
    "저장 중…": ["Saving…", "保存中…", "保存中…", "Đang lưu…", "Menyimpan…"],
    "저장 대기…": ["Waiting to save…", "等待保存…", "保存待ち…", "Đang chờ lưu…", "Menunggu disimpan…"],
    "기본값으로": ["Reset to default", "恢复默认", "初期設定に戻す", "Về mặc định", "Kembalikan bawaan"],
    "새 탭에서 열기": ["Open in new tab", "在新标签页中打开", "新しいタブで開く", "Mở trong tab mới", "Buka di tab baru"],
    "이전 페이지": ["Previous page", "上一页", "前のページ", "Trang trước", "Halaman sebelumnya"],
    "전체 편집": ["Edit all", "全部编辑", "全体を編集", "Sửa toàn bộ", "Edit semua"],
    "편집 완료": ["Done editing", "编辑完成", "編集完了", "Sửa xong", "Selesai edit"],
    "복사했습니다": ["Copied", "已复制", "コピーしました", "Đã sao chép", "Disalin"],
    "복사하세요": ["Copy this", "请复制", "コピーしてください", "Hãy sao chép", "Salin ini"],
    "저장했습니다": ["Saved", "已保存", "保存しました", "Đã lưu", "Tersimpan"],

    // 업무일지 탭
    "+ 새 페이지": ["+ New page", "+ 新页面", "+ 新しいページ", "+ Trang mới", "+ Halaman baru"],
    "새 페이지": ["New page", "新页面", "新しいページ", "Trang mới", "Halaman baru"],
    "다음 일정": ["Next", "下一个日程", "次の予定", "Sắp tới", "Berikutnya"],
    "할 일이 없습니다.": ["Nothing to do.", "没有待办事项。", "やることはありません。", "Không có việc cần làm.", "Tidak ada tugas."],
    "할 일 추가": ["Add a to-do", "添加待办", "やることを追加", "Thêm việc cần làm", "Tambah tugas"],
    "예정된 일정이 없습니다.": ["No upcoming events.", "没有即将到来的日程。", "予定はありません。", "Không có lịch sắp tới.", "Tidak ada jadwal mendatang."],
    "날짜 형식이 아닌 줄": ["Lines without a date", "不是日期格式的行", "日付形式でない行", "Dòng không có ngày", "Baris tanpa tanggal"],
    "일정 편집": ["Edit event", "编辑日程", "予定を編集", "Sửa lịch", "Edit jadwal"],
    "일정 편집 — 첫 줄: 날짜 내용": ["Edit event — first line: date and text", "编辑日程 — 第一行：日期 内容", "予定を編集 — 1行目：日付 内容", "Sửa lịch — dòng đầu: ngày và nội dung", "Edit jadwal — baris pertama: tanggal dan isi"],
    "일정 추가 — 첫 줄: 날짜 내용 (예: 2026-12-11 오후 2시 본사 줌미팅)": ["Add event — first line: date and text (e.g. 2026-12-11 2 pm Zoom with HQ)", "添加日程 — 第一行：日期 内容（例：2026-12-11 下午2点 总部 Zoom 会议）", "予定を追加 — 1行目：日付 内容（例：2026-12-11 午後2時 本社Zoom会議）", "Thêm lịch — dòng đầu: ngày và nội dung (vd: 2026-12-11 2 giờ chiều họp Zoom với trụ sở)", "Tambah jadwal — baris pertama: tanggal dan isi (mis. 2026-12-11 jam 2 siang Zoom dengan kantor pusat)"],
    "첫 줄을 날짜로 시작해 주세요 (예: 12/11, 2026-12-11, 내일)": ["Start the first line with a date (e.g. 12/11, 2026-12-11, 내일 = tomorrow)", "第一行请以日期开头（例：12/11、2026-12-11、내일 = 明天）", "1行目は日付で始めてください（例：12/11、2026-12-11、내일 = 明日）", "Hãy bắt đầu dòng đầu bằng ngày (vd: 12/11, 2026-12-11, 내일 = ngày mai)", "Awali baris pertama dengan tanggal (mis. 12/11, 2026-12-11, 내일 = besok)"],
    "내용이 없습니다.": ["Empty.", "没有内容。", "内容がありません。", "Chưa có nội dung.", "Kosong."],
    "내용 없음": ["Empty", "无内容", "内容なし", "Trống", "Kosong"],
    "내용": ["Text", "内容", "内容", "Nội dung", "Isi"],
    "등록된 생일이 없습니다.": ["No birthdays yet.", "还没有生日。", "誕生日は登録されていません。", "Chưa có sinh nhật nào.", "Belum ada ulang tahun."],
    "등록된 항목이 없습니다.": ["No entries yet.", "还没有条目。", "登録された項目はありません。", "Chưa có mục nào.", "Belum ada entri."],
    "12/30 또는 1990-12-30": ["12/30 or 1990-12-30", "12/30 或 1990-12-30", "12/30 または 1990-12-30", "12/30 hoặc 1990-12-30", "12/30 atau 1990-12-30"],
    "날짜를 읽지 못했습니다. 예: 12/30, 1990-12-30": ["Couldn't read the date. e.g. 12/30, 1990-12-30", "无法识别日期。例：12/30、1990-12-30", "日付を読み取れませんでした。例：12/30、1990-12-30", "Không đọc được ngày. Vd: 12/30, 1990-12-30", "Tanggal tidak terbaca. Mis. 12/30, 1990-12-30"],
    "날짜를 읽지 못했습니다. 예: 12/25": ["Couldn't read the date. e.g. 12/25", "无法识别日期。例：12/25", "日付を読み取れませんでした。例：12/25", "Không đọc được ngày. Vd: 12/25", "Tanggal tidak terbaca. Mis. 12/25"],
    "날짜를 읽지 못했습니다. 예: 12/25, 2026-12-25": ["Couldn't read the date. e.g. 12/25, 2026-12-25", "无法识别日期。例：12/25、2026-12-25", "日付を読み取れませんでした。例：12/25、2026-12-25", "Không đọc được ngày. Vd: 12/25, 2026-12-25", "Tanggal tidak terbaca. Mis. 12/25, 2026-12-25"],
    "끝나는 날을 읽지 못했습니다. 예: 2027-03-31": ["Couldn't read the end date. e.g. 2027-03-31", "无法识别结束日期。例：2027-03-31", "終了日を読み取れませんでした。例：2027-03-31", "Không đọc được ngày kết thúc. Vd: 2027-03-31", "Tanggal akhir tidak terbaca. Mis. 2027-03-31"],
    "이름을 입력해 주세요": ["Please enter a name", "请输入名字", "名前を入力してください", "Hãy nhập tên", "Masukkan nama"],
    "내용을 입력해 주세요": ["Please enter the text", "请输入内容", "内容を入力してください", "Hãy nhập nội dung", "Masukkan isi"],
    "생일 편집 — 날짜 이름 (예: 1990-12-30 홍길동, 12-30 홍길동)": ["Edit birthday — date and name (e.g. 1990-12-30 Alex, 12-30 Alex)", "编辑生日 — 日期 名字（例：1990-12-30 王明、12-30 王明）", "誕生日を編集 — 日付 名前（例：1990-12-30 山田太郎、12-30 山田太郎）", "Sửa sinh nhật — ngày và tên (vd: 1990-12-30 Minh, 12-30 Minh)", "Edit ulang tahun — tanggal dan nama (mis. 1990-12-30 Budi, 12-30 Budi)"],
    "첫 부분을 날짜로 써 주세요 (예: 12-30 홍길동)": ["Start with the date (e.g. 12-30 Alex)", "请以日期开头（例：12-30 王明）", "最初に日付を書いてください（例：12-30 山田太郎）", "Hãy viết ngày ở đầu (vd: 12-30 Minh)", "Awali dengan tanggal (mis. 12-30 Budi)"],
    "첫 부분을 날짜로 써 주세요 (예: 12-25 성탄절)": ["Start with the date (e.g. 12-25 Christmas)", "请以日期开头（例：12-25 圣诞节）", "最初に日付を書いてください（例：12-25 クリスマス）", "Hãy viết ngày ở đầu (vd: 12-25 Giáng sinh)", "Awali dengan tanggal (mis. 12-25 Natal)"],
    "첫 부분을 날짜로 써 주세요 (예: 2026-12-25 성탄절)": ["Start with the date (e.g. 2026-12-25 Christmas)", "请以日期开头（例：2026-12-25 圣诞节）", "最初に日付を書いてください（例：2026-12-25 クリスマス）", "Hãy viết ngày ở đầu (vd: 2026-12-25 Giáng sinh)", "Awali dengan tanggal (mis. 2026-12-25 Natal)"],
    "휴일 이름 (예: 성탄절)": ["Holiday name (e.g. Christmas)", "假日名称（例：圣诞节）", "休日の名前（例：クリスマス）", "Tên ngày nghỉ (vd: Giáng sinh)", "Nama hari libur (mis. Natal)"],
    "내용 (예: 15:00 치과)": ["Text (e.g. 15:00 dentist)", "内容（例：15:00 牙科）", "内容（例：15:00 歯医者）", "Nội dung (vd: 15:00 nha sĩ)", "Isi (mis. 15:00 dokter gigi)"],
    "매년 (12/25)": ["Every year (12/25)", "每年 (12/25)", "毎年 (12/25)", "Hằng năm (12/25)", "Tiap tahun (12/25)"],
    "날짜 (12/25)": ["Date (12/25)", "日期 (12/25)", "日付 (12/25)", "Ngày (12/25)", "Tanggal (12/25)"],
    "구상중으로": ["To Ideas", "移到构想", "構想中へ", "Sang Ý tưởng", "Ke Ide"],
    "To-Do 편집": ["Edit to-do", "编辑待办", "やることを編集", "Sửa việc cần làm", "Edit tugas"],
    "완료 → 오늘 완료 목록으로 이동": ["Done → move to today's Done list", "完成 → 移到今天的已完成", "完了 → 今日の完了リストへ移動", "Xong → chuyển sang Đã xong hôm nay", "Selesai → pindah ke daftar Selesai hari ini"],
    "별도 노트": ["Separate note", "独立笔记", "別ノート", "Ghi chú riêng", "Catatan terpisah"],
    "노트 파일을 찾지 못했습니다.": ["Note file not found.", "找不到笔记文件。", "ノートファイルが見つかりません。", "Không tìm thấy tệp ghi chú.", "Berkas catatan tidak ditemukan."],
    "협업 항목이 없습니다. 옵시디언에서": ["No collaboration items yet. Add a", "还没有协作条目。请在 Obsidian 中创建", "協業の項目はありません。Obsidian で", "Chưa có mục phối hợp. Trong Obsidian, tạo mục", "Belum ada item kolaborasi. Di Obsidian, buat bagian"],
    "## 이름": ["## Name", "## 名字", "## 名前", "## Tên", "## Nama"],
    "섹션을 만들면 여기 나타납니다.": ["section in Obsidian and it shows here.", "小节后会显示在这里。", "セクションを作るとここに表示されます。", "thì sẽ hiện ở đây.", "maka akan muncul di sini."],
    "완료 해제": ["Not done", "取消完成", "完了を取り消す", "Bỏ hoàn thành", "Batal selesai"],
    "(완료)": ["(Done)", "（完成）", "（完了）", "(Xong)", "(Selesai)"],
    "구상 편집": ["Edit idea", "编辑构想", "構想を編集", "Sửa ý tưởng", "Edit ide"],
    "구상 중인 일이 없습니다.": ["No ideas yet.", "还没有构想。", "構想中のことはありません。", "Chưa có ý tưởng nào.", "Belum ada ide."],
    "구상 추가": ["Add an idea", "添加构想", "構想を追加", "Thêm ý tưởng", "Tambah ide"],
    "누적 기록 검색 (오늘 포함) ⌘F": ["Search all records (incl. today) ⌘F", "搜索全部记录（含今天）⌘F", "これまでの記録を検索（今日を含む）⌘F", "Tìm trong mọi ghi chép (cả hôm nay) ⌘F", "Cari semua catatan (termasuk hari ini) ⌘F"],
    "오늘 한 일 추가": ["Add something you did today", "添加今天完成的事", "今日やったことを追加", "Thêm việc đã làm hôm nay", "Tambah pekerjaan hari ini"],
    "아직 기록이 없습니다.": ["No records yet.", "还没有记录。", "まだ記録がありません。", "Chưa có ghi chép.", "Belum ada catatan."],
    "완료 항목 편집": ["Edit done item", "编辑已完成条目", "完了項目を編集", "Sửa mục đã xong", "Edit item selesai"],
    "Siri 메모 편집": ["Edit Siri memo", "编辑 Siri 备忘", "Siri メモを編集", "Sửa ghi chú Siri", "Edit memo Siri"],
    "미리알림에서 받은 메모": ["Memos from Reminders", "来自提醒事项的备忘", "リマインダーから届いたメモ", "Ghi chú từ Lời nhắc", "Memo dari Pengingat"],
    "Siri.md 만들기": ["Create Siri.md", "创建 Siri.md", "Siri.md を作成", "Tạo Siri.md", "Buat Siri.md"],
    "To-Do로": ["To To-Do", "移到待办", "やることへ", "Sang Việc cần làm", "Ke Tugas"],
    "완료로": ["To Done", "移到已完成", "完了へ", "Sang Đã xong", "Ke Selesai"],
    "새로 받은 메모가 없습니다.": ["No new memos.", "没有新备忘。", "新しいメモはありません。", "Không có ghi chú mới.", "Tidak ada memo baru."],
    "옮길 파일을 찾지 못했습니다": ["Couldn't find the file to move to", "找不到要移入的文件", "移動先のファイルが見つかりません", "Không tìm thấy tệp để chuyển sang", "Berkas tujuan tidak ditemukan"],
    "업무일지에서 이 파일을 찾지 못했습니다": ["This file isn't in the journal", "在工作日志中找不到此文件", "業務日誌にこのファイルが見つかりません", "Không tìm thấy tệp này trong nhật ký", "Berkas ini tidak ada di jurnal"],
    "파일이 다른 곳에서 바뀌어 다시 읽었습니다. 한 번 더 시도해 주세요.": ["The file changed elsewhere and was reloaded. Please try once more.", "文件已在别处更改并已重新读取。请再试一次。", "ファイルが別の場所で変更されたため読み直しました。もう一度お試しください。", "Tệp đã bị thay đổi ở nơi khác nên đã đọc lại. Hãy thử lại một lần nữa.", "Berkas berubah di tempat lain dan dimuat ulang. Coba sekali lagi."],
    "백업 실패": ["Backup failed", "备份失败", "バックアップ失敗", "Sao lưu thất bại", "Cadangan gagal"],
    "클릭: 앱에서 열기 · ⌘클릭: 옵시디언에서 열기": ["Click: open in app · ⌘-click: open in Obsidian", "点击：在应用中打开 · ⌘点击：在 Obsidian 中打开", "クリック：アプリで開く · ⌘クリック：Obsidian で開く", "Bấm: mở trong ứng dụng · ⌘+bấm: mở trong Obsidian", "Klik: buka di aplikasi · ⌘+klik: buka di Obsidian"],
    "계속 반복": ["Repeats with no end", "持续重复", "ずっと繰り返す", "Lặp mãi", "Berulang terus"],
    "이 항목을 삭제할까요?": ["Delete this item?", "删除此条目？", "この項目を削除しますか？", "Xóa mục này?", "Hapus item ini?"],

    // 달력·카테고리
    "카테고리 이름 바꾸기": ["Rename category", "重命名分类", "カテゴリー名を変更", "Đổi tên danh mục", "Ganti nama kategori"],
    "색을 누르면 바꿀 수 있습니다. 「달력」은 달력에 점으로 표시, 「일정 목록」은 일정 목록에 날짜순으로 함께 표시입니다. 설정은 내 앱 설정 파일에 저장되어 내 모든 기기에 똑같이 적용됩니다.": ["Click a color to change it. \"Calendar\" shows dots on the calendar; \"Schedule\" lists the dates in the schedule list. Settings are saved in your app settings file and apply on all your devices.", "点击颜色即可更改。「日历」表示在日历上显示圆点，「日程」表示按日期一起显示在日程列表中。设置保存在您的应用设置文件中，在您的所有设备上相同。", "色を押すと変更できます。「カレンダー」はカレンダーに点で表示、「予定」は予定リストに日付順で一緒に表示します。設定はアプリ設定ファイルに保存され、すべての端末に同じく適用されます。", "Bấm vào màu để đổi. \"Lịch tháng\" hiện chấm trên lịch, \"Lịch\" hiện cùng trong danh sách lịch theo ngày. Cài đặt được lưu trong tệp cài đặt ứng dụng và áp dụng như nhau trên mọi thiết bị của bạn.", "Klik warna untuk mengubahnya. \"Kalender\" menampilkan titik di kalender, \"Jadwal\" menampilkan tanggalnya di daftar jadwal. Pengaturan disimpan di berkas pengaturan aplikasi Anda dan berlaku di semua perangkat Anda."],
    "새 카테고리 추가": ["Add a category", "添加分类", "カテゴリーを追加", "Thêm danh mục", "Tambah kategori"],
    "이름 (예: 출장, 회사 행사)": ["Name (e.g. Business trip, Company event)", "名称（例：出差、公司活动）", "名前（例：出張、会社行事）", "Tên (vd: Công tác, Sự kiện công ty)", "Nama (mis. Dinas, Acara kantor)"],
    "날짜 지정": ["One date", "指定日期", "日付指定", "Một ngày", "Satu tanggal"],
    "매년 반복": ["Every year", "每年重复", "毎年繰り返し", "Lặp hằng năm", "Tiap tahun"],
    "「날짜 지정」은 2026-12-25처럼 그날 한 번, 「매년 반복」은 생일처럼 해마다 같은 날 표시됩니다. 카테고리마다 생일 목록과 같은 폴더에 「이름.md」 파일이 하나씩 생기고, 달력 아래에 목록 칸이 생깁니다.": ["\"One date\" shows once on a date like 2026-12-25; \"Every year\" shows on the same day each year, like a birthday. Each category gets its own list under the calendar.", "「指定日期」只在 2026-12-25 这样的当天显示一次，「每年重复」像生日一样每年同一天显示。每个分类都会在日历下方有自己的列表。", "「日付指定」は 2026-12-25 のようにその日に一度、「毎年繰り返し」は誕生日のように毎年同じ日に表示されます。カテゴリーごとにカレンダーの下にリスト欄ができます。", "\"Một ngày\" hiện một lần vào ngày như 2026-12-25, \"Lặp hằng năm\" hiện cùng ngày mỗi năm như sinh nhật. Mỗi danh mục có một ô danh sách riêng dưới lịch.", "\"Satu tanggal\" tampil sekali pada tanggal seperti 2026-12-25, \"Tiap tahun\" tampil pada hari yang sama setiap tahun seperti ulang tahun. Setiap kategori punya daftar sendiri di bawah kalender."],
    "펼쳐 두기": ["Keep open", "保持展开", "開いておく", "Luôn mở", "Biarkan terbuka"],
    "달력 아래 목록 칸을 펼친 채로 둘지": ["Keep the list under the calendar open", "日历下方的列表是否保持展开", "カレンダー下のリスト欄を開いたままにするか", "Giữ ô danh sách dưới lịch luôn mở", "Biarkan daftar di bawah kalender terbuka"],
    "카테고리를 목록에서 뺍니다 (파일은 그대로 남습니다)": ["Remove the category from the list (its file stays)", "从列表中移除分类（文件保留）", "カテゴリーをリストから外します（ファイルは残ります）", "Bỏ danh mục khỏi danh sách (tệp vẫn giữ)", "Hapus kategori dari daftar (berkasnya tetap ada)"],
    "이름에 / \\ : * ? \" < > | # ^ [ ] 는 쓸 수 없습니다": ["A name can't contain / \\ : * ? \" < > | # ^ [ ]", "名称中不能使用 / \\ : * ? \" < > | # ^ [ ]", "名前に / \\ : * ? \" < > | # ^ [ ] は使えません", "Tên không được có / \\ : * ? \" < > | # ^ [ ]", "Nama tidak boleh berisi / \\ : * ? \" < > | # ^ [ ]"],
    "같은 이름이 이미 있습니다": ["That name already exists", "已有同名项", "同じ名前がすでにあります", "Tên này đã có", "Nama itu sudah ada"],
    "일정 목록에 함께 보이기/빼기": ["Show in / remove from Schedule", "在日程中显示/移除", "予定に一緒に表示/外す", "Hiện trong / bỏ khỏi Lịch", "Tampilkan di / hapus dari Jadwal"],
    "식수 계획": ["Meal plan", "用餐计划", "食数計画", "Kế hoạch suất ăn", "Rencana makan"],
    // 레이아웃
    "패널 순서 · 보이기 · 열 수 바꾸기": ["Change panel order, visibility and columns", "更改面板顺序·显示·列数", "パネルの順序・表示・列数を変更", "Đổi thứ tự, hiển thị và số cột của bảng", "Ubah urutan, tampilan, dan jumlah kolom panel"],
    "↑↓로 순서, ←→로 열을 옮기고, 👁로 보이기/숨기기를 정합니다. 1열 화면에서는 왼쪽 → 가운데 → 오른쪽 순서로 위에서 아래로 이어집니다. 순서와 숨기기는 내 모든 기기에 같이 적용되고, 열 수는 기기 종류(맥·PC / 아이폰·아이패드)마다 따로 저장됩니다.": ["Use ↑↓ to reorder, ←→ to move between columns and 👁 to show or hide. In 1-column view the panels run top to bottom: left → middle → right. Order and hiding apply on all your devices; the column count is saved per device type (Mac/PC or iPhone/iPad).", "用 ↑↓ 调整顺序，←→ 移动到其他列，👁 设置显示/隐藏。单列画面中按 左 → 中 → 右 的顺序从上到下排列。顺序和隐藏在您的所有设备上相同，列数按设备类型（Mac·PC / iPhone·iPad）分别保存。", "↑↓で順序、←→で列を移動し、👁で表示/非表示を決めます。1列の画面では 左 → 中央 → 右 の順に上から下へ続きます。順序と非表示はすべての端末に適用され、列数は端末の種類（Mac・PC / iPhone・iPad）ごとに保存されます。", "Dùng ↑↓ để đổi thứ tự, ←→ để chuyển cột, 👁 để hiện/ẩn. Ở chế độ 1 cột, các bảng xếp từ trên xuống theo thứ tự trái → giữa → phải. Thứ tự và ẩn áp dụng trên mọi thiết bị; số cột được lưu riêng theo loại thiết bị (Mac·PC / iPhone·iPad).", "Gunakan ↑↓ untuk urutan, ←→ untuk pindah kolom, dan 👁 untuk tampil/sembunyi. Di tampilan 1 kolom, panel berurutan dari atas ke bawah: kiri → tengah → kanan. Urutan dan sembunyi berlaku di semua perangkat; jumlah kolom disimpan per jenis perangkat (Mac·PC / iPhone·iPad)."],
    "아이폰·아이패드": ["iPhone/iPad", "iPhone·iPad", "iPhone・iPad", "iPhone/iPad", "iPhone/iPad"],
    "맥·PC": ["Mac/PC", "Mac·PC", "Mac・PC", "Mac/PC", "Mac/PC"],
    "왼쪽 열": ["Left column", "左列", "左の列", "Cột trái", "Kolom kiri"],
    "가운데 열": ["Middle column", "中列", "中央の列", "Cột giữa", "Kolom tengah"],
    "오른쪽 열": ["Right column", "右列", "右の列", "Cột phải", "Kolom kanan"],
    "1열 (위에서 아래 순서)": ["1 column (top to bottom)", "单列（从上到下）", "1列（上から下の順）", "1 cột (từ trên xuống)", "1 kolom (atas ke bawah)"],
    "비어 있음": ["Empty", "空", "空", "Trống", "Kosong"],
    "업무일지를 먼저 불러와 주세요": ["Please load the journal first", "请先加载工作日志", "先に業務日誌を読み込んでください", "Hãy tải nhật ký trước", "Muat jurnal terlebih dahulu"],

    // 페이지
    "페이지 찾는 중…": ["Finding page…", "正在查找页面…", "ページを探しています…", "Đang tìm trang…", "Mencari halaman…"],
    "파일을 읽지 못했습니다.": ["Couldn't read the file.", "无法读取文件。", "ファイルを読み込めませんでした。", "Không đọc được tệp.", "Berkas tidak bisa dibaca."],
    "맨 위 속성(noteID 등)과 맨 끝 --- 는 그대로 둡니다. Tab 키로 들여쓰기. Esc 또는 \"닫기\"는 저장하지 않고 나갑니다.": ["The properties at the top (noteID etc.) and the --- at the end are kept. Tab indents. Esc or \"Close\" leaves without saving.", "顶部的属性（noteID 等）和末尾的 --- 保持不变。Tab 键缩进。Esc 或「关闭」不保存直接退出。", "先頭のプロパティ（noteID など）と末尾の --- はそのままにします。Tab キーで字下げ。Esc または「閉じる」は保存せずに終了します。", "Thuộc tính ở đầu (noteID v.v.) và --- ở cuối được giữ nguyên. Phím Tab để thụt lề. Esc hoặc \"Đóng\" sẽ thoát mà không lưu.", "Properti di atas (noteID dll.) dan --- di akhir tetap dibiarkan. Tab untuk menjorokkan. Esc atau \"Tutup\" keluar tanpa menyimpan."],
    "내용이 없습니다. 아래에 입력하거나 \"전체 편집\"을 누르세요.": ["Empty. Type below or press \"Edit all\".", "没有内容。请在下方输入，或点「全部编辑」。", "内容がありません。下に入力するか「全体を編集」を押してください。", "Chưa có nội dung. Hãy nhập bên dưới hoặc bấm \"Sửa toàn bộ\".", "Kosong. Ketik di bawah atau tekan \"Edit semua\"."],
    "이 페이지에 추가 (Enter)": ["Add to this page (Enter)", "添加到此页面 (Enter)", "このページに追加 (Enter)", "Thêm vào trang này (Enter)", "Tambah ke halaman ini (Enter)"],
    "저장하지 않은 변경이 있습니다. 버리고 닫을까요?": ["You have unsaved changes. Discard them and close?", "有未保存的更改。放弃并关闭？", "保存していない変更があります。破棄して閉じますか？", "Có thay đổi chưa lưu. Bỏ và đóng?", "Ada perubahan yang belum disimpan. Buang dan tutup?"],
    "저장하지 않은 변경을 버릴까요?": ["Discard unsaved changes?", "放弃未保存的更改？", "保存していない変更を破棄しますか？", "Bỏ các thay đổi chưa lưu?", "Buang perubahan yang belum disimpan?"],
    "폴더 목록을 읽지 못했습니다": ["Couldn't read the folder list", "无法读取文件夹列表", "フォルダ一覧を読み込めませんでした", "Không đọc được danh sách thư mục", "Daftar folder tidak bisa dibaca"],
    "만들면 새 페이지가 바로 열립니다.": ["The new page opens right after you create it.", "创建后会直接打开新页面。", "作成すると新しいページがすぐに開きます。", "Tạo xong trang mới sẽ mở ngay.", "Halaman baru langsung terbuka setelah dibuat."],
    "제목을 입력하세요": ["Enter a title", "请输入标题", "タイトルを入力してください", "Hãy nhập tiêu đề", "Masukkan judul"],
    "제목에 \\ / : * ? \" < > | # ^ [ ] 는 쓸 수 없습니다": ["A title can't contain \\ / : * ? \" < > | # ^ [ ]", "标题中不能使用 \\ / : * ? \" < > | # ^ [ ]", "タイトルに \\ / : * ? \" < > | # ^ [ ] は使えません", "Tiêu đề không được có \\ / : * ? \" < > | # ^ [ ]", "Judul tidak boleh berisi \\ / : * ? \" < > | # ^ [ ]"],
    "같은 이름의 페이지가 이미 있어 그 페이지를 연결합니다": ["A page with that name already exists, so it will be linked", "已有同名页面，将链接该页面", "同じ名前のページがあるので、そのページをリンクします", "Đã có trang cùng tên nên sẽ liên kết tới trang đó", "Halaman dengan nama itu sudah ada, jadi halaman itu ditautkan"],
    "같은 이름의 파일이 있습니다": ["A file with that name already exists", "已有同名文件", "同じ名前のファイルがあります", "Đã có tệp cùng tên", "Berkas dengan nama itu sudah ada"],
    "제목 (파일 이름)": ["Title (file name)", "标题（文件名）", "タイトル（ファイル名）", "Tiêu đề (tên tệp)", "Judul (nama berkas)"],
    "저장 위치 (볼트 폴더)": ["Save in (folder)", "保存位置（文件夹）", "保存場所（フォルダ）", "Lưu vào (thư mục)", "Simpan di (folder)"],
    "첫 내용 (선택)": ["First text (optional)", "初始内容（可选）", "最初の内容（任意）", "Nội dung đầu (tùy chọn)", "Isi awal (opsional)"],
    "(볼트 맨 위)": ["(top folder)", "（最上层）", "（いちばん上）", "(thư mục gốc)", "(folder teratas)"],

    // 자료
    "+ 자료": ["+ File", "+ 资料", "+ 資料", "+ Tài liệu", "+ Berkas"],
    "+ 카테고리": ["+ Category", "+ 分类", "+ カテゴリー", "+ Danh mục", "+ Kategori"],
    "이름 · 경로 · #태그 검색": ["Search name, path, #tag", "搜索 名称 · 路径 · #标签", "名前・パス・#タグで検索", "Tìm tên · đường dẫn · #thẻ", "Cari nama · jalur · #tag"],
    "웹 주소가 열리는지, 볼트 파일이 있는지 확인합니다": ["Checks that web links open and files exist", "检查网址能否打开、文件是否存在", "Webアドレスが開くか、ファイルがあるかを確認します", "Kiểm tra liên kết web mở được và tệp có tồn tại", "Memeriksa tautan web bisa dibuka dan berkas ada"],
    "링크 확인": ["Check links", "检查链接", "リンク確認", "Kiểm tra liên kết", "Periksa tautan"],
    "왼쪽 목록 숨기기/보이기": ["Hide/show the list on the left", "隐藏/显示左侧列表", "左のリストを隠す/表示", "Ẩn/hiện danh sách bên trái", "Sembunyikan/tampilkan daftar kiri"],
    "◀ 목록 숨기기": ["◀ Hide list", "◀ 隐藏列表", "◀ リストを隠す", "◀ Ẩn danh sách", "◀ Sembunyikan daftar"],
    "▶ 목록 보이기": ["▶ Show list", "▶ 显示列表", "▶ リストを表示", "▶ Hiện danh sách", "▶ Tampilkan daftar"],
    "왼쪽 목록에서 자료를 고르세요. PDF·HTML·사진·동영상·글 파일은 여기서 열립니다.": ["Pick an item from the list on the left. PDF, HTML, photos, videos and text files open here.", "请从左侧列表中选择资料。PDF·HTML·照片·视频·文本文件会在这里打开。", "左のリストから資料を選んでください。PDF・HTML・写真・動画・テキストファイルはここで開きます。", "Chọn một mục trong danh sách bên trái. PDF, HTML, ảnh, video và tệp văn bản sẽ mở ở đây.", "Pilih item dari daftar di kiri. PDF, HTML, foto, video, dan berkas teks dibuka di sini."],
    "찾는 자료가 없습니다.": ["Nothing found.", "没有找到资料。", "該当する資料はありません。", "Không tìm thấy tài liệu.", "Tidak ditemukan."],
    "「+ 자료」로 링크·볼트 파일·PC 경로를 등록하고, 「+ 카테고리」로 묶어 보세요.": ["Add links, files or PC paths with \"+ File\" and group them with \"+ Category\".", "用「+ 资料」登记链接·文件·电脑路径，再用「+ 分类」归类。", "「+ 資料」でリンク・ファイル・PCのパスを登録し、「+ カテゴリー」でまとめましょう。", "Thêm liên kết, tệp hoặc đường dẫn máy tính bằng \"+ Tài liệu\" và nhóm lại bằng \"+ Danh mục\".", "Tambahkan tautan, berkas, atau jalur PC dengan \"+ Berkas\" lalu kelompokkan dengan \"+ Kategori\"."],
    "미분류": ["Uncategorized", "未分类", "未分類", "Chưa phân loại", "Tanpa kategori"],
    "+ 새 카테고리…": ["+ New category…", "+ 新分类…", "+ 新しいカテゴリー…", "+ Danh mục mới…", "+ Kategori baru…"],
    "📁 pdf 폴더 (자동)": ["📁 pdf folder (automatic)", "📁 pdf 文件夹（自动）", "📁 pdf フォルダ（自動）", "📁 Thư mục pdf (tự động)", "📁 Folder pdf (otomatis)"],
    "하위 카테고리 만들기": ["Create subcategory", "创建子分类", "サブカテゴリーを作成", "Tạo danh mục con", "Buat subkategori"],
    "들어 있는 폴더 보기": ["Show containing folder", "查看所在文件夹", "入っているフォルダを表示", "Xem thư mục chứa", "Lihat folder tempatnya"],
    "열림": ["Opens", "可打开", "開けます", "Mở được", "Bisa dibuka"],
    "열리지 않음": ["Doesn't open", "无法打开", "開けません", "Không mở được", "Tidak bisa dibuka"],
    "✗ 확인 필요": ["✗ Check needed", "✗ 需要确认", "✗ 要確認", "✗ Cần kiểm tra", "✗ Perlu dicek"],
    "이 기기에서는 확인할 수 없습니다": ["Can't be checked on this device", "无法在此设备上确认", "この端末では確認できません", "Không kiểm tra được trên thiết bị này", "Tidak bisa dicek di perangkat ini"],
    "자료 추가": ["Add file", "添加资料", "資料を追加", "Thêm tài liệu", "Tambah berkas"],
    "자료 편집": ["Edit file", "编辑资料", "資料を編集", "Sửa tài liệu", "Edit berkas"],
    "비우면 파일 이름": ["Leave empty to use the file name", "留空则使用文件名", "空欄ならファイル名", "Để trống thì dùng tên tệp", "Kosongkan untuk memakai nama berkas"],
    "위치 — 웹 주소, 볼트 경로, 또는 PC 경로": ["Location — web address, vault path or PC path", "位置 — 网址、仓库路径或电脑路径", "場所 — Webアドレス、保管庫のパス、またはPCのパス", "Vị trí — địa chỉ web, đường dẫn vault hoặc đường dẫn máy tính", "Lokasi — alamat web, jalur vault, atau jalur PC"],
    "https://… · 0. 메인/자료/양식.pdf · /Users/…/파일.xlsx": ["https://… · 0. Main/Files/form.pdf · /Users/…/file.xlsx", "https://… · 0. 主页/资料/表格.pdf · /Users/…/文件.xlsx", "https://… · 0. メイン/資料/様式.pdf · /Users/…/ファイル.xlsx", "https://… · 0. Main/Tài liệu/mẫu.pdf · /Users/…/tệp.xlsx", "https://… · 0. Main/Berkas/formulir.pdf · /Users/…/berkas.xlsx"],
    "다른 기기용 링크 — 원드라이브·아이클라우드 공유 링크 (선택)": ["Link for other devices — OneDrive/iCloud share link (optional)", "其他设备用链接 — OneDrive·iCloud 共享链接（可选）", "他の端末用リンク — OneDrive・iCloud の共有リンク（任意）", "Liên kết cho thiết bị khác — liên kết chia sẻ OneDrive/iCloud (tùy chọn)", "Tautan untuk perangkat lain — tautan berbagi OneDrive/iCloud (opsional)"],
    "맥에서는 위 경로로 바로 열고, 아이폰·아이패드에서는 이 링크로 엽니다. 맥 Finder에서 파일을 오른쪽 클릭 → 원드라이브는 「공유」→「링크 복사」, 아이클라우드는 「공유」→「파일 공유」→「링크 복사」.": ["On a Mac it opens from the path above; on iPhone/iPad it opens with this link. In Mac Finder, right-click the file → OneDrive: \"Share\" → \"Copy Link\"; iCloud: \"Share\" → \"Share File\" → \"Copy Link\".", "在 Mac 上用上面的路径直接打开，在 iPhone·iPad 上用此链接打开。在 Mac 访达中右键点按文件 → OneDrive：「共享」→「复制链接」；iCloud：「共享」→「共享文件」→「复制链接」。", "Mac では上のパスで直接開き、iPhone・iPad ではこのリンクで開きます。Mac の Finder でファイルを右クリック → OneDrive は「共有」→「リンクをコピー」、iCloud は「共有」→「ファイルを共有」→「リンクをコピー」。", "Trên Mac mở trực tiếp bằng đường dẫn ở trên, trên iPhone/iPad mở bằng liên kết này. Trong Finder trên Mac, bấm chuột phải vào tệp → OneDrive: \"Chia sẻ\" → \"Sao chép liên kết\"; iCloud: \"Chia sẻ\" → \"Chia sẻ tệp\" → \"Sao chép liên kết\".", "Di Mac dibuka langsung dari jalur di atas, di iPhone/iPad dibuka dengan tautan ini. Di Finder Mac, klik kanan berkas → OneDrive: \"Bagikan\" → \"Salin Tautan\"; iCloud: \"Bagikan\" → \"Bagikan Berkas\" → \"Salin Tautan\"."],
    "태그 (띄어쓰기로 구분)": ["Tags (separated by spaces)", "标签（用空格分隔）", "タグ（スペース区切り）", "Thẻ (cách nhau bằng dấu cách)", "Tag (pisahkan dengan spasi)"],
    "#양식 #회의": ["#form #meeting", "#表格 #会议", "#様式 #会議", "#mẫu #họp", "#formulir #rapat"],
    "맥 Finder에서 파일을 고르고 ⌥⌘C 를 누르면 전체 경로가 복사됩니다. 볼트 경로는 입력하면 목록에서 고를 수 있습니다. 목록만 바뀌고 실제 파일은 건드리지 않습니다.": ["In Mac Finder, select a file and press ⌥⌘C to copy its full path. Vault paths can be picked from the list as you type. Only this list changes; the actual files are not touched.", "在 Mac 访达中选中文件并按 ⌥⌘C 即可复制完整路径。输入仓库路径时可从列表中选择。只更改此列表，不会改动实际文件。", "Mac の Finder でファイルを選んで ⌥⌘C を押すとフルパスがコピーされます。保管庫のパスは入力するとリストから選べます。変わるのはリストだけで、実際のファイルには触れません。", "Trong Finder trên Mac, chọn tệp và nhấn ⌥⌘C để sao chép đường dẫn đầy đủ. Đường dẫn vault có thể chọn từ danh sách khi gõ. Chỉ danh sách thay đổi, tệp thật không bị động đến.", "Di Finder Mac, pilih berkas lalu tekan ⌥⌘C untuk menyalin jalur lengkapnya. Jalur vault bisa dipilih dari daftar saat mengetik. Hanya daftar ini yang berubah; berkas aslinya tidak disentuh."],
    "목록에서 빼기": ["Remove from list", "从列表中移除", "リストから外す", "Bỏ khỏi danh sách", "Hapus dari daftar"],
    "이미 있는 카테고리입니다": ["That category already exists", "该分类已存在", "すでにあるカテゴリーです", "Danh mục này đã có", "Kategori itu sudah ada"],
    "새 카테고리 이름 (하위는 「업무/양식」처럼 / 로 구분)": ["New category name (use / for subcategories, e.g. Work/Forms)", "新分类名称（子分类用 / 分隔，如「工作/表格」）", "新しいカテゴリー名（サブは「業務/様式」のように / で区切る）", "Tên danh mục mới (danh mục con ngăn bằng /, vd: Công việc/Mẫu)", "Nama kategori baru (subkategori dipisah /, mis. Kerja/Formulir)"],
    "빈 폴더입니다.": ["This folder is empty.", "文件夹为空。", "空のフォルダです。", "Thư mục trống.", "Folder kosong."],
    "⬆ 상위 폴더": ["⬆ Parent folder", "⬆ 上级文件夹", "⬆ 上のフォルダ", "⬆ Thư mục cha", "⬆ Folder induk"],
    "앱에서 열 수 없는 형식이라 내려받았습니다": ["This format can't be opened in the app, so it was downloaded", "此格式无法在应用中打开，已下载", "アプリで開けない形式のためダウンロードしました", "Định dạng này không mở được trong ứng dụng nên đã tải xuống", "Format ini tidak bisa dibuka di aplikasi, jadi diunduh"],
    "PC 경로": ["PC path", "电脑路径", "PCのパス", "Đường dẫn máy tính", "Jalur PC"],
    "파일 앱에서 열기": ["Open in Files app", "在“文件”App 中打开", "ファイルアプリで開く", "Mở trong ứng dụng Tệp", "Buka di aplikasi File"],
    "원드라이브 앱 열기": ["Open OneDrive app", "打开 OneDrive App", "OneDrive アプリを開く", "Mở ứng dụng OneDrive", "Buka aplikasi OneDrive"],
    "원드라이브": ["OneDrive", "OneDrive", "OneDrive", "OneDrive", "OneDrive"],
    "아이클라우드": ["iCloud", "iCloud", "iCloud", "iCloud", "iCloud"],
    "링크 넣기": ["Add link", "添加链接", "リンクを入れる", "Thêm liên kết", "Tambah tautan"],
    "위치 복사": ["Copy location", "复制位置", "場所をコピー", "Sao chép vị trí", "Salin lokasi"],
    "경로 복사": ["Copy path", "复制路径", "パスをコピー", "Sao chép đường dẫn", "Salin jalur"],
    "폴더 경로 복사": ["Copy folder path", "复制文件夹路径", "フォルダのパスをコピー", "Sao chép đường dẫn thư mục", "Salin jalur folder"],
    "폴더 경로": ["folder path", "文件夹路径", "フォルダのパス", "đường dẫn thư mục", "jalur folder"],
    "https:// 로 시작하는 링크를 넣어 주세요": ["Please enter a link starting with https://", "请输入以 https:// 开头的链接", "https:// で始まるリンクを入れてください", "Hãy nhập liên kết bắt đầu bằng https://", "Masukkan tautan yang diawali https://"],
    "링크를 저장했습니다. 이제 누르면 바로 열립니다": ["Link saved. It now opens with one click", "链接已保存。现在点击即可直接打开", "リンクを保存しました。これからは押すとすぐ開きます", "Đã lưu liên kết. Giờ bấm là mở ngay", "Tautan disimpan. Sekarang langsung terbuka saat diklik"],
    "앱에서 열 수 없는 형식이라 경로만 보여 드립니다. 복사해서 Finder(⇧⌘G)나 탐색기에 붙여 넣으세요.": ["This format can't be opened in the app, so only the path is shown. Copy it and paste it into Finder (⇧⌘G) or File Explorer.", "此格式无法在应用中打开，只显示路径。请复制后粘贴到访达 (⇧⌘G) 或资源管理器。", "アプリで開けない形式のため、パスだけ表示します。コピーして Finder（⇧⌘G）やエクスプローラーに貼り付けてください。", "Định dạng này không mở được trong ứng dụng nên chỉ hiện đường dẫn. Hãy sao chép và dán vào Finder (⇧⌘G) hoặc File Explorer.", "Format ini tidak bisa dibuka di aplikasi, jadi hanya jalurnya yang ditampilkan. Salin dan tempel ke Finder (⇧⌘G) atau File Explorer."],
    "폴더를 허락하지 않아 열지 못했습니다. 다시 누르면 폴더를 고를 수 있습니다.": ["Couldn't open because the folder wasn't allowed. Press again to choose the folder.", "未允许访问文件夹，无法打开。再点一次即可选择文件夹。", "フォルダが許可されなかったため開けませんでした。もう一度押すとフォルダを選べます。", "Không mở được vì chưa cho phép thư mục. Bấm lại để chọn thư mục.", "Tidak bisa dibuka karena folder tidak diizinkan. Tekan lagi untuk memilih folder."],
    "이 파일은 PC에만 있어서 이 기기에서는 열 수 없습니다. 경로만 보여 드립니다.": ["This file is only on a PC and can't be opened on this device. Only the path is shown.", "此文件只在电脑上，无法在此设备上打开。只显示路径。", "このファイルはPCにしかないため、この端末では開けません。パスだけ表示します。", "Tệp này chỉ có trên máy tính nên không mở được trên thiết bị này. Chỉ hiện đường dẫn.", "Berkas ini hanya ada di PC dan tidak bisa dibuka di perangkat ini. Hanya jalurnya yang ditampilkan."],
    "확인한 자료는 모두 열립니다 (? 는 이 기기에서 확인할 수 없는 PC 파일)": ["Everything checked opens (? = PC files that can't be checked on this device)", "已检查的资料都能打开（? 表示无法在此设备上确认的电脑文件）", "確認した資料はすべて開けます（? はこの端末で確認できないPCファイル）", "Mọi tài liệu đã kiểm tra đều mở được (? là tệp máy tính không kiểm tra được trên thiết bị này)", "Semua yang dicek bisa dibuka (? = berkas PC yang tidak bisa dicek di perangkat ini)"],
    "위치(주소·경로)를 넣어 주세요": ["Please enter a location (address or path)", "请输入位置（地址·路径）", "場所（アドレス・パス）を入れてください", "Hãy nhập vị trí (địa chỉ hoặc đường dẫn)", "Masukkan lokasi (alamat atau jalur)"],
    "~ 대신 /Users/사용자이름/… 전체 경로를 넣어 주세요 (Finder에서 ⌥⌘C)": ["Use the full path /Users/yourname/… instead of ~ (⌥⌘C in Finder)", "请输入完整路径 /Users/用户名/… 而不是 ~（在访达中按 ⌥⌘C）", "~ の代わりに /Users/ユーザー名/… のフルパスを入れてください（Finder で ⌥⌘C）", "Hãy nhập đường dẫn đầy đủ /Users/tên/… thay cho ~ (⌥⌘C trong Finder)", "Gunakan jalur lengkap /Users/nama/… bukan ~ (⌥⌘C di Finder)"],
    "다른 기기용 링크는 https:// 로 시작해야 합니다": ["The link for other devices must start with https://", "其他设备用链接必须以 https:// 开头", "他の端末用リンクは https:// で始まる必要があります", "Liên kết cho thiết bị khác phải bắt đầu bằng https://", "Tautan untuk perangkat lain harus diawali https://"],
    "🔗 웹 주소 (NAS 공유 링크도 여기)": ["🔗 Web address (NAS share links too)", "🔗 网址（NAS 共享链接也填这里）", "🔗 Webアドレス（NASの共有リンクもここ）", "🔗 Địa chỉ web (cả liên kết chia sẻ NAS)", "🔗 Alamat web (tautan berbagi NAS juga)"],
    "💻 PC 경로 · 맥·PC 크롬에서 폴더를 한 번 허락하면 열립니다. 다른 기기에서는 경로만 보입니다.": ["💻 PC path · Opens in Chrome on Mac/PC after you allow the folder once. Other devices only show the path.", "💻 电脑路径 · 在 Mac·PC 的 Chrome 中允许一次文件夹后即可打开。其他设备只显示路径。", "💻 PCのパス · Mac・PC の Chrome でフォルダを一度許可すると開けます。他の端末ではパスだけ表示されます。", "💻 Đường dẫn máy tính · Mở được trong Chrome trên Mac/PC sau khi cho phép thư mục một lần. Thiết bị khác chỉ hiện đường dẫn.", "💻 Jalur PC · Terbuka di Chrome Mac/PC setelah folder diizinkan sekali. Perangkat lain hanya menampilkan jalur."],
    "💻 PC 경로 · 앱에서 열 수 없는 형식이라 경로만 보이고 복사할 수 있습니다.": ["💻 PC path · This format can't be opened in the app; the path is shown so you can copy it.", "💻 电脑路径 · 此格式无法在应用中打开，只显示路径，可复制。", "💻 PCのパス · アプリで開けない形式のため、パスだけ表示されコピーできます。", "💻 Đường dẫn máy tính · Định dạng này không mở được trong ứng dụng; chỉ hiện đường dẫn để sao chép.", "💻 Jalur PC · Format ini tidak bisa dibuka di aplikasi; jalurnya ditampilkan dan bisa disalin."],
    "📝 볼트 노트": ["📝 Note", "📝 笔记", "📝 ノート", "📝 Ghi chú", "📝 Catatan"],
    "📁 볼트 폴더": ["📁 Folder", "📁 文件夹", "📁 フォルダ", "📁 Thư mục", "📁 Folder"],
    "📄 볼트 파일 (깃허브에 있어 어느 기기에서든 열림)": ["📄 File (saved online, opens on any device)", "📄 文件（已在线保存，任何设备都能打开）", "📄 ファイル（オンライン保存、どの端末でも開けます）", "📄 Tệp (đã lưu trực tuyến, mở được trên mọi thiết bị)", "📄 Berkas (tersimpan online, bisa dibuka di perangkat apa pun)"],
    "다른 기기에서 이 페이지 내용이 바뀌었습니다.\n[확인] 최신 내용 다시 불러오기 (방금 고친 것은 버림)\n[취소] 지금 화면 내용으로 덮어쓰기": ["This page was changed on another device.\n[OK] Reload the latest version (discard what you just edited)\n[Cancel] Overwrite with what is on screen now", "此页面已在其他设备上更改。\n[确定] 重新加载最新内容（放弃刚才的修改）\n[取消] 用当前画面的内容覆盖", "別の端末でこのページの内容が変わりました。\n[OK] 最新の内容を読み直す（今の修正は破棄）\n[キャンセル] 今の画面の内容で上書き", "Trang này đã bị thay đổi trên thiết bị khác.\n[OK] Tải lại nội dung mới nhất (bỏ phần vừa sửa)\n[Hủy] Ghi đè bằng nội dung đang hiện", "Halaman ini diubah di perangkat lain.\n[OK] Muat ulang versi terbaru (buang yang baru diedit)\n[Batal] Timpa dengan isi di layar sekarang"],
    "목록이 다른 곳에서 바뀌어 다시 읽었습니다. 한 번 더 해 주세요.": ["The list changed elsewhere and was reloaded. Please try once more.", "列表已在别处更改并已重新读取。请再试一次。", "リストが別の場所で変更されたため読み直しました。もう一度お試しください。", "Danh sách đã bị thay đổi ở nơi khác nên đã đọc lại. Hãy thử lại.", "Daftar berubah di tempat lain dan dimuat ulang. Coba sekali lagi."],

    // 메모 탭
    "이름 · 내용 · #태그 검색": ["Search name, text, #tag", "搜索 名称 · 内容 · #标签", "名前・内容・#タグで検索", "Tìm tên · nội dung · #thẻ", "Cari nama · isi · #tag"],
    "메모가 저장되는 폴더 바꾸기": ["Change the memo folder", "更改备忘保存文件夹", "メモの保存フォルダを変更", "Đổi thư mục lưu ghi chú", "Ganti folder memo"],
    "📁 메모 폴더": ["📁 Memo folder", "📁 备忘文件夹", "📁 メモフォルダ", "📁 Thư mục ghi chú", "📁 Folder memo"],
    "메모 폴더": ["Memo folder", "备忘文件夹", "メモフォルダ", "Thư mục ghi chú", "Folder memo"],
    "+ 새 메모": ["+ New memo", "+ 新备忘", "+ 新しいメモ", "+ Ghi chú mới", "+ Memo baru"],
    "목록 다시 읽기": ["Reload list", "重新读取列表", "リストを読み直す", "Đọc lại danh sách", "Muat ulang daftar"],
    "메모 폴더 설정": ["Memo folder settings", "备忘文件夹设置", "メモフォルダの設定", "Cài đặt thư mục ghi chú", "Pengaturan folder memo"],
    "볼트의 폴더에서 고르기": ["Choose a folder", "选择文件夹", "フォルダから選ぶ", "Chọn thư mục", "Pilih folder"],
    "또는 새 폴더 경로 입력 (예: 1. 메모/업무)": ["Or type a new folder path (e.g. 1. Memo/Work)", "或输入新文件夹路径（例：1. 备忘/工作）", "または新しいフォルダのパスを入力（例：1. メモ/業務）", "Hoặc nhập đường dẫn thư mục mới (vd: 1. Ghi chú/Công việc)", "Atau ketik jalur folder baru (mis. 1. Memo/Kerja)"],
    "비워두면 위에서 고른 폴더를 씁니다": ["Leave empty to use the folder chosen above", "留空则使用上面选择的文件夹", "空欄なら上で選んだフォルダを使います", "Để trống thì dùng thư mục đã chọn ở trên", "Kosongkan untuk memakai folder yang dipilih di atas"],
    "하위 폴더의 메모도 함께 보입니다. 설정은 볼트의 0-0-7 반복/앱 설정.md에 저장돼서 모든 기기에 똑같이 적용됩니다. 기존 메모 파일은 옮기지 않습니다.": ["Memos in subfolders are shown too. The setting is saved in your app settings and applies on all devices. Existing memo files are not moved.", "子文件夹中的备忘也会显示。设置保存在应用设置中，在所有设备上相同。现有备忘文件不会被移动。", "サブフォルダのメモも表示されます。設定はアプリ設定に保存され、すべての端末に同じく適用されます。既存のメモファイルは移動しません。", "Ghi chú trong thư mục con cũng được hiện. Cài đặt được lưu trong cài đặt ứng dụng và áp dụng trên mọi thiết bị. Các tệp ghi chú hiện có không bị di chuyển.", "Memo di subfolder juga ditampilkan. Pengaturan disimpan di pengaturan aplikasi dan berlaku di semua perangkat. Berkas memo yang ada tidak dipindahkan."],
    "볼트 맨 위 폴더를 연결해야 메모 탭을 쓸 수 있습니다.": ["Connect the top folder to use the Memo tab.", "需要连接最上层文件夹才能使用备忘标签页。", "いちばん上のフォルダを接続するとメモタブを使えます。", "Cần kết nối thư mục gốc để dùng tab Ghi chú.", "Hubungkan folder teratas untuk memakai tab Memo."],
    "전체 메모": ["All memos", "全部备忘", "すべてのメモ", "Tất cả ghi chú", "Semua memo"],
    "검색 결과가 없습니다.": ["No results.", "没有搜索结果。", "検索結果はありません。", "Không có kết quả.", "Tidak ada hasil."],
    "메모가 없습니다.": ["No memos yet.", "还没有备忘。", "メモはありません。", "Chưa có ghi chú.", "Belum ada memo."],
    "↗ 옵시디언 탭에서 열기": ["↗ Open in Obsidian tab", "↗ 在 Obsidian 标签页中打开", "↗ Obsidian のタブで開く", "↗ Mở trong tab Obsidian", "↗ Buka di tab Obsidian"],
    "✎ 여기서 열기 · 편집": ["✎ Open here · edit", "✎ 在这里打开 · 编辑", "✎ ここで開く・編集", "✎ Mở ở đây · sửa", "✎ Buka di sini · edit"],
    "🗑 삭제": ["🗑 Delete", "🗑 删除", "🗑 削除", "🗑 Xóa", "🗑 Hapus"],
    "☆ 즐겨찾기 해제": ["☆ Remove from favorites", "☆ 取消收藏", "☆ お気に入りを解除", "☆ Bỏ yêu thích", "☆ Hapus dari favorit"],
    "★ 즐겨찾기 추가": ["★ Add to favorites", "★ 添加收藏", "★ お気に入りに追加", "★ Thêm vào yêu thích", "★ Tambah ke favorit"],
    "폴더를 고르거나 입력하세요": ["Choose or type a folder", "请选择或输入文件夹", "フォルダを選ぶか入力してください", "Hãy chọn hoặc nhập thư mục", "Pilih atau ketik folder"],
    "폴더 이름에 쓸 수 없는 글자가 있습니다": ["The folder name has characters that aren't allowed", "文件夹名称中有不能使用的字符", "フォルダ名に使えない文字があります", "Tên thư mục có ký tự không được dùng", "Nama folder berisi karakter yang tidak diizinkan"],

    // 사진·편집 창
    "반복": ["Repeat", "重复", "繰り返し", "Lặp lại", "Ulangi"],
    "반복 안 함": ["No repeat", "不重复", "繰り返さない", "Không lặp", "Tidak berulang"],
    "매주": ["Weekly", "每周", "毎週", "Hằng tuần", "Mingguan"],
    "매월": ["Monthly", "每月", "毎月", "Hằng tháng", "Bulanan"],
    "매년": ["Yearly", "每年", "毎年", "Hằng năm", "Tahunan"],
    "끝나는 날": ["End date", "结束日期", "終了日", "Ngày kết thúc", "Tanggal akhir"],
    "비우면 계속 (예: 2027-03-31)": ["Empty = no end (e.g. 2027-03-31)", "留空则一直持续（例：2027-03-31）", "空欄ならずっと（例：2027-03-31）", "Để trống = không kết thúc (vd: 2027-03-31)", "Kosong = tanpa akhir (mis. 2027-03-31)"],
    "Tab 키로 들여쓰기(하위 항목)를 넣을 수 있습니다. 내용을 모두 지우고 저장하면 삭제됩니다.": ["Press Tab to indent (sub-item). Clear everything and save to delete.", "按 Tab 键可缩进（子项）。清空内容后保存即删除。", "Tab キーで字下げ（下位項目）できます。内容をすべて消して保存すると削除されます。", "Nhấn Tab để thụt lề (mục con). Xóa hết nội dung rồi lưu là xóa mục.", "Tekan Tab untuk menjorok (sub-item). Kosongkan isi lalu simpan untuk menghapus."],
    "사진을 골라 이 항목 아래에 넣습니다": ["Choose photos to put under this item", "选择照片放在此条目下", "写真を選んでこの項目の下に入れます", "Chọn ảnh để chèn dưới mục này", "Pilih foto untuk ditaruh di bawah item ini"],
    "📷 사진": ["📷 Photo", "📷 照片", "📷 写真", "📷 Ảnh", "📷 Foto"],
    "체크하면 크기를 줄이지 않고 원본 그대로 올립니다": ["If checked, uploads the original without resizing", "勾选后不缩小，按原图上传", "チェックすると縮小せず元のサイズでアップロードします", "Nếu chọn, tải ảnh gốc lên mà không thu nhỏ", "Jika dicentang, unggah asli tanpa diperkecil"],
    "원본": ["Original", "原图", "元のサイズ", "Ảnh gốc", "Asli"],
    "사진": ["Photo", "照片", "写真", "Ảnh", "Foto"],
    "사진을 아직 받지 못했습니다 (인터넷 연결 후 다시 보입니다)": ["Photo not downloaded yet (it shows once you're online)", "照片尚未下载（联网后会再显示）", "写真をまだ受け取っていません（ネット接続後に表示されます）", "Chưa tải được ảnh (sẽ hiện khi có mạng)", "Foto belum terunduh (akan tampil saat online)"],
    "이 사진 형식은 읽을 수 없습니다": ["This photo format can't be read", "无法读取此照片格式", "この写真の形式は読み込めません", "Không đọc được định dạng ảnh này", "Format foto ini tidak bisa dibaca"],
    "사진을 줄이지 못했습니다": ["Couldn't resize the photo", "无法缩小照片", "写真を縮小できませんでした", "Không thu nhỏ được ảnh", "Foto tidak bisa diperkecil"],
    "사진이 25MB보다 큽니다. 「원본」 체크를 끄고 올려 주세요.": ["The photo is larger than 25 MB. Uncheck \"Original\" and upload again.", "照片大于 25MB。请取消勾选「原图」后再上传。", "写真が 25MB より大きいです。「元のサイズ」のチェックを外してアップロードしてください。", "Ảnh lớn hơn 25MB. Hãy bỏ chọn \"Ảnh gốc\" rồi tải lên.", "Foto lebih dari 25 MB. Hapus centang \"Asli\" lalu unggah lagi."],

    // 볼트 연결 화면 (옵시디언·크롬용)
    "앱 스크립트를 실행하지 못했습니다. Chrome으로 열었는지 확인하고, 이 화면을 캡처해서 보내 주세요.": ["The app script couldn't run. Check that you opened it in Chrome, then send a screenshot of this screen.", "无法运行应用脚本。请确认是否用 Chrome 打开，并截图发送此画面。", "アプリのスクリプトを実行できませんでした。Chrome で開いたか確認し、この画面をキャプチャして送ってください。", "Không chạy được mã ứng dụng. Hãy kiểm tra đã mở bằng Chrome chưa, rồi chụp màn hình này gửi đi.", "Skrip aplikasi tidak bisa dijalankan. Pastikan dibuka di Chrome, lalu kirim tangkapan layar ini."],
    "볼트 폴더 다시 연결": ["Reconnect vault folder", "重新连接仓库文件夹", "保管庫フォルダを再接続", "Kết nối lại thư mục vault", "Hubungkan ulang folder vault"],
    "옵시디언 볼트 폴더(": ["Select the Obsidian vault folder (", "选择 Obsidian 仓库文件夹（", "Obsidian の保管庫フォルダ（", "Chọn thư mục vault Obsidian (", "Pilih folder vault Obsidian ("],
    ")를 선택하면": [") and the app", "）后，应用会以", "）を選ぶと、", ") thì ứng dụng", ") dan aplikasi"],
    "를 기준으로, 그 안에": ["as the base, reading and writing the files", "为基准，直接读写其中", "を基準に、その中に", "làm gốc, trực tiếp đọc và ghi các tệp", "sebagai dasar, langsung membaca dan menulis berkas"],
    "로 넣은 파일들을 직접 읽고 씁니다.": ["placed in it.", "嵌入的文件。", "で入れたファイルを直接読み書きします。", "được nhúng trong đó.", "yang dimasukkan di dalamnya."],
    "Chrome에서 \"파일 수정 허용\"을 묻으면 허용해 주세요. 한 번 연결하면 다음부터는 버튼 한 번이면 열립니다.": ["If Chrome asks to \"allow editing files\", allow it. After connecting once, it opens with one button next time.", "如果 Chrome 询问“允许修改文件”，请允许。连接一次后，下次只需按一下按钮即可打开。", "Chrome で「ファイルの編集を許可」と聞かれたら許可してください。一度接続すれば、次からはボタン一つで開きます。", "Nếu Chrome hỏi \"cho phép sửa tệp\", hãy cho phép. Kết nối một lần thì lần sau chỉ cần một nút là mở.", "Jika Chrome meminta \"izinkan mengedit berkas\", izinkan. Setelah sekali terhubung, berikutnya cukup satu tombol."],
    "볼트 폴더 연결": ["Connect vault folder", "连接仓库文件夹", "保管庫フォルダを接続", "Kết nối thư mục vault", "Hubungkan folder vault"],
    "다시 열기 (이전 폴더)": ["Reopen (previous folder)", "重新打开（上次的文件夹）", "再び開く（前のフォルダ）", "Mở lại (thư mục trước)", "Buka lagi (folder sebelumnya)"],
    "볼트를 0. 메인 폴더 구조로 정리합니다": ["Reorganize the vault into the 0. 메인 folder layout", "将仓库整理为 0. 메인 文件夹结构", "保管庫を 0. 메인 フォルダ構成に整理します", "Sắp xếp vault theo cấu trúc thư mục 0. 메인", "Rapikan vault ke struktur folder 0. 메인"],
    "0. 메인으로 정리": ["Reorganize to 0. 메인", "整理为 0. 메인", "0. 메인 に整理", "Sắp xếp về 0. 메인", "Rapikan ke 0. 메인"],
    "다른 폴더 연결": ["Connect another folder", "连接其他文件夹", "別のフォルダを接続", "Kết nối thư mục khác", "Hubungkan folder lain"],
    "폴더 변경": ["Change folder", "更换文件夹", "フォルダ変更", "Đổi thư mục", "Ganti folder"],
    "드래그해서 폭 조절 · 더블클릭하면 원래대로": ["Drag to resize · double-click to reset", "拖动调整宽度 · 双击恢复原样", "ドラッグで幅を調整・ダブルクリックで元に戻す", "Kéo để chỉnh độ rộng · nhấp đúp để đặt lại", "Seret untuk ubah lebar · klik dua kali untuk mengatur ulang"],
    "업무일지 파일 읽기": ["Reading the journal file", "读取工作日志文件", "業務日誌ファイルの読み込み", "Đọc tệp nhật ký", "Membaca berkas jurnal"],
    "열지 못했습니다.": ["Couldn't open.", "无法打开。", "開けませんでした。", "Không mở được.", "Tidak bisa dibuka."],
    "아직 불러오는 중입니다. 맥을 막 켰다면 iCloud가 준비될 때까지 잠시 걸릴 수 있습니다.": ["Still loading. If your Mac just started, iCloud may need a moment.", "仍在加载中。如果 Mac 刚开机，iCloud 准备好可能需要一点时间。", "まだ読み込み中です。Mac を起動したばかりなら、iCloud の準備に少し時間がかかることがあります。", "Vẫn đang tải. Nếu Mac vừa bật, iCloud có thể cần chút thời gian.", "Masih memuat. Jika Mac baru dinyalakan, iCloud mungkin perlu sebentar."],
    "권한을 허용해야 열 수 있습니다.": ["Permission is needed to open it.", "需要允许权限才能打开。", "権限を許可すると開けます。", "Cần cấp quyền mới mở được.", "Perlu izin untuk membukanya."],
    "이 브라우저는 폴더 직접 접근을 지원하지 않습니다. Chrome으로 열어 주세요.": ["This browser doesn't support direct folder access. Please open it in Chrome.", "此浏览器不支持直接访问文件夹。请用 Chrome 打开。", "このブラウザはフォルダへの直接アクセスに対応していません。Chrome で開いてください。", "Trình duyệt này không hỗ trợ truy cập thư mục trực tiếp. Hãy mở bằng Chrome.", "Browser ini tidak mendukung akses folder langsung. Buka di Chrome."],
    "저장된 폴더 정보": ["Saved folder info", "已保存的文件夹信息", "保存されたフォルダ情報", "Thông tin thư mục đã lưu", "Info folder tersimpan"],
    "폴더 권한 확인": ["Checking folder permission", "检查文件夹权限", "フォルダ権限の確認", "Kiểm tra quyền thư mục", "Memeriksa izin folder"],
    "볼트 폴더 확인": ["Checking vault folder", "检查仓库文件夹", "保管庫フォルダの確認", "Kiểm tra thư mục vault", "Memeriksa folder vault"],

    /* ---------- 바깥 화면 (index.html · host.js) ---------- */
    "동기화됨": ["Synced", "已同步", "同期済み", "Đã đồng bộ", "Tersinkron"],
    "회사에서 쓰는 업무일지입니다. 구글 계정으로 로그인하세요.": ["This is the company work journal. Sign in with your Google account.", "这是公司使用的工作日志。请用 Google 账号登录。", "会社で使う業務日誌です。Google アカウントでログインしてください。", "Đây là nhật ký công việc của công ty. Hãy đăng nhập bằng tài khoản Google.", "Ini jurnal kerja perusahaan. Masuk dengan akun Google Anda."],
    "초대 링크로 들어오셨습니다. 로그인하면 초대한 관리자에게 승인 요청이 갑니다.": ["You came from an invite link. After you sign in, the manager who invited you will be asked to approve you.", "您通过邀请链接进入。登录后，会向邀请您的管理者发送批准请求。", "招待リンクから入りました。ログインすると、招待した管理者に承認依頼が届きます。", "Bạn vào từ liên kết mời. Sau khi đăng nhập, người quản lý đã mời bạn sẽ nhận yêu cầu duyệt.", "Anda masuk lewat tautan undangan. Setelah masuk, atasan yang mengundang akan diminta menyetujui."],
    "구글 계정으로 로그인": ["Sign in with Google", "使用 Google 账号登录", "Google アカウントでログイン", "Đăng nhập bằng Google", "Masuk dengan Google"],
    "개인정보처리방침": ["Privacy policy", "隐私政策", "プライバシーポリシー", "Chính sách quyền riêng tư", "Kebijakan privasi"],
    "다시 확인": ["Check again", "再次确认", "もう一度確認", "Kiểm tra lại", "Cek lagi"],
    "로그아웃": ["Sign out", "退出登录", "ログアウト", "Đăng xuất", "Keluar"],
    "동기화": ["Sync", "同步", "同期", "Đồng bộ", "Sinkron"],
    "지금 동기화": ["Sync now", "立即同步", "今すぐ同期", "Đồng bộ ngay", "Sinkron sekarang"],
    "팀 관리 (초대·승인)": ["Team (invite & approve)", "团队管理（邀请·批准）", "チーム管理（招待・承認）", "Quản lý nhóm (mời · duyệt)", "Kelola tim (undang · setujui)"],
    "팀 관리": ["Team", "团队管理", "チーム管理", "Quản lý nhóm", "Kelola tim"],
    "깃허브에서 복사해 오기": ["Copy from GitHub", "从 GitHub 复制", "GitHub からコピー", "Sao chép từ GitHub", "Salin dari GitHub"],
    "볼트로 백업 (이 맥의 옵시디언 볼트에 내려받기)": ["Back up to vault (download into this Mac's Obsidian vault)", "备份到仓库（下载到此 Mac 的 Obsidian 仓库）", "保管庫へバックアップ（この Mac の Obsidian 保管庫にダウンロード）", "Sao lưu vào vault (tải về vault Obsidian trên Mac này)", "Cadangkan ke vault (unduh ke vault Obsidian di Mac ini)"],
    "볼트에서 복사해 오기": ["Copy from vault", "从仓库复制", "保管庫からコピー", "Sao chép từ vault", "Salin dari vault"],
    "탭 고르기 · Tabs": ["Choose tabs", "选择标签页", "タブを選ぶ", "Chọn tab", "Pilih tab"],
    "사용법 다시 보기 · Tutorial": ["Show tutorial again", "再次查看使用方法", "使い方をもう一度見る", "Xem lại hướng dẫn", "Lihat tutorial lagi"],
    "기기 이름·볼트 이름": ["Device name · vault name", "设备名称·仓库名称", "端末名・保管庫名", "Tên thiết bị · tên vault", "Nama perangkat · nama vault"],
    "내 아래 사람들만 보입니다. 업무일지 내용은 보이지 않고, 마지막 저장 시각만 보입니다.": ["Only people under you are shown. Their journals are not visible, only when they last saved.", "只显示您下属的人。看不到工作日志内容，只显示最后保存时间。", "自分の下の人だけが表示されます。業務日誌の内容は見えず、最後に保存した時刻だけが見えます。", "Chỉ hiện những người dưới quyền bạn. Không thấy nội dung nhật ký, chỉ thấy lần lưu cuối.", "Hanya orang di bawah Anda yang tampil. Isi jurnal tidak terlihat, hanya waktu terakhir disimpan."],
    "초대 링크 만들기": ["Create invite link", "创建邀请链接", "招待リンクを作成", "Tạo liên kết mời", "Buat tautan undangan"],
    "14일 동안, 한 사람만 쓸 수 있습니다. 들어온 사람은 여기서 승인해 주세요.": ["Valid for 14 days, for one person only. Approve the person here after they join.", "有效期 14 天，仅限一人使用。对方加入后请在这里批准。", "14日間、一人だけ使えます。入ってきた人はここで承認してください。", "Dùng được trong 14 ngày, cho một người. Người vào rồi thì duyệt ở đây.", "Berlaku 14 hari, untuk satu orang. Setujui orangnya di sini setelah bergabung."],
    "깃허브 데이터 저장소의 글 파일을 Supabase로 복사합니다. 깃허브 쪽은 그대로 남습니다. 사진·PDF는 복사하지 않습니다. 토큰은 복사에만 쓰고 저장하지 않습니다.": ["Copies the text files from the GitHub data repository to Supabase. GitHub stays as it is. Photos and PDFs are not copied. The token is used only for copying and is not saved.", "将 GitHub 数据仓库中的文本文件复制到 Supabase。GitHub 那边保持不变。不复制照片和 PDF。令牌只用于复制，不会保存。", "GitHub データリポジトリのテキストファイルを Supabase にコピーします。GitHub 側はそのまま残ります。写真・PDF はコピーしません。トークンはコピーにだけ使い、保存しません。", "Sao chép các tệp văn bản từ kho dữ liệu GitHub sang Supabase. Phía GitHub giữ nguyên. Không sao chép ảnh và PDF. Token chỉ dùng để sao chép và không được lưu.", "Menyalin berkas teks dari repositori data GitHub ke Supabase. GitHub tetap seperti semula. Foto dan PDF tidak disalin. Token hanya dipakai untuk menyalin dan tidak disimpan."],
    "깃허브 아이디 (메일 주소가 아니라 github.com/ 뒤의 이름)": ["GitHub username (not an email — the name after github.com/)", "GitHub 用户名（不是邮箱，而是 github.com/ 后面的名字）", "GitHub のユーザー名（メールアドレスではなく github.com/ の後ろの名前）", "Tên người dùng GitHub (không phải email, là tên sau github.com/)", "Nama pengguna GitHub (bukan email, nama setelah github.com/)"],
    "데이터 저장소 이름": ["Data repository name", "数据仓库名称", "データリポジトリ名", "Tên kho dữ liệu", "Nama repositori data"],
    "토큰 (github_pat_로 시작)": ["Token (starts with github_pat_)", "令牌（以 github_pat_ 开头）", "トークン（github_pat_ で始まる）", "Token (bắt đầu bằng github_pat_)", "Token (diawali github_pat_)"],
    "복사 시작": ["Start copying", "开始复制", "コピー開始", "Bắt đầu sao chép", "Mulai salin"],
    "살릴 것 고르기": ["Choose what to keep", "选择要保留的内容", "残すものを選ぶ", "Chọn phần giữ lại", "Pilih yang disimpan"],
    "같은 줄이 이 기기와 다른 곳에서 다르게 바뀌었습니다. 회색은 지금 서버에 있는 내용이고 그대로 둡니다. 이 기기의 변경 중 살릴 것만 체크하세요. 체크하지 않은 것은 버립니다.": ["The same lines were changed differently on this device and elsewhere. Gray is what is on the server now and stays. Tick only the changes from this device you want to keep. Unticked ones are discarded.", "同一行在本设备和其他地方被改成了不同内容。灰色是服务器上现有的内容，会保留。请只勾选本设备上要保留的更改。未勾选的将被丢弃。", "同じ行がこの端末と別の場所で違うように変更されました。灰色は今サーバーにある内容で、そのまま残します。この端末の変更のうち残すものだけチェックしてください。チェックしないものは破棄します。", "Cùng một dòng đã bị sửa khác nhau trên thiết bị này và ở nơi khác. Màu xám là nội dung đang có trên máy chủ và được giữ nguyên. Chỉ đánh dấu những thay đổi trên thiết bị này muốn giữ. Phần không đánh dấu sẽ bị bỏ.", "Baris yang sama diubah berbeda di perangkat ini dan di tempat lain. Abu-abu adalah isi di server sekarang dan tetap. Centang hanya perubahan dari perangkat ini yang ingin disimpan. Yang tidak dicentang dibuang."],
    "전체 선택": ["Select all", "全选", "すべて選択", "Chọn tất cả", "Pilih semua"],
    "전체 해제": ["Clear all", "全部取消", "すべて解除", "Bỏ chọn tất cả", "Hapus semua pilihan"],
    "적용": ["Apply", "应用", "適用", "Áp dụng", "Terapkan"],
    "나중에": ["Later", "稍后", "あとで", "Để sau", "Nanti"],
    "언어 · Language": ["Language", "语言", "言語", "Ngôn ngữ", "Bahasa"],
    "업무일지가 아직 비어 있습니다": ["The journal is still empty", "工作日志还是空的", "業務日誌はまだ空です", "Nhật ký vẫn còn trống", "Jurnal masih kosong"],
    "「- 0 업무일지.md」를 찾지 못했습니다. 지금 쓰던 업무일지가 있다면 깃허브나 볼트에서 복사해 오세요.": ["The main journal file wasn't found. If you have a journal already, copy it from GitHub or the vault.", "找不到工作日志主文件。如果已有工作日志，请从 GitHub 或仓库复制过来。", "業務日誌のメインファイルが見つかりません。使っていた業務日誌があれば、GitHub か保管庫からコピーしてください。", "Không tìm thấy tệp nhật ký chính. Nếu đã có nhật ký, hãy sao chép từ GitHub hoặc vault.", "Berkas jurnal utama tidak ditemukan. Jika sudah punya jurnal, salin dari GitHub atau vault."],
    "인터넷에 연결할 수 없습니다": ["Can't connect to the internet", "无法连接到互联网", "インターネットに接続できません", "Không kết nối được internet", "Tidak bisa terhubung ke internet"],
    "로그인이 끝났습니다. 다시 로그인해 주세요.": ["Your sign-in has expired. Please sign in again.", "登录已过期。请重新登录。", "ログインの有効期限が切れました。もう一度ログインしてください。", "Phiên đăng nhập đã hết. Hãy đăng nhập lại.", "Sesi masuk berakhir. Silakan masuk lagi."],
    "동기화 중…": ["Syncing…", "同步中…", "同期中…", "Đang đồng bộ…", "Menyinkron…"],
    "오프라인": ["Offline", "离线", "オフライン", "Ngoại tuyến", "Offline"],
    "동기화 오류": ["Sync error", "同步错误", "同期エラー", "Lỗi đồng bộ", "Galat sinkron"],
    "동기화했습니다": ["Synced", "已同步", "同期しました", "Đã đồng bộ", "Sudah disinkron"],
    "(서버 쪽은 비어 있음)": ["(empty on the server)", "（服务器端为空）", "（サーバー側は空）", "(trên máy chủ trống)", "(kosong di server)"],
    "(빈 줄)": ["(empty line)", "（空行）", "（空行）", "(dòng trống)", "(baris kosong)"],
    "살리기": ["Keep", "保留", "残す", "Giữ", "Simpan"],
    "지우기": ["Delete", "删除", "削除", "Xóa", "Hapus"],
    "이 기기에서는 지웠는데, 다른 곳에서 내용이 바뀌었습니다. 서버 쪽 파일은 그대로 둡니다.": ["You deleted this on this device, but it was changed elsewhere. The server's file is kept.", "您在本设备上删除了它，但其他地方修改了内容。服务器端的文件保持不变。", "この端末では削除しましたが、別の場所で内容が変わりました。サーバー側のファイルはそのまま残します。", "Bạn đã xóa trên thiết bị này nhưng nội dung đã bị sửa ở nơi khác. Tệp trên máy chủ được giữ nguyên.", "Anda menghapusnya di perangkat ini, tetapi isinya diubah di tempat lain. Berkas di server tetap."],
    "그래도 이 파일 지우기": ["Delete this file anyway", "仍然删除此文件", "それでもこのファイルを削除", "Vẫn xóa tệp này", "Tetap hapus berkas ini"],
    "사진·파일이 양쪽에서 바뀌었습니다. 서버 쪽을 그대로 둡니다.": ["The photo/file changed on both sides. The server's version is kept.", "照片·文件在两边都被更改了。保留服务器端的版本。", "写真・ファイルが両方で変更されました。サーバー側をそのまま残します。", "Ảnh/tệp đã bị thay đổi ở cả hai phía. Giữ nguyên bản trên máy chủ.", "Foto/berkas berubah di kedua sisi. Versi server tetap."],
    "이 기기의 파일로 바꾸기": ["Replace with this device's file", "换成本设备的文件", "この端末のファイルに置き換える", "Thay bằng tệp trên thiết bị này", "Ganti dengan berkas perangkat ini"],
    "고른 내용으로 정리했습니다": ["Merged with your choices", "已按所选内容整理", "選んだ内容でまとめました", "Đã gộp theo lựa chọn của bạn", "Digabung sesuai pilihan Anda"],
    "볼트 파일 목록을 읽는 중…": ["Reading vault file list…", "正在读取仓库文件列表…", "保管庫のファイル一覧を読み込み中…", "Đang đọc danh sách tệp vault…", "Membaca daftar berkas vault…"],
    "볼트와 비교하는 중…": ["Comparing with vault…", "正在与仓库比较…", "保管庫と比較中…", "Đang so sánh với vault…", "Membandingkan dengan vault…"],
    "토큰이 맞지 않거나 만료되었습니다.": ["The token is wrong or has expired.", "令牌不正确或已过期。", "トークンが正しくないか、期限切れです。", "Token không đúng hoặc đã hết hạn.", "Token salah atau sudah kedaluwarsa."],
    "저장소를 찾지 못했습니다. 아이디·저장소 이름과 토큰 권한을 확인해 주세요.": ["Repository not found. Check the username, repository name and token permissions.", "找不到仓库。请检查用户名、仓库名称和令牌权限。", "リポジトリが見つかりません。ユーザー名・リポジトリ名とトークンの権限を確認してください。", "Không tìm thấy kho. Hãy kiểm tra tên người dùng, tên kho và quyền của token.", "Repositori tidak ditemukan. Periksa nama pengguna, nama repositori, dan izin token."],
    "사용이 중지된 계정입니다": ["This account has been disabled", "此账号已被停用", "利用停止中のアカウントです", "Tài khoản này đã bị tạm dừng", "Akun ini dinonaktifkan"],
    "관리자에게 문의해 주세요.": ["Please contact your manager.", "请联系管理者。", "管理者にお問い合わせください。", "Hãy liên hệ người quản lý.", "Silakan hubungi atasan Anda."],
    "승인을 기다리고 있습니다": ["Waiting for approval", "正在等待批准", "承認を待っています", "Đang chờ duyệt", "Menunggu persetujuan"],
    "초대 링크가 필요합니다": ["An invite link is needed", "需要邀请链接", "招待リンクが必要です", "Cần có liên kết mời", "Perlu tautan undangan"],
    "로그인 확인 중…": ["Checking sign-in…", "正在确认登录…", "ログイン確認中…", "Đang kiểm tra đăng nhập…", "Memeriksa login…"],
    "초대 링크가 만료되었거나 이미 쓰였습니다": ["The invite link has expired or was already used", "邀请链接已过期或已被使用", "招待リンクの期限が切れたか、すでに使われています", "Liên kết mời đã hết hạn hoặc đã được dùng", "Tautan undangan kedaluwarsa atau sudah dipakai"],
    "처음 로그인은 인터넷이 필요합니다.": ["The first sign-in needs the internet.", "首次登录需要联网。", "最初のログインにはインターネットが必要です。", "Lần đăng nhập đầu cần có internet.", "Login pertama memerlukan internet."],
    "계정 정보를 만들지 못했습니다. 잠시 뒤 다시 열어 주세요.": ["Couldn't create your account info. Please open again in a moment.", "无法创建账号信息。请稍后再打开。", "アカウント情報を作成できませんでした。しばらくしてからもう一度開いてください。", "Không tạo được thông tin tài khoản. Hãy mở lại sau ít phút.", "Info akun tidak bisa dibuat. Buka lagi sebentar lagi."],
    "이 기기에서 로그아웃하고 저장된 사본을 지울까요?": ["Sign out on this device and delete the saved copy?", "在本设备上退出登录并删除已保存的副本？", "この端末からログアウトし、保存されたコピーを削除しますか？", "Đăng xuất trên thiết bị này và xóa bản sao đã lưu?", "Keluar di perangkat ini dan hapus salinan tersimpan?"],
    "아직 동기화 전": ["Not synced yet", "尚未同步", "まだ同期前", "Chưa đồng bộ", "Belum disinkron"],
    "이 기기 이름": ["This device's name", "本设备名称", "この端末の名前", "Tên thiết bị này", "Nama perangkat ini"],
    "옵시디언 볼트 이름 (옵시디언에서 열기용)": ["Obsidian vault name (for opening in Obsidian)", "Obsidian 仓库名称（用于在 Obsidian 中打开）", "Obsidian の保管庫名（Obsidian で開く用）", "Tên vault Obsidian (để mở trong Obsidian)", "Nama vault Obsidian (untuk membuka di Obsidian)"],
    "승인 대기": ["Waiting for approval", "等待批准", "承認待ち", "Chờ duyệt", "Menunggu persetujuan"],
    "사용 중": ["Active", "使用中", "利用中", "Đang dùng", "Aktif"],
    "중지됨": ["Disabled", "已停用", "停止中", "Đã tạm dừng", "Dinonaktifkan"],
    "내 팀원": ["My team", "我的团队成员", "自分のメンバー", "Thành viên của tôi", "Anggota tim saya"],
    "초대 없이 가입": ["Joined without invite", "未经邀请加入", "招待なしで登録", "Tham gia không qua lời mời", "Bergabung tanpa undangan"],
    "기록 없음": ["No record", "无记录", "記録なし", "Chưa có", "Belum ada"],
    "승인": ["Approve", "批准", "承認", "Duyệt", "Setujui"],
    "중지": ["Disable", "停用", "停止", "Tạm dừng", "Nonaktifkan"],
    "초대 권한 빼기": ["Remove invite right", "取消邀请权限", "招待権限を外す", "Bỏ quyền mời", "Cabut hak mengundang"],
    "초대 권한 주기": ["Allow inviting", "授予邀请权限", "招待権限を与える", "Cho quyền mời", "Beri hak mengundang"],
    "다시 열기": ["Re-enable", "重新启用", "再開", "Mở lại", "Aktifkan lagi"],
    "아직 팀원이 없습니다. 초대 링크를 만들어 보내 주세요.": ["No team members yet. Create an invite link and send it.", "还没有团队成员。请创建邀请链接并发送。", "まだメンバーがいません。招待リンクを作って送ってください。", "Chưa có thành viên. Hãy tạo liên kết mời và gửi đi.", "Belum ada anggota tim. Buat tautan undangan lalu kirimkan."],
    "이 사람의 사용을 중지할까요? 기록은 그대로 남습니다.": ["Disable this person? Their records stay.", "停用此人？记录会保留。", "この人の利用を停止しますか？記録はそのまま残ります。", "Tạm dừng người này? Ghi chép vẫn được giữ.", "Nonaktifkan orang ini? Catatannya tetap ada."],
    "인터넷에 연결된 뒤 다시 해 주세요": ["Please try again when you're online", "请联网后再试", "インターネットに接続してからもう一度お試しください", "Hãy thử lại khi có mạng", "Coba lagi saat online"],
    "초대 링크를 복사했습니다 (14일 동안, 한 사람만)": ["Invite link copied (valid 14 days, one person)", "已复制邀请链接（14 天内，仅限一人）", "招待リンクをコピーしました（14日間、一人だけ）", "Đã sao chép liên kết mời (14 ngày, một người)", "Tautan undangan disalin (14 hari, satu orang)"],
    "기기에 저장된 내용을 여는 중…": ["Opening what's saved on this device…", "正在打开本设备上保存的内容…", "端末に保存された内容を開いています…", "Đang mở nội dung đã lưu trên thiết bị…", "Membuka isi yang tersimpan di perangkat…"],
    "처음 내려받는 중…": ["First download…", "首次下载中…", "初回ダウンロード中…", "Đang tải lần đầu…", "Unduhan pertama…"],
    "깃허브 아이디와 토큰을 넣어 주세요.": ["Enter the GitHub username and token.", "请输入 GitHub 用户名和令牌。", "GitHub のユーザー名とトークンを入れてください。", "Hãy nhập tên người dùng GitHub và token.", "Masukkan nama pengguna GitHub dan token."],
    "메일 주소가 아니라 깃허브 아이디(github.com/ 뒤의 이름)를 넣어 주세요.": ["Enter the GitHub username (the name after github.com/), not an email.", "请输入 GitHub 用户名（github.com/ 后面的名字），不是邮箱。", "メールアドレスではなく GitHub のユーザー名（github.com/ の後ろの名前）を入れてください。", "Hãy nhập tên người dùng GitHub (tên sau github.com/), không phải email.", "Masukkan nama pengguna GitHub (nama setelah github.com/), bukan email."],
    "깃허브의 글 파일을 Supabase로 복사합니다. 같은 이름의 파일은 깃허브 내용으로 바뀝니다. 깃허브 쪽은 아무것도 바뀌지 않습니다.\n\n계속할까요?": ["Copies text files from GitHub to Supabase. Files with the same name are replaced by the GitHub version. Nothing changes on GitHub.\n\nContinue?", "将 GitHub 的文本文件复制到 Supabase。同名文件会被替换为 GitHub 的内容。GitHub 那边不会有任何改变。\n\n继续吗？", "GitHub のテキストファイルを Supabase にコピーします。同じ名前のファイルは GitHub の内容に置き換わります。GitHub 側は何も変わりません。\n\n続けますか？", "Sao chép tệp văn bản từ GitHub sang Supabase. Tệp cùng tên sẽ được thay bằng nội dung GitHub. Phía GitHub không thay đổi gì.\n\nTiếp tục?", "Menyalin berkas teks dari GitHub ke Supabase. Berkas dengan nama sama diganti versi GitHub. Di GitHub tidak ada yang berubah.\n\nLanjutkan?"],
    "인터넷 연결을 확인해 주세요.": ["Please check your internet connection.", "请检查网络连接。", "インターネット接続を確認してください。", "Hãy kiểm tra kết nối internet.", "Periksa koneksi internet Anda."],
    "+ 사람 추가": ["+ Add person", "+ 添加人员", "+ 人を追加", "+ Thêm người", "+ Tambah orang"],
    "누구에게 답할 일인가요? 이름을 넣어 주세요": ["Who do you need to reply to? Enter a name", "需要回复谁？请输入名字", "誰に返事することですか？名前を入れてください", "Bạn cần trả lời ai? Hãy nhập tên", "Siapa yang perlu Anda balas? Masukkan nama"],
    "이름에 # [ ] 는 쓸 수 없습니다": ["A name can't contain # [ ]", "名字中不能使用 # [ ]", "名前に # [ ] は使えません", "Tên không được có # [ ]", "Nama tidak boleh berisi # [ ]"],
    "협업 항목이 없습니다. 「+ 사람 추가」로 이름을 넣으면 그 사람에게 답할 일을 적을 수 있습니다.": ["No collaboration items yet. Add a name with \"+ Add person\" and you can note what to reply to them.", "还没有协作条目。用「+ 添加人员」加上名字，就可以记下要回复此人的事情。", "協業の項目はありません。「+ 人を追加」で名前を入れると、その人に返事することを書けます。", "Chưa có mục phối hợp. Thêm tên bằng \"+ Thêm người\" để ghi việc cần trả lời người đó.", "Belum ada item kolaborasi. Tambahkan nama dengan \"+ Tambah orang\" untuk mencatat hal yang perlu dibalas ke orang itu."],
    "📂 폴더 허락": ["📂 Allow folder", "📂 允许文件夹", "📂 フォルダを許可", "📂 Cho phép thư mục", "📂 Izinkan folder"],
    "내 컴퓨터 폴더를 한 번 허락하면 그 안의 파일 전체를 이름으로 검색합니다 (이 컴퓨터의 크롬에서만)": ["Allow a folder on this computer once to search all files in it by name (Chrome on this computer only)", "允许一次电脑上的文件夹后，可按名称搜索其中的所有文件（仅限这台电脑的 Chrome）", "パソコンのフォルダを一度許可すると、その中のファイルをすべて名前で検索します（このパソコンの Chrome のみ）", "Cho phép một thư mục trên máy tính một lần để tìm mọi tệp trong đó theo tên (chỉ Chrome trên máy này)", "Izinkan folder di komputer ini sekali untuk mencari semua berkas di dalamnya menurut nama (hanya Chrome di komputer ini)"],
    "📂 허락한 폴더에서 찾음": ["📂 Found in allowed folders", "📂 在已允许的文件夹中找到", "📂 許可したフォルダで見つかったもの", "📂 Tìm thấy trong thư mục đã cho phép", "📂 Ditemukan di folder yang diizinkan"],
    "폴더를 읽는 중…": ["Reading folders…", "正在读取文件夹…", "フォルダを読み込み中…", "Đang đọc thư mục…", "Membaca folder…"],
    "허락한 폴더에 맞는 파일이 없습니다.": ["No matching files in the allowed folders.", "已允许的文件夹中没有符合的文件。", "許可したフォルダに該当するファイルはありません。", "Không có tệp phù hợp trong thư mục đã cho phép.", "Tidak ada berkas yang cocok di folder yang diizinkan."],
    "폴더를 다시 허락해야 검색할 수 있습니다. 「📂 폴더 허락」을 눌러 주세요.": ["The folder needs to be allowed again before searching. Press \"📂 Allow folder\".", "需要重新允许文件夹才能搜索。请点「📂 允许文件夹」。", "検索するにはフォルダをもう一度許可する必要があります。「📂 フォルダを許可」を押してください。", "Cần cho phép lại thư mục mới tìm được. Hãy bấm \"📂 Cho phép thư mục\".", "Folder perlu diizinkan lagi sebelum mencari. Tekan \"📂 Izinkan folder\"."],
    "자료에 등록": ["Add to Files", "登记到资料", "資料に登録", "Thêm vào Tài liệu", "Tambah ke Berkas"],
    "자료에 등록했습니다": ["Added to Files", "已登记到资料", "資料に登録しました", "Đã thêm vào Tài liệu", "Ditambahkan ke Berkas"],
    "폴더 경로 넣기": ["Enter folder path", "输入文件夹路径", "フォルダのパスを入れる", "Nhập đường dẫn thư mục", "Masukkan jalur folder"],
    "앱에서 미리 볼 수 없는 형식입니다. 「경로 복사」를 누른 뒤 탐색기 주소창(또는 Win+R)에 붙여 넣고 Enter를 누르면 바로 열립니다.": ["This format can't be previewed in the app. Press \"Copy path\", paste it into the File Explorer address bar (or Win+R) and press Enter to open it.", "此格式无法在应用中预览。点「复制路径」后粘贴到文件资源管理器的地址栏（或 Win+R）并按 Enter 即可打开。", "アプリでプレビューできない形式です。「パスをコピー」を押してエクスプローラーのアドレスバー（または Win+R）に貼り付け、Enter を押すとすぐ開きます。", "Định dạng này không xem trước được trong ứng dụng. Bấm \"Sao chép đường dẫn\", dán vào thanh địa chỉ File Explorer (hoặc Win+R) rồi nhấn Enter để mở.", "Format ini tidak bisa dipratinjau di aplikasi. Tekan \"Salin jalur\", tempel di bilah alamat File Explorer (atau Win+R) lalu tekan Enter untuk membukanya."],
    "C:\\… 나 /Users/… 처럼 전체 경로를 넣어 주세요": ["Enter a full path like C:\\… or /Users/…", "请输入 C:\\… 或 /Users/… 这样的完整路径", "C:\\… や /Users/… のようなフルパスを入れてください", "Hãy nhập đường dẫn đầy đủ như C:\\… hoặc /Users/…", "Masukkan jalur lengkap seperti C:\\… atau /Users/…"],
    "폴더를 목록에서 뺐습니다": ["Folder removed from the list", "已从列表中移除文件夹", "フォルダをリストから外しました", "Đã bỏ thư mục khỏi danh sách", "Folder dihapus dari daftar"],
    "초대 가능": ["Can invite", "可邀请", "招待可", "Có quyền mời", "Bisa mengundang"],
    "옮기기": ["Move", "移动", "移動", "Chuyển", "Pindahkan"],
    "누구 아래로 옮길까요?": ["Move under whom?", "移到谁的下面？", "誰の下に移しますか？", "Chuyển về dưới ai?", "Pindahkan ke bawah siapa?"],
    "여기로 옮기기": ["Move here", "移到这里", "ここに移動", "Chuyển tới đây", "Pindahkan ke sini"],
    "옮겼습니다": ["Moved", "已移动", "移動しました", "Đã chuyển", "Dipindahkan"],
    "옮길 수 있는 곳이 없습니다.": ["There's nowhere to move this person.", "没有可以移动到的地方。", "移せる先がありません。", "Không có chỗ nào để chuyển.", "Tidak ada tujuan untuk dipindahkan."],
    "자기 아래 사람 밑으로는 옮길 수 없습니다": ["You can't move someone under a person below them", "不能移到自己下属的下面", "自分の下の人の下には移せません", "Không thể chuyển về dưới người cấp dưới của chính họ", "Tidak bisa dipindahkan ke bawah orang di bawahnya sendiri"],
    "이 사람을 옮길 권한이 없습니다": ["You don't have permission to move this person", "您没有移动此人的权限", "この人を移す権限がありません", "Bạn không có quyền chuyển người này", "Anda tidak berhak memindahkan orang ini"],
    "이 파일은 PC에만 있어서 휴대폰에서는 열 수 없습니다. PC의 크롬에서 열어 주세요.": ["This file is only on a PC and can't be opened on a phone. Please open it in Chrome on your PC.", "此文件只在电脑上，无法在手机上打开。请在电脑的 Chrome 中打开。", "このファイルはPCにしかないため、スマホでは開けません。PCの Chrome で開いてください。", "Tệp này chỉ có trên máy tính nên không mở được trên điện thoại. Hãy mở bằng Chrome trên máy tính.", "Berkas ini hanya ada di PC dan tidak bisa dibuka di HP. Silakan buka di Chrome pada PC Anda."],
    "이 파일은 PC에서만 열 수 있습니다. PC에서 「경로 복사」를 누른 뒤 탐색기 주소창에 붙여 넣어 열어 주세요.": ["This file can only be opened on a PC. On your PC, press \"Copy path\" and paste it into the File Explorer address bar to open it.", "此文件只能在电脑上打开。请在电脑上点「复制路径」，粘贴到文件资源管理器的地址栏打开。", "このファイルはPCでしか開けません。PCで「パスをコピー」を押し、エクスプローラーのアドレスバーに貼り付けて開いてください。", "Tệp này chỉ mở được trên máy tính. Trên máy tính, bấm \"Sao chép đường dẫn\" rồi dán vào thanh địa chỉ File Explorer để mở.", "Berkas ini hanya bisa dibuka di PC. Di PC, tekan \"Salin jalur\" lalu tempel di bilah alamat File Explorer untuk membukanya."],
    "내가 맡은 그룹과 그 아래 그룹만 보입니다. 한 사람이 여러 그룹에 들어갈 수 있습니다(겸직). 업무일지 내용은 보이지 않고, 마지막 저장 시각만 보입니다.": ["Only the groups you manage and the groups under them are shown. One person can be in several groups. Journals are not visible, only when people last saved.", "只显示您负责的小组及其下级小组。一个人可以加入多个小组（兼职）。看不到工作日志内容，只显示最后保存时间。", "自分が担当するグループとその下のグループだけが表示されます。一人が複数のグループに入れます（兼務）。業務日誌の内容は見えず、最後に保存した時刻だけが見えます。", "Chỉ hiện các nhóm bạn phụ trách và nhóm bên dưới. Một người có thể ở nhiều nhóm (kiêm nhiệm). Không thấy nội dung nhật ký, chỉ thấy lần lưu cuối.", "Hanya grup yang Anda kelola dan grup di bawahnya yang tampil. Satu orang bisa masuk beberapa grup (rangkap jabatan). Isi jurnal tidak terlihat, hanya waktu terakhir disimpan."],
    "확인": ["OK", "确定", "OK", "Đồng ý", "OK"],
    "고를 수 있는 곳이 없습니다.": ["There's nothing to choose.", "没有可选择的地方。", "選べる先がありません。", "Không có lựa chọn nào.", "Tidak ada yang bisa dipilih."],
    "초대 링크": ["Invite link", "邀请链接", "招待リンク", "Liên kết mời", "Tautan undangan"],
    "사람 넣기": ["Add person", "加入人员", "人を入れる", "Thêm người", "Tambah orang"],
    "아래 그룹 만들기": ["Create subgroup", "新建下级小组", "下のグループを作る", "Tạo nhóm con", "Buat subgrup"],
    "이름 바꾸기": ["Rename", "重命名", "名前を変える", "Đổi tên", "Ganti nama"],
    "그룹 옮기기": ["Move group", "移动小组", "グループを移動", "Chuyển nhóm", "Pindahkan grup"],
    "그룹 지우기": ["Delete group", "删除小组", "グループを削除", "Xóa nhóm", "Hapus grup"],
    "관리자": ["Manager", "负责人", "管理者", "Quản lý", "Manajer"],
    "팀원": ["Member", "成员", "メンバー", "Thành viên", "Anggota"],
    "겸직": ["Multiple groups", "兼职", "兼務", "Kiêm nhiệm", "Rangkap jabatan"],
    "관리자로": ["Make manager", "设为负责人", "管理者にする", "Đặt làm quản lý", "Jadikan manajer"],
    "팀원으로": ["Make member", "设为成员", "メンバーにする", "Đặt làm thành viên", "Jadikan anggota"],
    "이 그룹에서 빼기": ["Remove from this group", "从此小组移除", "このグループから外す", "Bỏ khỏi nhóm này", "Keluarkan dari grup ini"],
    "아직 아무도 없습니다.": ["Nobody here yet.", "还没有人。", "まだ誰もいません。", "Chưa có ai.", "Belum ada siapa pun."],
    "맨 위 그룹 만들기": ["Create top-level group", "新建最上级小组", "最上位のグループを作る", "Tạo nhóm cấp cao nhất", "Buat grup teratas"],
    "아직 맡은 그룹이 없습니다.": ["You don't manage any group yet.", "您还没有负责的小组。", "まだ担当するグループがありません。", "Bạn chưa phụ trách nhóm nào.", "Anda belum mengelola grup apa pun."],
    "Supabase에 4번 SQL(소그룹)을 먼저 실행해 주세요.": ["Please run SQL file 4 (groups) in Supabase first.", "请先在 Supabase 中运行第 4 个 SQL（小组）。", "先に Supabase で4番の SQL（グループ）を実行してください。", "Hãy chạy tệp SQL số 4 (nhóm) trong Supabase trước.", "Jalankan dulu SQL nomor 4 (grup) di Supabase."],
    "누구를 넣을까요? (다른 그룹에 있어도 그대로 두고 여기에도 들어갑니다)": ["Who should be added? (If they are in another group, they stay there and join this one too)", "要加入谁？（如果此人在其他小组，会保留原小组并同时加入这里）", "誰を入れますか？（ほかのグループにいてもそのまま残り、ここにも入ります）", "Thêm ai? (Nếu người đó ở nhóm khác thì vẫn giữ nguyên và vào thêm nhóm này)", "Siapa yang ditambahkan? (Jika ada di grup lain, tetap di sana dan juga masuk ke sini)"],
    "관리자로 (겸직 가능)": ["As manager (can manage several groups)", "作为负责人（可兼职）", "管理者として（兼務可）", "Làm quản lý (có thể kiêm nhiệm)", "Sebagai manajer (boleh rangkap)"],
    "넣었습니다": ["Added", "已加入", "入れました", "Đã thêm", "Ditambahkan"],
    "어느 그룹으로 옮길까요?": ["Move to which group?", "移到哪个小组？", "どのグループに移しますか？", "Chuyển sang nhóm nào?", "Pindahkan ke grup mana?"],
    "맨 위로": ["To the top level", "移到最上级", "最上位へ", "Lên cấp cao nhất", "Ke tingkat teratas"],
    "이 그룹을 어디 아래로 옮길까요?": ["Move this group under which group?", "要把此小组移到哪个小组下面？", "このグループをどこの下に移しますか？", "Chuyển nhóm này về dưới nhóm nào?", "Pindahkan grup ini ke bawah grup mana?"],
    "새 그룹 이름 (예: 영업 1팀)": ["New group name (e.g. Sales Team 1)", "新小组名称（例如：销售一组）", "新しいグループ名（例：営業1チーム）", "Tên nhóm mới (vd: Nhóm kinh doanh 1)", "Nama grup baru (mis. Tim Penjualan 1)"],
    "그룹을 만들었습니다. 「사람 넣기」로 관리자를 정해 주세요": ["Group created. Choose its manager with \"Add person\"", "已创建小组。请用「加入人员」指定负责人", "グループを作りました。「人を入れる」で管理者を決めてください", "Đã tạo nhóm. Hãy chọn người quản lý bằng \"Thêm người\"", "Grup dibuat. Tentukan manajernya lewat \"Tambah orang\""],
    "그룹 이름": ["Group name", "小组名称", "グループ名", "Tên nhóm", "Nama grup"],
    "빈 그룹을 지울까요?": ["Delete this empty group?", "删除这个空小组？", "空のグループを削除しますか？", "Xóa nhóm trống này?", "Hapus grup kosong ini?"],
    "이 그룹에서만 뺄까요? 다른 그룹에는 그대로 남습니다.": ["Remove from this group only? They stay in their other groups.", "只从此小组移除？其他小组中仍会保留。", "このグループからだけ外しますか？ほかのグループにはそのまま残ります。", "Chỉ bỏ khỏi nhóm này? Người đó vẫn ở các nhóm khác.", "Keluarkan dari grup ini saja? Tetap ada di grup lainnya."],
    "자기 아래 그룹 밑으로는 옮길 수 없습니다": ["A group can't be moved under its own subgroup", "不能移到自己的下级小组下面", "自分の下のグループの下には移せません", "Không thể chuyển nhóm về dưới nhóm con của chính nó", "Grup tidak bisa dipindahkan ke bawah subgrupnya sendiri"],
    "마지막 그룹에서는 뺄 수 없습니다. 「옮기기」를 써 주세요": ["Can't remove someone from their last group. Use \"Move\" instead", "不能从最后一个小组中移除。请使用「移动」", "最後のグループからは外せません。「移動」を使ってください", "Không thể bỏ khỏi nhóm cuối cùng. Hãy dùng \"Chuyển\"", "Tidak bisa dikeluarkan dari grup terakhir. Pakai \"Pindahkan\""],
    "사람이나 아래 그룹이 있으면 지울 수 없습니다": ["A group with people or subgroups can't be deleted", "有人员或下级小组时不能删除", "人や下のグループがあると削除できません", "Không thể xóa nhóm còn người hoặc nhóm con", "Grup yang masih berisi orang atau subgrup tidak bisa dihapus"],
    "이 일을 할 권한이 없습니다": ["You don't have permission to do this", "您没有执行此操作的权限", "この操作をする権限がありません", "Bạn không có quyền làm việc này", "Anda tidak berhak melakukan ini"],
    "지운 내용 살리기": ["Restore deleted content", "恢复已删除的内容", "消した内容を戻す", "Khôi phục nội dung đã xóa", "Pulihkan isi yang dihapus"],
    "줄을 지우거나 파일을 지우기 전 내용을 30일 동안 보관합니다. 나만 볼 수 있습니다. 시각을 누르면 그때 내용이 보입니다.": ["Content from before you delete lines or files is kept for 30 days. Only you can see it. Tap a time to see the content from then.", "删除行或文件之前的内容会保留 30 天，只有您能看到。点时间即可查看当时的内容。", "行やファイルを消す前の内容を30日間保管します。自分だけが見られます。時刻を押すとその時の内容が見えます。", "Nội dung trước khi bạn xóa dòng hoặc tệp được giữ 30 ngày. Chỉ bạn xem được. Bấm vào thời điểm để xem nội dung lúc đó.", "Isi sebelum baris atau berkas dihapus disimpan 30 hari. Hanya Anda yang bisa melihatnya. Tekan waktunya untuk melihat isi saat itu."],
    "파일 이름으로 찾기": ["Search by file name", "按文件名查找", "ファイル名で探す", "Tìm theo tên tệp", "Cari menurut nama berkas"],
    "인터넷에 연결된 뒤 다시 열어 주세요.": ["Please open this again when you're online.", "请联网后再打开。", "インターネットに接続してからもう一度開いてください。", "Hãy mở lại khi có mạng.", "Buka lagi saat online."],
    "Supabase에 4번 SQL을 먼저 실행해 주세요.": ["Please run SQL file 4 in Supabase first.", "请先在 Supabase 中运行第 4 个 SQL。", "先に Supabase で4番の SQL を実行してください。", "Hãy chạy tệp SQL số 4 trong Supabase trước.", "Jalankan dulu SQL nomor 4 di Supabase."],
    "· 지금은 없는 파일": ["· file no longer exists", "· 现在已没有的文件", "· 今はないファイル", "· tệp hiện không còn", "· berkas sudah tidak ada"],
    "지울 때": ["when deleted", "删除时", "削除時", "lúc xóa", "saat dihapus"],
    "맞는 파일이 없습니다.": ["No matching files.", "没有符合的文件。", "該当するファイルはありません。", "Không có tệp phù hợp.", "Tidak ada berkas yang cocok."],
    "아직 보관된 내용이 없습니다. 줄을 지우거나 파일을 지우면 여기에 30일 동안 남습니다.": ["Nothing kept yet. When you delete lines or files, they stay here for 30 days.", "还没有保留的内容。删除行或文件后，会在这里保留 30 天。", "まだ保管された内容はありません。行やファイルを消すと、ここに30日間残ります。", "Chưa có nội dung nào được giữ. Khi bạn xóa dòng hoặc tệp, chúng sẽ ở đây 30 ngày.", "Belum ada yang disimpan. Baris atau berkas yang dihapus akan tersimpan di sini selama 30 hari."],
    "지금 파일과 다른 줄이 없습니다.": ["No lines differ from the current file.", "与当前文件没有不同的行。", "今のファイルと違う行はありません。", "Không có dòng nào khác với tệp hiện tại.", "Tidak ada baris yang berbeda dari berkas sekarang."],
    "이 때 내용으로 되돌리기": ["Restore this version", "恢复为当时的内容", "この時の内容に戻す", "Khôi phục về bản này", "Pulihkan ke versi ini"],
    "없는 줄만 복사": ["Copy missing lines only", "只复制缺少的行", "ない行だけコピー", "Chỉ sao chép các dòng bị thiếu", "Salin baris yang hilang saja"],
    "복사했습니다. 원하는 곳에 붙여 넣어 주세요": ["Copied. Paste it wherever you want", "已复制。请粘贴到需要的地方", "コピーしました。好きな場所に貼り付けてください", "Đã sao chép. Hãy dán vào chỗ bạn muốn", "Disalin. Tempel di tempat yang Anda mau"],
    "이 때 내용으로 되돌릴까요?\n지금 내용도 이 목록에 남아서 다시 되돌릴 수 있습니다.": ["Restore this version?\nThe current content is also kept in this list, so you can switch back.", "恢复为当时的内容？\n现在的内容也会保留在此列表中，可以再恢复回来。", "この時の内容に戻しますか？\n今の内容もこのリストに残るので、また戻せます。", "Khôi phục về bản này?\nNội dung hiện tại cũng được giữ trong danh sách này nên có thể quay lại.", "Pulihkan ke versi ini?\nIsi sekarang juga tetap tersimpan di daftar ini, jadi bisa dikembalikan lagi."],
    "되돌렸습니다": ["Restored", "已恢复", "戻しました", "Đã khôi phục", "Dipulihkan"],
    "옵시디언 연결 코드": ["Obsidian connection code", "Obsidian 连接码", "Obsidian 接続コード", "Mã kết nối Obsidian", "Kode koneksi Obsidian"],
    "옵시디언 → 설정 → 업무일지 → 「연결 코드」에 붙여 넣으면 볼트와 이 웹앱이 자동으로 맞춰집니다. 이 코드는 로그인과 같으니 다른 사람에게 보내지 마세요. 한 번만 쓸 수 있습니다.": ["Paste it into Obsidian → Settings → Worklog → \"Connection code\" and your vault and this web app stay in sync automatically. This code works like a sign-in, so don't send it to anyone. It can be used only once.", "粘贴到 Obsidian → 设置 → 工作日志 → 「连接码」后，仓库和本网页应用会自动同步。此代码相当于登录，请不要发给别人。只能使用一次。", "Obsidian → 設定 → 業務日誌 → 「接続コード」に貼り付けると、保管庫とこのウェブアプリが自動で同期されます。このコードはログインと同じなので、他の人に送らないでください。一度だけ使えます。", "Dán vào Obsidian → Cài đặt → Nhật ký công việc → \"Mã kết nối\" để vault và ứng dụng web này tự đồng bộ. Mã này giống như đăng nhập, đừng gửi cho người khác. Chỉ dùng được một lần.", "Tempel di Obsidian → Pengaturan → Jurnal kerja → \"Kode koneksi\" agar vault dan aplikasi web ini tersinkron otomatis. Kode ini sama seperti login, jangan kirim ke orang lain. Hanya bisa dipakai sekali."],
    "복사했습니다. 옵시디언 설정 > 업무일지 > 연결 코드에 붙여 넣어 주세요": ["Copied. Paste it into Obsidian Settings > Worklog > Connection code", "已复制。请粘贴到 Obsidian 设置 > 工作日志 > 连接码", "コピーしました。Obsidian の設定 > 業務日誌 > 接続コードに貼り付けてください", "Đã sao chép. Hãy dán vào Cài đặt Obsidian > Nhật ký công việc > Mã kết nối", "Disalin. Tempel di Pengaturan Obsidian > Jurnal kerja > Kode koneksi"],
    "옵시디언 플러그인 전용 연결 코드를 만듭니다.\n구글 로그인 화면이 한 번 더 나오면 지금 쓰는 계정을 고르세요. 이 브라우저의 로그인은 그대로 둡니다.": ["This creates a connection code just for the Obsidian plugin.\nWhen the Google sign-in screen appears again, choose the account you use now. Your sign-in in this browser stays as it is.", "将创建 Obsidian 插件专用的连接码。\n再次出现 Google 登录画面时，请选择现在使用的账号。此浏览器的登录保持不变。", "Obsidian プラグイン専用の接続コードを作ります。\nGoogle のログイン画面がもう一度出たら、今使っているアカウントを選んでください。このブラウザのログインはそのままです。", "Tạo mã kết nối riêng cho plugin Obsidian.\nKhi màn hình đăng nhập Google hiện lại, hãy chọn tài khoản bạn đang dùng. Đăng nhập trên trình duyệt này vẫn giữ nguyên.", "Membuat kode koneksi khusus untuk plugin Obsidian.\nSaat layar login Google muncul lagi, pilih akun yang Anda pakai sekarang. Login di browser ini tetap seperti semula."],
    "다른 구글 계정으로 로그인했습니다. 지금 쓰는 계정으로 다시 해 주세요.": ["You signed in with a different Google account. Please try again with the account you use now.", "您用其他 Google 账号登录了。请用现在使用的账号重试。", "別の Google アカウントでログインしました。今使っているアカウントでもう一度お試しください。", "Bạn đã đăng nhập bằng tài khoản Google khác. Hãy thử lại bằng tài khoản đang dùng.", "Anda login dengan akun Google lain. Coba lagi dengan akun yang Anda pakai sekarang."],
    "📷 드라이브 사진 보기": ["📷 View Drive photos", "📷 查看云端硬盘照片", "📷 ドライブの写真を見る", "📷 Xem ảnh trên Drive", "📷 Lihat foto Drive"],
    "구글 드라이브에 연결했습니다": ["Connected to Google Drive", "已连接 Google 云端硬盘", "Google ドライブに接続しました", "Đã kết nối Google Drive", "Terhubung ke Google Drive"],
    "구글 드라이브 연결이 취소되었습니다": ["Google Drive connection was cancelled", "已取消连接 Google 云端硬盘", "Google ドライブへの接続がキャンセルされました", "Đã hủy kết nối Google Drive", "Koneksi Google Drive dibatalkan"],
    "드라이브 권한에 체크해 주세요": ["Please tick the Drive permission", "请勾选云端硬盘权限", "ドライブの権限にチェックを入れてください", "Hãy đánh dấu quyền Drive", "Centang izin Drive"],
    "팝업이 막혔습니다. 팝업을 허용한 뒤 다시 눌러 주세요": ["The pop-up was blocked. Allow pop-ups and press again", "弹出窗口被阻止。请允许弹出窗口后再点一次", "ポップアップがブロックされました。ポップアップを許可してからもう一度押してください", "Cửa sổ bật lên bị chặn. Hãy cho phép rồi bấm lại", "Pop-up diblokir. Izinkan pop-up lalu tekan lagi"],
    "한국어": ["한국어", "한국어", "한국어", "한국어", "한국어"],
  };
  // 달력 머리의 한 글자 요일
  for (let i = 0; i < 7; i++) D[WD_KO[i]] = LANGS.map(L => WD[L][i]);

  /* ---------- 틀 (사용자 글이 들어가는 문구) ----------
     [정규식, [en, zh, ja, vi, id]] · $1… 은 잡은 부분 (사전에 있으면 그것도 번역) */
  const P = [
    [/^📷 드라이브에 사진 올리기 \((\d+)장\)$/, ["📷 Upload photos to Drive ($1)", "📷 将照片上传到云端硬盘（$1 张）", "📷 ドライブに写真をアップ（$1枚）", "📷 Tải ảnh lên Drive ($1)", "📷 Unggah foto ke Drive ($1)"]],
    [/^구글 드라이브 (\d+)$/, ["Google Drive $1", "Google 云端硬盘 $1", "Google ドライブ $1", "Google Drive $1", "Google Drive $1"]],
    [/^지금 파일에 없는 줄 (\d+)개 \(초록색\)$/, ["$1 lines not in the current file (green)", "当前文件中没有的行 $1 行（绿色）", "今のファイルにない行 $1行（緑色）", "$1 dòng không có trong tệp hiện tại (màu xanh)", "$1 baris tidak ada di berkas sekarang (hijau)"]],
    [/^「(.+)」에 팀원으로 들어오는 링크입니다\.$/s, ["A link to join \"$1\" as a member.", "这是以成员身份加入「$1」的链接。", "「$1」にメンバーとして入るリンクです。", "Liên kết để vào \"$1\" làm thành viên.", "Tautan untuk bergabung ke \"$1\" sebagai anggota."]],
    [/^(.+) 아래로$/s, ["Under $1", "移到 $1 下面", "$1 の下へ", "Về dưới $1", "Ke bawah $1"]],
    [/^(.+) \(승인 대기\)$/s, ["$1 (waiting for approval)", "$1（等待批准）", "$1（承認待ち）", "$1 (chờ duyệt)", "$1 (menunggu persetujuan)"]],
    // 숫자·날짜
    [/^(\d+)건 예정$/, ["$1 upcoming", "$1 条即将到来", "予定 $1件", "$1 sắp tới", "$1 mendatang"]],
    [/^(\d+)건$/, ["$1", "$1 条", "$1件", "$1", "$1"]],
    [/^(\d+)명$/, ["$1", "$1 人", "$1人", "$1", "$1"]],
    [/^(\d+)개$/, ["$1", "$1 个", "$1個", "$1", "$1"]],
    [/^(\d+)건 남음$/, ["$1 left", "剩 $1 条", "残り $1件", "còn $1", "$1 tersisa"]],
    [/^누적 (\d+)건 · (\d+)일$/, ["$1 items · $2 days in total", "累计 $1 条 · $2 天", "累計 $1件 · $2日", "Tổng $1 mục · $2 ngày", "Total $1 item · $2 hari"]],
    [/^검색 결과 (\d+)건 · (\d+)일$/, ["$1 results · $2 days", "搜索结果 $1 条 · $2 天", "検索結果 $1件 · $2日", "$1 kết quả · $2 ngày", "$1 hasil · $2 hari"]],
    [/^"(.*)" 검색 결과가 없습니다\.$/s, ["No results for \"$1\".", "没有“$1”的搜索结果。", "「$1」の検索結果はありません。", "Không có kết quả cho \"$1\".", "Tidak ada hasil untuk \"$1\"."]],
    [/^더 오래된 기록 (\d+)일은 검색으로 찾을 수 있습니다\.$/, ["$1 older days can be found by searching.", "更早的 $1 天记录可以通过搜索找到。", "それより古い $1日分の記録は検索で探せます。", "$1 ngày cũ hơn có thể tìm bằng ô tìm kiếm.", "$1 hari yang lebih lama bisa dicari lewat pencarian."]],
    [/^오늘 \((.+)\)$/, ["Today ($1)", "今天 ($1)", "今日 ($1)", "Hôm nay ($1)", "Hari ini ($1)"]],
    [/^(.+) · 오늘$/, ["$1 · today", "$1 · 今天", "$1 · 今日", "$1 · hôm nay", "$1 · hari ini"]],
    [/^오늘 (\d+:\d+)$/, ["Today $1", "今天 $1", "今日 $1", "Hôm nay $1", "Hari ini $1"]],
    [/^검색 결과 (\d+)개 \/ 전체 (\d+)개$/, ["$1 of $2 shown", "搜索结果 $1 个 / 共 $2 个", "検索結果 $1件 / 全 $2件", "$1 / $2 kết quả", "$1 dari $2 hasil"]],
    [/^메모 (\d+)개 · 꾹 누르거나\(오른쪽 클릭\) 메뉴: 옵시디언 탭에서 열기 · 즐겨찾기 · 삭제$/, ["$1 memos · long-press (or right-click) for the menu: open, favorite, delete", "$1 个备忘 · 长按（或右键）打开菜单：打开 · 收藏 · 删除", "メモ $1件 · 長押し（右クリック）でメニュー：開く・お気に入り・削除", "$1 ghi chú · nhấn giữ (hoặc chuột phải) để mở menu: mở · yêu thích · xóa", "$1 memo · tekan lama (atau klik kanan) untuk menu: buka · favorit · hapus"]],
    [/^(전체 메모|메모) (\d+)$/, ["$1 $2", "$1 $2", "$1 $2", "$1 $2", "$1 $2"]],
    [/^★ 즐겨찾기 (\d+)$/, ["★ Favorites $1", "★ 收藏 $1", "★ お気に入り $1", "★ Yêu thích $1", "★ Favorit $1"]],
    [/^확인 중 (\d+)\/(\d+)$/, ["Checking $1/$2", "检查中 $1/$2", "確認中 $1/$2", "Đang kiểm tra $1/$2", "Memeriksa $1/$2"]],
    [/^열리지 않는 자료 (\d+)개를 ✗로 표시했습니다$/, ["Marked $1 items that don't open with ✗", "已用 ✗ 标出 $1 个无法打开的资料", "開けない資料 $1件に ✗ を付けました", "Đã đánh dấu ✗ $1 mục không mở được", "$1 item yang tidak bisa dibuka ditandai ✗"]],
    [/^올리는 중 (\d+)\/(\d+)$/, ["Uploading $1/$2", "上传中 $1/$2", "アップロード中 $1/$2", "Đang tải lên $1/$2", "Mengunggah $1/$2"]],
    [/^사진 (\d+)장을 넣었습니다\. 「저장」을 눌러야 항목에 남습니다\.$/, ["Added $1 photo(s). Press \"Save\" to keep them in the item.", "已放入 $1 张照片。需要点「保存」才会留在条目中。", "写真を $1枚入れました。「保存」を押すと項目に残ります。", "Đã chèn $1 ảnh. Bấm \"Lưu\" để giữ trong mục.", "$1 foto ditambahkan. Tekan \"Simpan\" agar tetap di item."]],
    [/^… (\d+)줄 더 \(제목을 누르면 전체 보기\)$/, ["… $1 more lines (click the title to see all)", "… 还有 $1 行（点标题查看全部）", "… あと $1行（タイトルを押すと全体表示）", "… thêm $1 dòng (bấm tiêu đề để xem hết)", "… $1 baris lagi (klik judul untuk melihat semua)"]],
    [/^(\d+)\/(\d+)\(월\)부터 4주로 당겼습니다$/, ["Shifted to 4 weeks from Mon $1/$2", "已从 $1/$2（周一）起前移为 4 周", "$1/$2（月）から4週間に繰り上げました", "Đã dời thành 4 tuần từ T2 $1/$2", "Digeser menjadi 4 minggu mulai Sen $1/$2"]],
    // 반복 표시
    [/^🔁 (매주|매월|매년)( ~\d+\/\d+)?$/, ["🔁 $1$2", "🔁 $1$2", "🔁 $1$2", "🔁 $1$2", "🔁 $1$2"]],
    [/^(\d{4}-\d{2}-\d{2})까지$/, ["Until $1", "到 $1 为止", "$1まで", "Đến $1", "Sampai $1"]],
    // 이름이 들어가는 버튼·제목
    [/^(.+) 편집$/, ["Edit $1", "编辑 $1", "$1 を編集", "Sửa $1", "Edit $1"]],
    [/^(.+)에게 추가$/, ["Add for $1", "为 $1 添加", "$1 に追加", "Thêm cho $1", "Tambah untuk $1"]],
    [/^(.+)에 추가$/, ["Add to $1", "添加到 $1", "$1 に追加", "Thêm vào $1", "Tambah ke $1"]],
    [/^(.+) 생일$/, ["$1's birthday", "$1 生日", "$1 の誕生日", "Sinh nhật $1", "Ulang tahun $1"]],
    [/^(.+) 편집 — 날짜 내용 \(예: 12-25 성탄절\)$/, ["Edit $1 — date and text (e.g. 12-25 Christmas)", "编辑 $1 — 日期 内容（例：12-25 圣诞节）", "$1 を編集 — 日付 内容（例：12-25 クリスマス）", "Sửa $1 — ngày và nội dung (vd: 12-25 Giáng sinh)", "Edit $1 — tanggal dan isi (mis. 12-25 Natal)"]],
    [/^(.+) 편집 — 날짜 내용 \(예: 2026-12-25 성탄절\)$/, ["Edit $1 — date and text (e.g. 2026-12-25 Christmas)", "编辑 $1 — 日期 内容（例：2026-12-25 圣诞节）", "$1 を編集 — 日付 内容（例：2026-12-25 クリスマス）", "Sửa $1 — ngày và nội dung (vd: 2026-12-25 Giáng sinh)", "Edit $1 — tanggal dan isi (mis. 2026-12-25 Natal)"]],
    [/^(매년 반복|날짜 지정) · 직접 만듦$/, ["$1 · custom", "$1 · 自建", "$1 · 自作", "$1 · tự tạo", "$1 · buatan sendiri"]],
    [/^(아이폰·아이패드|맥·PC)의 열 수$/, ["Columns on $1", "$1 的列数", "$1 の列数", "Số cột trên $1", "Jumlah kolom di $1"]],
    [/^(주소|경로) 복사$/, ["Copy $1", "复制$1", "$1をコピー", "Sao chép $1", "Salin $1"]],
    [/^· (아이폰|아이패드|맥)$/, (m, L) => "· " + ({ 아이폰: "iPhone", 아이패드: "iPad", 맥: "Mac" })[m[1]]],
    [/^(위치|경로|주소|폴더 경로)를 복사했습니다$/, ["Copied", "已复制$1", "$1をコピーしました", "Đã sao chép", "Disalin"]],
    [/^「(.+)」 카테고리를 뺄까요\?\n파일\((.+)\.md\)은 지우지 않고 그대로 둡니다\.$/s, ["Remove the category \"$1\"?\nIts file stays.", "移除分类「$1」？\n文件不会删除。", "カテゴリー「$1」を外しますか？\nファイルは削除せず残します。", "Bỏ danh mục \"$1\"?\nTệp vẫn được giữ.", "Hapus kategori \"$1\"?\nBerkasnya tetap ada."]],
    [/^「(.+)」을\(를\) 목록에서 뺄까요\?\n실제 파일이나 링크는 그대로 둡니다\.$/s, ["Remove \"$1\" from the list?\nThe actual file or link stays.", "从列表中移除「$1」？\n实际文件或链接保持不变。", "「$1」をリストから外しますか？\n実際のファイルやリンクはそのままです。", "Bỏ \"$1\" khỏi danh sách?\nTệp hoặc liên kết thật vẫn giữ.", "Hapus \"$1\" dari daftar?\nBerkas atau tautan aslinya tetap."]],
    [/^「(.+)」 아래에 만들 카테고리 이름$/, ["Name of the category to create under \"$1\"", "要在「$1」下创建的分类名称", "「$1」の下に作るカテゴリー名", "Tên danh mục tạo bên trong \"$1\"", "Nama kategori di bawah \"$1\""]],
    [/^「(.+)」 안의 자료 (\d+)개는 「미분류」로 옮기고 카테고리를 지울까요\?$/, ["Move the $2 items in \"$1\" to \"Uncategorized\" and delete the category?", "将「$1」中的 $2 个资料移到「未分类」并删除该分类？", "「$1」の資料 $2件を「未分類」に移してカテゴリーを削除しますか？", "Chuyển $2 mục trong \"$1\" sang \"Chưa phân loại\" và xóa danh mục?", "Pindahkan $2 item di \"$1\" ke \"Tanpa kategori\" lalu hapus kategorinya?"]],
    [/^빈 카테고리 「(.+)」을\(를\) 지울까요\?$/, ["Delete the empty category \"$1\"?", "删除空分类「$1」？", "空のカテゴリー「$1」を削除しますか？", "Xóa danh mục trống \"$1\"?", "Hapus kategori kosong \"$1\"?"]],
    [/^「(.+)」의 (.+) 공유 링크를 붙여 넣으세요$/, ["Paste the $2 share link for \"$1\"", "请粘贴「$1」的 $2 共享链接", "「$1」の $2 共有リンクを貼り付けてください", "Dán liên kết chia sẻ $2 của \"$1\"", "Tempel tautan berbagi $2 untuk \"$1\""]],
    [/^"(.+)" 페이지가 아직 없습니다\. 새로 만들까요\?$/, ["The page \"$1\" doesn't exist yet. Create it?", "页面“$1”还不存在。要新建吗？", "ページ「$1」はまだありません。新しく作りますか？", "Trang \"$1\" chưa có. Tạo mới?", "Halaman \"$1\" belum ada. Buat sekarang?"]],
    [/^만들면 "(.+)"에 \[\[제목\]\] 링크가 한 줄 추가되고, 새 페이지가 바로 열립니다\.$/, ["A [[title]] link line is added to \"$1\" and the new page opens right away.", "创建后会在“$1”中添加一行 [[标题]] 链接，并直接打开新页面。", "作成すると「$1」に [[タイトル]] リンクが1行追加され、新しいページがすぐ開きます。", "Một dòng liên kết [[tiêu đề]] sẽ được thêm vào \"$1\" và trang mới mở ngay.", "Satu baris tautan [[judul]] ditambahkan ke \"$1\" dan halaman baru langsung terbuka."]],
    [/^"(.+)" 메모를 삭제할까요\?\n\(오늘자 백업 폴더에 사본이 남습니다\)$/s, ["Delete the memo \"$1\"?\n(A copy stays in today's backup folder)", "删除备忘“$1”？\n（今天的备份文件夹中会保留副本）", "メモ「$1」を削除しますか？\n（今日付のバックアップフォルダにコピーが残ります）", "Xóa ghi chú \"$1\"?\n(Bản sao vẫn còn trong thư mục sao lưu hôm nay)", "Hapus memo \"$1\"?\n(Salinannya tetap ada di folder cadangan hari ini)"]],
    [/^이 항목을 삭제할까요\?\n\n([\s\S]*)$/, ["Delete this item?\n\n$1", "删除此条目？\n\n$1", "この項目を削除しますか？\n\n$1", "Xóa mục này?\n\n$1", "Hapus item ini?\n\n$1"], true],
    [/^"(.+)" 폴더가 아직 없습니다\. 「\+ 새 메모」로 첫 메모를 만들면 생깁니다\.$/, ["The folder \"$1\" doesn't exist yet. It's created when you make your first memo with \"+ New memo\".", "文件夹“$1”还不存在。用「+ 新备忘」创建第一条备忘时会自动生成。", "フォルダ「$1」はまだありません。「+ 新しいメモ」で最初のメモを作るとできます。", "Thư mục \"$1\" chưa có. Sẽ được tạo khi bạn tạo ghi chú đầu tiên bằng \"+ Ghi chú mới\".", "Folder \"$1\" belum ada. Akan dibuat saat Anda membuat memo pertama dengan \"+ Memo baru\"."]],
    [/^📁 (.+)$/, ["📁 $1", "📁 $1", "📁 $1", "📁 $1", "📁 $1"]],
    [/^(.+) 파일을 찾지 못했습니다\.$/, ["File not found: $1", "找不到文件：$1", "ファイルが見つかりません：$1", "Không tìm thấy tệp: $1", "Berkas tidak ditemukan: $1"]],
    [/^(.+) 파일은 처음 추가할 때 만들어집니다\.$/, ["The file is created when you add the first entry.", "首次添加时会创建文件。", "最初に追加したときにファイルが作られます。", "Tệp sẽ được tạo khi bạn thêm mục đầu tiên.", "Berkas dibuat saat Anda menambah entri pertama."]],
    [/^"(.+)"에서 !\[\[파일명\]\] 임베드를 찾지 못했습니다\.$/, ["No ![[file]] embeds found in \"$1\".", "在“$1”中找不到 ![[文件名]] 嵌入。", "「$1」に ![[ファイル名]] の埋め込みが見つかりません。", "Không tìm thấy nhúng ![[tên tệp]] trong \"$1\".", "Tidak ada sematan ![[berkas]] di \"$1\"."]],
    [/^(.+)\/Siri\.md 파일이 아직 없습니다\.$/, ["$1/Siri.md doesn't exist yet.", "$1/Siri.md 还不存在。", "$1/Siri.md はまだありません。", "$1/Siri.md chưa có.", "$1/Siri.md belum ada."]],
    [/^☁ (.+) 자료 · 맥에서는 폴더를 한 번 허락하면 열리고, 다른 기기에서는 아래 링크로 열립니다\.$/, ["☁ $1 file · On a Mac it opens after you allow the folder once; other devices use the link below.", "☁ $1 资料 · 在 Mac 上允许一次文件夹即可打开，其他设备用下面的链接打开。", "☁ $1 の資料 · Mac ではフォルダを一度許可すると開き、他の端末では下のリンクで開きます。", "☁ Tài liệu $1 · Trên Mac mở được sau khi cho phép thư mục một lần; thiết bị khác mở bằng liên kết bên dưới.", "☁ Berkas $1 · Di Mac terbuka setelah folder diizinkan sekali; perangkat lain memakai tautan di bawah."]],
    [/^(.+)에 있는 자료입니다\. 아직 다른 기기용 링크가 없어서, 아래 위치를 찾아 열어 주세요\. 맥에서 공유 링크를 한 번 넣어 두면 다음부터는 누르면 바로 열립니다\.$/, ["This file is in $1. There's no link for other devices yet, so find it at the location below. Add a share link once on a Mac and it will open with one click next time.", "此资料在 $1 中。还没有其他设备用的链接，请按下面的位置找到并打开。在 Mac 上添加一次共享链接后，下次点一下即可打开。", "$1 にある資料です。まだ他の端末用リンクがないので、下の場所を探して開いてください。Mac で共有リンクを一度入れておけば、次からは押すだけで開きます。", "Tài liệu này nằm trong $1. Chưa có liên kết cho thiết bị khác, hãy tìm theo vị trí bên dưới. Thêm liên kết chia sẻ một lần trên Mac thì lần sau bấm là mở.", "Berkas ini ada di $1. Belum ada tautan untuk perangkat lain, jadi cari di lokasi di bawah. Tambahkan tautan berbagi sekali di Mac agar lain kali langsung terbuka."]],
    [/^(.+) 웹 열기$/, ["Open $1 on the web", "在网页上打开 $1", "$1 をWebで開く", "Mở $1 trên web", "Buka $1 di web"]],
    [/^이 파일을 열려면 들어 있는 폴더\(또는 그 위 폴더\)를 한 번 골라 허락해 주세요\.\n\n([\s\S]*)\n\n한 번 허락하면 그 폴더 안 파일은 이 컴퓨터에서 바로 열립니다\.$/, ["To open this file, choose and allow the folder it's in (or a folder above it) once.\n\n$1\n\nAfter that, files in that folder open right away on this computer.", "要打开此文件，请选择并允许一次它所在的文件夹（或其上级文件夹）。\n\n$1\n\n允许一次后，该文件夹中的文件在这台电脑上可直接打开。", "このファイルを開くには、入っているフォルダ（またはその上のフォルダ）を一度選んで許可してください。\n\n$1\n\n一度許可すれば、そのフォルダ内のファイルはこのパソコンですぐ開けます。", "Để mở tệp này, hãy chọn và cho phép thư mục chứa nó (hoặc thư mục cha) một lần.\n\n$1\n\nSau đó các tệp trong thư mục đó sẽ mở ngay trên máy tính này.", "Untuk membuka berkas ini, pilih dan izinkan folder tempatnya (atau folder di atasnya) sekali.\n\n$1\n\nSetelah itu, berkas di folder tersebut langsung terbuka di komputer ini."], true],
    [/^고른 폴더 「(.+)」 안에서 파일을 찾지 못했습니다\. 경로에 있는 폴더를 골라 주세요\.$/, ["File not found inside the chosen folder \"$1\". Choose a folder on the path.", "在所选文件夹「$1」中找不到文件。请选择路径中的文件夹。", "選んだフォルダ「$1」の中にファイルが見つかりません。パス上のフォルダを選んでください。", "Không tìm thấy tệp trong thư mục đã chọn \"$1\". Hãy chọn thư mục nằm trên đường dẫn.", "Berkas tidak ditemukan di folder \"$1\". Pilih folder yang ada di jalurnya."]],
    [/^HTML 목록 (\d+)개를 자료 탭 「HTML」 카테고리로 옮겼습니다$/, ["Moved $1 HTML list items to the \"HTML\" category in Files", "已将 $1 个 HTML 列表项移到资料的「HTML」分类", "HTMLリスト $1件を資料タブの「HTML」カテゴリーに移しました", "Đã chuyển $1 mục HTML sang danh mục \"HTML\" trong Tài liệu", "$1 item daftar HTML dipindah ke kategori \"HTML\" di Berkas"]],
    [/^PC · (.+)$/, ["PC · $1", "电脑 · $1", "PC · $1", "Máy tính · $1", "PC · $1"]],
    [/^볼트 · (.+)$/, ["Vault · $1", "仓库 · $1", "保管庫 · $1", "Vault · $1", "Vault · $1"]],
    [/^(.+) · 🔗 링크 있음$/, ["$1 · 🔗 has link", "$1 · 🔗 有链接", "$1 · 🔗 リンクあり", "$1 · 🔗 có liên kết", "$1 · 🔗 ada tautan"]],
    [/^연결됨 · (.+)$/, ["Connected · $1", "已连接 · $1", "接続済み · $1", "Đã kết nối · $1", "Terhubung · $1"]],
    [/^다시 열기 \((.+)\)$/, ["Reopen ($1)", "重新打开（$1）", "再び開く（$1）", "Mở lại ($1)", "Buka lagi ($1)"]],
    [/^"(.+)" 안에서 "0-0\. 업무일지\/- 0 업무일지\.md"를 찾지 못했습니다\. 볼트 최상위 폴더를 골라 주세요\.$/, ["\"0-0. 업무일지/- 0 업무일지.md\" wasn't found in \"$1\". Choose the top folder of the vault.", "在“$1”中找不到“0-0. 업무일지/- 0 업무일지.md”。请选择仓库的最上层文件夹。", "「$1」の中に「0-0. 업무일지/- 0 업무일지.md」が見つかりません。保管庫のいちばん上のフォルダを選んでください。", "Không tìm thấy \"0-0. 업무일지/- 0 업무일지.md\" trong \"$1\". Hãy chọn thư mục gốc của vault.", "\"0-0. 업무일지/- 0 업무일지.md\" tidak ditemukan di \"$1\". Pilih folder teratas vault."]],
    [/^(.+) 응답 없음 \((\d+)초\)$/, ["$1: no response ($2 s)", "$1 无响应（$2 秒）", "$1 応答なし（$2秒）", "$1 không phản hồi ($2 giây)", "$1 tidak merespons ($2 dtk)"]],
    [/^볼트 폴더를 바로 열지 못했습니다 \((.*)\)\. 맥을 막 켰다면 잠시 뒤 「다시 열기」를 눌러 주세요\.$/, ["Couldn't open the vault folder right away ($1). If your Mac just started, press \"Reopen\" in a moment.", "无法立即打开仓库文件夹（$1）。如果 Mac 刚开机，请稍后按「重新打开」。", "保管庫フォルダをすぐに開けませんでした（$1）。Mac を起動したばかりなら、少し待って「再び開く」を押してください。", "Không mở ngay được thư mục vault ($1). Nếu Mac vừa bật, hãy bấm \"Mở lại\" sau ít phút.", "Folder vault tidak langsung terbuka ($1). Jika Mac baru menyala, tekan \"Buka lagi\" sebentar lagi."]],
    [/^(.*) · 잠시 뒤 「다시 열기」를 눌러 주세요\.$/, ["$1 · Press \"Reopen\" in a moment.", "$1 · 请稍后按「重新打开」。", "$1 · 少し待って「再び開く」を押してください。", "$1 · Hãy bấm \"Mở lại\" sau ít phút.", "$1 · Tekan \"Buka lagi\" sebentar lagi."]],
    [/^(.*) · 「볼트 폴더 연결」로 폴더를 다시 골라 주세요\.$/, ["$1 · Choose the folder again with \"Connect vault folder\".", "$1 · 请用「连接仓库文件夹」重新选择文件夹。", "$1 · 「保管庫フォルダを接続」でフォルダを選び直してください。", "$1 · Hãy chọn lại thư mục bằng \"Kết nối thư mục vault\".", "$1 · Pilih folder lagi dengan \"Hubungkan folder vault\"."]],
    // 앞에 붙는 말 + 뒤는 그대로 (오류 내용·시각·경로)
    [/^(파일을 찾지 못함|저장 실패|파일을 만들지 못했습니다|만들지 못했습니다|설정을 저장하지 못했습니다|레이아웃을 저장하지 못했습니다|폴더를 찾지 못했습니다|새 페이지를 만들지 못했습니다|자료 목록을 저장하지 못했습니다|페이지 내용을 저장하지 못했습니다|볼트에서 폴더를 찾지 못했습니다|볼트에서 찾지 못했습니다|열지 못했습니다|파일을 열지 못했습니다|메모를 읽지 못했습니다|삭제하지 못했습니다|저장하지 못했습니다|메모 폴더를 만들지 못했습니다|사진을 올리지 못했습니다|파일을 읽지 못했습니다|연결 실패|오류|스크립트 오류|다시 열지 못했습니다|볼트를 읽지 못했습니다|메모 폴더|초대 링크 확인 실패|백업 실패|복사 실패|파일 없음|폴더 없음|알 수 없는 쓰기 형식|로그인 서버 오류|깃허브 오류|마지막 동기화|저장됨|다시 읽음|카테고리 저장됨|레이아웃 저장됨|자료 목록 저장|메모 삭제|새 페이지 만듦|Siri\.md 만듦)(:? )([\s\S]*)$/, null, "prefix"],
    // 바깥 화면
    [/^충돌 (\d+)건 · 눌러서 고르기$/, ["$1 conflicts · tap to choose", "$1 处冲突 · 点击选择", "競合 $1件 · 押して選ぶ", "$1 xung đột · bấm để chọn", "$1 konflik · ketuk untuk memilih"]],
    [/^오프라인 · 대기 (\d+)건$/, ["Offline · $1 waiting", "离线 · 等待 $1 条", "オフライン · $1件待ち", "Ngoại tuyến · $1 mục chờ", "Offline · $1 menunggu"]],
    [/^동기화 오류 · 대기 (\d+)건$/, ["Sync error · $1 waiting", "同步错误 · 等待 $1 条", "同期エラー · $1件待ち", "Lỗi đồng bộ · $1 mục chờ", "Galat sinkron · $1 menunggu"]],
    [/^대기 (\d+)건$/, ["$1 waiting", "等待 $1 条", "$1件待ち", "$1 mục chờ", "$1 menunggu"]],
    [/^서버 오류 (\d+): ([\s\S]*)$/, ["Server error $1: $2", "服务器错误 $1：$2", "サーバーエラー $1：$2", "Lỗi máy chủ $1: $2", "Galat server $1: $2"]],
    [/^다른 기기에서 지운 파일을 이 기기 내용으로 다시 만듭니다: (.+)$/, ["Recreating a file deleted on another device from this device's copy: $1", "用本设备的内容重新创建在其他设备上删除的文件：$1", "別の端末で削除されたファイルをこの端末の内容で作り直します：$1", "Tạo lại tệp đã bị xóa trên thiết bị khác bằng nội dung của thiết bị này: $1", "Membuat ulang berkas yang dihapus di perangkat lain dari salinan perangkat ini: $1"]],
    [/^3MB가 넘는 파일은 이 기기에만 둡니다: (.+)$/, ["Files over 3 MB stay on this device only: $1", "超过 3MB 的文件只保留在本设备上：$1", "3MBを超えるファイルはこの端末だけに置きます：$1", "Tệp trên 3MB chỉ giữ trên thiết bị này: $1", "Berkas di atas 3 MB hanya disimpan di perangkat ini: $1"]],
    [/^볼트 "(.+)"의 글 파일 (\d+)개를 Supabase로 복사합니다\.\n같은 이름의 파일은 볼트 내용으로 바뀝니다\. 사진·PDF는 복사하지 않습니다\.\n\n계속할까요\?$/, ["Copy $2 text files from vault \"$1\" to Supabase.\nFiles with the same name are replaced by the vault version. Photos and PDFs are not copied.\n\nContinue?", "将仓库“$1”中的 $2 个文本文件复制到 Supabase。\n同名文件会被替换为仓库的内容。不复制照片和 PDF。\n\n继续吗？", "保管庫「$1」のテキストファイル $2件を Supabase にコピーします。\n同じ名前のファイルは保管庫の内容に置き換わります。写真・PDF はコピーしません。\n\n続けますか？", "Sao chép $2 tệp văn bản từ vault \"$1\" sang Supabase.\nTệp cùng tên sẽ được thay bằng nội dung vault. Không sao chép ảnh và PDF.\n\nTiếp tục?", "Salin $2 berkas teks dari vault \"$1\" ke Supabase.\nBerkas dengan nama sama diganti versi vault. Foto dan PDF tidak disalin.\n\nLanjutkan?"], true],
    [/^읽는 중 (\d+)\/(\d+)$/, ["Reading $1/$2", "读取中 $1/$2", "読み込み中 $1/$2", "Đang đọc $1/$2", "Membaca $1/$2"]],
    [/^볼트에서 (\d+)개를 복사했습니다$/, ["Copied $1 from the vault", "已从仓库复制 $1 个", "保管庫から $1件コピーしました", "Đã sao chép $1 tệp từ vault", "$1 berkas disalin dari vault"]],
    [/^볼트와 비교하는 중 (\d+)\/(\d+)$/, ["Comparing with vault $1/$2", "正在与仓库比较 $1/$2", "保管庫と比較中 $1/$2", "Đang so sánh với vault $1/$2", "Membandingkan dengan vault $1/$2"]],
    [/^볼트로 백업: (\d+)개 바꿈 · (\d+)개 같음( · 실패 (\d+)개)?( · 원래 파일은 \.업무일지-백업에 보관)?$/, (m, L) => ({
      en: `Backed up to vault: ${m[1]} changed · ${m[2]} same` + (m[3] ? ` · ${m[4]} failed` : "") + (m[5] ? " · originals kept in .업무일지-백업" : ""),
      zh: `已备份到仓库：更改 ${m[1]} 个 · 相同 ${m[2]} 个` + (m[3] ? ` · 失败 ${m[4]} 个` : "") + (m[5] ? " · 原文件保存在 .업무일지-백업" : ""),
      ja: `保管庫へバックアップ：${m[1]}件変更 · ${m[2]}件同じ` + (m[3] ? ` · 失敗 ${m[4]}件` : "") + (m[5] ? " · 元のファイルは .업무일지-백업 に保管" : ""),
      vi: `Đã sao lưu vào vault: ${m[1]} thay đổi · ${m[2]} giống` + (m[3] ? ` · ${m[4]} lỗi` : "") + (m[5] ? " · bản gốc giữ trong .업무일지-백업" : ""),
      id: `Dicadangkan ke vault: ${m[1]} diubah · ${m[2]} sama` + (m[3] ? ` · ${m[4]} gagal` : "") + (m[5] ? " · berkas asli disimpan di .업무일지-백업" : ""),
    })[L]],
    [/^깃허브에서 읽는 중 (\d+)\/(\d+)$/, ["Reading from GitHub $1/$2", "正在从 GitHub 读取 $1/$2", "GitHub から読み込み中 $1/$2", "Đang đọc từ GitHub $1/$2", "Membaca dari GitHub $1/$2"]],
    [/^(\d+)개를 Supabase로 올리는 중…$/, ["Uploading $1 to Supabase…", "正在将 $1 个上传到 Supabase…", "$1件を Supabase にアップロード中…", "Đang tải $1 tệp lên Supabase…", "Mengunggah $1 ke Supabase…"]],
    [/^(.+)님이 승인하면 바로 쓸 수 있습니다\. 승인된 뒤 「다시 확인」을 눌러 주세요\.$/, ["You can start as soon as $1 approves. After approval, press \"Check again\".", "$1 批准后即可使用。批准后请点「再次确认」。", "$1 さんが承認するとすぐ使えます。承認されたら「もう一度確認」を押してください。", "Bạn có thể dùng ngay khi $1 duyệt. Sau khi được duyệt, hãy bấm \"Kiểm tra lại\".", "Anda bisa mulai setelah $1 menyetujui. Setelah disetujui, tekan \"Cek lagi\"."]],
    [/^관리자가 승인하면 바로 쓸 수 있습니다\. 승인된 뒤 「다시 확인」을 눌러 주세요\.$/, ["You can start as soon as a manager approves. After approval, press \"Check again\".", "管理者批准后即可使用。批准后请点「再次确认」。", "管理者が承認するとすぐ使えます。承認されたら「もう一度確認」を押してください。", "Bạn có thể dùng ngay khi quản lý duyệt. Sau khi được duyệt, hãy bấm \"Kiểm tra lại\".", "Anda bisa mulai setelah atasan menyetujui. Setelah disetujui, tekan \"Cek lagi\"."]],
    [/^님이 승인하면 바로 쓸 수 있습니다\. 승인된 뒤 「다시 확인」을 눌러 주세요\.$/, [" will approve you, and then you can start. After approval, press \"Check again\".", " 批准后即可使用。批准后请点「再次确认」。", " さんが承認するとすぐ使えます。承認されたら「もう一度確認」を押してください。", " duyệt là bạn dùng được ngay. Sau khi được duyệt, hãy bấm \"Kiểm tra lại\".", " menyetujui, lalu Anda bisa mulai. Setelah disetujui, tekan \"Cek lagi\"."]],
    [/^관리자에게 받은 초대 링크로 다시 들어와 주세요\.$/, ["Please come back in through the invite link from your manager.", "请通过管理者发给您的邀请链接重新进入。", "管理者から受け取った招待リンクから入り直してください。", "Hãy vào lại bằng liên kết mời mà người quản lý gửi.", "Silakan masuk lagi lewat tautan undangan dari atasan Anda."]],
    [/^처음 설정하는 관리자라면, 안내받은 SQL을 실행한 뒤 「다시 확인」을 누르세요\.$/, ["If you are the admin setting this up, run the SQL you were given, then press \"Check again\".", "如果您是首次设置的管理员，请运行收到的 SQL 后点「再次确认」。", "初めて設定する管理者なら、案内された SQL を実行してから「もう一度確認」を押してください。", "Nếu bạn là quản trị viên đang cài đặt lần đầu, hãy chạy SQL được hướng dẫn rồi bấm \"Kiểm tra lại\".", "Jika Anda admin yang menyiapkan pertama kali, jalankan SQL yang diberikan lalu tekan \"Cek lagi\"."]],
    [/^아직 올리지 못한 변경이 (\d+)건 있습니다\. 로그아웃하면 이 기기에서 사라집니다\.\n\n이 기기에서 로그아웃하고 저장된 사본을 지울까요\?$/, ["$1 changes haven't been uploaded yet. Signing out removes them from this device.\n\nSign out on this device and delete the saved copy?", "还有 $1 条更改未上传。退出登录后会从本设备上消失。\n\n在本设备上退出登录并删除已保存的副本？", "まだアップロードしていない変更が $1件あります。ログアウトするとこの端末から消えます。\n\nこの端末からログアウトし、保存されたコピーを削除しますか？", "Còn $1 thay đổi chưa tải lên. Đăng xuất sẽ làm mất chúng trên thiết bị này.\n\nĐăng xuất trên thiết bị này và xóa bản sao đã lưu?", "Ada $1 perubahan yang belum diunggah. Keluar akan menghapusnya dari perangkat ini.\n\nKeluar di perangkat ini dan hapus salinan tersimpan?"], true],
    [/^(.+) · 대기 (\d+)건$/, ["$1 · $2 waiting", "$1 · 等待 $2 条", "$1 · $2件待ち", "$1 · $2 mục chờ", "$1 · $2 menunggu"]],
    [/^나 \((.*)\)$/, ["Me ($1)", "我 ($1)", "自分 ($1)", "Tôi ($1)", "Saya ($1)"]],
    [/^· (\d+)명$/, ["· $1 people", "· $1 人", "· $1人", "· $1 người", "· $1 orang"]],
    [/^「(.+)」 폴더를 허락했습니다\. 검색 칸에 파일 이름을 넣어 보세요$/, ["Allowed the folder \"$1\". Try typing a file name in the search box", "已允许文件夹「$1」。请在搜索栏输入文件名试试", "フォルダ「$1」を許可しました。検索欄にファイル名を入れてみてください", "Đã cho phép thư mục \"$1\". Hãy thử gõ tên tệp vào ô tìm kiếm", "Folder \"$1\" diizinkan. Coba ketik nama berkas di kolom pencarian"]],
    [/^「(.+)」 폴더의 전체 경로를 붙여 넣어 주세요\.\n윈도우: 탐색기에서 그 폴더를 열고 주소창을 눌러 복사 \(예: (.*)\)\n맥: Finder에서 폴더를 고르고 ⌥⌘C$/, (m, L) => ({
      en: `Paste the full path of the folder "${m[1]}".\nWindows: open the folder in File Explorer, click the address bar and copy (e.g. C:\\Users\\name\\Documents\\${m[1]})\nMac: select the folder in Finder and press ⌥⌘C`,
      zh: `请粘贴文件夹「${m[1]}」的完整路径。\nWindows：在文件资源管理器中打开该文件夹，点地址栏复制（例：C:\\Users\\用户名\\Documents\\${m[1]}）\nMac：在访达中选中文件夹并按 ⌥⌘C`,
      ja: `フォルダ「${m[1]}」のフルパスを貼り付けてください。\nWindows：エクスプローラーでそのフォルダを開き、アドレスバーを押してコピー（例：C:\\Users\\名前\\Documents\\${m[1]}）\nMac：Finder でフォルダを選んで ⌥⌘C`,
      vi: `Hãy dán đường dẫn đầy đủ của thư mục "${m[1]}".\nWindows: mở thư mục trong File Explorer, bấm vào thanh địa chỉ rồi sao chép (vd: C:\\Users\\tên\\Documents\\${m[1]})\nMac: chọn thư mục trong Finder và nhấn ⌥⌘C`,
      id: `Tempel jalur lengkap folder "${m[1]}".\nWindows: buka folder di File Explorer, klik bilah alamat lalu salin (mis. C:\\Users\\nama\\Documents\\${m[1]})\nMac: pilih folder di Finder lalu tekan ⌥⌘C`,
    })[L], true],
    [/^허락한 폴더:\n([\s\S]*)\n\n새 폴더를 더하려면 비워 두고 확인, 빼려면 번호를 넣어 주세요\.$/, ["Allowed folders:\n$1\n\nLeave empty and press OK to add a folder, or enter a number to remove one.", "已允许的文件夹：\n$1\n\n要添加新文件夹请留空并点确定，要移除请输入编号。", "許可したフォルダ：\n$1\n\n新しいフォルダを追加するには空欄のまま OK、外すには番号を入れてください。", "Thư mục đã cho phép:\n$1\n\nĐể trống và bấm OK để thêm thư mục, hoặc nhập số để bỏ.", "Folder yang diizinkan:\n$1\n\nKosongkan lalu tekan OK untuk menambah folder, atau masukkan nomor untuk menghapus."], true],
    [/^(.+?) · (승인 대기|사용 중|중지됨)( · 초대 가능)?$/, (m, L) => (tr(m[1]) ?? m[1]) + " · " + tr(m[2]) + (m[3] ? " · " + ({ en: "can invite", zh: "可邀请", ja: "招待可", vi: "có quyền mời", id: "bisa mengundang" })[L] : "")],
    [/^(.+) \(볼트 맨 위\)$/, ["$1 (top folder)", "$1（最上层）", "$1（いちばん上）", "$1 (thư mục gốc)", "$1 (folder teratas)"]],
    [/^(.+) 팀$/, ["$1's team", "$1 的团队", "$1 のチーム", "Nhóm của $1", "Tim $1"]],
    [/^(.+) · 초대 가능$/, ["$1 · can invite", "$1 · 可邀请", "$1 · 招待可", "$1 · có quyền mời", "$1 · bisa mengundang"]],
    [/^마지막 저장 (.+)$/, ["Last saved $1", "最后保存 $1", "最後の保存 $1", "Lưu lần cuối $1", "Terakhir disimpan $1"]],
    [/^처음 내려받는 중… (\d+)개$/, ["First download… $1", "首次下载中… $1 个", "初回ダウンロード中… $1件", "Đang tải lần đầu… $1", "Unduhan pertama… $1"]],
    [/^끝났습니다\. 글 파일 (\d+)개 중 (\d+)개를 복사했습니다\.$/, ["Done. Copied $2 of $1 text files.", "完成。已复制 $1 个文本文件中的 $2 个。", "完了しました。テキストファイル $1件のうち $2件をコピーしました。", "Xong. Đã sao chép $2 trên $1 tệp văn bản.", "Selesai. $2 dari $1 berkas teks disalin."]],
  ];
  /* 앞말만 바꾸는 틀(prefix)의 앞말 번역 */
  const PFX = {
    "파일을 찾지 못함": ["File not found", "找不到文件", "ファイルが見つかりません", "Không tìm thấy tệp", "Berkas tidak ditemukan"],
    "저장 실패": ["Save failed", "保存失败", "保存失敗", "Lưu thất bại", "Gagal menyimpan"],
    "파일을 만들지 못했습니다": ["Couldn't create the file", "无法创建文件", "ファイルを作成できませんでした", "Không tạo được tệp", "Berkas tidak bisa dibuat"],
    "만들지 못했습니다": ["Couldn't create", "无法创建", "作成できませんでした", "Không tạo được", "Tidak bisa dibuat"],
    "설정을 저장하지 못했습니다": ["Couldn't save settings", "无法保存设置", "設定を保存できませんでした", "Không lưu được cài đặt", "Pengaturan tidak bisa disimpan"],
    "레이아웃을 저장하지 못했습니다": ["Couldn't save the layout", "无法保存布局", "レイアウトを保存できませんでした", "Không lưu được bố cục", "Tata letak tidak bisa disimpan"],
    "폴더를 찾지 못했습니다": ["Folder not found", "找不到文件夹", "フォルダが見つかりません", "Không tìm thấy thư mục", "Folder tidak ditemukan"],
    "새 페이지를 만들지 못했습니다": ["Couldn't create the new page", "无法创建新页面", "新しいページを作成できませんでした", "Không tạo được trang mới", "Halaman baru tidak bisa dibuat"],
    "자료 목록을 저장하지 못했습니다": ["Couldn't save the file list", "无法保存资料列表", "資料リストを保存できませんでした", "Không lưu được danh sách tài liệu", "Daftar berkas tidak bisa disimpan"],
    "페이지 내용을 저장하지 못했습니다": ["Couldn't save the page", "无法保存页面内容", "ページの内容を保存できませんでした", "Không lưu được nội dung trang", "Isi halaman tidak bisa disimpan"],
    "볼트에서 폴더를 찾지 못했습니다": ["Folder not found", "找不到文件夹", "フォルダが見つかりません", "Không tìm thấy thư mục", "Folder tidak ditemukan"],
    "볼트에서 찾지 못했습니다": ["Not found", "找不到", "見つかりません", "Không tìm thấy", "Tidak ditemukan"],
    "열지 못했습니다": ["Couldn't open", "无法打开", "開けませんでした", "Không mở được", "Tidak bisa dibuka"],
    "파일을 열지 못했습니다": ["Couldn't open the file", "无法打开文件", "ファイルを開けませんでした", "Không mở được tệp", "Berkas tidak bisa dibuka"],
    "메모를 읽지 못했습니다": ["Couldn't read memos", "无法读取备忘", "メモを読み込めませんでした", "Không đọc được ghi chú", "Memo tidak bisa dibaca"],
    "삭제하지 못했습니다": ["Couldn't delete", "无法删除", "削除できませんでした", "Không xóa được", "Tidak bisa dihapus"],
    "저장하지 못했습니다": ["Couldn't save", "无法保存", "保存できませんでした", "Không lưu được", "Tidak bisa disimpan"],
    "메모 폴더를 만들지 못했습니다": ["Couldn't create the memo folder", "无法创建备忘文件夹", "メモフォルダを作成できませんでした", "Không tạo được thư mục ghi chú", "Folder memo tidak bisa dibuat"],
    "사진을 올리지 못했습니다": ["Couldn't upload the photo", "无法上传照片", "写真をアップロードできませんでした", "Không tải ảnh lên được", "Foto tidak bisa diunggah"],
    "파일을 읽지 못했습니다": ["Couldn't read the file", "无法读取文件", "ファイルを読み込めませんでした", "Không đọc được tệp", "Berkas tidak bisa dibaca"],
    "연결 실패": ["Connection failed", "连接失败", "接続失敗", "Kết nối thất bại", "Gagal terhubung"],
    "오류": ["Error", "错误", "エラー", "Lỗi", "Galat"],
    "스크립트 오류": ["Script error", "脚本错误", "スクリプトエラー", "Lỗi mã", "Galat skrip"],
    "다시 열지 못했습니다": ["Couldn't reopen", "无法重新打开", "再び開けませんでした", "Không mở lại được", "Tidak bisa dibuka lagi"],
    "볼트를 읽지 못했습니다": ["Couldn't read the vault", "无法读取仓库", "保管庫を読み込めませんでした", "Không đọc được vault", "Vault tidak bisa dibaca"],
    "메모 폴더": ["Memo folder", "备忘文件夹", "メモフォルダ", "Thư mục ghi chú", "Folder memo"],
    "초대 링크 확인 실패": ["Invite link check failed", "邀请链接确认失败", "招待リンクの確認に失敗", "Kiểm tra liên kết mời thất bại", "Gagal memeriksa tautan undangan"],
    "백업 실패": ["Backup failed", "备份失败", "バックアップ失敗", "Sao lưu thất bại", "Cadangan gagal"],
    "복사 실패": ["Copy failed", "复制失败", "コピー失敗", "Sao chép thất bại", "Gagal menyalin"],
    "파일 없음": ["No file", "没有文件", "ファイルなし", "Không có tệp", "Tidak ada berkas"],
    "폴더 없음": ["No folder", "没有文件夹", "フォルダなし", "Không có thư mục", "Tidak ada folder"],
    "알 수 없는 쓰기 형식": ["Unknown write type", "未知的写入格式", "不明な書き込み形式", "Kiểu ghi không rõ", "Jenis tulis tidak dikenal"],
    "로그인 서버 오류": ["Sign-in server error", "登录服务器错误", "ログインサーバーエラー", "Lỗi máy chủ đăng nhập", "Galat server login"],
    "깃허브 오류": ["GitHub error", "GitHub 错误", "GitHub エラー", "Lỗi GitHub", "Galat GitHub"],
    "마지막 동기화": ["Last sync", "最后同步", "最終同期", "Đồng bộ lần cuối", "Sinkron terakhir"],
    "저장됨": ["Saved", "已保存", "保存済み", "Đã lưu", "Tersimpan"],
    "다시 읽음": ["Reloaded", "已重新读取", "読み直しました", "Đã đọc lại", "Dimuat ulang"],
    "카테고리 저장됨": ["Categories saved", "分类已保存", "カテゴリーを保存しました", "Đã lưu danh mục", "Kategori tersimpan"],
    "레이아웃 저장됨": ["Layout saved", "布局已保存", "レイアウトを保存しました", "Đã lưu bố cục", "Tata letak tersimpan"],
    "자료 목록 저장": ["File list saved", "资料列表已保存", "資料リストを保存", "Đã lưu danh sách tài liệu", "Daftar berkas tersimpan"],
    "메모 삭제": ["Memo deleted", "备忘已删除", "メモを削除", "Đã xóa ghi chú", "Memo dihapus"],
    "새 페이지 만듦": ["New page created", "已创建新页面", "新しいページを作成", "Đã tạo trang mới", "Halaman baru dibuat"],
    "Siri.md 만듦": ["Siri.md created", "已创建 Siri.md", "Siri.md を作成", "Đã tạo Siri.md", "Siri.md dibuat"],
  };
  /* 화면에 보이는 경로 (0. 메인/메모 같은 폴더 이름) */
  const SEG = {
    "메인": ["Main", "主页", "メイン", "Chính", "Utama"], "메모": 1, "달력": 1, "자료": 1, "설정": 1, "앱 설정": 1,
    "생일 목록": 1, "휴일 목록": 1, "개인 일정": 1, "업무일지 구성품": ["Journal parts", "工作日志组件", "業務日誌の部品", "Thành phần nhật ký", "Komponen jurnal"],
    "업무일지": 1, "식수인원": 1, "0-0-7 반복": ["Settings", "设置", "設定", "Cài đặt", "Pengaturan"],
  };
  function trPath(p, i) {
    if (!/[\/]/.test(p) && !/\.md$/.test(p) && !/^\d+(-\d+)*\. /.test(p)) return null;
    let ok = true;
    const out = p.split("/").map(seg => {
      if (!HANGUL.test(seg)) return seg;
      const m = seg.match(/^((?:\d+(?:-\d+)*\. )?(?:- \d+ )?)(.+?)(\.md)?$/);
      const k = m && m[2], v = k && SEG[k];
      const arr = v === 1 ? D[k] : v;
      if (!arr) { ok = false; return seg; }
      return m[1] + arr[i] + (m[3] || "");
    }).join("/");
    return ok ? out : null;
  }

  /* ---------- 번역 ---------- */
  let LANG = null, IX = -1;
  function sub(str, m, i) { return str.replace(/\$(\d)/g, (_, n) => m[+n] == null ? "" : (tr(m[+n]) ?? trPath(m[+n], i) ?? m[+n])); }
  function trCore(t) {
    const d = D[t]; if (d) return d[IX];
    for (const [re, arr, kind] of P) {
      const m = t.match(re); if (!m) continue;
      if (arr === null && kind === "prefix") return PFX[m[1]][IX] + m[2] + (tr(m[3]) ?? m[3]);
      if (arr === null) return null;
      if (typeof arr === "function") return arr(m, LANG);
      return sub(arr[IX], m, IX);
    }
    return null;
  }
  function tr(s) {
    if (IX < 0 || s == null || !HANGUL.test(s)) return null;
    const lead = s.match(/^\s*/)[0], trail = s.slice(lead.length).match(/\s*$/)[0];
    const t = s.slice(lead.length, s.length - trail.length);
    let r = trCore(t);
    if (r == null) {
      let g = t; for (const [re, f] of G) g = g.replace(re, (...a) => f(LANG, ...a.slice(1, f.length)));
      if (g !== t) r = HANGUL.test(g) ? (trCore(g) ?? g) : g;
    }
    if (r == null) r = trPath(t, IX);
    if (r == null && t.includes(" · ")) { // 「사용 중 · 초대 가능」처럼 사전 문구를 · 로 이은 것
      const parts = t.split(" · ").map(x => HANGUL.test(x) ? trCore(x) : x);
      if (parts.every(x => x != null)) r = parts.join(" · ");
    }
    return r == null ? null : lead + r + trail;
  }

  /* ---------- 화면에 적용 ---------- */
  const SKIP = ".body, .utext, textarea, [contenteditable], #pgBody .md, .tev, .memoitem, .dtext, pre.out, script, style";
  const KEEP = ".empty, .warnbox, .note, .acts, button, .addrow";
  const ATTRS = ["title", "placeholder", "aria-label"];
  const seen = new WeakMap(); // 노드 → {원문, 번역} (언어를 바꿀 때 원문에서 다시 번역)
  function skipNode(el) { const s = el && el.closest(SKIP); return !!s && !(el.closest(KEEP) && s.contains(el.closest(KEEP))); }
  function source(rec, key, cur) { const r = rec && rec[key]; return r && cur === r.out ? r.ko : cur; }
  function doText(n) {
    const rec = seen.get(n); if (IX < 0 && !rec) return;
    const cur = n.nodeValue, v = source(rec, "t", cur);
    if (!v || !HANGUL.test(v)) return;
    const p = n.parentElement; if (!p || skipNode(p)) return;
    const r = IX < 0 ? v : (tr(v) ?? v);
    if (r !== v) seen.set(n, { t: { ko: v, out: r } });
    if (r !== cur) n.nodeValue = r;
  }
  function doAttrs(el) {
    if (!el.getAttribute) return;
    let rec = seen.get(el); if (IX < 0 && !rec) return;
    for (const a of ATTRS) {
      const cur = el.getAttribute(a), v = source(rec, a, cur); if (!v || !HANGUL.test(v)) continue;
      const r = IX < 0 ? v : (tr(v) ?? v);
      if (r !== v) { if (!rec) seen.set(el, rec = {}); rec[a] = { ko: v, out: r }; }
      if (r !== cur) el.setAttribute(a, r);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (root.matches("script,style")) return; doAttrs(root); }
    const w = (root.ownerDocument || root).createTreeWalker(root, 5);
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }
  function start(doc, win, getLang) {
    const set = () => { const l = (getLang && getLang()) || "ko"; LANG = LANGS.includes(l) ? l : null; IX = LANG ? LANGS.indexOf(LANG) : -1; return LANG; };
    set();
    let title0 = null;
    const run = () => { walk(doc.body || doc.documentElement); if (title0 == null) title0 = doc.title; if (title0) doc.title = IX < 0 ? title0 : (tr(title0) ?? title0); };
    const mo = new win.MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === "childList") m.addedNodes.forEach(walk);
        else if (m.type === "characterData") doText(m.target);
        else if (m.type === "attributes") doAttrs(m.target);
      }
    });
    mo.observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    run();
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", run);
    for (const f of ["alert", "confirm", "prompt"]) {
      const orig = win[f].bind(win);
      win[f] = (msg, ...rest) => orig(IX >= 0 && typeof msg === "string" ? (tr(msg) ?? msg) : msg, ...rest);
    }
    return { refresh() { set(); run(); } };
  }
  const api = { start, tr: s => tr(s) ?? s, setLang(l) { LANG = LANGS.includes(l) ? l : null; IX = LANG ? LANGS.indexOf(LANG) : -1; }, _D: D, _P: P, _PFX: PFX, LANGS };
  if (typeof module !== "undefined") module.exports = api; else self.WLI18N = api;
})();
