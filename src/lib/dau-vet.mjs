// Dấu vết lỗi: ảnh chụp + trạng thái trang khi một thao tác hỏng khó hiểu (vd. không tìm lại được bài trên bảng tin).
// Lưu ở <dữ liệu>/loi/, dọn rác giữ 7 ngày. Không bao giờ ném lỗi — chỉ để điều tra.
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from './chung.mjs';

/** Chạy trong trình duyệt: vị trí cuộn, số bài đang gắn dấu, số khối ảo hoá, chữ đầu các hộp thoại đang mở. */
function docTrangThaiTrang() {
  return {
    scrollY: Math.round(window.scrollY),
    cao: document.documentElement.scrollHeight,
    soBaiGan: document.querySelectorAll('[data-xk]').length,
    soAo: document.querySelectorAll('div[data-virtualized]').length,
    hopThoai: [...document.querySelectorAll('[role="dialog"]')].map((d) => (d.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 120)),
    // tên tác giả các bài đang có trên trang (theo thứ tự) — để so với bài cần tìm
    tacGiaTrenTrang: [...document.querySelectorAll('[data-ad-rendering-role="profile_name"]')]
      .map((e) => (e.innerText || '').split('\n')[0].trim())
      .slice(0, 40),
  };
}

/** Lưu loi/<YYYYMMDD-HHmmss>-<4 ký tự>.jpg + .json; trả "loi/<tên>" (không đuôi) hoặc null. */
export async function ghiDauVet(page, lyDo, { now = new Date(), them = {} } = {}) {
  try {
    const thuMuc = path.join(DATA, 'loi');
    fs.mkdirSync(thuMuc, { recursive: true });
    const moc = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    const ten = `${moc}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
    let tt = {};
    try { tt = await page.evaluate(docTrangThaiTrang); } catch (e) { tt = { loiDoc: e.message }; }
    let url = '';
    try { url = page.url(); } catch {}
    fs.writeFileSync(path.join(thuMuc, `${ten}.json`), JSON.stringify({ lyDo, ts: now.toISOString(), url, ...them, ...tt }, null, 2));
    try {
      fs.writeFileSync(path.join(thuMuc, `${ten}.jpg`), await page.screenshot({ type: 'jpeg', quality: 60 }));
    } catch {}
    return `loi/${ten}`;
  } catch {
    return null;
  }
}
