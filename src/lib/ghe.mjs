// Khối "ghé người": mở trang cá nhân của người đã bình luận, đọc vài bài, AI chọn một bài để thả cảm xúc
// và có thể bình luận dưới tên Trang. Dùng chung cho nguồn nhóm (chế độ ghé) và nguồn bài của Trang.
import { nguNgauNhien, ngauNhien } from './chung.mjs';
import { kiemBiChan } from './trinh-duyet.mjs';
import { luotBangTin, khoaBai, thaCamXuc, binhLuan } from './bang-tin.mjs';
import { goiAI, bocJSON, taoPromptGhe, chuanHoaGhe } from './cham-bai.mjs';
import { daGhe, chuanHoaNguoi, cauGanDay } from './so-ghi.mjs';
import { khongGheLai } from './nguon.mjs';
import { kiemNgoai, ghiNgoai, ghiBuNgoai } from './so-ghe-ngoai.mjs';

const TUOI_BAI_TOI_DA = 30; // ngày

/** Chữ có chứa một từ né (so nguyên từ, không phân biệt hoa thường) không. */
export const coTuNe = (chu, tuNe = []) => {
  const s = String(chu || '').toLowerCase();
  return tuNe.some((t) => {
    const w = String(t || '').trim().toLowerCase();
    if (!w) return false;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u');
    return re.test(s);
  });
};

