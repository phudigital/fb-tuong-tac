# Module "Kêu gọi tương tác chéo" — thiết kế ngắn

## Ý định
Mỗi Trang để lại lời kêu gọi theo dõi chéo trong các nhóm xây kênh, để người đọc bấm Theo dõi Trang và ghé Trang.
Người ghé sẽ bình luận bài của Trang. Nguồn "Người bình luận bài của Trang" rồi ghé lại họ và theo dõi lại họ
(việc này đã có sẵn). Mục tiêu là tạo một cộng đồng kết nối qua lại.

## Quyết định của người dùng
- Gom các nhóm cùng chủ đề vào **một** module. Danh sách nhóm sửa được, thêm link nhóm bất cứ lúc nào.
- Module **dùng chung cho mọi Trang**.
- Nội dung lấy từ **kho câu soạn sẵn**, hoặc **AI viết thêm** cùng tinh thần. Kho ban đầu gồm 21 câu dán trong chat
  và 120 câu trong tệp "Chân thành 01.txt".
- Số câu mỗi ngày theo cài đặt, **không quá 65% trần bình luận/ngày** của từng Trang.

## Cách chọn
1. **Khối cấu hình chung (chọn):** khối `keuGoiCheo` ở gốc config.json. Lúc đọc cấu hình, mỗi Trang nhận thêm một
   nguồn ảo `keu-goi-cheo`. Lịch theo nhịp, hạn mức, tình trạng, "Chạy ngay" và MCP đều tự thấy nguồn này,
   không phải chép vào từng Trang.
2. **Chép một nguồn `nhom` vào mỗi Trang:** phải sửa 3 chỗ mỗi khi thêm nhóm. Trái ý "áp dụng chung". Loại.
3. **Bộ chạy riêng `chay-binh-luan`:** phải chạy tay, nằm ngoài lịch tự động và ngoài nhịp ngày. Loại.

## Cấu hình
```json
"keuGoiCheo": {
  "bat": true,
  "nhom": ["https://www.facebook.com/groups/…"],
  "kho": ["câu…"],
  "noiDung": "tron",
  "tiLeAI": 30,
  "moiNgay": 15,
  "moiLuot": 2,
  "moiNhomNgay": 5,
  "khongLapNgay": 2,
  "boTrang": []
}
```
- `noiDung` có 3 giá trị:
  - `kho`: chỉ dùng câu trong kho;
  - `ai`: chỉ dùng câu AI viết;
  - `tron`: mỗi câu có `tiLeAI`% khả năng là câu AI viết. Kho hết câu chưa dùng thì cũng chuyển sang câu AI.
- Hạn mỗi ngày của từng Trang = min(`moiNgay`, ⌊0,65 × trần bình luận/ngày⌋).
- `boTrang` là các mã Trang không áp dụng module. Để trống thì mọi Trang đang bật đều áp dụng.

## Một lượt (một Trang)
1. **Chọn nhóm:**
   - bỏ nhóm Trang đã đủ `moiNhomNgay` câu hôm nay;
   - bỏ nhóm đang trong 3 ngày chờ vì "Trang chưa vào nhóm";
   - nhóm ít câu nhất hôm nay đi trước, nhóm hòa nhau thì chọn ngẫu nhiên;
   - thử tối đa 2 nhóm mỗi lượt.
2. **Mở nhóm và kiểm Trang đã vào nhóm:**
   - mở nhóm, xếp bài mới trước, đọc bài;
   - kiểm như nguồn nhóm: không còn nút "Tham gia nhóm", và ô bình luận ghi tên Trang;
   - chưa vào nhóm thì ghi lỗi `TRANG_CHUA_VAO_NHOM` (app hiện cảnh báo), chờ 3 ngày, rồi thử nhóm kế.
3. **Lọc bài:**
   - bỏ quảng cáo và bài cũ hơn 3 ngày;
   - bỏ bài Trang đã xử lý;
   - bỏ bài **bất kỳ Trang nào** của mình đã bình luận kêu gọi trong 3 ngày (để ba Trang không cùng vào một bài).
4. **Gọi AI một lần**, cho hai việc:
   - chọn bài đang kêu gọi giao lưu / theo dõi chéo (loại bán hàng, vay tiền, cá cược, đòi bấm link / nhắn tin…);
   - khi cần câu AI, viết thêm câu mới theo tinh thần câu mẫu.
5. **Gán câu cho từng bài:**
   - câu từ kho phải chưa được Trang nào dùng trong `khongLapNgay` ngày;
   - không lặp câu trong cùng một lượt;
   - mọi câu đều qua bộ kiểm cứng (không link, số điện thoại, hashtag, mời nhắn tin, xuống dòng).
6. **Bình luận dưới tên Trang:** tối đa `moiLuot` câu mỗi lượt, cách nhau 40–110 giây. Sổ ghi `binh_luan` với
   nguồn `keu-goi-cheo`, nhóm và cách có câu (kho / AI).
7. **Chạy thử:** gõ thử câu rồi xoá, không ghi sổ.

## Gom nhóm cũ
- Nguồn nhóm 1420769799809927 ở 3 Trang chuyển sang chế độ "chỉ ghé", để thôi bình luận ở đó và không đếm đôi.
- Nhóm "TẬP XÂY KÊNH" của Giỏi Việc Bếp không có trong danh sách người dùng gửi, nên giữ nguyên.

## Giao diện app
- **Màn Cấu hình**, mục "Chung" có thêm dòng **"Kêu gọi tương tác chéo"**. Màn này có:
  - công tắc bật/tắt;
  - danh sách link nhóm (mỗi dòng một link);
  - kho câu (mỗi dòng một câu);
  - cách lấy câu và tỉ lệ AI;
  - số câu/ngày, số câu mỗi lượt, số câu mỗi nhóm/ngày, số ngày không lặp câu;
  - Trang áp dụng;
  - con số hạn thực tế của từng Trang sau khi hạ về 65%.
- **Tổng quan / Hoạt động:** module hiện là một nguồn của mỗi Trang, có biểu tượng loa.

## Ngoài phạm vi
- Theo dõi lại người theo dõi Trang mà không bình luận. Hiện chỉ theo dõi lại người đã bình luận bài của Trang.
- Tự xin vào nhóm.
- Bộ chạy tay `chay-binh-luan` giữ nguyên.
