// Phiên chạy một nguồn của một Trang: giờ hoạt động, tạm dừng, hạn mức, khoá hồ sơ, mở/đóng Chrome,
// bắt BI_CHAN / SAI_DANH_TINH; hết phiên (bị đẩy ra trang đăng nhập) thì tự lấy lại đăng nhập từ Firefox. Phần việc riêng của từng loại nguồn nằm ở src/nguon/<loại>.mjs (hàm chay(phien)).
import { ghi, trongGioHoatDong, baoZalo } from './chung.mjs';
import { moTrinhDuyet } from './trinh-duyet.mjs';
import { giuKhoa, nhaKhoa, dangBan } from './khoa-chay.mjs';
import { docSo, ghiSo, tamDung, dangTamDung } from './so-ghi.mjs';
import { hanMuc, conViec } from './nguon.mjs';
import { laHetPhien, xuLyHetPhien } from './firefox.mjs';
import { ghiDangNhap, phanLoaiLoi } from './dang-nhap-tt.mjs';
import * as bangTin from '../nguon/bang-tin.mjs';
import * as baiMinh from '../nguon/bai-minh.mjs';
import * as nhomFeed from '../nguon/nhom-feed.mjs';
import * as nhom from '../nguon/nhom.mjs';
import * as keuGoiCheo from '../nguon/keu-goi-cheo.mjs';

const KIEM_TRUOC = { 'keu-goi-cheo': keuGoiCheo.kiemTruoc }; // kiểm rẻ trước khi mở Chrome
export const CHAY = { 'bang-tin': bangTin.chay, 'bai-minh': baiMinh.chay, nhom: nhom.chay, 'nhom-feed': nhomFeed.chay, 'keu-goi-cheo': keuGoiCheo.chay };

/** Nhãn nhật ký: [ma][nguon] hoặc [ma][mcp→nguon]; thêm [thử] khi chạy thử. */
export function nhanNhatKy(ma, nguonId, { thu = false, nhan = 'lich' } = {}) {
  return `[${ma}][${nhan === 'mcp' && nguonId !== 'mcp' ? `mcp→${nguonId}` : nguonId}]${thu ? '[thử]' : ''}`;
}

/**
 * Chạy một lượt của một nguồn.
 * @param {{thu?: boolean, coGiaoDien?: boolean, boQuaGio?: boolean, nhan?: 'lich'|'tay'|'mcp'}} tuyChon
 *   thu: chạy thử — đọc + AI chấm, gõ thử câu rồi xoá, KHÔNG thả cảm xúc, KHÔNG đăng, KHÔNG ghi sổ.
 * @returns {Promise<{camXuc, binhLuan, ghe, loi, duKien: object[], boQua?: string}>}
 */
export async function chayNguon(cfg, trang, nguon, { thu = false, coGiaoDien = false, boQuaGio = false, nhan = 'lich' } = {}) {
  const ma = trang.ma;
  const tag = nhanNhatKy(ma, nguon.id, { thu, nhan });
  const tom = { camXuc: 0, binhLuan: 0, ghe: 0, loi: 0, duKien: [] };
  const bo = (lyDo) => {
    ghi(`${tag} ${lyDo} — bỏ lượt`);
    return { ...tom, boQua: lyDo };
  };
  const chay = CHAY[nguon.loai];
  if (!chay) return bo(`loại nguồn "${nguon.loai}" chưa hỗ trợ`);
  if (!thu && !boQuaGio && !trongGioHoatDong(cfg)) return bo('ngoài giờ hoạt động');
  const dung = dangTamDung(ma);
  if (dung && !thu) return bo(`đang tạm dừng tới ${dung.den} (${dung.lyDo})`);

  const so = docSo();
  const han = hanMuc(trang, nguon, so);
  if (!thu && !conViec(nguon, han)) return bo('đã đủ hạn mức hôm nay');
  const truoc = !thu && KIEM_TRUOC[nguon.loai]?.(trang, nguon, so);
  if (truoc) return bo(truoc);

  if (!giuKhoa(ma, `${thu ? 'thử' : 'thật'} ${nguon.id}`)) {
    const d = dangBan(ma);
    return bo(`Trang đang có lượt khác chạy (${d?.ma && d.ma !== ma ? `${d.ma} cùng tài khoản: ` : ''}${d?.viec}, từ ${d?.tu})`);
  }
  let ctx, page;
  try {
    ({ ctx, page } = await moTrinhDuyet(ma, { headless: coGiaoDien ? false : cfg.headless !== false }));
  } catch (e) {
    nhaKhoa(ma);
    throw e;
  }
  const phien = {
    cfg, trang, nguon, page, thu, tag, so, han, tom,
    ghi: (msg) => ghi(`${tag} ${msg}`),
    ghiSo: (muc) => {
      if (!thu) ghiSo({ trang: ma, nguon: nguon.id, ...muc });
    },
  };
  let hetPhien = null;
  let loaiDN = null;
  try {
    await chay(phien);
  } catch (e) {
    tom.loi++;
    ghi(`${tag} lượt hỏng: ${e.message}`);
    loaiDN = phanLoaiLoi(e.message);
    if (!thu && loaiDN) ghiDangNhap(ma, loaiDN, e.message, 'lượt chạy');
    if (!thu && laHetPhien(e.message)) {
      hetPhien = e.message; // xử lý sau khi đóng Chrome + nhả khoá (lấy đăng nhập cần chính hồ sơ này)
    } else if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) {
      const gio = /BI_CHAN/.test(e.message) ? 24 : 12;
      if (!thu) tamDung(ma, gio, e.message);
      const goiY = /BI_CHAN/.test(e.message) ? ` Có thể cần đăng nhập lại: npm run dang-nhap -- ${ma}` : '';
      await baoZalo(cfg, `${trang.ten}: ${e.message}. ${thu ? 'Đang chạy thử.' : `Đã tạm dừng Trang này ${gio} giờ.`}${goiY}`, {
        tieuDe: 'Facebook: dừng tương tác', muc: 'warn', khoa: `xkfb-${ma}-chan`,
      });
    }
  } finally {
    await ctx.close().catch(() => {});
    nhaKhoa(ma);
  }
  if (!thu && !loaiDN && tom.camXuc + tom.binhLuan + tom.ghe > 0) ghiDangNhap(ma, 'tot', '', 'lượt chạy');
  if (hetPhien) await xuLyHetPhien(cfg, trang, hetPhien);
  ghi(`${tag} xong lượt: ${tom.camXuc} cảm xúc, ${tom.binhLuan} bình luận, ${tom.ghe} ghé, ${tom.loi} lỗi`);
  return tom;
}
