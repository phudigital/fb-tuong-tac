// Khối "ghé người": mở trang cá nhân của người đã bình luận, đọc vài bài, AI chọn một bài để thả cảm xúc
// và có thể bình luận dưới tên Trang. Dùng chung cho nguồn nhóm (chế độ ghé) và nguồn bài của Trang.
import { nguNgauNhien, ngauNhien } from './chung.mjs';
import { kiemBiChan } from './trinh-duyet.mjs';
import { luotBangTin, khoaBai, thaCamXuc, binhLuan, layLinkBai, xemVideo, moTaXemVideo } from './bang-tin.mjs';
import { goiAI, bocJSON, taoPromptGhe, chuanHoaGhe } from './cham-bai.mjs';
import { daGhe, chuanHoaNguoi, cauGanDay } from './so-ghi.mjs';
import { khongGheLai } from './nguon.mjs';
import { kiemNgoai, ghiNgoai, ghiBuNgoai } from './so-ghe-ngoai.mjs';
import { theoDoiNguoi, ghiChoTheoDoi } from './theo-doi.mjs';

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

/** Ghé một danh sách người (đã gom từ nhóm / bài của Trang). Giới hạn theo hạn mức ghé của nguồn.
 *  Trả { ngoai: kết quả sổ ghé chung (Map) hoặc null, daChon: Set link người đã thử ghé } — sổ chờ ghé dùng để đánh dấu xong. */
export async function gheNhieu(phien, ds) {
  const { cfg, trang, nguon, thu, so, han, tom } = phien;
  const kq = { ngoai: null, daChon: new Set() };
  if (!ds.length) {
    phien.ghi('không có ai để ghé');
    return kq;
  }
  let ngoai = null;
  try {
    if (!thu) await ghiBuNgoai(cfg);
    ngoai = await kiemNgoai(cfg, ds.map((n) => n.link));
  } catch (e) {
    tom.loi++;
    phien.ghi(`không đọc được sổ ghé chung (${e.message}) — lượt này không ghé ai`);
    phien.ghiSo({ loai: 'loi', khoa: 'so-ghe-ngoai', ghiChu: e.message.slice(0, 200) });
    return kq;
  }
  kq.ngoai = ngoai;
  const toiDa = thu ? Math.min(3, han.ghe || 3) : Math.min(han.ghe, conTran(phien, 'ghe'));
  const chon = chonNguoi(ds, { ma: trang.ma, tenTrang: trang.ten, soNgay: khongGheLai(trang), toiDa, tuNe: nguon.tuNe || [], so, ngoai });
  phien.ghi(`ghé ${chon.length}/${ds.length} người (còn hạn ${toiDa})`);
  for (let i = 0; i < chon.length; i++) {
    kq.daChon.add(chon[i].link);
    await gheMot(phien, chon[i]);
    if (i < chon.length - 1) await (thu ? nguNgauNhien(3000, 6000) : nguNgauNhien(60_000, 150_000));
  }
  return kq;
}

/** Link trang cá nhân hợp lệ để làm khoá người (không phải trang đăng nhập, nhóm, ảnh…). */
const KHONG_PHAI_NGUOI = new Set(['profile.php', 'login', 'login.php', 'checkpoint', 'home.php', 'groups', 'photo', 'photo.php', 'watch', 'hashtag', 'story.php', 'permalink.php', 'reel', 'events', 'marketplace', 'pages', 'search']);
export function laLinkNguoi(u) {
  const m = String(u || '').match(/^https:\/\/www\.facebook\.com\/(profile\.php\?id=\d+|[A-Za-z0-9.]+)$/);
  return Boolean(m) && !KHONG_PHAI_NGUOI.has(m[1].toLowerCase());
}

