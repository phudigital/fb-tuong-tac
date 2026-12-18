// Khối "ghé người": mở trang cá nhân của người đã bình luận, đọc vài bài, AI chọn một bài để thả cảm xúc
// và có thể bình luận dưới tên Trang. Dùng chung cho nguồn nhóm (chế độ ghé) và nguồn bài của Trang.
import { nguNgauNhien, ngauNhien } from './chung.mjs';
import { kiemBiChan } from './trinh-duyet.mjs';
import { luotBangTin, khoaBai, thaCamXuc, binhLuan, layLinkBai, xemVideo, moTaXemVideo } from './bang-tin.mjs';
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
  const tenT = String(tenTrang || '').normalize('NFC').trim().toLowerCase();
  const hop = [];
  for (const n of ds) {
    const link = chuanHoaNguoi(n.link);
    if (!link || thay.has(link)) continue;
    thay.add(link);
    if (String(n.ten || '').normalize('NFC').trim().toLowerCase() === tenT) continue;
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

/** Link trang cá nhân hợp lệ để làm khoá người (không phải trang đăng nhập, nhóm, ảnh…). */
const KHONG_PHAI_NGUOI = new Set(['profile.php', 'login', 'login.php', 'checkpoint', 'home.php', 'groups', 'photo', 'photo.php', 'watch', 'hashtag', 'story.php', 'permalink.php', 'reel', 'events', 'marketplace', 'pages', 'search']);
export function laLinkNguoi(u) {
  const m = String(u || '').match(/^https:\/\/www\.facebook\.com\/(profile\.php\?id=\d+|[A-Za-z0-9.]+)$/);
  return Boolean(m) && !KHONG_PHAI_NGUOI.has(m[1].toLowerCase());
}

const CONG_CU = { luotBangTin, kiemBiChan, goiAI, thaCamXuc, binhLuan, layLinkBai, xemVideo, ngu: nguNgauNhien };

/** Ghé một người. Trả 'ghe' | 'bo-qua' | 'loi'. BI_CHAN / SAI_DANH_TINH được ném lên phiên.
 *  Đã làm gì công khai (thả cảm xúc / bấm gửi bình luận) mà sau đó hỏng → vẫn ghi sổ ghé để không ghé lại người này.
 *  Facebook đổi link (profile.php?id=… → link tên) → ghi cả hai khoá, và kiểm "đã ghé" theo link thật trước khi làm. */
export async function gheMot(phien, nguoi) {
  const { cfg, trang, nguon, page, thu, so, tom } = phien;
  const cc = { ...CONG_CU, ...(phien.cc || {}) };
  const link = chuanHoaNguoi(nguoi.link);
  let khoaKhac = null;
  let congKhai = false;
  let b = null;
  let cx = null;
  let cauDaGui = null;
  const boQua = async (lyDo, { ghiNgoaiBoQua = true } = {}) => {
    phien.ghi(`bỏ qua ${nguoi.ten}: ${lyDo}`);
    phien.ghiSo({ loai: 'bo_qua', laNguoi: true, khoa: link, khoaKhac, tacGia: nguoi.ten, ghiChu: lyDo, tu: nguoi.tu });
    if (!thu && ghiNgoaiBoQua) await ghiNgoai(cfg, { loai: 'BOQUA', tenTrang: trang.ten, nguoi: nguoi.ten, profile: link, ghiChu: lyDo });
    return 'bo-qua';
  };
  const ghiDaGhe = async (ghiChu = '') => {
    phien.ghiSo({ loai: 'ghe', khoa: link, khoaKhac, tacGia: nguoi.ten, link: b?.link, camXuc: cx, noiDung: cauDaGui, tu: nguoi.tu, ...(ghiChu ? { ghiChu } : {}) });
    if (thu) return;
    tom.ghe++;
    await ghiNgoai(cfg, { loai: 'GHE', tenTrang: trang.ten, nguoi: nguoi.ten, profile: link, camXuc: cx || '', bai: b?.link || '', noiDung: cauDaGui || '', ghiChu: `xay-kenh-facebook ${nguon.id}${ghiChu ? ` ${ghiChu}` : ''}` });
  };
  try {
    const tatCa = await cc.luotBangTin(page, { url: link, cuon: ngauNhien(2, 4) });
    const chan = await cc.kiemBiChan(page);
    if (chan) throw new Error(`BI_CHAN ${chan}`);
    const that = chuanHoaNguoi(typeof page?.url === 'function' ? page.url() : '');
    if (that && that !== link && laLinkNguoi(that)) {
      khoaKhac = that;
      if (daGhe(trang.ma, that, khongGheLai(trang), so)) return await boQua('đã ghé / bỏ qua người này dưới link khác', { ghiNgoaiBoQua: false });
      if (!thu) {
        let ng;
        try {
          ng = (await kiemNgoai(cfg, [that]))?.get(that);
        } catch (e) {
          tom.loi++;
          phien.ghi(`không đọc được sổ ghé chung cho ${that} (${e.message}) — không ghé ${nguoi.ten}`);
          return 'loi';
        }
        const ganDay = ng?.trangThai === 'da-ghe' && (!ng.luc || Date.now() - ng.luc < khongGheLai(trang) * 86400_000);
        if (ng?.trangThai === 'bo-qua' || ganDay) return await boQua('sổ ghé chung: đã ghé / bỏ qua dưới link khác', { ghiNgoaiBoQua: false });
      }
    }
    const bai = tatCa
      .filter((x) => !x.quangCao && x.coNutThich && !x.daThaCamXuc && (x.noiDung || x.coMedia))
      .filter((x) => x.tuoiNgay == null || x.tuoiNgay <= TUOI_BAI_TOI_DA)
      .slice(0, 3);
    if (!bai.length) return await boQua(tatCa.length ? 'không có bài hợp để tương tác' : 'không đọc được bài (trang khoá / riêng tư)', { ghiNgoaiBoQua: false });

    const ketQua = chuanHoaGhe(bocJSON(await cc.goiAI(cfg.ai, taoPromptGhe(trang, nguon, nguoi, bai, cauGanDay(trang.ma, 8, so)))), bai);
    if (ketQua.boQua) return await boQua(ketQua.lyDo);
    b = bai.find((x) => x.id === ketQua.id);
    const khoa = khoaBai(b);
    // Bài chưa có link → rê chuột qua mốc giờ lấy link trước khi ghi sổ (khoá giữ nguyên).
    const boSungLink = async () => {
      if (!b.link && !thu) b.link = (await Promise.resolve().then(() => cc.layLinkBai(page, b.id)).catch(() => null)) || null;
    };
    const muonBL = Boolean(ketQua.binhLuan) && (thu || conTran(phien, 'binhLuan') > 0);
    if (!thu && (muonBL || conTran(phien, 'camXuc') > 0)) {
      // bài có video → xem trước (≤ 3 phút xem hết, dài hơn một đoạn); hỏng thì bỏ qua
      const xv = await Promise.resolve().then(() => cc.xemVideo(page, b.id, { khoa })).catch(() => null);
      if (xv) phien.ghi(`${moTaXemVideo(xv)} — ${nguoi.ten}`);
    }
    if (thu) {
      phien.ghi(`${await cc.thaCamXuc(page, b.id, ketQua.camXuc, { thu, khoa })} — ${nguoi.ten}`);
    } else if (conTran(phien, 'camXuc') > 0) {
      await cc.ngu(2000, 5000);
      cx = await cc.thaCamXuc(page, b.id, ketQua.camXuc, { khoa });
      congKhai = true;
      await boSungLink();
      phien.ghiSo({ loai: 'cam_xuc', ghe: true, khoa, tacGia: nguoi.ten, camXuc: cx, link: b.link, noiDungBai: (b.noiDung || '').slice(0, 200) });
      tom.camXuc++;
      await cc.ngu(3000, 8000);
    }
    if (muonBL) {
      if (!thu) congKhai = true; // có thể đã bấm gửi dù sau đó báo lỗi
      await cc.binhLuan(page, b.id, ketQua.binhLuan, trang.ten, { thu, khoa });
      cauDaGui = ketQua.binhLuan;
      await boSungLink();
      phien.ghiSo({ loai: 'binh_luan', ghe: true, khoa, tacGia: nguoi.ten, link: b.link, noiDung: ketQua.binhLuan, noiDungBai: (b.noiDung || '').slice(0, 200) });
      if (!thu) tom.binhLuan++;
    }
    await ghiDaGhe();
    if (thu) {
      tom.duKien.push({ nguoi: nguoi.ten, link, bai: b.link, camXuc: ketQua.camXuc, binhLuan: ketQua.binhLuan });
      phien.ghi(`ghé ${nguoi.ten}: ${ketQua.camXuc}${ketQua.binhLuan ? `, "${ketQua.binhLuan}" (gõ thử rồi xoá)` : ''}`);
    } else {
      phien.ghi(`ghé ${nguoi.ten}: ${cx || 'không thả (hết trần)'}${muonBL ? `, "${ketQua.binhLuan}"` : ''}`);
    }
    return 'ghe';
  } catch (e) {
    if (congKhai) {
      await ghiDaGhe(`dở dang: ${e.message.slice(0, 120)}`).catch(() => {});
      phien.ghi(`ghé ${nguoi.ten} dở dang (${cx || 'chưa thả'}) — đã ghi sổ để không ghé lại`);
    }
    if (/BI_CHAN|SAI_DANH_TINH/.test(e.message)) throw e;
    tom.loi++;
    phien.ghi(`lỗi khi ghé ${nguoi.ten}: ${e.message}`);
    phien.ghiSo({ loai: 'loi', khoa: link, tacGia: nguoi.ten, ghiChu: e.message.slice(0, 200) });
    return 'loi';
  }
}
