// Bấm "Tham gia nhóm" cho Trang đang dùng (trang nhóm đã mở sẵn). Chỉ bấm nút ở ĐẦU trang nhóm (không phải thẻ nhóm khác
// được chia sẻ trong bài). Không điền câu hỏi, không tích nội quy thay người dùng: gặp hộp thoại đòi trả lời / đồng ý
// thì đóng lại và báo 'can-tra-loi' — yêu cầu tham gia chưa được gửi.
import { nguNgauNhien } from '../lib/chung.mjs';
import { kiemBiChan } from '../lib/trinh-duyet.mjs';
import { docDauNhom, NUT_THAM_GIA, NUT_DA_VAO, NUT_CHO_DUYET } from './nhom.mjs';

/** Chạy trong trình duyệt: các hộp thoại đang mở (chữ + số ô nhập / ô chọn). */
export function docHopThoai() {
  const dlg = [...document.querySelectorAll('[role="dialog"]')].filter((d) => d.getClientRects().length);
  return dlg.map((d) => ({
    chu: (d.innerText || '').trim().slice(0, 600),
    o: d.querySelectorAll('textarea, input[type="text"], [contenteditable="true"], [role="radio"], [role="checkbox"], input[type="checkbox"], input[type="radio"]').length,
  })).filter((h) => h.chu);
}

/** Phân loại trạng thái sau khi bấm (thuần). nut = nhãn nút đầu trang nhóm, hop = docHopThoai(). */
export function phanLoaiThamGia({ nut = [], hop = [] }) {
  const coO = hop.find((h) => h.o > 0);
  if (coO) return { ketQua: 'can-tra-loi', chu: coO.chu.slice(0, 200) };
  // Đầu trang đã là "Đã tham gia": hộp chào mừng / nội quy (không ô nhập) hiện sau khi vào chỉ là thông báo.
  if (nut.some((t) => NUT_DA_VAO.test(t))) return { ketQua: 'da-vao', chu: '' };
  if (nut.some((t) => NUT_CHO_DUYET.test(t))) return { ketQua: 'cho-duyet', chu: '' };
  const hoi = hop.find((h) => /trả lời câu hỏi|answer.*question|nội quy|quy tắc nhóm|group rules|đồng ý|agree/i.test(h.chu));
  if (hoi) return { ketQua: 'can-tra-loi', chu: hoi.chu.slice(0, 200) };
  if (nut.some((t) => NUT_THAM_GIA.test(t))) return { ketQua: 'van-con-nut', chu: '' };
  return { ketQua: 'khong-ro', chu: hop.map((h) => h.chu).join(' | ').slice(0, 200) };
}

export async function thamGiaNhom(page, id) {
  await page.evaluate(docDauNhom, { id, danhDau: true });
  const n = page.locator('[data-xkfb-tham-gia="1"]').first();
  if (!(await n.count())) return { ketQua: 'khong-thay-nut', chu: '' };
  await n.scrollIntoViewIfNeeded().catch(() => {});
  await nguNgauNhien(800, 1800);
  await n.click();
  await nguNgauNhien(4000, 7000);
  const chan = await kiemBiChan(page);
  if (chan) throw new Error(`BI_CHAN ${chan}`);
  const hop = await page.evaluate(docHopThoai);
  const { nhanDau } = await page.evaluate(docDauNhom, id);
  const kq = phanLoaiThamGia({ nut: nhanDau, hop });
  if (kq.ketQua === 'can-tra-loi') {
    await page.keyboard.press('Escape').catch(() => {}); // không gửi gì
    await nguNgauNhien(1000, 2000);
  }
  return kq;
}
