// Trạng thái đăng nhập từng Trang (cho app): bản ghi lần xác nhận / hỏng gần nhất ở <dữ liệu>/dang-nhap.json.
// Ghi khi: bấm "Kiểm đăng nhập" (kiemDangNhap), lượt chạy có hành động (tốt) hoặc hỏng vì phiên, lấy từ Firefox được.
import fs from 'node:fs';
import path from 'node:path';
import { DATA, ghi } from './chung.mjs';
import { giuKhoa, nhaKhoa, dangChay } from './khoa-chay.mjs';
import { khopTrang, laHetPhien } from './firefox.mjs';

const TEP = () => path.join(DATA, 'dang-nhap.json');
const TOT_TRONG_GIO = 48;
export const KQ = ['tot', 'het-phien', 'bi-chan', 'sai-trang', 'loi'];

export function docDangNhap() {
  try {
    const j = JSON.parse(fs.readFileSync(TEP(), 'utf8'));
    return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  } catch {
    return {};
  }
}

/** Ghi kết quả gần nhất của một Trang (ghi tạm rồi đổi tên, không làm hỏng tệp khi hai tiến trình cùng ghi). */
export function ghiDangNhap(ma, kq, chiTiet = '', tu = '') {
  try {
    const ds = docDangNhap();
    ds[ma] = { ts: new Date().toISOString(), kq, chiTiet: String(chiTiet).slice(0, 300), tu };
    fs.mkdirSync(DATA, { recursive: true });
    const tam = `${TEP()}.${process.pid}.tmp`;
    fs.writeFileSync(tam, JSON.stringify(ds, null, 2));
    fs.renameSync(tam, TEP());
  } catch (e) {
    ghi(`[dang-nhap] không ghi được trạng thái ${ma}: ${e.message}`);
  }
}

/** Tình trạng để hiển thị (thuần): chua | loi | tot | chua-kiem. */
export function tinhDangNhap({ coHoSo, banGhi, now = Date.now() }) {
  if (!coHoSo) return { tinhTrang: 'chua' };
  if (!banGhi || !banGhi.kq) return { tinhTrang: 'chua-kiem' };
  const ra = { kq: banGhi.kq, ts: banGhi.ts, chiTiet: banGhi.chiTiet || '' };
  if (banGhi.kq !== 'tot') return { tinhTrang: 'loi', ...ra };
  const tuoi = now - Date.parse(banGhi.ts);
  return { tinhTrang: tuoi >= 0 && tuoi <= TOT_TRONG_GIO * 3600_000 ? 'tot' : 'chua-kiem', ...ra };
}

/** Lỗi lượt chạy nào nói lên tình trạng đăng nhập. */
export function phanLoaiLoi(msg) {
  const s = String(msg || '');
  if (laHetPhien(s)) return 'het-phien';
  if (/SAI_DANH_TINH/.test(s)) return 'sai-trang';
  if (/BI_CHAN/.test(s)) return 'bi-chan';
  return null;
}

/** Kiểm tay (Chrome ẩn, chỉ đọc): mở /me, xem có bị đẩy ra đăng nhập / checkpoint, có ra đúng Trang. */
export async function kiemDangNhap(cfg, trang, { mo } = {}) {
  const ma = trang.ma;
  if (!giuKhoa(ma, 'kiểm đăng nhập', { chiTrang: true })) {
    return { kq: null, chiTiet: `đang chạy lượt khác (${dangChay(ma)?.viec || '?'}) — chưa kiểm` };
  }
  let ctx;
  let kq;
  let chiTiet = '';
  try {
    const moTD = mo || (await import('./trinh-duyet.mjs')).moTrinhDuyet;
    let page;
    ({ ctx, page } = await moTD(ma, { headless: true }));
    await page.goto('https://www.facebook.com/me', { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page.waitForTimeout(2500);
    const url = page.url();
    const duong = new URL(url).pathname;
    if (/^\/login/.test(duong)) [kq, chiTiet] = ['het-phien', 'bị đẩy ra trang đăng nhập'];
    else if (/^\/checkpoint/.test(duong)) [kq, chiTiet] = ['bi-chan', 'Facebook đòi xác minh (checkpoint)'];
    else if (trang.url && !khopTrang(url, trang.url)) [kq, chiTiet] = ['sai-trang', `đang ở danh nghĩa ${duong} — không phải Trang`];
    else kq = 'tot';
  } catch (e) {
    [kq, chiTiet] = ['loi', e.message];
  } finally {
    await ctx?.close().catch(() => {});
    nhaKhoa(ma);
  }
  ghiDangNhap(ma, kq, chiTiet, 'kiểm tay');
  return { kq, chiTiet };
}