const CONG_CU = { luotBangTin, kiemBiChan, goiAI, thaCamXuc, binhLuan, layLinkBai, xemVideo, theoDoiNguoi, ngu: nguNgauNhien };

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
  // Người này đang theo dõi Trang (có trong danh sách, hoặc trang của họ hiện nút "Theo dõi lại") → bấm theo dõi lại.
  // Hỏng thì thôi, không tính lỗi. Không có trong danh sách và không có nút "Theo dõi lại" → im lặng bỏ qua.
  const theoDoiLai = async () => {
    const ds = phien.nguoiTheoDoi;
    if (!nguon.theoDoiLai) return;
    const biet = Boolean(ds && (ds.has(link) || (khoaKhac && ds.has(khoaKhac))));
    if (thu) {
      if (biet) phien.ghi(`(thử) sẽ theo dõi lại ${nguoi.ten}`);
      return;
    }
    (phien.daXetTheoDoi ||= new Set()).add(link);
    if (khoaKhac) phien.daXetTheoDoi.add(khoaKhac);
    const kq = await Promise.resolve().then(() => cc.theoDoiNguoi(page, { biet })).catch((e) => `lỗi: ${e.message}`);
    if (kq === 'theo-doi') {
      phien.ghi(`theo dõi lại ${nguoi.ten}`);
      phien.ghiSo({ loai: 'theo_doi', khoa: khoaKhac || link, khoaKhac: khoaKhac ? link : undefined, tacGia: nguoi.ten, ghiChu: 'người này đang theo dõi Trang' });
    } else if (!biet && !kq.startsWith('lỗi') && kq !== 'khong-ro') {
      return;
    } else if (kq === 'da-theo-doi') {
      phien.ghi(`đã theo dõi ${nguoi.ten} từ trước`);
      phien.ghiSo({ loai: 'theo_doi', khoa: khoaKhac || link, khoaKhac: khoaKhac ? link : undefined, tacGia: nguoi.ten, ghiChu: 'đã theo dõi từ trước' });
    } else {
      ghiChoTheoDoi(trang.ma, [link, khoaKhac]);
      phien.ghi(`không theo dõi lại được ${nguoi.ten}: ${kq === 'khong-co-nut' ? 'trang không có nút Theo dõi' : kq === 'khong-ro' ? 'bấm rồi nhưng nút không đổi' : kq}`);
    }
  };
  const boQua = async (lyDo, { ghiNgoaiBoQua = true, theoDoi = false } = {}) => {
    if (theoDoi) await theoDoiLai();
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
    // Bài-minh: chỉ bài đăng trong baiTrongNgay ngày và phải đọc được ngày; nguồn khác: bài không rõ ngày vẫn xét.
    const ngayBai = Number(nguon.baiTrongNgay) > 0 ? Number(nguon.baiTrongNgay) : TUOI_BAI_TOI_DA;
    const canNgay = nguon.loai === 'bai-minh';
    const hopBai = tatCa.filter((x) => !x.quangCao && x.coNutThich && !x.daThaCamXuc && (x.noiDung || x.coMedia));
    const bai = hopBai.filter((x) => (x.tuoiNgay == null ? !canNgay : x.tuoiNgay <= ngayBai)).slice(0, 6);
    if (!bai.length) {
      if (!tatCa.length) return await boQua('không đọc được bài (trang khoá / riêng tư)', { ghiNgoaiBoQua: false, theoDoi: true });
      return await boQua(hopBai.length && canNgay ? `không có bài mới trong ${ngayBai} ngày` : 'không có bài hợp để tương tác', { ghiNgoaiBoQua: false, theoDoi: true });
    }
    const [it, nhieu] = Array.isArray(nguon.soBaiMoiNguoi) ? nguon.soBaiMoiNguoi.map(Number) : [1, 1];
    const lo = Number.isFinite(it) && it >= 1 ? Math.floor(it) : 1;
    const soBai = Math.min(bai.length, ngauNhien(lo, Number.isFinite(nhieu) && nhieu >= lo ? Math.floor(nhieu) : lo));

    const ketQua = chuanHoaGhe(bocJSON(await cc.goiAI(cfg.ai, taoPromptGhe(trang, nguon, nguoi, bai, cauGanDay(trang.ma, 8, so), { toiDa: soBai }))), bai, soBai);
    if (ketQua.boQua) return await boQua(ketQua.lyDo, { theoDoi: true });
    const daLam = [];
    for (let i = 0; i < ketQua.ds.length; i++) {
      const kq = ketQua.ds[i];
      const bi = bai.find((x) => x.id === kq.id);
      const conCX = thu || conTran(phien, 'camXuc') > 0;
      const muonBL = Boolean(kq.binhLuan) && (thu || conTran(phien, 'binhLuan') > 0);
      if (i > 0) {
        if (!conCX && !muonBL) break; // hết trần
        await cc.ngu(8000, 20000); // lướt sang bài khác của họ
      }
      if (i === 0) b = bi;
      const khoa = khoaBai(bi);
      // Bài chưa có link → rê chuột qua mốc giờ lấy link trước khi ghi sổ (khoá giữ nguyên).
      const boSungLink = async () => {
        if (!bi.link && !thu) bi.link = (await Promise.resolve().then(() => cc.layLinkBai(page, bi.id)).catch(() => null)) || null;
      };
      if (!thu && (muonBL || conCX)) {
        // bài có video → xem trước (≤ 3 phút xem hết, dài hơn một đoạn); hỏng thì bỏ qua
        const xv = await Promise.resolve().then(() => cc.xemVideo(page, bi.id, { khoa })).catch(() => null);
        if (xv) phien.ghi(`${moTaXemVideo(xv)} — ${nguoi.ten}`);
      }
      let cxBai = null;
      if (thu) {
        phien.ghi(`${await cc.thaCamXuc(page, bi.id, kq.camXuc, { thu, khoa })} — ${nguoi.ten}`);
      } else if (conCX) {
        await cc.ngu(2000, 5000);
        cxBai = await cc.thaCamXuc(page, bi.id, kq.camXuc, { khoa });
        congKhai = true;
        if (i === 0) cx = cxBai;
        await boSungLink();
        phien.ghiSo({ loai: 'cam_xuc', ghe: true, khoa, tacGia: nguoi.ten, camXuc: cxBai, link: bi.link, noiDungBai: (bi.noiDung || '').slice(0, 200) });
        tom.camXuc++;
        await cc.ngu(3000, 8000);
      }
      if (muonBL) {
        if (!thu) congKhai = true; // có thể đã bấm gửi dù sau đó báo lỗi
        await cc.binhLuan(page, bi.id, kq.binhLuan, trang.ten, { thu, khoa });
        if (!cauDaGui) cauDaGui = kq.binhLuan;
        await boSungLink();
        phien.ghiSo({ loai: 'binh_luan', ghe: true, khoa, tacGia: nguoi.ten, link: bi.link, noiDung: kq.binhLuan, noiDungBai: (bi.noiDung || '').slice(0, 200) });
        if (!thu) tom.binhLuan++;
      }
      daLam.push({ bai: bi, camXuc: thu ? kq.camXuc : cxBai, binhLuan: muonBL ? kq.binhLuan : null });
    }
    await theoDoiLai();
    await ghiDaGhe(daLam.length > 1 ? `${daLam.length} bài` : '');
    const moTa = daLam.map((d) => `${d.camXuc || 'không thả (hết trần)'}${d.binhLuan ? `, "${d.binhLuan}"` : ''}`).join('; ');
    if (thu) {
      for (const d of daLam) tom.duKien.push({ nguoi: nguoi.ten, link, bai: d.bai.link, camXuc: d.camXuc, binhLuan: d.binhLuan });
      phien.ghi(`ghé ${nguoi.ten}: ${daLam.length > 1 ? `${daLam.length} bài — ` : ''}${moTa} (gõ thử rồi xoá)`);
    } else {
      phien.ghi(`ghé ${nguoi.ten}: ${daLam.length > 1 ? `${daLam.length} bài — ` : ''}${moTa}`);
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
