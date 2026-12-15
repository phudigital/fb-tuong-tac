// Nhịp bình luận tương tác chéo trong nhóm (chay-binh-luan.mjs): mỗi Trang a–b bình luận / giờ, tối đa 2 mỗi lượt,
// xoay vòng giữa các Trang và các nhóm. Phần tính toán thuần, không đụng Chrome hay tệp.
import { idNhom } from './nguon.mjs';

const MOC = /^([01]\d|2[0-3]):[0-5]\d$/;

export const MAC_DINH_BL = {
  den: '22:00', moiGio: [3, 5], toiDaLuot: 2, moiNhomNgay: 10,
  tran: { binhLuan: 100 }, nhom: [], trang: null, thu: false, motLuot: false,
};

/** Đọc cờ dòng lệnh của chay-binh-luan.mjs. */
export function docThamSoBL(a) {
  const ra = structuredClone(MAC_DINH_BL);
  const lay = (co) => {
    const i = a.indexOf(co);
    return i >= 0 ? a[i + 1] : undefined;
  };
  const den = lay('--den');
  if (den !== undefined) {
    if (!MOC.test(den)) throw new Error('--den phải dạng HH:MM');
    ra.den = den;
  }
  const mg = lay('--moi-gio');
  if (mg !== undefined) {
    const m = mg.match(/^(\d+)-(\d+)$/);
    if (!m || +m[1] < 1 || +m[1] > +m[2]) throw new Error('--moi-gio phải dạng a-b, 1 ≤ a ≤ b');
    ra.moiGio = [+m[1], +m[2]];
  }
  const tr = lay('--tran');
  if (tr !== undefined) {
    for (const cap of tr.split(',')) {
      const m = cap.trim().match(/^(binhLuan|camXuc)=(\d+)$/);
      if (!m) throw new Error('--tran dạng binhLuan=100');
      ra.tran[m[1]] = +m[2];
    }
  }
  a.forEach((x, i) => {
    if (x === '--nhom' && a[i + 1]) ra.nhom.push(a[i + 1]);
  });
  const tg = lay('--trang');
  if (tg) ra.trang = tg.split(',').map((s) => s.trim()).filter(Boolean);
  ra.thu = a.includes('--thu');
  ra.motLuot = a.includes('--mot-luot');
  return ra;
}

const maNhom = (url) => {
  const id = idNhom(url);
  return id ? `bl-${id.toLowerCase().replace(/[^a-z0-9-]/g, '-')}` : null;
};

/** Bản sao Trang chỉ gồm các nhóm tương tác chéo (chỉ bình luận), trần bình luận hôm nay nâng trong bộ nhớ. */
export function trangBinhLuan(goc, { nhom = [], tran = {}, moiNhomNgay = 10 } = {}) {
  const nguon = [];
  for (const url of nhom) {
    const id = maNhom(url);
    if (!id || nguon.some((n) => n.id === id)) continue;
    nguon.push({
      id, loai: 'nhom', bat: true, url, cheDo: 'tuong-tac',
      chiBinhLuan: true, tuongTacCheo: true,
      diemToiThieu: 5, diemBinhLuan: 5,
      moiLuot: { cuon: 8, binhLuan: 2 },
      moiNgay: { binhLuan: moiNhomNgay },
    });
  }
  return { ...structuredClone(goc), tranNgay: { ...(goc.tranNgay || {}), ...tran }, nguon };
}

/** Danh sách việc "ma|bl-<nhóm>": Trang theo --trang (bỏ Trang không có trong cấu hình), không có thì các Trang đang bật. */
export function dsViecBL(cfg, { trang = null, nhom = [] }) {
  const co = new Map((cfg.trang || []).map((t) => [t.ma, t]));
  const ma = trang ? trang.filter((m) => co.has(m)) : (cfg.trang || []).filter((t) => t.bat).map((t) => t.ma);
  const ids = [...new Set(nhom.map(maNhom).filter(Boolean))];
  return ma.flatMap((m) => ids.map((id) => `${m}|${id}`));
}

/** Ô đếm của một Trang trong một giờ: {muc (bốc ngẫu nhiên một lần), da}. */
export function oGio(st, gio, ma, boc) {
  const g = (st.gio[gio] ||= {});
  return (g[ma] ||= { muc: boc(), da: 0 });
}

/** Số bình luận tối đa cho lượt kế của một Trang. */
export function soBinhLuanLuot({ muc, da }, toiDa = 2) {
  return Math.max(0, Math.min(toiDa, muc - da));
}

/** Việc kế tiếp theo vòng sau `chiSo`, bỏ việc đang nguội và Trang mà `conCho(ma)` = false. */
export function chonViecBL(ds, { chiSo = -1, nguoi = {} }, now, conCho = () => true) {
  for (let i = 1; i <= ds.length; i++) {
    const j = (chiSo + i) % ds.length;
    if ((nguoi[ds[j]] || 0) > now) continue;
    if (!conCho(ds[j].split('|')[0])) continue;
    return { khoa: ds[j], chiSo: j };
  }
  return null;
}

/** Số phút không quay lại việc vừa chạy (0 = như bình thường). */
export function phutNguoiSauLuot(tom) {
  if (tom.boQua) {
    if (/hạn mức/.test(tom.boQua)) return 24 * 60;
    if (/tạm dừng/.test(tom.boQua)) return 60;
    if (/lượt khác/.test(tom.boQua)) return 5;
    return 30;
  }
  if (tom.chuaVaoNhom) return 24 * 60;
  if (!tom.binhLuan) return 60;
  return 0;
}

/** Chờ sau một lượt đã bình luận `n` câu: giãn đều theo tổng mức giờ của các Trang, trừ thời gian đã chạy; ít nhất 1 phút. */
export function choSauLuotBL(n, tongMucGio, msDaChay) {
  if (!n) return 120_000;
  return Math.max(60_000, Math.round((n * 3_600_000) / Math.max(1, tongMucGio)) - msDaChay);
}

/** Đếm lỗi liên tiếp sau một lượt: có bình luận thì về 0; Trang chưa vào nhóm không phải lỗi. */
export function loiLienTiepSau(cu, tom) {
  if (tom.binhLuan > 0) return 0;
  if (tom.loi > 0 && !tom.chuaVaoNhom) return cu + 1;
  return cu;
}