function xaoTron(ds) {
  const a = [...ds];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Lọc danh sách người để ghé (thuần): chuẩn hoá link, khử trùng, bỏ chính Trang, bỏ người đã ghé / đã bỏ qua
 * (sổ của bộ máy và sổ ngoài), bỏ người có từ né trong tên hoặc bình luận, xáo trộn, cắt toiDa.
 */
export function chonNguoi(ds, { ma, tenTrang, soNgay, toiDa, tuNe = [], so = [], ngoai = null, now = new Date(), xao = true }) {
  const thay = new Set();
  const tenT = String(tenTrang || '').trim().toLowerCase();
  const hop = [];
  for (const n of ds) {
    const link = chuanHoaNguoi(n.link);
    if (!link || thay.has(link)) continue;
    thay.add(link);
    if (String(n.ten || '').trim().toLowerCase() === tenT) continue;
    if (daGhe(ma, link, soNgay, so, now)) continue;
    const ng = ngoai?.get(link);
    if (ng?.trangThai === 'bo-qua') continue;
    if (ng?.trangThai === 'da-ghe' && (!ng.luc || now - ng.luc < soNgay * 86400_000)) continue;
    if (coTuNe(n.ten, tuNe) || coTuNe(n.binhLuanCuaHo, tuNe)) continue;
    hop.push({ ...n, link });
  }
  return (xao ? xaoTron(hop) : hop).slice(0, Math.max(0, toiDa));
}

const conTran = (phien, k) => phien.han.tran[k] - phien.tom[k];

/** Ghé một danh sách người (đã gom từ nhóm / bài của Trang). Giới hạn theo hạn mức ghé của nguồn. */
export async function gheNhieu(phien, ds) {
  const { cfg, trang, nguon, thu, so, han, tom } = phien;
  if (!ds.length) return phien.ghi('không có ai để ghé');
  let ngoai = null;
  try {
    if (!thu) await ghiBuNgoai(cfg);
    ngoai = await kiemNgoai(cfg, ds.map((n) => n.link));
  } catch (e) {
    tom.loi++;
    phien.ghi(`không đọc được sổ ghé chung (${e.message}) — lượt này không ghé ai`);
    phien.ghiSo({ loai: 'loi', khoa: 'so-ghe-ngoai', ghiChu: e.message.slice(0, 200) });
    return;
  }
  const toiDa = thu ? Math.min(3, han.ghe || 3) : Math.min(han.ghe, conTran(phien, 'ghe'));
  const chon = chonNguoi(ds, { ma: trang.ma, tenTrang: trang.ten, soNgay: khongGheLai(trang), toiDa, tuNe: nguon.tuNe || [], so, ngoai });
  phien.ghi(`ghé ${chon.length}/${ds.length} người (còn hạn ${toiDa})`);
  for (let i = 0; i < chon.length; i++) {
    await gheMot(phien, chon[i]);
    if (i < chon.length - 1) await (thu ? nguNgauNhien(3000, 6000) : nguNgauNhien(60_000, 150_000));
  }
}

/** Ghé một người. Trả 'ghe' | 'bo-qua' | 'loi'. BI_CHAN / SAI_DANH_TINH được ném lên phiên. */
export async function gheMot(phien, nguoi) {
  const { cfg, trang, nguon, page, thu, so, tom } = phien;
  const link = chuanHoaNguoi(nguoi.link);
  const boQua = async (lyDo, { ghiNgoaiBoQua = true } = {}) => {
    phien.ghi(`bỏ qua ${nguoi.ten}: ${lyDo}`);
    phien.ghiSo({ loai: 'bo_qua', laNguoi: true, khoa: link, tacGia: nguoi.ten, ghiChu: lyDo, tu: nguoi.tu });
    if (!thu && ghiNgoaiBoQua) await ghiNgoai(cfg, { loai: 'BOQUA', tenTrang: trang.ten, nguoi: nguoi.ten, profile: link, ghiChu: lyDo });
    return 'bo-qua';
  };
  try {
    const tatCa = await luotBangTin(page, { url: link, cuon: ngauNhien(2, 4) });
    const chan = await kiemBiChan(page);
    if (chan) throw new Error(`BI_CHAN ${chan}`);
    const bai = tatCa
      .filter((b) => !b.quangCao && b.coNutThich && !b.daThaCamXuc && (b.noiDung || b.coMedia))
      .filter((b) => b.tuoiNgay == null || b.tuoiNgay <= TUOI_BAI_TOI_DA)
      .slice(0, 3);
    if (!bai.length) return await boQua(tatCa.length ? 'không có bài hợp để tương tác' : 'không đọc được bài (trang khoá / riêng tư)', { ghiNgoaiBoQua: false });

    const ketQua = chuanHoaGhe(bocJSON(await goiAI(cfg.ai, taoPromptGhe(trang, nguon, nguoi, bai, cauGanDay(trang.ma, 8, so)))), bai);
    if (ketQua.boQua) return await boQua(ketQua.lyDo);
    const b = bai.find((x) => x.id === ketQua.id);
    const khoa = khoaBai(b);
    const muonBL = Boolean(ketQua.binhLuan) && (thu || conTran(phien, 'binhLuan') > 0);
    let cx = null;
    if (thu) {
      phien.ghi(`${await thaCamXuc(page, b.id, ketQua.camXuc, { thu, khoa })} — ${nguoi.ten}`);
    } else if (conTran(phien, 'camXuc') > 0) {
      await nguNgauNhien(2000, 5000);
      cx = await thaCamXuc(page, b.id, ketQua.camXuc, { khoa });
      phien.ghiSo({ loai: 'cam_xuc', ghe: true, khoa, tacGia: nguoi.ten, camXuc: cx, link: b.link, noiDungBai: (b.noiDung || '').slice(0, 200) });
      tom.camXuc++;
      await nguNgauNhien(3000, 8000);
    }
    if (muonBL) {
      await binhLuan(page, b.id, ketQua.binhLuan, trang.ten, { thu, khoa });
      phien.ghiSo({ loai: 'binh_luan', ghe: true, khoa, tacGia: nguoi.ten, link: b.link, noiDung: ketQua.binhLuan, noiDungBai: (b.noiDung || '').slice(0, 200) });
      if (!thu) tom.binhLuan++;
    }
    phien.ghiSo({ loai: 'ghe', khoa: link, tacGia: nguoi.ten, link: b.link, camXuc: cx, noiDung: muonBL ? ketQua.binhLuan : null, tu: nguoi.tu });
    if (thu) {
      tom.duKien.push({ nguoi: nguoi.ten, link, bai: b.link, camXuc: ketQua.camXuc, binhLuan: ketQua.binhLuan });
      phien.ghi(`ghé ${nguoi.ten}: ${ketQua.camXuc}${ketQua.binhLuan ? `, "${ketQua.binhLuan}" (gõ thử rồi xoá)` : ''}`);
    } else {
      tom.ghe++;
      phien.ghi(`ghé ${nguoi.ten}: ${cx || 'không thả (hết trần)'}${muonBL ? `, "${ketQua.binhLuan}"` : ''}`);
      await ghiNgoai(cfg, { loai: 'GHE', tenTrang: trang.ten, nguoi: nguoi.ten, profile: link, camXuc: cx || '', bai: b.link || '', noiDung: muonBL ? ketQua.binhLuan : '', ghiChu: `xay-kenh-facebook ${nguon.id}` });
    }
    return 'ghe';
  } catch (e) {
    if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) throw e;
    tom.loi++;
    phien.ghi(`lỗi khi ghé ${nguoi.ten}: ${e.message}`);
    phien.ghiSo({ loai: 'loi', khoa: link, tacGia: nguoi.ten, ghiChu: e.message.slice(0, 200) });
    return 'loi';
  }
}
