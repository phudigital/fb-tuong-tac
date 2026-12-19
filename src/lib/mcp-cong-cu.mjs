// Phần thuần của máy chủ MCP: rào an toàn (có được làm thật không), che khoá, lọc nhật ký / sổ ghi.
// Phần mở Chrome và các công cụ nằm ở src/mcp.mjs.
import { trongGioHoatDong, ngayVN } from './chung.mjs';
import { dangTamDung, nguonCua } from './so-ghi.mjs';
import { hanMuc } from './nguon.mjs';
import { MOOD } from './mood.mjs';

export const MCP_MOI_NGAY = { binhLuan: 5, camXuc: 15, ghe: 3 };
const TEN_LOAI = { binhLuan: 'bình luận', camXuc: 'cảm xúc', ghe: 'ghé' };

/** Nguồn ảo "mcp" để tính hạn mức cho các hành động làm trực tiếp qua MCP. */
export function nguonMCP(cfg) {
  return { id: 'mcp', loai: 'mcp', moiNgay: { ...MCP_MOI_NGAY, ...(cfg?.mcp?.moiNgay || {}) } };
}

/**
 * Hành động qua MCP có được làm thật không.
 * loai: 'camXuc' | 'binhLuan' | 'ghe' (tính hạn mức nguồn mcp + trần ngày của Trang) hoặc 'luot' (chạy một nguồn —
 * hạn mức do chính nguồn đó lo, ở đây chỉ xét quyền, giờ, tạm dừng).
 * @returns {{lamThat: boolean, tuChoi: string|null}} — không xác nhận → chạy thử (tuChoi null).
 */
export function kiemQuyenMCP(cfg, trang, { xacNhan = false, loai } = {}, so = [], now = new Date()) {
  if (!xacNhan) return { lamThat: false, tuChoi: null };
  const tu = (lyDo) => ({ lamThat: false, tuChoi: lyDo });
  if (!cfg?.mcp?.choPhepLamThat) return tu('Chưa bật “Cho phép MCP làm thật” trong app (Cấu hình → Chung → MCP)');
  if (!trongGioHoatDong(cfg, now)) {
    const g = cfg.gioHoatDong || { batDau: '06:30', ketThuc: '22:00' };
    return tu(`Đang ngoài giờ hoạt động (${g.batDau}–${g.ketThuc} giờ Việt Nam)`);
  }
  const dung = dangTamDung(trang.ma);
  if (dung) return tu(`Trang đang tạm dừng tới ${dung.den}: ${dung.lyDo} (chỉ gỡ được trong app)`);
  if (loai !== 'luot') {
    const han = hanMuc(trang, nguonMCP(cfg), so, now);
    if (!(han[loai] > 0)) {
      const vi = han.tran[loai] > 0 ? 'hạn mức MCP mỗi ngày' : 'trần ngày của Trang';
      return tu(`Hết hạn mức ${TEN_LOAI[loai] || loai} hôm nay (${vi})`);
    }
  }
  return { lamThat: true, tuChoi: null };
}

/** sk-1234567890abcdef → sk-…cdef. */
export function cheKhoa(k) {
  const s = String(k || '');
  if (!s) return '';
  if (s.length < 8) return '…';
  return `${s.slice(0, 3)}…${s.slice(-4)}`;
}

/** Bản sao cấu hình đã che khoá AI (không sửa bản gốc). */
export function cauHinhChe(cfg) {
  const ban = structuredClone(cfg);
  if (ban.ai?.apiKey) ban.ai.apiKey = cheKhoa(ban.ai.apiKey);
  // Khoá Symbol không qua được structuredClone → chép mood đang dùng ra trường thường.
  if (Array.isArray(cfg?.trang)) cfg.trang.forEach((t, i) => t?.[MOOD] && (ban.trang[i].moodDangDung = { ...t[MOOD] }));
  return ban;
}

// ---- Lọc nhật ký: cùng cách phân loại với app (macos/Kho.swift phanLoai) ----
const DONG_RE = /^\[([^\]]+)\] (?:\[([^\]]+)\])?(?:\[(?!thử\])([^\]]+)\])?(\[thử\])? ?(.*)$/;
const CAM_XUC_RE = /^(Thích|Yêu thích|Thương thương|Haha|Wow|Buồn|Phẫn nộ) — /;

export function phanLoaiDong(dong) {
  const m = dong.match(DONG_RE);
  if (!m) return { ma: null, loai: 'khac' };
  const [, , ma, nguon, thu, s] = m;
  let loai = 'khac';
  if (/lỗi|hỏng|BI_CHAN|SAI_DANH_TINH|TRANG_CHUA_VAO_NHOM/.test(s) && (!s.includes(', 0 lỗi') || s.includes('lượt hỏng'))) loai = 'loi';
  else if (nguon?.startsWith('mcp')) loai = 'mcp';
  else if (thu) loai = 'thu';
  else if (!ma || ma === 'lich') loai = 'he_thong';
  else if (s.startsWith('bình luận ')) loai = 'binh_luan';
  else if (s.startsWith('ghé ')) loai = 'ghe';
  else if (CAM_XUC_RE.test(s)) loai = 'cam_xuc';
  return { ma: ma && ma !== 'lich' ? ma : null, nguon: nguon ?? null, loai };
}

/** Lọc các dòng nhật ký, trả tối đa soDong dòng cuối (thứ tự thời gian). */
export function locNhatKy(dong, { soDong = 100, trang, loai, tim } = {}) {
  const t = tim ? String(tim).toLowerCase() : null;
  return dong
    .filter((d) => {
      if (!d) return false;
      const p = phanLoaiDong(d);
      if (trang && p.ma !== trang) return false;
      if (loai && p.loai !== loai) return false;
      if (t && !d.toLowerCase().includes(t)) return false;
      return true;
    })
    .slice(-Math.max(1, Math.min(500, soDong)));
}

/** Lọc sổ ghi, mới nhất trước. tuNgay: 'YYYY-MM-DD' (giờ VN). */
export function locHoatDong(so, { trang, nguon, loai, tuNgay, gioiHan = 100 } = {}) {
  return so
    .filter(
      (d) =>
        (!trang || d.trang === trang) &&
        (!nguon || nguonCua(d) === nguon) &&
        (!loai || d.loai === loai) &&
        (!tuNgay || ngayVN(new Date(d.ts)) >= tuNgay),
    )
    .reverse()
    .slice(0, Math.max(1, Math.min(500, gioiHan)));
}

/** MCP thả cảm xúc: chỉ khi ô bình luận của bài ghi "dưới tên <Trang>" (nhóm không cho Trang → Facebook dùng tên cá nhân). */
export function tuChoiCamXucMCP(nhanOSoan, tenTrang) {
  const ten = String(tenTrang || '').trim();
  if (ten.length >= 2 && String(nhanOSoan || '').includes(ten)) return null;
  return `Ô bình luận của bài không ghi "dưới tên ${ten}" (${String(nhanOSoan || 'không mở được ô').slice(0, 80)}) — có thể Trang chưa vào nhóm / bài không cho Trang tương tác; không thả cảm xúc để khỏi dùng nhầm danh tính.`;
}
