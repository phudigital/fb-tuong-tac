# Xây Kênh Facebook (fb-tuong-tac)

App macOS giúp Fanpage tương tác như người thật: lướt bảng tin của Trang, các **nhóm** Trang đã tham gia, và **ghé trang
những người đã bình luận** bài của Trang → AI chấm bài nào đáng tương tác → thả cảm xúc (Thích / Yêu thích / Thương thương…)
và bình luận **dưới tên Trang**, tự chạy theo lịch, trong giới hạn giờ và số lượng. Có **máy chủ MCP** để Claude, Codex,
Antigravity… xem tình hình và thao tác thay bạn (mặc định chỉ chạy thử). Có cửa sổ quản lý (tổng quan, nhật ký trực tiếp, hoạt động, cấu hình) và tự cập nhật từ GitHub Releases.

![icon](macos/AppIcon.png)

## Cài (người dùng)

1. Cần: macOS 13 trở lên, **Google Chrome**, **Node.js 20+** (vd. `brew install node` hoặc nvm).
2. Tải `Xay-Kenh-Facebook-<phiên bản>.zip` ở mục [Releases](https://github.com/phudigital/fb-tuong-tac/releases/latest),
   giải nén, kéo **Xây Kênh Facebook.app** vào thư mục Applications (hoặc `~/Applications`).
3. Lần đầu mở: chuột phải vào app → **Mở** (app ký ad-hoc, chưa công chứng với Apple).
4. Trong app, mục **Cấu hình**: nhập khoá AI (DeepSeek / OpenAI / Anthropic), sửa / thêm Trang (tên phải đúng tên hiển thị
   trên Facebook), lịch chạy, hạn mức → **Lưu**.
5. Mục **Tổng quan** → nút **⋯** của từng Trang → **Đăng nhập lại…**: một cửa sổ Chrome riêng mở ra, bạn tự đăng nhập
   Facebook, chuyển sang danh nghĩa Trang, rồi thoát cửa sổ đó (⌘Q).
   Nếu bạn đã đăng nhập Facebook trong **Firefox** trên cùng máy, bấm **Lấy đăng nhập từ Firefox…** cho nhanh
   (xem [Lấy đăng nhập từ Firefox](#lấy-đăng-nhập-từ-firefox)).

App tự cài 2 dịch vụ nền (launchd): `vn.pdl.xay-kenh-facebook` chạy lịch, và mở biểu tượng thanh menu khi đăng nhập máy.

## Dùng

- **Thanh menu** (👍, ⟳ khi đang chạy, ⚠ khi cần xử lý): số cảm xúc / bình luận hôm nay, lượt kế tiếp, Chạy ngay,
  Chạy thử, Tạm dừng, Bật/Tắt khỏi lịch, Lấy đăng nhập từ Firefox, Đăng nhập lại, bình luận gần đây.
- **Cửa sổ** (bấm "Mở Xây Kênh Facebook…"):
  - *Tổng quan*: tình trạng từng Trang, hạn mức hôm nay, việc cần xử lý; dòng **Đăng nhập: x/y Trang tốt** với nút
    **Kiểm đăng nhập** (xem mục dưới).
  - *Tăng trưởng*: số người theo dõi từng Trang và cả nhóm trong 7 ngày / 1 / 3 / 6 tháng (xem [Tăng trưởng](#tăng-trưởng)).
  - *Nhật ký*: xem trực tiếp (dòng mới nhất ở trên), lọc theo loại (bình luận / cảm xúc / lỗi / chạy thử) và theo Trang,
    tìm chữ; nút ⋯ → **Dọn rác ngay…**.
  - *Hoạt động*: bảng mọi cảm xúc, bình luận, lỗi; bấm đúp để mở bài.
  - *Cấu hình*: sửa mọi tuỳ chọn, thử khoá AI.
  - *Cập nhật*: kiểm và cài bản mới từ GitHub (tự kiểm khi mở app và mỗi 6 giờ).

Dữ liệu (cấu hình có khoá AI, hồ sơ đăng nhập Chrome, sổ ghi, nhật ký) nằm ở
`~/Library/Application Support/Xay Kenh Facebook/` — cập nhật hay gỡ app đều không đụng tới.

## Trạng thái đăng nhập

Mỗi thẻ Trang có một dòng đăng nhập:

- **Đăng nhập tốt** (xanh, kèm giờ): đã xác nhận trong 48 giờ qua — lượt chạy thật có tương tác, lấy từ Firefox thành
  công, hoặc bấm **Kiểm**.
- **Hết phiên / Facebook đòi xác minh / Không ở danh nghĩa Trang** (cam, kèm chi tiết): lần gần nhất hỏng vì lý do đó; có
  nút **Lấy từ Firefox…** và **Đăng nhập lại…** ngay trên thẻ.
- **Chưa đăng nhập** (đỏ): hồ sơ Chrome chưa có cookie. **Chưa kiểm đăng nhập** (xám): chưa có xác nhận nào trong 48 giờ.

**Kiểm đăng nhập** mở Chrome ẩn từng Trang, vào `facebook.com/me` xem có bị đẩy ra trang đăng nhập / checkpoint và có ra
đúng link Trang không — chỉ đọc, không tương tác; Trang đang chạy lượt thì bỏ qua. Dòng lệnh:
`node src/dieu-khien.mjs kiem-dang-nhap [ma]`. Kết quả lưu ở `dang-nhap.json` trong thư mục dữ liệu.

## Tăng trưởng

Mục **Tăng trưởng** trong cửa sổ (hoặc ở thanh menu) cho xem kênh lớn lên thế nào: tổng người theo dõi, tăng ròng và % so với đầu kỳ,
kỳ liền trước, trung bình mỗi ngày, số theo dõi mới / bỏ; đường tổng, cột tăng giảm mỗi ngày (3 và 6 tháng thì mỗi tuần); bảng so các
Trang — bấm một dòng để xem riêng Trang đó. Mặc định 7 ngày.

- Số lấy từ Facebook Insights qua Worker mxh (`mxhApi` trong cấu hình, chỉ đọc). Trang khớp với tài khoản trên Worker theo `maApi`,
  rồi `ma`, rồi tên trùng khít. Không có `mxhApi` thì mục này để trống, phần còn lại của app chạy như thường.
- Lần đầu lấy lùi đủ 6 tháng; sau đó dịch vụ nền cập nhật 6 giờ một lần (lỗi thì 1 giờ sau thử lại), mở mục mà số cũ quá 1 giờ
  hoặc bấm ⟳ thì lấy ngay. Lỗi mạng không làm mất số đã có.
- Lưu ở `tang-truong.json`: mỗi Trang mỗi ngày một dòng `[tổng, mới, bỏ]`, tự cắt sau 184 ngày — 6 Trang khoảng 30 KB.
- Ngày tính theo Facebook (giờ Thái Bình Dương), chốt khoảng 14–15 giờ hôm sau giờ Việt Nam; số ngày cuối còn thay đổi.

## Dọn rác

Dịch vụ nền tự dọn mỗi ngày một lần (hoặc **Nhật ký → ⋯ → Dọn rác ngay…**, dòng lệnh `node src/dieu-khien.mjs don-rac`):

| Gì | Giữ |
|---|---|
| `chay.log` (nhật ký) | 30 ngày |
| `so-ghi.jsonl` (sổ hành động) | 60 ngày |
| `thu/`, `viec/`, tệp theo ngày trong `nhip/` | 14 ngày |
| `loi/` (dấu vết lỗi: ảnh + thông tin trang) | 7 ngày |
| `*-out.log`, `*-err.log` (log dịch vụ) | 1 MB cuối |
| `*.tmp`, `*.tam` (tệp ghi dở của lần ghi bị ngắt) | 1 giờ |
| Cache web của Chrome (`Cache`, `Code Cache`) | 600 MB cho mọi Trang cộng lại, tệp cũ nhất bỏ trước; tệp 3 ngày không dùng thì xoá |
| Cache của Trang đã gỡ khỏi cấu hình | xoá |
| Mục `xkfb-*` trong thư mục tạm hệ thống (`$TMPDIR`) | 24 giờ |

**Cache Chrome nằm ở đâu:** hồ sơ đăng nhập ở `~/Library/Application Support/Xay Kenh Facebook/ho-so/<mã>/`, nhưng Chrome
để cache web ở `~/Library/Caches/Xay Kenh Facebook/ho-so/<mã>/`. Ngân sách 600 MB chia đều cho các Trang trong cấu hình,
mỗi Trang 50–150 MB (6 Trang → 100 MB mỗi Trang; từ 13 Trang trở lên tổng mới vượt 600 MB). Chrome áp
`--disk-cache-size` riêng cho từng kho (`Cache` và `Code Cache`) nên bot đưa một nửa phần của Trang, Chrome tự bỏ phần cũ.
Phần còn lại **cố ý giữ** để lượt sau tải trang nhanh và nhẹ mạng.

**Ổ sắp đầy:** dịch vụ nền đo ổ trống mỗi vòng. Dưới 10 GB → ngân sách còn 300 MB và tỉa ngay; dưới 5 GB → xoá sạch
cache web của mọi Trang (mỗi mức tối đa mỗi giờ một lần); dọn xong vẫn dưới 2 GB → báo Zalo.

**Chrome mồ côi:** lượt chạy chết đột ngột có thể bỏ lại Chrome vẫn ăn RAM và giữ khoá hồ sơ. Mỗi 10 phút dịch vụ nền tìm
Chrome đang mở đúng hồ sơ của bot mà tiến trình cha đã chết và Trang không có lượt nào đang chạy, dừng theo đúng PID
(SIGTERM, 5 giây sau còn sống thì SIGKILL). Chrome của bạn và của công cụ khác không bao giờ bị đụng tới.

Không đụng cấu hình, đăng nhập (mọi thứ trong `ho-so/` ngoài thư mục cache), tạm dừng, lịch đã chạy, trạng thái đăng
nhập, khoá đang chạy; Trang đang mở Chrome thì để yên tới lần sau. Hồ sơ đăng nhập của Trang đã gỡ khỏi cấu hình chỉ
được **báo** (kèm dung lượng), không tự xoá.
Mỗi lần dọn ghi một dòng `[don-rac]` vào nhật ký (dung lượng trước → sau, gồm cả cache Chrome và thư mục tạm).

## Lấy đăng nhập từ Firefox

Dùng Firefox làm trình duyệt chính và đã đăng nhập Facebook ở đó? Bot lấy luôn phiên đó, không cần gõ mật khẩu:

- **Nhiều Trang một lượt:** Tổng quan → **Lấy đăng nhập…** (hoặc thanh menu → **Lấy đăng nhập nhiều Trang từ Firefox…**).
  Bảng chọn sẵn các Trang hỏng hoặc chưa đăng nhập; đổi được từng Trang, hoặc chọn tất cả. Chạy lần lượt từng Trang, hiện tiến độ
  và lý do lỗi của từng Trang. Trang đang có lượt chạy thì làm sau cùng (chờ tối đa 15 phút), không giữ chân Trang khác.
  Bấm **Dừng** thì làm cho xong Trang đang lấy rồi mới dừng, để không mất phiên giữa lúc thay cookie.
  Lấy được mà Trang vẫn đang tạm dừng thì bảng ghi rõ; bot không tự bỏ tạm dừng.
- **Một Trang:** thanh menu → <Trang> → **Lấy đăng nhập từ Firefox…** (hoặc nút **⋯** ở Tổng quan).
- Dòng lệnh: `npm run lay-tu-firefox -- fb-sooi fb-trang-4` / `-- --can-lay` (Trang hỏng hoặc chưa đăng nhập) / `-- --tat-ca`.
- Bot đọc cookie `facebook.com` trong `cookies.sqlite` của hồ sơ Firefox mặc định (chép ra thư mục tạm quyền 700,
  đọc xong xoá ngay; Firefox đang mở vẫn được), nạp vào hồ sơ Chrome của Trang, đặt danh nghĩa Trang rồi mở
  `facebook.com/me` để kiểm: phải ra đúng link Trang. Kiểm không đạt thì trả lại phiên cũ.
- Mã Trang lấy từ phiên cũ của hồ sơ, hoặc đọc trên trang (cần `url` của Trang trong cấu hình); lấy được thì lưu vào
  `idTrang` của Trang.
- **Tự lấy lại khi hết phiên:** lượt chạy bị Facebook đẩy ra trang đăng nhập → bot tự lấy lại từ Firefox (mỗi Trang tối đa
  6 giờ một lần) và báo Zalo; lượt sau chạy tiếp. Firefox cũng đã đăng xuất → tạm dừng Trang 24 giờ và báo Zalo để bạn
  đăng nhập lại. **Checkpoint / CAPTCHA / bị chặn thì không tự làm gì**, vẫn tạm dừng và báo như cũ.
- Tuỳ chọn trong `config.json` (không bắt buộc):
  `"firefox": { "ngan": "<tên ngăn Multi-Account Containers>", "hoSo": "<đường dẫn hồ sơ Firefox>", "tuLay": false }`
  — `ngan` để trống là ngăn thường; `tuLay: false` tắt tự lấy lại.

## Nguồn tương tác

Mỗi Trang có danh sách **nguồn** (Cấu hình → Trang → Nguồn), mỗi nguồn có lịch, hạn mức mỗi lượt / mỗi ngày riêng:

| Loại | Làm gì |
|---|---|
| `bang-tin` | Lướt bảng tin của Trang, thả cảm xúc + bình luận bài đáng tương tác (như bản 0.2). |
| `nhom` | Vào một nhóm (Trang phải là thành viên). `cheDo`: `tuong-tac` (bình luận ngay trong nhóm), `ghe` (ghé trang những người bình luận trong nhóm), `ca-hai`. Chỉnh sâu: `sapXep`, `diemToiThieu`, `diemBinhLuan`, `chuDeUuTien`, `giongVan` riêng, `tuNe`, `baiToiDaNgay`, `gheTuBai`. Bình luận trong nhóm: `chiBinhLuan: true` (chỉ bình luận, không thả cảm xúc; số bài theo hạn bình luận), `kichBan` (danh sách câu mẫu — AI chọn mẫu hợp bài rồi viết lại theo chi tiết bài, không chép nguyên văn), `quyTac` (quy định riêng, chữ ≤ 1500 ký tự; không bỏ được các quy tắc an toàn: không link, số điện thoại, hashtag, quảng bá Trang). `tuongTacCheo: true` (nhóm giao lưu: chỉ chọn bài đang kêu gọi tương tác / theo dõi chéo, câu bình luận được mời giao lưu, tương tác lại với Trang; không nói đã theo dõi khi chưa làm; vẫn cấm link, số điện thoại, hashtag, mời nhắn tin). |
| `nhom-feed` | Lướt `facebook.com/groups/feed` — bài mới từ mọi nhóm Trang đã tham gia. Chấm và bình luận như nguồn `nhom` (`diemToiThieu`, `diemBinhLuan`, `chuDeUuTien`, `giongVan`, `tuNe`, `baiToiDaNgay`, `chiBinhLuan`, `kichBan`, `quyTac`), tối đa `moiNhomLuot` bài mỗi nhóm một lượt (mặc định 2). Bài kêu gọi tương tác chéo cũng được bình luận. Từng bài kiểm ô soạn ghi "dưới tên <Trang>"; không ghi (Trang chưa vào nhóm đó) thì bỏ bài, không tạm dừng. |
| `bai-minh` | Quét ~10 bài gần nhất của Trang, ghé trang người đã bình luận (thả cảm xúc + bình luận bài mới nhất của họ). |

- **Sổ chờ ghé (nguồn `bai-minh`, không sót người bình luận):** điền `mxhApi` trong `config.json`
  (`{"url": "https://<địa chỉ Worker>", "khoaFile": "~/.config/<thư mục>/admin.key"}`) thì mỗi lượt lấy bình luận các bài gần
  nhất qua Graph API của Worker (mã tài khoản trên Worker = `maApi` của Trang, mặc định = `ma`), ghi từng bình luận vào
  `DATA/cho-ghe/<ma>.json`. API không trả tên người, nên bộ máy mở link bình luận để đọc tên + trang cá nhân (tối đa
  `timMoiLuot` dòng mỗi lượt, mặc định 12), rồi ghé như thường. Dòng chỉ thành `xong` khi người đó đã được ghé (sổ của bộ máy
  hoặc sổ ghé chung); lượt lỡ thì lượt sau ghé bù. Tìm / ghé hỏng 3 lần, bình luận của chính Trang, có từ né hay chờ quá
  2 × `chiNguoiTrongNgay` ngày → `bo` (kèm ghi chú). API lỗi → đọc bảng tin của Trang như cũ. Tắt riêng một nguồn: `quaApi: false`.

- **Theo dõi lại (nguồn `bai-minh` và `nhom` có ghé người):** ghé ai mà người đó đang theo dõi Trang thì Trang theo dõi lại.
  Nhận biết bằng nút "Theo dõi lại" trên trang cá nhân của họ, hoặc bằng danh sách người theo dõi Trang (nguồn `bai-minh` đọc
  mỗi ngày một lần, lưu ở `DATA/theo-doi/<ma>.json`). Người chưa theo dõi Trang thì không bấm. Ai đã được ghé từ trước, từ bất
  kỳ nguồn nào, mà nay theo dõi Trang thì mỗi lượt `bai-minh` theo dõi bù `theoDoiBu` người (mặc định 3). Không thấy nút thì
  chụp dấu vết vào `DATA/loi/` và thử lại sau 14 ngày. Tắt: `theoDoiLai: false`.
- **Ba tầng hạn mức:** mỗi lượt của nguồn → mỗi ngày của nguồn → **trần ngày của Trang** (`tranNgay`, tính chung mọi nguồn,
  kể cả MCP).
- **Không ghé lại** một người trong `khongGheLaiTrongNgay` ngày (mặc định 14); cùng một người ở hai bài / hai nguồn chỉ ghé một lần.
- **Sổ ghé chung:** điền `soGheNgoai` (Cấu hình → Chung) là lệnh của một công cụ khác in ra những người nó đã ghé, để hai bên
  không ghé trùng. Lệnh lỗi / treo thì lượt đó không ghé ai.
- Trong nhóm, nếu ô bình luận không ghi "dưới tên <Trang>" (Trang chưa vào nhóm) → bỏ nguồn đó, nhật ký ghi
  `TRANG_CHUA_VAO_NHOM`, không gõ chữ nào.
- Cấu hình cũ (không có `nguon`) chạy y như 0.2.

## Mood

**Mood** là một bộ con số hạn mức đặt sẵn tên (trần ngày của Trang, số bình luận / cảm xúc / ghé mỗi lượt và mỗi ngày của từng
nguồn, điểm chọn bài). Gắn mood cho Trang là Trang chạy theo bộ số đó; sửa mood một lần thì mọi Trang đang dùng mood ấy đổi theo.

| Mood | Dùng khi | Trần ngày: bình luận / cảm xúc / ghé |
|---|---|---|
| `khoi-dong` Khởi động | Trang mới, hoặc vừa bị cảnh báo | 8 / 20 / 5 |
| `deu-dan` Đều đặn | Thường ngày | 20 / 40 / 10 |
| `tang-toc` Tăng tốc | Đẩy theo dõi | 40 / 60 / 15 |
| `nghi` Nghỉ | Giữ Trang "còn sống", không bình luận, không ghé | 0 / 10 / 0 |

- **Gắn kèm, vẫn chỉnh riêng được:** sửa tay một ô của Trang (vd. một hạn mức của một nguồn) thì ô đó được đánh dấu
  "chỉnh riêng" và giữ số của bạn; các ô còn lại theo mood.
- **Bỏ mood thì giữ nguyên số đang chạy:** Trang không nhảy về số cũ trước khi có mood. Mood bị xoá hoặc gõ sai mã thì Trang
  cũng chạy tiếp bằng số đang thấy.
- Đổi mood giữa ngày: hạn mới có hiệu lực từ lượt kế tiếp; số đã làm hôm nay giữ nguyên.
- Trong app: sửa mood ở **Cấu hình → Mood**; mỗi Trang có mục mood ở đầu biểu mẫu; đổi nhanh ở thanh menu
  (**Mood** dưới từng Trang, **Mood cho mọi Trang**) và ở **Tổng quan**.
- Dòng lệnh (`khong` = không dùng mood, `--xem` = chỉ xem thay đổi, không ghi):

```bash
node src/dieu-khien.mjs mood                              # liệt kê mood và mood hiện tại của từng Trang
node src/dieu-khien.mjs mood <mã Trang> <mã mood | khong> [--xem]
node src/dieu-khien.mjs mood --tat-ca <mã mood | khong> [--xem]
```

- Trong `config.json`, mood là khoá bình thường: `"mood": "deu-dan"` trong Trang, danh sách mood tự thêm / sửa ở khoá `mood`
  cấp trên cùng, và `chinhRieng` (cũng trong Trang) liệt kê các ô chỉnh riêng. Bốn mood có sẵn nằm ở `src/mood-san.json`.

## MCP — cho Claude, Codex, Antigravity

`src/mcp.mjs` là máy chủ MCP (stdio). Trong app: **Cấu hình → Chung → MCP** có nút chép sẵn lệnh / đoạn cấu hình đúng đường dẫn
máy bạn. Viết tay thì như sau (thay `<node>` bằng đường dẫn Node 20+, `<app>` bằng `/Applications/Xây Kênh Facebook.app/Contents/Resources/engine` (hoặc `~/Applications/…`)):

```bash
# Claude Code
claude mcp add xay-kenh-facebook -e XKFB_DATA="$HOME/Library/Application Support/Xay Kenh Facebook" -- <node> "<app>/src/mcp.mjs"
```

```json
// Claude Desktop (claude_desktop_config.json) / Antigravity (mcp_config.json)
{ "mcpServers": { "xay-kenh-facebook": {
  "command": "<node>", "args": ["<app>/src/mcp.mjs"],
  "env": { "XKFB_DATA": "/Users/<bạn>/Library/Application Support/Xay Kenh Facebook" } } } }
```

```toml
# Codex (~/.codex/config.toml)
[mcp_servers.xay-kenh-facebook]
command = "<node>"
args = ["<app>/src/mcp.mjs"]
env = { XKFB_DATA = "/Users/<bạn>/Library/Application Support/Xay Kenh Facebook" }
```

Công cụ:

| Công cụ | Việc |
|---|---|
| `trang_thai`, `nhat_ky`, `hoat_dong`, `cau_hinh`, `ket_qua_viec` | Chỉ đọc: tình trạng, hạn mức còn lại, nhật ký (lọc loại / Trang / chữ), sổ hoạt động, cấu hình (khoá AI bị che). |
| `xem_trang_web` | Mở một trang / nhóm / bài Facebook bằng hồ sơ của Trang, trả bài đọc được + chữ trên trang (tuỳ chọn ảnh chụp). |
| `chay_luot` | Chạy một lượt của một nguồn ở nền, trả `ma_viec` để hỏi `ket_qua_viec`. |
| `tha_cam_xuc`, `binh_luan`, `ghe_nguoi` | Thao tác trên một bài / một người cụ thể. |
| `tam_dung` | Tạm dừng một Trang (không rút ngắn tạm dừng đang có; chỉ gỡ được trong app). |

**Rào an toàn của MCP:** mọi thao tác mặc định **chạy thử** (gõ thử rồi xoá, không đăng). Làm thật cần đủ: bật
"Cho phép MCP làm thật" trong app **và** gửi `xac_nhan: true`, trong giờ hoạt động, Trang không tạm dừng, còn hạn mức MCP
(`mcp.moiNgay`, mặc định 5 bình luận / 15 cảm xúc / 3 lần ghé mỗi Trang mỗi ngày) và còn trần ngày của Trang. Bình luận
vẫn qua bộ lọc câu và kiểm "dưới tên Trang"; không thả / bình luận lại bài Trang đã làm. Nhật ký ghi `[mã][mcp]`.

## An toàn

- Trước khi gõ, kiểm ô bình luận ghi đúng "… dưới tên <Tên Trang>"; sai danh tính → dừng Trang đó 12 giờ.
- Gõ xong kiểm lại chữ trong ô; khác → xoá, không đăng.
- Câu AI viết bị loại nếu có link, số điện thoại, email, hashtag, "inbox/zalo", hoặc dài quá 200 ký tự.
- Facebook báo chặn / checkpoint → tạm dừng Trang 24 giờ. Không bao giờ vượt CAPTCHA.
- Bảng tin không tìm lại được bài đang xử lý → lưu dấu vết (ảnh + vị trí cuộn) vào `loi/`; bài đầu tiên đã mất thì dừng lượt sớm.
- Bị đăng xuất → thử lấy lại đăng nhập từ Firefox (tối đa 6 giờ một lần); không được thì tạm dừng 24 giờ và báo Zalo.
- Bỏ quảng cáo, bài đã thả cảm xúc, bài đã xử lý; nghỉ 40–110 giây sau mỗi bình luận; có trần mỗi lượt và mỗi ngày.
- Mỗi hồ sơ Chrome chỉ chạy một việc một lúc (khoá `dang-chay-<mã>.json`).
- Các Trang chung một tài khoản Facebook chỉ một Trang hoạt động mỗi lúc (khoá `khoa-tai-khoan-<tk>.json`); Trang khác chờ tới lượt. Tài khoản lấy từ trường `taiKhoan` của Trang, mặc định `chung` (mọi Trang cùng một tài khoản). Đăng nhập chỉ xét khoá của chính Trang.

Tự động hoá tài khoản có thể trái điều khoản của Facebook. Hãy để hạn mức thấp và tự chịu trách nhiệm khi dùng.

## Phát triển

```bash
npm install
npm test
XKFB_DATA=./data node src/chay-mot-luot.mjs --thu fb-sooi   # chạy thử: lướt + AI chấm, không đăng gì
XKFB_DATA=./data node src/chay-mot-luot.mjs --thu --nguon bai-minh fb-sooi   # chạy thử một nguồn
XKFB_DATA=./data node src/mcp.mjs   # máy chủ MCP (stdio; đừng dùng `npm run mcp` vì npm in thêm dòng vào stdout)
XKFB_DATA=./data node src/chay-nhip.mjs --thu --mot-luot          # bộ chạy nhịp: chạy thử một lượt
XKFB_DATA=./data node src/chay-nhip.mjs --den 22:00 --moi-gio 5-10 --moi-dot 20 --nghi-dau 30 --nghi-tang 15
# bộ bình luận tương tác chéo: mỗi Trang 3–5 bình luận/giờ, tối đa 2 câu mỗi lượt, xoay vòng Trang × nhóm
XKFB_DATA=./data node src/chay-binh-luan.mjs --trang fb-a,fb-b --nhom https://www.facebook.com/groups/<id> --nhom … --moi-gio 3-5 --den 22:00
#   ghé 5–10 người/giờ đến 22:00; cứ 20 người nghỉ 30 phút, mỗi lần nghỉ sau dài hơn 15 phút (thêm --nhom <url> để ghé người trong nhóm)
node src/dieu-khien.mjs trang-thai | tam-dung <ma> 24 | bo-tam-dung <ma> | bat <ma> | tat <ma> | thu-ai | kiem-dang-nhap [ma] | don-rac | tang-truong [--cap-nhat]
node src/dieu-khien.mjs mood | mood <ma> <mood|khong> [--xem] | mood --tat-ca <mood|khong> [--xem]
bash macos/dong-goi.sh        # đóng gói → dist/Xay-Kenh-Facebook-<phiên bản>.zip
bash macos/cai-dat.sh         # đóng gói + cài vào ~/Applications (chờ lượt đang chạy xong)
bash macos/go-cai-dat.sh      # gỡ app + dịch vụ (dữ liệu giữ nguyên)
```

Không đặt `XKFB_DATA` thì dùng `./data` trong thư mục dự án.

- `src/` — bộ máy Node (Playwright + Chrome hệ thống): `lich.mjs` (lịch), `chay-mot-luot.mjs` (`--nguon <id>`),
  `dang-nhap.mjs`, `lay-tu-firefox.mjs` (lấy đăng nhập từ Firefox, `lib/firefox.mjs`), `dieu-khien.mjs` (lệnh cho app), `mcp.mjs` (máy chủ MCP), `nguon/` (bảng tin, nhóm, bài của Trang),
  `lib/` (đọc bảng tin, AI chấm bài, ghé người, sổ ghi + hạn mức, phiên Chrome, khoá chạy).
- `macos/` — app SwiftUI/AppKit: `main.swift` (thanh menu), `CuaSo.swift` (cửa sổ), `CauHinh.swift`, `Kho.swift`,
  `ManTangTruong.swift` (biểu đồ người theo dõi), `CapNhat.swift` (cập nhật từ GitHub), `MoiTruong.swift` (tìm Node, launchd), `cong-cu/ve-icon.swift` (vẽ icon).

### Phát hành bản mới

1. Tăng `version` trong `package.json`.
2. `bash macos/dong-goi.sh`
3. `gh release create v<phiên bản> dist/Xay-Kenh-Facebook-<phiên bản>.zip --notes "…"`

App đang chạy sẽ thấy bản mới (so `tag_name` với phiên bản app), tải zip, kiểm mã gói + phiên bản, thay app và khởi động lại.
